/**
 * AVIO CLOUD — Authoritative Resources, Editorial CMS & Automated Publishing Service
 *
 * Production source of truth: Supabase PostgreSQL (`public.resource_articles`,
 * `public.resource_article_revisions`, `public.resource_publication_logs`, `public.audit_logs`).
 *
 * Non-production fallback (`NODE_ENV !== 'production'`): isolated in-memory store
 * seeded with the 10 South African business guides when Supabase service-role credentials
 * are unavailable locally. Production strictly fails closed (503) if Supabase is absent.
 */

import crypto from 'node:crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import {
  BulkScheduleItemInput,
  calculateReadingTimeMinutes,
  CreateResourceArticleInput,
  DAILY_CRON_SCHEDULE_SAST,
  DAILY_CRON_SCHEDULE_UTC,
  getSastDateKey,
  getSastMonthKey,
  isValidResourceSlug,
  MAX_RESOURCE_BODY_HTML_LENGTH,
  normalizeResourceTags,
  parseResourceScheduleToUtcIso,
  RESOURCE_CATEGORIES,
  RESOURCE_TIMEZONE,
  ResourceArticleDTO,
  ResourceArticleRevisionDTO,
  ResourceArticleStatus,
  ResourceArticleSummaryDTO,
  ResourceOverviewStatsDTO,
  ResourcePublicationLogDTO,
  sanitizeResourceHtml,
  slugifyResourceTitle,
  stripHtmlToText,
  UpdateResourceArticleInput,
  validateCanonicalUrl,
  validateFeaturedImageUrl,
} from '../shared/resources.js';
import { buildSeedResourceArticles } from '../shared/resourcesSeed.js';
import {
  ConflictError,
  isValidUuid,
  NotFoundError,
  resolveActorAdminRecord,
  ValidationError,
} from './followupsService.js';
import { CANONICAL_AUDIT_LOG_COLUMNS } from './crmAdapter.js';

export interface ResourceAdminActor {
  id?: string | null;
  authUserId?: string | null;
  email?: string | null;
  fullName?: string | null;
  role?: string | null;
}

export const CANONICAL_RESOURCE_ARTICLE_COLUMNS =
  'id, title, slug, excerpt, body_html, featured_image_url, image_alt, author_name, author_id, category, tags, seo_title, seo_description, canonical_url, status, is_featured, scheduled_at, published_at, reading_time_minutes, related_article_ids, created_by, updated_by, created_at, updated_at';

export const CANONICAL_RESOURCE_SUMMARY_COLUMNS =
  'id, title, slug, excerpt, featured_image_url, image_alt, author_name, category, tags, seo_title, seo_description, canonical_url, status, is_featured, scheduled_at, published_at, reading_time_minutes, related_article_ids, created_at, updated_at';

// Strictly matches the 20 columns granted to anon/authenticated in 20261127010000_resources_cms.sql
// (excludes author_id, scheduled_at, created_by, updated_by so anon fallback never hits 42501).
export const CANONICAL_PUBLIC_RESOURCE_ARTICLE_COLUMNS =
  'id, title, slug, excerpt, body_html, featured_image_url, image_alt, author_name, category, tags, seo_title, seo_description, canonical_url, status, is_featured, published_at, reading_time_minutes, related_article_ids, created_at, updated_at';

export const CANONICAL_PUBLIC_RESOURCE_SUMMARY_COLUMNS =
  'id, title, slug, excerpt, featured_image_url, image_alt, author_name, category, tags, seo_title, seo_description, canonical_url, status, is_featured, published_at, reading_time_minutes, related_article_ids, created_at, updated_at';

export const CANONICAL_PUBLICATION_LOG_COLUMNS =
  'id, article_id, article_slug, article_title, action, trigger_source, status, scheduled_for, executed_at, error_message';

export interface PublicResourceListResult {
  articles: ResourceArticleSummaryDTO[];
  featured: ResourceArticleSummaryDTO[];
  categories: Array<{ name: string; count: number }>;
  tags: Array<{ name: string; count: number }>;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface AdminResourceListResult {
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
}

export interface ResourceCalendarResult {
  month: string;
  timezone: string;
  events: Array<{
    id: string;
    articleId: string;
    title: string;
    slug: string;
    category: string;
    status: ResourceArticleStatus;
    dateKey: string;
    timestamp: string;
    eventType: 'scheduled' | 'published' | 'failed';
    errorMessage?: string | null;
  }>;
  unscheduledDrafts: ResourceArticleSummaryDTO[];
}

export interface CronPublishResult {
  checkedCount: number;
  publishedCount: number;
  skippedCount: number;
  failedCount: number;
  publishedSlugs: string[];
  failures: Array<{ articleId: string; slug: string; error: string }>;
}

const CRON_INFO = {
  timezone: RESOURCE_TIMEZONE,
  utcTime: DAILY_CRON_SCHEDULE_UTC,
  sastTime: DAILY_CRON_SCHEDULE_SAST,
  frequency: 'Once daily',
  note: `Automated publishing runs once daily at ${DAILY_CRON_SCHEDULE_SAST} (${DAILY_CRON_SCHEDULE_UTC}) via the AVIO CLOUD daily operations cron. Scheduled posts due at or before the run window go live automatically.`,
};

function toSummaryDTO(row: any): ResourceArticleSummaryDTO {
  return {
    id: String(row.id),
    title: String(row.title || ''),
    slug: String(row.slug || ''),
    excerpt: String(row.excerpt || ''),
    featuredImageUrl: row.featured_image_url ?? row.featuredImageUrl ?? null,
    imageAlt: String(row.image_alt ?? row.imageAlt ?? ''),
    authorName: String(row.author_name ?? row.authorName ?? 'AVIO CLOUD Editorial'),
    category: String(row.category || 'Digital Strategy'),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    seoTitle: String(row.seo_title ?? row.seoTitle ?? ''),
    seoDescription: String(row.seo_description ?? row.seoDescription ?? ''),
    canonicalUrl: String(row.canonical_url ?? row.canonicalUrl ?? ''),
    status: (row.status || 'draft') as ResourceArticleStatus,
    isFeatured: Boolean(row.is_featured ?? row.isFeatured),
    scheduledAt: row.scheduled_at ?? row.scheduledAt ?? null,
    publishedAt: row.published_at ?? row.publishedAt ?? null,
    readingTimeMinutes: Number(row.reading_time_minutes ?? row.readingTimeMinutes ?? 1) || 1,
    relatedArticleIds: Array.isArray(row.related_article_ids ?? row.relatedArticleIds)
      ? (row.related_article_ids ?? row.relatedArticleIds).map(String)
      : [],
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? row.updatedAt ?? new Date().toISOString()),
  };
}

function toArticleDTO(row: any): ResourceArticleDTO {
  return {
    ...toSummaryDTO(row),
    bodyHtml: String(row.body_html ?? row.bodyHtml ?? ''),
  };
}

function toRevisionDTO(row: any): ResourceArticleRevisionDTO {
  return {
    id: String(row.id),
    articleId: String(row.article_id ?? row.articleId),
    revisionNumber: Number(row.revision_number ?? row.revisionNumber ?? 1),
    title: String(row.title || ''),
    slug: String(row.slug || ''),
    excerpt: String(row.excerpt || ''),
    bodyHtml: String(row.body_html ?? row.bodyHtml ?? ''),
    status: (row.status || 'draft') as ResourceArticleStatus,
    changeNote: row.change_note ?? row.changeNote ?? null,
    editorName: row.editor_name ?? row.editorName ?? null,
    createdAt: String(row.created_at ?? row.createdAt ?? new Date().toISOString()),
  };
}

function toPublicationLogDTO(row: any): ResourcePublicationLogDTO {
  return {
    id: String(row.id),
    articleId: row.article_id ?? row.articleId ?? null,
    articleSlug: row.article_slug ?? row.articleSlug ?? null,
    articleTitle: row.article_title ?? row.articleTitle ?? null,
    action: row.action,
    triggerSource: (row.trigger_source ?? row.triggerSource ?? 'admin') as 'admin' | 'cron' | 'system',
    status: (row.status ?? 'succeeded') as 'succeeded' | 'failed' | 'skipped',
    scheduledFor: row.scheduled_for ?? row.scheduledFor ?? null,
    executedAt: String(row.executed_at ?? row.executedAt ?? new Date().toISOString()),
    errorMessage: row.error_message ?? row.errorMessage ?? null,
  };
}

function isPubliclyVisibleArticle(article: Pick<ResourceArticleSummaryDTO, 'status' | 'publishedAt'>, nowMs = Date.now()): boolean {
  if (article.status !== 'published' || !article.publishedAt) return false;
  const pubMs = new Date(article.publishedAt).getTime();
  return !Number.isNaN(pubMs) && pubMs <= nowMs;
}

