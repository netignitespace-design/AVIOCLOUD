import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { buildWebsitePublishingSnapshot } from './websitePublishingSnapshot.js';
import {
  createGitHubInstallationToken,
  readGitHubAppConfiguration,
  readGitHubRepositoryOwnerConfiguration,
} from './githubAppInstallationAuth.js';
import { GitHubWebsiteRepository, getAvioGitHubRepositoryName } from './githubWebsiteRepository.js';
import { CloudflareStaticAssetsPublisher, CloudflareStaticDeploymentError, getAvioCloudflareWorkerName } from './cloudflareStaticAssetsPublisher.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const IDEMPOTENCY_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/;
const SHA256_RE = /^[a-f0-9]{64}$/;

export class WebsitePublishingError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WebsitePublishingError';
  }
}

export type WebsitePreviewProviderAdapters = {
  ensureRepository: (repositoryName: string) => Promise<{
    id: number;
    name: string;
    full_name: string;
    html_url: string;
    private: boolean;
    archived?: boolean;
    default_branch?: string;
  }>;
  commitExport: (input: {
    repositoryName: string;
    releaseId: string;
    files: Record<string, string | Uint8Array>;
    branch?: string;
  }) => Promise<{
    owner: string;
    repositoryName: string;
    repositoryUrl: string;
    branch: string;
    commitSha: string;
    parentSha?: string;
    fileCount: number;
    totalBytes: number;
  }>;
  deploy: (input: {
    workerName: string;
    releaseId: string;
    commitSha: string;
    previewToken: string;
    previousVersionId?: string;
    previousDeploymentId?: string;
    files: Record<string, string | Uint8Array>;
  }) => Promise<{
    workerName: string;
    releaseId: string;
    versionId: string;
    deploymentId: string;
    previousVersionId?: string;
    createdWorker: boolean;
    uploadedFileCount: number;
    totalBytes: number;
  }>;
  getWorkersDevSubdomain: () => Promise<string>;
  verifyRelease: (workerName: string, releaseId: string, subdomain: string) => Promise<{ url: string }>;
  rollback: (workerName: string, versionId: string, message?: string) => Promise<{ deploymentId: string }>;
  deleteWorker: (workerName: string) => Promise<void>;
};

export type WebsitePreviewPublishResult = {
  success: true;
  created: boolean;
  releaseId: string;
  releaseNumber: number;
  deploymentId: string;
  status: string;
  environment: 'preview';
  previewUrl?: string | null;
  commitSha?: string | null;
};

function requireData<T>(result: { data: T; error: any }, message: string): T {
  if (result.error) throw new Error(message);
  return result.data;
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableSerialize).join(',') + ']';
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return '{' + Object.keys(record).sort().map((key) => JSON.stringify(key) + ':' + stableSerialize(record[key])).join(',') + '}';
  }
  return JSON.stringify(value) ?? 'null';
}

function fingerprintReleaseSnapshot(releaseManifest: Record<string, unknown>): string {
  return createHash('sha256').update(stableSerialize(releaseManifest), 'utf8').digest('hex');
}

