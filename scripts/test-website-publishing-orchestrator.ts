import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createEmptyAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { createEmptyAvioSiteManifest } from '../src/portal/website-builder/engine/site';
import { publishWebsitePreview, WebsitePublishingError, type WebsitePreviewProviderAdapters } from '../server/websitePublishingOrchestrator';

const migration = readFileSync(new URL('../supabase/migrations/20261223090000_website_publishing_orchestration_safeguards.sql', import.meta.url), 'utf8');
assert.match(migration, /get_website_publishing_source_snapshot/, 'The source rows must be loaded through a single consistent database snapshot.');
assert.match(migration, /(?:^|\\n)begin;/i, 'The additive migration must be transactional.');
assert.match(migration, /commit;\s*$/i, 'The additive migration must close its transaction.');
const dollar = String.fromCharCode(36);
for (const delimiter of [dollar + 'snapshot' + dollar, dollar + 'reserve' + dollar, dollar + 'complete' + dollar, dollar + 'fail' + dollar, dollar + 'rollback' + dollar]) {
  assert.equal(migration.split(delimiter).length - 1, 2, 'SQL function delimiter must be balanced: ' + delimiter);
}
assert.match(migration, /complete_website_release_deployment/, 'Verified release and deployment state must finalize atomically.');
assert.match(migration, /fail_website_release_deployment/, 'Failure state must persist atomically.');
assert.match(migration, /record_website_rollback/, 'Verified rollback events must be recorded atomically.');
assert.match(migration, /grant execute on function public\.complete_website_release_deployment\(uuid, uuid, text, text, text, text\) to service_role/i, 'Only service_role may finalize a deployment.');
assert.match(migration, /grant execute on function public\.fail_website_release_deployment\(uuid, uuid, text, text, text, text, text\) to service_role/i, 'Only service_role may persist failure and rollback states.');
assert.match(migration, /grant execute on function public\.record_website_rollback\(uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, uuid\) to service_role/i, 'Only service_role may record verified rollback events.');
assert.match(migration, /revoke all on function public\.get_website_publishing_source_snapshot\(uuid\) from public, anon, authenticated/i, 'The source snapshot RPC must not be browser-callable.');
assert.match(migration, /grant execute on function public\.get_website_publishing_source_snapshot\(uuid\) to service_role/i, 'Only the service role may load private website source snapshots.');
assert.match(migration, /for update/i, 'The reservation RPC must lock the site row.');
assert.match(migration, /idx_website_deployments_site_idempotency/, 'Idempotency must be enforced by a database unique index.');
assert.match(migration, /idx_website_deployments_one_active_per_site/, 'Concurrent publishes must be prevented at the database layer.');
assert.match(migration, /PUBLISH_STALE_TIMEOUT/, 'Abandoned serverless reservations must be expired safely.');
assert.match(migration, /interval '10 minutes'/, 'Stale reservation expiry must exceed the five-minute Vercel execution ceiling.');
assert.match(migration, /grant execute on function public\.reserve_website_release_and_deployment[\s\S]*?to service_role/i, 'Only the server service role may reserve releases.');
assert.match(migration, /'website-releases'[\s\S]*?false/i, 'Release artifacts must be stored in a private bucket.');

const siteId = '123e4567-e89b-42d3-a456-426614174000';
const pageId = '223e4567-e89b-42d3-a456-426614174001';
const actorId = '323e4567-e89b-42d3-a456-426614174002';
const releaseId = '423e4567-e89b-42d3-a456-426614174003';
const deploymentId = '523e4567-e89b-42d3-a456-426614174004';
const previousReleaseId = '623e4567-e89b-42d3-a456-426614174005';
const previousDeploymentId = '723e4567-e89b-42d3-a456-426614174006';
const site = { id: siteId, name: 'Preview site', client_id: actorId, status: 'draft', manifest: createEmptyAvioSiteManifest(siteId, pageId) };
const page = {
  id: pageId, slug: 'home', title: 'Home', is_homepage: true, sort_order: 0,
  draft_data: createEmptyAvioPageDocument(pageId, () => 'test-node-' + Math.random().toString(16).slice(2)),
};

