import { Buffer } from 'node:buffer';
import { createSign } from 'node:crypto';

type FetchLike = typeof fetch;

export type GitHubAppConfiguration = {
  appId: string;
  installationId: string;
  privateKey: string;
};

export type GitHubInstallationToken = {
  token: string;
  expiresAt: string;
};

function encodeBase64Url(value: string | Uint8Array): string {
  return Buffer.from(value).toString('base64url');
}

export function readGitHubAppConfiguration(env: NodeJS.ProcessEnv = process.env): GitHubAppConfiguration {
  const appId = String(env.GITHUB_APP_ID || '').trim();
  const installationId = String(env.GITHUB_APP_INSTALLATION_ID || '').trim();
  const privateKey = String(env.GITHUB_APP_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();

  if (!/^\d{1,20}$/.test(appId)) throw new Error('GitHub App ID is not configured correctly.');
  if (!/^\d{1,20}$/.test(installationId)) throw new Error('GitHub App installation ID is not configured correctly.');
  if (!privateKey.includes('-----BEGIN') || !privateKey.includes('PRIVATE KEY-----')) {
    throw new Error('GitHub App private key is not configured.');
  }
  return { appId, installationId, privateKey };
}

export function createGitHubAppJwt(
  config: GitHubAppConfiguration,
  nowSeconds = Math.floor(Date.now() / 1000),
): string {
  if (!/^\d{1,20}$/.test(config.appId)) throw new Error('GitHub App ID is invalid.');
  if (!config.privateKey.trim()) throw new Error('GitHub App private key is not configured.');

  const header = encodeBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = encodeBase64Url(JSON.stringify({
    iat: nowSeconds - 60,
    exp: nowSeconds + 8 * 60,
    iss: config.appId,
  }));
  const unsigned = header + '.' + payload;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const signature = signer.sign(config.privateKey);
  return unsigned + '.' + encodeBase64Url(signature);
}

export async function createGitHubInstallationToken(
  config: GitHubAppConfiguration,
  options: { fetcher?: FetchLike; nowSeconds?: number; signal?: AbortSignal } = {},
): Promise<GitHubInstallationToken> {
  if (!/^\d{1,20}$/.test(config.installationId)) throw new Error('GitHub App installation ID is invalid.');
  const jwt = createGitHubAppJwt(config, options.nowSeconds);
  const fetcher = options.fetcher ?? fetch;
  const response = await fetcher(
    'https://api.github.com/app/installations/' + config.installationId + '/access_tokens',
    {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + jwt,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ permissions: { administration: 'write', contents: 'write' } }),
      signal: options.signal ?? AbortSignal.timeout(15_000),
    },
  );

  if (!response.ok) {
    // Never include provider response bodies in thrown errors: they may contain
    // account metadata and are not needed by callers or customer-facing logs.
    throw new Error('GitHub App installation-token exchange failed with status ' + response.status + '.');
  }

  const result = await response.json() as { token?: unknown; expires_at?: unknown };
  if (typeof result.token !== 'string' || result.token.length < 20
    || typeof result.expires_at !== 'string' || !Number.isFinite(Date.parse(result.expires_at))
    || Date.parse(result.expires_at) <= (options.nowSeconds ?? Math.floor(Date.now() / 1000)) * 1000) {
    throw new Error('GitHub returned an invalid installation-token response.');
  }
  return { token: result.token, expiresAt: result.expires_at };
}

export function readGitHubRepositoryOwnerConfiguration(env: NodeJS.ProcessEnv = process.env): {
  owner: string;
  ownerType: 'user' | 'organization';
} {
  const owner = String(env.GITHUB_REPOSITORY_OWNER || '').trim();
  const ownerType = String(env.GITHUB_REPOSITORY_OWNER_TYPE || '').trim().toLowerCase();
  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37})$/.test(owner)) {
    throw new Error('GitHub repository owner is not configured correctly.');
  }
  if (ownerType !== 'user' && ownerType !== 'organization') {
    throw new Error('GitHub repository owner type must be user or organization.');
  }
  return { owner, ownerType };
}
