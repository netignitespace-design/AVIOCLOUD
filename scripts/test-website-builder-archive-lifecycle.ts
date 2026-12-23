import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express, { Router } from 'express';
import type { AddressInfo } from 'node:net';
import { requirePortalAuth, type AuthenticatedRequest } from '../server/portalRoutes.js';
import { registerWebsiteBuilderRoutes } from '../server/websiteBuilderRoutes.js';
import { createEmptyAvioSiteManifest } from '../src/portal/website-builder/engine/site.js';
import { createEmptyAvioPageDocument } from '../src/portal/website-builder/engine/document.js';

process.env.NODE_ENV = 'test';

const CLIENT_A_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const CLIENT_B_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const USER_A_ID = '11111111-1111-4111-8111-11111111111a';
const USER_B_ID = '22222222-2222-4222-8222-22222222222b';
const DUAL_CLIENT_ID = 'cli_apex_law';
const ADMIN_AUTH_ID = '11111111-1111-4111-8111-111111111111';

interface MockDbOptions {
  preMigrationMode?: boolean;
  missingTableCode?: '42P01' | 'PGRST205';
  failOnInsertTable?: 'website_pages' | 'website_page_revisions' | null;
}

class MockSupabaseBuilder {
  private readonly store: Map<string, any[]>;
  private readonly removedPaths: string[];
  private readonly opts: MockDbOptions;
  private table: string;
  private filters: Array<{ op: 'eq' | 'neq'; col: string; val: any }> = [];
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select';
  private payload: any = null;
  private headOnly = false;
  private countMode = false;
  private wantSelect = false;

  constructor(store: Map<string, any[]>, removedPaths: string[], opts: MockDbOptions, table: string) {
    this.store = store;
    this.removedPaths = removedPaths;
    this.opts = opts;
    this.table = table;
  }

