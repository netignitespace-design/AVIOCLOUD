/**
 * AVIO CLOUD — Shared Resources, Editorial CMS & Sanitization Utilities
 *
 * Used by both server API services and React frontend/editor components.
 * All timestamps are persisted in UTC ISO-8601 strings and formatted/scheduled
 * in South Africa Standard Time (Africa/Johannesburg, UTC+02:00).
 */

export type ResourceArticleStatus = 'draft' | 'scheduled' | 'published' | 'archived';

export const VALID_RESOURCE_STATUSES: readonly ResourceArticleStatus[] = [
  'draft',
  'scheduled',
  'published',
  'archived',
] as const;

export const RESOURCE_CATEGORIES = [
  'Website Design',
  'Custom Software',
  'Business Automation',
  'Digital Strategy',
  'Hosting & Operations',
] as const;

export type ResourceCategory = (typeof RESOURCE_CATEGORIES)[number] | string;

export const RESOURCE_TIMEZONE = 'Africa/Johannesburg';
export const DAILY_CRON_SCHEDULE_UTC = '06:00 UTC';
export const DAILY_CRON_SCHEDULE_SAST = '08:00 SAST';

export const RESERVED_RESOURCE_SLUGS = new Set([
  'index',
  'new',
  'edit',
  'preview',
  'draft',
  'scheduled',
  'archived',
  'published',
  'category',
  'tag',
  'search',
  'sitemap',
  'robots',
  'api',
  'admin',
  'portal',
  'affiliate',
]);

export interface ResourceArticleSummaryDTO {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  featuredImageUrl: string | null;
  imageAlt: string;
  authorName: string;
  category: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  status: ResourceArticleStatus;
  isFeatured: boolean;
  scheduledAt: string | null;
  publishedAt: string | null;
  readingTimeMinutes: number;
  relatedArticleIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ResourceArticleDTO extends ResourceArticleSummaryDTO {
  bodyHtml: string;
}

export interface ResourceArticleRevisionDTO {
  id: string;
  articleId: string;
  revisionNumber: number;
  title: string;
  slug: string;
  excerpt: string;
  bodyHtml: string;
  status: ResourceArticleStatus;
  changeNote: string | null;
  editorName: string | null;
  createdAt: string;
}

export interface ResourcePublicationLogDTO {
  id: string;
  articleId: string | null;
  articleSlug: string | null;
  articleTitle: string | null;
  action:
    | 'published_manual'
    | 'published_cron'
    | 'scheduled'
    | 'rescheduled'
    | 'schedule_cancelled'
    | 'unpublished'
    | 'archived'
    | 'restored'
    | 'cron_failed';
  triggerSource: 'admin' | 'cron' | 'system';
  status: 'succeeded' | 'failed' | 'skipped';
  scheduledFor: string | null;
  executedAt: string;
  errorMessage: string | null;
}

export interface ResourceOverviewStatsDTO {
  total: number;
  published: number;
  draft: number;
  scheduled: number;
  archived: number;
  recentlyUpdated: number;
  upcomingNext7Days: number;
}

export interface CreateResourceArticleInput {
  title: string;
  slug?: string;
  excerpt?: string;
  bodyHtml: string;
  featuredImageUrl?: string | null;
  imageAlt?: string;
  authorName?: string;
  category?: string;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  status?: 'draft' | 'scheduled' | 'published';
  isFeatured?: boolean;
  scheduledAt?: string | null;
  scheduledDate?: string;
  scheduledTime?: string;
  relatedArticleIds?: string[];
  changeNote?: string;
}

export interface UpdateResourceArticleInput {
  title?: string;
  slug?: string;
  excerpt?: string;
  bodyHtml?: string;
  featuredImageUrl?: string | null;
  imageAlt?: string;
  authorName?: string;
  category?: string;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  isFeatured?: boolean;
  relatedArticleIds?: string[];
  changeNote?: string;
}

export interface BulkScheduleItemInput {
  articleId: string;
  scheduledAt?: string | null;
  scheduledDate?: string;
  scheduledTime?: string;
}

export function slugifyResourceTitle(input: string): string {
  return String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 140);
}

export function isValidResourceSlug(slug: string): boolean {
  if (!slug || slug.length < 2 || slug.length > 160) return false;
  if (RESERVED_RESOURCE_SLUGS.has(slug)) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

export function normalizeResourceTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of tags) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, 48);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(tag);
    if (cleaned.length >= 12) break;
  }
  return cleaned;
}

export const MAX_RESOURCE_BODY_HTML_LENGTH = 80_000;

