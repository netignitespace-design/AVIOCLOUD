import React, { useEffect, useState } from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import {
  formatSastDateOnly,
  ResourceArticleDTO,
  ResourceArticleSummaryDTO,
  sanitizeResourceHtml,
} from '../../shared/resources';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Share2,
} from 'lucide-react';

interface PublicResourceDetailResponse {
  success: boolean;
  article?: ResourceArticleDTO;
  relatedArticles?: ResourceArticleSummaryDTO[];
  error?: string;
}

export function ResourceArticlePage({ slug }: { slug: string }) {
  const [article, setArticle] = useState<ResourceArticleDTO | null>(null);
  const [relatedArticles, setRelatedArticles] = useState<ResourceArticleSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [heroImageFailed, setHeroImageFailed] = useState(false);
  const [relatedFailedImages, setRelatedFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    async function loadArticle() {
      setLoading(true);
      setNotFound(false);
      setError(null);
      setHeroImageFailed(false);
      try {
        const res = await fetch(`/api/public/resources/${encodeURIComponent(slug)}`);
        if (res.status === 404) {
          if (!cancelled) {
            setNotFound(true);
            setArticle(null);
          }
          return;
        }
        const json = (await res.json()) as PublicResourceDetailResponse;
        if (!res.ok || !json.success || !json.article) {
          throw new Error(json.error || 'Unable to load guide.');
        }
        if (!cancelled) {
          setArticle(json.article);
          setRelatedArticles(json.relatedArticles || []);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load this guide right now.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadArticle();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleCopyLink = async () => {
    if (typeof window === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard permission denials cleanly
    }
  };

  if (loading) {
    return (
      <section className="pt-28 pb-20 bg-light-bg dark:bg-[#101827]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 animate-pulse">
          <div className="h-4 w-48 rounded bg-light-border/70 dark:bg-[#1B2A40]" />
          <div className="h-10 w-5/6 rounded bg-light-border/70 dark:bg-[#1B2A40]" />
          <div className="h-5 w-2/3 rounded bg-light-border/60 dark:bg-[#1B2A40]" />
          <div className="aspect-[16/9] rounded-3xl bg-light-border/50 dark:bg-[#1B2A40]" />
          <div className="space-y-3 pt-4">
            <div className="h-4 w-full rounded bg-light-border/50 dark:bg-[#1B2A40]" />
            <div className="h-4 w-11/12 rounded bg-light-border/50 dark:bg-[#1B2A40]" />
            <div className="h-4 w-4/5 rounded bg-light-border/50 dark:bg-[#1B2A40]" />
          </div>
        </div>
      </section>
    );
  }

  if (notFound || !article) {
    return (
      <>
        <SEOHead
          title="Guide Not Found"
          description="The requested AVIO CLOUD guide is unavailable or has been moved."
          path={`/resources/${slug}`}
          noindex={true}
        />
        <section className="min-h-[70vh] flex items-center justify-center py-28 px-4 bg-light-bg dark:bg-[#101827]">
          <div className="max-w-md w-full text-center p-8 sm:p-10 rounded-3xl bg-light-surface dark:bg-[#1B2A40] border border-light-border dark:border-[#526984]/40 flex flex-col items-center gap-4 shadow-xl">
            <span className="text-xs font-mono text-light-text-muted dark:text-[#7F91A8] uppercase tracking-wider font-semibold">
              {error ? 'Temporarily Unavailable' : '404 — Guide Not Found'}
            </span>
            <h1 className="text-2xl font-bold text-light-text dark:text-[#F1F4F8]">
              {error ? 'Unable to load this guide' : 'This guide could not be found'}
            </h1>
            <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7]">
              {error || 'It may have been unpublished, scheduled for a future date, or moved to another link.'}
            </p>
            <Link href="/resources" className="btn-mirage-primary text-xs px-6 py-3 gap-2 mt-2">
              <ArrowLeft className="w-4 h-4 text-current" />
              <span>Browse All Guides</span>
            </Link>
          </div>
        </section>
      </>
    );
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.aviocloud.space';
  const articlePath = `/resources/${article.slug}`;
  const shareUrl = `${origin}${articlePath}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(`${article.title} — ${shareUrl}`)}`;
  const sanitizedBody = sanitizeResourceHtml(article.bodyHtml);

  const absoluteFeaturedImage = article.featuredImageUrl
    ? /^https?:\/\//i.test(article.featuredImageUrl)
      ? article.featuredImageUrl
      : `${origin}${article.featuredImageUrl.startsWith('/') ? article.featuredImageUrl : `/${article.featuredImageUrl}`}`
    : undefined;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: article.seoTitle || article.title,
      description: article.seoDescription || article.excerpt,
      image: absoluteFeaturedImage ? [absoluteFeaturedImage] : undefined,
      datePublished: article.publishedAt || article.createdAt,
      dateModified: article.updatedAt,
      author: {
        '@type': 'Organization',
        name: article.authorName || 'AVIO CLOUD Editorial',
      },
      publisher: {
        '@type': 'Organization',
        name: 'AVIO CLOUD',
        url: origin,
      },
      mainEntityOfPage: {
        '@type': 'WebPage',
        '@id': article.canonicalUrl || shareUrl,
      },
      articleSection: article.category,
      keywords: article.tags.join(', '),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Resources', item: `${origin}/resources` },
        { '@type': 'ListItem', position: 3, name: article.title, item: shareUrl },
      ],
    },
  ];

  return (
    <>
      <SEOHead
        type="article"
        title={article.seoTitle || article.title}
        description={article.seoDescription || article.excerpt}
        path={articlePath}
        canonicalUrl={article.canonicalUrl || undefined}
        image={article.featuredImageUrl}
        publishedTime={article.publishedAt}
        modifiedTime={article.updatedAt}
        authorName={article.authorName}
        section={article.category}
        tags={article.tags}
        jsonLd={jsonLd}
      />

      <article className="pt-24 pb-16 sm:pt-28 sm:pb-20 bg-light-bg dark:bg-[#101827] text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-mono text-light-text-muted dark:text-[#7F91A8] mb-6">
            <Link href="/" className="hover:text-[#FF5A1F] transition-colors">
              Home
            </Link>
            <span aria-hidden="true">/</span>
            <Link href="/resources" className="hover:text-[#FF5A1F] transition-colors">
              Resources
            </Link>
            <span aria-hidden="true">/</span>
            <Link
              href={`/resources?category=${encodeURIComponent(article.category)}`}
              className="text-light-text-secondary dark:text-[#AAB7C7] hover:text-[#FF5A1F] transition-colors"
            >
              {article.category}
            </Link>
          </nav>

          {/* Article Header */}
          <header className="space-y-5 mb-8 sm:mb-10">
            <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-[1.12] text-balance">
              {article.title}
            </h1>
            {article.excerpt && (
              <p className="text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                {article.excerpt}
              </p>
            )}

            <div className="pt-4 border-t border-light-border dark:border-[#526984]/30 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs font-mono text-light-text-muted dark:text-[#7F91A8] flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-light-text dark:text-[#F1F4F8] font-semibold">
                  {article.authorName}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatSastDateOnly(article.publishedAt)}</span>
                <span aria-hidden="true">·</span>
                <span>{article.readingTimeMinutes} min read</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#172438] text-xs font-semibold text-light-text-secondary dark:text-[#AAB7C7] hover:text-light-text dark:hover:text-[#F1F4F8] hover:border-[#FF5A1F]/50 transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Link copied' : 'Copy link'}</span>
                </button>
                <a
                  href={whatsappShareUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#172438] text-xs font-semibold text-light-text-secondary dark:text-[#AAB7C7] hover:text-light-text dark:hover:text-[#F1F4F8] hover:border-[#FF5A1F]/50 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </a>
              </div>
            </div>
          </header>

          {/* Cover Media */}
          <div className="mb-10 rounded-3xl overflow-hidden border border-light-border dark:border-[#526984]/35 bg-[#E8EDF3] dark:bg-[#0C1421] shadow-sm">
            {article.featuredImageUrl && !heroImageFailed ? (
              <img
                src={article.featuredImageUrl}
                alt={article.imageAlt || article.title}
                referrerPolicy="no-referrer"
                onError={() => setHeroImageFailed(true)}
                className="w-full aspect-[16/9] object-cover"
              />
            ) : (
              <div className="w-full aspect-[16/9] flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#141E30] via-[#1B2A40] to-[#0C1421] text-[#AAB7C7] p-8">
                <BookOpen className="w-9 h-9 text-[#FF5A1F]" aria-hidden="true" />
                <span className="text-xs font-mono uppercase tracking-wider text-[#F1F4F8]/80">
                  {article.category}
                </span>
              </div>
            )}
          </div>

          {/* Sanitized Editorial Body */}
          <div
            className="avio-article-prose"
            dangerouslySetInnerHTML={{ __html: sanitizedBody }}
          />

          {/* Tags */}
          {article.tags.length > 0 && (
            <div className="mt-12 pt-6 border-t border-light-border dark:border-[#526984]/30 flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8] mr-1">
                Topics:
              </span>
              {article.tags.map((tag) => (
                <Link
                  key={tag}
                  href={`/resources?tag=${encodeURIComponent(tag)}`}
                  className="px-3 py-1 rounded-full text-xs font-medium bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/35 text-light-text-secondary dark:text-[#AAB7C7] hover:border-[#FF5A1F] hover:text-[#FF5A1F] transition-colors"
                >
                  {tag}
                </Link>
              ))}
            </div>
          )}

          {/* Contextual AVIO CLOUD Services Strip */}
          <div className="mt-10 p-6 sm:p-8 rounded-3xl bg-light-surface dark:bg-[#172438]/85 border border-light-border dark:border-[#526984]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="space-y-1.5 max-w-xl">
              <span className="text-xs font-mono uppercase tracking-wider text-[#FF5A1F] font-semibold">
                AVIO CLOUD Services
              </span>
              <h2 className="text-lg sm:text-xl font-bold text-light-text dark:text-[#F1F4F8]">
                Put these engineering standards into practice
              </h2>
              <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7]">
                From custom business websites (from R7,000) to ongoing hosting & systems management (from R200/month excl. VAT).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <Link href="/website-design" className="btn-mirage-secondary text-xs px-4 py-2.5">
                Design Services
              </Link>
              <Link href="/contact" className="btn-mirage-primary text-xs px-5 py-2.5 gap-1.5">
                <span>Start a Project</span>
                <ArrowRight className="w-3.5 h-3.5 text-current" />
              </Link>
            </div>
          </div>
        </div>
      </article>

      {/* Related Guides */}
      {relatedArticles.length > 0 && (
        <section className="py-14 sm:py-16 bg-light-surface dark:bg-[#0C1421] border-t border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-4 mb-8">
              <div>
                <span className="text-xs font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">
                  Continue Reading
                </span>
                <h2 className="text-2xl font-bold tracking-tight text-light-text dark:text-[#F1F4F8] mt-1">
                  Related Guides
                </h2>
              </div>
              <Link
                href="/resources"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] hover:text-[#FF5A1F] transition-colors"
              >
                <span>All Resources</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
              {relatedArticles.map((rel) => {
                const showRelImage = Boolean(rel.featuredImageUrl) && !relatedFailedImages[rel.id];
                return (
                  <Link
                    key={rel.id}
                    href={`/resources/${rel.slug}`}
                    className="group flex flex-col rounded-3xl overflow-hidden bg-light-bg dark:bg-[#172438]/75 border border-light-border dark:border-[#526984]/30 hover:border-[#FF5A1F]/55 transition-all duration-200 shadow-xs"
                  >
                    <div className="relative aspect-[16/9] overflow-hidden bg-[#E8EDF3] dark:bg-[#0C1421] border-b border-light-border dark:border-[#526984]/25">
                      {showRelImage ? (
                        <img
                          src={rel.featuredImageUrl!}
                          alt={rel.imageAlt || rel.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={() => setRelatedFailedImages((prev) => ({ ...prev, [rel.id]: true }))}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#141E30] via-[#1B2A40] to-[#0C1421] text-[#AAB7C7] p-6">
                          <BookOpen className="w-6 h-6 text-[#FF5A1F]" aria-hidden="true" />
                          <span className="text-[11px] font-mono uppercase tracking-wider text-[#F1F4F8]/80">
                            {rel.category}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="p-6 flex flex-col justify-between flex-1 gap-4">
                      <div className="space-y-2">
                        <p className="text-[11px] font-mono text-light-text-muted dark:text-[#7F91A8]">
                          {rel.category} · {formatSastDateOnly(rel.publishedAt)} · {rel.readingTimeMinutes} min read
                        </p>
                        <h3 className="text-base font-bold text-light-text dark:text-[#F1F4F8] group-hover:text-[#FF5A1F] transition-colors leading-snug">
                          {rel.title}
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] group-hover:text-[#FF5A1F] transition-colors">
                        <span>Read guide</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
