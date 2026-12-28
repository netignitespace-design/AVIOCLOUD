export const WEBSITE_PLATFORMS = ['avio', 'wordpress'] as const;
export type WebsitePlatform = (typeof WEBSITE_PLATFORMS)[number];

export const WEBSITE_HOSTING_PROVIDERS = ['hostafrica', 'hetzner', 'virtarix', 'other'] as const;
export type WebsiteHostingProvider = (typeof WEBSITE_HOSTING_PROVIDERS)[number];

export const WEBSITE_HOSTING_ENVIRONMENTS = ['production', 'staging'] as const;
export type WebsiteHostingEnvironment = (typeof WEBSITE_HOSTING_ENVIRONMENTS)[number];

export const WEBSITE_HOSTING_STATUSES = [
  'pending',
  'provisioning',
  'ready',
  'degraded',
  'suspended',
  'failed',
  'deleting',
  'deleted',
] as const;
export type WebsiteHostingStatus = (typeof WEBSITE_HOSTING_STATUSES)[number];

export const WEBSITE_HOSTING_OPERATION_TYPES = [
  'provision',
  'update',
  'suspend',
  'resume',
  'backup',
  'restore',
  'delete',
  'health_check',
] as const;
export type WebsiteHostingOperationType = (typeof WEBSITE_HOSTING_OPERATION_TYPES)[number];

export const WEBSITE_HOSTING_OPERATION_STATUSES = [
  'queued',
  'running',
  'succeeded',
  'failed',
  'cancelled',
] as const;
export type WebsiteHostingOperationStatus = (typeof WEBSITE_HOSTING_OPERATION_STATUSES)[number];

export function isWebsitePlatform(value: unknown): value is WebsitePlatform {
  return typeof value === 'string' && (WEBSITE_PLATFORMS as readonly string[]).includes(value);
}

export function isWebsiteHostingProvider(value: unknown): value is WebsiteHostingProvider {
  return typeof value === 'string' && (WEBSITE_HOSTING_PROVIDERS as readonly string[]).includes(value);
}

export function isWebsiteHostingOperationStatus(value: unknown): value is WebsiteHostingOperationStatus {
  return typeof value === 'string'
    && (WEBSITE_HOSTING_OPERATION_STATUSES as readonly string[]).includes(value);
}

const OPERATION_TRANSITIONS: Record<WebsiteHostingOperationStatus, readonly WebsiteHostingOperationStatus[]> = {
  queued: ['running', 'cancelled', 'failed'],
  running: ['succeeded', 'failed', 'cancelled'],
  succeeded: [],
  failed: [],
  cancelled: [],
};

export function canTransitionHostingOperation(
  current: WebsiteHostingOperationStatus,
  next: WebsiteHostingOperationStatus,
): boolean {
  return OPERATION_TRANSITIONS[current].includes(next);
}

export function isValidHostingIdempotencyKey(value: unknown): value is string {
  return typeof value === 'string'
    && value.length >= 16
    && value.length <= 128
    && /^[A-Za-z0-9._:-]+$/.test(value);
}

export interface ProvisionWordPressSiteInput {
  siteId: string;
  clientId: string;
  environment: WebsiteHostingEnvironment;
  hostname: string;
  region: string;
  planCode: string;
  idempotencyKey: string;
}

export interface WordPressProvisionResult {
  provider: WebsiteHostingProvider;
  providerResourceId: string;
  originHostname: string;
  region: string;
  planCode: string;
}

export interface WordPressRuntimeHealth {
  status: Extract<WebsiteHostingStatus, 'ready' | 'degraded' | 'failed'>;
  checkedAt: string;
  wordpressVersion?: string;
  phpVersion?: string;
  detailCode?: string;
}

/**
 * Provider adapters must return resource references only. Never return root
 * passwords, SSH private keys, database passwords or provider API tokens.
 * Those credentials belong in a separate server-side secret channel.
 */
export interface WordPressHostingProvider {
  provision(input: ProvisionWordPressSiteInput): Promise<WordPressProvisionResult>;
  inspect(providerResourceId: string): Promise<WordPressRuntimeHealth>;
  suspend(providerResourceId: string): Promise<void>;
  resume(providerResourceId: string): Promise<void>;
  createBackup(providerResourceId: string, idempotencyKey: string): Promise<{ backupRef: string }>;
  restoreBackup(providerResourceId: string, backupRef: string, idempotencyKey: string): Promise<void>;
  delete(providerResourceId: string, idempotencyKey: string): Promise<void>;
}
