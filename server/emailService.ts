import type { SupabaseClient } from '@supabase/supabase-js';

const RESEND_API_URL = 'https://api.resend.com/emails';
const RESEND_REQUEST_TIMEOUT_MS = 15_000;
const DEFAULT_FROM = 'AVIO CLOUD <hello@aviocloud.space>';

export type TransactionalEmailInput = {
  idempotencyKey: string;
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  type: string;
  metadata?: Record<string, unknown>;
};

type OutboxRow = {
  id: string;
  recipient_email: string;
  recipient_name: string | null;
  subject: string;
  html_body: string;
  text_body: string | null;
  email_type: string;
  attempts: number;
  max_attempts: number;
  idempotency_key: string;
  metadata?: Record<string, unknown>;
};

function cleanString(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function retryAt(attempt: number): string {
  const delayMs = Math.min(60 * 60 * 1000, 60_000 * Math.pow(2, Math.max(0, attempt - 1)));
  return new Date(Date.now() + delayMs).toISOString();
}

/**
 * Shared AVIO CLOUD email frame. The live website uses a typographic AVIOCLOUD
 * wordmark, so transactional messages use the same wordmark rather than an
 * unrelated provider logo. All styling is inline for email-client compatibility.
 */
export function wrapAvioEmail(content: string): string {
  if (content.includes('data-avio-email-shell')) return content;
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AVIO CLOUD</title></head>
<body style="margin:0;padding:0;background-color:#eef1f5;font-family:Arial,Helvetica,sans-serif;color:#172438;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">A secure message from AVIO CLOUD.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#eef1f5;padding:32px 12px;">
    <tr><td align="center">
      <table data-avio-email-shell="true" role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:620px;background:#ffffff;border:1px solid #e1e6ed;border-radius:16px;overflow:hidden;">
        <tr><td style="background:#101827;padding:25px 32px 22px;border-bottom:3px solid #ff5a1f;">
          <div style="font-size:21px;line-height:1.2;font-weight:800;letter-spacing:1.4px;color:#ffffff;">AVIO<span style="color:#ff5a1f;">CLOUD</span></div>
        </td></tr>
        <tr><td style="padding:34px 32px 30px;font-size:15px;line-height:1.7;color:#344256;">${content}</td></tr>
        <tr><td style="padding:20px 32px;background:#f7f8fa;border-top:1px solid #e8edf2;">
          <div style="font-size:12px;line-height:1.6;color:#68778a;">AVIO CLOUD · <a href="https://aviocloud.space" style="color:#172438;text-decoration:none;">aviocloud.space</a></div>
          <div style="margin-top:4px;font-size:11px;line-height:1.6;color:#8793a2;">This is an automated account message. If you need assistance, contact <a href="mailto:support@aviocloud.space" style="color:#526984;">support@aviocloud.space</a>.</div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const EMAIL_SENDER_BY_TYPE: Array<{ match: RegExp; from: string; replyTo: string }> = [
  { match: /invoice|payment|billing|receipt/i, from: 'AVIO CLOUD Billing <billing@aviocloud.space>', replyTo: 'billing@aviocloud.space' },
  { match: /invitation|activation|account|password|onboarding/i, from: 'AVIO CLOUD Accounts <accounts@aviocloud.space>', replyTo: 'accounts@aviocloud.space' },
  { match: /affiliate/i, from: 'AVIO CLOUD Affiliates <affiliates@aviocloud.space>', replyTo: 'affiliates@aviocloud.space' },
  { match: /support|ticket/i, from: 'AVIO CLOUD Support <support@aviocloud.space>', replyTo: 'support@aviocloud.space' },
  { match: /security|admin/i, from: 'AVIO CLOUD Security <security@aviocloud.space>', replyTo: 'security@aviocloud.space' },
  { match: /notification|alert|cron|system/i, from: 'AVIO CLOUD Notifications <notifications@aviocloud.space>', replyTo: 'support@aviocloud.space' },
];

export function getTransactionalSender(emailType: string, requestedReplyTo?: string): { from: string; replyTo: string } {
  const match = EMAIL_SENDER_BY_TYPE.find((entry) => entry.match.test(cleanString(emailType, 80)));
  const sender = match
    ? { from: match.from, replyTo: match.replyTo }
    : { from: DEFAULT_FROM, replyTo: 'hello@aviocloud.space' };

  // Enquiry notifications intentionally reply to the prospect. Only accept a plain,
  // validated address for these two internal notification types.
  const cleanReplyTo = cleanString(requestedReplyTo, 320);
  if (
    /^(management_enquiry|design_enquiry)$/i.test(cleanString(emailType, 80)) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanReplyTo)
  ) {
    return { ...sender, replyTo: cleanReplyTo };
  }
  return sender;
}

function getResendConfig(emailType: string, requestedReplyTo?: string) {
  const apiKey = cleanString(process.env.RESEND_API_KEY, 500);
  const sender = getTransactionalSender(emailType, requestedReplyTo);
  if (!apiKey) throw new Error('RESEND_API_KEY is not configured on the server.');
  if (!/@aviocloud\.space(?:>|$)/i.test(sender.from)) {
    throw new Error('Transactional sender must use an approved @aviocloud.space address.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender.replyTo)) {
    throw new Error('Transactional reply-to must be a valid email address.');
  }
  return { apiKey, ...sender };
}

/** Queue first, then attempt delivery. A duplicate idempotency key never creates a second email. */
export async function queueTransactionalEmail(
  supabase: SupabaseClient,
  input: TransactionalEmailInput
): Promise<{ queued: boolean; duplicate: boolean; id: string }> {
  const to = cleanString(input.to, 320).toLowerCase();
  const subject = cleanString(input.subject, 200);
  const idempotencyKey = cleanString(input.idempotencyKey, 200);
  const type = cleanString(input.type, 80);
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error('A valid recipient email is required.');
  if (!subject || !idempotencyKey || !type || !input.html) throw new Error('Email subject, idempotency key, type, and HTML body are required.');

  const row = {
    idempotency_key: idempotencyKey,
    recipient_email: to,
    recipient_name: cleanString(input.toName, 120) || null,
    subject,
    html_body: wrapAvioEmail(input.html),
    text_body: cleanString(input.text, 20_000) || null,
    email_type: type,
    next_attempt_at: new Date().toISOString(),
    metadata: { ...(input.metadata || {}), ...(input.replyTo ? { replyTo: cleanString(input.replyTo, 320) } : {}) },
  };
  const { data, error } = await supabase.from('email_outbox').insert(row).select('id').single();
  if (!error && data?.id) return { queued: true, duplicate: false, id: data.id };

  if (error?.code === '23505') {
    const { data: existing, error: lookupError } = await supabase
      .from('email_outbox').select('id').eq('idempotency_key', idempotencyKey).single();
    if (lookupError || !existing?.id) throw lookupError || error;
    return { queued: true, duplicate: true, id: existing.id };
  }
  throw error || new Error('Unable to queue transactional email.');
}

/** Sends one queued record. Provider secrets and raw provider errors are never returned to clients. */
export async function deliverQueuedEmail(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data: row, error: readError } = await supabase
    .from('email_outbox').select('*').eq('id', id).single();
  if (readError || !row) throw readError || new Error('Queued email was not found.');
  if (row.status === 'sent') return true;
  if (row.attempts >= row.max_attempts) return false;

  const claimAt = new Date();
  const claimAtIso = claimAt.toISOString();
  if (row.next_attempt_at) {
    const scheduledAt = Date.parse(row.next_attempt_at);
    if (!Number.isFinite(scheduledAt) || scheduledAt > claimAt.getTime()) return false;
  }

  let config: { apiKey: string; from: string; replyTo: string };
  try {
    config = getResendConfig(String(row.email_type || ''), cleanString(row.metadata?.replyTo, 320));
  } catch (configError) {
    await supabase.from('email_outbox').update({
      status: 'pending',
      next_attempt_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      last_error: cleanString(configError instanceof Error ? configError.message : 'Email provider configuration is missing.', 500),
      updated_at: new Date().toISOString(),
    }).eq('id', id).in('status', ['pending', 'failed']);
    return false;
  }

  // The claim timestamp is also a fencing token. If stale-lease recovery
  // reclaims this row while a provider request is still in flight, the old
  // worker can no longer overwrite the newer worker's state.
  let claimQuery = supabase.from('email_outbox').update({
    status: 'processing',
    attempts: row.attempts + 1,
    updated_at: claimAtIso,
  }).eq('id', id).in('status', ['pending', 'failed']);
  // New outbox rows may have NULL next_attempt_at. Treat NULL as immediately due
  // while keeping the status transition as the atomic single-worker claim.
  claimQuery = row.next_attempt_at
    ? claimQuery.lte('next_attempt_at', claimAtIso)
    : claimQuery.is('next_attempt_at', null);
  const { data: claimed, error: claimError } = await claimQuery.select('id').maybeSingle();
  if (claimError) throw claimError;
  // Conditional update is the worker claim: only one concurrent worker can send this row.
  if (!claimed?.id) return false;

  try {
    const { apiKey, from } = config;
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': cleanString((row as any).idempotency_key, 200),
      },
      body: JSON.stringify({
        from,
        to: [row.recipient_email],
        subject: row.subject,
        html: row.html_body,
        ...(row.text_body ? { text: row.text_body } : {}),
        reply_to: config.replyTo,
      }),
      signal: AbortSignal.timeout(RESEND_REQUEST_TIMEOUT_MS),
    });
    const payload = await response.json().catch(() => ({})) as { id?: string; message?: string };
    if (!response.ok || !payload.id) {
      throw new Error(`Resend request failed (HTTP ${response.status}): ${cleanString(payload.message, 300) || 'provider rejected request'}`);
    }
    const { data: completed, error: updateError } = await supabase.from('email_outbox').update({
      status: 'sent',
      provider_message_id: payload.id,
      sent_at: new Date().toISOString(),
      delivery_status: 'unknown',
      last_error: null,
      updated_at: new Date().toISOString(),
    }).eq('id', id).eq('status', 'processing').eq('updated_at', claimAtIso).select('id').maybeSingle();
    if (updateError) throw updateError;
    // A newer worker owns the row. Do not report this stale completion as saved.
    return Boolean(completed?.id);
  } catch (error) {
    const safeError = cleanString(error instanceof Error ? error.message : 'Email delivery failed.', 500);
    const attempts = Number(row.attempts || 0) + 1;
    const terminal = attempts >= Number(row.max_attempts || 5);
    const { error: updateError } = await supabase.from('email_outbox').update({
      status: terminal ? 'failed' : 'pending',
      next_attempt_at: retryAt(attempts),
      last_error: safeError,
      updated_at: new Date().toISOString(),
    }).eq('id', id).eq('status', 'processing').eq('updated_at', claimAtIso);
    if (updateError) throw updateError;
    return false;
  }
}