function contentTypeForPath(path: string): string {
  switch (path.split('.').pop()?.toLowerCase()) {
    case 'html': return 'text/html';
    case 'css': return 'text/css';
    case 'js': return 'application/javascript';
    case 'json': return 'application/json';
    case 'xml': return 'application/xml';
    case 'txt': return 'text/plain';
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

function sanitisedProviderError(error: unknown): { code: string; message: string } {
  const raw = error instanceof Error ? error.message : '';
  if (/timeout|timed out|abort/i.test(raw)) {
    return { code: 'PROVIDER_TIMEOUT', message: 'A publishing provider timed out. The previous preview deployment was preserved where possible.' };
  }
  if (/GitHub/i.test(raw)) {
    return { code: 'GITHUB_PUBLISH_FAILED', message: 'The private source repository could not be updated.' };
  }
  if (/Cloudflare/i.test(raw) || /release marker|workers.dev/i.test(raw)) {
    return { code: 'CLOUDFLARE_PUBLISH_FAILED', message: 'The preview deployment could not be verified.' };
  }
  if (/storage|bucket|object/i.test(raw)) {
    return { code: 'RELEASE_STORAGE_FAILED', message: 'The immutable release files could not be stored.' };
  }
  return { code: 'WEBSITE_PUBLISH_FAILED', message: 'Website preview publishing failed. No production domain was changed.' };
}

async function markDeploymentFailed(
  supabase: any,
  input: { deploymentId: string; releaseId: string; status?: 'failed' | 'rolled_back'; errorCode: string; errorMessage: string; providerDeploymentId?: string | null; providerVersionId?: string | null },
): Promise<void> {
  const result = await supabase.rpc('fail_website_release_deployment', {
    p_deployment_id: input.deploymentId,
    p_release_id: input.releaseId,
    p_status: input.status || 'failed',
    p_error_code: input.errorCode,
    p_error_message: input.errorMessage,
    p_provider_deployment_id: input.providerDeploymentId || null,
    p_provider_version_id: input.providerVersionId || null,
  });
  if (result.error) throw new Error('Unable to persist the failed website deployment state.');
}

async function verifyReleaseWithRetry(
  adapters: WebsitePreviewProviderAdapters,
  workerName: string,
  releaseId: string,
  subdomain: string,
): Promise<{ url: string }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await adapters.verifyRelease(workerName, releaseId, subdomain);
    } catch (error) {
      lastError = error;
      if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, 500 * (2 ** attempt)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Cloudflare preview release verification failed.');
}

async function uploadImmutableReleaseFiles(
  supabase: any,
  prefix: string,
  files: Record<string, string | Uint8Array>,
): Promise<void> {
  const uploaded: string[] = [];
  try {
    for (const path of Object.keys(files).sort()) {
      const storagePath = prefix + '/' + path;
      const content = files[path];
      const bytes = typeof content === 'string' ? Buffer.from(content, 'utf8') : Buffer.from(content);
      const { error } = await supabase.storage.from('website-releases').upload(storagePath, bytes, {
        contentType: contentTypeForPath(path),
        cacheControl: '31536000',
        upsert: false,
      });
      if (error) throw new Error('Release storage upload failed.');
      uploaded.push(storagePath);
    }
  } catch (error) {
    if (uploaded.length) {
      const { error: cleanupError } = await supabase.storage.from('website-releases').remove(uploaded);
      if (cleanupError) throw new Error('Release storage upload failed and cleanup could not be confirmed.');
    }
    throw error;
  }
}

async function loadPreviousReadyDeployment(supabase: any, siteId: string, workerName: string) {
  const result = await supabase.from('website_deployments')
    .select('id, release_id, provider_version_id, provider_deployment_id, preview_url, commit_sha')
    .eq('site_id', siteId)
    .eq('provider_project_id', workerName)
    .eq('status', 'ready')
    .not('provider_version_id', 'is', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (result.error) throw new Error('Unable to load the last verified preview deployment.');
  if (!result.data) return null;
  const release = await supabase.from('website_releases')
    .select('id, release_number')
    .eq('id', result.data.release_id)
    .maybeSingle();
  if (release.error || !release.data) throw new Error('The previous verified release record is unavailable.');
  return { ...result.data, release: release.data };
}

type WebsitePreviewProviderConfiguration = {
  githubConfig: ReturnType<typeof readGitHubAppConfiguration>;
  repositoryConfig: ReturnType<typeof readGitHubRepositoryOwnerConfiguration>;
  accountId: string;
  apiToken: string;
  installationId: number;
};

function readDefaultProviderConfiguration(env: NodeJS.ProcessEnv): WebsitePreviewProviderConfiguration {
  const githubConfig = readGitHubAppConfiguration(env);
  const repositoryConfig = readGitHubRepositoryOwnerConfiguration(env);
  const accountId = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim();
  const apiToken = String(env.CLOUDFLARE_API_TOKEN || '').trim();
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !apiToken) {
    throw new WebsitePublishingError(503, 'PUBLISHING_PROVIDER_CONFIGURATION_MISSING', 'The preview publishing providers are not configured on the server.');
  }
  const installationId = Number(githubConfig.installationId);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) {
    throw new WebsitePublishingError(503, 'PUBLISHING_PROVIDER_CONFIGURATION_MISSING', 'The GitHub App installation ID is invalid.');
  }
  return { githubConfig, repositoryConfig, accountId, apiToken, installationId };
}

