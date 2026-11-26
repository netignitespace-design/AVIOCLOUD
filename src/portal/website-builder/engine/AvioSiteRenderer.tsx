"use client";

import React from 'react';
import { AvioPageRenderer, type AvioPageRendererProps } from './AvioPageRenderer';
import { composeAvioPageWithGlobalParts } from './site';
import type { AvioPageDocument, AvioSiteManifest } from './types';

export type AvioSiteRendererProps = Omit<AvioPageRendererProps, 'document'> & {
  page: AvioPageDocument;
  site: AvioSiteManifest;
};

export function AvioSiteRenderer({ page, site, ...rendererProps }: AvioSiteRendererProps) {
  const composedDocument = React.useMemo(
    () => composeAvioPageWithGlobalParts(page, site),
    [page, site],
  );
  return <AvioPageRenderer document={composedDocument} theme={site.theme} {...rendererProps} />;
}
