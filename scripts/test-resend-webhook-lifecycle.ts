import { getTransactionalSender, processResendWebhook, wrapAvioEmail } from '../server/emailService.js';

type Row = Record<string, any>;

function createMockSupabase(seed: Record<string, Row[]>) {
  const tables = structuredClone(seed);
  let failNextOutboxUpdate = false;
  let beforeNextOutboxUpdate: (() => void) | null = null;
  const client: any = {
    failNextOutboxUpdate() { failNextOutboxUpdate = true; },
    beforeNextOutboxUpdate(callback: () => void) { beforeNextOutboxUpdate = callback; },
    tables,
    from(table: string) {
      let operation: 'select' | 'insert' | 'update' = 'select';
      let payload: any = null;
      const filters: Array<(row: Row) => boolean> = [];
      const execute = () => {
        const rows = tables[table];
        if (!rows) return { data: null, error: { message: `Missing table ${table}` } };
        if (operation === 'insert') {
          const inserted = Array.isArray(payload) ? payload : [payload];
          for (const item of inserted) rows.push({ id: item.id || `row-${rows.length + 1}`, ...item });
          return { data: inserted, error: null };
        }
        const matching = rows.filter((row) => filters.every((filter) => filter(row)));
        if (operation === 'update') {
          if (table === 'email_outbox' && failNextOutboxUpdate) {
            failNextOutboxUpdate = false;
            return { data: null, error: { message: 'Simulated outbox update failure.' } };
          }
          if (table === 'email_outbox' && beforeNextOutboxUpdate) {
            const callback = beforeNextOutboxUpdate;
            beforeNextOutboxUpdate = null;
            callback();
          }
          const currentMatching = rows.filter((row) => filters.every((filter) => filter(row)));
          currentMatching.forEach((row) => Object.assign(row, payload));
          return { data: currentMatching, error: null };
        }
        return { data: matching.map((row) => ({ ...row })), error: null };
      };
      const builder: any = {
        select() { if (operation !== 'update' && operation !== 'insert') operation = 'select'; return builder; },
        insert(value: any) { operation = 'insert'; payload = value; return builder; },
        update(value: any) { operation = 'update'; payload = value; return builder; },
        eq(column: string, value: any) { filters.push((row) => row[column] === value); return builder; },
        is(column: string, value: any) { filters.push((row) => value === null ? row[column] == null : row[column] === value); return builder; },
        async maybeSingle() {
          const result = execute();
          return { data: Array.isArray(result.data) ? result.data[0] || null : result.data, error: result.error };
        },
        async single() {
          const result = execute();
          return { data: Array.isArray(result.data) ? result.data[0] || null : result.data, error: result.error };
        },
        then(resolve: (value: any) => void, reject?: (error: any) => void) {
          try { resolve(execute()); } catch (error) { reject?.(error); }
        },
      };
      return builder;
    },
  };
  return client;
}

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(`[FAIL] ${message}`);
  console.log(`[PASS] ${message}`);
}

