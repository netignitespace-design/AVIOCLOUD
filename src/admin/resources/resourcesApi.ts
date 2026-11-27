import type {
  BulkScheduleItemInput,
  CreateResourceArticleInput,
  ResourceArticleDTO,
  ResourceArticleRevisionDTO,
  ResourceArticleSummaryDTO,
  ResourceOverviewStatsDTO,
  ResourcePublicationLogDTO,
  UpdateResourceArticleInput,
} from '../../../shared/resources';

export interface AdminResourcesListResponse {
  success: boolean;
  articles: ResourceArticleSummaryDTO[];
  stats: ResourceOverviewStatsDTO;
  categories: string[];
  tags: string[];
  recentLogs: ResourcePublicationLogDTO[];
  cronInfo: {
    timezone: string;
    utcTime: string;
    sastTime: string;
    frequency: string;
    note: string;
  };
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  error?: string;
}

export interface AdminResourceCalendarResponse {
  success: boolean;
  month: string;
  timezone: string;
  events: Array<{
    id: string;
    articleId: string;
    title: string;
    slug: string;
    category: string;
    status: ResourceArticleSummaryDTO['status'];
    dateKey: string;
    timestamp: string;
    eventType: 'scheduled' | 'published' | 'failed';
    errorMessage?: string | null;
  }>;
  unscheduledDrafts: ResourceArticleSummaryDTO[];
  error?: string;
}

export interface AdminResourceDetailResponse {
  success: boolean;
  article: ResourceArticleDTO;
  revisions: ResourceArticleRevisionDTO[];
  publicationLogs: ResourcePublicationLogDTO[];
  error?: string;
}

async function requestJson<T>(url: string, token: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'x-portal-role': 'admin',
      ...(init.headers || {}),
    },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new Error(json?.error || `Request failed (${res.status})`);
  }
  return json as T;
}

export function fetchAdminResources(
  token: string,
  params: { status?: string; q?: string; category?: string; sort?: string; page?: number; limit?: number } = {}
) {
  const qs = new URLSearchParams();
  if (params.status && params.status !== 'all') qs.set('status', params.status);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.sort) qs.set('sort', params.sort);
  if (params.page) qs.set('page', String(params.page));
  if (params.limit) qs.set('limit', String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson<AdminResourcesListResponse>(`/api/portal/admin/resources${suffix}`, token);
}

export function fetchAdminResourceCalendar(token: string, month?: string) {
  const suffix = month ? `?month=${encodeURIComponent(month)}` : '';
  return requestJson<AdminResourceCalendarResponse>(`/api/portal/admin/resources/calendar${suffix}`, token);
}

export function fetchAdminResourceDetail(token: string, id: string) {
  return requestJson<AdminResourceDetailResponse>(`/api/portal/admin/resources/${encodeURIComponent(id)}`, token);
}

export async function createAdminResource(token: string, payload: CreateResourceArticleInput): Promise<ResourceArticleDTO> {
  const res = await requestJson<{ success: true; article: ResourceArticleDTO }>('/api/portal/admin/resources', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.article;
}

export async function updateAdminResource(
  token: string,
  id: string,
  payload: UpdateResourceArticleInput
): Promise<ResourceArticleDTO> {
  const res = await requestJson<{ success: true; article: ResourceArticleDTO }>(
    `/api/portal/admin/resources/${encodeURIComponent(id)}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  return res.article;
}

export async function publishAdminResource(token: string, id: string): Promise<ResourceArticleDTO> {
  const res = await requestJson<{ success: true; article: ResourceArticleDTO }>(
    `/api/portal/admin/resources/${encodeURIComponent(id)}/publish`,
    token,
    { method: 'POST' }
  );
  return res.article;
}

export async function unpublishAdminResource(token: string, id: string): Promise<ResourceArticleDTO> {
  const res = await requestJson<{ success: true; article: ResourceArticleDTO }>(
    `/api/portal/admin/resources/${encodeURIComponent(id)}/unpublish`,
    token,
    { method: 'POST' }
  );
  return res.article;
}

export async function scheduleAdminResource(
  token: string,
  id: string,
  payload: { scheduledDate?: string; scheduledTime?: string; scheduledAt?: string }
): Promise<ResourceArticleDTO> {
  const res = await requestJson<{ success: true; article: ResourceArticleDTO }>(
    `/api/portal/admin/resources/${encodeURIComponent(id)}/schedule`,
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.article;
}

export async function cancelAdminResourceSchedule(token: string, id: string): Promise<ResourceArticleDTO> {
  const res = await requestJson<{ success: true; article: ResourceArticleDTO }>(
    `/api/portal/admin/resources/${encodeURIComponent(id)}/cancel-schedule`,
    token,
    { method: 'POST' }
  );
  return res.article;
}

export function bulkScheduleAdminResources(token: string, items: BulkScheduleItemInput[]) {
  return requestJson<{ success: true; updatedCount: number; articles: ResourceArticleDTO[]; message: string }>(
    '/api/portal/admin/resources/bulk-schedule',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ items }),
    }
  );
}

export async function archiveAdminResource(token: string, id: string): Promise<ResourceArticleDTO> {
  const res = await requestJson<{ success: true; article: ResourceArticleDTO }>(
    `/api/portal/admin/resources/${encodeURIComponent(id)}/archive`,
    token,
    { method: 'POST' }
  );
  return res.article;
}

export function deleteAdminResource(token: string, id: string) {
  return requestJson<{ success: true; deletedId: string }>(
    `/api/portal/admin/resources/${encodeURIComponent(id)}`,
    token,
    { method: 'DELETE' }
  );
}

export function runDueScheduledCheck(token: string) {
  return requestJson<{
    success: true;
    checkedCount: number;
    publishedCount: number;
    skippedCount: number;
    failedCount: number;
    publishedSlugs: string[];
  }>('/api/portal/admin/resources/run-scheduled-check', token, { method: 'POST' });
}
