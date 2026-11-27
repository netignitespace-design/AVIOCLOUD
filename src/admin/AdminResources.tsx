import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePortalAuth } from '../context/PortalAuthContext';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorBanner,
  MetricCard,
  Modal,
  NoticeBanner,
  SearchInput,
  Select,
  SkeletonCard,
  Tabs,
} from '../components/portal-ui';
import {
  formatSastDateTime,
  ResourceArticleSummaryDTO,
  ResourcePublicationLogDTO,
  sanitizeResourceHtml,
} from '../../shared/resources';
import {
  AdminResourcesListResponse,
  archiveAdminResource,
  cancelAdminResourceSchedule,
  deleteAdminResource,
  fetchAdminResourceDetail,
  fetchAdminResources,
  publishAdminResource,
  runDueScheduledCheck,
  unpublishAdminResource,
} from './resources/resourcesApi';
import { ArticleEditorView } from './resources/ArticleEditorView';
import { EditorialCalendarView } from './resources/EditorialCalendarView';
import { BulkScheduleModal } from './resources/BulkScheduleModal';
import {
  Archive,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  History,
  Play,
  Plus,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';

type WorkspaceTab = 'articles' | 'calendar' | 'logs';
type StatusTab = 'all' | 'published' | 'scheduled' | 'draft' | 'archived';

export function AdminResources() {
  const { token } = usePortalAuth();

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('articles');
  const [statusTab, setStatusTab] = useState<StatusTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updated');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bannerNotice, setBannerNotice] = useState('');
  const [data, setData] = useState<AdminResourcesListResponse | null>(null);

  // Editor state (null = list/calendar mode; 'new' or article UUID = editor mode)
  const [editingTarget, setEditingTarget] = useState<string | null>(null);

  // Multi-select & bulk scheduling
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  // Preview modal (safe preview inside admin portal without making drafts public)
  const [previewArticleId, setPreviewArticleId] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPayload, setPreviewPayload] = useState<{
    title: string;
    category: string;
    status: string;
    excerpt: string;
    bodyHtml: string;
    featuredImageUrl: string | null;
    imageAlt: string;
    readingTimeMinutes: number;
  } | null>(null);

  // Delete / Cron run confirmation & action states
  const [deleteTarget, setDeleteTarget] = useState<ResourceArticleSummaryDTO | null>(null);
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [cronRunning, setCronRunning] = useState(false);

  const loadResources = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetchAdminResources(token, {
        status: statusTab,
        q: searchQuery,
        category: categoryFilter,
        sort: sortBy,
        page,
        limit: 20,
      });
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load resources dashboard.');
    } finally {
      setLoading(false);
    }
  }, [token, statusTab, searchQuery, categoryFilter, sortBy, page]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  const articles = data?.articles || [];
  const stats = data?.stats;

  const selectableArticles = useMemo(
    () => articles.filter((a) => a.status !== 'archived'),
    [articles]
  );

  const selectedArticles = useMemo(
    () => articles.filter((a) => selectedIds.includes(a.id) && a.status !== 'archived'),
    [articles, selectedIds]
  );

  const allSelectableChecked =
    selectableArticles.length > 0 &&
    selectableArticles.every((a) => selectedIds.includes(a.id));

  const toggleSelectAll = () => {
    if (allSelectableChecked) {
      setSelectedIds([]);
    } else {
      setSelectedIds(selectableArticles.map((a) => a.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openPreview = async (id: string) => {
    if (!token) return;
    setPreviewArticleId(id);
    setPreviewLoading(true);
    setPreviewPayload(null);
    try {
      const detail = await fetchAdminResourceDetail(token, id);
      setPreviewPayload({
        title: detail.article.title,
        category: detail.article.category,
        status: detail.article.status,
        excerpt: detail.article.excerpt,
        bodyHtml: sanitizeResourceHtml(detail.article.bodyHtml),
        featuredImageUrl: detail.article.featuredImageUrl,
        imageAlt: detail.article.imageAlt,
        readingTimeMinutes: detail.article.readingTimeMinutes,
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to load preview.');
      setPreviewArticleId(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleQuickAction = async (
    article: ResourceArticleSummaryDTO,
    action: 'publish' | 'unpublish' | 'cancel-schedule' | 'archive'
  ) => {
    if (!token) return;
    setRowBusyId(article.id);
    setError('');
    setBannerNotice('');
    try {
      if (action === 'publish') {
        await publishAdminResource(token, article.id);
        setBannerNotice(`Published "${article.title}" live.`);
      } else if (action === 'unpublish') {
        await unpublishAdminResource(token, article.id);
        setBannerNotice(`Moved "${article.title}" back to drafts.`);
      } else if (action === 'cancel-schedule') {
        await cancelAdminResourceSchedule(token, article.id);
        setBannerNotice(`Cancelled schedule for "${article.title}".`);
      } else {
        await archiveAdminResource(token, article.id);
        setBannerNotice(`Archived "${article.title}".`);
      }
      setSelectedIds((prev) => prev.filter((id) => id !== article.id));
      await loadResources();
    } catch (err: any) {
      setError(err?.message || 'Action failed.');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!token || !deleteTarget) return;
    setRowBusyId(deleteTarget.id);
    setError('');
    try {
      await deleteAdminResource(token, deleteTarget.id);
      setBannerNotice(`Deleted "${deleteTarget.title}".`);
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      await loadResources();
    } catch (err: any) {
      setError(err?.message || 'Unable to delete article.');
    } finally {
      setRowBusyId(null);
    }
  };

  const handleManualCronCheck = async () => {
    if (!token) return;
    setCronRunning(true);
    setError('');
    setBannerNotice('');
    try {
      const res = await runDueScheduledCheck(token);
      setBannerNotice(
        `Scheduled queue check complete: checked ${res.checkedCount}, published ${res.publishedCount}, failed ${res.failedCount}.`
      );
      await loadResources();
    } catch (err: any) {
      setError(err?.message || 'Scheduled publication check failed.');
    } finally {
      setCronRunning(false);
    }
  };

  // Full Editorial Workspace Mode
  if (editingTarget !== null && token) {
    return (
      <ArticleEditorView
        token={token}
        articleId={editingTarget === 'new' ? null : editingTarget}
        allArticles={articles}
        onBack={() => {
          setEditingTarget(null);
          void loadResources();
        }}
        onSaved={(_saved, msg) => {
          setBannerNotice(msg);
          void loadResources();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Truthful Overview Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <MetricCard
          label="Total Articles"
          value={stats ? stats.total : '—'}
          icon={<FileText className="w-4 h-4" />}
        />
        <MetricCard
          label="Published Live"
          value={stats ? stats.published : '—'}
          tone="success"
          icon={<CheckCircle2 className="w-4 h-4" />}
        />
        <MetricCard
          label="Scheduled"
          value={stats ? stats.scheduled : '—'}
          tone="accent"
          hint={stats ? `${stats.upcomingNext7Days} in next 7d` : undefined}
          icon={<CalendarClock className="w-4 h-4" />}
        />
        <MetricCard
          label="Drafts"
          value={stats ? stats.draft : '—'}
          icon={<Edit3 className="w-4 h-4" />}
        />
        <MetricCard
          label="Updated (7d)"
          value={stats ? stats.recentlyUpdated : '—'}
          icon={<Clock className="w-4 h-4" />}
        />
      </div>

      {/* Honest Daily Cron Disclosure */}
      <NoticeBanner
        tone="info"
        title="Automated Scheduled Publishing (08:00 SAST / 06:00 UTC Daily)"
        message={
          data?.cronInfo?.note ||
          'Scheduled posts are automatically published once daily at 08:00 SAST (06:00 UTC) via the AVIO CLOUD daily operations cron. You can publish any article immediately at any time.'
        }
        action={
          <Button
            variant="secondary"
            size="sm"
            isLoading={cronRunning}
            leftIcon={<Play className="w-3.5 h-3.5" />}
            onClick={() => void handleManualCronCheck()}
          >
            Run Due Queue Now
          </Button>
        }
      />

      {error && <ErrorBanner message={error} onRetry={() => void loadResources()} />}
      {bannerNotice && (
        <NoticeBanner tone="success" title="Resources Updated" message={bannerNotice} onDismiss={() => setBannerNotice('')} />
      )}

      {/* Primary Workspace Navigation & New Article CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Tabs<WorkspaceTab>
          variant="underline"
          value={workspaceTab}
          onChange={setWorkspaceTab}
          items={[
            { id: 'articles', label: 'Articles', count: stats?.total, icon: <FileText className="w-3.5 h-3.5" /> },
            { id: 'calendar', label: 'Editorial Calendar', count: stats?.scheduled, icon: <Calendar className="w-3.5 h-3.5" /> },
            { id: 'logs', label: 'Publication Logs', count: data?.recentLogs?.length, icon: <History className="w-3.5 h-3.5" /> },
          ]}
        />

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<ExternalLink className="w-3.5 h-3.5" />}
            onClick={() => {
              window.history.pushState({}, '', '/resources');
              window.dispatchEvent(new PopStateEvent('popstate'));
            }}
          >
            View Public Hub
          </Button>
          <Button
            variant="primary"
            size="md"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setEditingTarget('new')}
          >
            New Article
          </Button>
        </div>
      </div>

      {/* Tab 1: Articles Manager */}
      {workspaceTab === 'articles' && (
        <div className="flex flex-col gap-4">
          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <Tabs<StatusTab>
                variant="segmented"
                value={statusTab}
                onChange={(next) => {
                  setStatusTab(next);
                  setPage(1);
                  setSelectedIds([]);
                }}
                items={[
                  { id: 'all', label: 'All', count: stats?.total },
                  { id: 'published', label: 'Published', count: stats?.published },
                  { id: 'scheduled', label: 'Scheduled', count: stats?.scheduled },
                  { id: 'draft', label: 'Drafts', count: stats?.draft },
                  { id: 'archived', label: 'Archived', count: stats?.archived },
                ]}
              />

              <div className="flex flex-wrap items-center gap-2">
                <SearchInput
                  value={searchQuery}
                  onChange={(val) => {
                    setSearchQuery(val);
                    setPage(1);
                  }}
                  placeholder="Search title, slug, tag..."
                  className="w-full sm:w-56"
                />
                <Select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setCategoryFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-44"
                >
                  <option value="all">All Categories</option>
                  {(data?.categories || []).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </Select>
                <Select
                  aria-label="Sort articles"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="w-full sm:w-40"
                >
                  <option value="updated">Recently Updated</option>
                  <option value="published">Published Date</option>
                  <option value="scheduled">Scheduled Date</option>
                  <option value="title">Title (A–Z)</option>
                </Select>
              </div>
            </div>

            {/* Bulk Action Bar */}
            {selectedArticles.length > 0 && (
              <div className="p-3 rounded-xl border border-[var(--portal-accent)]/40 bg-[var(--portal-accent-soft)] flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--portal-text)]">
                  <Badge tone="accent">{selectedArticles.length} selected</Badge>
                  <span>Assign individual SAST publication dates across your selection.</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
                    Clear Selection
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
                    onClick={() => setBulkModalOpen(true)}
                  >
                    Bulk Schedule ({selectedArticles.length})
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {loading ? (
            <div className="flex flex-col gap-3">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : articles.length === 0 ? (
            <EmptyState
              icon={<FileText className="w-5 h-5" />}
              title="No matching articles"
              description="Adjust your search or status filters, or draft a new business resource guide."
              action={
                <Button variant="primary" size="md" onClick={() => setEditingTarget('new')}>
                  Create Article
                </Button>
              }
            />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] flex items-center justify-between text-xs text-[var(--portal-text-secondary)]">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium">
                  <input
                    type="checkbox"
                    checked={allSelectableChecked}
                    onChange={toggleSelectAll}
                  />
                  <span>Select all schedulable on page</span>
                </label>
                <span className="font-mono text-[11px] tabular-nums">
                  {data?.pagination.total || articles.length} articles
                </span>
              </div>

              <div className="divide-y divide-[var(--portal-border)]">
                {articles.map((article) => {
                  const isBusy = rowBusyId === article.id;
                  const isSelected = selectedIds.includes(article.id);
                  const canSelect = article.status !== 'archived';

                  return (
                    <div
                      key={article.id}
                      className="p-4 hover:bg-[var(--portal-surface-hover)]/45 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          disabled={!canSelect}
                          checked={isSelected}
                          onChange={() => toggleSelectOne(article.id)}
                          aria-label={`Select ${article.title}`}
                          className="mt-1 shrink-0 disabled:opacity-35"
                        />

                        <div className="min-w-0 flex-1 flex flex-col gap-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => setEditingTarget(article.id)}
                              className="text-sm font-semibold text-[var(--portal-text)] hover:text-[var(--portal-accent)] text-left cursor-pointer transition-colors"
                            >
                              {article.title}
                            </button>
                            <Badge
                              tone={
                                article.status === 'published'
                                  ? 'success'
                                  : article.status === 'scheduled'
                                  ? 'accent'
                                  : article.status === 'archived'
                                  ? 'warning'
                                  : 'neutral'
                              }
                              size="sm"
                            >
                              {article.status}
                            </Badge>
                            {article.isFeatured && (
                              <Badge tone="info" size="sm">
                                Featured
                              </Badge>
                            )}
                          </div>

                          <p className="text-xs text-[var(--portal-text-secondary)] line-clamp-1">
                            {article.excerpt || 'No summary excerpt added yet.'}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[var(--portal-text-muted)] tabular-nums">
                            <span>/resources/{article.slug}</span>
                            <span>·</span>
                            <span>{article.category}</span>
                            <span>·</span>
                            <span>{article.readingTimeMinutes} min read</span>
                            {article.status === 'scheduled' && article.scheduledAt && (
                              <>
                                <span>·</span>
                                <span className="text-sky-600 dark:text-sky-400">
                                  Scheduled: {formatSastDateTime(article.scheduledAt)}
                                </span>
                              </>
                            )}
                            {article.status === 'published' && article.publishedAt && (
                              <>
                                <span>·</span>
                                <span>Published: {formatSastDateTime(article.publishedAt)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button
                          variant="secondary"
                          size="sm"
                          leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                          onClick={() => setEditingTarget(article.id)}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<Eye className="w-3.5 h-3.5" />}
                          onClick={() => void openPreview(article.id)}
                        >
                          Preview
                        </Button>
                        {article.status !== 'published' && article.status !== 'archived' && (
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={isBusy}
                            leftIcon={<Send className="w-3.5 h-3.5" />}
                            onClick={() => void handleQuickAction(article, 'publish')}
                          >
                            Publish
                          </Button>
                        )}
                        {article.status === 'scheduled' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            leftIcon={<XCircle className="w-3.5 h-3.5" />}
                            onClick={() => void handleQuickAction(article, 'cancel-schedule')}
                          >
                            Cancel
                          </Button>
                        )}
                        {article.status === 'published' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => void handleQuickAction(article, 'unpublish')}
                          >
                            Unpublish
                          </Button>
                        )}
                        {article.status !== 'archived' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isBusy}
                            aria-label={`Archive ${article.title}`}
                            onClick={() => void handleQuickAction(article, 'archive')}
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          aria-label={`Delete ${article.title}`}
                          onClick={() => setDeleteTarget(article)}
                          className="text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Tab 2: Editorial Calendar */}
      {workspaceTab === 'calendar' && token && (
        <EditorialCalendarView
          token={token}
          onEditArticle={(id) => setEditingTarget(id)}
          onRefreshDashboard={() => void loadResources()}
        />
      )}

      {/* Tab 3: Publication & Cron Logs */}
      {workspaceTab === 'logs' && (
        <Card padding="none" className="overflow-hidden">
          {(!data?.recentLogs || data.recentLogs.length === 0) ? (
            <EmptyState
              icon={<History className="w-5 h-5" />}
              title="No publication activity yet"
              description="Manual publications, scheduled runs, cancellations, and cron outcomes appear here."
            />
          ) : (
            <div className="divide-y divide-[var(--portal-border)]">
              {data.recentLogs.map((log: ResourcePublicationLogDTO) => (
                <div
                  key={log.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-col gap-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        tone={
                          log.status === 'failed'
                            ? 'danger'
                            : log.status === 'skipped'
                            ? 'warning'
                            : 'success'
                        }
                        size="sm"
                      >
                        {log.action}
                      </Badge>
                      <span className="font-semibold text-[var(--portal-text)] truncate">
                        {log.articleTitle || log.articleSlug || 'Article event'}
                      </span>
                      <span className="text-[11px] font-mono text-[var(--portal-text-muted)]">
                        via {log.triggerSource}
                      </span>
                    </div>
                    {log.errorMessage && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400">
                        {log.errorMessage}
                      </p>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[var(--portal-text-muted)] shrink-0 tabular-nums">
                    {formatSastDateTime(log.executedAt)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Bulk Scheduling Modal */}
      {token && (
        <BulkScheduleModal
          open={bulkModalOpen}
          onClose={() => setBulkModalOpen(false)}
          token={token}
          selectedArticles={selectedArticles}
          onScheduled={(msg) => {
            setBannerNotice(msg);
            setSelectedIds([]);
            void loadResources();
          }}
        />
      )}

      {/* Safe In-Portal Article Preview Modal */}
      <Modal
        open={Boolean(previewArticleId)}
        onClose={() => setPreviewArticleId(null)}
        title={previewPayload?.title || 'Article Preview'}
        description={
          previewPayload
            ? `${previewPayload.category} · ${previewPayload.status.toUpperCase()} · ${previewPayload.readingTimeMinutes} min read`
            : 'Loading sanitized editorial preview...'
        }
        size="xl"
        footer={
          previewArticleId && (
            <>
              <Button variant="secondary" onClick={() => setPreviewArticleId(null)}>
                Close Preview
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  const id = previewArticleId;
                  setPreviewArticleId(null);
                  setEditingTarget(id);
                }}
              >
                Open in Editor
              </Button>
            </>
          )
        }
      >
        {previewLoading || !previewPayload ? (
          <SkeletonCard />
        ) : (
          <div className="flex flex-col gap-4">
            {previewPayload.status !== 'published' && (
              <NoticeBanner
                tone="warning"
                message={
                  <>
                    This article is currently <strong>{previewPayload.status}</strong> and is hidden from public visitors and search engines.
                  </>
                }
              />
            )}
            {previewPayload.featuredImageUrl && (
              <img
                src={previewPayload.featuredImageUrl}
                alt={previewPayload.imageAlt || previewPayload.title}
                className="w-full max-h-80 object-cover rounded-xl border border-[var(--portal-border)]"
                referrerPolicy="no-referrer"
              />
            )}
            {previewPayload.excerpt && (
              <p className="text-sm text-[var(--portal-text-secondary)] leading-relaxed">
                {previewPayload.excerpt}
              </p>
            )}
            <div
              className="avio-article-prose text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: previewPayload.bodyHtml }}
            />
          </div>
        )}
      </Modal>

      {/* Permanent Delete Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Permanently delete article?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" and its revision snapshots will be permanently deleted. Use Archive instead if you want to retain history.`
            : undefined
        }
        confirmLabel="Delete Permanently"
        confirmTone="danger"
        isConfirming={Boolean(deleteTarget && rowBusyId === deleteTarget.id)}
      />
    </div>
  );
}
