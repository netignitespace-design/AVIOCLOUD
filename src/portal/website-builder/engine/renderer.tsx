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

export function renderAvioDocumentToHtml(document: AvioPageDocument, theme?: AvioSiteTheme) {
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) {
    throw new Error('Cannot render invalid AVIO page: ' + validation.issues.map((issue) => issue.message).join(' '));
  }
  if (theme) {
    const themeValidation = validateAvioSiteTheme(theme);
    if (!themeValidation.valid) throw new Error('Cannot render invalid AVIO theme: ' + themeValidation.issues.join(' '));
  }
  return '<!doctype html>' + renderToStaticMarkup(
    <AvioPageRenderer document={document} theme={theme} />,
  );
}


export function renderAvioSiteToHtml(page: AvioPageDocument, site: AvioSiteManifest) {
  const composed = composeAvioPageWithGlobalParts(page, site);
  const validation = validateAvioPageDocument(composed);
  if (!validation.valid) {
    throw new Error('Cannot render invalid AVIO site page: ' + validation.issues.map((issue) => issue.message).join(' '));
  }
  return '<!doctype html>' + renderToStaticMarkup(
    <AvioPageRenderer document={composed} theme={site.theme} />,
  );
}
