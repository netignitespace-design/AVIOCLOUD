import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AvioSiteRenderer } from './AvioSiteRenderer';
import { validateAvioPageDocument } from './document';
import { validateAvioSiteManifest } from './site';
import type { AvioPageDocument, AvioSiteManifest } from './types';

export type AvioExportPage = {
  id: string;
  slug: string;
  title: string;
  isHomepage?: boolean;
  document: AvioPageDocument;
};

export type AvioSiteExportOptions = {
  generatedAt?: string;
};

export type AvioSiteExport = {
  schemaVersion: 1;
  siteId: string;
  generatedAt: string;
  pageCount: number;
  totalBytes: number;
  files: Record<string, string>;
};

const AVIO_PUBLISHED_STYLES = "*{box-sizing:border-box}\nhtml{scroll-behavior:smooth}\nbody{margin:0;font-family:var(--avio-font-body,Inter,ui-sans-serif,system-ui,sans-serif);color:var(--avio-color-text,#172438);background:#fff}\nimg,video,iframe{max-width:100%}\n.avio-native-page-root{width:100%;min-height:100%;font-family:var(--avio-font-body,Inter,ui-sans-serif,system-ui,sans-serif);color:var(--avio-color-text,#172438)}\n.avio-native-section{width:100%;padding-block:var(--avio-space-section,72px)}\n.avio-native-container{width:100%;max-width:var(--avio-width-default,1200px);margin-inline:auto}\n.avio-native-stack{display:flex;flex-direction:column;min-width:0}\n.avio-native-grid{display:grid;min-width:0}\n.avio-native-flex{display:flex;min-width:0}\n.avio-native-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 20px;border-radius:var(--avio-radius-button,8px);font-size:14px;font-weight:600;text-decoration:none}\n.avio-native-button--primary{background:var(--avio-color-primary,#172438);color:var(--avio-color-on-primary,#fff)}\n.avio-native-button--secondary{background:var(--avio-color-surface,#edf2f7);color:var(--avio-color-text,#172438)}\n.avio-native-button--outline{border:1px solid var(--avio-color-primary,#172438);color:var(--avio-color-primary,#172438)}\n.avio-native-button--text{padding-inline:0;color:var(--avio-color-primary,#172438)}\n.avio-native-image{display:block;width:100%;height:auto;object-fit:cover}\n.avio-native-image-figure{margin:0;max-width:100%}\n.avio-native-image-figure img{display:block;width:100%;height:auto;object-fit:cover}\n.avio-native-image-figure figcaption{padding-top:8px;color:#64748b;font-size:12px;line-height:1.5}\n.avio-native-image-placeholder{min-height:120px;display:grid;place-items:center;background:var(--avio-color-surface,#edf0f4);color:#8a94a2}\n.avio-native-navigation{width:100%;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 5%}\n.avio-native-navigation nav,.avio-native-footer nav{display:flex;align-items:center;gap:20px;flex-wrap:wrap}\n.avio-native-navigation a,.avio-native-footer a{color:inherit;text-decoration:none}\n.avio-native-navigation__brand{font-size:17px;font-weight:700}\n.avio-native-navigation--centered{flex-direction:column;justify-content:center;text-align:center}\n.avio-native-navigation--centered nav,.avio-native-footer--centered nav{justify-content:center}\n.avio-native-navigation--pill nav a{padding:8px 13px;border-radius:999px;background:#f1f4f8}\n.avio-native-footer{display:flex;align-items:flex-start;justify-content:space-between;gap:28px;flex-wrap:wrap;padding:44px 5%}\n.avio-native-footer__brand{max-width:360px}\n.avio-native-footer__brand p{font-size:12px;line-height:1.7;opacity:.75}\n.avio-native-footer--centered{flex-direction:column;align-items:center;text-align:center}\n.avio-native-footer--minimal{align-items:center}\n.avio-native-footer--minimal .avio-native-footer__brand p{display:none}\n.avio-native-progress{display:grid;gap:8px;min-width:0}\n.avio-native-progress__label{display:flex;justify-content:space-between;gap:12px;font-size:13px;font-weight:600}\n.avio-native-progress__track{width:100%;overflow:hidden;border-radius:999px}\n.avio-native-embed{position:relative;width:100%;overflow:hidden;border-radius:12px;background:#eef2f6}\n.avio-native-embed--video{aspect-ratio:16/9}\n.avio-native-embed iframe{display:block;width:100%;border:0}\n.avio-native-embed--video iframe{position:absolute;inset:0;height:100%}\n.avio-native-embed--map iframe{width:100%;min-height:180px}\n.avio-native-embed-placeholder{display:grid;place-items:center;min-height:180px;padding:24px;border:1px dashed #c7d0dc;border-radius:12px;background:#f8fafc;color:#64748b;text-align:center}\n.avio-native-rich-text a{color:var(--avio-color-secondary,#e65a25)}\n@media(max-width:767px){.avio-native-navigation{align-items:flex-start;flex-direction:column;gap:14px;padding:18px}.avio-native-navigation nav{gap:12px}.avio-native-footer{flex-direction:column;padding:32px 20px}}";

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

function renderPage(page: AvioExportPage, site: AvioSiteManifest, canonicalBase?: string) {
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
    <AvioSiteRenderer page={page.document} site={site} interactive={false} />,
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
    files[targetPath] = renderPage({ ...page, isHomepage }, site, canonicalBase);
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
