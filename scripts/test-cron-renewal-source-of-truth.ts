import assert from 'node:assert/strict';
import { createExpressApp } from '../server/app.js';
import { dbManager } from '../server/db.js';

async function run() {
  const envKeys = ['NODE_ENV', 'CRON_SECRET', 'SCHEDULE_SECRET', 'SUPABASE_URL', 'VITE_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
  const previousEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  const originalRenewalHandler = (dbManager as any).processMonthlyRenewals;
  let localRenewalHandlerCalled = false;

  try {
    // Force a production request with no privileged Supabase credentials.
    process.env.NODE_ENV = 'production';
    process.env.CRON_SECRET = 'cron-source-of-truth-test-secret';
    process.env.SCHEDULE_SECRET = '';
    process.env.SUPABASE_URL = '';
    process.env.VITE_SUPABASE_URL = '';
    process.env.SUPABASE_SERVICE_ROLE_KEY = '';

    (dbManager as any).processMonthlyRenewals = () => {
      localRenewalHandlerCalled = true;
      return { success: true, processedCount: 1, invoices: [] };
    };

    const app = createExpressApp();
    const server = app.listen(0);
    const address = server.address() as { port: number };

    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/cron/process-renewals`, {
        headers: { Authorization: 'Bearer cron-source-of-truth-test-secret' },
      });
      const body = await response.json() as { success?: boolean; error?: string };

      assert.equal(response.status, 503, 'Production renewal cron fails closed when Supabase service credentials are missing');
      assert.equal(body.success, false, 'Unavailable production renewal cron never reports success');
      assert.equal(localRenewalHandlerCalled, false, 'Production renewal cron never falls back to the local JSON database');
      console.log('CRON RENEWAL SOURCE-OF-TRUTH: ALL TESTS PASSED');
    } finally {
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  } finally {
    (dbManager as any).processMonthlyRenewals = originalRenewalHandler;
    for (const key of envKeys) {
      if (previousEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousEnv[key];
    }
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