  select(_cols = '*', options?: { count?: string; head?: boolean }) {
    if (this.op === 'insert' || this.op === 'update') {
      this.wantSelect = true;
      return this;
    }
    this.op = 'select';
    this.countMode = Boolean(options?.count);
    this.headOnly = Boolean(options?.head);
    return this;
  }
  insert(data: any) {
    this.op = 'insert';
    this.payload = data;
    return this;
  }
  update(data: any) {
    this.op = 'update';
    this.payload = data;
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  eq(col: string, val: any) {
    this.filters.push({ op: 'eq', col, val });
    return this;
  }
  neq(col: string, val: any) {
    this.filters.push({ op: 'neq', col, val });
    return this;
  }
  order() {
    return this;
  }
  limit() {
    return this;
  }
  async maybeSingle() {
    const res = await this.execute();
    if (res.error) return { data: null, error: res.error };
    const rows = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
    return { data: rows[0] ?? null, error: null };
  }
  async single() {
    const res = await this.execute();
    if (res.error) return { data: null, error: res.error };
    const rows = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
    if (rows.length === 0) {
      return { data: null, error: { code: 'PGRST116', message: 'No rows found' } };
    }
    return { data: rows[0], error: null };
  }
  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: any) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return this.execute().then(onfulfilled, onrejected);
  }

  private matches(row: any): boolean {
    return this.filters.every((f) => (f.op === 'eq' ? row[f.col] === f.val : row[f.col] !== f.val));
  }

  private async execute(): Promise<{ data: any; error: any; count?: number }> {
    const isExtensionTable = [
      'website_releases',
      'website_deployments',
      'website_site_repositories',
      'website_site_domains',
    ].includes(this.table);

    if (this.opts.preMigrationMode && isExtensionTable) {
      return {
        data: null,
        error: {
          code: this.opts.missingTableCode || '42P01',
          message: `relation "public.${this.table}" does not exist`,
        },
      };
    }

    const rows = this.store.get(this.table) || [];
    const now = new Date().toISOString();

    if (this.op === 'select') {
      const matched = rows.filter((r) => this.matches(r)).map((r) => {
        if (this.table === 'website_pages') {
          const parentSite = (this.store.get('website_sites') || []).find((s) => s.id === r.site_id);
          return { ...structuredClone(r), website_sites: parentSite ? structuredClone(parentSite) : null };
        }
        return structuredClone(r);
      });
      return {
        data: this.headOnly ? null : matched,
        count: this.countMode ? matched.length : undefined,
        error: null,
      };
    }

    if (this.op === 'insert') {
      if (this.opts.failOnInsertTable === this.table) {
        return { data: null, error: { code: 'XX000', message: `Simulated insert failure on ${this.table}` } };
      }
      const items = Array.isArray(this.payload) ? this.payload : [this.payload];
      const inserted = items.map((item) => {
        const row = {
          id: item.id || crypto.randomUUID(),
          created_at: item.created_at || now,
          updated_at: item.updated_at || now,
          ...(this.table === 'website_sites' ? { status: item.status || 'draft', manifest: item.manifest || {}, manifest_revision: item.manifest_revision ?? 0, archived_at: item.archived_at ?? null } : {}),
          ...(this.table === 'website_pages' ? { revision: item.revision ?? 1, is_homepage: item.is_homepage ?? false, sort_order: item.sort_order ?? 0, seo: item.seo ?? {} } : {}),
          ...structuredClone(item),
        };
        rows.push(row);
        return structuredClone(row);
      });
      this.store.set(this.table, rows);
      return { data: this.wantSelect ? inserted : null, error: null };
    }

    if (this.op === 'update') {
      if (
        this.opts.preMigrationMode &&
        this.table === 'website_sites' &&
        Object.prototype.hasOwnProperty.call(this.payload || {}, 'archived_at')
      ) {
        return {
          data: null,
          error: { code: '42703', message: 'column "archived_at" of relation "website_sites" does not exist' },
        };
      }

      if (this.table === 'website_releases') {
        const immutableCols = ['id', 'site_id', 'release_number', 'release_manifest', 'export_sha256', 'renderer_version', 'created_by', 'created_at'];
        for (const col of immutableCols) {
          if (Object.prototype.hasOwnProperty.call(this.payload || {}, col)) {
            return { data: null, error: { code: '42501', message: 'website_release_snapshots_are_immutable' } };
          }
        }
      }

      const updated: any[] = [];
      for (let i = 0; i < rows.length; i++) {
        if (this.matches(rows[i])) {
          rows[i] = { ...rows[i], ...structuredClone(this.payload) };
          updated.push(structuredClone(rows[i]));
        }
      }
      this.store.set(this.table, rows);
      return { data: this.wantSelect ? updated : null, error: null };
    }

    if (this.op === 'delete') {
      const toDelete = rows.filter((r) => this.matches(r));

      // Simulate trg_website_releases_immutable DELETE guard
      if (this.table === 'website_releases' && toDelete.length > 0) {
        return { data: null, error: { code: '42501', message: 'website_release_snapshots_are_immutable' } };
      }

      // Simulate ON DELETE RESTRICT for website_releases and website_deployments -> website_sites
      if (this.table === 'website_sites') {
        const siteIds = new Set(toDelete.map((r) => r.id));
        const hasReleases = (this.store.get('website_releases') || []).some((rel) => siteIds.has(rel.site_id));
        const hasDeployments = (this.store.get('website_deployments') || []).some((dep) => siteIds.has(dep.site_id));
        if (!this.opts.preMigrationMode && (hasReleases || hasDeployments)) {
          return { data: null, error: { code: '23503', message: 'update or delete on table "website_sites" violates foreign key constraint' } };
        }
        // Cascade deletes for pages, assets, repositories, domains
        const pages = this.store.get('website_pages') || [];
        const deletedPageIds = new Set(pages.filter((p) => siteIds.has(p.site_id)).map((p) => p.id));
        this.store.set('website_pages', pages.filter((p) => !siteIds.has(p.site_id)));
        this.store.set('website_page_revisions', (this.store.get('website_page_revisions') || []).filter((rev) => !deletedPageIds.has(rev.page_id)));
        this.store.set('website_assets', (this.store.get('website_assets') || []).filter((a) => !siteIds.has(a.site_id)));
        this.store.set('website_site_repositories', (this.store.get('website_site_repositories') || []).filter((r) => !siteIds.has(r.site_id)));
        this.store.set('website_site_domains', (this.store.get('website_site_domains') || []).filter((d) => !siteIds.has(d.site_id)));
      }

      if (this.table === 'website_pages') {
        const pageIds = new Set(toDelete.map((r) => r.id));
        this.store.set('website_page_revisions', (this.store.get('website_page_revisions') || []).filter((rev) => !pageIds.has(rev.page_id)));
      }

      const remaining = rows.filter((r) => !this.matches(r));
      this.store.set(this.table, remaining);
      return { data: this.wantSelect ? toDelete : null, error: null };
    }

    return { data: null, error: null };
  }
}

