import assert from 'node:assert/strict';
import { createFollowupReminderNotificationOnce } from '../server/followupsService.js';

function createMockSupabase() {
  const tables: Record<string, any[]> = {
    notifications: [],
    crm_followups: [{
      id: '11111111-1111-4111-8111-111111111111',
      title: 'Prepare client proposal',
      priority: 'high',
      scheduled_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      reminder_sent_at: null,
    }],
  };
  let failMarkerOnce = true;
  const client: any = {
    tables,
    from(table: string) {
      let operation: 'select' | 'insert' | 'update' = 'select';
      let payload: any;
      const filters: Array<(row: any) => boolean> = [];
      let limitCount: number | undefined;
      const execute = () => {
        const rows = tables[table];
        if (!rows) return { data: null, error: { message: `Missing table ${table}` } };
        const matches = rows.filter((row) => filters.every((filter) => filter(row)));
        if (operation === 'insert') {
          const inserted = { id: `notification-${rows.length + 1}`, created_at: new Date().toISOString(), ...payload };
          rows.push(inserted);
          return { data: inserted, error: null };
        }
        if (operation === 'update') {
          if (table === 'crm_followups' && failMarkerOnce) {
            failMarkerOnce = false;
            return { data: null, error: { message: 'Simulated reminder marker write failure', code: 'XX000' } };
          }
          matches.forEach((row) => Object.assign(row, payload));
          return { data: matches, error: null };
        }
        const selected = limitCount === undefined ? matches : matches.slice(0, limitCount);
        return { data: selected.map((row) => ({ ...row })), error: null };
      };
      const builder: any = {
        select() { return builder; },
        insert(value: any) { operation = 'insert'; payload = value; return builder; },
        update(value: any) { operation = 'update'; payload = value; return builder; },
        eq(column: string, value: any) { filters.push((row) => row[column] === value); return builder; },
        is(column: string, value: any) { filters.push((row) => value === null ? row[column] == null : row[column] === value); return builder; },
        gte(column: string, value: string) { filters.push((row) => String(row[column]) >= value); return builder; },
        limit(value: number) { limitCount = value; return builder; },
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
  const supabase = createMockSupabase();
  const followup = supabase.tables.crm_followups[0];
  const nowIso = new Date().toISOString();

  await assert.rejects(
    () => createFollowupReminderNotificationOnce(supabase, followup, null, nowIso),
    (error: any) => error?.message === 'Simulated reminder marker write failure',
  );
  assert.equal(supabase.tables.notifications.length, 1);
  assert.equal(
    supabase.tables.notifications[0].idempotency_key,
    `followup-reminder:${followup.id}:${followup.scheduled_at}`,
  );
  assert.equal(followup.reminder_sent_at, null);
  console.log('[PASS] Reminder notifications use a stable database idempotency key even when the marker write fails.');

  const marked = await createFollowupReminderNotificationOnce(supabase, followup, null, nowIso);
  assert.equal(marked, true);
  assert.equal(supabase.tables.notifications.length, 1);
  assert.equal(followup.reminder_sent_at, nowIso);
  console.log('[PASS] A later run reconciles the existing notification without duplicating it.');

  const duplicate = await createFollowupReminderNotificationOnce(supabase, followup, null, nowIso);
  assert.equal(duplicate, false);
  assert.equal(supabase.tables.notifications.length, 1);
  console.log('[PASS] Already-marked reminders are not counted or sent twice.');
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
