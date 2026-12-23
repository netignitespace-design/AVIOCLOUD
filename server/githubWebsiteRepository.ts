import { Buffer } from 'node:buffer';

export type WebsiteRepositoryFile = string | Uint8Array;

export type WebsiteRepositoryCommitInput = {
  repositoryName: string;
  releaseId: string;
  files: Record<string, WebsiteRepositoryFile>;
  branch?: string;
};

export type WebsiteRepositoryCommitResult = {
  owner: string;
  repositoryName: string;
  repositoryUrl: string;
  branch: string;
  commitSha: string;
  parentSha?: string;
  fileCount: number;
  totalBytes: number;
};

type GitHubResponse<T> = { status: number; data: T };

type GitHubRepository = {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  private: boolean;
  archived?: boolean;
  default_branch?: string;
};

type FetchLike = typeof fetch;

const API_BASE = 'https://api.github.com';
const REPO_NAME_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
const RELEASE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const BRANCH_RE = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/;

function safeRepoPath(path: string) {
  if (!path || path.length > 512 || path.startsWith('/') || path.includes('\\') || /[?#\u0000-\u001f]/.test(path)) {
    throw new Error('Website export contains an unsafe GitHub repository path.');
  }
  const parts = path.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..' || part.toLowerCase() === '.git')) {
    throw new Error('Website export contains an unsafe GitHub repository path.');
  }
  return path;
}

function fileBytes(file: WebsiteRepositoryFile) {
  return typeof file === 'string' ? Buffer.from(file, 'utf8') : Buffer.from(file);
}

