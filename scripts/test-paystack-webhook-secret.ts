import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { paystackPaymentGateway } from '../server/paystackPaymentGateway.js';

const originalNodeEnv = process.env.NODE_ENV;
const originalWebhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
const originalSecretKey = process.env.PAYSTACK_SECRET_KEY;

try {
  // Hosted production must fail closed when no explicit webhook secret is configured.
  process.env.NODE_ENV = 'production';
  delete process.env.PAYSTACK_WEBHOOK_SECRET;
  delete process.env.PAYSTACK_SECRET_KEY;

  const body = JSON.stringify({ event: 'charge.success', data: { reference: 'test-reference' } });
  const fallbackAttempt = paystackPaymentGateway.verifyPaystackWebhook(body, 'not-a-valid-signature');
  assert.equal(fallbackAttempt.valid, false);
  assert.equal(fallbackAttempt.reason, 'Paystack webhook signing secret not configured.');

  // Non-production verification is allowed only with an explicitly supplied secret.
  process.env.NODE_ENV = 'test';
  process.env.PAYSTACK_WEBHOOK_SECRET = 'unit-test-explicit-webhook-secret';
  const signature = crypto
    .createHmac('sha512', process.env.PAYSTACK_WEBHOOK_SECRET)
    .update(Buffer.from(body, 'utf8'))
    .digest('hex');

  const configuredAttempt = paystackPaymentGateway.verifyPaystackWebhook(body, signature);
  assert.equal(configuredAttempt.valid, true);
  assert.equal(configuredAttempt.event, 'charge.success');
  assert.equal(configuredAttempt.data?.reference, 'test-reference');

  const tamperedAttempt = paystackPaymentGateway.verifyPaystackWebhook(
    body + ' ',
    signature,
  );
  assert.equal(tamperedAttempt.valid, false);

  console.log('Paystack webhook signing-secret tests passed.');
} finally {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;

  if (originalWebhookSecret === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
  else process.env.PAYSTACK_WEBHOOK_SECRET = originalWebhookSecret;

  if (originalSecretKey === undefined) delete process.env.PAYSTACK_SECRET_KEY;
  else process.env.PAYSTACK_SECRET_KEY = originalSecretKey;
}
