import assert from 'node:assert/strict';
import {
  CloudflareStaticAssetsPublisher,
  getAvioCloudflareWorkerName,
} from '../server/cloudflareStaticAssetsPublisher';

const accountId = 'a8eacd2c2de2a535a64488bbc08a80b4';
const versionOne = '123e4567-e89b-42d3-a456-426614174000';
const versionTwo = '223e4567-e89b-42d3-a456-426614174001';
const previewToken = 'p'.repeat(43);
const calls: Array<{ method: string; path: string; authorization?: string }> = [];
const versions: Array<{ id: string; number: number }> = [];
const deployments: Array<{ id: string; created_on: string; versions: Array<{ version_id: string; percentage: number }> }> = [];
const metadataUploads: Array<Record<string, any>> = [];
const scriptUploadMethods: string[] = [];
let uploadedManifest: Record<string, { hash: string; size: number }> | undefined;
let uploadedFields: string[] = [];
let sessionCount = 0;
let markerRelease = 'release-002';
let workerExists = false;

const json = (result: unknown, status = 200) => new Response(JSON.stringify({ success: true, errors: [], result }), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

const fetcher: typeof fetch = async (input, init = {}) => {
  const url = new URL(String(input));
  const method = (init.method || 'GET').toUpperCase();
  if (url.hostname.endsWith('.workers.dev')) return new Response(JSON.stringify({ releaseId: markerRelease }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  calls.push({ method, path: url.pathname + url.search, authorization: new Headers(init.headers).get('Authorization') || undefined });

  if (url.pathname.endsWith('/workers/subdomain') && method === 'GET') return json({ subdomain: 'avio-preview' });

  if (/\/workers\/scripts\/[^/]+$/.test(url.pathname) && method === 'GET') {
    return workerExists ? json({ id: workerName }) : new Response(JSON.stringify({ success: false, errors: [{ message: 'Worker not found' }] }), { status: 404 });
  }

  if (url.pathname.endsWith('/assets-upload-session') && method === 'POST') {
    sessionCount += 1;
    const body = JSON.parse(String(init.body));
    uploadedManifest = body.manifest;
    if (sessionCount === 2) return json({ jwt: 'already-complete-jwt', buckets: [] });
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
    return json({ items: versions });
  }

  if (/\/workers\/scripts\/[^/]+\/deployments$/.test(url.pathname) && method === 'GET') {
    return json({ deployments });
  }

  if (/\/workers\/scripts\/[^/]+\/versions$/.test(url.pathname) && method === 'POST') {
    const form = init.body as FormData;
    const metadataPart = form.get('metadata');
    assert.ok(metadataPart instanceof Blob);
    const metadata = JSON.parse(await metadataPart.text());
    metadataUploads.push(metadata);
    const workerPart = form.get('worker.js');
    assert.ok(workerPart instanceof Blob);
    const workerSource = await workerPart.text();
    assert.match(workerSource, /env\.ASSETS\.fetch\(request\)/);
    assert.match(workerSource, /AVIO_PREVIEW_TOKEN/);
    assert.match(workerSource, /Preview access required/);
    scriptUploadMethods.push('POST');
    versions.unshift({ id: versionTwo, number: 2 });
    return json({ id: versionTwo });
  }

  if (/\/workers\/scripts\/[^/]+$/.test(url.pathname) && method === 'PUT') {
    const form = init.body as FormData;
    const metadataPart = form.get('metadata');
    assert.ok(metadataPart instanceof Blob);
    const metadata = JSON.parse(await metadataPart.text());
    metadataUploads.push(metadata);
    const workerPart = form.get('worker.js');
    assert.ok(workerPart instanceof Blob);
    const workerSource = await workerPart.text();
    assert.match(workerSource, /env\.ASSETS\.fetch\(request\)/);
    assert.match(workerSource, /AVIO_PREVIEW_TOKEN/);
    assert.match(workerSource, /Preview access required/);
    scriptUploadMethods.push('PUT');
    workerExists = true;
    versions.unshift({ id: versionOne, number: 1 });
    return json({ id: 'avio-site-test' });
  }

  if (/\/workers\/scripts\/[^/]+\/deployments$/.test(url.pathname) && method === 'POST') {
    const body = JSON.parse(String(init.body));
    deployments.unshift({
      id: 'deployment-' + (deployments.length + 1),
      created_on: new Date(Date.now() + deployments.length * 1000).toISOString(),
      versions: body.versions,
    });
    return json({ id: deployments[0].id });
  }

  throw new Error('Unexpected mocked Cloudflare request: ' + method + ' ' + url.pathname);
};

const publisher = new CloudflareStaticAssetsPublisher({ accountId, apiToken: 'test-token-not-real', fetcher });
const workerName = getAvioCloudflareWorkerName('ABC-123-site');
assert.equal(workerName, 'avio-site-abc123site');

const files = {
  'index.html': '<!doctype html><title>AVIO</title>',
  '404.html': '<h1>Not found</h1>',
  'assets/hero.png': Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
};
const first = await publisher.deploy({
  workerName,
  releaseId: 'release-001',
  commitSha: 'a'.repeat(40),
  previewToken,
  files,
});

assert.equal(first.workerName, workerName);
assert.equal(first.releaseId, 'release-001');
assert.equal(first.versionId, versionOne);
assert.equal(first.deploymentId, 'deployment-1');
assert.equal(first.previousVersionId, undefined);
assert.equal(first.createdWorker, true);
assert.equal(first.uploadedFileCount, 4, 'The release marker must be included in every deployment.');
assert.ok(first.totalBytes > 0);
assert.ok(uploadedManifest);
assert.ok(uploadedManifest['/index.html']);
assert.ok(uploadedManifest['/assets/hero.png']);
assert.ok(uploadedManifest['/_avio/release.json']);
assert.equal(uploadedFields.length, 4);
assert.ok(calls.some((call) => call.path.endsWith('/workers/assets/upload?base64=true') && call.authorization === 'Bearer upload-session-jwt'));
assert.equal(metadataUploads[0].main_module, 'worker.js');
assert.deepEqual(metadataUploads[0].bindings, [
  { name: 'ASSETS', type: 'assets' },
  { name: 'AVIO_PREVIEW_TOKEN', type: 'secret_text', text: previewToken },
]);
assert.equal(metadataUploads[0].assets.jwt, 'completed-assets-jwt');
assert.equal(metadataUploads[0].assets.config.html_handling, 'auto-trailing-slash');
assert.equal(metadataUploads[0].assets.config.not_found_handling, '404-page');
assert.equal(metadataUploads[0].assets.config.run_worker_first, true);
assert.match(String(metadataUploads[0].bindings[1].text), /^[A-Za-z0-9_-]{43}$/);
assert.equal(metadataUploads[0].annotations['workers/commit_sha'], 'a'.repeat(40));
assert.deepEqual(deployments[0].versions, [{ version_id: versionOne, percentage: 100 }]);

const second = await publisher.deploy({
  workerName,
  releaseId: 'release-002',
  previewToken: 'q'.repeat(43),
  previousVersionId: first.versionId,
  previousDeploymentId: first.deploymentId,
  files,
});
assert.equal(second.versionId, versionTwo);
assert.equal(second.createdWorker, false);
assert.equal(metadataUploads[1].bindings[1].text, 'q'.repeat(43));
assert.equal(second.previousVersionId, versionOne);
assert.equal(second.deploymentId, 'deployment-2');
assert.equal(scriptUploadMethods.join(','), 'PUT,POST', 'Only the first release creates the Worker; later releases upload an undeployed version.');
assert.equal(metadataUploads[1].assets.jwt, 'already-complete-jwt', 'An empty asset bucket list returns the completion token directly.');
assert.equal(calls.filter((call) => call.path.endsWith('/workers/assets/upload?base64=true')).length, 1, 'Unchanged assets must not be uploaded twice.');
assert.deepEqual(deployments[0].versions, [{ version_id: versionTwo, percentage: 100 }]);

const untrackedCalls: string[] = [];
const untrackedPublisher = new CloudflareStaticAssetsPublisher({
  accountId,
  apiToken: 'test-token-not-real',
  fetcher: async (input, init = {}) => {
    const url = new URL(String(input));
    const method = (init.method || 'GET').toUpperCase();
    untrackedCalls.push(method + ' ' + url.pathname);
    if (url.pathname.endsWith('/workers/scripts/avio-site-untracked') && method === 'GET') return json({ id: 'avio-site-untracked' });
    if (url.pathname.endsWith('/workers/scripts/avio-site-untracked/versions') && method === 'GET') return json({ items: [] });
    if (url.pathname.endsWith('/workers/scripts/avio-site-untracked/deployments') && method === 'GET') return json({ deployments: [] });
    throw new Error('Unexpected untracked Worker request: ' + method + ' ' + url.pathname);
  },
});
await assert.rejects(
  () => untrackedPublisher.deploy({ workerName: 'avio-site-untracked', previewToken, files }),
  /already exists without a verified AVIO deployment ledger entry/,
);
assert.equal(untrackedCalls.some((call) => call.startsWith('PUT ') || call.startsWith('POST ')), false,
  'An existing Worker without an AVIO ledger version must never be overwritten or deleted.');

const subdomain = await publisher.getWorkersDevSubdomain();
assert.equal(subdomain, 'avio-preview');
const verified = await publisher.verifyRelease(workerName, 'release-002', subdomain);
assert.equal(verified.url, 'https://' + workerName + '.avio-preview.workers.dev/');
markerRelease = 'unexpected-release';
await assert.rejects(() => publisher.verifyRelease(workerName, 'release-002', subdomain), /does not match/);
markerRelease = 'release-002';

const rollback = await publisher.rollback(workerName, versionOne, 'Restore previous release');
assert.equal(rollback.deploymentId, 'deployment-3');
assert.deepEqual(deployments[0].versions, [{ version_id: versionOne, percentage: 100 }]);

await assert.rejects(
  () => publisher.deploy({ workerName, previewToken, files: { '../escape.html': 'bad' } }),
  /unsafe file path/,
);
await assert.rejects(
  () => publisher.deploy({ workerName, previewToken, files: { 'index.html': 'missing 404' } }),
  /index.html and 404.html/,
);
await assert.rejects(
  () => publisher.deploy({ workerName, previewToken: 'bad', files }),
  /Preview access token is invalid/,
);
await assert.rejects(
  () => publisher.rollback(workerName, 'not-a-version'),
  /version ID is invalid/,
);

console.log('Cloudflare Workers Static Assets publisher contract checks passed.');