function decodeBasicHtmlEntities(raw: string): string {
  return String(raw || '')
    .replace(/&#(\d+);?/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&colon;/gi, ':')
    .replace(/&tab;/gi, '\t')
    .replace(/&newline;/gi, '\n')
    .replace(/&amp;/gi, '&');
}

function hasControlOrBackslash(raw: string): boolean {
  return /[\u0000-\u001F\u007F\\]/.test(raw);
}

export function validateFeaturedImageUrl(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  if (trimmed.length > 600) {
    throw new Error('Featured image URL must be 600 characters or fewer.');
  }
  if (hasControlOrBackslash(trimmed)) {
    throw new Error('Featured image URL contains unsupported control characters or backslashes.');
  }
  // Allow site-relative public asset paths such as /resources-covers/web-design.jpg
  if (/^\/[a-zA-Z0-9/_\-.]+$/.test(trimmed) && !trimmed.startsWith('//') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Featured image URL must use https://, http://, or a valid site-relative / path.');
    }
    return parsed.toString();
  } catch {
    throw new Error('Featured image URL must be a valid https:// URL or / path.');
  }
}

export function validateCanonicalUrl(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (trimmed.length > 500) {
    throw new Error('Canonical URL must be 500 characters or fewer.');
  }
  if (hasControlOrBackslash(trimmed)) {
    throw new Error('Canonical URL contains unsupported control characters or backslashes.');
  }
  if (/^\/[a-zA-Z0-9/_\-.]*$/.test(trimmed) && !trimmed.startsWith('//') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Canonical URL must start with https://, http://, or /.');
    }
    return parsed.toString();
  } catch {
    throw new Error('Canonical URL must be a valid URL or / path.');
  }
}

/**
 * Strips HTML tags into plain normalized text for excerpt fallback & reading-time calculation.
 */
export function stripHtmlToText(html: string): string {
  return String(html || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function calculateReadingTimeMinutes(htmlOrText: string): number {
  const plain = stripHtmlToText(htmlOrText);
  if (!plain) return 1;
  const words = plain.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(120, Math.ceil(words / 220)));
}

const ALLOWED_TAGS = new Set([
  'h2',
  'h3',
  'h4',
  'p',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'code',
  'pre',
]);

const VOID_TAGS = new Set(['br', 'hr', 'img']);

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeHref(raw: string): boolean {
  const decoded = decodeBasicHtmlEntities(raw);
  const clean = decoded.replace(/[\u0000-\u0020\u007F]+/g, '').trim();
  if (!clean || clean.includes('\\')) return false;
  if (clean.startsWith('#')) {
    return /^#[a-zA-Z0-9_-]+$/.test(clean);
  }
  if (clean.startsWith('/')) {
    return !clean.startsWith('//') && !clean.includes('..');
  }
  const lower = clean.toLowerCase();
  return lower.startsWith('https://') || lower.startsWith('http://') || lower.startsWith('mailto:');
}

function isSafeImgSrc(raw: string): boolean {
  const decoded = decodeBasicHtmlEntities(raw);
  const clean = decoded.replace(/[\u0000-\u0020\u007F]+/g, '').trim();
  if (!clean || clean.includes('\\')) return false;
  if (clean.startsWith('/')) {
    return !clean.startsWith('//') && !clean.includes('..');
  }
  const lower = clean.toLowerCase();
  return lower.startsWith('https://') || lower.startsWith('http://');
}

function extractTagAttributes(attrString: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(attrString)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = val;
  }
  return attrs;
}

/**
 * Strict XSS-safe editorial HTML allowlist sanitizer.
 * Removes dangerous elements (<script>, <iframe>, <svg>, <style>, event handlers,
 * entity-obfuscated javascript:/data: URLs) while preserving clean editorial HTML formatting.
 */
