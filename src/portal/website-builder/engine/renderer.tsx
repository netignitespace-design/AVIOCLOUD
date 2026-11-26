import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AvioPageRenderer } from './AvioPageRenderer';
import { validateAvioPageDocument } from './document';
import { validateAvioSiteTheme } from './theme';
import { composeAvioPageWithGlobalParts } from './site';
import type { AvioPageDocument, AvioSiteManifest, AvioSiteTheme } from './types';

/**
 * Server/static rendering entry point.
 *
 * The interactive canvas and published markup deliberately share the exact
 * same AVIO node renderer. This module does not introduce a second component
 * implementation or depend on the legacy Puck document format.
 */
export { AvioPageRenderer } from './AvioPageRenderer';

const AVIO_PUBLISHED_STYLES = "*{box-sizing:border-box}\nhtml{scroll-behavior:smooth}\nbody{margin:0;font-family:var(--avio-font-body,Inter,ui-sans-serif,system-ui,sans-serif);color:var(--avio-color-text,#172438);background:#fff}\nimg,video,iframe{max-width:100%}\n.avio-native-page-root{width:100%;min-height:100%;font-family:var(--avio-font-body,Inter,ui-sans-serif,system-ui,sans-serif);color:var(--avio-color-text,#172438)}\n.avio-native-section{width:100%;padding-block:var(--avio-space-section,72px)}\n.avio-native-container{width:100%;max-width:var(--avio-width-default,1200px);margin-inline:auto}\n.avio-native-stack{display:flex;flex-direction:column;min-width:0}\n.avio-native-grid{display:grid;min-width:0}\n.avio-native-flex{display:flex;min-width:0}\n.avio-native-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 20px;border-radius:var(--avio-radius-button,8px);font-size:14px;font-weight:600;text-decoration:none}\n.avio-native-button--primary{background:var(--avio-color-primary,#172438);color:var(--avio-color-on-primary,#fff)}\n.avio-native-button--secondary{background:var(--avio-color-surface,#edf2f7);color:var(--avio-color-text,#172438)}\n.avio-native-button--outline{border:1px solid var(--avio-color-primary,#172438);color:var(--avio-color-primary,#172438)}\n.avio-native-button--text{padding-inline:0;color:var(--avio-color-primary,#172438)}\n.avio-native-image{display:block;width:100%;height:auto;object-fit:cover}\n.avio-native-image-figure{margin:0;max-width:100%}\n.avio-native-image-figure img{display:block;width:100%;height:auto;object-fit:cover}\n.avio-native-image-figure figcaption{padding-top:8px;color:#64748b;font-size:12px;line-height:1.5}\n.avio-native-image-placeholder{min-height:120px;display:grid;place-items:center;background:var(--avio-color-surface,#edf0f4);color:#8a94a2}\n.avio-native-navigation{width:100%;display:flex;align-items:center;justify-content:space-between;gap:20px;padding:18px 5%}\n.avio-native-navigation nav,.avio-native-footer nav{display:flex;align-items:center;gap:20px;flex-wrap:wrap}\n.avio-native-navigation a,.avio-native-footer a{color:inherit;text-decoration:none}\n.avio-native-navigation__brand{font-size:17px;font-weight:700}\n.avio-native-navigation--centered{flex-direction:column;justify-content:center;text-align:center}\n.avio-native-navigation--centered nav,.avio-native-footer--centered nav{justify-content:center}\n.avio-native-navigation--pill nav a{padding:8px 13px;border-radius:999px;background:#f1f4f8}\n.avio-native-footer{display:flex;align-items:flex-start;justify-content:space-between;gap:28px;flex-wrap:wrap;padding:44px 5%}\n.avio-native-footer__brand{max-width:360px}\n.avio-native-footer__brand p{font-size:12px;line-height:1.7;opacity:.75}\n.avio-native-footer--centered{flex-direction:column;align-items:center;text-align:center}\n.avio-native-footer--minimal{align-items:center}\n.avio-native-footer--minimal .avio-native-footer__brand p{display:none}\n.avio-native-progress{display:grid;gap:8px;min-width:0}\n.avio-native-progress__label{display:flex;justify-content:space-between;gap:12px;font-size:13px;font-weight:600}\n.avio-native-progress__track{width:100%;overflow:hidden;border-radius:999px}\n.avio-native-embed{position:relative;width:100%;overflow:hidden;border-radius:12px;background:#eef2f6}\n.avio-native-embed--video{aspect-ratio:16/9}\n.avio-native-embed iframe{display:block;width:100%;border:0}\n.avio-native-embed--video iframe{position:absolute;inset:0;height:100%}\n.avio-native-embed--map iframe{width:100%;min-height:180px}\n.avio-native-embed-placeholder{display:grid;place-items:center;min-height:180px;padding:24px;border:1px dashed #c7d0dc;border-radius:12px;background:#f8fafc;color:#64748b;text-align:center}\n.avio-native-rich-text a{color:var(--avio-color-secondary,#e65a25)}\n@media(max-width:767px){.avio-native-navigation{align-items:flex-start;flex-direction:column;gap:14px;padding:18px}.avio-native-navigation nav{gap:12px}.avio-native-footer{flex-direction:column;padding:32px 20px}}";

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

export function renderAvioDocumentToHtml(document: AvioPageDocument, theme?: AvioSiteTheme) {
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) {
    throw new Error('Cannot render invalid AVIO page: ' + validation.issues.map((issue) => issue.message).join(' '));
  }
  if (theme) {
    const themeValidation = validateAvioSiteTheme(theme);
    if (!themeValidation.valid) throw new Error('Cannot render invalid AVIO theme: ' + themeValidation.issues.join(' '));
  }
  const markup = renderToStaticMarkup(<AvioPageRenderer document={document} theme={theme} />);
  return buildHtmlDocument(markup, document);
}

export function renderAvioSiteToHtml(page: AvioPageDocument, site: AvioSiteManifest) {
  const composed = composeAvioPageWithGlobalParts(page, site);
  const validation = validateAvioPageDocument(composed);
  if (!validation.valid) {
    throw new Error('Cannot render invalid AVIO site page: ' + validation.issues.map((issue) => issue.message).join(' '));
  }
  const markup = renderToStaticMarkup(<AvioPageRenderer document={composed} theme={site.theme} />);
  return buildHtmlDocument(markup, page, site);
}
