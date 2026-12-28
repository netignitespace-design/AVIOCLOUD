"use client";

import React from 'react';
import { AvioPageRenderer, type AvioPageRendererProps } from './AvioPageRenderer.js';
import { composeAvioPageWithGlobalParts } from './site.js';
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
  const isGlobalNode = (nodeId: string) => nodeId.startsWith('global_');
  return (
    <AvioPageRenderer
      document={composedDocument}
      theme={site.theme}
      {...rendererProps}
      onSelectNode={(nodeId) => { if (!isGlobalNode(nodeId)) rendererProps.onSelectNode?.(nodeId); }}
      onInlineEdit={(nodeId, property, value) => { if (!isGlobalNode(nodeId)) rendererProps.onInlineEdit?.(nodeId, property, value); }}
      onMoveNode={(sourceId, targetId, position) => { if (!isGlobalNode(sourceId) && !isGlobalNode(targetId)) rendererProps.onMoveNode?.(sourceId, targetId, position); }}
      onInsertComponent={(type, targetId, position) => { if (!isGlobalNode(targetId)) rendererProps.onInsertComponent?.(type, targetId, position); }}
      onInsertSectionAt={(index) => rendererProps.onInsertSectionAt?.(Math.min(page.nodes[page.rootNodeId]?.slots.content?.length ?? 0, Math.max(0, index - (site.globalParts.header?.enabled ? 1 : 0))))}
      onInsertRowAt={(sectionId) => { if (!isGlobalNode(sectionId)) rendererProps.onInsertRowAt?.(sectionId); }}
    />
  );
}
