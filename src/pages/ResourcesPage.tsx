import React, { useEffect, useState } from 'react';
import { Link, useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import {
  formatSastDateOnly,
  RESOURCE_CATEGORIES,
  ResourceArticleSummaryDTO,
} from '../../shared/resources';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

interface PublicResourcesApiResponse {
  success: boolean;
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
  error?: string;
}

function ResourceCover({
  article,
  failedImages,
  onImageError,
}: {
  article: ResourceArticleSummaryDTO;
  failedImages: Record<string, boolean>;
  onImageError: (id: string) => void;
}) {
  const showImage = Boolean(article.featuredImageUrl) && !failedImages[article.id];

  return (
    <div className="relative aspect-[16/9] overflow-hidden bg-[#E8EDF3] dark:bg-[#0C1421] border-b border-light-border dark:border-[#526984]/25">
      {showImage ? (
        <img
          src={article.featuredImageUrl!}
          alt={article.imageAlt || article.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => onImageError(article.id)}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#141E30] via-[#1B2A40] to-[#0C1421] text-[#AAB7C7] p-6">
          <BookOpen className="w-7 h-7 text-[#FF5A1F]" aria-hidden="true" />
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#F1F4F8]/80 text-center">
            {article.category}
          </span>
        </div>
      )}
    </div>
  );
}

export function ResourcesPage() {
  const { search, navigate } = useRouter();
  const params = new URLSearchParams(search);
  const initialQuery = params.get('q') || '';
  const activeCategory = params.get('category') || 'All';
  const activeTag = params.get('tag') || '';
  const activePage = Math.max(1, Number(params.get('page') || '1') || 1);

  const [searchInput, setSearchInput] = useState(initialQuery);
  const [data, setData] = useState<PublicResourcesApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSearchInput(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    let cancelled = false;
    async function loadResources() {
      setLoading(true);
      setError(null);
      try {
        const apiParams = new URLSearchParams();
        if (initialQuery.trim()) apiParams.set('q', initialQuery.trim());
        if (activeCategory && activeCategory !== 'All') apiParams.set('category', activeCategory);
        if (activeTag.trim()) apiParams.set('tag', activeTag.trim());
        apiParams.set('page', String(activePage));
        apiParams.set('limit', '9');

        const res = await fetch(`/api/public/resources?${apiParams.toString()}`);
        const json = (await res.json()) as PublicResourcesApiResponse;
        if (!res.ok || !json.success) {
          throw new Error(json.error || 'Unable to load resources.');
        }
        if (!cancelled) {
          setData(json);
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to load resources right now.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadResources();
    return () => {
      cancelled = true;
    };
  }, [initialQuery, activeCategory, activeTag, activePage]);

  const updateFilters = (next: { q?: string; category?: string; tag?: string; page?: number }) => {
    const nextParams = new URLSearchParams();
    const qVal = next.q !== undefined ? next.q : initialQuery;
    const catVal = next.category !== undefined ? next.category : activeCategory;
    const tagVal = next.tag !== undefined ? next.tag : activeTag;
    const pageVal = next.page !== undefined ? next.page : 1;

    if (qVal.trim()) nextParams.set('q', qVal.trim());
    if (catVal && catVal !== 'All') nextParams.set('category', catVal);
    if (tagVal.trim()) nextParams.set('tag', tagVal.trim());
    if (pageVal > 1) nextParams.set('page', String(pageVal));

    const qs = nextParams.toString();
    navigate(qs ? `/resources?${qs}` : '/resources');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateFilters({ q: searchInput, page: 1 });
  };

  const markImageFailed = (id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  };

  const isDefaultView = !initialQuery.trim() && activeCategory === 'All' && !activeTag.trim() && activePage === 1;
  const featured = isDefaultView ? (data?.featured || []).slice(0, 2) : [];
  const articles = data?.articles || [];
  const pagination = data?.pagination || { page: 1, limit: 9, total: 0, totalPages: 1 };

  const availableCategories = ['All', ...RESOURCE_CATEGORIES];
  if (data?.categories) {
    for (const c of data.categories) {
      if (!availableCategories.includes(c.name)) {
        availableCategories.push(c.name);
      }
    }
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://www.aviocloud.space';
  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: 'Resources & Business Guides | AVIO CLOUD',
      description:
        'Practical South African business guides covering website design costs, custom software, business automation, and managed hosting.',
      url: `${origin}/resources`,
      publisher: {
        '@type': 'Organization',
        name: 'AVIO CLOUD',
        url: origin,
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Resources', item: `${origin}/resources` },
      ],
    },
  ];

  return (
    <>
      <SEOHead
        title="Resources & Business Guides"
        description="Practical South African business guides on website design pricing, custom software systems, automation, and managed hosting from AVIO CLOUD."
        path="/resources"
        jsonLd={jsonLd}
      />

      {/* Editorial Hero */}
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-18 bg-light-bg dark:bg-gradient-to-b dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[520px] h-[300px] bg-[#35577D]/15 rounded-full blur-[110px] pointer-events-none" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            <span className="text-xs font-mono font-medium text-light-text-muted dark:text-[#7F91A8] tracking-wider uppercase">
              AVIO CLOUD EDITORIAL
            </span>
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-[1.1] text-balance">
              Resources & Business Guides
            </h1>
            <p className="text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed max-w-2xl text-balance">
              Clear, grounded guidance on South African website design pricing, custom business software, workflow automation, and managed digital operations.
            </p>

            {/* Search Bar */}
            <form onSubmit={handleSearchSubmit} className="w-full max-w-xl mt-2">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-light-text-muted dark:text-[#7F91A8] absolute left-4 pointer-events-none" aria-hidden="true" />
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search guides by topic, keyword, or technology..."
                  aria-label="Search resource articles"
                  className="w-full pl-11 pr-28 py-3.5 rounded-full bg-light-surface dark:bg-[#0C1421] border border-light-border dark:border-[#526984]/50 text-sm text-light-text dark:text-[#F1F4F8] placeholder:text-light-text-muted dark:placeholder:text-[#7F91A8] focus:outline-none focus:ring-2 focus:ring-[#FF5A1F]/60 shadow-xs"
                />
                <button
                  type="submit"
                  className="absolute right-1.5 px-5 py-2 rounded-full bg-[#FF5A1F] hover:bg-[#e44e18] text-[#101827] text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer"
                >
                  Search
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Main Catalogue Section */}
      <section className="py-12 sm:py-16 lg:py-20 bg-light-surface dark:bg-[#101827] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Category Filter Strip */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-10 p-1.5 bg-light-bg dark:bg-[#0C1421] rounded-full border border-light-border dark:border-[#526984]/40 w-fit mx-auto shadow-xs">
            {availableCategories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => updateFilters({ category, page: 1 })}
                className={`px-4 py-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCategory === category
                    ? 'bg-[#FF5A1F] text-[#101827] font-bold shadow-xs'
                    : 'text-light-text-secondary dark:text-[#7F91A8] hover:text-light-text dark:hover:text-[#F1F4F8] hover:bg-light-surface dark:hover:bg-[#172438]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Active Search / Tag Summary */}
          {(initialQuery.trim() || activeTag.trim() || activeCategory !== 'All') && (
            <div className="flex flex-wrap items-center justify-between gap-3 mb-8 pb-4 border-b border-light-border dark:border-[#526984]/30">
              <div className="flex flex-wrap items-center gap-2 text-xs text-light-text-secondary dark:text-[#AAB7C7]">
                <span>
                  Showing <strong className="text-light-text dark:text-[#F1F4F8]">{pagination.total}</strong>{' '}
                  {pagination.total === 1 ? 'guide' : 'guides'}
                </span>
                {activeCategory !== 'All' && (
                  <span className="font-mono text-[#FF5A1F]">in {activeCategory}</span>
                )}
                {initialQuery.trim() && (
                  <span className="font-mono">matching "{initialQuery.trim()}"</span>
                )}
                {activeTag.trim() && (
                  <span className="font-mono">tagged #{activeTag.trim()}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  navigate('/resources');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-text-secondary dark:text-[#AAB7C7] hover:text-[#FF5A1F] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reset filters</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-3xl overflow-hidden bg-light-bg dark:bg-[#172438]/60 border border-light-border dark:border-[#526984]/30 animate-pulse"
                >
                  <div className="aspect-[16/9] bg-light-border/60 dark:bg-[#0C1421]" />
                  <div className="p-7 space-y-3">
                    <div className="h-3 w-40 rounded bg-light-border/70 dark:bg-[#223650]" />
                    <div className="h-6 w-5/6 rounded bg-light-border/70 dark:bg-[#223650]" />
                    <div className="h-4 w-full rounded bg-light-border/50 dark:bg-[#223650]/70" />
                    <div className="h-4 w-3/4 rounded bg-light-border/50 dark:bg-[#223650]/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="max-w-xl mx-auto text-center p-8 rounded-3xl bg-light-bg dark:bg-[#172438] border border-light-border dark:border-[#526984]/40">
              <h2 className="text-lg font-bold text-light-text dark:text-[#F1F4F8] mb-2">
                Unable to load guides
              </h2>
              <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7] mb-5">{error}</p>
              <button
                type="button"
                onClick={() => updateFilters({})}
                className="btn-mirage-primary text-xs px-5 py-2.5 cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : (
            <div className="space-y-14">
              {/* Featured Spotlight */}
              {featured.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <span className="text-xs font-mono font-semibold uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">
                      Featured Guides
                    </span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-7">
                    {featured.map((article) => (
                      <Link
                        key={article.id}
                        href={`/resources/${article.slug}`}
                        className="group flex flex-col rounded-3xl overflow-hidden bg-light-bg dark:bg-[#172438]/85 border border-light-border dark:border-[#526984]/35 hover:border-[#FF5A1F]/60 transition-all duration-200 shadow-xs"
                      >
                        <ResourceCover
                          article={article}
                          failedImages={failedImages}
                          onImageError={markImageFailed}
                        />
                        <div className="p-7 sm:p-8 flex flex-col justify-between flex-1 gap-5">
                          <div className="space-y-3">
                            <p className="text-xs font-mono text-light-text-muted dark:text-[#7F91A8]">
                              {article.category} · {formatSastDateOnly(article.publishedAt)} · {article.readingTimeMinutes} min read
                            </p>
                            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-light-text dark:text-[#F1F4F8] group-hover:text-[#FF5A1F] transition-colors">
                              {article.title}
                            </h2>
                            <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed line-clamp-3">
                              {article.excerpt}
                            </p>
                          </div>
                          <div className="pt-4 border-t border-light-border dark:border-[#526984]/25 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] group-hover:text-[#FF5A1F] transition-colors">
                            <span>Read guide</span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* All Published Guides */}
              {articles.length === 0 ? (
                <div className="max-w-xl mx-auto text-center p-10 rounded-3xl bg-light-bg dark:bg-[#172438]/70 border border-light-border dark:border-[#526984]/35">
                  <BookOpen className="w-8 h-8 text-[#FF5A1F] mx-auto mb-3" />
                  <h2 className="text-xl font-bold text-light-text dark:text-[#F1F4F8] mb-2">
                    No matching guides found
                  </h2>
                  <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7] mb-6">
                    Try clearing your search query or switching to another topic category.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput('');
                      navigate('/resources');
                    }}
                    className="btn-mirage-primary text-xs px-6 py-2.5 cursor-pointer"
                  >
                    View All Guides
                  </button>
                </div>
              ) : (
                <div>
                  {featured.length > 0 && (
                    <div className="flex items-center justify-between mb-6">
                      <span className="text-xs font-mono font-semibold uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">
                        All Published Guides
                      </span>
                    </div>
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                    {articles.map((article) => (
                      <Link
                        key={article.id}
                        href={`/resources/${article.slug}`}
                        className="group flex flex-col rounded-3xl overflow-hidden bg-light-bg dark:bg-[#172438]/75 border border-light-border dark:border-[#526984]/30 hover:border-[#FF5A1F]/55 transition-all duration-200 shadow-xs"
                      >
                        <ResourceCover
                          article={article}
                          failedImages={failedImages}
                          onImageError={markImageFailed}
                        />
                        <div className="p-6 sm:p-7 flex flex-col justify-between flex-1 gap-5">
                          <div className="space-y-2.5">
                            <p className="text-[11px] font-mono text-light-text-muted dark:text-[#7F91A8]">
                              {article.category} · {formatSastDateOnly(article.publishedAt)} · {article.readingTimeMinutes} min read
                            </p>
                            <h3 className="text-lg font-bold tracking-tight text-light-text dark:text-[#F1F4F8] group-hover:text-[#FF5A1F] transition-colors leading-snug">
                              {article.title}
                            </h3>
                            <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed line-clamp-3">
                              {article.excerpt}
                            </p>
                          </div>
                          <div className="pt-4 border-t border-light-border dark:border-[#526984]/25 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] group-hover:text-[#FF5A1F] transition-colors">
                            <span>Read guide</span>
                            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>

                  {/* Pagination */}
                  {pagination.totalPages > 1 && (
                    <div className="mt-12 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        disabled={pagination.page <= 1}
                        onClick={() => updateFilters({ page: pagination.page - 1 })}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-light-border dark:border-[#526984]/40 text-xs font-semibold text-light-text dark:text-[#F1F4F8] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-[#FF5A1F]"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>Previous</span>
                      </button>
                      <span className="text-xs font-mono text-light-text-muted dark:text-[#7F91A8]">
                        Page {pagination.page} of {pagination.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={pagination.page >= pagination.totalPages}
                        onClick={() => updateFilters({ page: pagination.page + 1 })}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-light-border dark:border-[#526984]/40 text-xs font-semibold text-light-text dark:text-[#F1F4F8] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed hover:border-[#FF5A1F]"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Consultation CTA */}
      <section className="py-16 sm:py-20 bg-light-bg dark:bg-gradient-to-b dark:from-[#101827] dark:to-[#0C1421] text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-5">
          <span className="text-xs font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">
            Build With AVIO CLOUD
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight text-balance">
            Need help scoping a website, system, or ongoing management plan?
          </h2>
          <p className="text-base text-light-text-secondary dark:text-[#AAB7C7] max-w-xl leading-relaxed text-balance">
            Explore transparent ZAR pricing for websites and hosting management, or start a direct project enquiry.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link href="/website-design" className="btn-mirage-secondary text-xs px-6 py-3">
              Website & System Design
            </Link>
            <Link href="/managed-hosting" className="btn-mirage-secondary text-xs px-6 py-3">
              Managed Hosting Plans
            </Link>
            <Link href="/contact" className="btn-mirage-primary text-xs px-6 py-3 gap-2">
              <span>Request a Consultation</span>
              <ArrowRight className="w-4 h-4 text-current" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
