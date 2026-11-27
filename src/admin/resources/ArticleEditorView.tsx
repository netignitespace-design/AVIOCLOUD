import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  ErrorBanner,
  Field,
  Input,
  Modal,
  NoticeBanner,
  Select,
  SkeletonCard,
  Textarea,
} from '../../components/portal-ui';
import {
  calculateReadingTimeMinutes,
  describeCronPublishWindow,
  formatSastDateTime,
  getSastDateKey,
  parseResourceScheduleToUtcIso,
  RESOURCE_CATEGORIES,
  ResourceArticleDTO,
  ResourceArticleRevisionDTO,
  ResourceArticleSummaryDTO,
  ResourcePublicationLogDTO,
  sanitizeResourceHtml,
  slugifyResourceTitle,
  toSastDateAndTimeInputs,
} from '../../../shared/resources';
import {
  archiveAdminResource,
  cancelAdminResourceSchedule,
  createAdminResource,
  fetchAdminResourceDetail,
  publishAdminResource,
  scheduleAdminResource,
  unpublishAdminResource,
  updateAdminResource,
} from './resourcesApi';
import {
  Archive,
  ArrowLeft,
  Bold,
  CalendarClock,
  CheckCircle2,
  Eye,
  Heading2,
  Heading3,
  History,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  RotateCcw,
  Save,
  Send,
  Table,
  XCircle,
} from 'lucide-react';

interface ArticleEditorViewProps {
  token: string;
  articleId: string | null; // null = create new article
  allArticles: ResourceArticleSummaryDTO[];
  onBack: () => void;
  onSaved: (article: ResourceArticleDTO, notice: string) => void;
}

const COVER_PRESETS = [
  { label: 'Web Design Architecture', url: '/resources-covers/web-design.jpg' },
  { label: 'Custom Software Layers', url: '/resources-covers/custom-software.jpg' },
  { label: 'Business Automation', url: '/resources-covers/automation.jpg' },
  { label: 'Digital Strategy', url: '/resources-covers/digital-strategy.jpg' },
];

