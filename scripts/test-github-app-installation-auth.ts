import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import {
  createGitHubAppJwt,
  createGitHubInstallationToken,
  readGitHubAppConfiguration,
  readGitHubRepositoryOwnerConfiguration,
} from '../server/githubAppInstallationAuth';

const { privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const config = {
  appId: '123456',
  installationId: '987654',
  privateKey,
};
const now = 1_800_000_000;
const jwt = createGitHubAppJwt(config, now);
const [headerPart, payloadPart, signaturePart] = jwt.split('.');
assert.equal(jwt.split('.').length, 3);
assert.deepEqual(JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8')), { alg: 'RS256', typ: 'JWT' });
const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
assert.equal(payload.iss, config.appId);
assert.equal(payload.iat, now - 60);
assert.equal(payload.exp, now + 8 * 60);
const verifier = createVerify('RSA-SHA256');
verifier.update(headerPart + '.' + payloadPart);
verifier.end();
assert.equal(verifier.verify((await import('node:crypto')).createPublicKey(privateKey), Buffer.from(signaturePart, 'base64url')), true);

let capturedUrl = '';
let capturedHeaders: Headers | undefined;
let capturedBody = '';
const token = await createGitHubInstallationToken(config, {
  nowSeconds: now,
  fetcher: async (input, init) => {
    capturedUrl = String(input);
    capturedHeaders = new Headers(init?.headers);
    capturedBody = String(init?.body || '');
    return new Response(JSON.stringify({
      token: 'ghs_' + 'x'.repeat(40),
      expires_at: '2027-02-01T00:00:00Z',
    }), { status: 201, headers: { 'Content-Type': 'application/json' } });
  },
});
assert.equal(capturedUrl, 'https://api.github.com/app/installations/987654/access_tokens');
assert.equal(capturedHeaders?.get('Accept'), 'application/vnd.github+json');
assert.deepEqual(JSON.parse(capturedBody), { permissions: { administration: 'write', contents: 'write' } });
assert.match(capturedHeaders?.get('Authorization') || '', /^Bearer /);
assert.equal(token.token, 'ghs_' + 'x'.repeat(40));
assert.equal(token.expiresAt, '2027-02-01T00:00:00Z');

await assert.rejects(() => createGitHubInstallationToken(config, {
  nowSeconds: now,
  fetcher: async () => new Response(JSON.stringify({ token: 'ghs_' + 'y'.repeat(40), expires_at: '2026-01-01T00:00:00Z' }), { status: 201 }),
}), /invalid installation-token response/);

await assert.rejects(() => createGitHubInstallationToken(config, {
  fetcher: async () => new Response('sensitive provider detail', { status: 403 }),
}), /status 403/);

assert.throws(() => readGitHubAppConfiguration({}), /App ID/);
assert.throws(() => readGitHubRepositoryOwnerConfiguration({ GITHUB_REPOSITORY_OWNER: 'avio' }), /owner type/);
assert.deepEqual(readGitHubRepositoryOwnerConfiguration({
  GITHUB_REPOSITORY_OWNER: 'avio-cloud',
  GITHUB_REPOSITORY_OWNER_TYPE: 'organization',
}), { owner: 'avio-cloud', ownerType: 'organization' });

console.log('GitHub App JWT signing, installation-token exchange and configuration checks passed.');
