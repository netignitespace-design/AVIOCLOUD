import assert from 'node:assert/strict';
import fs from 'node:fs';

const vercelConfig = JSON.parse(fs.readFileSync('vercel.json', 'utf8')) as {
  crons?: Array<{ path: string; schedule: string }>;
  schedules?: Record<string, unknown>;
  git?: { deploymentEnabled?: boolean };
};
const crons = vercelConfig.crons || [];

assert.equal('schedules' in vercelConfig, false, 'Non-standard schedules object is not used by Vercel');
assert.equal(crons.length, 1, 'Hobby plan uses one combined cron job within the two-job limit');
assert.equal(crons[0]?.path, '/api/cron/run-daily-operations', 'The daily cron targets the combined operations worker');
assert.equal(crons[0]?.schedule, '0 6 * * *', 'The combined worker runs once daily at 06:00 UTC');
assert.equal(vercelConfig.git?.deploymentEnabled, false, 'Automatic deployments remain disabled');

const appSource = fs.readFileSync('server/app.ts', 'utf8');
assert.ok(appSource.includes("app.get('/api/cron/run-daily-operations', handleCronDailyOperations);"), 'Vercel Cron uses the registered GET endpoint');
assert.ok(appSource.includes('processMonthlyRenewalsInSupabase(supabase)'), 'Daily worker processes subscription renewals');
assert.ok(appSource.includes('processEmailOutbox(supabase, 10)'), 'Daily worker processes a bounded transactional email batch');
assert.ok(appSource.includes('processPendingDirectOrderFulfillments(supabase, 5)'), 'Daily worker retries pending direct-order fulfilment');
assert.ok(appSource.includes('runFollowupAutomationsAndReminders(supabase)'), 'Daily worker runs CRM follow-up automation');
assert.ok(appSource.includes("const configuredSecret = (process.env.CRON_SECRET || process.env.SCHEDULE_SECRET || '').trim();"), 'Scheduled jobs require the configured production cron secret');
assert.ok(appSource.includes("const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : '';"), 'Scheduled HTTP paths can authenticate with Vercel CRON_SECRET bearer authorization');
assert.ok(appSource.includes('if (!verifyCronAuth(req, res)) return;'), 'Daily worker rejects unauthenticated invocations');

const intervalStart = appSource.indexOf('// Local development fallback only.');
const intervalEnd = appSource.indexOf('\n\n  return app;', intervalStart);
assert.ok(intervalStart >= 0 && intervalEnd > intervalStart, 'Local renewal fallback block exists');
const intervalBlock = appSource.slice(intervalStart, intervalEnd);
assert.ok(intervalBlock.includes("if (process.env.NODE_ENV !== 'production')"), 'Background renewal interval is disabled in production');
const supabaseCall = intervalBlock.indexOf('await processMonthlyRenewalsInSupabase(supabase)');
const localCall = intervalBlock.indexOf('dbManager.processMonthlyRenewals()');
const elseBranch = intervalBlock.indexOf('} else {', supabaseCall);
assert.ok(supabaseCall >= 0 && elseBranch > supabaseCall && localCall > elseBranch, 'Local JSON renewal processing is mutually exclusive with Supabase');

console.log('VERCEL HOBBY DAILY OPERATIONS CRON: ALL TESTS PASSED');