/** Processes a bounded batch. Safe to invoke from a protected cron/worker endpoint. */
export async function processEmailOutbox(supabase: SupabaseClient, limit = 20): Promise<{ processed: number; sent: number }> {
  const batchSize = Math.max(1, Math.min(50, Math.floor(Number(limit) || 20)));
  // Recover rows abandoned by a crashed worker after the ten-minute processing lease.
  const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { error: recoveryError } = await supabase.from('email_outbox')
    .update({ status: 'pending', next_attempt_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('status', 'processing')
    .lt('updated_at', staleBefore);
  if (recoveryError) throw recoveryError;

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase.from('email_outbox')
    .select('id')
    .in('status', ['pending', 'failed'])
    .or(`next_attempt_at.is.null,next_attempt_at.lte.${nowIso}`)
    .lt('attempts', 5)
    .order('created_at', { ascending: true })
    .limit(batchSize);
  if (error) throw error;
  let sent = 0;
  for (const item of data || []) {
    if (await deliverQueuedEmail(supabase, item.id)) sent += 1;
  }
  return { processed: (data || []).length, sent };
}


/** Queue and make a best-effort immediate delivery attempt; queued failures remain retryable. */
export async function queueAndAttemptTransactionalEmail(
  supabase: SupabaseClient,
  input: TransactionalEmailInput
): Promise<{ queued: boolean; duplicate: boolean; sent: boolean; id: string }> {
  const queued = await queueTransactionalEmail(supabase, input);
  if (queued.duplicate) {
    // A duplicate idempotency key must not bypass the existing row's retry
    // schedule. The outbox worker owns all subsequent attempts.
    const { data: existing, error } = await supabase
      .from('email_outbox').select('status').eq('id', queued.id).maybeSingle();
    if (error) throw error;
    if (!existing) throw new Error('Queued email was not found after duplicate lookup.');
    return { ...queued, sent: existing.status === 'sent' };
  }
  const sent = await deliverQueuedEmail(supabase, queued.id);
  return { ...queued, sent };
}

export function escapeEmailHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char] as string);
}


