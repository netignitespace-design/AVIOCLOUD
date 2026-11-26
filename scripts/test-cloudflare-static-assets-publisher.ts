import assert from 'node:assert/strict';
import {
  CloudflareStaticAssetsPublisher,
  getAvioCloudflareWorkerName,
} from '../server/cloudflareStaticAssetsPublisher';

const accountId = 'a8eacd2c2de2a535a64488bbc08a80b4';
const versionId = '123e4567-e89b-42d3-a456-426614174000';
const calls: Array<{ method: string; path: string; authorization?: string }> = [];
let workerUploaded = false;
let uploadedManifest: Record<string, { hash: string; size: number }> | undefined;
let workerMetadata: Record<string, any> | undefined;
let uploadedFields: string[] = [];
const deploymentBodies: Array<Record<string, any>> = [];

const json = (result: unknown, status = 200) => new Response(JSON.stringify({ success: true, errors: [], result }), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

const fetcher: typeof fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const method = (init.method || 'GET').toUpperCase();
  calls.push({ method, path: url.pathname + url.search, authorization: new Headers(init.headers).get('Authorization') || undefined });

  if (url.pathname.endsWith('/assets-upload-session') && method === 'POST') {
    const body = JSON.parse(String(init.body));
    uploadedManifest = body.manifest;
    return json({ jwt: 'upload-session-jwt', buckets: [Object.values(body.manifest).map((item: any) => item.hash)] });
  }

  if (url.pathname.endsWith('/workers/assets/upload') && method === 'POST') {
    const form = init.body as FormData;
    uploadedFields = Array.from(form.keys());
    for (const key of uploadedFields) {
      const part = form.get(key);
      assert.ok(part instanceof Blob);
      assert.ok(part.type.length > 0, 'Each asset part must preserve its MIME type.');
      const base64 = await part.text();
      assert.match(base64, /^[A-Za-z0-9+/]+=*$/);
    }
    return json({ jwt: 'completed-assets-jwt' }, 201);
  }

  if (/\/workers\/scripts\/[^/]+\/versions$/.test(url.pathname) && method === 'GET') {
    return json({ items: workerUploaded ? [{ id: versionId, number: 1 }] : [] });
  }

  if (/\/workers\/scripts\/[^/]+\/deployments$/.test(url.pathname) && method === 'GET') {
    return json({ deployments: [] });
  }

  if (/\/workers\/scripts\/[^/]+$/.test(url.pathname) && method === 'PUT') {
    const form = init.body as FormData;
    const metadataPart = form.get('metadata');
    assert.ok(metadataPart instanceof Blob);
    workerMetadata = JSON.parse(await metadataPart.text());
    workerUploaded = true;
    return json({ id: 'avio-site-test' });
  }

  if (/\/workers\/scripts\/[^/]+\/deployments$/.test(url.pathname) && method === 'POST') {
    const body = JSON.parse(String(init.body));
    deploymentBodies.push(body);
    return json({ id: 'deployment-' + deploymentBodies.length });
  }

  throw new Error('Unexpected mocked Cloudflare request: ' + method + ' ' + url.pathname);
};

const publisher = new CloudflareStaticAssetsPublisher({ accountId, apiToken: 'test-token-not-real', fetcher });
const workerName = getAvioCloudflareWorkerName('ABC-123-site');
assert.equal(workerName, 'avio-site-abc123site');

const result = await publisher.deploy({
  workerName,
  releaseId: 'release-001',
  commitSha: 'a'.repeat(40),
  files: {
    'index.html': '<!doctype html><title>AVIO</title>',
    '404.html': '<h1>Not found</h1>',
    'assets/hero.png': Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  },
});

assert.equal(result.workerName, workerName);
assert.equal(result.releaseId, 'release-001');
assert.equal(result.versionId, versionId);
assert.equal(result.deploymentId, 'deployment-1');
assert.equal(result.uploadedFileCount, 4, 'The release marker must be included in every deployment.');
assert.ok(result.totalBytes > 0);
assert.ok(uploadedManifest);
assert.ok(uploadedManifest['/index.html']);
assert.ok(uploadedManifest['/assets/hero.png']);
assert.ok(uploadedManifest['/_avio/release.json']);
assert.equal(uploadedFields.length, 4);
assert.ok(calls.some((call) => call.path.endsWith('/workers/assets/upload?base64=true') && call.authorization === 'Bearer upload-session-jwt'));
assert.ok(workerMetadata);
assert.equal(workerMetadata.assets.jwt, 'completed-assets-jwt');
assert.equal(workerMetadata.assets.config.html_handling, 'auto-trailing-slash');
assert.equal(workerMetadata.assets.config.not_found_handling, '404-page');
assert.equal(workerMetadata.annotations['workers/commit_sha'], 'a'.repeat(40));
assert.deepEqual(deploymentBodies[0].versions, [{ version_id: versionId, percentage: 100 }]);

const rollback = await publisher.rollback(workerName, versionId, 'Restore previous release');
assert.equal(rollback.deploymentId, 'deployment-2');
assert.deepEqual(deploymentBodies[1].versions, [{ version_id: versionId, percentage: 100 }]);

await assert.rejects(
  () => publisher.deploy({ workerName, files: { '../escape.html': 'bad' } }),
  /unsafe file path/,
);
await assert.rejects(
  () => publisher.rollback(workerName, 'not-a-version'),
  /version ID is invalid/,
);

console.log('Cloudflare Workers Static Assets publisher contract checks passed.');
