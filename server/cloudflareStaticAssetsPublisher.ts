import { createHash, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';

export type CloudflareStaticFile = string | Uint8Array;

export type CloudflareStaticDeploymentInput = {
  workerName: string;
  releaseId?: string;
  commitSha?: string;
  previewToken: string;
  previousVersionId?: string;
  previousDeploymentId?: string;
  files: Record<string, CloudflareStaticFile>;
};

export class CloudflareStaticDeploymentError extends Error {
  constructor(
    message: string,
    readonly versionId: string,
    readonly previousVersionId: string | undefined,
    readonly createdWorker: boolean,
  ) {
    super(message);
    this.name = 'CloudflareStaticDeploymentError';
  }
}

export type CloudflareStaticDeploymentResult = {
  workerName: string;
  releaseId: string;
  versionId: string;
  deploymentId: string;
  previousVersionId?: string;
  createdWorker: boolean;
  uploadedFileCount: number;
  totalBytes: number;
};

type CloudflareApiResponse<T> = {
  success?: boolean;
  errors?: Array<{ message?: string; code?: number }>;
  result?: T;
};

type WorkerVersion = { id: string; number?: number; metadata?: { created_on?: string } };
type WorkerDeployment = { id: string; created_on?: string; versions: Array<{ version_id: string; percentage: number }> };

type FetchLike = typeof fetch;

const API_BASE = 'https://api.cloudflare.com/client/v4';
const WORKER_NAME_RE = /^[a-z0-9_][a-z0-9-_]{0,62}$/;
const RELEASE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const VERSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function contentTypeForPath(path: string) {
  const extension = path.split('.').pop()?.toLowerCase();
  switch (extension) {
    case 'html': return 'text/html; charset=utf-8';
    case 'css': return 'text/css; charset=utf-8';
    case 'js': return 'application/javascript';
    case 'json': return 'application/json';
    case 'xml': return 'application/xml';
    case 'txt': return 'text/plain; charset=utf-8';
    case 'svg': return 'image/svg+xml';
    case 'png': return 'image/png';
    case 'jpg':
    case 'jpeg': return 'image/jpeg';
    case 'webp': return 'image/webp';
    case 'avif': return 'image/avif';
    case 'gif': return 'image/gif';
    case 'ico': return 'image/x-icon';
    case 'woff': return 'font/woff';
    case 'woff2': return 'font/woff2';
    default: return 'application/octet-stream';
  }
}

function normaliseFilePath(path: string) {
  const value = path.replace(/^\/+/, '');
  if (!value || value.length > 512 || value.includes('\\') || value.split('/').some((part) => !part || part === '.' || part === '..') || /[?#\u0000-\u001f]/.test(value)) {
    throw new Error('Static export contains an unsafe file path.');
  }
  return '/' + value;
}

function bytesForFile(file: CloudflareStaticFile) {
  return typeof file === 'string' ? Buffer.from(file, 'utf8') : Buffer.from(file);
}

function hashForBytes(bytes: Buffer) {
  // Cloudflare Workers Static Assets manifests use the first 16 bytes of SHA-256 as hex.
  return createHash('sha256').update(bytes).digest('hex').slice(0, 32);
}

export function getAvioCloudflareWorkerName(siteId: string) {
  const compact = siteId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
  if (!compact) throw new Error('A valid AVIO site ID is required to name a Worker.');
  return 'avio-site-' + compact;
}

export class CloudflareStaticAssetsPublisher {
  private readonly accountId: string;
  private readonly apiToken: string;
  private readonly fetcher: FetchLike;

  constructor(config: { accountId: string; apiToken: string; fetcher?: FetchLike }) {
    if (!/^[a-f0-9]{32}$/i.test(config.accountId)) throw new Error('Cloudflare account ID is invalid.');
    if (!config.apiToken.trim()) throw new Error('Cloudflare API token is not configured.');
    this.accountId = config.accountId;
    this.apiToken = config.apiToken;
    this.fetcher = config.fetcher ?? fetch;
  }

  private async request<T>(path: string, init: RequestInit = {}, token = this.apiToken, allowNotFound = false): Promise<{ status: number; data: CloudflareApiResponse<T> }> {
    const headers = new Headers(init.headers || {});
    headers.set('Authorization', 'Bearer ' + token);
    if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    const response = await this.fetcher(API_BASE + path, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(120_000) });
    let data: CloudflareApiResponse<T> = {};
    try { data = await response.json() as CloudflareApiResponse<T>; } catch { /* Cloudflare error handled below. */ }
    if (allowNotFound && response.status === 404) return { status: response.status, data };
    if (!response.ok || data.success === false) {
      const detail = (data.errors || []).map((item) => item.message).filter(Boolean).join('; ');
      throw new Error(detail || 'Cloudflare API request failed with status ' + response.status + '.');
    }
    return { status: response.status, data };
  }

  private async workerExists(workerName: string): Promise<boolean> {
    const path = '/accounts/' + this.accountId + '/workers/scripts/' + encodeURIComponent(workerName);
    const result = await this.request<unknown>(path, {}, this.apiToken, true);
    return result.status !== 404;
  }

  private async listVersions(workerName: string): Promise<WorkerVersion[]> {
    const path = '/accounts/' + this.accountId + '/workers/scripts/' + encodeURIComponent(workerName) + '/versions';
    try {
      const result = await this.request<{ items?: WorkerVersion[] }>(path);
      return result.data.result?.items || [];
    } catch (error) {
      if (error instanceof Error && /not found|does not exist|10007/i.test(error.message)) return [];
      throw error;
    }
  }

  private async listDeployments(workerName: string): Promise<WorkerDeployment[]> {
    const path = '/accounts/' + this.accountId + '/workers/scripts/' + encodeURIComponent(workerName) + '/deployments';
    try {
      const result = await this.request<{ deployments?: WorkerDeployment[] }>(path);
      return (result.data.result?.deployments || []).slice().sort((a, b) => String(b.created_on || '').localeCompare(String(a.created_on || '')));
    } catch (error) {
      if (error instanceof Error && /not found|does not exist|10007/i.test(error.message)) return [];
      throw error;
    }
  }

  async deploy(input: CloudflareStaticDeploymentInput): Promise<CloudflareStaticDeploymentResult> {
    if (!WORKER_NAME_RE.test(input.workerName)) throw new Error('Cloudflare Worker name is invalid.');
    const releaseId = input.releaseId || randomUUID();
    if (!RELEASE_ID_RE.test(releaseId)) throw new Error('Deployment release ID is invalid.');
    if (!/^[A-Za-z0-9_-]{43}$/.test(input.previewToken)) throw new Error('Preview access token is invalid.');

    const files = new Map<string, { bytes: Buffer; contentType: string }>();
    for (const [path, file] of Object.entries(input.files)) {
      const normalised = normaliseFilePath(path);
      if (files.has(normalised)) throw new Error('Static export contains duplicate paths.');
      const bytes = bytesForFile(file);
      files.set(normalised, { bytes, contentType: contentTypeForPath(normalised) });
    }
    if (!files.has('/index.html') || !files.has('/404.html')) {
      throw new Error('A static website export must include index.html and 404.html.');
    }

    // A unique release marker guarantees a fresh asset hash even when a customer
    // republishes byte-identical page content. It is safe to expose publicly.
    const releasePath = '/_avio/release.json';
    if (files.has(releasePath)) throw new Error('Static export cannot override the AVIO release marker.');
    const releaseBody = JSON.stringify({ releaseId, commitSha: input.commitSha || null, generatedAt: new Date().toISOString() });
    files.set(releasePath, { bytes: Buffer.from(releaseBody, 'utf8'), contentType: 'application/json' });

    const manifest: Record<string, { hash: string; size: number }> = {};
    const fileByHash = new Map<string, { bytes: Buffer; contentType: string }>();
    let totalBytes = 0;
    for (const [path, file] of files) {
      const hash = hashForBytes(file.bytes);
      manifest[path] = { hash, size: file.bytes.byteLength };
      const previous = fileByHash.get(hash);
      if (previous && previous.contentType !== file.contentType) throw new Error('Identical static file bytes have conflicting content types.');
      fileByHash.set(hash, file);
      totalBytes += file.bytes.byteLength;
    }

    const workerExists = await this.workerExists(input.workerName);
    const previousVersions = await this.listVersions(input.workerName);
    const previousIds = new Set(previousVersions.map((version) => version.id));
    const previousDeployments = await this.listDeployments(input.workerName);
    const activeDeployment = previousDeployments[0];
    const fullyActiveVersions = activeDeployment?.versions.filter((version) => version.percentage === 100) || [];
    const activeProviderVersionId = fullyActiveVersions.length === 1 ? fullyActiveVersions[0].version_id : undefined;
    if (workerExists && (!input.previousVersionId || !input.previousDeploymentId)) {
      throw new Error('Cloudflare Worker already exists without a verified AVIO deployment ledger entry; refusing to overwrite it.');
    }
    if (!workerExists && (input.previousVersionId || input.previousDeploymentId)) {
      throw new Error('AVIO deployment ledger references a missing Cloudflare Worker; refusing to create a replacement.');
    }
    if (input.previousVersionId && (!previousVersions.some((version) => version.id === input.previousVersionId) || activeProviderVersionId !== input.previousVersionId || activeDeployment?.id !== input.previousDeploymentId)) {
      throw new Error('Cloudflare Worker does not match the last verified AVIO deployment; refusing to overwrite it.');
    }
    if (!workerExists && (previousVersions.length > 0 || previousDeployments.length > 0)) {
      throw new Error('Cloudflare returned deployment history for a missing Worker; refusing to overwrite it.');
    }
    const previousVersionId = input.previousVersionId;
    const basePath = '/accounts/' + this.accountId + '/workers/scripts/' + encodeURIComponent(input.workerName);

    const session = await this.request<{ jwt?: string; buckets?: string[][] }>(
      basePath + '/assets-upload-session',
      { method: 'POST', body: JSON.stringify({ manifest }) },
    );
    const uploadJwt = session.data.result?.jwt;
    const buckets = session.data.result?.buckets || [];
    if (!uploadJwt) throw new Error('Cloudflare did not return an asset upload session token.');

    // Cloudflare returns a completion token in the session JWT when every
    // asset hash is already present from a previous Worker version.
    let completionJwt: string | undefined = buckets.length === 0 ? uploadJwt : undefined;
    for (const bucket of buckets) {
      const form = new FormData();
      for (const hash of bucket) {
        const file = fileByHash.get(hash);
        if (!file) throw new Error('Cloudflare requested an unknown static asset hash.');
        const base64 = file.bytes.toString('base64');
        form.append(hash, new Blob([base64], { type: file.contentType }), hash);
      }
      const uploaded = await this.request<{ jwt?: string }>(
        '/accounts/' + this.accountId + '/workers/assets/upload?base64=true',
        { method: 'POST', body: form },
        uploadJwt,
      );
      if (uploaded.data.result?.jwt) completionJwt = uploaded.data.result.jwt;
    }
    if (!completionJwt) throw new Error('Cloudflare did not confirm completion of the static asset upload.');

    const metadata = {
      main_module: 'worker.js',
      compatibility_date: '2026-11-26',
      assets: {
        jwt: completionJwt,
        config: {
          html_handling: 'auto-trailing-slash',
          not_found_handling: '404-page',
          run_worker_first: true,
        },
      },
      bindings: [
        { name: 'ASSETS', type: 'assets' },
        { name: 'AVIO_PREVIEW_TOKEN', type: 'secret_text', text: input.previewToken },
      ],
      annotations: {
        'workers/message': 'AVIO website release ' + releaseId,
        ...(input.commitSha ? { 'workers/commit_sha': input.commitSha } : {}),
      },
    };
    const workerForm = new FormData();
    workerForm.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    const previewWorkerScript = `function tokenMatches(candidate, expected) {
  if (typeof candidate !== 'string' || typeof expected !== 'string' || candidate.length !== expected.length) return false;
  let mismatch = 0;
  for (let i = 0; i < expected.length; i += 1) mismatch |= candidate.charCodeAt(i) ^ expected.charCodeAt(i);
  return mismatch === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const noIndex = { 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };

    // Release metadata is non-sensitive and remains reachable to the
    // orchestrator so it can verify the currently deployed immutable release.
    if (url.pathname === '/_avio/release.json') {
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'no-store');
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, { status: response.status, headers });
    }

    const cookie = request.headers.get('Cookie') || '';
    const cookieMatch = cookie.match(/(?:^|;\\s*)avio_preview=([A-Za-z0-9_-]{43})(?:;|$)/);
    if (cookieMatch && tokenMatches(cookieMatch[1], env.AVIO_PREVIEW_TOKEN)) {
      const response = await env.ASSETS.fetch(request);
      const headers = new Headers(response.headers);
      headers.set('Cache-Control', 'private, no-store');
      headers.set('Vary', 'Cookie');
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(response.body, { status: response.status, headers });
    }

    const suppliedToken = url.searchParams.get('__avio_preview');
    if (suppliedToken && tokenMatches(suppliedToken, env.AVIO_PREVIEW_TOKEN)) {
      const cleanUrl = new URL(url);
      cleanUrl.searchParams.delete('__avio_preview');
      return new Response(null, {
        status: 302,
        headers: {
          Location: cleanUrl.pathname + cleanUrl.search,
          'Set-Cookie': 'avio_preview=' + suppliedToken + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=86400',
          'Cache-Control': 'no-store',
          ...noIndex,
        },
      });
    }

    return new Response('Preview access required.', {
      status: 401,
      headers: { 'Cache-Control': 'no-store', ...noIndex },
    });
  },
};`;
    workerForm.append('worker.js', new Blob([
      previewWorkerScript,
    ], { type: 'application/javascript+module' }), 'worker.js');

    // The first version creates the assets-only Worker. Later releases use
    // the versions endpoint so the existing live deployment is not replaced
    // until the explicit 100% deployment request below.
    const versionPath = workerExists ? basePath + '/versions' : basePath;
    const versionMethod = workerExists ? 'POST' : 'PUT';
    await this.request(versionPath, { method: versionMethod, body: workerForm });

    const versions = await this.listVersions(input.workerName);
    const newVersion = versions.find((version) => !previousIds.has(version.id));
    if (!newVersion?.id || !VERSION_ID_RE.test(newVersion.id)) {
      throw new Error('Cloudflare accepted the asset upload but no deployable Worker version could be identified.');
    }

    let deploymentId: string | undefined;
    try {
      const deployment = await this.request<{ id?: string }>(
        basePath + '/deployments',
        {
          method: 'POST',
          body: JSON.stringify({
            strategy: 'percentage',
            versions: [{ version_id: newVersion.id, percentage: 100 }],
            annotations: { 'workers/message': 'AVIO publish ' + releaseId },
          }),
        },
      );
      deploymentId = deployment.data.result?.id;
      if (!deploymentId) throw new Error('Missing deployment ID.');
    } catch {
      // The request may have timed out after Cloudflare accepted it. Return
      // the exact version context so the orchestrator can restore a verified
      // ledger version or remove a Worker created by this first attempt.
      throw new CloudflareStaticDeploymentError(
        'Cloudflare deployment activation could not be confirmed.',
        newVersion.id,
        previousVersionId,
        !workerExists,
      );
    }

    return {
      workerName: input.workerName,
      releaseId,
      versionId: newVersion.id,
      deploymentId,
      previousVersionId,
      createdWorker: !workerExists,
      uploadedFileCount: files.size,
      totalBytes,
    };
  }

  async deleteWorker(workerName: string): Promise<void> {
    if (!WORKER_NAME_RE.test(workerName)) throw new Error('Cloudflare Worker name is invalid.');
    const path = '/accounts/' + this.accountId + '/workers/scripts/' + encodeURIComponent(workerName);
    await this.request(path, { method: 'DELETE' });
  }

  async getWorkersDevSubdomain(): Promise<string> {
    const result = await this.request<{ subdomain?: string }>(
      '/accounts/' + this.accountId + '/workers/subdomain',
    );
    const subdomain = result.data.result?.subdomain;
    if (typeof subdomain !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(subdomain)) {
      throw new Error('Cloudflare Workers.dev subdomain is not configured for this account.');
    }
    return subdomain.toLowerCase();
  }

  async verifyRelease(workerName: string, releaseId: string, subdomain: string): Promise<{ url: string }> {
    if (!WORKER_NAME_RE.test(workerName)) throw new Error('Cloudflare Worker name is invalid.');
    if (!RELEASE_ID_RE.test(releaseId)) throw new Error('Deployment release ID is invalid.');
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(subdomain)) {
      throw new Error('Cloudflare Workers.dev subdomain is invalid.');
    }

    const url = 'https://' + workerName + '.' + subdomain.toLowerCase() + '.workers.dev/_avio/release.json';
    const response = await this.fetcher(url, {
      method: 'GET',
      redirect: 'error',
      cache: 'no-store',
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error('The published website release marker could not be fetched over HTTPS.');
    let marker: unknown;
    try { marker = await response.json(); } catch {
      throw new Error('The published website returned an invalid release marker.');
    }
    if (!marker || typeof marker !== 'object' || (marker as { releaseId?: unknown }).releaseId !== releaseId) {
      throw new Error('The published website release marker does not match the requested release.');
    }
    return { url: 'https://' + workerName + '.' + subdomain.toLowerCase() + '.workers.dev/' };
  }

  async rollback(workerName: string, versionId: string, message = 'AVIO rollback'): Promise<{ deploymentId: string }> {
    if (!WORKER_NAME_RE.test(workerName)) throw new Error('Cloudflare Worker name is invalid.');
    if (!VERSION_ID_RE.test(versionId)) throw new Error('Cloudflare version ID is invalid.');
    const versions = await this.listVersions(workerName);
    if (!versions.some((version) => version.id === versionId)) throw new Error('The requested rollback version does not belong to this Worker or no longer exists.');
    const path = '/accounts/' + this.accountId + '/workers/scripts/' + encodeURIComponent(workerName) + '/deployments';
    const result = await this.request<{ id?: string }>(path, {
      method: 'POST',
      body: JSON.stringify({
        strategy: 'percentage',
        versions: [{ version_id: versionId, percentage: 100 }],
        annotations: { 'workers/message': message.slice(0, 1000) },
      }),
    });
    if (!result.data.result?.id) throw new Error('Cloudflare did not return a rollback deployment ID.');
    return { deploymentId: result.data.result.id };
  }
}