export function sanitizeResourceHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';

  // Iteratively remove comments and paired dangerous blocks to fixed point FIRST
  // so reconstructed tags like <scr<script></script>ipt>alert(1)</scr<script></script>ipt>
  // collapse and get stripped as a full block including inner script text.
  let cleaned = rawHtml;
  for (let pass = 0; pass < 5; pass++) {
    const prev = cleaned;
    cleaned = cleaned
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<\s*(script|style|iframe|object|embed|svg|math|noscript|template|form|textarea|select|button)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '');
    if (cleaned === prev) break;
  }
  // Then remove any remaining unpaired or self-closing dangerous tags
  for (let pass = 0; pass < 5; pass++) {
    const prev = cleaned;
    cleaned = cleaned.replace(
      /<\s*\/?\s*(script|style|iframe|object|embed|svg|math|noscript|template|form|input|textarea|select|button|meta|link|base)\b[^>]*\/?>/gi,
      ''
    );
    if (cleaned === prev) break;
  }

  // Rewrite every remaining tag strictly against ALLOWED_TAGS and allowlisted attributes
  cleaned = cleaned.replace(/<\s*(\/?)\s*([a-zA-Z0-9-]+)([^>]*)>/g, (_full, slash, rawTagName, rawAttrs) => {
    const tag = String(rawTagName || '').toLowerCase();
    // Promote accidental h1 inside article body to h2 so page retains single semantic H1
    const normalizedTag = tag === 'h1' ? 'h2' : tag;
    if (!ALLOWED_TAGS.has(normalizedTag)) {
      return '';
    }

    const isClosing = slash === '/';
    if (isClosing) {
      if (VOID_TAGS.has(normalizedTag)) return '';
      return `</${normalizedTag}>`;
    }

    const attrs = extractTagAttributes(String(rawAttrs || ''));

    if (normalizedTag === 'a') {
      const href = (attrs.href || '').trim();
      if (!isSafeHref(href)) {
        // Strip unsafe href completely so no broken jump or script URI remains while keeping balanced markup
        return '<a rel="nofollow noreferrer">';
      }
      const decodedHref = decodeBasicHtmlEntities(href).trim();
      const isExternal = /^https?:\/\//i.test(decodedHref);
      const safeHref = escapeAttr(decodedHref);
      return isExternal
        ? `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">`
        : `<a href="${safeHref}">`;
    }

    if (normalizedTag === 'img') {
      const src = (attrs.src || '').trim();
      if (!isSafeImgSrc(src)) {
        return '';
      }
      const decodedSrc = decodeBasicHtmlEntities(src).trim();
      const safeSrc = escapeAttr(decodedSrc);
      const safeAlt = escapeAttr((attrs.alt || 'Article illustration').trim().slice(0, 300));
      return `<img src="${safeSrc}" alt="${safeAlt}" loading="lazy" />`;
    }

    if (VOID_TAGS.has(normalizedTag)) {
      return `<${normalizedTag} />`;
    }

    if (normalizedTag === 'th' && (attrs.scope === 'col' || attrs.scope === 'row')) {
      return `<th scope="${attrs.scope}">`;
    }

    return `<${normalizedTag}>`;
  });

  return cleaned.trim();
}

/**
 * Formats a UTC ISO timestamp in South Africa Standard Time (Africa/Johannesburg).
 */
export function formatSastDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const formatted = new Intl.DateTimeFormat('en-ZA', {
    timeZone: RESOURCE_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
  return `${formatted} SAST`;
}

export function formatSastDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-ZA', {
    timeZone: RESOURCE_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function getSastDateKey(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: RESOURCE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) return '';
  return `${year}-${month}-${day}`;
}

export function getSastMonthKey(dateOrIso: Date | string): string {
  const dateKey = getSastDateKey(dateOrIso);
  return dateKey ? dateKey.slice(0, 7) : '';
}

export function toSastDateAndTimeInputs(iso: string | null | undefined): { date: string; time: string } {
  const fallbackDate = getSastDateKey(new Date(Date.now() + 24 * 60 * 60 * 1000));
  if (!iso) return { date: fallbackDate, time: '08:00' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: fallbackDate, time: '08:00' };
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: RESOURCE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  let hour = parts.find((p) => p.type === 'hour')?.value || '08';
  if (hour === '24') hour = '00';
  const minute = parts.find((p) => p.type === 'minute')?.value || '00';
  return {
    date: `${year}-${month}-${day}`,
    time: `${hour}:${minute}`,
  };
}

/**
 * Converts a date (YYYY-MM-DD) + time (HH:MM) in Africa/Johannesburg (UTC+02:00)
 * OR a direct ISO string into a UTC ISO-8601 timestamp string.
 */
export function parseResourceScheduleToUtcIso(input: {
  scheduledAt?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
}): string | null {
  if (input.scheduledDate && /^\d{4}-\d{2}-\d{2}$/.test(input.scheduledDate.trim())) {
    const rawTime = (input.scheduledTime || '08:00').trim();
    if (!/^\d{2}:\d{2}(:\d{2})?$/.test(rawTime)) {
      return null;
    }
    const timePart = rawTime.length === 5 ? `${rawTime}:00` : rawTime;
    const d = new Date(`${input.scheduledDate.trim()}T${timePart}+02:00`);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  }
  if (input.scheduledAt && typeof input.scheduledAt === 'string' && input.scheduledAt.trim()) {
    const d = new Date(input.scheduledAt.trim());
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString();
  }
  return null;
}

/**
 * Computes deterministic auto-publish batch expectation text for Africa/Johannesburg.
 * Vercel Hobby daily cron executes once daily at 08:00 SAST (06:00 UTC).
 */
export function describeCronPublishWindow(scheduledAtIso: string): string {
  const dateKey = getSastDateKey(scheduledAtIso);
  const { time } = toSastDateAndTimeInputs(scheduledAtIso);
  if (!dateKey) return 'Published on next daily 08:00 SAST cron run';
  if (time <= '08:00') {
    return `Eligible during the ${dateKey} 08:00 SAST daily cron run`;
  }
  return `Scheduled after 08:00 SAST; goes live on the next 08:00 SAST daily cron run (or Publish Now anytime)`;
}