export function ArticleEditorView({
  token,
  articleId,
  allArticles,
  onBack,
  onSaved,
}: ArticleEditorViewProps) {
  const [loading, setLoading] = useState(Boolean(articleId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [viewMode, setViewMode] = useState<'edit' | 'split' | 'preview'>('split');

  const [currentArticle, setCurrentArticle] = useState<ResourceArticleDTO | null>(null);
  const [revisions, setRevisions] = useState<ResourceArticleRevisionDTO[]>([]);
  const [logs, setLogs] = useState<ResourcePublicationLogDTO[]>([]);

  // Form fields
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [excerpt, setExcerpt] = useState('');
  const [bodyHtml, setBodyHtml] = useState('<p>Write your South African business guide here...</p>');
  const [featuredImageUrl, setFeaturedImageUrl] = useState('/resources-covers/digital-strategy.jpg');
  const [imageAlt, setImageAlt] = useState('');
  const [authorName, setAuthorName] = useState('AVIO CLOUD Editorial');
  const [category, setCategory] = useState<string>(RESOURCE_CATEGORIES[0]);
  const [tagsText, setTagsText] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [canonicalUrl, setCanonicalUrl] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [changeNote, setChangeNote] = useState('');

  // Schedule picker state (Africa/Johannesburg)
  const [scheduleDate, setScheduleDate] = useState(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return getSastDateKey(d);
  });
  const [scheduleTime, setScheduleTime] = useState('08:00');
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);

  // Unsaved-changes tracking
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);

  // Formatting tool dialogs (Link & Image — zero window.prompt!)
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [linkDialogOpen, setLinkDialogOpen] = useState(false);
  const [linkHref, setLinkHref] = useState('https://');
  const [linkLabel, setLinkLabel] = useState('');

  const [imageDialogOpen, setImageDialogOpen] = useState(false);
  const [inlineImgUrl, setInlineImgUrl] = useState('/resources-covers/web-design.jpg');
  const [inlineImgAlt, setInlineImgAlt] = useState('');

  const buildSnapshot = useCallback(
    () =>
      JSON.stringify({
        title,
        slug,
        excerpt,
        bodyHtml,
        featuredImageUrl,
        imageAlt,
        authorName,
        category,
        tagsText,
        seoTitle,
        seoDescription,
        canonicalUrl,
        isFeatured,
        relatedIds,
      }),
    [
      title,
      slug,
      excerpt,
      bodyHtml,
      featuredImageUrl,
      imageAlt,
      authorName,
      category,
      tagsText,
      seoTitle,
      seoDescription,
      canonicalUrl,
      isFeatured,
      relatedIds,
    ]
  );

  const hydrateFromArticle = useCallback((art: ResourceArticleDTO) => {
    setCurrentArticle(art);
    setTitle(art.title);
    setSlug(art.slug);
    setSlugManuallyEdited(true);
    setExcerpt(art.excerpt);
    setBodyHtml(art.bodyHtml);
    setFeaturedImageUrl(art.featuredImageUrl || '');
    setImageAlt(art.imageAlt || '');
    setAuthorName(art.authorName || 'AVIO CLOUD Editorial');
    setCategory(art.category || RESOURCE_CATEGORIES[0]);
    setTagsText((art.tags || []).join(', '));
    setSeoTitle(art.seoTitle || '');
    setSeoDescription(art.seoDescription || '');
    setCanonicalUrl(art.canonicalUrl || '');
    setIsFeatured(Boolean(art.isFeatured));
    setRelatedIds(art.relatedArticleIds || []);
    if (art.scheduledAt) {
      const sast = toSastDateAndTimeInputs(art.scheduledAt);
      setScheduleDate(sast.date);
      setScheduleTime(sast.time);
    }
    const snap = JSON.stringify({
      title: art.title,
      slug: art.slug,
      excerpt: art.excerpt,
      bodyHtml: art.bodyHtml,
      featuredImageUrl: art.featuredImageUrl || '',
      imageAlt: art.imageAlt || '',
      authorName: art.authorName || 'AVIO CLOUD Editorial',
      category: art.category || RESOURCE_CATEGORIES[0],
      tagsText: (art.tags || []).join(', '),
      seoTitle: art.seoTitle || '',
      seoDescription: art.seoDescription || '',
      canonicalUrl: art.canonicalUrl || '',
      isFeatured: Boolean(art.isFeatured),
      relatedIds: art.relatedArticleIds || [],
    });
    setSavedSnapshot(snap);
  }, []);

  useEffect(() => {
    if (!articleId) {
      setSavedSnapshot(buildSnapshot());
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchAdminResourceDetail(token, articleId)
      .then((res) => {
        if (cancelled) return;
        hydrateFromArticle(res.article);
        setRevisions(res.revisions || []);
        setLogs(res.publicationLogs || []);
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || 'Unable to load article.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [articleId, token, hydrateFromArticle]); // eslint-disable-line react-hooks/exhaustive-deps

  const isDirty = savedSnapshot !== '' && buildSnapshot() !== savedSnapshot;

  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  const sanitizedPreviewHtml = useMemo(() => sanitizeResourceHtml(bodyHtml), [bodyHtml]);
  const liveReadingTime = useMemo(() => calculateReadingTimeMinutes(bodyHtml), [bodyHtml]);

  const parsedTags = useMemo(
    () =>
      tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    [tagsText]
  );

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const textarea = bodyRef.current;
    if (!textarea) {
      setBodyHtml((prev) => `${prev}\n${before}${placeholder}${after}`);
      return;
    }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = bodyHtml.slice(start, end) || placeholder;
    const next = `${bodyHtml.slice(0, start)}${before}${selected}${after}${bodyHtml.slice(end)}`;
    setBodyHtml(next);
    requestAnimationFrame(() => {
      textarea.focus();
      const cursorPos = start + before.length + selected.length;
      textarea.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const buildPayload = () => ({
    title: title.trim(),
    slug: slug.trim() || slugifyResourceTitle(title),
    excerpt: excerpt.trim(),
    bodyHtml,
    featuredImageUrl: featuredImageUrl.trim() || null,
    imageAlt: imageAlt.trim(),
    authorName: authorName.trim() || 'AVIO CLOUD Editorial',
    category: category.trim() || RESOURCE_CATEGORIES[0],
    tags: parsedTags,
    seoTitle: seoTitle.trim(),
    seoDescription: seoDescription.trim(),
    canonicalUrl: canonicalUrl.trim(),
    isFeatured,
    relatedArticleIds: relatedIds,
    changeNote: changeNote.trim() || undefined,
  });

  const handleSave = async (targetAction: 'save' | 'publish' | 'schedule') => {
    setError('');
    setNotice('');
    setSaving(true);

    try {
      const payload = buildPayload();
      let savedArticle: ResourceArticleDTO;

      if (!currentArticle) {
        if (targetAction === 'schedule') {
          savedArticle = await createAdminResource(token, {
            ...payload,
            status: 'scheduled',
            scheduledDate: scheduleDate,
            scheduledTime: scheduleTime,
          });
        } else {
          savedArticle = await createAdminResource(token, {
            ...payload,
            status: targetAction === 'publish' ? 'published' : 'draft',
          });
        }
      } else {
        savedArticle = await updateAdminResource(token, currentArticle.id, payload);
        if (targetAction === 'publish') {
          savedArticle = await publishAdminResource(token, savedArticle.id);
        } else if (targetAction === 'schedule') {
          savedArticle = await scheduleAdminResource(token, savedArticle.id, {
            scheduledDate: scheduleDate,
            scheduledTime: scheduleTime,
          });
        }
      }

      hydrateFromArticle(savedArticle);
      setChangeNote('');
      setScheduleDialogOpen(false);
      const detail = await fetchAdminResourceDetail(token, savedArticle.id).catch(() => null);
      if (detail) {
        setRevisions(detail.revisions || []);
        setLogs(detail.publicationLogs || []);
      }

      const msg =
        targetAction === 'publish'
          ? `Published "${savedArticle.title}" live to /resources/${savedArticle.slug}.`
          : targetAction === 'schedule'
          ? `Scheduled "${savedArticle.title}" for ${formatSastDateTime(savedArticle.scheduledAt)}.`
          : `Saved changes to "${savedArticle.title}".`;
      setNotice(msg);
      onSaved(savedArticle, msg);
    } catch (err: any) {
      setError(err?.message || 'Unable to save article.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusTransition = async (action: 'unpublish' | 'cancel-schedule' | 'archive') => {
    if (!currentArticle) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const updated =
        action === 'unpublish'
          ? await unpublishAdminResource(token, currentArticle.id)
          : action === 'cancel-schedule'
          ? await cancelAdminResourceSchedule(token, currentArticle.id)
          : await archiveAdminResource(token, currentArticle.id);
      hydrateFromArticle(updated);
      const msg =
        action === 'archive'
          ? `Archived "${updated.title}".`
          : action === 'cancel-schedule'
          ? `Schedule cancelled — "${updated.title}" moved to drafts.`
          : `Moved "${updated.title}" back to drafts.`;
      setNotice(msg);
      onSaved(updated, msg);
    } catch (err: any) {
      setError(err?.message || 'Status update failed.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const candidateRelated = allArticles.filter((a) => a.id !== currentArticle?.id && a.status !== 'archived');
  const schedulePreviewIso = parseResourceScheduleToUtcIso({
    scheduledDate: scheduleDate,
    scheduledTime: scheduleTime,
  });

  return (
    <div className="flex flex-col gap-5">
      {/* Top Action Bar */}
      <Card padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft className="w-3.5 h-3.5" />}
              onClick={() => (isDirty ? setLeaveConfirmOpen(true) : onBack())}
            >
              Back
            </Button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-[var(--portal-text)] truncate">
                  {currentArticle ? currentArticle.title : 'New Resource Article'}
                </h2>
                <Badge
                  tone={
                    currentArticle?.status === 'published'
                      ? 'success'
                      : currentArticle?.status === 'scheduled'
                      ? 'accent'
                      : currentArticle?.status === 'archived'
                      ? 'warning'
                      : 'neutral'
                  }
                  size="sm"
                >
                  {currentArticle?.status || 'new draft'}
                </Badge>
                {isDirty && (
                  <Badge tone="warning" size="sm">
                    Unsaved changes
                  </Badge>
                )}
              </div>
              <p className="text-[11px] font-mono text-[var(--portal-text-muted)] mt-0.5 tabular-nums">
                /resources/{slug || 'your-article-slug'} · {liveReadingTime} min read
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] p-0.5">
              {(['edit', 'split', 'preview'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                    viewMode === mode
                      ? 'bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-xs'
                      : 'text-[var(--portal-text-secondary)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <Button
              variant="secondary"
              size="sm"
              isLoading={saving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
              onClick={() => void handleSave('save')}
            >
              {currentArticle?.status === 'published' ? 'Save Changes' : 'Save Draft'}
            </Button>

            <Button
              variant="secondary"
              size="sm"
              disabled={saving}
              leftIcon={<CalendarClock className="w-3.5 h-3.5" />}
              onClick={() => setScheduleDialogOpen(true)}
            >
              {currentArticle?.status === 'scheduled' ? 'Reschedule' : 'Schedule'}
            </Button>

            <Button
              variant="primary"
              size="sm"
              isLoading={saving}
              leftIcon={<Send className="w-3.5 h-3.5" />}
              onClick={() => void handleSave('publish')}
            >
              {currentArticle?.status === 'published' ? 'Update Published' : 'Publish Now'}
            </Button>
          </div>
        </div>
      </Card>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <NoticeBanner tone="success" title="Saved" message={notice} onDismiss={() => setNotice('')} />
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Main Editorial & Preview Workspace */}
        <div className="xl:col-span-8 flex flex-col gap-5">
          <Card padding="md" className="flex flex-col gap-4">
            <Field label="Article Title" required>
              <Input
                value={title}
                onChange={(e) => {
                  const next = e.target.value;
                  setTitle(next);
                  if (!slugManuallyEdited) {
                    setSlug(slugifyResourceTitle(next));
                  }
                }}
                placeholder="e.g. Website Design Costs in South Africa: A Practical Budgeting Guide"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="URL Slug" required hint={`Public URL: /resources/${slug || 'slug'}`}>
                <Input
                  value={slug}
                  onChange={(e) => {
                    setSlugManuallyEdited(true);
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
                  }}
                  placeholder="website-design-costs-south-africa"
                />
              </Field>
              <Field label="Summary / Intro Excerpt" hint="Shown on /resources cards and social share descriptions.">
                <Input
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Concise 1–2 sentence overview..."
                />
              </Field>
            </div>
          </Card>

          <Card padding="none" className="overflow-hidden">
            {/* Editorial Formatting Toolbar */}
            {viewMode !== 'preview' && (
              <div className="px-3 py-2 border-b border-[var(--portal-border)] bg-[var(--portal-surface-subtle)] flex flex-wrap items-center gap-1">
                <Button variant="ghost" size="sm" title="Heading 2" onClick={() => insertSnippet('\n<h2>', '</h2>', 'Section Heading')}>
                  <Heading2 className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="sm" title="Heading 3" onClick={() => insertSnippet('\n<h3>', '</h3>', 'Subheading')}>
                  <Heading3 className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="sm" title="Paragraph" onClick={() => insertSnippet('\n<p>', '</p>', 'Paragraph text')}>
                  <Pilcrow className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="sm" title="Bold" onClick={() => insertSnippet('<strong>', '</strong>', 'bold text')}>
                  <Bold className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="sm" title="Italic" onClick={() => insertSnippet('<em>', '</em>', 'emphasized text')}>
                  <Italic className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Bullet List"
                  onClick={() => insertSnippet('\n<ul>\n  <li>', '</li>\n  <li>Second item</li>\n</ul>', 'First item')}
                >
                  <List className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Numbered List"
                  onClick={() => insertSnippet('\n<ol>\n  <li>', '</li>\n  <li>Step two</li>\n</ol>', 'Step one')}
                >
                  <ListOrdered className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Blockquote"
                  onClick={() => insertSnippet('\n<blockquote>\n  <p>', '</p>\n</blockquote>', 'Key takeaway')}
                >
                  <Quote className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Insert Link"
                  onClick={() => {
                    setLinkHref('/contact');
                    setLinkLabel('Request a Consultation');
                    setLinkDialogOpen(true);
                  }}
                >
                  <Link2 className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Insert Image"
                  onClick={() => {
                    setInlineImgUrl('/resources-covers/web-design.jpg');
                    setInlineImgAlt('');
                    setImageDialogOpen(true);
                  }}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  title="Insert Comparison Table"
                  onClick={() =>
                    insertSnippet(
                      '\n<table>\n  <thead>\n    <tr><th scope="col">Option</th><th scope="col">Best For</th></tr>\n  </thead>\n  <tbody>\n    <tr><td>Website</td><td>Lead generation & credibility</td></tr>\n  </tbody>\n</table>\n'
                    )
                  }
                >
                  <Table className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="sm" title="Divider" onClick={() => insertSnippet('\n<hr />\n')}>
                  <Minus className="w-3.5 h-3.5" />
                </Button>
              </div>
            )}

            <div className={viewMode === 'split' ? 'grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--portal-border)]' : ''}>
              {viewMode !== 'preview' && (
                <div className="p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[11px] text-[var(--portal-text-muted)]">
                    <span>Article Body (Sanitized HTML)</span>
                    <span className="font-mono tabular-nums">{liveReadingTime} min read</span>
                  </div>
                  <Textarea
                    ref={bodyRef}
                    rows={viewMode === 'edit' ? 22 : 18}
                    value={bodyHtml}
                    onChange={(e) => setBodyHtml(e.target.value)}
                    className="font-mono text-xs leading-relaxed"
                    placeholder="<h2>Section Heading</h2><p>Write helpful, authoritative content...</p>"
                  />
                </div>
              )}

              {viewMode !== 'edit' && (
                <div className="p-5 bg-[#FFFFFF] dark:bg-[#101827] text-[#172438] dark:text-[#F1F4F8] max-h-[620px] overflow-y-auto">
                  <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#D6DEE8] dark:border-[#526984]/30">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[#526174] dark:text-[#AAB7C7]">
                      <Eye className="w-3.5 h-3.5 text-[#FF5A1F]" />
                      Live Sanitized Preview
                    </span>
                    <span className="text-[11px] font-mono text-[#758397] dark:text-[#7F91A8]">
                      {category} · {liveReadingTime} min read
                    </span>
                  </div>
                  {featuredImageUrl && (
                    <img
                      src={featuredImageUrl}
                      alt={imageAlt || title || 'Featured cover'}
                      className="w-full aspect-[16/9] object-cover rounded-2xl mb-5 border border-[#D6DEE8] dark:border-[#526984]/30"
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight mb-2">
                    {title || 'Untitled Resource Guide'}
                  </h1>
                  {excerpt && (
                    <p className="text-sm text-[#526174] dark:text-[#AAB7C7] mb-5 leading-relaxed">
                      {excerpt}
                    </p>
                  )}
                  <div
                    className="avio-article-prose text-sm leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: sanitizedPreviewHtml }}
                  />
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Right Sidebar Inspector */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          {currentArticle && (
            <Card padding="md" className="flex flex-col gap-3">
              <CardHeader>
                <CardTitle>Publishing Controls</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--portal-text-muted)]">Current Status</span>
                  <Badge
                    tone={
                      currentArticle.status === 'published'
                        ? 'success'
                        : currentArticle.status === 'scheduled'
                        ? 'accent'
                        : currentArticle.status === 'archived'
                        ? 'warning'
                        : 'neutral'
                    }
                  >
                    {currentArticle.status}
                  </Badge>
                </div>
                {currentArticle.scheduledAt && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--portal-text-muted)]">Scheduled (SAST)</span>
                    <span className="font-mono text-[var(--portal-text)]">
                      {formatSastDateTime(currentArticle.scheduledAt)}
                    </span>
                  </div>
                )}
                {currentArticle.publishedAt && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[var(--portal-text-muted)]">Published</span>
                    <span className="font-mono text-[var(--portal-text)]">
                      {formatSastDateTime(currentArticle.publishedAt)}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--portal-border)]">
                  {currentArticle.status === 'scheduled' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      leftIcon={<XCircle className="w-3.5 h-3.5" />}
                      onClick={() => void handleStatusTransition('cancel-schedule')}
                    >
                      Cancel Schedule
                    </Button>
                  )}
                  {currentArticle.status === 'published' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={saving}
                      leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
                      onClick={() => void handleStatusTransition('unpublish')}
                    >
                      Unpublish to Draft
                    </Button>
                  )}
                  {currentArticle.status !== 'archived' && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      leftIcon={<Archive className="w-3.5 h-3.5" />}
                      onClick={() => void handleStatusTransition('archive')}
                    >
                      Archive
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <Card padding="md" className="flex flex-col gap-3.5">
            <CardHeader>
              <CardTitle>Classification & Media</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Field label="Category">
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  {RESOURCE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Tags" hint="Comma-separated keywords (e.g. Website Pricing, South Africa SME)">
                <Input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="Website Pricing, ZAR, SME"
                />
              </Field>

              <Field label="Author Name">
                <Input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder="AVIO CLOUD Editorial"
                />
              </Field>

              <label className="flex items-center gap-2 text-xs text-[var(--portal-text)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="rounded border-[var(--portal-border)]"
                />
                <span>Feature on Resources landing spotlight</span>
              </label>

              <Field label="Featured Cover Image URL">
                <Input
                  value={featuredImageUrl}
                  onChange={(e) => setFeaturedImageUrl(e.target.value)}
                  placeholder="/resources-covers/web-design.jpg"
                />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {COVER_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => setFeaturedImageUrl(preset.url)}
                    className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer transition-colors ${
                      featuredImageUrl === preset.url
                        ? 'border-[var(--portal-accent)] bg-[var(--portal-accent-soft)] text-[var(--portal-text)]'
                        : 'border-[var(--portal-border)] text-[var(--portal-text-secondary)] hover:text-[var(--portal-text)]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <Field label="Cover Image Alt Description">
                <Input
                  value={imageAlt}
                  onChange={(e) => setImageAlt(e.target.value)}
                  placeholder="Describe the cover image for accessibility and SEO"
                />
              </Field>
            </CardContent>
          </Card>

          <Card padding="md" className="flex flex-col gap-3">
            <CardHeader>
              <CardTitle>SEO & Related Guides</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Field label={`SEO Title (${seoTitle.length}/60 recommended)`}>
                <Input
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder={title || 'Defaults to article title'}
                />
              </Field>
              <Field label={`Meta Description (${seoDescription.length}/160 recommended)`}>
                <Textarea
                  rows={3}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder={excerpt || 'Concise search result summary'}
                />
              </Field>
              <Field label="Canonical URL (Optional)" hint="Leave blank to use default /resources/{slug}.">
                <Input
                  value={canonicalUrl}
                  onChange={(e) => setCanonicalUrl(e.target.value)}
                  placeholder="/resources/website-design-costs-south-africa"
                />
              </Field>

              {candidateRelated.length > 0 && (
                <Field label="Related Articles (up to 6)">
                  <div className="max-h-40 overflow-y-auto border border-[var(--portal-border)] rounded-lg p-2 flex flex-col gap-1.5 bg-[var(--portal-surface-subtle)]/40">
                    {candidateRelated.map((cand) => {
                      const checked = relatedIds.includes(cand.id);
                      return (
                        <label
                          key={cand.id}
                          className="flex items-start gap-2 text-xs text-[var(--portal-text)] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setRelatedIds((prev) => Array.from(new Set([...prev, cand.id])).slice(0, 6));
                              } else {
                                setRelatedIds((prev) => prev.filter((id) => id !== cand.id));
                              }
                            }}
                            className="mt-0.5"
                          />
                          <span className="leading-snug">{cand.title}</span>
                        </label>
                      );
                    })}
                  </div>
                </Field>
              )}

              <Field label="Revision Note (Optional)">
                <Input
                  value={changeNote}
                  onChange={(e) => setChangeNote(e.target.value)}
                  placeholder="e.g. Updated 2026 ZAR pricing clarity"
                />
              </Field>
            </CardContent>
          </Card>

          {(revisions.length > 0 || logs.length > 0) && (
            <Card padding="md" className="flex flex-col gap-3">
              <CardHeader>
                <div className="flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[var(--portal-text-muted)]" />
                  <CardTitle>Revisions & Activity ({revisions.length})</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 max-h-56 overflow-y-auto text-xs">
                {revisions.slice(0, 6).map((rev) => (
                  <div
                    key={rev.id}
                    className="p-2 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface-subtle)]/40 flex flex-col gap-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[var(--portal-text)]">
                        Rev #{rev.revisionNumber} ({rev.status})
                      </span>
                      <span className="text-[11px] text-[var(--portal-text-muted)]">
                        {formatSastDateTime(rev.createdAt)}
                      </span>
                    </div>
                    {rev.changeNote && (
                      <span className="text-[11px] text-[var(--portal-text-secondary)]">
                        {rev.changeNote}
                      </span>
                    )}
                  </div>
                ))}
                {logs.slice(0, 4).map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded-lg border border-[var(--portal-border)] flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="font-medium text-[var(--portal-text)]">
                      {log.action} ({log.triggerSource})
                    </span>
                    <span className="font-mono text-[var(--portal-text-muted)]">
                      {formatSastDateTime(log.executedAt)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Schedule Modal */}
      <Modal
        open={scheduleDialogOpen}
        onClose={() => setScheduleDialogOpen(false)}
        title="Schedule Publication (Africa/Johannesburg)"
        description="Automated publishing runs once daily at 08:00 SAST (06:00 UTC)."
        size="sm"
        preventClose={saving}
        footer={
          <>
            <Button variant="secondary" onClick={() => setScheduleDialogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant="primary"
              isLoading={saving}
              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
              onClick={() => void handleSave('schedule')}
            >
              Confirm Schedule
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Publish Date (SAST)" required>
              <Input
                type="date"
                value={scheduleDate}
                onChange={(e) => setScheduleDate(e.target.value)}
              />
            </Field>
            <Field label="Publish Time (SAST)" required>
              <Input
                type="time"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
              />
            </Field>
          </div>
          {schedulePreviewIso && (
            <NoticeBanner tone="info" message={describeCronPublishWindow(schedulePreviewIso)} />
          )}
        </div>
      </Modal>

      {/* Insert Link Modal */}
      <Modal
        open={linkDialogOpen}
        onClose={() => setLinkDialogOpen(false)}
        title="Insert Link"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setLinkDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const safeLabel = linkLabel.trim() || linkHref.trim();
                insertSnippet(`<a href="${linkHref.trim()}">`, '</a>', safeLabel);
                setLinkDialogOpen(false);
              }}
            >
              Insert Link
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Destination URL or Path" required>
            <Input
              value={linkHref}
              onChange={(e) => setLinkHref(e.target.value)}
              placeholder="/website-design or https://..."
            />
          </Field>
          <Field label="Link Text">
            <Input
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Explore Website Design"
            />
          </Field>
        </div>
      </Modal>

      {/* Insert Inline Image Modal */}
      <Modal
        open={imageDialogOpen}
        onClose={() => setImageDialogOpen(false)}
        title="Insert Inline Image"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setImageDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                insertSnippet(
                  `\n<img src="${inlineImgUrl.trim()}" alt="${inlineImgAlt.trim() || 'Article illustration'}" />\n`
                );
                setImageDialogOpen(false);
              }}
            >
              Insert Image
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Field label="Image URL or /resources-covers/... Path" required>
            <Input
              value={inlineImgUrl}
              onChange={(e) => setInlineImgUrl(e.target.value)}
            />
          </Field>
          <Field label="Alt Description" required>
            <Input
              value={inlineImgAlt}
              onChange={(e) => setInlineImgAlt(e.target.value)}
              placeholder="Describe the image clearly"
            />
          </Field>
        </div>
      </Modal>

      {/* Unsaved Changes Guard */}
      <ConfirmDialog
        open={leaveConfirmOpen}
        onCancel={() => setLeaveConfirmOpen(false)}
        onConfirm={() => {
          setLeaveConfirmOpen(false);
          onBack();
        }}
        title="Discard unsaved editorial changes?"
        description="You have unsaved edits to this article. Leaving now will discard changes made since your last save."
        confirmLabel="Discard Changes"
        confirmTone="danger"
      />
    </div>
  );
}