class FakeQuery {
  private operation: 'select' | 'update' | 'insert' | 'upsert' = 'select';
  private payload: any;
  private filters: Record<string, unknown> = {};
  constructor(private readonly db: FakeSupabase, private readonly table: string) {}
  select(_columns?: string) { return this; }
  eq(key: string, value: unknown) { this.filters[key] = value; return this; }
  not(key: string, _operator: string, value: unknown) { this.filters[key] = value; return this; }
  order(_key: string, _options?: unknown) { return this; }
  limit(_value: number) { return this; }
  maybeSingle() { return Promise.resolve(this.execute(true)); }
  update(payload: unknown) { this.operation = 'update'; this.payload = payload; return this; }
  insert(payload: unknown) { this.operation = 'insert'; this.payload = payload; return this; }
  upsert(payload: unknown, _options?: unknown) { this.operation = 'upsert'; this.payload = payload; return this; }
  private execute(single = false): any {
    if (this.operation === 'update') {
      this.db.updates.push({ table: this.table, payload: this.payload, filters: this.filters });
      return { data: null, error: null };
    }
    if (this.operation === 'insert') {
      this.db.inserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.operation === 'upsert') {
      this.db.upserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.table === 'website_sites') return { data: site, error: null };
    if (this.table === 'website_pages') return { data: [page], error: null };
    if (this.table === 'website_assets') return { data: [], error: null };
    if (this.table === 'website_deployments') return { data: this.db.previousDeployment, error: null };
    if (this.table === 'website_releases') return { data: this.db.previousRelease, error: null };
    return { data: single ? null : [], error: null };
  }
  then(resolve: (value: any) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

class FakeSupabase {
  updates: any[] = [];
  rpcCalls: Array<{ name: string; args: any }> = [];
  inserts: any[] = [];
  upserts: any[] = [];
  uploads: string[] = [];
  removed: string[] = [];
  previousDeployment: any = null;
  previousRelease: any = null;
  reservation: any = [{
    release_id: releaseId,
    deployment_id: deploymentId,
    release_number: 1,
    created: true,
    deployment_status: 'queued',
  }];
  from(table: string) { return new FakeQuery(this, table); }
  rpc(name: string, args: any) {
    this.rpcCalls.push({ name, args });
    if (name === 'get_website_publishing_source_snapshot') {
      return Promise.resolve({ data: { site, pages: [page], assets: [] }, error: null });
    }
    if (name === 'complete_website_release_deployment' || name === 'fail_website_release_deployment' || name === 'record_website_rollback') {
      return Promise.resolve({ data: null, error: null });
    }
    return Promise.resolve({ data: this.reservation, error: null });
  }
  storage = {
    from: (bucket: string) => ({
      download: async (_path: string) => bucket === 'website-assets'
        ? { data: new Blob(['unused']), error: null }
        : { data: null, error: new Error('wrong bucket') },
      upload: async (path: string, _bytes: Uint8Array, _options: unknown) => {
        assert.equal(bucket, 'website-releases');
        this.uploads.push(path);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        this.removed.push(...paths);
        return { data: paths, error: null };
      },
    }),
  };
}

function adapters(options: {
  failRelease?: string;
  previousVersionId?: string;
} = {}): WebsitePreviewProviderAdapters & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    ensureRepository: async (name) => {
      calls.push('ensure-repository');
      return { id: 101, name, full_name: 'avio/' + name, html_url: 'https://github.com/avio/' + name, private: true, default_branch: 'main' };
    },
    commitExport: async (input) => {
      calls.push('commit-export');
      assert.ok(input.files['index.html']);
      return { owner: 'avio', repositoryName: input.repositoryName, repositoryUrl: 'https://github.com/avio/' + input.repositoryName, branch: 'main', commitSha: 'a'.repeat(40), fileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    deploy: async (input) => {
      calls.push('deploy');
      assert.match(input.previewToken, /^[A-Za-z0-9_-]{43}$/);
      return { workerName: input.workerName, releaseId: input.releaseId, versionId: '823e4567-e89b-42d3-a456-426614174007', deploymentId: 'cf-deploy-1', previousVersionId: options.previousVersionId, createdWorker: !options.previousVersionId, uploadedFileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    getWorkersDevSubdomain: async () => { calls.push('subdomain'); return 'avio-preview'; },
    verifyRelease: async (_worker, targetRelease) => {
      calls.push('verify:' + targetRelease);
      if (targetRelease === options.failRelease) throw new Error('release marker mismatch');
      return { url: 'https://avio-site-123.avio-preview.workers.dev/' };
    },
    rollback: async (_worker, versionId) => {
      calls.push('rollback:' + versionId);
      return { deploymentId: 'cf-rollback-1' };
    },
    deleteWorker: async () => { calls.push('delete-worker'); },
  };
}

const enabledEnv = { WEBSITE_STUDIO_PREVIEW_PUBLISHING: 'true' } as NodeJS.ProcessEnv;
const key = 'request-key-1234567890';

const disabledDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(disabledDb, { siteId, actorId, idempotencyKey: key, env: {}, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_PUBLISHING_DISABLED',
);
assert.equal(disabledDb.updates.length, 0);

const invalidKeyDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(invalidKeyDb, { siteId, actorId, idempotencyKey: 'short', env: enabledEnv, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENCY_KEY_REQUIRED',
);
assert.equal(invalidKeyDb.uploads.length, 0);

const successDb = new FakeSupabase();
const successAdapters = adapters();
const success = await publishWebsitePreview(successDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: successAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.ok(successDb.rpcCalls.some((call) => call.name === 'get_website_publishing_source_snapshot'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'reserve_website_release_and_deployment'));
assert.equal(success.status, 'ready');
assert.equal(success.environment, 'preview');
assert.match(success.previewUrl || '', /^https:\/\/avio-site-123\.avio-preview\.workers\.dev\/\?__avio_preview=[A-Za-z0-9_-]{43}$/);
assert.deepEqual(successAdapters.calls, ['ensure-repository', 'commit-export', 'deploy', 'subdomain', 'verify:' + releaseId]);
assert.ok(successDb.uploads.some((path) => path.endsWith('/index.html')));
assert.ok(successDb.updates.some((row) => row.table === 'website_deployments' && row.payload.status === 'building'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'complete_website_release_deployment'));
assert.equal(successDb.rpcCalls.find((call) => call.name === 'complete_website_release_deployment')?.args.p_preview_url, success.previewUrl);
assert.equal(successDb.upserts.length, 1);

const duplicateDb = new FakeSupabase();
duplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'ready',
}];
const duplicateAdapters = adapters();
const duplicate = await publishWebsitePreview(duplicateDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: duplicateAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.equal(duplicate.created, false);
assert.equal(duplicate.status, 'ready');
assert.deepEqual(duplicateAdapters.calls, []);
assert.equal(duplicateDb.uploads.length, 0);

const finalDuplicateDb = new FakeSupabase();
finalDuplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'failed',
}];
const finalDuplicateAdapters = adapters();
await assert.rejects(
  () => publishWebsitePreview(finalDuplicateDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: finalDuplicateAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENT_PUBLISH_ATTEMPT_FINAL',
);
assert.deepEqual(finalDuplicateAdapters.calls, []);
assert.equal(finalDuplicateDb.uploads.length, 0);

const failedDb = new FakeSupabase();
const failedAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(failedDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: failedAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'CLOUDFLARE_PUBLISH_FAILED',
);
assert.ok(failedAdapters.calls.includes('delete-worker'));
const failedStateCall = failedDb.rpcCalls.find((call) => call.name === 'fail_website_release_deployment');
assert.equal(failedStateCall?.args.p_status, 'failed');
assert.equal(failedStateCall?.args.p_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

const rollbackDb = new FakeSupabase();
rollbackDb.previousDeployment = {
  id: previousDeploymentId,
  release_id: previousReleaseId,
  provider_version_id: '923e4567-e89b-42d3-a456-426614174008',
  provider_deployment_id: 'old-deployment',
  preview_url: 'https://avio-site-123.avio-preview.workers.dev/?__avio_preview=' + 'z'.repeat(43),
  commit_sha: 'b'.repeat(40),
};
rollbackDb.previousRelease = { id: previousReleaseId, release_number: 4 };
const rollbackAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(rollbackDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: rollbackAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_ROLLED_BACK',
);
assert.ok(rollbackAdapters.calls.includes('rollback:923e4567-e89b-42d3-a456-426614174008'));
assert.ok(rollbackAdapters.calls.includes('verify:' + previousReleaseId));
const rollbackRecordCall = rollbackDb.rpcCalls.find((call) => call.name === 'record_website_rollback');
assert.equal(rollbackRecordCall?.args.p_previous_release_id, previousReleaseId);
assert.equal(rollbackRecordCall?.args.p_previous_preview_url, rollbackDb.previousDeployment.preview_url);
assert.equal(rollbackRecordCall?.args.p_previous_commit_sha, rollbackDb.previousDeployment.commit_sha);
assert.equal(rollbackRecordCall?.args.p_failed_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

console.log('Website preview publishing orchestration, idempotency, disabled guard and rollback tests passed.');
, '$reserve
assert.match(migration, /complete_website_release_deployment/, 'Verified release and deployment state must finalize atomically.');
assert.match(migration, /fail_website_release_deployment/, 'Failure state must persist atomically.');
assert.match(migration, /record_website_rollback/, 'Verified rollback events must be recorded atomically.');
assert.match(migration, /grant execute on function public\.complete_website_release_deployment\(uuid, uuid, text, text, text, text\) to service_role/i, 'Only service_role may finalize a deployment.');
assert.match(migration, /grant execute on function public\.fail_website_release_deployment\(uuid, uuid, text, text, text, text, text\) to service_role/i, 'Only service_role may persist failure and rollback states.');
assert.match(migration, /grant execute on function public\.record_website_rollback\(uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, uuid\) to service_role/i, 'Only service_role may record verified rollback events.');
assert.match(migration, /revoke all on function public\.get_website_publishing_source_snapshot\(uuid\) from public, anon, authenticated/i, 'The source snapshot RPC must not be browser-callable.');
assert.match(migration, /grant execute on function public\.get_website_publishing_source_snapshot\(uuid\) to service_role/i, 'Only the service role may load private website source snapshots.');
assert.match(migration, /for update/i, 'The reservation RPC must lock the site row.');
assert.match(migration, /idx_website_deployments_site_idempotency/, 'Idempotency must be enforced by a database unique index.');
assert.match(migration, /idx_website_deployments_one_active_per_site/, 'Concurrent publishes must be prevented at the database layer.');
assert.match(migration, /PUBLISH_STALE_TIMEOUT/, 'Abandoned serverless reservations must be expired safely.');
assert.match(migration, /interval '10 minutes'/, 'Stale reservation expiry must exceed the five-minute Vercel execution ceiling.');
assert.match(migration, /grant execute on function public\.reserve_website_release_and_deployment[\s\S]*?to service_role/i, 'Only the server service role may reserve releases.');
assert.match(migration, /'website-releases'[\s\S]*?false/i, 'Release artifacts must be stored in a private bucket.');

const siteId = '123e4567-e89b-42d3-a456-426614174000';
const pageId = '223e4567-e89b-42d3-a456-426614174001';
const actorId = '323e4567-e89b-42d3-a456-426614174002';
const releaseId = '423e4567-e89b-42d3-a456-426614174003';
const deploymentId = '523e4567-e89b-42d3-a456-426614174004';
const previousReleaseId = '623e4567-e89b-42d3-a456-426614174005';
const previousDeploymentId = '723e4567-e89b-42d3-a456-426614174006';
const site = { id: siteId, name: 'Preview site', client_id: actorId, status: 'draft', manifest: createEmptyAvioSiteManifest(siteId, pageId) };
const page = {
  id: pageId, slug: 'home', title: 'Home', is_homepage: true, sort_order: 0,
  draft_data: createEmptyAvioPageDocument(pageId, () => 'test-node-' + Math.random().toString(16).slice(2)),
};

class FakeQuery {
  private operation: 'select' | 'update' | 'insert' | 'upsert' = 'select';
  private payload: any;
  private filters: Record<string, unknown> = {};
  constructor(private readonly db: FakeSupabase, private readonly table: string) {}
  select(_columns?: string) { return this; }
  eq(key: string, value: unknown) { this.filters[key] = value; return this; }
  not(key: string, _operator: string, value: unknown) { this.filters[key] = value; return this; }
  order(_key: string, _options?: unknown) { return this; }
  limit(_value: number) { return this; }
  maybeSingle() { return Promise.resolve(this.execute(true)); }
  update(payload: unknown) { this.operation = 'update'; this.payload = payload; return this; }
  insert(payload: unknown) { this.operation = 'insert'; this.payload = payload; return this; }
  upsert(payload: unknown, _options?: unknown) { this.operation = 'upsert'; this.payload = payload; return this; }
  private execute(single = false): any {
    if (this.operation === 'update') {
      this.db.updates.push({ table: this.table, payload: this.payload, filters: this.filters });
      return { data: null, error: null };
    }
    if (this.operation === 'insert') {
      this.db.inserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.operation === 'upsert') {
      this.db.upserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.table === 'website_sites') return { data: site, error: null };
    if (this.table === 'website_pages') return { data: [page], error: null };
    if (this.table === 'website_assets') return { data: [], error: null };
    if (this.table === 'website_deployments') return { data: this.db.previousDeployment, error: null };
    if (this.table === 'website_releases') return { data: this.db.previousRelease, error: null };
    return { data: single ? null : [], error: null };
  }
  then(resolve: (value: any) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

class FakeSupabase {
  updates: any[] = [];
  rpcCalls: Array<{ name: string; args: any }> = [];
  inserts: any[] = [];
  upserts: any[] = [];
  uploads: string[] = [];
  removed: string[] = [];
  previousDeployment: any = null;
  previousRelease: any = null;
  reservation: any = [{
    release_id: releaseId,
    deployment_id: deploymentId,
    release_number: 1,
    created: true,
    deployment_status: 'queued',
  }];
  from(table: string) { return new FakeQuery(this, table); }
  rpc(name: string, args: any) {
    this.rpcCalls.push({ name, args });
    if (name === 'get_website_publishing_source_snapshot') {
      return Promise.resolve({ data: { site, pages: [page], assets: [] }, error: null });
    }
    if (name === 'complete_website_release_deployment' || name === 'fail_website_release_deployment' || name === 'record_website_rollback') {
      return Promise.resolve({ data: null, error: null });
    }
    return Promise.resolve({ data: this.reservation, error: null });
  }
  storage = {
    from: (bucket: string) => ({
      download: async (_path: string) => bucket === 'website-assets'
        ? { data: new Blob(['unused']), error: null }
        : { data: null, error: new Error('wrong bucket') },
      upload: async (path: string, _bytes: Uint8Array, _options: unknown) => {
        assert.equal(bucket, 'website-releases');
        this.uploads.push(path);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        this.removed.push(...paths);
        return { data: paths, error: null };
      },
    }),
  };
}

function adapters(options: {
  failRelease?: string;
  previousVersionId?: string;
} = {}): WebsitePreviewProviderAdapters & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    ensureRepository: async (name) => {
      calls.push('ensure-repository');
      return { id: 101, name, full_name: 'avio/' + name, html_url: 'https://github.com/avio/' + name, private: true, default_branch: 'main' };
    },
    commitExport: async (input) => {
      calls.push('commit-export');
      assert.ok(input.files['index.html']);
      return { owner: 'avio', repositoryName: input.repositoryName, repositoryUrl: 'https://github.com/avio/' + input.repositoryName, branch: 'main', commitSha: 'a'.repeat(40), fileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    deploy: async (input) => {
      calls.push('deploy');
      assert.match(input.previewToken, /^[A-Za-z0-9_-]{43}$/);
      return { workerName: input.workerName, releaseId: input.releaseId, versionId: '823e4567-e89b-42d3-a456-426614174007', deploymentId: 'cf-deploy-1', previousVersionId: options.previousVersionId, createdWorker: !options.previousVersionId, uploadedFileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    getWorkersDevSubdomain: async () => { calls.push('subdomain'); return 'avio-preview'; },
    verifyRelease: async (_worker, targetRelease) => {
      calls.push('verify:' + targetRelease);
      if (targetRelease === options.failRelease) throw new Error('release marker mismatch');
      return { url: 'https://avio-site-123.avio-preview.workers.dev/' };
    },
    rollback: async (_worker, versionId) => {
      calls.push('rollback:' + versionId);
      return { deploymentId: 'cf-rollback-1' };
    },
    deleteWorker: async () => { calls.push('delete-worker'); },
  };
}

const enabledEnv = { WEBSITE_STUDIO_PREVIEW_PUBLISHING: 'true' } as NodeJS.ProcessEnv;
const key = 'request-key-1234567890';

const disabledDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(disabledDb, { siteId, actorId, idempotencyKey: key, env: {}, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_PUBLISHING_DISABLED',
);
assert.equal(disabledDb.updates.length, 0);

const invalidKeyDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(invalidKeyDb, { siteId, actorId, idempotencyKey: 'short', env: enabledEnv, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENCY_KEY_REQUIRED',
);
assert.equal(invalidKeyDb.uploads.length, 0);

const successDb = new FakeSupabase();
const successAdapters = adapters();
const success = await publishWebsitePreview(successDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: successAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.ok(successDb.rpcCalls.some((call) => call.name === 'get_website_publishing_source_snapshot'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'reserve_website_release_and_deployment'));
assert.equal(success.status, 'ready');
assert.equal(success.environment, 'preview');
assert.match(success.previewUrl || '', /^https:\/\/avio-site-123\.avio-preview\.workers\.dev\/\?__avio_preview=[A-Za-z0-9_-]{43}$/);
assert.deepEqual(successAdapters.calls, ['ensure-repository', 'commit-export', 'deploy', 'subdomain', 'verify:' + releaseId]);
assert.ok(successDb.uploads.some((path) => path.endsWith('/index.html')));
assert.ok(successDb.updates.some((row) => row.table === 'website_deployments' && row.payload.status === 'building'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'complete_website_release_deployment'));
assert.equal(successDb.rpcCalls.find((call) => call.name === 'complete_website_release_deployment')?.args.p_preview_url, success.previewUrl);
assert.equal(successDb.upserts.length, 1);

const duplicateDb = new FakeSupabase();
duplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'ready',
}];
const duplicateAdapters = adapters();
const duplicate = await publishWebsitePreview(duplicateDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: duplicateAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.equal(duplicate.created, false);
assert.equal(duplicate.status, 'ready');
assert.deepEqual(duplicateAdapters.calls, []);
assert.equal(duplicateDb.uploads.length, 0);

const finalDuplicateDb = new FakeSupabase();
finalDuplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'failed',
}];
const finalDuplicateAdapters = adapters();
await assert.rejects(
  () => publishWebsitePreview(finalDuplicateDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: finalDuplicateAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENT_PUBLISH_ATTEMPT_FINAL',
);
assert.deepEqual(finalDuplicateAdapters.calls, []);
assert.equal(finalDuplicateDb.uploads.length, 0);

const failedDb = new FakeSupabase();
const failedAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(failedDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: failedAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'CLOUDFLARE_PUBLISH_FAILED',
);
assert.ok(failedAdapters.calls.includes('delete-worker'));
const failedStateCall = failedDb.rpcCalls.find((call) => call.name === 'fail_website_release_deployment');
assert.equal(failedStateCall?.args.p_status, 'failed');
assert.equal(failedStateCall?.args.p_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

const rollbackDb = new FakeSupabase();
rollbackDb.previousDeployment = {
  id: previousDeploymentId,
  release_id: previousReleaseId,
  provider_version_id: '923e4567-e89b-42d3-a456-426614174008',
  provider_deployment_id: 'old-deployment',
  preview_url: 'https://avio-site-123.avio-preview.workers.dev/?__avio_preview=' + 'z'.repeat(43),
  commit_sha: 'b'.repeat(40),
};
rollbackDb.previousRelease = { id: previousReleaseId, release_number: 4 };
const rollbackAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(rollbackDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: rollbackAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_ROLLED_BACK',
);
assert.ok(rollbackAdapters.calls.includes('rollback:923e4567-e89b-42d3-a456-426614174008'));
assert.ok(rollbackAdapters.calls.includes('verify:' + previousReleaseId));
const rollbackRecordCall = rollbackDb.rpcCalls.find((call) => call.name === 'record_website_rollback');
assert.equal(rollbackRecordCall?.args.p_previous_release_id, previousReleaseId);
assert.equal(rollbackRecordCall?.args.p_previous_preview_url, rollbackDb.previousDeployment.preview_url);
assert.equal(rollbackRecordCall?.args.p_previous_commit_sha, rollbackDb.previousDeployment.commit_sha);
assert.equal(rollbackRecordCall?.args.p_failed_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

console.log('Website preview publishing orchestration, idempotency, disabled guard and rollback tests passed.');
, '$complete
assert.match(migration, /complete_website_release_deployment/, 'Verified release and deployment state must finalize atomically.');
assert.match(migration, /fail_website_release_deployment/, 'Failure state must persist atomically.');
assert.match(migration, /record_website_rollback/, 'Verified rollback events must be recorded atomically.');
assert.match(migration, /grant execute on function public\.complete_website_release_deployment\(uuid, uuid, text, text, text, text\) to service_role/i, 'Only service_role may finalize a deployment.');
assert.match(migration, /grant execute on function public\.fail_website_release_deployment\(uuid, uuid, text, text, text, text, text\) to service_role/i, 'Only service_role may persist failure and rollback states.');
assert.match(migration, /grant execute on function public\.record_website_rollback\(uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, uuid\) to service_role/i, 'Only service_role may record verified rollback events.');
assert.match(migration, /revoke all on function public\.get_website_publishing_source_snapshot\(uuid\) from public, anon, authenticated/i, 'The source snapshot RPC must not be browser-callable.');
assert.match(migration, /grant execute on function public\.get_website_publishing_source_snapshot\(uuid\) to service_role/i, 'Only the service role may load private website source snapshots.');
assert.match(migration, /for update/i, 'The reservation RPC must lock the site row.');
assert.match(migration, /idx_website_deployments_site_idempotency/, 'Idempotency must be enforced by a database unique index.');
assert.match(migration, /idx_website_deployments_one_active_per_site/, 'Concurrent publishes must be prevented at the database layer.');
assert.match(migration, /PUBLISH_STALE_TIMEOUT/, 'Abandoned serverless reservations must be expired safely.');
assert.match(migration, /interval '10 minutes'/, 'Stale reservation expiry must exceed the five-minute Vercel execution ceiling.');
assert.match(migration, /grant execute on function public\.reserve_website_release_and_deployment[\s\S]*?to service_role/i, 'Only the server service role may reserve releases.');
assert.match(migration, /'website-releases'[\s\S]*?false/i, 'Release artifacts must be stored in a private bucket.');

const siteId = '123e4567-e89b-42d3-a456-426614174000';
const pageId = '223e4567-e89b-42d3-a456-426614174001';
const actorId = '323e4567-e89b-42d3-a456-426614174002';
const releaseId = '423e4567-e89b-42d3-a456-426614174003';
const deploymentId = '523e4567-e89b-42d3-a456-426614174004';
const previousReleaseId = '623e4567-e89b-42d3-a456-426614174005';
const previousDeploymentId = '723e4567-e89b-42d3-a456-426614174006';
const site = { id: siteId, name: 'Preview site', client_id: actorId, status: 'draft', manifest: createEmptyAvioSiteManifest(siteId, pageId) };
const page = {
  id: pageId, slug: 'home', title: 'Home', is_homepage: true, sort_order: 0,
  draft_data: createEmptyAvioPageDocument(pageId, () => 'test-node-' + Math.random().toString(16).slice(2)),
};

class FakeQuery {
  private operation: 'select' | 'update' | 'insert' | 'upsert' = 'select';
  private payload: any;
  private filters: Record<string, unknown> = {};
  constructor(private readonly db: FakeSupabase, private readonly table: string) {}
  select(_columns?: string) { return this; }
  eq(key: string, value: unknown) { this.filters[key] = value; return this; }
  not(key: string, _operator: string, value: unknown) { this.filters[key] = value; return this; }
  order(_key: string, _options?: unknown) { return this; }
  limit(_value: number) { return this; }
  maybeSingle() { return Promise.resolve(this.execute(true)); }
  update(payload: unknown) { this.operation = 'update'; this.payload = payload; return this; }
  insert(payload: unknown) { this.operation = 'insert'; this.payload = payload; return this; }
  upsert(payload: unknown, _options?: unknown) { this.operation = 'upsert'; this.payload = payload; return this; }
  private execute(single = false): any {
    if (this.operation === 'update') {
      this.db.updates.push({ table: this.table, payload: this.payload, filters: this.filters });
      return { data: null, error: null };
    }
    if (this.operation === 'insert') {
      this.db.inserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.operation === 'upsert') {
      this.db.upserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.table === 'website_sites') return { data: site, error: null };
    if (this.table === 'website_pages') return { data: [page], error: null };
    if (this.table === 'website_assets') return { data: [], error: null };
    if (this.table === 'website_deployments') return { data: this.db.previousDeployment, error: null };
    if (this.table === 'website_releases') return { data: this.db.previousRelease, error: null };
    return { data: single ? null : [], error: null };
  }
  then(resolve: (value: any) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

class FakeSupabase {
  updates: any[] = [];
  rpcCalls: Array<{ name: string; args: any }> = [];
  inserts: any[] = [];
  upserts: any[] = [];
  uploads: string[] = [];
  removed: string[] = [];
  previousDeployment: any = null;
  previousRelease: any = null;
  reservation: any = [{
    release_id: releaseId,
    deployment_id: deploymentId,
    release_number: 1,
    created: true,
    deployment_status: 'queued',
  }];
  from(table: string) { return new FakeQuery(this, table); }
  rpc(name: string, args: any) {
    this.rpcCalls.push({ name, args });
    if (name === 'get_website_publishing_source_snapshot') {
      return Promise.resolve({ data: { site, pages: [page], assets: [] }, error: null });
    }
    if (name === 'complete_website_release_deployment' || name === 'fail_website_release_deployment' || name === 'record_website_rollback') {
      return Promise.resolve({ data: null, error: null });
    }
    return Promise.resolve({ data: this.reservation, error: null });
  }
  storage = {
    from: (bucket: string) => ({
      download: async (_path: string) => bucket === 'website-assets'
        ? { data: new Blob(['unused']), error: null }
        : { data: null, error: new Error('wrong bucket') },
      upload: async (path: string, _bytes: Uint8Array, _options: unknown) => {
        assert.equal(bucket, 'website-releases');
        this.uploads.push(path);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        this.removed.push(...paths);
        return { data: paths, error: null };
      },
    }),
  };
}

function adapters(options: {
  failRelease?: string;
  previousVersionId?: string;
} = {}): WebsitePreviewProviderAdapters & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    ensureRepository: async (name) => {
      calls.push('ensure-repository');
      return { id: 101, name, full_name: 'avio/' + name, html_url: 'https://github.com/avio/' + name, private: true, default_branch: 'main' };
    },
    commitExport: async (input) => {
      calls.push('commit-export');
      assert.ok(input.files['index.html']);
      return { owner: 'avio', repositoryName: input.repositoryName, repositoryUrl: 'https://github.com/avio/' + input.repositoryName, branch: 'main', commitSha: 'a'.repeat(40), fileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    deploy: async (input) => {
      calls.push('deploy');
      assert.match(input.previewToken, /^[A-Za-z0-9_-]{43}$/);
      return { workerName: input.workerName, releaseId: input.releaseId, versionId: '823e4567-e89b-42d3-a456-426614174007', deploymentId: 'cf-deploy-1', previousVersionId: options.previousVersionId, createdWorker: !options.previousVersionId, uploadedFileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    getWorkersDevSubdomain: async () => { calls.push('subdomain'); return 'avio-preview'; },
    verifyRelease: async (_worker, targetRelease) => {
      calls.push('verify:' + targetRelease);
      if (targetRelease === options.failRelease) throw new Error('release marker mismatch');
      return { url: 'https://avio-site-123.avio-preview.workers.dev/' };
    },
    rollback: async (_worker, versionId) => {
      calls.push('rollback:' + versionId);
      return { deploymentId: 'cf-rollback-1' };
    },
    deleteWorker: async () => { calls.push('delete-worker'); },
  };
}

const enabledEnv = { WEBSITE_STUDIO_PREVIEW_PUBLISHING: 'true' } as NodeJS.ProcessEnv;
const key = 'request-key-1234567890';

const disabledDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(disabledDb, { siteId, actorId, idempotencyKey: key, env: {}, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_PUBLISHING_DISABLED',
);
assert.equal(disabledDb.updates.length, 0);

const invalidKeyDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(invalidKeyDb, { siteId, actorId, idempotencyKey: 'short', env: enabledEnv, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENCY_KEY_REQUIRED',
);
assert.equal(invalidKeyDb.uploads.length, 0);

const successDb = new FakeSupabase();
const successAdapters = adapters();
const success = await publishWebsitePreview(successDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: successAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.ok(successDb.rpcCalls.some((call) => call.name === 'get_website_publishing_source_snapshot'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'reserve_website_release_and_deployment'));
assert.equal(success.status, 'ready');
assert.equal(success.environment, 'preview');
assert.match(success.previewUrl || '', /^https:\/\/avio-site-123\.avio-preview\.workers\.dev\/\?__avio_preview=[A-Za-z0-9_-]{43}$/);
assert.deepEqual(successAdapters.calls, ['ensure-repository', 'commit-export', 'deploy', 'subdomain', 'verify:' + releaseId]);
assert.ok(successDb.uploads.some((path) => path.endsWith('/index.html')));
assert.ok(successDb.updates.some((row) => row.table === 'website_deployments' && row.payload.status === 'building'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'complete_website_release_deployment'));
assert.equal(successDb.rpcCalls.find((call) => call.name === 'complete_website_release_deployment')?.args.p_preview_url, success.previewUrl);
assert.equal(successDb.upserts.length, 1);

const duplicateDb = new FakeSupabase();
duplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'ready',
}];
const duplicateAdapters = adapters();
const duplicate = await publishWebsitePreview(duplicateDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: duplicateAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.equal(duplicate.created, false);
assert.equal(duplicate.status, 'ready');
assert.deepEqual(duplicateAdapters.calls, []);
assert.equal(duplicateDb.uploads.length, 0);

const finalDuplicateDb = new FakeSupabase();
finalDuplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'failed',
}];
const finalDuplicateAdapters = adapters();
await assert.rejects(
  () => publishWebsitePreview(finalDuplicateDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: finalDuplicateAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENT_PUBLISH_ATTEMPT_FINAL',
);
assert.deepEqual(finalDuplicateAdapters.calls, []);
assert.equal(finalDuplicateDb.uploads.length, 0);

const failedDb = new FakeSupabase();
const failedAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(failedDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: failedAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'CLOUDFLARE_PUBLISH_FAILED',
);
assert.ok(failedAdapters.calls.includes('delete-worker'));
const failedStateCall = failedDb.rpcCalls.find((call) => call.name === 'fail_website_release_deployment');
assert.equal(failedStateCall?.args.p_status, 'failed');
assert.equal(failedStateCall?.args.p_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

const rollbackDb = new FakeSupabase();
rollbackDb.previousDeployment = {
  id: previousDeploymentId,
  release_id: previousReleaseId,
  provider_version_id: '923e4567-e89b-42d3-a456-426614174008',
  provider_deployment_id: 'old-deployment',
  preview_url: 'https://avio-site-123.avio-preview.workers.dev/?__avio_preview=' + 'z'.repeat(43),
  commit_sha: 'b'.repeat(40),
};
rollbackDb.previousRelease = { id: previousReleaseId, release_number: 4 };
const rollbackAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(rollbackDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: rollbackAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_ROLLED_BACK',
);
assert.ok(rollbackAdapters.calls.includes('rollback:923e4567-e89b-42d3-a456-426614174008'));
assert.ok(rollbackAdapters.calls.includes('verify:' + previousReleaseId));
const rollbackRecordCall = rollbackDb.rpcCalls.find((call) => call.name === 'record_website_rollback');
assert.equal(rollbackRecordCall?.args.p_previous_release_id, previousReleaseId);
assert.equal(rollbackRecordCall?.args.p_previous_preview_url, rollbackDb.previousDeployment.preview_url);
assert.equal(rollbackRecordCall?.args.p_previous_commit_sha, rollbackDb.previousDeployment.commit_sha);
assert.equal(rollbackRecordCall?.args.p_failed_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

console.log('Website preview publishing orchestration, idempotency, disabled guard and rollback tests passed.');
, '$fail
assert.match(migration, /complete_website_release_deployment/, 'Verified release and deployment state must finalize atomically.');
assert.match(migration, /fail_website_release_deployment/, 'Failure state must persist atomically.');
assert.match(migration, /record_website_rollback/, 'Verified rollback events must be recorded atomically.');
assert.match(migration, /grant execute on function public\.complete_website_release_deployment\(uuid, uuid, text, text, text, text\) to service_role/i, 'Only service_role may finalize a deployment.');
assert.match(migration, /grant execute on function public\.fail_website_release_deployment\(uuid, uuid, text, text, text, text, text\) to service_role/i, 'Only service_role may persist failure and rollback states.');
assert.match(migration, /grant execute on function public\.record_website_rollback\(uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, uuid\) to service_role/i, 'Only service_role may record verified rollback events.');
assert.match(migration, /revoke all on function public\.get_website_publishing_source_snapshot\(uuid\) from public, anon, authenticated/i, 'The source snapshot RPC must not be browser-callable.');
assert.match(migration, /grant execute on function public\.get_website_publishing_source_snapshot\(uuid\) to service_role/i, 'Only the service role may load private website source snapshots.');
assert.match(migration, /for update/i, 'The reservation RPC must lock the site row.');
assert.match(migration, /idx_website_deployments_site_idempotency/, 'Idempotency must be enforced by a database unique index.');
assert.match(migration, /idx_website_deployments_one_active_per_site/, 'Concurrent publishes must be prevented at the database layer.');
assert.match(migration, /PUBLISH_STALE_TIMEOUT/, 'Abandoned serverless reservations must be expired safely.');
assert.match(migration, /interval '10 minutes'/, 'Stale reservation expiry must exceed the five-minute Vercel execution ceiling.');
assert.match(migration, /grant execute on function public\.reserve_website_release_and_deployment[\s\S]*?to service_role/i, 'Only the server service role may reserve releases.');
assert.match(migration, /'website-releases'[\s\S]*?false/i, 'Release artifacts must be stored in a private bucket.');

const siteId = '123e4567-e89b-42d3-a456-426614174000';
const pageId = '223e4567-e89b-42d3-a456-426614174001';
const actorId = '323e4567-e89b-42d3-a456-426614174002';
const releaseId = '423e4567-e89b-42d3-a456-426614174003';
const deploymentId = '523e4567-e89b-42d3-a456-426614174004';
const previousReleaseId = '623e4567-e89b-42d3-a456-426614174005';
const previousDeploymentId = '723e4567-e89b-42d3-a456-426614174006';
const site = { id: siteId, name: 'Preview site', client_id: actorId, status: 'draft', manifest: createEmptyAvioSiteManifest(siteId, pageId) };
const page = {
  id: pageId, slug: 'home', title: 'Home', is_homepage: true, sort_order: 0,
  draft_data: createEmptyAvioPageDocument(pageId, () => 'test-node-' + Math.random().toString(16).slice(2)),
};

class FakeQuery {
  private operation: 'select' | 'update' | 'insert' | 'upsert' = 'select';
  private payload: any;
  private filters: Record<string, unknown> = {};
  constructor(private readonly db: FakeSupabase, private readonly table: string) {}
  select(_columns?: string) { return this; }
  eq(key: string, value: unknown) { this.filters[key] = value; return this; }
  not(key: string, _operator: string, value: unknown) { this.filters[key] = value; return this; }
  order(_key: string, _options?: unknown) { return this; }
  limit(_value: number) { return this; }
  maybeSingle() { return Promise.resolve(this.execute(true)); }
  update(payload: unknown) { this.operation = 'update'; this.payload = payload; return this; }
  insert(payload: unknown) { this.operation = 'insert'; this.payload = payload; return this; }
  upsert(payload: unknown, _options?: unknown) { this.operation = 'upsert'; this.payload = payload; return this; }
  private execute(single = false): any {
    if (this.operation === 'update') {
      this.db.updates.push({ table: this.table, payload: this.payload, filters: this.filters });
      return { data: null, error: null };
    }
    if (this.operation === 'insert') {
      this.db.inserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.operation === 'upsert') {
      this.db.upserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.table === 'website_sites') return { data: site, error: null };
    if (this.table === 'website_pages') return { data: [page], error: null };
    if (this.table === 'website_assets') return { data: [], error: null };
    if (this.table === 'website_deployments') return { data: this.db.previousDeployment, error: null };
    if (this.table === 'website_releases') return { data: this.db.previousRelease, error: null };
    return { data: single ? null : [], error: null };
  }
  then(resolve: (value: any) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

class FakeSupabase {
  updates: any[] = [];
  rpcCalls: Array<{ name: string; args: any }> = [];
  inserts: any[] = [];
  upserts: any[] = [];
  uploads: string[] = [];
  removed: string[] = [];
  previousDeployment: any = null;
  previousRelease: any = null;
  reservation: any = [{
    release_id: releaseId,
    deployment_id: deploymentId,
    release_number: 1,
    created: true,
    deployment_status: 'queued',
  }];
  from(table: string) { return new FakeQuery(this, table); }
  rpc(name: string, args: any) {
    this.rpcCalls.push({ name, args });
    if (name === 'get_website_publishing_source_snapshot') {
      return Promise.resolve({ data: { site, pages: [page], assets: [] }, error: null });
    }
    if (name === 'complete_website_release_deployment' || name === 'fail_website_release_deployment' || name === 'record_website_rollback') {
      return Promise.resolve({ data: null, error: null });
    }
    return Promise.resolve({ data: this.reservation, error: null });
  }
  storage = {
    from: (bucket: string) => ({
      download: async (_path: string) => bucket === 'website-assets'
        ? { data: new Blob(['unused']), error: null }
        : { data: null, error: new Error('wrong bucket') },
      upload: async (path: string, _bytes: Uint8Array, _options: unknown) => {
        assert.equal(bucket, 'website-releases');
        this.uploads.push(path);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        this.removed.push(...paths);
        return { data: paths, error: null };
      },
    }),
  };
}

function adapters(options: {
  failRelease?: string;
  previousVersionId?: string;
} = {}): WebsitePreviewProviderAdapters & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    ensureRepository: async (name) => {
      calls.push('ensure-repository');
      return { id: 101, name, full_name: 'avio/' + name, html_url: 'https://github.com/avio/' + name, private: true, default_branch: 'main' };
    },
    commitExport: async (input) => {
      calls.push('commit-export');
      assert.ok(input.files['index.html']);
      return { owner: 'avio', repositoryName: input.repositoryName, repositoryUrl: 'https://github.com/avio/' + input.repositoryName, branch: 'main', commitSha: 'a'.repeat(40), fileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    deploy: async (input) => {
      calls.push('deploy');
      assert.match(input.previewToken, /^[A-Za-z0-9_-]{43}$/);
      return { workerName: input.workerName, releaseId: input.releaseId, versionId: '823e4567-e89b-42d3-a456-426614174007', deploymentId: 'cf-deploy-1', previousVersionId: options.previousVersionId, createdWorker: !options.previousVersionId, uploadedFileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    getWorkersDevSubdomain: async () => { calls.push('subdomain'); return 'avio-preview'; },
    verifyRelease: async (_worker, targetRelease) => {
      calls.push('verify:' + targetRelease);
      if (targetRelease === options.failRelease) throw new Error('release marker mismatch');
      return { url: 'https://avio-site-123.avio-preview.workers.dev/' };
    },
    rollback: async (_worker, versionId) => {
      calls.push('rollback:' + versionId);
      return { deploymentId: 'cf-rollback-1' };
    },
    deleteWorker: async () => { calls.push('delete-worker'); },
  };
}

const enabledEnv = { WEBSITE_STUDIO_PREVIEW_PUBLISHING: 'true' } as NodeJS.ProcessEnv;
const key = 'request-key-1234567890';

const disabledDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(disabledDb, { siteId, actorId, idempotencyKey: key, env: {}, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_PUBLISHING_DISABLED',
);
assert.equal(disabledDb.updates.length, 0);

const invalidKeyDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(invalidKeyDb, { siteId, actorId, idempotencyKey: 'short', env: enabledEnv, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENCY_KEY_REQUIRED',
);
assert.equal(invalidKeyDb.uploads.length, 0);

const successDb = new FakeSupabase();
const successAdapters = adapters();
const success = await publishWebsitePreview(successDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: successAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.ok(successDb.rpcCalls.some((call) => call.name === 'get_website_publishing_source_snapshot'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'reserve_website_release_and_deployment'));
assert.equal(success.status, 'ready');
assert.equal(success.environment, 'preview');
assert.match(success.previewUrl || '', /^https:\/\/avio-site-123\.avio-preview\.workers\.dev\/\?__avio_preview=[A-Za-z0-9_-]{43}$/);
assert.deepEqual(successAdapters.calls, ['ensure-repository', 'commit-export', 'deploy', 'subdomain', 'verify:' + releaseId]);
assert.ok(successDb.uploads.some((path) => path.endsWith('/index.html')));
assert.ok(successDb.updates.some((row) => row.table === 'website_deployments' && row.payload.status === 'building'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'complete_website_release_deployment'));
assert.equal(successDb.rpcCalls.find((call) => call.name === 'complete_website_release_deployment')?.args.p_preview_url, success.previewUrl);
assert.equal(successDb.upserts.length, 1);

const duplicateDb = new FakeSupabase();
duplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'ready',
}];
const duplicateAdapters = adapters();
const duplicate = await publishWebsitePreview(duplicateDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: duplicateAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.equal(duplicate.created, false);
assert.equal(duplicate.status, 'ready');
assert.deepEqual(duplicateAdapters.calls, []);
assert.equal(duplicateDb.uploads.length, 0);

const finalDuplicateDb = new FakeSupabase();
finalDuplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'failed',
}];
const finalDuplicateAdapters = adapters();
await assert.rejects(
  () => publishWebsitePreview(finalDuplicateDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: finalDuplicateAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENT_PUBLISH_ATTEMPT_FINAL',
);
assert.deepEqual(finalDuplicateAdapters.calls, []);
assert.equal(finalDuplicateDb.uploads.length, 0);

const failedDb = new FakeSupabase();
const failedAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(failedDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: failedAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'CLOUDFLARE_PUBLISH_FAILED',
);
assert.ok(failedAdapters.calls.includes('delete-worker'));
const failedStateCall = failedDb.rpcCalls.find((call) => call.name === 'fail_website_release_deployment');
assert.equal(failedStateCall?.args.p_status, 'failed');
assert.equal(failedStateCall?.args.p_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

const rollbackDb = new FakeSupabase();
rollbackDb.previousDeployment = {
  id: previousDeploymentId,
  release_id: previousReleaseId,
  provider_version_id: '923e4567-e89b-42d3-a456-426614174008',
  provider_deployment_id: 'old-deployment',
  preview_url: 'https://avio-site-123.avio-preview.workers.dev/?__avio_preview=' + 'z'.repeat(43),
  commit_sha: 'b'.repeat(40),
};
rollbackDb.previousRelease = { id: previousReleaseId, release_number: 4 };
const rollbackAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(rollbackDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: rollbackAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_ROLLED_BACK',
);
assert.ok(rollbackAdapters.calls.includes('rollback:923e4567-e89b-42d3-a456-426614174008'));
assert.ok(rollbackAdapters.calls.includes('verify:' + previousReleaseId));
const rollbackRecordCall = rollbackDb.rpcCalls.find((call) => call.name === 'record_website_rollback');
assert.equal(rollbackRecordCall?.args.p_previous_release_id, previousReleaseId);
assert.equal(rollbackRecordCall?.args.p_previous_preview_url, rollbackDb.previousDeployment.preview_url);
assert.equal(rollbackRecordCall?.args.p_previous_commit_sha, rollbackDb.previousDeployment.commit_sha);
assert.equal(rollbackRecordCall?.args.p_failed_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

console.log('Website preview publishing orchestration, idempotency, disabled guard and rollback tests passed.');
, '$rollback
assert.match(migration, /complete_website_release_deployment/, 'Verified release and deployment state must finalize atomically.');
assert.match(migration, /fail_website_release_deployment/, 'Failure state must persist atomically.');
assert.match(migration, /record_website_rollback/, 'Verified rollback events must be recorded atomically.');
assert.match(migration, /grant execute on function public\.complete_website_release_deployment\(uuid, uuid, text, text, text, text\) to service_role/i, 'Only service_role may finalize a deployment.');
assert.match(migration, /grant execute on function public\.fail_website_release_deployment\(uuid, uuid, text, text, text, text, text\) to service_role/i, 'Only service_role may persist failure and rollback states.');
assert.match(migration, /grant execute on function public\.record_website_rollback\(uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, uuid\) to service_role/i, 'Only service_role may record verified rollback events.');
assert.match(migration, /revoke all on function public\.get_website_publishing_source_snapshot\(uuid\) from public, anon, authenticated/i, 'The source snapshot RPC must not be browser-callable.');
assert.match(migration, /grant execute on function public\.get_website_publishing_source_snapshot\(uuid\) to service_role/i, 'Only the service role may load private website source snapshots.');
assert.match(migration, /for update/i, 'The reservation RPC must lock the site row.');
assert.match(migration, /idx_website_deployments_site_idempotency/, 'Idempotency must be enforced by a database unique index.');
assert.match(migration, /idx_website_deployments_one_active_per_site/, 'Concurrent publishes must be prevented at the database layer.');
assert.match(migration, /PUBLISH_STALE_TIMEOUT/, 'Abandoned serverless reservations must be expired safely.');
assert.match(migration, /interval '10 minutes'/, 'Stale reservation expiry must exceed the five-minute Vercel execution ceiling.');
assert.match(migration, /grant execute on function public\.reserve_website_release_and_deployment[\s\S]*?to service_role/i, 'Only the server service role may reserve releases.');
assert.match(migration, /'website-releases'[\s\S]*?false/i, 'Release artifacts must be stored in a private bucket.');

const siteId = '123e4567-e89b-42d3-a456-426614174000';
const pageId = '223e4567-e89b-42d3-a456-426614174001';
const actorId = '323e4567-e89b-42d3-a456-426614174002';
const releaseId = '423e4567-e89b-42d3-a456-426614174003';
const deploymentId = '523e4567-e89b-42d3-a456-426614174004';
const previousReleaseId = '623e4567-e89b-42d3-a456-426614174005';
const previousDeploymentId = '723e4567-e89b-42d3-a456-426614174006';
const site = { id: siteId, name: 'Preview site', client_id: actorId, status: 'draft', manifest: createEmptyAvioSiteManifest(siteId, pageId) };
const page = {
  id: pageId, slug: 'home', title: 'Home', is_homepage: true, sort_order: 0,
  draft_data: createEmptyAvioPageDocument(pageId, () => 'test-node-' + Math.random().toString(16).slice(2)),
};

class FakeQuery {
  private operation: 'select' | 'update' | 'insert' | 'upsert' = 'select';
  private payload: any;
  private filters: Record<string, unknown> = {};
  constructor(private readonly db: FakeSupabase, private readonly table: string) {}
  select(_columns?: string) { return this; }
  eq(key: string, value: unknown) { this.filters[key] = value; return this; }
  not(key: string, _operator: string, value: unknown) { this.filters[key] = value; return this; }
  order(_key: string, _options?: unknown) { return this; }
  limit(_value: number) { return this; }
  maybeSingle() { return Promise.resolve(this.execute(true)); }
  update(payload: unknown) { this.operation = 'update'; this.payload = payload; return this; }
  insert(payload: unknown) { this.operation = 'insert'; this.payload = payload; return this; }
  upsert(payload: unknown, _options?: unknown) { this.operation = 'upsert'; this.payload = payload; return this; }
  private execute(single = false): any {
    if (this.operation === 'update') {
      this.db.updates.push({ table: this.table, payload: this.payload, filters: this.filters });
      return { data: null, error: null };
    }
    if (this.operation === 'insert') {
      this.db.inserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.operation === 'upsert') {
      this.db.upserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.table === 'website_sites') return { data: site, error: null };
    if (this.table === 'website_pages') return { data: [page], error: null };
    if (this.table === 'website_assets') return { data: [], error: null };
    if (this.table === 'website_deployments') return { data: this.db.previousDeployment, error: null };
    if (this.table === 'website_releases') return { data: this.db.previousRelease, error: null };
    return { data: single ? null : [], error: null };
  }
  then(resolve: (value: any) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

class FakeSupabase {
  updates: any[] = [];
  rpcCalls: Array<{ name: string; args: any }> = [];
  inserts: any[] = [];
  upserts: any[] = [];
  uploads: string[] = [];
  removed: string[] = [];
  previousDeployment: any = null;
  previousRelease: any = null;
  reservation: any = [{
    release_id: releaseId,
    deployment_id: deploymentId,
    release_number: 1,
    created: true,
    deployment_status: 'queued',
  }];
  from(table: string) { return new FakeQuery(this, table); }
  rpc(name: string, args: any) {
    this.rpcCalls.push({ name, args });
    if (name === 'get_website_publishing_source_snapshot') {
      return Promise.resolve({ data: { site, pages: [page], assets: [] }, error: null });
    }
    if (name === 'complete_website_release_deployment' || name === 'fail_website_release_deployment' || name === 'record_website_rollback') {
      return Promise.resolve({ data: null, error: null });
    }
    return Promise.resolve({ data: this.reservation, error: null });
  }
  storage = {
    from: (bucket: string) => ({
      download: async (_path: string) => bucket === 'website-assets'
        ? { data: new Blob(['unused']), error: null }
        : { data: null, error: new Error('wrong bucket') },
      upload: async (path: string, _bytes: Uint8Array, _options: unknown) => {
        assert.equal(bucket, 'website-releases');
        this.uploads.push(path);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        this.removed.push(...paths);
        return { data: paths, error: null };
      },
    }),
  };
}

function adapters(options: {
  failRelease?: string;
  previousVersionId?: string;
} = {}): WebsitePreviewProviderAdapters & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    ensureRepository: async (name) => {
      calls.push('ensure-repository');
      return { id: 101, name, full_name: 'avio/' + name, html_url: 'https://github.com/avio/' + name, private: true, default_branch: 'main' };
    },
    commitExport: async (input) => {
      calls.push('commit-export');
      assert.ok(input.files['index.html']);
      return { owner: 'avio', repositoryName: input.repositoryName, repositoryUrl: 'https://github.com/avio/' + input.repositoryName, branch: 'main', commitSha: 'a'.repeat(40), fileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    deploy: async (input) => {
      calls.push('deploy');
      assert.match(input.previewToken, /^[A-Za-z0-9_-]{43}$/);
      return { workerName: input.workerName, releaseId: input.releaseId, versionId: '823e4567-e89b-42d3-a456-426614174007', deploymentId: 'cf-deploy-1', previousVersionId: options.previousVersionId, createdWorker: !options.previousVersionId, uploadedFileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    getWorkersDevSubdomain: async () => { calls.push('subdomain'); return 'avio-preview'; },
    verifyRelease: async (_worker, targetRelease) => {
      calls.push('verify:' + targetRelease);
      if (targetRelease === options.failRelease) throw new Error('release marker mismatch');
      return { url: 'https://avio-site-123.avio-preview.workers.dev/' };
    },
    rollback: async (_worker, versionId) => {
      calls.push('rollback:' + versionId);
      return { deploymentId: 'cf-rollback-1' };
    },
    deleteWorker: async () => { calls.push('delete-worker'); },
  };
}

const enabledEnv = { WEBSITE_STUDIO_PREVIEW_PUBLISHING: 'true' } as NodeJS.ProcessEnv;
const key = 'request-key-1234567890';

const disabledDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(disabledDb, { siteId, actorId, idempotencyKey: key, env: {}, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_PUBLISHING_DISABLED',
);
assert.equal(disabledDb.updates.length, 0);

const invalidKeyDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(invalidKeyDb, { siteId, actorId, idempotencyKey: 'short', env: enabledEnv, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENCY_KEY_REQUIRED',
);
assert.equal(invalidKeyDb.uploads.length, 0);

const successDb = new FakeSupabase();
const successAdapters = adapters();
const success = await publishWebsitePreview(successDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: successAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.ok(successDb.rpcCalls.some((call) => call.name === 'get_website_publishing_source_snapshot'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'reserve_website_release_and_deployment'));
assert.equal(success.status, 'ready');
assert.equal(success.environment, 'preview');
assert.match(success.previewUrl || '', /^https:\/\/avio-site-123\.avio-preview\.workers\.dev\/\?__avio_preview=[A-Za-z0-9_-]{43}$/);
assert.deepEqual(successAdapters.calls, ['ensure-repository', 'commit-export', 'deploy', 'subdomain', 'verify:' + releaseId]);
assert.ok(successDb.uploads.some((path) => path.endsWith('/index.html')));
assert.ok(successDb.updates.some((row) => row.table === 'website_deployments' && row.payload.status === 'building'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'complete_website_release_deployment'));
assert.equal(successDb.rpcCalls.find((call) => call.name === 'complete_website_release_deployment')?.args.p_preview_url, success.previewUrl);
assert.equal(successDb.upserts.length, 1);

const duplicateDb = new FakeSupabase();
duplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'ready',
}];
const duplicateAdapters = adapters();
const duplicate = await publishWebsitePreview(duplicateDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: duplicateAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.equal(duplicate.created, false);
assert.equal(duplicate.status, 'ready');
assert.deepEqual(duplicateAdapters.calls, []);
assert.equal(duplicateDb.uploads.length, 0);

const finalDuplicateDb = new FakeSupabase();
finalDuplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'failed',
}];
const finalDuplicateAdapters = adapters();
await assert.rejects(
  () => publishWebsitePreview(finalDuplicateDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: finalDuplicateAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENT_PUBLISH_ATTEMPT_FINAL',
);
assert.deepEqual(finalDuplicateAdapters.calls, []);
assert.equal(finalDuplicateDb.uploads.length, 0);

const failedDb = new FakeSupabase();
const failedAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(failedDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: failedAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'CLOUDFLARE_PUBLISH_FAILED',
);
assert.ok(failedAdapters.calls.includes('delete-worker'));
const failedStateCall = failedDb.rpcCalls.find((call) => call.name === 'fail_website_release_deployment');
assert.equal(failedStateCall?.args.p_status, 'failed');
assert.equal(failedStateCall?.args.p_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

const rollbackDb = new FakeSupabase();
rollbackDb.previousDeployment = {
  id: previousDeploymentId,
  release_id: previousReleaseId,
  provider_version_id: '923e4567-e89b-42d3-a456-426614174008',
  provider_deployment_id: 'old-deployment',
  preview_url: 'https://avio-site-123.avio-preview.workers.dev/?__avio_preview=' + 'z'.repeat(43),
  commit_sha: 'b'.repeat(40),
};
rollbackDb.previousRelease = { id: previousReleaseId, release_number: 4 };
const rollbackAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(rollbackDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: rollbackAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_ROLLED_BACK',
);
assert.ok(rollbackAdapters.calls.includes('rollback:923e4567-e89b-42d3-a456-426614174008'));
assert.ok(rollbackAdapters.calls.includes('verify:' + previousReleaseId));
const rollbackRecordCall = rollbackDb.rpcCalls.find((call) => call.name === 'record_website_rollback');
assert.equal(rollbackRecordCall?.args.p_previous_release_id, previousReleaseId);
assert.equal(rollbackRecordCall?.args.p_previous_preview_url, rollbackDb.previousDeployment.preview_url);
assert.equal(rollbackRecordCall?.args.p_previous_commit_sha, rollbackDb.previousDeployment.commit_sha);
assert.equal(rollbackRecordCall?.args.p_failed_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

console.log('Website preview publishing orchestration, idempotency, disabled guard and rollback tests passed.');
]) {
  assert.equal(migration.split(delimiter).length - 1, 2, 'SQL function delimiter must be balanced: ' + delimiter);
}
assert.match(migration, /complete_website_release_deployment/, 'Verified release and deployment state must finalize atomically.');
assert.match(migration, /fail_website_release_deployment/, 'Failure state must persist atomically.');
assert.match(migration, /record_website_rollback/, 'Verified rollback events must be recorded atomically.');
assert.match(migration, /grant execute on function public\.complete_website_release_deployment\(uuid, uuid, text, text, text, text\) to service_role/i, 'Only service_role may finalize a deployment.');
assert.match(migration, /grant execute on function public\.fail_website_release_deployment\(uuid, uuid, text, text, text, text, text\) to service_role/i, 'Only service_role may persist failure and rollback states.');
assert.match(migration, /grant execute on function public\.record_website_rollback\(uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, uuid\) to service_role/i, 'Only service_role may record verified rollback events.');
assert.match(migration, /revoke all on function public\.get_website_publishing_source_snapshot\(uuid\) from public, anon, authenticated/i, 'The source snapshot RPC must not be browser-callable.');
assert.match(migration, /grant execute on function public\.get_website_publishing_source_snapshot\(uuid\) to service_role/i, 'Only the service role may load private website source snapshots.');
assert.match(migration, /for update/i, 'The reservation RPC must lock the site row.');
assert.match(migration, /idx_website_deployments_site_idempotency/, 'Idempotency must be enforced by a database unique index.');
assert.match(migration, /idx_website_deployments_one_active_per_site/, 'Concurrent publishes must be prevented at the database layer.');
assert.match(migration, /PUBLISH_STALE_TIMEOUT/, 'Abandoned serverless reservations must be expired safely.');
assert.match(migration, /interval '10 minutes'/, 'Stale reservation expiry must exceed the five-minute Vercel execution ceiling.');
assert.match(migration, /grant execute on function public\.reserve_website_release_and_deployment[\s\S]*?to service_role/i, 'Only the server service role may reserve releases.');
assert.match(migration, /'website-releases'[\s\S]*?false/i, 'Release artifacts must be stored in a private bucket.');

const siteId = '123e4567-e89b-42d3-a456-426614174000';
const pageId = '223e4567-e89b-42d3-a456-426614174001';
const actorId = '323e4567-e89b-42d3-a456-426614174002';
const releaseId = '423e4567-e89b-42d3-a456-426614174003';
const deploymentId = '523e4567-e89b-42d3-a456-426614174004';
const previousReleaseId = '623e4567-e89b-42d3-a456-426614174005';
const previousDeploymentId = '723e4567-e89b-42d3-a456-426614174006';
const site = { id: siteId, name: 'Preview site', client_id: actorId, status: 'draft', manifest: createEmptyAvioSiteManifest(siteId, pageId) };
const page = {
  id: pageId, slug: 'home', title: 'Home', is_homepage: true, sort_order: 0,
  draft_data: createEmptyAvioPageDocument(pageId, () => 'test-node-' + Math.random().toString(16).slice(2)),
};

class FakeQuery {
  private operation: 'select' | 'update' | 'insert' | 'upsert' = 'select';
  private payload: any;
  private filters: Record<string, unknown> = {};
  constructor(private readonly db: FakeSupabase, private readonly table: string) {}
  select(_columns?: string) { return this; }
  eq(key: string, value: unknown) { this.filters[key] = value; return this; }
  not(key: string, _operator: string, value: unknown) { this.filters[key] = value; return this; }
  order(_key: string, _options?: unknown) { return this; }
  limit(_value: number) { return this; }
  maybeSingle() { return Promise.resolve(this.execute(true)); }
  update(payload: unknown) { this.operation = 'update'; this.payload = payload; return this; }
  insert(payload: unknown) { this.operation = 'insert'; this.payload = payload; return this; }
  upsert(payload: unknown, _options?: unknown) { this.operation = 'upsert'; this.payload = payload; return this; }
  private execute(single = false): any {
    if (this.operation === 'update') {
      this.db.updates.push({ table: this.table, payload: this.payload, filters: this.filters });
      return { data: null, error: null };
    }
    if (this.operation === 'insert') {
      this.db.inserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.operation === 'upsert') {
      this.db.upserts.push({ table: this.table, payload: this.payload });
      return { data: this.payload, error: null };
    }
    if (this.table === 'website_sites') return { data: site, error: null };
    if (this.table === 'website_pages') return { data: [page], error: null };
    if (this.table === 'website_assets') return { data: [], error: null };
    if (this.table === 'website_deployments') return { data: this.db.previousDeployment, error: null };
    if (this.table === 'website_releases') return { data: this.db.previousRelease, error: null };
    return { data: single ? null : [], error: null };
  }
  then(resolve: (value: any) => unknown, reject?: (reason: unknown) => unknown) {
    return Promise.resolve(this.execute()).then(resolve, reject);
  }
}

class FakeSupabase {
  updates: any[] = [];
  rpcCalls: Array<{ name: string; args: any }> = [];
  inserts: any[] = [];
  upserts: any[] = [];
  uploads: string[] = [];
  removed: string[] = [];
  previousDeployment: any = null;
  previousRelease: any = null;
  reservation: any = [{
    release_id: releaseId,
    deployment_id: deploymentId,
    release_number: 1,
    created: true,
    deployment_status: 'queued',
  }];
  from(table: string) { return new FakeQuery(this, table); }
  rpc(name: string, args: any) {
    this.rpcCalls.push({ name, args });
    if (name === 'get_website_publishing_source_snapshot') {
      return Promise.resolve({ data: { site, pages: [page], assets: [] }, error: null });
    }
    if (name === 'complete_website_release_deployment' || name === 'fail_website_release_deployment' || name === 'record_website_rollback') {
      return Promise.resolve({ data: null, error: null });
    }
    return Promise.resolve({ data: this.reservation, error: null });
  }
  storage = {
    from: (bucket: string) => ({
      download: async (_path: string) => bucket === 'website-assets'
        ? { data: new Blob(['unused']), error: null }
        : { data: null, error: new Error('wrong bucket') },
      upload: async (path: string, _bytes: Uint8Array, _options: unknown) => {
        assert.equal(bucket, 'website-releases');
        this.uploads.push(path);
        return { data: { path }, error: null };
      },
      remove: async (paths: string[]) => {
        this.removed.push(...paths);
        return { data: paths, error: null };
      },
    }),
  };
}

function adapters(options: {
  failRelease?: string;
  previousVersionId?: string;
} = {}): WebsitePreviewProviderAdapters & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    ensureRepository: async (name) => {
      calls.push('ensure-repository');
      return { id: 101, name, full_name: 'avio/' + name, html_url: 'https://github.com/avio/' + name, private: true, default_branch: 'main' };
    },
    commitExport: async (input) => {
      calls.push('commit-export');
      assert.ok(input.files['index.html']);
      return { owner: 'avio', repositoryName: input.repositoryName, repositoryUrl: 'https://github.com/avio/' + input.repositoryName, branch: 'main', commitSha: 'a'.repeat(40), fileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    deploy: async (input) => {
      calls.push('deploy');
      assert.match(input.previewToken, /^[A-Za-z0-9_-]{43}$/);
      return { workerName: input.workerName, releaseId: input.releaseId, versionId: '823e4567-e89b-42d3-a456-426614174007', deploymentId: 'cf-deploy-1', previousVersionId: options.previousVersionId, createdWorker: !options.previousVersionId, uploadedFileCount: Object.keys(input.files).length, totalBytes: 1234 };
    },
    getWorkersDevSubdomain: async () => { calls.push('subdomain'); return 'avio-preview'; },
    verifyRelease: async (_worker, targetRelease) => {
      calls.push('verify:' + targetRelease);
      if (targetRelease === options.failRelease) throw new Error('release marker mismatch');
      return { url: 'https://avio-site-123.avio-preview.workers.dev/' };
    },
    rollback: async (_worker, versionId) => {
      calls.push('rollback:' + versionId);
      return { deploymentId: 'cf-rollback-1' };
    },
    deleteWorker: async () => { calls.push('delete-worker'); },
  };
}

const enabledEnv = { WEBSITE_STUDIO_PREVIEW_PUBLISHING: 'true' } as NodeJS.ProcessEnv;
const key = 'request-key-1234567890';

const disabledDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(disabledDb, { siteId, actorId, idempotencyKey: key, env: {}, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_PUBLISHING_DISABLED',
);
assert.equal(disabledDb.updates.length, 0);

const invalidKeyDb = new FakeSupabase();
await assert.rejects(
  () => publishWebsitePreview(invalidKeyDb, { siteId, actorId, idempotencyKey: 'short', env: enabledEnv, adapters: adapters(), installationId: 123, repositoryOwner: 'avio' }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENCY_KEY_REQUIRED',
);
assert.equal(invalidKeyDb.uploads.length, 0);

const successDb = new FakeSupabase();
const successAdapters = adapters();
const success = await publishWebsitePreview(successDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: successAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.ok(successDb.rpcCalls.some((call) => call.name === 'get_website_publishing_source_snapshot'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'reserve_website_release_and_deployment'));
assert.equal(success.status, 'ready');
assert.equal(success.environment, 'preview');
assert.match(success.previewUrl || '', /^https:\/\/avio-site-123\.avio-preview\.workers\.dev\/\?__avio_preview=[A-Za-z0-9_-]{43}$/);
assert.deepEqual(successAdapters.calls, ['ensure-repository', 'commit-export', 'deploy', 'subdomain', 'verify:' + releaseId]);
assert.ok(successDb.uploads.some((path) => path.endsWith('/index.html')));
assert.ok(successDb.updates.some((row) => row.table === 'website_deployments' && row.payload.status === 'building'));
assert.ok(successDb.rpcCalls.some((call) => call.name === 'complete_website_release_deployment'));
assert.equal(successDb.rpcCalls.find((call) => call.name === 'complete_website_release_deployment')?.args.p_preview_url, success.previewUrl);
assert.equal(successDb.upserts.length, 1);

const duplicateDb = new FakeSupabase();
duplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'ready',
}];
const duplicateAdapters = adapters();
const duplicate = await publishWebsitePreview(duplicateDb, {
  siteId, actorId, idempotencyKey: key, env: enabledEnv,
  adapters: duplicateAdapters, installationId: 123, repositoryOwner: 'avio',
});
assert.equal(duplicate.created, false);
assert.equal(duplicate.status, 'ready');
assert.deepEqual(duplicateAdapters.calls, []);
assert.equal(duplicateDb.uploads.length, 0);

const finalDuplicateDb = new FakeSupabase();
finalDuplicateDb.reservation = [{
  release_id: releaseId,
  deployment_id: deploymentId,
  release_number: 1,
  created: false,
  deployment_status: 'failed',
}];
const finalDuplicateAdapters = adapters();
await assert.rejects(
  () => publishWebsitePreview(finalDuplicateDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: finalDuplicateAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'IDEMPOTENT_PUBLISH_ATTEMPT_FINAL',
);
assert.deepEqual(finalDuplicateAdapters.calls, []);
assert.equal(finalDuplicateDb.uploads.length, 0);

const failedDb = new FakeSupabase();
const failedAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(failedDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: failedAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'CLOUDFLARE_PUBLISH_FAILED',
);
assert.ok(failedAdapters.calls.includes('delete-worker'));
const failedStateCall = failedDb.rpcCalls.find((call) => call.name === 'fail_website_release_deployment');
assert.equal(failedStateCall?.args.p_status, 'failed');
assert.equal(failedStateCall?.args.p_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

const rollbackDb = new FakeSupabase();
rollbackDb.previousDeployment = {
  id: previousDeploymentId,
  release_id: previousReleaseId,
  provider_version_id: '923e4567-e89b-42d3-a456-426614174008',
  provider_deployment_id: 'old-deployment',
  preview_url: 'https://avio-site-123.avio-preview.workers.dev/?__avio_preview=' + 'z'.repeat(43),
  commit_sha: 'b'.repeat(40),
};
rollbackDb.previousRelease = { id: previousReleaseId, release_number: 4 };
const rollbackAdapters = adapters({ failRelease: releaseId });
await assert.rejects(
  () => publishWebsitePreview(rollbackDb, {
    siteId, actorId, idempotencyKey: key, env: enabledEnv,
    adapters: rollbackAdapters, installationId: 123, repositoryOwner: 'avio',
  }),
  (error: unknown) => error instanceof WebsitePublishingError && error.code === 'PREVIEW_ROLLED_BACK',
);
assert.ok(rollbackAdapters.calls.includes('rollback:923e4567-e89b-42d3-a456-426614174008'));
assert.ok(rollbackAdapters.calls.includes('verify:' + previousReleaseId));
const rollbackRecordCall = rollbackDb.rpcCalls.find((call) => call.name === 'record_website_rollback');
assert.equal(rollbackRecordCall?.args.p_previous_release_id, previousReleaseId);
assert.equal(rollbackRecordCall?.args.p_previous_preview_url, rollbackDb.previousDeployment.preview_url);
assert.equal(rollbackRecordCall?.args.p_previous_commit_sha, rollbackDb.previousDeployment.commit_sha);
assert.equal(rollbackRecordCall?.args.p_failed_provider_version_id, '823e4567-e89b-42d3-a456-426614174007');

console.log('Website preview publishing orchestration, idempotency, disabled guard and rollback tests passed.');