function createMockSupabase(opts: MockDbOptions = {}) {
  const store = new Map<string, any[]>([
    ['client_profiles', [
      { id: CLIENT_A_ID, business_name: 'Client A Studio', email: 'a@example.com' },
      { id: CLIENT_B_ID, business_name: 'Client B Studio', email: 'b@example.com' },
      { id: DUAL_CLIENT_ID, business_name: 'Apex Law & Advisory', email: 'client@apexlaw.co.za' },
    ]],
    ['website_sites', []],
    ['website_pages', []],
    ['website_page_revisions', []],
    ['website_assets', []],
    ['website_site_repositories', []],
    ['website_releases', []],
    ['website_deployments', []],
    ['website_site_domains', []],
  ]);
  const removedPaths: string[] = [];

  const client = {
    store,
    removedPaths,
    from(table: string) {
      return new MockSupabaseBuilder(store, removedPaths, opts, table);
    },
    storage: {
      from(_bucket: string) {
        return {
          async remove(paths: string[]) {
            if (opts.preMigrationMode) {
              return { data: null, error: { code: 'NoSuchBucket', message: 'Bucket not found' } };
            }
            removedPaths.push(...paths);
            return { data: paths, error: null };
          },
          async createSignedUrl(path: string) {
            return { data: { signedUrl: 'https://signed.example.test/' + path }, error: null };
          },
          async createSignedUploadUrl(path: string) {
            return { data: { signedUrl: 'https://upload.example.test/' + path, token: 'tok_123' }, error: null };
          },
        };
      },
    },
    async rpc(name: string, args: Record<string, any>) {
      const sites = store.get('website_sites') || [];
      const pages = store.get('website_pages') || [];
      const revisions = store.get('website_page_revisions') || [];
      const now = new Date().toISOString();

      if (name === 'save_website_site_manifest') {
        const idx = sites.findIndex((s) => s.id === args.p_site_id && s.manifest_revision === args.p_expected_revision);
        if (idx === -1) return { data: null, error: { code: '40001', message: 'site_manifest_revision_conflict' } };
        sites[idx] = {
          ...sites[idx],
          manifest: structuredClone(args.p_manifest),
          manifest_revision: sites[idx].manifest_revision + 1,
          updated_by: args.p_actor_id,
          updated_at: now,
        };
        return { data: structuredClone(sites[idx]), error: null };
      }

      if (name === 'save_website_page_revision') {
        const idx = pages.findIndex((p) => p.id === args.p_page_id && p.revision === args.p_expected_revision);
        if (idx === -1) return { data: null, error: { code: '40001', message: 'revision_conflict' } };
        pages[idx] = {
          ...pages[idx],
          draft_data: structuredClone(args.p_data),
          revision: pages[idx].revision + 1,
          updated_by: args.p_actor_id,
          updated_at: now,
        };
        revisions.push({
          id: crypto.randomUUID(),
          page_id: pages[idx].id,
          revision: pages[idx].revision,
          data: structuredClone(args.p_data),
          change_note: args.p_change_note ?? null,
          created_by: args.p_actor_id,
          created_at: now,
        });
        return { data: structuredClone(pages[idx]), error: null };
      }

      if (name === 'set_website_homepage') {
        const target = pages.find((p) => p.id === args.p_page_id && p.site_id === args.p_site_id);
        if (!target) return { data: null, error: { code: 'P0002', message: 'website_page_not_found' } };
        for (const p of pages) {
          if (p.site_id === args.p_site_id) p.is_homepage = p.id === args.p_page_id;
        }
        return { data: structuredClone(target), error: null };
      }

      if (name === 'reorder_website_pages') {
        const orderMap = new Map((args.p_page_ids as string[]).map((id, i) => [id, i]));
        const sitePages = pages.filter((p) => p.site_id === args.p_site_id);
        for (const p of sitePages) {
          const nextOrder = orderMap.get(p.id);
          if (nextOrder === undefined) return { data: null, error: { code: '22023', message: 'page_order_must_include_every_site_page' } };
          p.sort_order = nextOrder;
        }
        return { data: structuredClone(sitePages), error: null };
      }

      return { data: null, error: { code: '42883', message: 'function not found' } };
    },
  };

  return client;
}