async function createDefaultProviderAdapters(config: WebsitePreviewProviderConfiguration): Promise<WebsitePreviewProviderAdapters> {
  const installationToken = await createGitHubInstallationToken(config.githubConfig);
  const github = new GitHubWebsiteRepository({
    ...config.repositoryConfig,
    installationToken: installationToken.token,
  });
  const cloudflare = new CloudflareStaticAssetsPublisher({
    accountId: config.accountId,
    apiToken: config.apiToken,
  });
  return {
    ensureRepository: (name) => github.ensurePrivateRepository(name),
    commitExport: (input) => github.commitExport(input),
    deploy: (input) => cloudflare.deploy(input),
    getWorkersDevSubdomain: () => cloudflare.getWorkersDevSubdomain(),
    verifyRelease: (workerName, releaseId, subdomain) => cloudflare.verifyRelease(workerName, releaseId, subdomain),
    rollback: (workerName, versionId, message) => cloudflare.rollback(workerName, versionId, message),
    deleteWorker: (workerName) => cloudflare.deleteWorker(workerName),
  };
}

/**
 * Executes an AVIO-managed preview deployment only. It never binds a custom
 * domain or promotes a release to a customer production domain.
 */
export async function publishWebsitePreview(
  supabase: any,
  input: {
    siteId: string;
    actorId: string;
    expectedClientId?: string;
    idempotencyKey: string;
    env?: NodeJS.ProcessEnv;
    adapters?: WebsitePreviewProviderAdapters;
    installationId?: number;
    repositoryOwner?: string;
  },
): Promise<WebsitePreviewPublishResult> {
  const env = input.env || process.env;
  if (env.WEBSITE_STUDIO_PREVIEW_PUBLISHING !== 'true') {
    throw new WebsitePublishingError(503, 'PREVIEW_PUBLISHING_DISABLED', 'Website preview publishing is currently disabled.');
  }
  if (!UUID_RE.test(input.siteId) || !UUID_RE.test(input.actorId)) {
    throw new WebsitePublishingError(400, 'INVALID_PUBLISH_REQUEST', 'A valid website and authenticated actor are required.');
  }
  if (!IDEMPOTENCY_RE.test(input.idempotencyKey)) {
    throw new WebsitePublishingError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'A valid Idempotency-Key header is required to publish a preview.');
  }

  const sourceResult = await supabase.rpc('get_website_publishing_source_snapshot', {
    p_site_id: input.siteId,
  });
  if (sourceResult.error) throw new Error('Unable to load the saved website publishing snapshot.');
  const source = sourceResult.data;
  const site = source?.site;
  if (!site) throw new WebsitePublishingError(404, 'WEBSITE_NOT_FOUND', 'Website not found.');
  if (input.expectedClientId && site.client_id !== input.expectedClientId) {
    throw new WebsitePublishingError(409, 'WEBSITE_OWNERSHIP_CHANGED', 'Website ownership changed during the publish request. Reload the portal and try again.');
  }
  if (site.status === 'archived') throw new WebsitePublishingError(409, 'WEBSITE_ARCHIVED', 'Archived websites cannot be published.');
  const pages = Array.isArray(source.pages) ? source.pages : [];
  const assets = Array.isArray(source.assets) ? source.assets : [];
  if (pages.length > 100 || assets.length > 250) {
    throw new WebsitePublishingError(422, 'WEBSITE_RELEASE_LIMIT_EXCEEDED', 'This website exceeds the current page or media publishing limit.');
  }

  let snapshot: Awaited<ReturnType<typeof buildWebsitePublishingSnapshot>>;
  try {
    snapshot = await buildWebsitePublishingSnapshot({
      siteId: input.siteId,
      manifest: site.manifest,
      pages,
      assets,
      downloadAsset: async (storagePath) => {
        const { data, error } = await supabase.storage.from('website-assets').download(storagePath);
        if (error || !data) throw new Error('A required private website image could not be downloaded.');
        return new Uint8Array(await data.arrayBuffer());
      },
    });
  } catch (error) {
    if (error instanceof Error && /private website image could not be downloaded/i.test(error.message)) {
      throw new WebsitePublishingError(503, 'WEBSITE_MEDIA_UNAVAILABLE', 'A required private website image could not be loaded. No release was created.');
    }
    throw new WebsitePublishingError(422, 'WEBSITE_RELEASE_INVALID', 'The saved website pages, design or media failed publishing validation. Review the content and try again.');
  }

  const workerName = getAvioCloudflareWorkerName(input.siteId);
  const repositoryName = getAvioGitHubRepositoryName(input.siteId);
  let activeAdapters = input.adapters;
  let installationId = input.installationId;
  let repositoryOwner = input.repositoryOwner;
  let providerConfiguration: WebsitePreviewProviderConfiguration | null = null;
  if (!activeAdapters) {
    try {
      providerConfiguration = readDefaultProviderConfiguration(env);
      installationId = providerConfiguration.installationId;
      repositoryOwner = providerConfiguration.repositoryConfig.owner;
    } catch (error) {
      if (error instanceof WebsitePublishingError) throw error;
      throw new WebsitePublishingError(503, 'PUBLISHING_PROVIDER_CONFIGURATION_MISSING', 'The preview publishing providers are not configured correctly.');
    }
  }
  if ((!activeAdapters && !providerConfiguration) || !repositoryOwner || !Number.isSafeInteger(installationId)) {
    throw new WebsitePublishingError(503, 'PUBLISHING_PROVIDER_CONFIGURATION_MISSING', 'The preview publishing providers are not configured correctly.');
  }

  const previous = await loadPreviousReadyDeployment(supabase, input.siteId, workerName);
  const requestFingerprint = fingerprintReleaseSnapshot(snapshot.releaseManifest);
  const releaseId = randomUUID();
  const deploymentId = randomUUID();
  const artifactPrefix = input.siteId + '/' + releaseId;
  const releaseManifest = {
    ...snapshot.releaseManifest,
    releaseId,
    artifactPrefix,
    environment: 'preview',
    providerProjectId: workerName,
  };
  const reserveResult = await supabase.rpc('reserve_website_release_and_deployment', {
    p_site_id: input.siteId,
    p_release_id: releaseId,
    p_deployment_id: deploymentId,
    p_idempotency_key: input.idempotencyKey,
    p_request_fingerprint: requestFingerprint,
    p_release_manifest: releaseManifest,
    p_export_sha256: snapshot.exportSha256,
    p_renderer_version: 'avio-native-website-studio-v1',
    p_actor_id: input.actorId,
    p_provider_project_id: workerName,
  });
  if (reserveResult.error) {
    const code = String(reserveResult.error.code || '');
    if (code === '55006') throw new WebsitePublishingError(409, 'PUBLISH_ALREADY_IN_PROGRESS', 'A preview deployment is already in progress for this website.');
    if (code === '22023' && /idempotency_key_reused/.test(String(reserveResult.error.message || ''))) {
      throw new WebsitePublishingError(409, 'IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was already used for a different website snapshot.');
    }
    if (code === '55000') throw new WebsitePublishingError(409, 'WEBSITE_ARCHIVED', 'Archived websites cannot be published.');
    if (code === 'P0002') throw new WebsitePublishingError(404, 'WEBSITE_NOT_FOUND', 'Website not found.');
    throw new Error('Unable to reserve the immutable website release.');
  }
  const reservation = Array.isArray(reserveResult.data) ? reserveResult.data[0] : reserveResult.data;
  if (!reservation?.release_id || !reservation?.deployment_id) {
    throw new Error('The database did not return a valid website release reservation.');
  }
  if (reservation.created === false) {
    if (['failed', 'rolled_back', 'cancelled'].includes(String(reservation.deployment_status))) {
      throw new WebsitePublishingError(409, 'IDEMPOTENT_PUBLISH_ATTEMPT_FINAL', 'This Idempotency-Key already belongs to a finished preview attempt. Use a new key to start another release.');
    }
    const existing = await supabase.from('website_deployments')
      .select('preview_url, commit_sha')
      .eq('id', reservation.deployment_id)
      .maybeSingle();
    if (existing.error) throw new Error('Unable to load the existing idempotent deployment result.');
    return {
      success: true,
      created: false,
      releaseId: reservation.release_id,
      releaseNumber: reservation.release_number,
      deploymentId: reservation.deployment_id,
      status: reservation.deployment_status,
      environment: 'preview',
      previewUrl: existing.data?.preview_url || null,
      commitSha: existing.data?.commit_sha || null,
    };
  }

  let cloudflareDeployment: (Awaited<ReturnType<WebsitePreviewProviderAdapters['deploy']>>) | null = null;
  try {
    if (!activeAdapters && providerConfiguration) {
      activeAdapters = await createDefaultProviderAdapters(providerConfiguration);
    }
    if (!activeAdapters) throw new Error('Preview provider adapters are unavailable.');
    await uploadImmutableReleaseFiles(supabase, artifactPrefix, snapshot.files);
    const building = await supabase.from('website_deployments').update({
      status: 'building',
      updated_at: new Date().toISOString(),
    }).eq('id', reservation.deployment_id);
    if (building.error) throw new Error('Unable to advance the deployment to building.');

    const repository = await activeAdapters.ensureRepository(repositoryName);
    if (repository.private !== true || repository.archived || repository.full_name.split('/')[0].toLowerCase() !== repositoryOwner.toLowerCase()) {
      throw new Error('GitHub repository security verification failed.');
    }
    const commit = await activeAdapters.commitExport({
      repositoryName,
      releaseId: reservation.release_id,
      files: snapshot.files,
      branch: repository.default_branch || 'main',
    });
    const repositoryUpsert = await supabase.from('website_site_repositories').upsert({
      site_id: input.siteId,
      provider: 'github',
      repository_id: repository.id,
      repository_owner: repositoryOwner,
      repository_name: repositoryName,
      default_branch: commit.branch,
      installation_id: installationId,
      status: 'ready',
      last_verified_at: new Date().toISOString(),
      created_by: input.actorId,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'site_id' });
    if (repositoryUpsert.error) throw new Error('Unable to persist the private source repository mapping.');

    const previewToken = randomBytes(32).toString('base64url');
    cloudflareDeployment = await activeAdapters.deploy({
      workerName,
      releaseId: reservation.release_id,
      commitSha: commit.commitSha,
      previewToken,
      previousVersionId: previous?.provider_version_id || undefined,
      previousDeploymentId: previous?.provider_deployment_id || undefined,
      files: snapshot.files,
    });
    const subdomain = await activeAdapters.getWorkersDevSubdomain();
    const verified = await verifyReleaseWithRetry(activeAdapters, workerName, reservation.release_id, subdomain);
    const previewUrl = verified.url + '?__avio_preview=' + encodeURIComponent(previewToken);

    const completed = await supabase.rpc('complete_website_release_deployment', {
      p_deployment_id: reservation.deployment_id,
      p_release_id: reservation.release_id,
      p_provider_deployment_id: cloudflareDeployment.deploymentId,
      p_provider_version_id: cloudflareDeployment.versionId,
      p_commit_sha: commit.commitSha,
      p_preview_url: previewUrl,
    });
    if (completed.error) throw new Error('Unable to atomically persist the verified deployment result.');

    return {
      success: true,
      created: true,
      releaseId: reservation.release_id,
      releaseNumber: reservation.release_number,
      deploymentId: reservation.deployment_id,
      status: 'ready',
      environment: 'preview',
      previewUrl,
      commitSha: commit.commitSha,
    };
  } catch (error) {
    if (!cloudflareDeployment && error instanceof CloudflareStaticDeploymentError) {
      cloudflareDeployment = {
        workerName,
        releaseId: reservation.release_id,
        versionId: error.versionId,
        deploymentId: '',
        previousVersionId: error.previousVersionId,
        createdWorker: error.createdWorker,
        uploadedFileCount: Object.keys(snapshot.files).length,
        totalBytes: snapshot.totalBytes,
      };
    }
    const safeError = sanitisedProviderError(error);
    let rollbackVerified = false;
    let rollbackRecorded = false;
    if (cloudflareDeployment && activeAdapters) {
      const previousVersionId = previous?.provider_version_id;
      if (previousVersionId && previous) {
        try {
          const rollback = await activeAdapters.rollback(workerName, previousVersionId, 'AVIO automatic rollback after failed release verification');
          const subdomain = await activeAdapters.getWorkersDevSubdomain();
          await verifyReleaseWithRetry(activeAdapters, workerName, previous.release_id, subdomain);
          rollbackVerified = true;
          const rollbackArgs = {
            p_rollback_deployment_id: randomUUID(),
            p_failed_deployment_id: reservation.deployment_id,
            p_failed_release_id: reservation.release_id,
            p_site_id: input.siteId,
            p_previous_release_id: previous.release_id,
            p_provider_project_id: workerName,
            p_rollback_provider_deployment_id: rollback.deploymentId,
            p_previous_provider_version_id: previousVersionId,
            p_previous_preview_url: previous.preview_url,
            p_previous_commit_sha: previous.commit_sha,
            p_failed_provider_deployment_id: cloudflareDeployment.deploymentId || null,
            p_failed_provider_version_id: cloudflareDeployment.versionId || null,
            p_actor_id: input.actorId,
          };
          // The RPC is idempotent by rollback deployment ID; retry once if the
          // response is lost after the database transaction may have committed.
          let rollbackRecord = await supabase.rpc('record_website_rollback', rollbackArgs);
          if (rollbackRecord.error) rollbackRecord = await supabase.rpc('record_website_rollback', rollbackArgs);
          if (rollbackRecord.error) throw new Error('Unable to atomically record the verified rollback.');
          rollbackRecorded = true;
        } catch {
          // The provider rollback may have succeeded even if its audit RPC failed.
          // Keep that distinction so the response never claims a failed rollback.
        }
      } else if (cloudflareDeployment.createdWorker) {
        try { await activeAdapters.deleteWorker(workerName); } catch {
          // A failed first publish is still marked failed; no public preview URL is returned.
        }
      }
    }

    if (rollbackVerified && !rollbackRecorded) {
      await markDeploymentFailed(supabase, {
        deploymentId: reservation.deployment_id,
        releaseId: reservation.release_id,
        status: 'rolled_back',
        errorCode: 'ROLLBACK_AUDIT_RECORD_FAILED',
        errorMessage: 'The previous preview was restored, but the rollback history could not be saved. Admin review is required.',
        providerDeploymentId: cloudflareDeployment?.deploymentId || null,
        providerVersionId: cloudflareDeployment?.versionId || null,
      });
      throw new WebsitePublishingError(
        502,
        'PREVIEW_RESTORED_AUDIT_PENDING',
        'The previous preview was restored, but its rollback history could not be saved. Admin review is required.',
      );
    }

    if (!rollbackRecorded) {
      await markDeploymentFailed(supabase, {
        deploymentId: reservation.deployment_id,
        releaseId: reservation.release_id,
        status: 'failed',
        errorCode: safeError.code,
        errorMessage: safeError.message,
        providerDeploymentId: cloudflareDeployment?.deploymentId || null,
        providerVersionId: cloudflareDeployment?.versionId || null,
      });
      throw new WebsitePublishingError(502, safeError.code, safeError.message);
    }

    throw new WebsitePublishingError(
      502,
      'PREVIEW_ROLLED_BACK',
      'The new preview could not be verified. The previous verified preview has been restored.',
    );
  }
}
