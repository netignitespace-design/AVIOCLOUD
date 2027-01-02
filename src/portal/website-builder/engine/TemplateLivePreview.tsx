"use client";

import React from 'react';
import { AvioPageRenderer } from './AvioPageRenderer';
import { AvioSiteRenderer } from './AvioSiteRenderer';
import { createEmptyAvioPageDocument } from './document';
import type { AvioPageDocument, AvioSiteManifest } from './types';
import { AVIO_PAGE_LAYOUTS } from './siteStarters';
import { createAvioSiteStarter } from './siteStarters';
import { createAvioTemplateSubtree } from './templates';

export type TemplateLivePreviewKind = 'section' | 'header' | 'footer' | 'page' | 'website';

type TemplateLivePreviewProps = {
  kind: TemplateLivePreviewKind;
  templateId: string;
  label: string;
  viewport?: 'desktop' | 'tablet' | 'mobile';
  document?: AvioPageDocument;
  resolveAsset?: (assetId: string) => string | undefined;
};

function safePreviewId(value: string) {
  return value.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 72);
}

/**
 * Renders the actual AVIO document used by a template instead of a decorative
 * wireframe. Preview IDs are deterministic and isolated from customer content.
 */
export function TemplateLivePreview({ kind, templateId, label, viewport = 'desktop', document, resolveAsset }: TemplateLivePreviewProps) {
  const previewWidth = viewport === 'mobile' ? '390px' : viewport === 'tablet' ? '768px' : '100%';
  const preview = React.useMemo(() => {
    if (document) return { pages: [document], site: null as AvioSiteManifest | null };
    const safeId = safePreviewId(templateId);
    let pageCounter = 0;
    let nodeCounter = 0;
    const createPageId = () => 'preview_' + safeId + '_page_' + pageCounter++;
    const createNodeId = () => 'preview_' + safeId + '_node_' + nodeCounter++;

    if (kind === 'website') {
      try {
        const result = createAvioSiteStarter(
          templateId,
          'preview_' + safeId + '_site',
          createPageId,
          createNodeId,
        );
        const orderedPages = [...result.pages].sort((a, b) => a.order - b.order);
        return orderedPages.length ? { pages: orderedPages.map((page) => page.document), site: result.manifest } : null;
      } catch {
        return null;
      }
    }

    const page = createEmptyAvioPageDocument('preview_' + safeId, createNodeId);
    if (kind === 'page') {
      const layout = AVIO_PAGE_LAYOUTS.find((item) => item.id === templateId);
      if (!layout) return null;
      for (const sectionId of layout.sections) {
        const subtree = createAvioTemplateSubtree(sectionId, createNodeId);
        Object.assign(page.nodes, subtree.nodes);
        page.nodes[page.rootNodeId].slots.content.push(subtree.rootId);
      }
    } else {
      const subtree = createAvioTemplateSubtree(templateId, createNodeId);
      Object.assign(page.nodes, subtree.nodes);
      page.nodes[page.rootNodeId].slots.content.push(subtree.rootId);
    }
    return { page, site: null };
  }, [kind, templateId, document]);

  if (!preview) {
    return <div className="avio-native-template-live-preview avio-native-template-live-preview--fallback" role="img" aria-label={label + ' preview unavailable'} />;
  }

  return (
    <div className="avio-native-template-live-preview" role="img" aria-label={label + ' preview'}>
      <div className="avio-native-template-live-preview__viewport" aria-hidden="true" style={{ width: previewWidth, maxWidth: '100%' }}>
        <div className="avio-native-template-live-preview__surface">
          {preview.pages.map((page) => preview.site
            ? <AvioSiteRenderer key={page.pageId} page={page} site={preview.site} />
            : <AvioPageRenderer key={page.pageId} document={page} resolveAsset={resolveAsset} />)}
        </div>
      </div>
    </div>
  );
}
