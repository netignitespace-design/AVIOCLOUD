import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AvioPageRenderer } from './AvioPageRenderer';
import { validateAvioPageDocument } from './document';
import { validateAvioSiteTheme } from './theme';
import { composeAvioPageWithGlobalParts } from './site';
import type { AvioPageDocument, AvioSiteManifest, AvioSiteTheme } from './types';
import { AVIO_PUBLISHED_STYLES } from './publishedStyles';

/**
 * Server/static rendering entry point.
 *
 * The interactive canvas and published markup deliberately share the exact
 * same AVIO node renderer. This module does not introduce a second component
 * implementation or depend on the legacy Puck document format.
 */
export { AvioPageRenderer } from './AvioPageRenderer';


function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function safeHeadUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('https://') || value.includes(String.fromCharCode(92))) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function buildHtmlDocument(markup: string, page: AvioPageDocument, site?: AvioSiteManifest): string {
  const pageSettings = page.settings ?? {};
  const siteSettings = site?.settings ?? {};
  const titleValue = pageSettings.title ?? siteSettings.siteName ?? 'Website';
  const descriptionValue = pageSettings.seoDescription ?? siteSettings.description ?? '';
  const title = typeof titleValue === 'string' ? titleValue : 'Website';
  const description = typeof descriptionValue === 'string' ? descriptionValue : '';
  const languageValue = siteSettings.language;
  const language = typeof languageValue === 'string' && languageValue.length <= 20 ? languageValue : 'en';
  const canonical = safeHeadUrl(pageSettings.canonicalUrl ?? siteSettings.canonicalUrl);
  const favicon = safeHeadUrl(siteSettings.faviconUrl);
  const stylesheet = safeHeadUrl(siteSettings.stylesheetUrl);
  const primary = typeof site?.theme.colors.primary === 'string' ? site.theme.colors.primary : '#172438';
  const head = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<style>' + AVIO_PUBLISHED_STYLES + '</style>',
    '<meta name="theme-color" content="' + escapeHtml(primary) + '">',
    '<title>' + escapeHtml(title) + '</title>',
    description ? '<meta name="description" content="' + escapeHtml(description) + '">' : '',
    canonical ? '<link rel="canonical" href="' + escapeHtml(canonical) + '">' : '',
    favicon ? '<link rel="icon" href="' + escapeHtml(favicon) + '">' : '',
    stylesheet ? '<link rel="stylesheet" href="' + escapeHtml(stylesheet) + '">' : '',
  ].filter(Boolean).join('');
  return '<!doctype html><html lang="' + escapeHtml(language) + '"><head>' + head + '</head><body>' + markup + '</body></html>';
}

export function renderAvioDocumentToHtml(
  document: AvioPageDocument,
  theme?: AvioSiteTheme,
  resolveAsset?: (assetId: string) => string | undefined,
) {
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) {
    throw new Error('Cannot render invalid AVIO page: ' + validation.issues.map((issue) => issue.message).join(' '));
  }
  if (theme) {
    const themeValidation = validateAvioSiteTheme(theme);
    if (!themeValidation.valid) throw new Error('Cannot render invalid AVIO theme: ' + themeValidation.issues.join(' '));
  }
  const markup = renderToStaticMarkup(<AvioPageRenderer document={document} theme={theme} resolveAsset={resolveAsset} />);
  return buildHtmlDocument(markup, document);
}

export function renderAvioSiteToHtml(page: AvioPageDocument, site: AvioSiteManifest, resolveAsset?: (assetId: string) => string | undefined) {
  const composed = composeAvioPageWithGlobalParts(page, site);
  const validation = validateAvioPageDocument(composed);
  if (!validation.valid) {
    throw new Error('Cannot render invalid AVIO site page: ' + validation.issues.map((issue) => issue.message).join(' '));
  }
  const markup = renderToStaticMarkup(<AvioPageRenderer document={composed} theme={site.theme} resolveAsset={resolveAsset} />);
  return buildHtmlDocument(markup, page, site);
}
