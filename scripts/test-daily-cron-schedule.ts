import assert from 'node:assert/strict';
import fs from 'node:fs';

const vercelConfig = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as {
  crons?: Array<{ path: string; schedule: string }>;
  schedules?: Record<string, { path: string; schedule: string; requestMethod?: string; timezone?: string }>;
};
const schedules = vercelConfig.schedules || {};

assert.equal(schedules['email-outbox-retry']?.path, '/api/cron/process-email-outbox', 'Email retry schedule targets the protected outbox endpoint');
assert.equal(schedules['email-outbox-retry']?.schedule, '*/15 * * * *', 'Email retries run at the supported 15-minute Hobby cadence');
assert.equal(schedules['email-outbox-retry']?.requestMethod, 'POST', 'Email retry schedule invokes the registered POST handler');
assert.equal(schedules['monthly-renewals']?.path, '/api/cron/process-renewals', 'Monthly renewals remain scheduled');
assert.equal(schedules['monthly-renewals']?.schedule, '0 6 * * *', 'Monthly renewal check remains daily at its previous UTC time');
assert.equal(schedules['follow-up-reminders']?.path, '/api/cron/process-followup-reminders', 'CRM follow-up automation remains scheduled');
assert.equal(schedules['follow-up-reminders']?.schedule, '0 8 * * *', 'CRM follow-up automation remains daily at its previous UTC time');
assert.equal(Object.keys(schedules).length, 3, 'Exactly three intended production schedules are registered');
assert.equal((vercelConfig.crons || []).length, 0, 'Legacy Vercel Cron entries are removed to prevent duplicate executions');

const appSource = fs.readFileSync('server/app.ts', 'utf8');
assert.ok(appSource.includes("app.get('/api/cron/process-followup-reminders', handleCronFollowupReminders);"), 'Follow-up cron endpoint is registered');
assert.ok(appSource.includes('runFollowupAutomationsAndReminders(supabase)'), 'Follow-up cron uses the authoritative Supabase automation service');
assert.ok(appSource.includes("const configuredSecret = (process.env.CRON_SECRET || process.env.SCHEDULE_SECRET || '').trim();"), 'Scheduled jobs require the configured production cron secret');
assert.ok(appSource.includes("const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';"), 'Scheduled HTTP paths can authenticate with Vercel CRON_SECRET bearer authorization');
assert.ok(appSource.includes("app.post('/api/cron/process-email-outbox', handleCronEmailOutbox);"), 'Email outbox endpoint exposes the POST method used by Vercel Schedules');
assert.ok(appSource.includes('if (!verifyCronAuth(req, res)) return;'), 'Scheduled email worker rejects unauthenticated invocations');
assert.ok(appSource.includes('processEmailOutbox(supabase, 10)'), 'Scheduled email worker processes a bounded batch of ten messages');


const intervalStart = appSource.indexOf('// Local development fallback only.');
const intervalEnd = appSource.indexOf('\n\n  return app;', intervalStart);
assert.ok(intervalStart >= 0 && intervalEnd > intervalStart, 'Local renewal fallback block exists');
const intervalBlock = appSource.slice(intervalStart, intervalEnd);
assert.ok(intervalBlock.includes("if (process.env.NODE_ENV !== 'production')"), 'Background renewal interval is disabled in production');
const supabaseCall = intervalBlock.indexOf('await processMonthlyRenewalsInSupabase(supabase)');
const localCall = intervalBlock.indexOf('dbManager.processMonthlyRenewals()');
const elseBranch = intervalBlock.indexOf('} else {', supabaseCall);
assert.ok(supabaseCall >= 0 && elseBranch > supabaseCall && localCall > elseBranch, 'Local JSON renewal processing is mutually exclusive with Supabase');

console.log('DAILY CRON SCHEDULE & RENEWAL SOURCE-OF-TRUTH: ALL TESTS PASSED');
