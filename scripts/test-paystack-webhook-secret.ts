import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { paystackPaymentGateway } from '../server/paystackPaymentGateway.js';

const originalNodeEnv = process.env.NODE_ENV;
const originalWebhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
const originalSecretKey = process.env.PAYSTACK_SECRET_KEY;

function modernSignature(body: Buffer, timestamp: number, secret: string): string {
  return crypto
    .createHmac('sha512', secret)
    .update(`${timestamp}.`)
    .update(body)
    .digest('hex');
}

function legacySignature(body: Buffer, secret: string): string {
  return crypto.createHmac('sha512', secret).update(body).digest('hex');
}

try {
  const body = Buffer.from(
    '{ "event":"charge.success", "data": { "reference":"test-reference", "amount":1500 } }',
    'utf8',
  );
  const now = 1_800_000_000;
  const timestamp = now;
  const webhookSecret = 'whsec_unit_test_signing_secret';
  const secretKey = 'sk_test_unit_test_legacy_secret';
  const validModern = modernSignature(body, timestamp, webhookSecret);

  // Hosted production must fail closed when neither signing secret nor API key exists.
  process.env.NODE_ENV = 'production';
  delete process.env.PAYSTACK_WEBHOOK_SECRET;
  delete process.env.PAYSTACK_SECRET_KEY;
  const missingSecret = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp},v1=whk_test:${validModern}`,
    undefined,
    now,
  );
  assert.equal(missingSecret.valid, false);
  assert.equal(missingSecret.reason, 'Paystack webhook signing secret not configured.');

  process.env.NODE_ENV = 'test';
  process.env.PAYSTACK_WEBHOOK_SECRET = webhookSecret;
  process.env.PAYSTACK_SECRET_KEY = secretKey;

  // Current timestamp-bound Paystack-Signature format.
  const valid = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp},v1=whk_test:${validModern}`,
    undefined,
    now,
  );
  assert.equal(valid.valid, true);
  assert.equal(valid.event, 'charge.success');
  assert.equal(valid.data?.reference, 'test-reference');

  // Accept any valid v1 during signing-secret rotation.
  const rotationSignature = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp},v1=whk_old:${'0'.repeat(128)},v1=whk_new:${validModern}`,
    undefined,
    now,
  );
  assert.equal(rotationSignature.valid, true);

  const stale = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp - 301},v1=whk_test:${modernSignature(body, timestamp - 301, webhookSecret)}`,
    undefined,
    now,
  );
  assert.equal(stale.valid, false);
  assert.match(stale.reason || '', /300-second/);

  const future = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp + 301},v1=whk_test:${modernSignature(body, timestamp + 301, webhookSecret)}`,
    undefined,
    now,
  );
  assert.equal(future.valid, false);
  assert.match(future.reason || '', /300-second/);

  const duplicateTimestamp = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp},t=${timestamp},v1=whk_test:${validModern}`,
    undefined,
    now,
  );
  assert.equal(duplicateTimestamp.valid, false);

  const missingKeyId = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp},v1=:${validModern}`,
    undefined,
    now,
  );
  assert.equal(missingKeyId.valid, false);

  const malformedHex = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp},v1=whk_test:not-hex`,
    undefined,
    now,
  );
  assert.equal(malformedHex.valid, false);

  const tampered = paystackPaymentGateway.verifyPaystackWebhook(
    Buffer.concat([body, Buffer.from(' ', 'utf8')]),
    `t=${timestamp},v1=whk_test:${validModern}`,
    undefined,
    now,
  );
  assert.equal(tampered.valid, false);

  // Deprecated X-Paystack-Signature remains supported during migration.
  const validLegacy = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    undefined,
    legacySignature(body, secretKey),
    now,
  );
  assert.equal(validLegacy.valid, true);

  // A present but invalid modern signature must not fall back to a valid legacy signature.
  const noDowngrade = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    `t=${timestamp},v1=whk_test:${'0'.repeat(128)}`,
    legacySignature(body, secretKey),
    now,
  );
  assert.equal(noDowngrade.valid, false);

  // An explicitly present but empty modern header is malformed, not absent;
  // it must not permit a downgrade to a valid legacy signature.
  const emptyModernNoDowngrade = paystackPaymentGateway.verifyPaystackWebhook(
    body,
    '',
    legacySignature(body, secretKey),
    now,
  );
  assert.equal(emptyModernNoDowngrade.valid, false);
  assert.match(emptyModernNoDowngrade.reason || '', /Malformed Paystack-Signature/);

  console.log('Paystack modern and legacy webhook signature tests passed.');
} finally {
  if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalNodeEnv;

  if (originalWebhookSecret === undefined) delete process.env.PAYSTACK_WEBHOOK_SECRET;
  else process.env.PAYSTACK_WEBHOOK_SECRET = originalWebhookSecret;

  if (originalSecretKey === undefined) delete process.env.PAYSTACK_SECRET_KEY;
  else process.env.PAYSTACK_SECRET_KEY = originalSecretKey;
}