async function run() {
  const brandedHtml = wrapAvioEmail('<h1>Account update</h1><p>Test content.</p>');
  assert(brandedHtml.includes('data-avio-email-shell="true"'), 'Transactional emails use the shared AVIO CLOUD email frame');
  assert(brandedHtml.includes('AVIO<span style="color:#ff5a1f;">CLOUD</span>'), 'Transactional email frame uses the AVIO CLOUD wordmark');
  assert(brandedHtml.includes('<h1>Account update</h1>'), 'Shared email frame preserves the original message content');
  assert(wrapAvioEmail(brandedHtml) === brandedHtml, 'Shared email frame does not wrap an already branded message twice');
  const billingSender = getTransactionalSender('payment_confirmation');
  assert(billingSender.from.includes('billing@aviocloud.space') && billingSender.replyTo === 'billing@aviocloud.space', 'Payment emails use the billing sender and reply-to');
  const accountSender = getTransactionalSender('client_invitation');
  assert(accountSender.from.includes('accounts@aviocloud.space') && accountSender.replyTo === 'accounts@aviocloud.space', 'Account invitations use the accounts sender and reply-to');
  const affiliateSender = getTransactionalSender('affiliate_application');
  assert(affiliateSender.from.includes('affiliates@aviocloud.space') && affiliateSender.replyTo === 'affiliates@aviocloud.space', 'Affiliate emails use the affiliates sender and reply-to');
  const supportSender = getTransactionalSender('support_ticket_update');
  assert(supportSender.from.includes('support@aviocloud.space') && supportSender.replyTo === 'support@aviocloud.space', 'Support emails use the support sender and reply-to');
  const defaultSender = getTransactionalSender('general_enquiry');
  assert(defaultSender.from.includes('hello@aviocloud.space') && defaultSender.replyTo === 'hello@aviocloud.space', 'Unclassified emails use the general sender and reply-to');
  const managementEnquiry = getTransactionalSender('management_enquiry', 'prospect@example.com');
  assert(managementEnquiry.from.includes('hello@aviocloud.space') && managementEnquiry.replyTo === 'prospect@example.com', 'Management enquiry replies go to the validated prospect address');
  const designEnquiryInvalid = getTransactionalSender('design_enquiry', 'bad address\\r\\nBcc:attacker@example.com');
  assert(designEnquiryInvalid.replyTo === 'hello@aviocloud.space', 'Invalid enquiry reply-to values are ignored');
  const paymentReplyOverride = getTransactionalSender('payment_confirmation', 'attacker@example.com');
  assert(paymentReplyOverride.replyTo === 'billing@aviocloud.space', 'External reply-to overrides are ignored for transactional billing email');
  const invitationReplyOverride = getTransactionalSender('client_invitation', 'attacker@example.com');
  assert(invitationReplyOverride.replyTo === 'accounts@aviocloud.space', 'External reply-to overrides are ignored for account invitations');
  const supabase = createMockSupabase({
    email_outbox: [{
      id: 'outbox-1',
      provider_message_id: 'resend-message-1',
      delivery_status: 'unknown',
      updated_at: null,
    }],
    email_delivery_events: [],
  });

  const delivered = await processResendWebhook(supabase, {
    id: 'svix-delivered-1',
    type: 'email.delivered',
    data: { email_id: 'resend-message-1', created_at: '2026-11-17T00:00:00.000Z' },
  });
  assert(delivered.received && delivered.matched && !delivered.duplicate, 'Delivered event is accepted and matched to its outbox row');
  assert(supabase.tables.email_outbox[0].delivery_status === 'delivered', 'Delivered event updates outbox delivery status');
  assert(supabase.tables.email_delivery_events[0].email_outbox_id === 'outbox-1', 'Delivery event persists the matching outbox foreign key');

  const delayed = await processResendWebhook(supabase, {
    id: 'svix-delayed-1',
    type: 'email.delivery_delayed',
    data: { email_id: 'resend-message-1', created_at: '2026-11-17T00:01:00.000Z' },
  });
  assert(delayed.matched && supabase.tables.email_outbox[0].delivery_status === 'delivered', 'Delayed event cannot downgrade a delivered message');

  const bounced = await processResendWebhook(supabase, {
    id: 'svix-bounced-1',
    type: 'email.bounced',
    data: { email_id: 'resend-message-1', created_at: '2026-11-17T00:02:00.000Z' },
  });
  assert(bounced.matched && supabase.tables.email_outbox[0].delivery_status === 'bounced', 'Bounce event updates the outbox status');

  const lowerPriorityRace = createMockSupabase({
    email_outbox: [{
      id: 'outbox-race-lower',
      provider_message_id: 'resend-message-race-lower',
      delivery_status: 'unknown',
      updated_at: null,
    }],
    email_delivery_events: [],
  });
  lowerPriorityRace.beforeNextOutboxUpdate(() => {
    // Another concurrent webhook commits a higher-ranked bounce after our read.
    lowerPriorityRace.tables.email_outbox[0].delivery_status = 'bounced';
  });
  const racedDelivered = await processResendWebhook(lowerPriorityRace, {
    id: 'svix-race-delivered',
    type: 'email.delivered',
    data: { email_id: 'resend-message-race-lower', created_at: '2026-11-17T00:02:30.000Z' },
  });
  assert(racedDelivered.matched && lowerPriorityRace.tables.email_outbox[0].delivery_status === 'bounced',
    'A delayed lower-priority CAS cannot overwrite a concurrent bounce');

  const higherPriorityRace = createMockSupabase({
    email_outbox: [{
      id: 'outbox-race-higher',
      provider_message_id: 'resend-message-race-higher',
      delivery_status: 'unknown',
      updated_at: null,
    }],
    email_delivery_events: [],
  });
  higherPriorityRace.beforeNextOutboxUpdate(() => {
    // Another concurrent webhook commits delivered after our initial read.
    higherPriorityRace.tables.email_outbox[0].delivery_status = 'delivered';
  });
  const racedComplaint = await processResendWebhook(higherPriorityRace, {
    id: 'svix-race-complained',
    type: 'email.complained',
    data: { email_id: 'resend-message-race-higher', created_at: '2026-11-17T00:02:45.000Z' },
  });
  assert(racedComplaint.matched && higherPriorityRace.tables.email_outbox[0].delivery_status === 'complained',
    'A higher-priority event retries after a CAS conflict and takes precedence');

  const complained = await processResendWebhook(supabase, {
    id: 'svix-complained-1',
    type: 'email.complained',
    data: { email_id: 'resend-message-1', created_at: '2026-11-17T00:03:00.000Z' },
  });
  assert(complained.matched && supabase.tables.email_outbox[0].delivery_status === 'complained', 'Complaint event takes precedence over earlier delivery states');

  const countBeforeDuplicate = supabase.tables.email_delivery_events.length;
  const duplicate = await processResendWebhook(supabase, {
    id: 'svix-complained-1',
    type: 'email.complained',
    data: { email_id: 'resend-message-1', created_at: '2026-11-17T00:03:00.000Z' },
  });
  assert(duplicate.duplicate && supabase.tables.email_delivery_events.length === countBeforeDuplicate, 'Duplicate provider event is idempotently ignored');

  const replaySupabase = createMockSupabase({
    email_outbox: [{
      id: 'outbox-replay',
      provider_message_id: 'resend-message-replay',
      delivery_status: 'unknown',
      updated_at: null,
    }],
    email_delivery_events: [],
  });
  replaySupabase.failNextOutboxUpdate();
  const replayPayload = {
    id: 'svix-replay-after-partial-failure',
    type: 'email.delivered',
    data: { email_id: 'resend-message-replay', created_at: '2026-11-17T00:04:00.000Z' },
  };
  let firstReplayFailed = false;
  try {
    await processResendWebhook(replaySupabase, replayPayload);
  } catch {
    firstReplayFailed = true;
  }
  assert(firstReplayFailed && replaySupabase.tables.email_delivery_events.length === 1 &&
    replaySupabase.tables.email_outbox[0].delivery_status === 'unknown',
    'Webhook event remains recorded when the first outbox reconciliation fails');
  const recoveredReplay = await processResendWebhook(replaySupabase, replayPayload);
  assert(recoveredReplay.duplicate && recoveredReplay.matched &&
    replaySupabase.tables.email_delivery_events.length === 1 &&
    replaySupabase.tables.email_outbox[0].delivery_status === 'delivered',
    'Duplicate webhook replay repairs an outbox update without inserting a second event');

  let missingIdRejected = false;
  try {
    await processResendWebhook(supabase, {
      type: 'email.delivered',
      data: { email_id: 'resend-message-1' },
    });
  } catch {
    missingIdRejected = true;
  }
  assert(missingIdRejected, 'Webhook event without verified provider event ID is rejected');

  console.log('RESEND WEBHOOK DELIVERY LIFECYCLE: ALL TESTS PASSED');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
