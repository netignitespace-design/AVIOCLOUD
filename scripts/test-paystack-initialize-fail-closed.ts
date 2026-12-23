import assert from 'node:assert/strict';
import { handlePaystackInitializeRequest } from '../server/paystackRoutes.js';

async function run() {
  const originalNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  let providerCalls = 0;
  const responseState: { statusCode: number; body: any } = { statusCode: 200, body: null };
  const response: any = {
    status(code: number) { responseState.statusCode = code; return response; },
    json(body: any) { responseState.body = body; return response; },
  };

  try {
    await handlePaystackInitializeRequest({
      clientUser: {
        id: '11111111-1111-4111-8111-111111111111',
        authUserId: '11111111-1111-4111-8111-111111111111',
        role: 'admin',
        availableRoles: ['admin'],
      },
      body: { invoiceId: '22222222-2222-4222-8222-222222222222' },
      headers: {},
      protocol: 'https',
      get: () => 'aviocloud.space',
    } as any, response, {
      supabaseAdmin: null,
      gateway: {
        createCheckoutSession: async () => {
          providerCalls += 1;
          throw new Error('Provider must not be called when Supabase is unavailable.');
        },
      },
    });

    assert.equal(responseState.statusCode, 503);
    assert.equal(responseState.body?.success, false);
    assert.equal(providerCalls, 0);
    console.log('[PASS] Production Paystack initialization fails closed with HTTP 503 before local invoice lookup or provider contact.');
  } finally {
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