function buildValidatedArticleFields(
  input: CreateResourceArticleInput | UpdateResourceArticleInput,
  isCreate: boolean,
  existing?: ResourceArticleDTO
) {
  const titleRaw = input.title !== undefined ? input.title : existing?.title;
  const title = typeof titleRaw === 'string' ? titleRaw.trim() : '';
  if (!title || title.length > 220) {
    throw new ValidationError('Article title is required and must be 220 characters or fewer.');
  }

  let slug = existing?.slug || '';
  if (input.slug !== undefined) {
    slug = slugifyResourceTitle(input.slug);
    if (!isValidResourceSlug(slug)) {
      throw new ValidationError(
        'Slug must be 2–160 characters of lowercase letters, numbers, and hyphens, and cannot use reserved words.'
      );
    }
  } else if (isCreate) {
    slug = slugifyResourceTitle(title);
    if (!isValidResourceSlug(slug)) {
      throw new ValidationError('Could not derive a valid URL slug from the title. Please provide a custom slug.');
    }
  }

  const rawBody = input.bodyHtml !== undefined ? input.bodyHtml : existing?.bodyHtml || '';
  if (typeof rawBody !== 'string') {
    throw new ValidationError('Article body content must be HTML text.');
  }
  if (rawBody.length > MAX_RESOURCE_BODY_HTML_LENGTH) {
    throw new ValidationError(
      `Article body content must be ${MAX_RESOURCE_BODY_HTML_LENGTH.toLocaleString()} characters or fewer.`
    );
  }
  const bodyHtml = sanitizeResourceHtml(rawBody);
  const bodyPlain = stripHtmlToText(bodyHtml);

  const rawExcerpt = input.excerpt !== undefined ? input.excerpt : existing?.excerpt || '';
  let excerpt = typeof rawExcerpt === 'string' ? rawExcerpt.trim() : '';
  if (!excerpt && bodyPlain) {
    excerpt = bodyPlain.slice(0, 220).trim();
    if (bodyPlain.length > 220) excerpt += '…';
  }
  if (excerpt.length > 600) {
    throw new ValidationError('Excerpt must be 600 characters or fewer.');
  }

  const featuredImageUrl =
    input.featuredImageUrl !== undefined
      ? validateFeaturedImageUrl(input.featuredImageUrl)
      : existing?.featuredImageUrl ?? null;

  const imageAltRaw = input.imageAlt !== undefined ? input.imageAlt : existing?.imageAlt || '';
  const imageAlt = typeof imageAltRaw === 'string' ? imageAltRaw.trim().slice(0, 300) : '';

  const authorRaw = input.authorName !== undefined ? input.authorName : existing?.authorName || 'AVIO CLOUD Editorial';
  const authorName = typeof authorRaw === 'string' && authorRaw.trim() ? authorRaw.trim().slice(0, 120) : 'AVIO CLOUD Editorial';

  const categoryRaw = input.category !== undefined ? input.category : existing?.category || RESOURCE_CATEGORIES[3];
  const category = typeof categoryRaw === 'string' && categoryRaw.trim() ? categoryRaw.trim().slice(0, 80) : 'Digital Strategy';

  const tags = input.tags !== undefined ? normalizeResourceTags(input.tags) : existing?.tags || [];

  const seoTitleRaw = input.seoTitle !== undefined ? input.seoTitle : existing?.seoTitle || '';
  const seoTitle = typeof seoTitleRaw === 'string' ? seoTitleRaw.trim().slice(0, 160) : '';

  const seoDescRaw = input.seoDescription !== undefined ? input.seoDescription : existing?.seoDescription || '';
  const seoDescription = typeof seoDescRaw === 'string' ? seoDescRaw.trim().slice(0, 320) : '';

  const canonicalUrl =
    input.canonicalUrl !== undefined ? validateCanonicalUrl(input.canonicalUrl) : existing?.canonicalUrl || '';

  const isFeatured = input.isFeatured !== undefined ? Boolean(input.isFeatured) : Boolean(existing?.isFeatured);

  const relatedRaw =
    input.relatedArticleIds !== undefined ? input.relatedArticleIds : existing?.relatedArticleIds || [];
  const relatedArticleIds = Array.isArray(relatedRaw)
    ? Array.from(
        new Set(
          relatedRaw
            .map((id) => String(id).trim())
            .filter((id) => isValidUuid(id) && id !== existing?.id)
        )
      ).slice(0, 6)
    : [];

  const readingTimeMinutes = calculateReadingTimeMinutes(bodyHtml);

  return {
    title,
    slug,
    excerpt,
    bodyHtml,
    bodyPlain,
    featuredImageUrl,
    imageAlt,
    authorName,
    category,
    tags,
    seoTitle,
    seoDescription,
    canonicalUrl,
    isFeatured,
    relatedArticleIds,
    readingTimeMinutes,
  };
}

function assertPublishableContent(title: string, bodyPlain: string) {
  if (!title.trim()) {
    throw new ValidationError('A title is required before publishing or scheduling an article.');
  }
  if (bodyPlain.length < 40) {
    throw new ValidationError(
      'Article body must contain at least 40 characters of readable text before publishing or scheduling.'
    );
  }
}

function assertValidFutureScheduleIso(input: {
  scheduledAt?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
}, label = 'this article'): string {
  const utcIso = parseResourceScheduleToUtcIso(input);
  if (!utcIso) {
    throw new ValidationError(`Please select a valid future date and time (Africa/Johannesburg) for ${label}.`);
  }
  const scheduledMs = new Date(utcIso).getTime();
  if (Number.isNaN(scheduledMs) || scheduledMs <= Date.now()) {
    throw new ValidationError(`Scheduled publish time for ${label} must be in the future (Africa/Johannesburg).`);
  }
  return utcIso;
}

function computeOverviewStats(allArticles: ResourceArticleSummaryDTO[]): ResourceOverviewStatsDTO {
  const now = Date.now();
  const sevenDaysAgoMs = now - 7 * 24 * 60 * 60 * 1000;
  const sevenDaysAheadMs = now + 7 * 24 * 60 * 60 * 1000;

  let published = 0;
  let draft = 0;
  let scheduled = 0;
  let archived = 0;
  let recentlyUpdated = 0;
  let upcomingNext7Days = 0;

  for (const article of allArticles) {
    if (article.status === 'published') published += 1;
    else if (article.status === 'draft') draft += 1;
    else if (article.status === 'scheduled') {
      scheduled += 1;
      if (article.scheduledAt) {
        const ms = new Date(article.scheduledAt).getTime();
        if (!Number.isNaN(ms) && ms >= now && ms <= sevenDaysAheadMs) {
          upcomingNext7Days += 1;
        }
      }
    } else if (article.status === 'archived') archived += 1;

    const updatedMs = new Date(article.updatedAt).getTime();
    if (!Number.isNaN(updatedMs) && updatedMs >= sevenDaysAgoMs) {
      recentlyUpdated += 1;
    }
  }

  return {
    total: allArticles.length,
    published,
    draft,
    scheduled,
    archived,
    recentlyUpdated,
    upcomingNext7Days,
  };
}