function testPortalAuth(req: AuthenticatedRequest, res: any, next: any) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (token === 'test_client_owner_a') {
    req.clientUser = {
      id: CLIENT_A_ID,
      clientId: CLIENT_A_ID,
      authUserId: USER_A_ID,
      email: 'a@example.com',
      fullName: 'Owner A',
      businessName: 'Client A Studio',
      phone: '',
      role: 'client',
      availableRoles: ['client'],
      portalAccess: { admin: false, client: true, affiliate: false },
      avatarInitials: 'OA',
      notificationsEnabled: { projectMilestones: true, supportReplies: true, invoices: true, maintenanceNotices: true },
      createdAt: new Date().toISOString(),
    };
    return next();
  }
  if (token === 'test_client_owner_b') {
    req.clientUser = {
      id: CLIENT_B_ID,
      clientId: CLIENT_B_ID,
      authUserId: USER_B_ID,
      email: 'b@example.com',
      fullName: 'Owner B',
      businessName: 'Client B Studio',
      phone: '',
      role: 'client',
      availableRoles: ['client'],
      portalAccess: { admin: false, client: true, affiliate: false },
      avatarInitials: 'OB',
      notificationsEnabled: { projectMilestones: true, supportReplies: true, invoices: true, maintenanceNotices: true },
      createdAt: new Date().toISOString(),
    };
    return next();
  }
  return requirePortalAuth(req, res, next);
}

function seedSiteWithHistory(
  db: ReturnType<typeof createMockSupabase>,
  options: {
    clientId: string;
    name: string;
    status?: 'draft' | 'published' | 'archived';
    withReleases?: boolean;
    withDeployments?: boolean;
    withRepo?: boolean;
    withAssets?: boolean;
  },
) {
  const siteId = crypto.randomUUID();
  const pageId = crypto.randomUUID();
  const doc = createEmptyAvioPageDocument(pageId, () => crypto.randomUUID());
  const manifest = createEmptyAvioSiteManifest(siteId, pageId);
  const createdAt = '2026-11-27T00:00:00.000Z';

  db.store.get('website_sites')!.push({
    id: siteId,
    client_id: options.clientId,
    name: options.name,
    primary_domain: null,
    status: options.status || 'draft',
    archived_at: options.status === 'archived' ? createdAt : null,
    manifest,
    manifest_revision: 1,
    created_by: ADMIN_AUTH_ID,
    updated_by: ADMIN_AUTH_ID,
    created_at: createdAt,
    updated_at: createdAt,
  });

  db.store.get('website_pages')!.push({
    id: pageId,
    site_id: siteId,
    slug: 'home',
    title: 'Home',
    is_homepage: true,
    sort_order: 0,
    revision: 1,
    draft_data: doc,
    seo: {},
    created_by: ADMIN_AUTH_ID,
    updated_by: ADMIN_AUTH_ID,
    created_at: createdAt,
    updated_at: createdAt,
  });

  db.store.get('website_page_revisions')!.push({
    id: crypto.randomUUID(),
    page_id: pageId,
    revision: 1,
    data: doc,
    change_note: 'Initial page',
    created_by: ADMIN_AUTH_ID,
    created_at: createdAt,
  });

  if (options.withAssets) {
    db.store.get('website_assets')!.push({
      id: crypto.randomUUID(),
      site_id: siteId,
      storage_path: `${siteId}/hero.png`,
      file_name: 'hero.png',
      mime_type: 'image/png',
      size_bytes: 1024,
      alt_text: 'Hero image',
      created_by: ADMIN_AUTH_ID,
      created_at: createdAt,
    });
  }

  let releaseSnapshot: any = null;
  if (options.withReleases || options.withDeployments) {
    const releaseId = crypto.randomUUID();
    releaseSnapshot = {
      id: releaseId,
      site_id: siteId,
      release_number: 1,
      release_manifest: { siteId, pages: [{ id: pageId, slug: 'home' }] },
      export_sha256: 'a'.repeat(64),
      renderer_version: '1.0.0',
      status: 'published',
      created_by: ADMIN_AUTH_ID,
      created_at: '2026-11-27T01:00:00.000Z',
      published_at: '2026-11-27T01:01:00.000Z',
      archived_at: null,
    };
    db.store.get('website_releases')!.push(structuredClone(releaseSnapshot));
  }

  let deploymentSnapshot: any = null;
  if (options.withDeployments && releaseSnapshot) {
    deploymentSnapshot = {
      id: crypto.randomUUID(),
      site_id: siteId,
      release_id: releaseSnapshot.id,
      provider: 'cloudflare-workers',
      provider_project_id: 'cf-worker-site-1',
      provider_deployment_id: 'cf-dep-1',
      environment: 'production',
      status: 'ready',
      preview_url: 'https://preview.aviocloud.workers.dev',
      production_url: 'https://client-site.aviocloud.space',
      commit_sha: 'b'.repeat(40),
      created_by: ADMIN_AUTH_ID,
      created_at: '2026-11-27T01:02:00.000Z',
      updated_at: '2026-11-27T01:03:00.000Z',
    };
    db.store.get('website_deployments')!.push(structuredClone(deploymentSnapshot));
  }

  let repoSnapshot: any = null;
  if (options.withRepo) {
    repoSnapshot = {
      id: crypto.randomUUID(),
      site_id: siteId,
      provider: 'github',
      repository_id: 987654321,
      repository_owner: 'aviocloud-sites',
      repository_name: 'client-a-site',
      default_branch: 'main',
      status: 'ready',
      created_by: ADMIN_AUTH_ID,
      created_at: createdAt,
      updated_at: createdAt,
    };
    db.store.get('website_site_repositories')!.push(structuredClone(repoSnapshot));
  }

  return { siteId, pageId, doc, manifest, releaseSnapshot, deploymentSnapshot, repoSnapshot };
}