export async function processResendWebhook(
  supabase: SupabaseClient,
  payload: Record<string, any>
): Promise<{ received: boolean; duplicate: boolean; matched: boolean }> {
  const eventType = cleanString(payload.type, 100);
  const eventData = payload.data && typeof payload.data === 'object' ? payload.data : {};
  const eventId = cleanString(payload.id, 200);
  const messageId = cleanString(eventData.email_id || eventData.id, 200);
  if (!eventType || !eventId || !messageId) throw new Error('Resend webhook event is missing required identifiers.');

  const { data: existing, error: lookupError } = await supabase
    .from('email_delivery_events')
    .select('id, provider_message_id, event_type, occurred_at')
    .eq('provider_event_id', eventId)
    .maybeSingle();
  if (lookupError) throw lookupError;

  const eventMap: Record<string, string> = {
    'email.delivered': 'delivered',
    'email.bounced': 'bounced',
    'email.complained': 'complained',
    'email.delivery_delayed': 'delivery_delayed',
  };
  const deliveryStatus = eventMap[eventType];
  if (!deliveryStatus) return { received: true, duplicate: Boolean(existing?.id), matched: false };

  if (existing?.id && (
    existing.provider_message_id !== messageId ||
    existing.event_type !== eventType
  )) {
    throw new Error('Resend event ID was previously recorded with different event data.');
  }

  const { data: outbox, error: outboxError } = await supabase
    .from('email_outbox').select('id, delivery_status').eq('provider_message_id', messageId).maybeSingle();
  if (outboxError) throw outboxError;

  const occurredAt = existing?.occurred_at ||
    cleanString(eventData.created_at, 80) ||
    new Date().toISOString();
  let duplicate = Boolean(existing?.id);
  if (!duplicate) {
    const { error: eventInsertError } = await supabase.from('email_delivery_events').insert({
      provider_event_id: eventId,
      provider_message_id: messageId,
      email_outbox_id: outbox?.id || null,
      event_type: eventType,
      event_payload: payload,
      occurred_at: occurredAt,
    });
    if (eventInsertError && eventInsertError.code !== '23505') throw eventInsertError;
    if (eventInsertError?.code === '23505') duplicate = true;
  }

  if (outbox?.id) {
    const rank: Record<string, number> = { unknown: 0, delivery_delayed: 1, delivered: 2, bounced: 3, complained: 4 };
    const incomingRank = rank[deliveryStatus] ?? 0;
    const stamp = new Date(occurredAt).toISOString();
    const update: Record<string, unknown> = {
      delivery_status: deliveryStatus,
      last_event_at: stamp,
      updated_at: new Date().toISOString(),
    };
    if (deliveryStatus === 'delivered') update.delivered_at = stamp;
    if (deliveryStatus === 'bounced') update.bounced_at = stamp;
    if (deliveryStatus === 'complained') update.complained_at = stamp;

    // Compare-and-set the status observed in the database. If another webhook
    // wins first, re-read and re-evaluate precedence instead of overwriting it.
    // This preserves the rank ordering under concurrent delivery events.
    const maxStatusRetries = 5;
    let reconciled = false;
    for (let attempt = 0; attempt < maxStatusRetries; attempt += 1) {
      const { data: currentRow, error: currentError } = await supabase
        .from('email_outbox')
        .select('id, delivery_status, updated_at')
        .eq('id', outbox.id)
        .maybeSingle();
      if (currentError) throw currentError;
      if (!currentRow?.id) {
        reconciled = true;
        break;
      }

      const currentStatus = String(currentRow.delivery_status || 'unknown');
      const currentRank = rank[currentStatus] ?? 0;
      if (incomingRank < currentRank) {
        reconciled = true;
        break;
      }

      let updateQuery = supabase.from('email_outbox').update(update).eq('id', outbox.id);
      updateQuery = currentRow.delivery_status == null
        ? updateQuery.is('delivery_status', null)
        : updateQuery.eq('delivery_status', currentRow.delivery_status);
      updateQuery = currentRow.updated_at == null
        ? updateQuery.is('updated_at', null)
        : updateQuery.eq('updated_at', currentRow.updated_at);
      const { data: updated, error: updateError } = await updateQuery.select('id').maybeSingle();
      if (updateError) throw updateError;
      if (updated?.id) {
        reconciled = true;
        break;
      }
      // No row means the row version changed after our read. Retry from fresh state.
    }
    if (!reconciled) throw new Error('Resend delivery status changed repeatedly; webhook reconciliation should be retried.');
  }
  return { received: true, duplicate, matched: Boolean(outbox?.id) };
}