async function mapLimit<T, R>(items: T[], limit: number, task: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await task(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

export function getAvioGitHubRepositoryName(siteId: string) {
  const compact = siteId.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 40);
  if (!compact) throw new Error('A valid AVIO site ID is required to name a GitHub repository.');
  return 'avio-site-' + compact;
}

export class GitHubWebsiteRepository {
  private readonly owner: string;
  private readonly ownerType: 'user' | 'organization';
  private readonly token: string;
  private readonly fetcher: FetchLike;

  constructor(config: { owner: string; ownerType: 'user' | 'organization'; installationToken: string; fetcher?: FetchLike }) {
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37})$/.test(config.owner)) throw new Error('GitHub account owner is invalid.');
    if (config.ownerType !== 'user' && config.ownerType !== 'organization') throw new Error('GitHub account owner type must be configured.');
    if (!config.installationToken.trim()) throw new Error('GitHub App installation token is not configured.');
    this.owner = config.owner;
    this.ownerType = config.ownerType;
    this.token = config.installationToken;
    this.fetcher = config.fetcher ?? fetch;
  }

  private async request<T>(path: string, init: RequestInit = {}, allowNotFound = false): Promise<GitHubResponse<T>> {
    const headers = new Headers(init.headers || {});
    headers.set('Authorization', 'Bearer ' + this.token);
    headers.set('Accept', 'application/vnd.github+json');
    headers.set('X-GitHub-Api-Version', '2022-11-28');
    if (init.body && typeof init.body === 'string') headers.set('Content-Type', 'application/json');
    const response = await this.fetcher(API_BASE + path, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(30_000) });
    let data: any = {};
    try { data = await response.json(); } catch { /* handled below */ }
    if (allowNotFound && response.status === 404) return { status: response.status, data };
    if (!response.ok) {
      const message = typeof data.message === 'string' ? data.message : 'GitHub API request failed with status ' + response.status + '.';
      throw new Error(message);
    }
    return { status: response.status, data: data as T };
  }

  async ensurePrivateRepository(repositoryName: string): Promise<GitHubRepository> {
    if (!REPO_NAME_RE.test(repositoryName)) throw new Error('AVIO customer repository name is invalid.');
    const path = '/repos/' + this.owner + '/' + repositoryName;
    const existing = await this.request<GitHubRepository>(path, {}, true);
    let repository: GitHubRepository;
    if (existing.status === 404) {
      try {
        const createPath = this.ownerType === 'organization' ? '/orgs/' + this.owner + '/repos' : '/user/repos';
        const created = await this.request<GitHubRepository>(createPath, {
          method: 'POST',
          body: JSON.stringify({
            name: repositoryName,
            description: 'AVIO CLOUD managed website source and published static output.',
            private: true,
            auto_init: false,
            has_issues: false,
            has_projects: false,
            has_wiki: false,
          }),
        });
        repository = created.data;
      } catch (error) {
        // A concurrent request may have created the same repository first.
        const retry = await this.request<GitHubRepository>(path, {}, true);
        if (retry.status === 404) throw error;
        repository = retry.data;
      }
    } else {
      repository = existing.data;
    }
    const repositoryOwner = repository.full_name.split('/')[0];
    if (!repositoryOwner || repositoryOwner.toLowerCase() !== this.owner.toLowerCase()) {
      throw new Error('The authenticated GitHub installation owner does not match the configured repository owner.');
    }
    if (repository.private !== true) throw new Error('Refusing to publish to a public GitHub repository.');
    if (repository.archived) throw new Error('The customer website repository is archived and cannot be published.');
    return repository;
  }

  async commitExport(input: WebsiteRepositoryCommitInput): Promise<WebsiteRepositoryCommitResult> {
    if (!REPO_NAME_RE.test(input.repositoryName)) throw new Error('AVIO customer repository name is invalid.');
    if (!RELEASE_ID_RE.test(input.releaseId)) throw new Error('Website release ID is invalid.');
    const repository = await this.ensurePrivateRepository(input.repositoryName);
    const branch = input.branch || repository.default_branch || 'main';
    if (!BRANCH_RE.test(branch) || branch.includes('..') || branch.endsWith('/') || branch.includes('//')) {
      throw new Error('Website repository branch name is invalid.');
    }
    const entries = Object.entries(input.files).map(([path, file]) => {
      const safePath = safeRepoPath(path);
      const bytes = fileBytes(file);
      if (bytes.byteLength > 100 * 1024 * 1024) throw new Error('A website export file exceeds GitHub’s supported blob size.');
      return { path: safePath, bytes };
    });
    if (entries.length === 0) throw new Error('A website export cannot be empty.');
    if (!entries.some((entry) => entry.path === 'index.html')) throw new Error('A website export must include index.html.');
    const totalBytes = entries.reduce((sum, entry) => sum + entry.bytes.byteLength, 0);
    const repositoryPath = '/repos/' + repository.full_name;
    const ref = await this.request<{ object?: { sha?: string } }>(
      repositoryPath + '/git/ref/heads/' + encodeURIComponent(branch),
      {},
      true,
    );
    const parentSha = ref.data.object?.sha;

    const blobs = await mapLimit(entries, 5, async (entry) => {
      const created = await this.request<{ sha: string }>(repositoryPath + '/git/blobs', {
        method: 'POST',
        body: JSON.stringify({ content: entry.bytes.toString('base64'), encoding: 'base64' }),
      });
      return { path: entry.path, mode: '100644', type: 'blob', sha: created.data.sha };
    });

    const tree = await this.request<{ sha: string }>(repositoryPath + '/git/trees', {
      method: 'POST',
      body: JSON.stringify({ tree: blobs }),
    });
    const commit = await this.request<{ sha: string }>(repositoryPath + '/git/commits', {
      method: 'POST',
      body: JSON.stringify({
        message: 'AVIO publish ' + input.releaseId,
        tree: tree.data.sha,
        parents: parentSha ? [parentSha] : [],
      }),
    });

    if (parentSha) {
      await this.request(repositoryPath + '/git/refs/heads/' + encodeURIComponent(branch), {
        method: 'PATCH',
        body: JSON.stringify({ sha: commit.data.sha, force: false }),
      });
    } else {
      await this.request(repositoryPath + '/git/refs', {
        method: 'POST',
        body: JSON.stringify({ ref: 'refs/heads/' + branch, sha: commit.data.sha }),
      });
    }

    return {
      owner: repository.full_name.split('/')[0],
      repositoryName: repository.name,
      repositoryUrl: repository.html_url,
      branch,
      commitSha: commit.data.sha,
      parentSha,
      fileCount: entries.length,
      totalBytes,
    };
  }
}
