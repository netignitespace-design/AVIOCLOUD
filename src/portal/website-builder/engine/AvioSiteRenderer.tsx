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
  const rootChildren = composedDocument.nodes[composedDocument.rootNodeId]?.slots.content ?? [];
  const headerRootId = site.globalParts.header?.enabled ? rootChildren[0] : undefined;
  const footerRootId = site.globalParts.footer?.enabled ? rootChildren[rootChildren.length - 1] : undefined;
  const globalPartForNode = (nodeId: string): 'header' | 'footer' | undefined => {
    let currentId = nodeId;
    const visited = new Set<string>();
    while (currentId !== composedDocument.rootNodeId && !visited.has(currentId)) {
      visited.add(currentId);
      if (currentId === headerRootId) return 'header';
      if (currentId === footerRootId) return 'footer';
      const parent = Object.values(composedDocument.nodes).find((node) =>
        Object.values(node.slots).some((children) => children.includes(currentId))
      );
      if (!parent) break;
      currentId = parent.id;
    }
    return undefined;
  };
  const protectedGlobalIds = Object.keys(composedDocument.nodes).filter(isGlobalNode);
  return (
    <AvioPageRenderer
      document={composedDocument}
      theme={site.theme}
      {...rendererProps}
      protectedNodeIds={[...(rendererProps.protectedNodeIds ?? []), ...protectedGlobalIds]}
      onSelectNode={(nodeId) => rendererProps.onSelectNode?.(nodeId, globalPartForNode(nodeId))}
      onInlineEdit={(nodeId, property, value) => { if (!isGlobalNode(nodeId)) rendererProps.onInlineEdit?.(nodeId, property, value); }}
      onMoveNode={(sourceId, targetId, position) => { if (!isGlobalNode(sourceId) && !isGlobalNode(targetId)) rendererProps.onMoveNode?.(sourceId, targetId, position); }}
      onRequestAdd={(nodeId) => { if (!isGlobalNode(nodeId)) rendererProps.onRequestAdd?.(nodeId); }}
      onDeleteNode={(nodeId) => { if (!isGlobalNode(nodeId)) rendererProps.onDeleteNode?.(nodeId); }}
      onDuplicateNode={(nodeId) => { if (!isGlobalNode(nodeId)) rendererProps.onDuplicateNode?.(nodeId); }}
      onMoveNodeBy={(nodeId, direction) => { if (!isGlobalNode(nodeId)) rendererProps.onMoveNodeBy?.(nodeId, direction); }}
      onInsertComponent={(type, targetId, position) => { if (!isGlobalNode(targetId)) rendererProps.onInsertComponent?.(type, targetId, position); }}
      onInsertSectionAt={(index) => rendererProps.onInsertSectionAt?.(Math.min(page.nodes[page.rootNodeId]?.slots.content?.length ?? 0, Math.max(0, index - (site.globalParts.header?.enabled ? 1 : 0))))}
      onInsertRowAt={(sectionId) => { if (!isGlobalNode(sectionId)) rendererProps.onInsertRowAt?.(sectionId); }}
    />
  );
}
