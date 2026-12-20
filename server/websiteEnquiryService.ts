import { createHash } from 'node:crypto';

export type WebsiteEnquiryInput = {
  contactName: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  formData: Record<string, string>;
  sourcePath: string | null;
  idempotencyKey: string | null;
  honeypot: string;
};

export type WebsiteEnquiryResult =
  | { ok: true; enquiryId: string; duplicate: boolean }
  | { ok: false; status: number; code: string; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IDEMPOTENCY_RE = /^[A-Za-z0-9_-]{16,128}$/;
const RESERVED = new Set([
  'contactName', 'fullName', 'name', 'email', 'phone', 'subject',
  'message', 'requirements', 'sourcePath', 'sourcePage', 'idempotencyKey',
  'honeypot', 'website', 'siteId', 'clientId', 'recipient', 'recipientEmail',
]);

function clean(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

export function normalizeWebsiteEnquiry(body: unknown): WebsiteEnquiryInput | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const data = body as Record<string, unknown>;
  const rawName = data.contactName ?? data.fullName ?? data.name;
  const rawEmail = data.email;
  const rawMessage = data.message ?? data.requirements;
  if (typeof rawName !== 'string' || rawName.trim().length > 160 ||
      typeof rawEmail !== 'string' || rawEmail.trim().length > 254 ||
      typeof rawMessage !== 'string' || rawMessage.trim().length > 10000 ||
      (typeof data.phone === 'string' && data.phone.trim().length > 40) ||
      (typeof data.subject === 'string' && data.subject.trim().length > 160) ||
      (typeof data.requestedService === 'string' && data.requestedService.trim().length > 160) ||
      (typeof (data.sourcePath ?? data.sourcePage) === 'string' && String(data.sourcePath ?? data.sourcePage).trim().length > 500) ||
      (typeof data.idempotencyKey === 'string' && data.idempotencyKey.trim().length > 128)) return null;
  const contactName = clean(rawName, 160);
  const email = clean(rawEmail, 254).toLowerCase();
  const phone = clean(data.phone, 40) || null;
  const subject = clean(data.subject ?? data.requestedService ?? 'Website enquiry', 160) || 'Website enquiry';
  const message = clean(rawMessage, 10000);
  const sourcePath = clean(data.sourcePath ?? data.sourcePage, 500) || null;
  const idempotencyKey = clean(data.idempotencyKey, 128) || null;
  const honeypot = clean(data.honeypot ?? data.website, 500);
  if (!contactName || !email || !EMAIL_RE.test(email) || !message) return null;
  if (idempotencyKey && !IDEMPOTENCY_RE.test(idempotencyKey)) return null;

  const formData: Record<string, string> = {};
  for (const [key, value] of Object.entries(data)) {
    if (RESERVED.has(key) || typeof value !== 'string') continue;
    const safeKey = clean(key, 60);
    const safeValue = clean(value, 1000);
    if (safeKey && safeValue) formData[safeKey] = safeValue;
    if (Object.keys(formData).length >= 20) break;
  }
  return { contactName, email, phone, subject, message, formData, sourcePath, idempotencyKey, honeypot };
}

export function normalizeWebsiteOrigin(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost' && parsed.hostname !== '127.0.0.1') return null;
    if (parsed.username || parsed.password || parsed.port) return null;
    return parsed.hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
}

export async function createTenantWebsiteEnquiry(
  supabase: any,
  input: { body: unknown; origin: unknown; referer: unknown; nowIso?: string },
): Promise<WebsiteEnquiryResult> {
  const normalized = normalizeWebsiteEnquiry(input.body);
  if (!normalized) return { ok: false, status: 400, code: 'INVALID_ENQUIRY', error: 'Enter your name, a valid email address and a message.' };
  if (normalized.honeypot) return { ok: false, status: 400, code: 'SPAM_DETECTED', error: 'Submission could not be accepted.' };
  const host = typeof input.origin === 'string' && input.origin.trim()
    ? normalizeWebsiteOrigin(input.origin)
    : normalizeWebsiteOrigin(input.referer);
  if (!host) return { ok: false, status: 403, code: 'UNVERIFIED_ORIGIN', error: 'This website is not authorised to submit enquiries.' };

  const domainResult = await supabase.from('website_site_domains')
    .select('site_id, website_sites!inner(id, client_id, status)')
    .eq('domain', host)
    .eq('verification_status', 'verified')
    .eq('ssl_status', 'active')
    .maybeSingle();
  if (domainResult.error) {
    if (domainResult.error.code === '42P01' || domainResult.error.code === 'PGRST205') {
      return { ok: false, status: 503, code: 'WEBSITE_ENQUIRY_NOT_READY', error: 'This website enquiry form is not configured yet.' };
    }
    throw domainResult.error;
  }
  const site = domainResult.data?.website_sites;
  if (!site || site.status !== 'published') {
    return { ok: false, status: 403, code: 'WEBSITE_NOT_PUBLISHED', error: 'This website is not authorised to receive enquiries.' };
  }

  // A short server-derived idempotency window prevents rapid double-clicks
  // and browser retries from creating duplicate inbox entries. The digest
  // stores no raw IP or message content.
  const timeBucket = Math.floor(Date.parse(input.nowIso || new Date().toISOString()) / 120000);
  const idempotencyKey = normalized.idempotencyKey || createHash('sha256')
    .update(site.id + '|' + normalized.email + '|' + normalized.message + '|' + timeBucket)
    .digest('hex');
  const insertPayload = {
    site_id: site.id,
    client_id: site.client_id,
    contact_name: normalized.contactName,
    email: normalized.email,
    phone: normalized.phone,
    subject: normalized.subject,
    message: normalized.message,
    form_data: normalized.formData,
    source_path: normalized.sourcePath,
    origin_host: host,
    idempotency_key: idempotencyKey,
    ...(input.nowIso ? { created_at: input.nowIso, updated_at: input.nowIso } : {}),
  };
  const { data, error } = await supabase.from('website_enquiries')
    .insert(insertPayload)
    .select('id')
    .single();
  if (error) {
    if (error.code === '23505') {
      const existing = await supabase.from('website_enquiries').select('id')
        .eq('site_id', site.id).eq('idempotency_key', idempotencyKey).maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data?.id) return { ok: true, enquiryId: existing.data.id, duplicate: true };
    }
    throw error;
  }
  if (!data?.id) throw new Error('Website enquiry insert did not return an identifier.');
  return { ok: true, enquiryId: data.id, duplicate: false };
}

