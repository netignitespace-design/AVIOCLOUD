import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AvioSiteRenderer } from './AvioSiteRenderer';
import { validateAvioPageDocument } from './document';
import { validateAvioSiteManifest } from './site';
import type { AvioPageDocument, AvioSiteManifest } from './types';
import { AVIO_PUBLISHED_STYLES } from './publishedStyles';

export type AvioExportPage = {
  id: string;
  slug: string;
  title: string;
  isHomepage?: boolean;
  document: AvioPageDocument;
};

export type AvioSiteExportOptions = {
  generatedAt?: string;
  /** Resolve asset IDs to durable public URLs for the target deployment. Never pass expiring editor preview URLs. */
  resolveAsset?: (assetId: string) => string | undefined;
};

export type AvioSiteExport = {
  schemaVersion: 1;
  siteId: string;
  generatedAt: string;
  pageCount: number;
  totalBytes: number;
  files: Record<string, string>;
};


function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeSlug(value: string) {
  const slug = value.trim().toLowerCase();
  if (!slug || ['index', '404', 'assets', 'api', 'sitemap', 'robots', '.well-known'].includes(slug) || slug.startsWith('/') || slug.includes('..')) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

function safeLanguage(value: unknown) {
  return typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(value) ? value : 'en';
}

function safeCanonicalBase(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+(?::\d{2,5})?$/i.test(trimmed)) return undefined;
  return trimmed;
}

function renderPage(page: AvioExportPage, site: AvioSiteManifest, canonicalBase?: string, resolveAsset?: (assetId: string) => string | undefined) {
  const title = typeof page.document.settings?.title === 'string' && page.document.settings.title.trim()
    ? page.document.settings.title.trim()
    : page.title;
  const description = typeof page.document.settings?.seoDescription === 'string'
    ? page.document.settings.seoDescription.trim()
    : '';
  const language = safeLanguage(site.settings.language);
  const path = page.isHomepage ? '/' : '/' + page.slug + '/';
  const canonical = canonicalBase ? '<link rel="canonical" href="' + escapeHtml(canonicalBase + path) + '">' : '';
  const favicon = typeof site.settings.faviconUrl === 'string' && /^https:\/\//i.test(site.settings.faviconUrl)
    ? '<link rel="icon" href="' + escapeHtml(site.settings.faviconUrl) + '">'
    : '';
  const descriptionTag = description ? '<meta name="description" content="' + escapeHtml(description) + '">' : '';
  const openGraph = [
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="' + escapeHtml(title) + '">',
    description ? '<meta property="og:description" content="' + escapeHtml(description) + '">' : '',
  ].join('');
  const body = renderToStaticMarkup(
    <AvioSiteRenderer page={page.document} site={site} interactive={false} resolveAsset={resolveAsset} />,
  );
  return '<!doctype html><html lang="' + escapeHtml(language) + '"><head>' +
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>' + AVIO_PUBLISHED_STYLES + '</style>' +
    '<title>' + escapeHtml(title) + '</title>' + descriptionTag + openGraph + favicon + canonical +
    '</head><body>' + body + '</body></html>';
}

export function exportAvioSite(
  site: AvioSiteManifest,
  pages: readonly AvioExportPage[],
  options: AvioSiteExportOptions = {},
): AvioSiteExport {
  const siteValidation = validateAvioSiteManifest(site);
  if (!siteValidation.valid) throw new Error('Cannot export invalid site manifest: ' + siteValidation.issues.join(' '));
  if (pages.length === 0) throw new Error('A website must contain at least one page before it can be exported.');

  const ids = new Set<string>();
  const slugs = new Set<string>();
  for (const page of pages) {
    if (!page.id || ids.has(page.id)) throw new Error('Website pages must have unique IDs.');
    ids.add(page.id);
    if (!safeSlug(page.slug) && !page.isHomepage) throw new Error('Invalid page slug: ' + page.slug);
    if (!page.isHomepage) {
      if (slugs.has(page.slug)) throw new Error('Duplicate page slug: ' + page.slug);
      slugs.add(page.slug);
    }
    if (page.document.pageId !== page.id) throw new Error('Page document ID does not match its page record: ' + page.id);
    const validation = validateAvioPageDocument(page.document);
    if (!validation.valid) throw new Error('Cannot export invalid page "' + page.title + '": ' + validation.issues.map((item) => item.message).join(' '));
  }

  const homePages = pages.filter((page) => page.isHomepage);
  if (homePages.length > 1) throw new Error('A website can have only one homepage.');
  const orderedIds = [...new Set(site.pageOrder.filter((id) => ids.has(id)))];
  const ordered = [
    ...orderedIds.map((id) => pages.find((page) => page.id === id)!),
    ...pages.filter((page) => !orderedIds.includes(page.id)),
  ];
  const homepage = homePages[0] ?? ordered[0];
  const canonicalBase = safeCanonicalBase(site.settings.domain);
  const files: Record<string, string> = {};

  for (const page of ordered) {
    const isHomepage = page.id === homepage.id;
    const targetPath = isHomepage ? 'index.html' : page.slug + '/index.html';
    files[targetPath] = renderPage({ ...page, isHomepage }, site, canonicalBase, options.resolveAsset);
  }

  files['404.html'] = '<!doctype html><html lang="' + escapeHtml(safeLanguage(site.settings.language)) + '"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page not found</title></head><body><main><h1>Page not found</h1><p>The page you are looking for could not be found.</p><a href="/">Return home</a></main></body></html>';

  if (canonicalBase) {
    const urls = ordered.map((page) => {
      const path = page.id === homepage.id ? '/' : '/' + page.slug + '/';
      return '<url><loc>' + escapeHtml(canonicalBase + path) + '</loc></url>';
    }).join('');
    files['sitemap.xml'] = '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls + '</urlset>';
    files['robots.txt'] = 'User-agent: *\nAllow: /\nSitemap: ' + canonicalBase + '/sitemap.xml\n';
  }

  const totalBytes = Object.values(files).reduce((total, file) => total + new TextEncoder().encode(file).length, 0);
  return {
    schemaVersion: 1,
    siteId: site.siteId,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    pageCount: ordered.length,
    totalBytes,
    files,
  };
}
