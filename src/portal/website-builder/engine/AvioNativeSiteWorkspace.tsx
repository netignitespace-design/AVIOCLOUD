"use client";

import React from 'react';
import { AvioNativeEditor, type AvioNativePageOption } from './AvioNativeEditor';
import { createEmptyAvioPageDocument } from './document';
import { createEmptyAvioSiteManifest } from './site';
import type { AvioAsset, AvioPageDocument, AvioSiteManifest } from './types';

export type AvioNativeSiteWorkspaceProps = {
  initialPages: AvioPageDocument[];
  initialSiteManifest?: AvioSiteManifest;
  siteName: string;
  onSave?: (pages: AvioPageDocument[], site: AvioSiteManifest) => Promise<void> | void;
  onExit?: () => void;
  assets?: AvioAsset[];
  onUploadAsset?: (file: File) => Promise<AvioAsset>;
  onDeleteAsset?: (assetId: string) => Promise<void> | void;
  resolveAsset?: (assetId: string) => string | undefined;
};

const makeId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto
  ? crypto.randomUUID()
  : 'avio-' + Date.now() + '-' + Math.random().toString(36).slice(2, 10);

function pageSlug(title: string, existing: AvioPageDocument[]): string {
  const base = title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'page';
  const used = new Set(existing.map((page) => String(page.settings?.slug ?? '').toLowerCase()).filter(Boolean));
  if (!used.has(base)) return base;
  let suffix = 2;
  while (used.has(base + '-' + suffix)) suffix += 1;
  return base + '-' + suffix;
}

export function AvioNativeSiteWorkspace({
  initialPages,
  initialSiteManifest,
  siteName,
  onSave,
  onExit,
  assets,
  onUploadAsset,
  onDeleteAsset,
  resolveAsset,
}: AvioNativeSiteWorkspaceProps) {
  const [pages, setPages] = React.useState<AvioPageDocument[]>(() => initialPages.length ? initialPages : [createEmptyAvioPageDocument('home', makeId)]);
  const [currentPageId, setCurrentPageId] = React.useState(() => initialPages[0]?.pageId ?? 'home');
  const [workspaceDirty, setWorkspaceDirty] = React.useState(false);
  const [site, setSite] = React.useState<AvioSiteManifest>(() => initialSiteManifest ?? {
    ...createEmptyAvioSiteManifest(
      (siteName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'avio-site').slice(0, 100),
      initialPages[0]?.pageId ?? 'home',
    ),
    pageOrder: (initialPages.length ? initialPages : [createEmptyAvioPageDocument('home', makeId)]).map((page) => page.pageId),
  });

  const activePage = pages.find((page) => page.pageId === currentPageId) ?? pages[0];
  const pageOptions: AvioNativePageOption[] = pages.map((page, index) => ({
    id: page.pageId,
    title: typeof page.settings?.title === 'string' ? page.settings.title : 'Untitled page',
    slug: typeof page.settings?.slug === 'string' ? page.settings.slug : page.pageId,
    is_homepage: index === 0,
  }));

  const handleDocumentChange = React.useCallback((document: AvioPageDocument, nextSite: AvioSiteManifest) => {
    setPages((current) => current.map((page) => page.pageId === document.pageId ? document : page));
    setSite((current) => ({ ...nextSite, pageOrder: current.pageOrder }));
  }, []);

  const handleDirtyChange = React.useCallback((dirty: boolean) => {
    if (dirty) setWorkspaceDirty(true);
  }, []);

  const handleSelectPage = React.useCallback((pageId: string) => {
    if (pages.some((page) => page.pageId === pageId)) setCurrentPageId(pageId);
  }, [pages]);

  const handleCreatePage = React.useCallback((title: string) => {
    const pageId = 'page-' + makeId();
    const document = createEmptyAvioPageDocument(pageId, makeId);
    document.settings = { title, slug: pageSlug(title, pages), seoDescription: '' };
    setPages((current) => [...current, document]);
    setSite((current) => ({ ...current, pageOrder: [...current.pageOrder, pageId] }));
    setCurrentPageId(pageId);
  }, [pages]);

  const handleDeletePage = React.useCallback((pageId: string) => {
    if (pages.length <= 1) return;
    if (pages[0]?.pageId === pageId) return;
    const page = pages.find((item) => item.pageId === pageId);
    if (!page) return;
    if (typeof window !== 'undefined' && !window.confirm('Delete "' + (page.settings?.title ?? 'this page') + '"? This removes it from the current site draft.')) return;
    const nextPages = pages.filter((item) => item.pageId !== pageId);
    setPages(nextPages);
    setSite((current) => ({ ...current, pageOrder: nextPages.map((item) => item.pageId) }));
    if (currentPageId === pageId) setCurrentPageId(nextPages[0].pageId);
  }, [pages, currentPageId]);

  const handleSave = React.useCallback(async (document: AvioPageDocument, updatedSite: AvioSiteManifest) => {
    const nextPages = pages.map((page) => page.pageId === document.pageId ? document : page);
    const nextSite = { ...updatedSite, pageOrder: nextPages.map((page) => page.pageId) };
    setPages(nextPages);
    setSite(nextSite);
    await onSave?.(nextPages, nextSite);
    setWorkspaceDirty(false);
  }, [pages, onSave]);

  if (!activePage) return null;

  return (
    <AvioNativeEditor
      initialDocument={activePage}
      initialSiteManifest={site}
      pageTitle={typeof activePage.settings?.title === 'string' ? activePage.settings.title : 'Untitled page'}
      siteName={siteName}
      pages={pageOptions}
      currentPageId={currentPageId}
      previewPages={pages}
      onSelectPage={handleSelectPage}
      onCreatePage={handleCreatePage}
      onDeletePage={handleDeletePage}
      onDocumentChange={handleDocumentChange}
      onDirtyChange={handleDirtyChange}
      externalDirty={workspaceDirty}
      onSave={onSave ? handleSave : undefined}
      onExit={onExit}
      assets={assets}
      onUploadAsset={onUploadAsset}
      onDeleteAsset={onDeleteAsset}
      resolveAsset={resolveAsset}
      saveStatus={onSave ? undefined : 'Sandbox · changes stay in this preview'}
    />
  );
}
