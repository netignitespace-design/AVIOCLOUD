import assert from 'node:assert/strict';
import { GitHubWebsiteRepository } from '../server/githubWebsiteRepository';

type RecordedRequest = { url: string; method: string; body?: string };
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

const userRequests: RecordedRequest[] = [];
const userFetcher: typeof fetch = async (input, init) => {
  const url = String(input);
  const method = init?.method || 'GET';
  userRequests.push({ url, method, body: typeof init?.body === 'string' ? init.body : undefined });

  if (url.endsWith('/repos/netignitespace-design/avio-site-123abc') && method === 'GET') {
    return response({ message: 'Not Found' }, 404);
  }
  if (url.endsWith('/user/repos') && method === 'POST') {
    return response({
      name: 'avio-site-123abc',
      full_name: 'netignitespace-design/avio-site-123abc',
      html_url: 'https://github.com/netignitespace-design/avio-site-123abc',
      private: true,
      default_branch: 'trunk',
    }, 201);
  }
  if (url.endsWith('/git/ref/heads/trunk')) return response({ message: 'Not Found' }, 404);
  if (url.endsWith('/git/blobs')) return response({ sha: 'blob-sha' }, 201);
  if (url.endsWith('/git/trees')) return response({ sha: 'tree-sha' }, 201);
  if (url.endsWith('/git/commits')) return response({ sha: 'commit-sha' }, 201);
  if (url.endsWith('/git/refs')) return response({ ref: 'refs/heads/trunk' }, 201);
  return response({ message: 'Unexpected mocked GitHub request: ' + method + ' ' + url }, 500);
};

const userRepository = new GitHubWebsiteRepository({
  owner: 'netignitespace-design',
  ownerType: 'user',
  installationToken: 'test-installation-token',
  fetcher: userFetcher,
});
const committed = await userRepository.commitExport({
  repositoryName: 'avio-site-123abc',
  releaseId: 'release-1',
  files: { 'index.html': '<!doctype html><title>AVIO</title>' },
});
assert.equal(committed.branch, 'trunk', 'The repository default branch must be used when no branch is specified.');
assert.ok(userRequests.some((request) => request.url.endsWith('/user/repos') && request.method === 'POST'),
  'Personal GitHub accounts must create repositories through POST /user/repos.');
assert.ok(!userRequests.some((request) => request.url.includes('/orgs/netignitespace-design/repos')),
  'Personal account provisioning must not use the organization endpoint.');
assert.ok(userRequests.some((request) => request.url.endsWith('/git/ref/heads/trunk')),
  'The Git commit must target the repository default branch.');

const organizationRequests: RecordedRequest[] = [];
const organizationFetcher: typeof fetch = async (input, init) => {
  const url = String(input);
  const method = init?.method || 'GET';
  organizationRequests.push({ url, method });
  if (url.endsWith('/repos/avio-org/avio-site-987xyz') && method === 'GET') return response({}, 404);
  if (url.endsWith('/orgs/avio-org/repos') && method === 'POST') {
    return response({
      name: 'avio-site-987xyz',
      full_name: 'avio-org/avio-site-987xyz',
      html_url: 'https://github.com/avio-org/avio-site-987xyz',
      private: true,
      default_branch: 'main',
    }, 201);
  }
  return response({ message: 'Unexpected mocked GitHub request: ' + method + ' ' + url }, 500);
};
const organizationRepository = new GitHubWebsiteRepository({
  owner: 'avio-org',
  ownerType: 'organization',
  installationToken: 'test-installation-token',
  fetcher: organizationFetcher,
});
const organizationCreated = await organizationRepository.ensurePrivateRepository('avio-site-987xyz');
assert.equal(organizationCreated.private, true);
assert.ok(organizationRequests.some((request) => request.url.endsWith('/orgs/avio-org/repos') && request.method === 'POST'),
  'Organization provisioning must use POST /orgs/{org}/repos.');

const publicFetcher: typeof fetch = async () => response({
  name: 'avio-site-public',
  full_name: 'netignitespace-design/avio-site-public',
  html_url: 'https://github.com/netignitespace-design/avio-site-public',
  private: false,
  default_branch: 'main',
});
const publicRepository = new GitHubWebsiteRepository({
  owner: 'netignitespace-design',
  ownerType: 'user',
  installationToken: 'test-installation-token',
  fetcher: publicFetcher,
});
await assert.rejects(() => publicRepository.ensurePrivateRepository('avio-site-public'), /public GitHub repository/);

console.log('GitHub website repository account routing, privacy and default-branch checks passed.');
