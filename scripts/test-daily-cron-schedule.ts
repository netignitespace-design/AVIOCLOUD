import assert from 'node:assert/strict';
import fs from 'node:fs';

const vercelConfig = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as {
  crons?: Array<{ path: string; schedule: string }>;
};
const crons = vercelConfig.crons || [];
const cronByPath = new Map(crons.map((cron) => [cron.path, cron.schedule]));

assert.equal(cronByPath.get('/api/cron/process-renewals'), '0 6 * * *', 'Monthly renewals remain scheduled daily');
assert.equal(cronByPath.get('/api/cron/process-email-outbox'), '0 7 * * *', 'Transactional email retry worker remains scheduled daily');
assert.equal(cronByPath.get('/api/cron/process-followup-reminders'), '0 8 * * *', 'CRM follow-up automation is scheduled daily');
assert.equal(crons.length, 3, 'Exactly the three intended daily production cron jobs are registered');

const appSource = fs.readFileSync('server/app.ts', 'utf8');
assert.ok(appSource.includes("app.get('/api/cron/process-followup-reminders', handleCronFollowupReminders);"), 'Follow-up cron endpoint is registered');
assert.ok(appSource.includes('runFollowupAutomationsAndReminders(supabase)'), 'Follow-up cron uses the authoritative Supabase automation service');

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
