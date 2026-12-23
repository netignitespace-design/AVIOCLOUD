import assert from 'node:assert/strict';
import {
  deliverQueuedEmail,
  processEmailOutbox,
  queueAndAttemptTransactionalEmail,
} from '../server/emailService.js';

type Row = Record<string, any>;

function createMockSupabase(seed: Record<string, Row[]>) {
  const tables = structuredClone(seed);
  const client: any = {
    tables,
    from(table: string) {
      let operation: 'select' | 'insert' | 'update' = 'select';
      let payload: any;
      const filters: Array<(row: Row) => boolean> = [];
      const execute = () => {
        const rows = tables[table];
        if (!rows) return { data: null, error: { message: `Missing table ${table}` } };
        if (operation === 'insert') {
          const candidate = Array.isArray(payload) ? payload[0] : payload;
          if (table === 'email_outbox' && rows.some((row) => row.idempotency_key === candidate.idempotency_key)) {
            return { data: null, error: { code: '23505', message: 'duplicate idempotency key' } };
          }
          const inserted = Array.isArray(payload) ? payload : [payload];
          const saved = inserted.map((item) => ({ id: item.id || `row-${rows.length + 1}`, ...item }));
          rows.push(...saved);
          return { data: saved, error: null };
        }
        const matching = rows.filter((row) => filters.every((filter) => filter(row)));
        if (operation === 'update') {
          matching.forEach((row) => Object.assign(row, payload));
          return { data: matching, error: null };
        }
        return { data: matching.map((row) => ({ ...row })), error: null };
      };
      const builder: any = {
        select() { if (operation !== 'update' && operation !== 'insert') operation = 'select'; return builder; },
        insert(value: any) { operation = 'insert'; payload = value; return builder; },
        update(value: any) { operation = 'update'; payload = value; return builder; },
        eq(column: string, value: any) { filters.push((row) => row[column] === value); return builder; },
        is(column: string, value: any) { filters.push((row) => value === null ? row[column] == null : row[column] === value); return builder; },
        in(column: string, values: any[]) { filters.push((row) => values.includes(row[column])); return builder; },
        lte(column: string, value: string) { filters.push((row) => String(row[column]) <= value); return builder; },
        lt(column: string, value: string) { filters.push((row) => String(row[column]) < value); return builder; },
        or(expression: string) { const match = expression.match(/^next_attempt_at\.is\.null,next_attempt_at\.lte\.(.+)$/); if (match) filters.push((row) => row.next_attempt_at == null || String(row.next_attempt_at) <= match[1]); return builder; },
        order() { return builder; },
        limit() { return builder; },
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

async function run() {
  const originalApiKey = process.env.RESEND_API_KEY;
  const originalFetch = globalThis.fetch;
  process.env.RESEND_API_KEY = 'test-only-placeholder';
  let fetchCalls = 0;
  let timeoutSignalObserved = false;
  globalThis.fetch = (async (_input: any, init?: any) => {
    fetchCalls += 1;
    timeoutSignalObserved = Boolean(init?.signal);
    return new Response(JSON.stringify({ id: 'resend-test-message' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const future = new Date(Date.now() + 60_000).toISOString();
    const due = new Date(Date.now() - 1_000).toISOString();
    const supabase = createMockSupabase({
      email_outbox: [{
        id: 'outbox-future',
        idempotency_key: 'future-key',
        recipient_email: 'test@example.com',
        recipient_name: null,
        subject: 'Retry test',
        html_body: '<p>Test</p>',
        text_body: null,
        email_type: 'general_notification',
        status: 'pending',
        attempts: 1,
        max_attempts: 5,
        next_attempt_at: future,
        metadata: {},
      }],
      email_delivery_events: [],
    });

    const futureAttempt = await deliverQueuedEmail(supabase, 'outbox-future');
    assert.equal(futureAttempt, false);
    assert.equal(fetchCalls, 0);
    assert.equal(supabase.tables.email_outbox[0].status, 'pending');
    console.log('[PASS] A future next_attempt_at prevents provider delivery.');

    supabase.tables.email_outbox[0].next_attempt_at = due;
    const dueAttempt = await deliverQueuedEmail(supabase, 'outbox-future');
    assert.equal(dueAttempt, true);
    assert.equal(fetchCalls, 1);
    assert.equal(supabase.tables.email_outbox[0].status, 'sent');
    assert.equal(supabase.tables.email_outbox[0].attempts, 2);
    assert.equal(timeoutSignalObserved, true);
    console.log('[PASS] Due retry is atomically claimed, delivered once and sent with a bounded timeout signal.');

    const immediateSupabase = createMockSupabase({
      email_outbox: [{
        id: 'outbox-immediate',
        idempotency_key: 'immediate-key',
        recipient_email: 'test@example.com',
        recipient_name: null,
        subject: 'Immediate delivery test',
        html_body: '<p>Test</p>',
        text_body: null,
        email_type: 'general_notification',
        status: 'pending',
        attempts: 0,
        max_attempts: 5,
        next_attempt_at: null,
        metadata: {},
      }],
      email_delivery_events: [],
    });
    const immediateAttempt = await deliverQueuedEmail(immediateSupabase, 'outbox-immediate');
    assert.equal(immediateAttempt, true);
    assert.equal(immediateSupabase.tables.email_outbox[0].status, 'sent');
    assert.equal(fetchCalls, 2);
    console.log('[PASS] New outbox rows with NULL next_attempt_at remain immediately deliverable.');

    const workerSupabase = createMockSupabase({
      email_outbox: [{
        id: 'outbox-worker-null',
        idempotency_key: 'worker-null-key',
        recipient_email: 'test@example.com',
        recipient_name: null,
        subject: 'Worker null timestamp test',
        html_body: '<p>Test</p>',
        text_body: null,
        email_type: 'general_notification',
        status: 'pending',
        attempts: 0,
        max_attempts: 5,
        next_attempt_at: null,
        updated_at: new Date().toISOString(),
        metadata: {},
      }],
      email_delivery_events: [],
    });
    const workerResult = await processEmailOutbox(workerSupabase, 5);
    assert.equal(workerResult.processed, 1);
    assert.equal(workerResult.sent, 1);
    assert.equal(workerSupabase.tables.email_outbox[0].status, 'sent');
    console.log('[PASS] The scheduled outbox worker selects and delivers legacy NULL next_attempt_at rows.');

    const duplicateFuture = new Date(Date.now() + 60_000).toISOString();
    const duplicateSupabase = createMockSupabase({
      email_outbox: [{
        id: 'outbox-duplicate',
        idempotency_key: 'same-request',
        recipient_email: 'test@example.com',
        recipient_name: null,
        subject: 'Existing queued message',
        html_body: '<p>Existing</p>',
        text_body: null,
        email_type: 'general_notification',
        status: 'pending',
        attempts: 1,
        max_attempts: 5,
        next_attempt_at: duplicateFuture,
        metadata: {},
      }],
      email_delivery_events: [],
    });
    const beforeDuplicate = fetchCalls;
    const duplicateResult = await queueAndAttemptTransactionalEmail(duplicateSupabase, {
      idempotencyKey: 'same-request',
      to: 'test@example.com',
      subject: 'Existing queued message',
      html: '<p>Existing</p>',
      type: 'general_notification',
    });
    assert.equal(duplicateResult.duplicate, true);
    assert.equal(duplicateResult.sent, false);
    assert.equal(fetchCalls, beforeDuplicate);
    console.log('[PASS] Duplicate idempotent enqueue does not bypass the existing retry schedule.');

    // Simulate a provider call that outlives its processing lease. A recovery
    // worker reclaims the row while the original request is still in flight.
    const originalWorkerFetch = globalThis.fetch;
    let signalFetchStarted!: () => void;
    let finishProviderRequest!: (response: Response) => void;
    const providerStarted = new Promise<void>((resolve) => { signalFetchStarted = resolve; });
    const providerResponse = new Promise<Response>((resolve) => { finishProviderRequest = resolve; });
    globalThis.fetch = (async () => {
      signalFetchStarted();
      return providerResponse;
    }) as typeof fetch;
    const leaseSupabase = createMockSupabase({
      email_outbox: [{
        id: 'outbox-lease-fence',
        idempotency_key: 'lease-fence-key',
        recipient_email: 'test@example.com',
        recipient_name: null,
        subject: 'Lease fencing test',
        html_body: '<p>Test</p>',
        text_body: null,
        email_type: 'general_notification',
        status: 'pending',
        attempts: 0,
        max_attempts: 5,
        next_attempt_at: due,
        updated_at: due,
        metadata: {},
      }],
      email_delivery_events: [],
    });
    const staleWorker = deliverQueuedEmail(leaseSupabase, 'outbox-lease-fence');
    await providerStarted;
    const reclaimedAt = new Date(Date.now() + 1_000).toISOString();
    Object.assign(leaseSupabase.tables.email_outbox[0], {
      status: 'processing',
      updated_at: reclaimedAt,
      attempts: 2,
    });
    finishProviderRequest(new Response(JSON.stringify({ id: 'stale-worker-message' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }));
    const staleWorkerResult = await staleWorker;
    assert.equal(staleWorkerResult, false);
    assert.equal(leaseSupabase.tables.email_outbox[0].status, 'processing');
    assert.equal(leaseSupabase.tables.email_outbox[0].updated_at, reclaimedAt);
    assert.equal(leaseSupabase.tables.email_outbox[0].provider_message_id, undefined);
    globalThis.fetch = originalWorkerFetch;
    console.log('[PASS] A stale email worker cannot overwrite a row reclaimed by a newer worker.');

    // A stale provider failure must not reset a row that a newer worker has reclaimed.
    let signalFailureFetchStarted!: () => void;
    let rejectProviderRequest!: (error: Error) => void;
    const failureFetchStarted = new Promise<void>((resolve) => { signalFailureFetchStarted = resolve; });
    const failingProviderResponse = new Promise<Response>((_resolve, reject) => { rejectProviderRequest = reject; });
    const fetchBeforeStaleFailure = globalThis.fetch;
    globalThis.fetch = (async () => {
      signalFailureFetchStarted();
      return failingProviderResponse;
    }) as typeof fetch;
    const failureSupabase = createMockSupabase({
      email_outbox: [{
        id: 'outbox-stale-failure',
        idempotency_key: 'stale-failure-key',
        recipient_email: 'test@example.com',
        recipient_name: null,
        subject: 'Stale worker failure test',
        html_body: '<p>Test</p>',
        text_body: null,
        email_type: 'general_notification',
        status: 'pending',
        attempts: 0,
        max_attempts: 5,
        next_attempt_at: due,
        updated_at: due,
        metadata: {},
      }],
      email_delivery_events: [],
    });
    const staleFailureWorker = deliverQueuedEmail(failureSupabase, 'outbox-stale-failure');
    await failureFetchStarted;
    const failureReclaimedAt = new Date(Date.now() + 2_000).toISOString();
    Object.assign(failureSupabase.tables.email_outbox[0], {
      status: 'pending',
      updated_at: failureReclaimedAt,
      attempts: 2,
      next_attempt_at: due,
    });
    rejectProviderRequest(new Error('simulated stale provider failure'));
    const staleFailureResult = await staleFailureWorker;
    assert.equal(staleFailureResult, false);
    assert.equal(failureSupabase.tables.email_outbox[0].status, 'pending');
    assert.equal(failureSupabase.tables.email_outbox[0].updated_at, failureReclaimedAt);
    assert.equal(failureSupabase.tables.email_outbox[0].last_error, undefined);
    globalThis.fetch = fetchBeforeStaleFailure;
    console.log('[PASS] A stale worker failure cannot overwrite a newer worker claim or retry state.');

    const staleUpdatedAt = new Date(Date.now() - 11 * 60 * 1000).toISOString();
    const recoverySupabase = createMockSupabase({
      email_outbox: [{
        id: 'outbox-abandoned-processing',
        idempotency_key: 'abandoned-processing-key',
        recipient_email: 'test@example.com',
        recipient_name: null,
        subject: 'Abandoned worker recovery test',
        html_body: '<p>Test</p>',
        text_body: null,
        email_type: 'general_notification',
        status: 'processing',
        attempts: 5,
        max_attempts: 5,
        next_attempt_at: due,
        updated_at: staleUpdatedAt,
        metadata: {},
      }],
      email_delivery_events: [],
    });
    const recoveryResult = await processEmailOutbox(recoverySupabase, 5);
    assert.equal(recoveryResult.processed, 0);
    assert.equal(recoveryResult.sent, 0);
    assert.equal(recoverySupabase.tables.email_outbox[0].status, 'pending');
    assert.ok(Date.parse(recoverySupabase.tables.email_outbox[0].updated_at) > Date.parse(staleUpdatedAt));
    console.log('[PASS] An abandoned processing lease is recovered without exceeding the attempt limit.');

  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalApiKey;
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