function filterAndPaginatePublicArticles(
  allPublished: ResourceArticleSummaryDTO[],
  options: { q?: string; category?: string; tag?: string; page?: number; limit?: number }
): PublicResourceListResult {
  const nowMs = Date.now();
  const live = allPublished
    .filter((a) => isPubliclyVisibleArticle(a, nowMs))
    .sort((a, b) => {
      const aMs = new Date(a.publishedAt || a.createdAt).getTime();
      const bMs = new Date(b.publishedAt || b.createdAt).getTime();
      return bMs - aMs;
    });

  const categoryCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();
  for (const item of live) {
    categoryCounts.set(item.category, (categoryCounts.get(item.category) || 0) + 1);
    for (const tag of item.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
    }
  }

  const featured = live.filter((a) => a.isFeatured).slice(0, 3);

  const q = (options.q || '').trim().toLowerCase();
  const category = (options.category || '').trim().toLowerCase();
  const tag = (options.tag || '').trim().toLowerCase();

  const filtered = live.filter((item) => {
    if (category && category !== 'all' && item.category.toLowerCase() !== category) {
      return false;
    }
    if (tag && !item.tags.some((t) => t.toLowerCase() === tag)) {
      return false;
    }
    if (q) {
      const haystack = `${item.title} ${item.excerpt} ${item.category} ${item.tags.join(' ')}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const limit = Math.min(24, Math.max(1, Number(options.limit) || 9));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, Number(options.page) || 1));
  const offset = (page - 1) * limit;

  return {
    articles: filtered.slice(offset, offset + limit),
    featured,
    categories: Array.from(categoryCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    tags: Array.from(tagCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 20),
    pagination: { page, limit, total, totalPages },
  };
}

function selectRelatedArticles(
  current: ResourceArticleDTO,
  allPublished: ResourceArticleSummaryDTO[]
): ResourceArticleSummaryDTO[] {
  const nowMs = Date.now();
  const candidates = allPublished.filter(
    (item) => item.id !== current.id && isPubliclyVisibleArticle(item, nowMs)
  );

  const selected: ResourceArticleSummaryDTO[] = [];
  const seen = new Set<string>();

  for (const relId of current.relatedArticleIds || []) {
    const found = candidates.find((c) => c.id === relId);
    if (found && !seen.has(found.id)) {
      selected.push(found);
      seen.add(found.id);
    }
    if (selected.length >= 3) return selected;
  }

  // Deterministic score fallback by same category & shared tags
  const currentTags = new Set(current.tags.map((t) => t.toLowerCase()));
  const scored = candidates
    .filter((c) => !seen.has(c.id))
    .map((c) => {
      let score = c.category === current.category ? 3 : 0;
      for (const t of c.tags) {
        if (currentTags.has(t.toLowerCase())) score += 2;
      }
      return { item: c, score };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (
        new Date(b.item.publishedAt || b.item.createdAt).getTime() -
        new Date(a.item.publishedAt || a.item.createdAt).getTime()
      );
    });

  for (const entry of scored) {
    selected.push(entry.item);
    if (selected.length >= 3) break;
  }

  return selected;
}

// =========================================================================
// Non-Production Development & Isolated Test Store
// =========================================================================
class LocalDevResourcesStore {
  private articles: ResourceArticleDTO[] = [];
  private revisions: ResourceArticleRevisionDTO[] = [];
  private logs: ResourcePublicationLogDTO[] = [];

  constructor() {
    this.resetToSeed();
  }

  public resetToSeed() {
    this.articles = buildSeedResourceArticles();
    this.revisions = this.articles.map((art) => ({
      id: crypto.randomUUID(),
      articleId: art.id,
      revisionNumber: 1,
      title: art.title,
      slug: art.slug,
      excerpt: art.excerpt,
      bodyHtml: art.bodyHtml,
      status: art.status,
      changeNote: 'Initial curated guide',
      editorName: art.authorName,
      createdAt: art.createdAt,
    }));
    this.logs = this.articles.map((art) => ({
      id: crypto.randomUUID(),
      articleId: art.id,
      articleSlug: art.slug,
      articleTitle: art.title,
      action: 'published_manual',
      triggerSource: 'system',
      status: 'succeeded',
      scheduledFor: null,
      executedAt: art.publishedAt || art.createdAt,
      errorMessage: null,
    }));
  }

  public getAllArticles(): ResourceArticleDTO[] {
    return this.articles.map((a) => ({ ...a, tags: [...a.tags], relatedArticleIds: [...a.relatedArticleIds] }));
  }

  public getArticleById(id: string): ResourceArticleDTO | undefined {
    const found = this.articles.find((a) => a.id === id);
    return found ? { ...found, tags: [...found.tags], relatedArticleIds: [...found.relatedArticleIds] } : undefined;
  }

  public getArticleBySlug(slug: string): ResourceArticleDTO | undefined {
    const found = this.articles.find((a) => a.slug === slug);
    return found ? { ...found, tags: [...found.tags], relatedArticleIds: [...found.relatedArticleIds] } : undefined;
  }

  public insertArticle(article: ResourceArticleDTO, editorName: string, changeNote: string) {
    this.articles.unshift(article);
    this.revisions.unshift({
      id: crypto.randomUUID(),
      articleId: article.id,
      revisionNumber: 1,
      title: article.title,
      slug: article.slug,
      excerpt: article.excerpt,
      bodyHtml: article.bodyHtml,
      status: article.status,
      changeNote,
      editorName,
      createdAt: article.createdAt,
    });
  }

  public updateArticle(article: ResourceArticleDTO, editorName: string, changeNote: string) {
    const idx = this.articles.findIndex((a) => a.id === article.id);
    if (idx === -1) throw new NotFoundError('Resource article not found.');
    this.articles[idx] = article;
    const prevRev = this.revisions
      .filter((r) => r.articleId === article.id)
      .reduce((max, r) => Math.max(max, r.revisionNumber), 0);
    this.revisions.unshift({
      id: crypto.randomUUID(),
      articleId: article.id,
      revisionNumber: prevRev + 1,
      title: article.title,
      slug: article.slug,
      excerpt: article.excerpt,
      bodyHtml: article.bodyHtml,
      status: article.status,
      changeNote,
      editorName,
      createdAt: article.updatedAt,
    });
  }

  public deleteArticle(id: string) {
    this.articles = this.articles.filter((a) => a.id !== id);
    this.revisions = this.revisions.filter((r) => r.articleId !== id);
    this.logs = this.logs.filter((l) => l.articleId !== id);
  }

  public addLog(entry: Omit<ResourcePublicationLogDTO, 'id'>) {
    this.logs.unshift({ id: crypto.randomUUID(), ...entry });
  }

  public getLogs(limit = 50, articleId?: string): ResourcePublicationLogDTO[] {
    const filtered = articleId ? this.logs.filter((l) => l.articleId === articleId) : this.logs;
    return filtered.slice(0, limit);
  }

  public getRevisions(articleId: string): ResourceArticleRevisionDTO[] {
    return this.revisions
      .filter((r) => r.articleId === articleId)
      .sort((a, b) => b.revisionNumber - a.revisionNumber);
  }
}

export const localDevResourcesStore = new LocalDevResourcesStore();

function ensureNonProdStoreAllowed(supabase: SupabaseClient | null | undefined): asserts supabase is null | undefined {
  if (!supabase && process.env.NODE_ENV === 'production') {
    throw new Error('Resources service unavailable: Supabase database connection is required in production.');
  }
}

async function resolveSafeActorAdminRecord(
  supabase: SupabaseClient,
  actor: ResourceAdminActor
) {
  return resolveActorAdminRecord(supabase, {
    id: actor.id ?? undefined,
    email: actor.email ?? undefined,
    fullName: actor.fullName ?? undefined,
  });
}

async function writeResourceAuditLog(
  supabase: SupabaseClient,
  actor: ResourceAdminActor,
  action: string,
  articleId: string,
  description: string,
  metadata: Record<string, any> = {},
  ipAddress?: string
) {
  try {
    const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
    await supabase.from('audit_logs').insert({
      actor_id: actorRecord?.userId || null,
      actor_name: actorRecord?.fullName || actor.fullName || actor.email || 'Administrator',
      actor_role: 'admin',
      target_type: 'resource_article',
      target_id: articleId,
      action,
      description,
      metadata,
      ip_address: ipAddress || null,
    } satisfies Partial<Record<(typeof CANONICAL_AUDIT_LOG_COLUMNS)[number], any>>);
  } catch (err) {
    console.warn('[ResourcesCMS] Non-fatal audit_logs write notice:', (err as any)?.message || err);
  }
}

async function recordSupabaseRevision(
  supabase: SupabaseClient,
  article: ResourceArticleDTO,
  actor: ResourceAdminActor,
  changeNote: string
) {
  const { data: latest } = await supabase
    .from('resource_article_revisions')
    .select('revision_number')
    .eq('article_id', article.id)
    .order('revision_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextRev = Number(latest?.revision_number || 0) + 1;
  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);

  await supabase.from('resource_article_revisions').insert({
    article_id: article.id,
    revision_number: nextRev,
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    body_html: article.bodyHtml,
    status: article.status,
    change_note: changeNote.slice(0, 300),
    editor_name: actorRecord?.fullName || actor.fullName || actor.email || 'Administrator',
    created_by: actorRecord?.userId || null,
  });
}

async function recordSupabasePublicationLog(
  supabase: SupabaseClient,
  entry: {
    articleId: string | null;
    articleSlug: string | null;
    articleTitle: string | null;
    action: ResourcePublicationLogDTO['action'];
    triggerSource: 'admin' | 'cron' | 'system';
    status: 'succeeded' | 'failed' | 'skipped';
    scheduledFor?: string | null;
    errorMessage?: string | null;
    actorUserId?: string | null;
    metadata?: Record<string, any>;
  }
) {
  await supabase.from('resource_publication_logs').insert({
    article_id: entry.articleId,
    article_slug: entry.articleSlug,
    article_title: entry.articleTitle,
    action: entry.action,
    trigger_source: entry.triggerSource,
    status: entry.status,
    scheduled_for: entry.scheduledFor ?? null,
    executed_at: new Date().toISOString(),
    error_message: entry.errorMessage ?? null,
    actor_user_id: entry.actorUserId ?? null,
    metadata: entry.metadata || {},
  });
}

// =========================================================================
// Public Read Operations (Strictly published articles only)
// =========================================================================

export async function listPublicResources(
  supabase: SupabaseClient | null,
  options: { q?: string; category?: string; tag?: string; page?: number; limit?: number } = {}
): Promise<PublicResourceListResult> {
  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    return filterAndPaginatePublicArticles(localDevResourcesStore.getAllArticles(), options);
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await supabase
    .from('resource_articles')
    .select(CANONICAL_PUBLIC_RESOURCE_SUMMARY_COLUMNS)
    .eq('status', 'published')
    .not('published_at', 'is', null)
    .lte('published_at', nowIso)
    .order('published_at', { ascending: false })
    .limit(500);

  if (error) {
    throw new Error(`Unable to fetch published resources: ${error.message}`);
  }

  return filterAndPaginatePublicArticles((data || []).map(toSummaryDTO), options);
}

export async function getPublicResourceBySlug(
  supabase: SupabaseClient | null,
  rawSlug: string
): Promise<{ article: ResourceArticleDTO; relatedArticles: ResourceArticleSummaryDTO[] } | null> {
  const cleanSlug = slugifyResourceTitle(rawSlug);
  if (!cleanSlug || !isValidResourceSlug(cleanSlug)) return null;

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const found = localDevResourcesStore.getArticleBySlug(cleanSlug);
    if (!found || !isPubliclyVisibleArticle(found)) return null;
    const relatedArticles = selectRelatedArticles(found, localDevResourcesStore.getAllArticles());
    return { article: found, relatedArticles };
  }

  const nowIso = new Date().toISOString();
  const { data: row, error } = await supabase
    .from('resource_articles')
    .select(CANONICAL_PUBLIC_RESOURCE_ARTICLE_COLUMNS)
    .eq('slug', cleanSlug)
    .eq('status', 'published')
    .not('published_at', 'is', null)
    .lte('published_at', nowIso)
    .maybeSingle();

  if (error) {
    throw new Error(`Unable to load resource article: ${error.message}`);
  }
  if (!row) return null;

  const article = toArticleDTO(row);
  const { data: allPublishedRows } = await supabase
    .from('resource_articles')
    .select(CANONICAL_PUBLIC_RESOURCE_SUMMARY_COLUMNS)
    .eq('status', 'published')
    .not('published_at', 'is', null)
    .lte('published_at', nowIso)
    .order('published_at', { ascending: false })
    .limit(50);

  const candidates = (allPublishedRows || []).map(toSummaryDTO);
  const existingIds = new Set(candidates.map((c) => c.id));
  const missingPinnedIds = article.relatedArticleIds.filter((id) => id !== article.id && !existingIds.has(id));
  if (missingPinnedIds.length > 0) {
    const { data: pinnedRows } = await supabase
      .from('resource_articles')
      .select(CANONICAL_PUBLIC_RESOURCE_SUMMARY_COLUMNS)
      .in('id', missingPinnedIds)
      .eq('status', 'published')
      .not('published_at', 'is', null)
      .lte('published_at', nowIso);
    if (pinnedRows?.length) {
      candidates.push(...pinnedRows.map(toSummaryDTO));
    }
  }

  const relatedArticles = selectRelatedArticles(article, candidates);
  return { article, relatedArticles };
}

// =========================================================================
// Admin Content Management Operations
// =========================================================================

export async function listAdminResources(
  supabase: SupabaseClient | null,
  options: {
    status?: string;
    q?: string;
    category?: string;
    tag?: string;
    sort?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<AdminResourceListResult> {
  let allArticles: ResourceArticleSummaryDTO[] = [];
  let recentLogs: ResourcePublicationLogDTO[] = [];

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    allArticles = localDevResourcesStore.getAllArticles().map(toSummaryDTO);
    recentLogs = localDevResourcesStore.getLogs(25);
  } else {
    const [{ data: rows, error }, { data: logRows }] = await Promise.all([
      supabase
        .from('resource_articles')
        .select(CANONICAL_RESOURCE_SUMMARY_COLUMNS)
        .order('updated_at', { ascending: false })
        .limit(500),
      supabase
        .from('resource_publication_logs')
        .select(CANONICAL_PUBLICATION_LOG_COLUMNS)
        .order('executed_at', { ascending: false })
        .limit(25),
    ]);
    if (error) {
      throw new Error(`Unable to load admin resources: ${error.message}`);
    }
    allArticles = (rows || []).map(toSummaryDTO);
    recentLogs = (logRows || []).map(toPublicationLogDTO);
  }

  const stats = computeOverviewStats(allArticles);
  const categories = Array.from(
    new Set([...RESOURCE_CATEGORIES, ...allArticles.map((a) => a.category).filter(Boolean)])
  ).sort((a, b) => a.localeCompare(b));
  const tags = Array.from(new Set(allArticles.flatMap((a) => a.tags))).sort((a, b) => a.localeCompare(b));

  const statusFilter = (options.status || 'all').trim().toLowerCase();
  const q = (options.q || '').trim().toLowerCase();
  const category = (options.category || '').trim().toLowerCase();
  const tag = (options.tag || '').trim().toLowerCase();
  const sort = (options.sort || 'updated').trim().toLowerCase();

  let filtered = allArticles.filter((a) => {
    if (statusFilter !== 'all' && a.status !== statusFilter) return false;
    if (category && category !== 'all' && a.category.toLowerCase() !== category) return false;
    if (tag && !a.tags.some((t) => t.toLowerCase() === tag)) return false;
    if (q) {
      const hay = `${a.title} ${a.slug} ${a.excerpt} ${a.category} ${a.tags.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered = filtered.sort((a, b) => {
    if (sort === 'published') {
      return (
        new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime() ||
        new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    }
    if (sort === 'scheduled') {
      const aTime = a.scheduledAt ? new Date(a.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
      const bTime = b.scheduledAt ? new Date(b.scheduledAt).getTime() : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    }
    if (sort === 'title') {
      return a.title.localeCompare(b.title);
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  const limit = Math.min(50, Math.max(1, Number(options.limit) || 20));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(totalPages, Math.max(1, Number(options.page) || 1));
  const offset = (page - 1) * limit;

  return {
    articles: filtered.slice(offset, offset + limit),
    stats,
    categories,
    tags,
    recentLogs,
    cronInfo: CRON_INFO,
    pagination: { page, limit, total, totalPages },
  };
}

export async function getAdminResourceDetail(
  supabase: SupabaseClient | null,
  articleId: string
): Promise<{
  article: ResourceArticleDTO;
  revisions: ResourceArticleRevisionDTO[];
  publicationLogs: ResourcePublicationLogDTO[];
}> {
  if (!isValidUuid(articleId)) {
    throw new ValidationError('Invalid resource article identifier.');
  }

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const article = localDevResourcesStore.getArticleById(articleId);
    if (!article) throw new NotFoundError('Resource article not found.');
    return {
      article,
      revisions: localDevResourcesStore.getRevisions(articleId),
      publicationLogs: localDevResourcesStore.getLogs(25, articleId),
    };
  }

  const [{ data: row, error }, { data: revRows }, { data: logRows }] = await Promise.all([
    supabase
      .from('resource_articles')
      .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
      .eq('id', articleId)
      .maybeSingle(),
    supabase
      .from('resource_article_revisions')
      .select('id, article_id, revision_number, title, slug, excerpt, body_html, status, change_note, editor_name, created_at')
      .eq('article_id', articleId)
      .order('revision_number', { ascending: false })
      .limit(20),
    supabase
      .from('resource_publication_logs')
      .select(CANONICAL_PUBLICATION_LOG_COLUMNS)
      .eq('article_id', articleId)
      .order('executed_at', { ascending: false })
      .limit(25),
  ]);

  if (error) {
    throw new Error(`Unable to load resource article: ${error.message}`);
  }
  if (!row) {
    throw new NotFoundError('Resource article not found.');
  }

  return {
    article: toArticleDTO(row),
    revisions: (revRows || []).map(toRevisionDTO),
    publicationLogs: (logRows || []).map(toPublicationLogDTO),
  };
}

export async function getResourceCalendar(
  supabase: SupabaseClient | null,
  rawMonth?: string
): Promise<ResourceCalendarResult> {
  const defaultMonth = getSastMonthKey(new Date());
  const month = rawMonth && /^\d{4}-\d{2}$/.test(rawMonth.trim()) ? rawMonth.trim() : defaultMonth;

  let allArticles: ResourceArticleSummaryDTO[] = [];
  let recentLogs: ResourcePublicationLogDTO[] = [];

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    allArticles = localDevResourcesStore.getAllArticles().map(toSummaryDTO);
    recentLogs = localDevResourcesStore.getLogs(100);
  } else {
    const [{ data: rows, error }, { data: logRows }] = await Promise.all([
      supabase
        .from('resource_articles')
        .select(CANONICAL_RESOURCE_SUMMARY_COLUMNS)
        .neq('status', 'archived')
        .order('updated_at', { ascending: false })
        .limit(500),
      supabase
        .from('resource_publication_logs')
        .select(CANONICAL_PUBLICATION_LOG_COLUMNS)
        .eq('status', 'failed')
        .order('executed_at', { ascending: false })
        .limit(50),
    ]);
    if (error) throw new Error(`Unable to load calendar items: ${error.message}`);
    allArticles = (rows || []).map(toSummaryDTO);
    recentLogs = (logRows || []).map(toPublicationLogDTO);
  }

  const events: ResourceCalendarResult['events'] = [];

  for (const article of allArticles) {
    if (article.status === 'scheduled' && article.scheduledAt) {
      const m = getSastMonthKey(article.scheduledAt);
      if (m === month) {
        events.push({
          id: `sched-${article.id}`,
          articleId: article.id,
          title: article.title,
          slug: article.slug,
          category: article.category,
          status: article.status,
          dateKey: getSastDateKey(article.scheduledAt),
          timestamp: article.scheduledAt,
          eventType: 'scheduled',
        });
      }
    } else if (article.status === 'published' && article.publishedAt) {
      const m = getSastMonthKey(article.publishedAt);
      if (m === month) {
        events.push({
          id: `pub-${article.id}`,
          articleId: article.id,
          title: article.title,
          slug: article.slug,
          category: article.category,
          status: article.status,
          dateKey: getSastDateKey(article.publishedAt),
          timestamp: article.publishedAt,
          eventType: 'published',
        });
      }
    }
  }

  for (const log of recentLogs) {
    if (log.status === 'failed' && log.articleId) {
      const m = getSastMonthKey(log.executedAt);
      if (m === month) {
        events.push({
          id: `fail-${log.id}`,
          articleId: log.articleId,
          title: log.articleTitle || 'Failed publication',
          slug: log.articleSlug || '',
          category: 'Cron Alert',
          status: 'scheduled',
          dateKey: getSastDateKey(log.executedAt),
          timestamp: log.executedAt,
          eventType: 'failed',
          errorMessage: log.errorMessage,
        });
      }
    }
  }

  events.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const unscheduledDrafts = allArticles
    .filter((a) => a.status === 'draft')
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  return {
    month,
    timezone: RESOURCE_TIMEZONE,
    events,
    unscheduledDrafts,
  };
}

export async function createResourceArticle(
  supabase: SupabaseClient | null,
  input: CreateResourceArticleInput,
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<ResourceArticleDTO> {
  const fields = buildValidatedArticleFields(input, true);
  const requestedStatus = input.status || 'draft';
  if (!['draft', 'scheduled', 'published'].includes(requestedStatus)) {
    throw new ValidationError('New articles can only be created as draft, scheduled, or published.');
  }

  const nowIso = new Date().toISOString();
  let scheduledAt: string | null = null;
  let publishedAt: string | null = null;

  if (requestedStatus === 'published') {
    assertPublishableContent(fields.title, fields.bodyPlain);
    publishedAt = nowIso;
  } else if (requestedStatus === 'scheduled') {
    assertPublishableContent(fields.title, fields.bodyPlain);
    scheduledAt = assertValidFutureScheduleIso(input, `"${fields.title}"`);
  }

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    if (localDevResourcesStore.getArticleBySlug(fields.slug)) {
      throw new ConflictError(`An article with slug "${fields.slug}" already exists.`);
    }
    const created: ResourceArticleDTO = {
      id: crypto.randomUUID(),
      title: fields.title,
      slug: fields.slug,
      excerpt: fields.excerpt,
      bodyHtml: fields.bodyHtml,
      featuredImageUrl: fields.featuredImageUrl,
      imageAlt: fields.imageAlt,
      authorName: fields.authorName,
      category: fields.category,
      tags: fields.tags,
      seoTitle: fields.seoTitle,
      seoDescription: fields.seoDescription,
      canonicalUrl: fields.canonicalUrl,
      status: requestedStatus,
      isFeatured: fields.isFeatured,
      scheduledAt,
      publishedAt,
      readingTimeMinutes: fields.readingTimeMinutes,
      relatedArticleIds: fields.relatedArticleIds,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    localDevResourcesStore.insertArticle(
      created,
      actor.fullName || actor.email || 'Administrator',
      input.changeNote || `Created as ${requestedStatus}`
    );
    if (requestedStatus === 'published') {
      localDevResourcesStore.addLog({
        articleId: created.id,
        articleSlug: created.slug,
        articleTitle: created.title,
        action: 'published_manual',
        triggerSource: 'admin',
        status: 'succeeded',
        scheduledFor: null,
        executedAt: nowIso,
        errorMessage: null,
      });
    } else if (requestedStatus === 'scheduled' && scheduledAt) {
      localDevResourcesStore.addLog({
        articleId: created.id,
        articleSlug: created.slug,
        articleTitle: created.title,
        action: 'scheduled',
        triggerSource: 'admin',
        status: 'succeeded',
        scheduledFor: scheduledAt,
        executedAt: nowIso,
        errorMessage: null,
      });
    }
    return created;
  }

  const { data: slugDup } = await supabase
    .from('resource_articles')
    .select('id')
    .eq('slug', fields.slug)
    .maybeSingle();
  if (slugDup) {
    throw new ConflictError(`An article with slug "${fields.slug}" already exists.`);
  }

  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
  const { data: inserted, error } = await supabase
    .from('resource_articles')
    .insert({
      title: fields.title,
      slug: fields.slug,
      excerpt: fields.excerpt,
      body_html: fields.bodyHtml,
      featured_image_url: fields.featuredImageUrl,
      image_alt: fields.imageAlt,
      author_name: fields.authorName,
      author_id: actorRecord?.id || null,
      category: fields.category,
      tags: fields.tags,
      seo_title: fields.seoTitle,
      seo_description: fields.seoDescription,
      canonical_url: fields.canonicalUrl,
      status: requestedStatus,
      is_featured: fields.isFeatured,
      scheduled_at: scheduledAt,
      published_at: publishedAt,
      reading_time_minutes: fields.readingTimeMinutes,
      related_article_ids: fields.relatedArticleIds,
      created_by: actorRecord?.userId || null,
      updated_by: actorRecord?.userId || null,
    })
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .single();

  if (error || !inserted) {
    if (error?.code === '23505') {
      throw new ConflictError(`An article with slug "${fields.slug}" already exists.`);
    }
    throw new Error(`Unable to create resource article: ${error?.message || 'Insert failed'}`);
  }

  const dto = toArticleDTO(inserted);
  await recordSupabaseRevision(supabase, dto, actor, input.changeNote || `Created as ${requestedStatus}`);

  if (requestedStatus === 'published') {
    await recordSupabasePublicationLog(supabase, {
      articleId: dto.id,
      articleSlug: dto.slug,
      articleTitle: dto.title,
      action: 'published_manual',
      triggerSource: 'admin',
      status: 'succeeded',
      actorUserId: actorRecord?.userId ?? null,
    });
  } else if (requestedStatus === 'scheduled') {
    await recordSupabasePublicationLog(supabase, {
      articleId: dto.id,
      articleSlug: dto.slug,
      articleTitle: dto.title,
      action: 'scheduled',
      triggerSource: 'admin',
      status: 'succeeded',
      scheduledFor: scheduledAt,
      actorUserId: actorRecord?.userId ?? null,
    });
  }

  await writeResourceAuditLog(
    supabase,
    actor,
    `RESOURCE_CREATED_${requestedStatus.toUpperCase()}`,
    dto.id,
    `Created resource article "${dto.title}" (${dto.slug}) as ${requestedStatus}.`,
    { status: requestedStatus, slug: dto.slug, scheduledAt },
    ipAddress
  );

  return dto;
}

export async function updateResourceArticle(
  supabase: SupabaseClient | null,
  articleId: string,
  input: UpdateResourceArticleInput,
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<ResourceArticleDTO> {
  if (!isValidUuid(articleId)) {
    throw new ValidationError('Invalid resource article identifier.');
  }

  const detail = await getAdminResourceDetail(supabase, articleId);
  const existing = detail.article;
  const fields = buildValidatedArticleFields(input, false, existing);

  if (existing.status === 'published' || existing.status === 'scheduled') {
    assertPublishableContent(fields.title, fields.bodyPlain);
  }

  const nowIso = new Date().toISOString();

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const dup = localDevResourcesStore.getArticleBySlug(fields.slug);
    if (dup && dup.id !== existing.id) {
      throw new ConflictError(`An article with slug "${fields.slug}" already exists.`);
    }
    const updated: ResourceArticleDTO = {
      ...existing,
      title: fields.title,
      slug: fields.slug,
      excerpt: fields.excerpt,
      bodyHtml: fields.bodyHtml,
      featuredImageUrl: fields.featuredImageUrl,
      imageAlt: fields.imageAlt,
      authorName: fields.authorName,
      category: fields.category,
      tags: fields.tags,
      seoTitle: fields.seoTitle,
      seoDescription: fields.seoDescription,
      canonicalUrl: fields.canonicalUrl,
      isFeatured: fields.isFeatured,
      readingTimeMinutes: fields.readingTimeMinutes,
      relatedArticleIds: fields.relatedArticleIds,
      updatedAt: nowIso,
    };
    localDevResourcesStore.updateArticle(
      updated,
      actor.fullName || actor.email || 'Administrator',
      input.changeNote || 'Updated article content'
    );
    return updated;
  }

  const { data: slugDup } = await supabase
    .from('resource_articles')
    .select('id')
    .eq('slug', fields.slug)
    .neq('id', articleId)
    .maybeSingle();
  if (slugDup) {
    throw new ConflictError(`An article with slug "${fields.slug}" already exists.`);
  }

  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
  const { data: updatedRow, error } = await supabase
    .from('resource_articles')
    .update({
      title: fields.title,
      slug: fields.slug,
      excerpt: fields.excerpt,
      body_html: fields.bodyHtml,
      featured_image_url: fields.featuredImageUrl,
      image_alt: fields.imageAlt,
      author_name: fields.authorName,
      category: fields.category,
      tags: fields.tags,
      seo_title: fields.seoTitle,
      seo_description: fields.seoDescription,
      canonical_url: fields.canonicalUrl,
      is_featured: fields.isFeatured,
      reading_time_minutes: fields.readingTimeMinutes,
      related_article_ids: fields.relatedArticleIds,
      updated_by: actorRecord?.userId || null,
      updated_at: nowIso,
    })
    .eq('id', articleId)
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .single();

  if (error || !updatedRow) {
    throw new Error(`Unable to update resource article: ${error?.message || 'Update failed'}`);
  }

  const dto = toArticleDTO(updatedRow);
  await recordSupabaseRevision(supabase, dto, actor, input.changeNote || 'Updated article content');
  await writeResourceAuditLog(
    supabase,
    actor,
    'RESOURCE_UPDATED',
    dto.id,
    `Updated resource article "${dto.title}" (${dto.slug}).`,
    { status: dto.status, slug: dto.slug },
    ipAddress
  );

  return dto;
}

export async function publishResourceArticle(
  supabase: SupabaseClient | null,
  articleId: string,
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<ResourceArticleDTO> {
  if (!isValidUuid(articleId)) throw new ValidationError('Invalid resource article identifier.');
  const { article: existing } = await getAdminResourceDetail(supabase, articleId);
  assertPublishableContent(existing.title, stripHtmlToText(existing.bodyHtml));

  const nowIso = new Date().toISOString();
  const publishedAt = existing.publishedAt || nowIso;

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const updated: ResourceArticleDTO = {
      ...existing,
      status: 'published',
      scheduledAt: null,
      publishedAt,
      updatedAt: nowIso,
    };
    localDevResourcesStore.updateArticle(
      updated,
      actor.fullName || actor.email || 'Administrator',
      'Published immediately'
    );
    localDevResourcesStore.addLog({
      articleId: updated.id,
      articleSlug: updated.slug,
      articleTitle: updated.title,
      action: 'published_manual',
      triggerSource: 'admin',
      status: 'succeeded',
      scheduledFor: existing.scheduledAt,
      executedAt: nowIso,
      errorMessage: null,
    });
    return updated;
  }

  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
  const { data: row, error } = await supabase
    .from('resource_articles')
    .update({
      status: 'published',
      scheduled_at: null,
      published_at: publishedAt,
      updated_by: actorRecord?.userId || null,
      updated_at: nowIso,
    })
    .eq('id', articleId)
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .single();

  if (error || !row) throw new Error(`Unable to publish resource article: ${error?.message || 'Update failed'}`);
  const dto = toArticleDTO(row);

  await recordSupabaseRevision(supabase, dto, actor, 'Published immediately');
  await recordSupabasePublicationLog(supabase, {
    articleId: dto.id,
    articleSlug: dto.slug,
    articleTitle: dto.title,
    action: 'published_manual',
    triggerSource: 'admin',
    status: 'succeeded',
    scheduledFor: existing.scheduledAt,
    actorUserId: actorRecord?.userId ?? null,
  });
  await writeResourceAuditLog(
    supabase,
    actor,
    'RESOURCE_PUBLISHED_MANUAL',
    dto.id,
    `Published resource article "${dto.title}" (${dto.slug}).`,
    { slug: dto.slug },
    ipAddress
  );
  return dto;
}

export async function unpublishResourceArticle(
  supabase: SupabaseClient | null,
  articleId: string,
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<ResourceArticleDTO> {
  if (!isValidUuid(articleId)) throw new ValidationError('Invalid resource article identifier.');
  const { article: existing } = await getAdminResourceDetail(supabase, articleId);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const updated: ResourceArticleDTO = {
      ...existing,
      status: 'draft',
      scheduledAt: null,
      updatedAt: nowIso,
    };
    localDevResourcesStore.updateArticle(
      updated,
      actor.fullName || actor.email || 'Administrator',
      'Moved back to draft'
    );
    localDevResourcesStore.addLog({
      articleId: updated.id,
      articleSlug: updated.slug,
      articleTitle: updated.title,
      action: 'unpublished',
      triggerSource: 'admin',
      status: 'succeeded',
      scheduledFor: existing.scheduledAt,
      executedAt: nowIso,
      errorMessage: null,
    });
    return updated;
  }

  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
  const { data: row, error } = await supabase
    .from('resource_articles')
    .update({
      status: 'draft',
      scheduled_at: null,
      updated_by: actorRecord?.userId || null,
      updated_at: nowIso,
    })
    .eq('id', articleId)
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .single();

  if (error || !row) throw new Error(`Unable to unpublish article: ${error?.message || 'Update failed'}`);
  const dto = toArticleDTO(row);

  await recordSupabaseRevision(supabase, dto, actor, 'Reverted to draft');
  await recordSupabasePublicationLog(supabase, {
    articleId: dto.id,
    articleSlug: dto.slug,
    articleTitle: dto.title,
    action: 'unpublished',
    triggerSource: 'admin',
    status: 'succeeded',
    scheduledFor: existing.scheduledAt,
    actorUserId: actorRecord?.userId ?? null,
  });
  await writeResourceAuditLog(
    supabase,
    actor,
    'RESOURCE_UNPUBLISHED',
    dto.id,
    `Moved resource article "${dto.title}" (${dto.slug}) back to draft.`,
    { slug: dto.slug },
    ipAddress
  );
  return dto;
}

export async function scheduleResourceArticle(
  supabase: SupabaseClient | null,
  articleId: string,
  scheduleInput: { scheduledAt?: string | null; scheduledDate?: string | null; scheduledTime?: string | null },
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<ResourceArticleDTO> {
  if (!isValidUuid(articleId)) throw new ValidationError('Invalid resource article identifier.');
  const { article: existing } = await getAdminResourceDetail(supabase, articleId);
  if (existing.status === 'archived') {
    throw new ConflictError('Archived articles must be restored to draft before scheduling.');
  }
  assertPublishableContent(existing.title, stripHtmlToText(existing.bodyHtml));

  const scheduledAtIso = assertValidFutureScheduleIso(scheduleInput, `"${existing.title}"`);
  const nowIso = new Date().toISOString();
  const isReschedule = existing.status === 'scheduled';

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const updated: ResourceArticleDTO = {
      ...existing,
      status: 'scheduled',
      scheduledAt: scheduledAtIso,
      publishedAt: null,
      updatedAt: nowIso,
    };
    localDevResourcesStore.updateArticle(
      updated,
      actor.fullName || actor.email || 'Administrator',
      isReschedule ? 'Rescheduled publication' : 'Scheduled publication'
    );
    localDevResourcesStore.addLog({
      articleId: updated.id,
      articleSlug: updated.slug,
      articleTitle: updated.title,
      action: isReschedule ? 'rescheduled' : 'scheduled',
      triggerSource: 'admin',
      status: 'succeeded',
      scheduledFor: scheduledAtIso,
      executedAt: nowIso,
      errorMessage: null,
    });
    return updated;
  }

  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
  const { data: row, error } = await supabase
    .from('resource_articles')
    .update({
      status: 'scheduled',
      scheduled_at: scheduledAtIso,
      published_at: null,
      updated_by: actorRecord?.userId || null,
      updated_at: nowIso,
    })
    .eq('id', articleId)
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .single();

  if (error || !row) throw new Error(`Unable to schedule article: ${error?.message || 'Update failed'}`);
  const dto = toArticleDTO(row);

  await recordSupabasePublicationLog(supabase, {
    articleId: dto.id,
    articleSlug: dto.slug,
    articleTitle: dto.title,
    action: isReschedule ? 'rescheduled' : 'scheduled',
    triggerSource: 'admin',
    status: 'succeeded',
    scheduledFor: scheduledAtIso,
    actorUserId: actorRecord?.userId ?? null,
  });
  await writeResourceAuditLog(
    supabase,
    actor,
    isReschedule ? 'RESOURCE_RESCHEDULED' : 'RESOURCE_SCHEDULED',
    dto.id,
    `${isReschedule ? 'Rescheduled' : 'Scheduled'} "${dto.title}" (${dto.slug}) for ${scheduledAtIso}.`,
    { scheduledAt: scheduledAtIso },
    ipAddress
  );
  return dto;
}

export async function cancelResourceSchedule(
  supabase: SupabaseClient | null,
  articleId: string,
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<ResourceArticleDTO> {
  if (!isValidUuid(articleId)) throw new ValidationError('Invalid resource article identifier.');
  const { article: existing } = await getAdminResourceDetail(supabase, articleId);
  if (existing.status !== 'scheduled') {
    throw new ConflictError('Only scheduled articles can have their schedule cancelled.');
  }

  const nowIso = new Date().toISOString();

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const updated: ResourceArticleDTO = {
      ...existing,
      status: 'draft',
      scheduledAt: null,
      updatedAt: nowIso,
    };
    localDevResourcesStore.updateArticle(
      updated,
      actor.fullName || actor.email || 'Administrator',
      'Cancelled schedule (returned to draft)'
    );
    localDevResourcesStore.addLog({
      articleId: updated.id,
      articleSlug: updated.slug,
      articleTitle: updated.title,
      action: 'schedule_cancelled',
      triggerSource: 'admin',
      status: 'succeeded',
      scheduledFor: existing.scheduledAt,
      executedAt: nowIso,
      errorMessage: null,
    });
    return updated;
  }

  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
  const { data: row, error } = await supabase
    .from('resource_articles')
    .update({
      status: 'draft',
      scheduled_at: null,
      updated_by: actorRecord?.userId || null,
      updated_at: nowIso,
    })
    .eq('id', articleId)
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .single();

  if (error || !row) throw new Error(`Unable to cancel schedule: ${error?.message || 'Update failed'}`);
  const dto = toArticleDTO(row);

  await recordSupabasePublicationLog(supabase, {
    articleId: dto.id,
    articleSlug: dto.slug,
    articleTitle: dto.title,
    action: 'schedule_cancelled',
    triggerSource: 'admin',
    status: 'succeeded',
    scheduledFor: existing.scheduledAt,
    actorUserId: actorRecord?.userId ?? null,
  });
  await writeResourceAuditLog(
    supabase,
    actor,
    'RESOURCE_SCHEDULE_CANCELLED',
    dto.id,
    `Cancelled scheduled publication for "${dto.title}" (${dto.slug}).`,
    { previousScheduledAt: existing.scheduledAt },
    ipAddress
  );
  return dto;
}

export async function bulkScheduleResourceArticles(
  supabase: SupabaseClient | null,
  items: BulkScheduleItemInput[],
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<{ updatedCount: number; articles: ResourceArticleDTO[] }> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ValidationError('Select at least one article to bulk schedule.');
  }
  if (items.length > 50) {
    throw new ValidationError('Bulk scheduling is limited to 50 articles per batch.');
  }

  const seenIds = new Set<string>();
  const normalizedItems: Array<{ articleId: string; scheduledAtIso: string }> = [];

  for (const item of items) {
    const id = typeof item?.articleId === 'string' ? item.articleId.trim() : '';
    if (!isValidUuid(id)) {
      throw new ValidationError('Each bulk schedule item must reference a valid article UUID.');
    }
    if (seenIds.has(id)) {
      throw new ValidationError(`Duplicate article ID "${id}" detected in bulk schedule payload.`);
    }
    seenIds.add(id);

    const { article } = await getAdminResourceDetail(supabase, id);
    if (article.status === 'archived') {
      throw new ConflictError(`Archived article "${article.title}" cannot be scheduled until restored.`);
    }
    assertPublishableContent(article.title, stripHtmlToText(article.bodyHtml));

    const scheduledAtIso = assertValidFutureScheduleIso(item, `"${article.title}"`);
    normalizedItems.push({ articleId: id, scheduledAtIso });
  }

  const results: ResourceArticleDTO[] = [];
  for (const entry of normalizedItems) {
    const updated = await scheduleResourceArticle(
      supabase,
      entry.articleId,
      { scheduledAt: entry.scheduledAtIso },
      actor,
      ipAddress
    );
    results.push(updated);
  }

  return { updatedCount: results.length, articles: results };
}

export async function archiveResourceArticle(
  supabase: SupabaseClient | null,
  articleId: string,
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<ResourceArticleDTO> {
  if (!isValidUuid(articleId)) throw new ValidationError('Invalid resource article identifier.');
  const { article: existing } = await getAdminResourceDetail(supabase, articleId);
  const nowIso = new Date().toISOString();

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const updated: ResourceArticleDTO = {
      ...existing,
      status: 'archived',
      scheduledAt: null,
      updatedAt: nowIso,
    };
    localDevResourcesStore.updateArticle(
      updated,
      actor.fullName || actor.email || 'Administrator',
      'Archived article'
    );
    localDevResourcesStore.addLog({
      articleId: updated.id,
      articleSlug: updated.slug,
      articleTitle: updated.title,
      action: 'archived',
      triggerSource: 'admin',
      status: 'succeeded',
      scheduledFor: existing.scheduledAt,
      executedAt: nowIso,
      errorMessage: null,
    });
    return updated;
  }

  const actorRecord = await resolveSafeActorAdminRecord(supabase, actor);
  const { data: row, error } = await supabase
    .from('resource_articles')
    .update({
      status: 'archived',
      scheduled_at: null,
      updated_by: actorRecord?.userId || null,
      updated_at: nowIso,
    })
    .eq('id', articleId)
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .single();

  if (error || !row) throw new Error(`Unable to archive article: ${error?.message || 'Update failed'}`);
  const dto = toArticleDTO(row);

  await recordSupabasePublicationLog(supabase, {
    articleId: dto.id,
    articleSlug: dto.slug,
    articleTitle: dto.title,
    action: 'archived',
    triggerSource: 'admin',
    status: 'succeeded',
    scheduledFor: existing.scheduledAt,
    actorUserId: actorRecord?.userId ?? null,
  });
  await writeResourceAuditLog(
    supabase,
    actor,
    'RESOURCE_ARCHIVED',
    dto.id,
    `Archived resource article "${dto.title}" (${dto.slug}).`,
    { slug: dto.slug },
    ipAddress
  );
  return dto;
}

export async function deleteResourceArticle(
  supabase: SupabaseClient | null,
  articleId: string,
  actor: ResourceAdminActor,
  ipAddress?: string
): Promise<{ deletedId: string }> {
  if (!isValidUuid(articleId)) throw new ValidationError('Invalid resource article identifier.');
  const { article: existing } = await getAdminResourceDetail(supabase, articleId);

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    localDevResourcesStore.deleteArticle(articleId);
    return { deletedId: articleId };
  }

  const { error } = await supabase.from('resource_articles').delete().eq('id', articleId);
  if (error) {
    throw new Error(`Unable to delete resource article: ${error.message}`);
  }

  await writeResourceAuditLog(
    supabase,
    actor,
    'RESOURCE_DELETED',
    articleId,
    `Deleted resource article "${existing.title}" (${existing.slug}).`,
    { slug: existing.slug, previousStatus: existing.status },
    ipAddress
  );
  return { deletedId: articleId };
}

// =========================================================================
// Automated Daily Scheduled Publishing Worker (Duplicate-Safe & Idempotent)
// =========================================================================

export async function publishDueScheduledArticles(
  supabase: SupabaseClient | null,
  now: Date = new Date()
): Promise<CronPublishResult> {
  const nowIso = now.toISOString();
  const result: CronPublishResult = {
    checkedCount: 0,
    publishedCount: 0,
    skippedCount: 0,
    failedCount: 0,
    publishedSlugs: [],
    failures: [],
  };

  if (!supabase) {
    ensureNonProdStoreAllowed(supabase);
    const due = localDevResourcesStore
      .getAllArticles()
      .filter((a) => a.status === 'scheduled' && a.scheduledAt && new Date(a.scheduledAt).getTime() <= now.getTime())
      .sort((a, b) => new Date(a.scheduledAt || 0).getTime() - new Date(b.scheduledAt || 0).getTime());

    result.checkedCount = due.length;
    for (const candidate of due) {
      const updated: ResourceArticleDTO = {
        ...candidate,
        status: 'published',
        publishedAt: nowIso,
        scheduledAt: null,
        updatedAt: nowIso,
      };
      localDevResourcesStore.updateArticle(updated, 'Daily Operations Cron', 'Auto-published by scheduled cron');
      localDevResourcesStore.addLog({
        articleId: updated.id,
        articleSlug: updated.slug,
        articleTitle: updated.title,
        action: 'published_cron',
        triggerSource: 'cron',
        status: 'succeeded',
        scheduledFor: candidate.scheduledAt,
        executedAt: nowIso,
        errorMessage: null,
      });
      result.publishedCount += 1;
      result.publishedSlugs.push(updated.slug);
    }
    return result;
  }

  const { data: candidates, error: fetchError } = await supabase
    .from('resource_articles')
    .select(CANONICAL_RESOURCE_ARTICLE_COLUMNS)
    .eq('status', 'scheduled')
    .not('scheduled_at', 'is', null)
    .lte('scheduled_at', nowIso)
    .order('scheduled_at', { ascending: true })
    .limit(50);

  if (fetchError) {
    throw new Error(`Scheduled resource query failed: ${fetchError.message}`);
  }

  const rows = candidates || [];
  result.checkedCount = rows.length;

  for (const row of rows) {
    try {
      const plain = stripHtmlToText(String(row.body_html || ''));
      if (plain.length < 40) {
        const msg = 'Article body is too short to auto-publish safely.';
        result.failedCount += 1;
        result.failures.push({ articleId: row.id, slug: row.slug, error: msg });
        try {
          await recordSupabasePublicationLog(supabase, {
            articleId: row.id,
            articleSlug: row.slug,
            articleTitle: row.title,
            action: 'cron_failed',
            triggerSource: 'cron',
            status: 'failed',
            scheduledFor: row.scheduled_at,
            errorMessage: msg,
          });
        } catch {
          // Best-effort failure log
        }
        continue;
      }

      // Atomic optimistic conditional update prevents duplicate publish on overlapping runs
      const { data: publishedRow, error: updateErr } = await supabase
        .from('resource_articles')
        .update({
          status: 'published',
          published_at: nowIso,
          scheduled_at: null,
          updated_at: nowIso,
        })
        .eq('id', row.id)
        .eq('status', 'scheduled')
        .lte('scheduled_at', nowIso)
        .select(CANONICAL_RESOURCE_SUMMARY_COLUMNS)
        .maybeSingle();

      if (updateErr) {
        result.failedCount += 1;
        result.failures.push({ articleId: row.id, slug: row.slug, error: updateErr.message });
        try {
          await recordSupabasePublicationLog(supabase, {
            articleId: row.id,
            articleSlug: row.slug,
            articleTitle: row.title,
            action: 'cron_failed',
            triggerSource: 'cron',
            status: 'failed',
            scheduledFor: row.scheduled_at,
            errorMessage: updateErr.message,
          });
        } catch {
          // Best-effort failure log
        }
        continue;
      }

      if (!publishedRow) {
        result.skippedCount += 1;
        continue;
      }

      try {
        await recordSupabasePublicationLog(supabase, {
          articleId: publishedRow.id,
          articleSlug: publishedRow.slug,
          articleTitle: publishedRow.title,
          action: 'published_cron',
          triggerSource: 'cron',
          status: 'succeeded',
          scheduledFor: row.scheduled_at,
        });
      } catch (logErr: any) {
        console.warn('[ResourcesCMS] Non-fatal cron publication log notice:', logErr?.message || logErr);
      }

      await writeResourceAuditLog(
        supabase,
        { fullName: 'AVIO Daily Cron' },
        'RESOURCE_PUBLISHED_CRON',
        publishedRow.id,
        `Auto-published scheduled resource "${publishedRow.title}" (${publishedRow.slug}).`,
        { scheduledFor: row.scheduled_at, executedAt: nowIso }
      );

      result.publishedCount += 1;
      result.publishedSlugs.push(String(publishedRow.slug));
    } catch (itemErr: any) {
      const msg = itemErr?.message || 'Unexpected scheduled publish failure';
      result.failedCount += 1;
      result.failures.push({ articleId: row.id, slug: row.slug, error: msg });
      try {
        await recordSupabasePublicationLog(supabase, {
          articleId: row.id,
          articleSlug: row.slug,
          articleTitle: row.title,
          action: 'cron_failed',
          triggerSource: 'cron',
          status: 'failed',
          scheduledFor: row.scheduled_at,
          errorMessage: msg,
        });
      } catch {
        // Best-effort failure log
      }
    }
  }

  return result;
}

// =========================================================================
// Dynamic XML Sitemap & Robots.txt Generation
// =========================================================================

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function generateSitemapXml(
  supabase: SupabaseClient | null,
  baseOrigin: string
): Promise<string> {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  const staticRoutes: Array<{ path: string; changefreq: string; priority: string }> = [
    { path: '/', changefreq: 'weekly', priority: '1.0' },
    { path: '/website-design', changefreq: 'monthly', priority: '0.9' },
    { path: '/managed-hosting', changefreq: 'monthly', priority: '0.9' },
    { path: '/work', changefreq: 'monthly', priority: '0.8' },
    { path: '/resources', changefreq: 'daily', priority: '0.9' },
    { path: '/contact', changefreq: 'monthly', priority: '0.8' },
    { path: '/affiliates', changefreq: 'monthly', priority: '0.6' },
    { path: '/privacy-policy', changefreq: 'yearly', priority: '0.3' },
    { path: '/terms', changefreq: 'yearly', priority: '0.3' },
  ];

  let publishedArticles: ResourceArticleSummaryDTO[] = [];
  try {
    const publicList = await listPublicResources(supabase, { limit: 24, page: 1 });
    publishedArticles = publicList.articles;
    // Fetch remaining pages if > 24 published articles exist
    if (publicList.pagination.totalPages > 1) {
      for (let p = 2; p <= publicList.pagination.totalPages; p++) {
        const next = await listPublicResources(supabase, { limit: 24, page: p });
        publishedArticles.push(...next.articles);
      }
    }
  } catch (err) {
    if (supabase && process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
      try {
        const devList = await listPublicResources(null, { limit: 100, page: 1 });
        publishedArticles = devList.articles;
      } catch {
        // Leave static sitemap entries if fallback also unavailable
      }
    } else {
      console.warn('[Sitemap] Falling back to static sitemap entries:', (err as any)?.message || err);
    }
  }

  const urls: string[] = [];
  for (const route of staticRoutes) {
    urls.push(
      `  <url>\n` +
        `    <loc>${escapeXml(`${cleanOrigin}${route.path}`)}</loc>\n` +
        `    <changefreq>${route.changefreq}</changefreq>\n` +
        `    <priority>${route.priority}</priority>\n` +
        `  </url>`
    );
  }

  const nowMs = Date.now();
  for (const article of publishedArticles) {
    if (!isPubliclyVisibleArticle(article, nowMs)) continue;
    const lastmod = (article.updatedAt || article.publishedAt || '').split('T')[0];
    urls.push(
      `  <url>\n` +
        `    <loc>${escapeXml(`${cleanOrigin}/resources/${article.slug}`)}</loc>\n` +
        (lastmod ? `    <lastmod>${escapeXml(lastmod)}</lastmod>\n` : '') +
        `    <changefreq>monthly</changefreq>\n` +
        `    <priority>0.8</priority>\n` +
        `  </url>`
    );
  }

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${urls.join('\n')}\n` +
    `</urlset>\n`
  );
}

export function generateRobotsTxt(baseOrigin: string): string {
  const cleanOrigin = baseOrigin.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /portal',
    'Disallow: /affiliate/',
    'Disallow: /checkout',
    'Disallow: /login',
    'Disallow: /reset-password',
    'Disallow: /select-portal',
    'Disallow: /access-denied',
    'Disallow: /pending-activation',
    'Disallow: /affiliate-activate',
    'Disallow: /api/',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}