async function run() {
  let currentDb = createMockSupabase();
  const app = express();
  app.use(express.json({ limit: '512kb' }));
  const router = Router();
  registerWebsiteBuilderRoutes(router, {
    requirePortalAuth: testPortalAuth,
    getDb: () => currentDb,
  });
  app.use('/api/portal', router);

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}/api/portal`;

  async function api(
    path: string,
    options: { method?: string; token?: string; roleHeader?: string; body?: any } = {},
  ) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.roleHeader) headers['X-Portal-Role'] = options.roleHeader;
    const response = await fetch(baseUrl + path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const json = await response.json();
    return { status: response.status, json };
  }

  try {
    // 1. Deleting an empty draft site succeeds (and removes private storage objects cleanly)
    const emptyDraft = seedSiteWithHistory(currentDb, {
      clientId: CLIENT_A_ID,
      name: 'Empty Draft Site',
      withAssets: true,
    });
    const deleteDraftRes = await api(`/website-builder/sites/${emptyDraft.siteId}`, {
      method: 'DELETE',
      token: 'test_client_owner_a',
    });
    assert.equal(deleteDraftRes.status, 200);
    assert.equal(deleteDraftRes.json.success, true);
    assert.equal(currentDb.store.get('website_sites')!.some((s) => s.id === emptyDraft.siteId), false);
    assert.equal(currentDb.store.get('website_pages')!.some((p) => p.site_id === emptyDraft.siteId), false);
    assert.ok(currentDb.removedPaths.includes(`${emptyDraft.siteId}/hero.png`), 'Empty draft cleanup removes storage files.');

    // 2. Archiving a site with website_releases succeeds; delete is rejected (409); immutable snapshot fields preserved
    const releaseSite = seedSiteWithHistory(currentDb, {
      clientId: CLIENT_A_ID,
      name: 'Release Backed Site',
      status: 'published',
      withReleases: true,
    });
    const delReleaseRes = await api(`/website-builder/sites/${releaseSite.siteId}`, {
      method: 'DELETE',
      token: 'test_client_owner_a',
    });
    assert.equal(delReleaseRes.status, 409);
    assert.equal(delReleaseRes.json.code, 'SITE_REQUIRES_ARCHIVE');
    assert.equal(delReleaseRes.json.archiveRecommended, true);
    assert.equal(currentDb.store.get('website_sites')!.some((s) => s.id === releaseSite.siteId), true);

    const archiveRes = await api(`/website-builder/sites/${releaseSite.siteId}/archive`, {
      method: 'POST',
      token: 'test_client_owner_a',
      body: {},
    });
    assert.equal(archiveRes.status, 200);
    assert.equal(archiveRes.json.site.status, 'archived');
    assert.ok(archiveRes.json.site.archived_at);
    assert.equal(archiveRes.json.archivedReleaseCount, 1);

    const storedRelease = currentDb.store.get('website_releases')!.find((r) => r.id === releaseSite.releaseSnapshot.id);
    assert.equal(storedRelease.status, 'archived');
    assert.ok(storedRelease.archived_at);
    for (const col of ['id', 'site_id', 'release_number', 'release_manifest', 'export_sha256', 'renderer_version', 'created_by', 'created_at']) {
      assert.deepEqual(storedRelease[col], releaseSite.releaseSnapshot[col], `Immutable release field ${col} must remain unchanged.`);
    }

    // Idempotent second archive call remains safe
    const archiveAgainRes = await api(`/website-builder/sites/${releaseSite.siteId}/archive`, {
      method: 'POST',
      token: 'test_client_owner_a',
      body: {},
    });
    assert.equal(archiveAgainRes.status, 200);
    assert.equal(archiveAgainRes.json.alreadyArchived, true);

    // 3. Archiving a site with website_deployments + repository preserves deployment & repo history
    const deployedSite = seedSiteWithHistory(currentDb, {
      clientId: CLIENT_A_ID,
      name: 'Deployed Site',
      status: 'published',
      withReleases: true,
      withDeployments: true,
      withRepo: true,
    });
    const delDeployedRes = await api(`/website-builder/sites/${deployedSite.siteId}`, {
      method: 'DELETE',
      token: 'test_auth_super_admin',
    });
    assert.equal(delDeployedRes.status, 409);
    assert.equal(delDeployedRes.json.code, 'SITE_REQUIRES_ARCHIVE');

    const archDeployedRes = await api(`/website-builder/sites/${deployedSite.siteId}/archive`, {
      method: 'POST',
      token: 'test_auth_super_admin',
      body: {},
    });
    assert.equal(archDeployedRes.status, 200);
    assert.equal(archDeployedRes.json.preservedDeployments, 1);
    const storedDeployment = currentDb.store.get('website_deployments')!.find((d) => d.id === deployedSite.deploymentSnapshot.id);
    assert.deepEqual(storedDeployment, deployedSite.deploymentSnapshot, 'Deployment history must remain completely unchanged.');
    const storedRepo = currentDb.store.get('website_site_repositories')!.find((r) => r.site_id === deployedSite.siteId);
    assert.deepEqual(storedRepo, deployedSite.repoSnapshot, 'Repository mapping must remain preserved.');

    // 4. Attempting to edit, preview drafts, or publish an archived site fails closed with 409 WEBSITE_ARCHIVED
    const blockedChecks = await Promise.all([
      api(`/website-builder/sites/${deployedSite.siteId}/pages`, { token: 'test_client_owner_a' }),
      api(`/website-builder/pages/${deployedSite.pageId}`, { token: 'test_client_owner_a' }),
      api(`/website-builder/sites/${deployedSite.siteId}/pages`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: { title: 'About', slug: 'about' },
      }),
      api(`/website-builder/pages/${deployedSite.pageId}`, {
        method: 'PUT',
        token: 'test_client_owner_a',
        body: { expectedRevision: 1, data: deployedSite.doc },
      }),
      api(`/website-builder/pages/${deployedSite.pageId}/metadata`, {
        method: 'PATCH',
        token: 'test_client_owner_a',
        body: { title: 'New Title' },
      }),
      api(`/website-builder/pages/${deployedSite.pageId}/duplicate`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: {},
      }),
      api(`/website-builder/pages/${deployedSite.pageId}/homepage`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: {},
      }),
      api(`/website-builder/sites/${deployedSite.siteId}/pages/reorder`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: { pageIds: [deployedSite.pageId] },
      }),
      api(`/website-builder/pages/${deployedSite.pageId}`, {
        method: 'DELETE',
        token: 'test_client_owner_a',
      }),
      api(`/website-builder/pages/${deployedSite.pageId}/restore/1`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: {},
      }),
      api(`/website-builder/sites/${deployedSite.siteId}/manifest`, {
        method: 'PUT',
        token: 'test_client_owner_a',
        body: { expectedRevision: 1, manifest: deployedSite.manifest },
      }),
      api(`/website-builder/sites/${deployedSite.siteId}/assets/upload-url`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: { fileName: 'pic.png', mimeType: 'image/png', sizeBytes: 1024 },
      }),
      api(`/website-builder/sites/${deployedSite.siteId}/publish`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: {},
      }),
    ]);
    for (const check of blockedChecks) {
      assert.equal(check.status, 409, `Expected 409 for archived site operation, got ${check.status}: ${JSON.stringify(check.json)}`);
      assert.equal(check.json.code, 'WEBSITE_ARCHIVED');
    }

    // 5. Explicit restore transitions archived site back to 'draft', re-enables editing & draft-preview, and keeps releases/deployments intact
    const restoreRes = await api(`/website-builder/sites/${deployedSite.siteId}/restore`, {
      method: 'POST',
      token: 'test_client_owner_a',
      body: {},
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.json.site.status, 'draft');
    assert.equal(restoreRes.json.site.archived_at, null);

    const previewAfterRestore = await api(`/website-builder/pages/${deployedSite.pageId}`, { token: 'test_client_owner_a' });
    assert.equal(previewAfterRestore.status, 200);
    const saveManifestAfterRestore = await api(`/website-builder/sites/${deployedSite.siteId}/manifest`, {
      method: 'PUT',
      token: 'test_client_owner_a',
      body: { expectedRevision: 1, manifest: deployedSite.manifest },
    });
    assert.equal(saveManifestAfterRestore.status, 200);
    const publishActiveRes = await api(`/website-builder/sites/${deployedSite.siteId}/publish`, {
      method: 'POST',
      token: 'test_client_owner_a',
      body: {},
    });
    assert.equal(publishActiveRes.status, 503, 'Restored site passes archive guard and fails closed while preview publishing is disabled.');
    assert.equal(publishActiveRes.json.code, 'PREVIEW_PUBLISHING_DISABLED');
    assert.equal(currentDb.store.get('website_deployments')!.filter((d) => d.site_id === deployedSite.siteId).length, 1);
    assert.equal(currentDb.store.get('website_releases')!.filter((r) => r.site_id === deployedSite.siteId).length, 1);
    assert.equal(currentDb.store.get('website_releases')!.length, 2);

    // 6. Unauthorized, wrong-role, and cross-client attempts are rejected cleanly
    const dualOwnSite = seedSiteWithHistory(currentDb, {
      clientId: DUAL_CLIENT_ID,
      name: 'Dual Admin Personal Site',
    });

    const authMatrix: Array<{ label: string; res: { status: number; json: any }; expected: number }> = [
      { label: 'unauthenticated archive', res: await api(`/website-builder/sites/${deployedSite.siteId}/archive`, { method: 'POST', body: {} }), expected: 401 },
      { label: 'unauthenticated restore', res: await api(`/website-builder/sites/${deployedSite.siteId}/restore`, { method: 'POST', body: {} }), expected: 401 },
      { label: 'unauthenticated delete', res: await api(`/website-builder/sites/${deployedSite.siteId}`, { method: 'DELETE' }), expected: 401 },
      { label: 'unauthenticated publish', res: await api(`/website-builder/sites/${deployedSite.siteId}/publish`, { method: 'POST', body: {} }), expected: 401 },
      { label: 'inactive admin archive', res: await api(`/website-builder/sites/${deployedSite.siteId}/archive`, { method: 'POST', token: 'test_auth_inactive_admin', body: {} }), expected: 403 },
      { label: 'no_portal user delete', res: await api(`/website-builder/sites/${deployedSite.siteId}`, { method: 'DELETE', token: 'test_auth_no_portal' }), expected: 403 },
      { label: 'affiliate user archive', res: await api(`/website-builder/sites/${deployedSite.siteId}/archive`, { method: 'POST', token: 'test_affiliate_token_partner@test.com', body: {} }), expected: 403 },
      { label: 'cross-client archive', res: await api(`/website-builder/sites/${deployedSite.siteId}/archive`, { method: 'POST', token: 'test_client_owner_b', body: {} }), expected: 403 },
      { label: 'cross-client restore', res: await api(`/website-builder/sites/${deployedSite.siteId}/restore`, { method: 'POST', token: 'test_client_owner_b', body: {} }), expected: 403 },
      { label: 'cross-client delete', res: await api(`/website-builder/sites/${deployedSite.siteId}`, { method: 'DELETE', token: 'test_client_owner_b' }), expected: 403 },
      { label: 'cross-client publish', res: await api(`/website-builder/sites/${deployedSite.siteId}/publish`, { method: 'POST', token: 'test_client_owner_b', body: {} }), expected: 403 },
      { label: 'dual-role X-Portal-Role: client cross-client archive', res: await api(`/website-builder/sites/${deployedSite.siteId}/archive`, { method: 'POST', token: 'test_auth_dual_admin', roleHeader: 'client', body: {} }), expected: 403 },
      { label: 'dual-role X-Portal-Role: affiliate denial', res: await api(`/website-builder/sites/${dualOwnSite.siteId}/archive`, { method: 'POST', token: 'test_auth_dual_admin', roleHeader: 'affiliate', body: {} }), expected: 403 },
      { label: 'dual-role X-Portal-Role: client own site archive', res: await api(`/website-builder/sites/${dualOwnSite.siteId}/archive`, { method: 'POST', token: 'test_auth_dual_admin', roleHeader: 'client', body: {} }), expected: 200 },
      { label: 'dual-role X-Portal-Role: admin cross-client restore', res: await api(`/website-builder/sites/${dualOwnSite.siteId}/restore`, { method: 'POST', token: 'test_auth_dual_admin', roleHeader: 'admin', body: {} }), expected: 200 },
    ];

    for (const item of authMatrix) {
      assert.equal(item.res.status, item.expected, `${item.label} expected ${item.expected}, got ${item.res.status}: ${JSON.stringify(item.res.json)}`);
    }

    // 7. Pre-migration compatibility mode (when 20261223074612 extension tables & archived_at column do not exist)
    for (const missingCode of ['42P01', 'PGRST205'] as const) {
      currentDb = createMockSupabase({ preMigrationMode: true, missingTableCode: missingCode });
      const preMigSite = seedSiteWithHistory(currentDb, {
        clientId: CLIENT_A_ID,
        name: `Pre-Migration Site (${missingCode})`,
      });
      const preArch = await api(`/website-builder/sites/${preMigSite.siteId}/archive`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: {},
      });
      assert.equal(preArch.status, 200);
      assert.equal(preArch.json.site.status, 'archived');
      assert.equal(preArch.json.archivedReleaseCount, 0);

      const preBlockedEdit = await api(`/website-builder/pages/${preMigSite.pageId}`, {
        token: 'test_client_owner_a',
      });
      assert.equal(preBlockedEdit.status, 409);

      const preRestore = await api(`/website-builder/sites/${preMigSite.siteId}/restore`, {
        method: 'POST',
        token: 'test_client_owner_a',
        body: {},
      });
      assert.equal(preRestore.status, 200);
      assert.equal(preRestore.json.site.status, 'draft');

      const preDelete = await api(`/website-builder/sites/${preMigSite.siteId}`, {
        method: 'DELETE',
        token: 'test_client_owner_a',
      });
      assert.equal(preDelete.status, 200);
      assert.equal(currentDb.store.get('website_sites')!.length, 0);
    }

    // 8. Site-creation rollback cleanup (oversized homepageData, page insert failure, revision insert failure)
    currentDb = createMockSupabase();
    const oversizedRes = await api('/website-builder/sites', {
      method: 'POST',
      token: 'test_auth_super_admin',
      body: {
        clientId: CLIENT_A_ID,
        name: 'Oversized Site',
        homepageData: { root: { props: { pad: 'x'.repeat(85 * 1024) } }, content: [] },
      },
    });
    assert.equal(oversizedRes.status, 413);
    assert.equal(currentDb.store.get('website_sites')!.length, 0, 'Oversized homepageData must roll back website_sites row.');

    currentDb = createMockSupabase({ failOnInsertTable: 'website_pages' });
    const pageFailRes = await api('/website-builder/sites', {
      method: 'POST',
      token: 'test_auth_super_admin',
      body: { clientId: CLIENT_A_ID, name: 'Page Fail Site' },
    });
    assert.equal(pageFailRes.status, 500);
    assert.equal(currentDb.store.get('website_sites')!.length, 0, 'Page insert failure must roll back website_sites row.');

    currentDb = createMockSupabase({ failOnInsertTable: 'website_page_revisions' });
    const revFailRes = await api('/website-builder/sites', {
      method: 'POST',
      token: 'test_auth_super_admin',
      body: { clientId: CLIENT_A_ID, name: 'Revision Fail Site' },
    });
    assert.equal(revFailRes.status, 500);
    assert.equal(currentDb.store.get('website_sites')!.length, 0, 'Revision insert failure must roll back website_sites row.');

    console.log('AVIO Website Builder archive, delete, restore, and migration compatibility tests passed.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

void run().catch((err) => {
  console.error(err);
  process.exit(1);
});
