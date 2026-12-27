import React from 'react';
import { useRouter } from '../../router/RouterContext';
import { usePortalAuth } from '../../context/PortalAuthContext';
import { PortalLoadingScreen } from '../../components/portal-ui';
import { supabase } from '../../lib/supabase';
import { AvioNativeEditor, type AvioNativeRevisionOption } from '../website-builder/engine/AvioNativeEditor';
import { createEmptyAvioSiteManifest, validateAvioSiteManifest } from '../website-builder/engine/site';
import { createAvioSiteStarter, AVIO_SITE_STARTERS } from '../website-builder/engine/siteStarters';
import { validateAvioPageDocument } from '../website-builder/engine/document';
import { validateAvioAssetFile } from '../website-builder/engine/assets';
import { importLegacyWebsitePage } from '../website-builder/engine/legacyImport';
import type { AvioAsset, AvioPageDocument, AvioSiteManifest } from '../website-builder/engine/types';

type SiteRecord = {
  id: string;
  client_id: string;
  name: string;
  status?: 'draft' | 'published' | 'archived';
  archived_at?: string | null;
  client_profiles?: { business_name?: string; email?: string };
  manifest?: unknown;
  manifest_revision?: number;
};

type AdminClientOption = { id: string; businessName?: string; contactName?: string; email?: string; business_name?: string; contact_name?: string };

type PageRecord = {
  id: string;
  site_id: string;
  slug: string;
  title: string;
  is_homepage?: boolean;
  sort_order?: number;
  revision: number;
  draft_data: unknown;
};
type WebsiteEnquiryRecord = {
  id: string;
  contact_name: string;
  email: string;
  phone?: string | null;
  subject: string;
  message: string;
  form_data?: Record<string, string>;
  source_path?: string | null;
  status: 'new' | 'read' | 'replied' | 'archived' | 'spam';
  created_at: string;
};


const EMPTY_LEGACY_PAGE = { root: { props: {} }, content: [] };

function makeId() {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'avio-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

class WebsiteBuilderApiError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'WebsiteBuilderApiError';
    this.status = status;
    this.code = code;
  }
}

async function websiteBuilderRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!supabase) throw new Error('Your AVIO account connection is unavailable. Please sign in again.');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error('Your session has expired. Sign in again to continue.');
  const response = await fetch('/api/portal' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + data.session.access_token,
      'X-Portal-Role': typeof window !== 'undefined' && window.location.pathname.startsWith('/admin/') ? 'admin' : 'client',
      ...(options.headers || {}),
    },
  });
  const responseText = await response.text();
  let result: any = null;
  try {
    result = responseText ? JSON.parse(responseText) : null;
  } catch {
    const requestId = response.headers.get('x-vercel-id');
    const detail = response.status
      ? `Website Studio API returned a non-JSON response (HTTP ${response.status}).`
      : 'Website Studio API returned an unreadable response.';
    throw new WebsiteBuilderApiError(
      requestId ? `${detail} Reference: ${requestId}` : detail,
      response.status || 502,
      'INVALID_API_RESPONSE',
    );
  }
  if (!response.ok || !result?.success) {
    throw new WebsiteBuilderApiError(result?.error || 'Website Studio request failed.', response.status, result?.code);
  }
  return result as T;
}

function toNativeDocument(data: unknown, pageId: string, fallbackTitle = 'Home'): AvioPageDocument {
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const record = data as Record<string, unknown>;
    if (record.schemaVersion === 1 && typeof record.rootNodeId === 'string' && record.nodes && typeof record.nodes === 'object') {
      const candidate = { ...record, pageId } as AvioPageDocument;
      const validation = validateAvioPageDocument(candidate);
      if (!validation.valid) throw new Error('This saved native page is invalid: ' + validation.issues.map((item) => item.message).join(' '));
      if (typeof candidate.settings?.title !== 'string' || !candidate.settings.title.trim()) {
        candidate.settings = { ...candidate.settings, title: fallbackTitle };
      }
      return candidate;
    }
  }
  const imported = importLegacyWebsitePage(data, pageId, makeId).document;
  if (typeof imported.settings?.title !== 'string' || !imported.settings.title.trim()) {
    imported.settings = { ...imported.settings, title: fallbackTitle };
  }
  return imported;
}

function manifestContentKey(manifest: AvioSiteManifest): string {
  const { pageOrder: _pageOrder, ...siteContent } = manifest;
  return JSON.stringify(siteContent);
}

function toNativeManifest(site: SiteRecord, pageId: string): AvioSiteManifest {
  const stored = site.manifest;
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    const validation = validateAvioSiteManifest(stored);
    if (validation.valid && (stored as AvioSiteManifest).siteId === site.id) return stored as AvioSiteManifest;
    if (Object.keys(stored as Record<string, unknown>).length > 0) {
      throw new Error('The saved site design is invalid. Contact AVIO support before editing this website.');
    }
  }
  return createEmptyAvioSiteManifest(site.id, pageId);
}

export function PortalWebsiteStudioNativeBeta() {
  const { path, previousPath, navigate, getSearchParam } = useRouter();
  const requestedSiteId = getSearchParam('siteId') || '';
  const requestedClientId = getSearchParam('clientId') || '';
  const requestedNewWebsite = getSearchParam('new') === '1';
  const { user } = usePortalAuth();
  const inAdminPortal = path.startsWith('/admin/');
  const isAdmin = inAdminPortal && (user?.role === 'admin' || Boolean(user?.availableRoles?.includes('admin')));
  const exitDestination = React.useMemo(() => {
    if (isAdmin) {
      return previousPath && previousPath.startsWith('/admin/') && !previousPath.startsWith('/admin/website-studio')
        ? previousPath
        : '/admin/websites';
    }
    return previousPath && previousPath.startsWith('/portal/') && !previousPath.startsWith('/portal/website/studio')
      ? previousPath
      : '/portal/website';
  }, [isAdmin, previousPath]);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [site, setSite] = React.useState<SiteRecord | null>(null);
  const [adminClients, setAdminClients] = React.useState<AdminClientOption[]>([]);
  const [selectedClientId, setSelectedClientId] = React.useState('');
  const [allSites, setAllSites] = React.useState<SiteRecord[]>([]);
  const [pages, setPages] = React.useState<PageRecord[]>([]);
  const [page, setPage] = React.useState<PageRecord | null>(null);
  const [document, setDocument] = React.useState<AvioPageDocument | null>(null);
  const [manifest, setManifest] = React.useState<AvioSiteManifest | null>(null);
  const [manifestBaseline, setManifestBaseline] = React.useState<string>('');
  const [assets, setAssets] = React.useState<AvioAsset[]>([]);
  const [showEnquiries, setShowEnquiries] = React.useState(false);
  const [enquiries, setEnquiries] = React.useState<WebsiteEnquiryRecord[]>([]);
  const [enquiriesLoading, setEnquiriesLoading] = React.useState(false);
  const [enquiriesError, setEnquiriesError] = React.useState('');
  const [hasChanges, setHasChanges] = React.useState(false);
  const dirtyRef = React.useRef(false);
  const savingRef = React.useRef(false);
  const enquiriesSiteIdRef = React.useRef('');
  const workspaceLoadIdRef = React.useRef(0);
  const [errorMessage, setErrorMessage] = React.useState('');
  const [saveMessage, setSaveMessage] = React.useState('Loading native editor');

  const installPage = React.useCallback((nextPage: PageRecord, nextSite: SiteRecord) => {
    const nextDocument = toNativeDocument(nextPage.draft_data, nextPage.id, nextPage.title);
    const nextManifest = toNativeManifest(nextSite, nextPage.id);
    setPage(nextPage);
    setDocument(nextDocument);
    setManifest(nextManifest);
    setManifestBaseline(JSON.stringify(nextManifest));
    dirtyRef.current = false;
    setHasChanges(false);
    setErrorMessage('');
    setSaveMessage('All changes saved');
  }, []);

  const loadSiteWorkspace = React.useCallback(async (selectedSite: SiteRecord) => {
    const loadId = ++workspaceLoadIdRef.current;
    setLoading(true);
    enquiriesSiteIdRef.current = selectedSite.id;
    setShowEnquiries(false);
    setEnquiries([]);
    setEnquiriesError('');
    setEnquiriesLoading(false);
    // Clear the previous site's editor state before changing the visible site context.
    // This prevents old page content from appearing under the newly selected website.
    setPages([]);
    setPage(null);
    setDocument(null);
    setManifest(null);
    setAssets([]);
    dirtyRef.current = false;
    setHasChanges(false);
    setErrorMessage('');
    setSite(selectedSite);
    setSelectedClientId(selectedSite.client_id);
    setSelectedSiteId(selectedSite.id);
    if (selectedSite.status === 'archived') {
      setSaveMessage('Website is archived');
      setLoading(false);
      return;
    }
    try {
      const assetResult = await websiteBuilderRequest<{ assets: AvioAsset[] }>('/website-builder/sites/' + selectedSite.id + '/assets').catch(() => ({ assets: [] }));
      if (workspaceLoadIdRef.current !== loadId) return;
      setAssets(assetResult.assets || []);
      const pagesResult = await websiteBuilderRequest<{ pages: PageRecord[] }>('/website-builder/sites/' + selectedSite.id + '/pages');
      if (workspaceLoadIdRef.current !== loadId) return;
      const loadedPages = pagesResult.pages || [];
      setPages(loadedPages);
      let selectedPage = loadedPages.find((item) => item.is_homepage) ?? loadedPages[0] ?? null;
      if (!selectedPage) {
        const created = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/sites/' + selectedSite.id + '/pages', {
          method: 'POST',
          body: JSON.stringify({ title: 'Home', slug: 'home', data: EMPTY_LEGACY_PAGE }),
        });
        selectedPage = created.page;
        if (workspaceLoadIdRef.current !== loadId) return;
        setPages([created.page]);
      } else {
        const loaded = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + selectedPage.id);
        if (workspaceLoadIdRef.current !== loadId) return;
        selectedPage = loaded.page;
      }
      if (workspaceLoadIdRef.current !== loadId) return;
      installPage(selectedPage, selectedSite);
    } catch (error) {
      if (workspaceLoadIdRef.current === loadId) throw error;
    } finally {
      if (workspaceLoadIdRef.current === loadId) setLoading(false);
    }
  }, [installPage]);

  const [selectedSiteId, setSelectedSiteId] = React.useState('');

  React.useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        let clients: AdminClientOption[] = [];
        if (isAdmin) {
          const clientResult = await websiteBuilderRequest<{ clients: AdminClientOption[] }>('/admin/clients');
          clients = clientResult.clients || [];
          if (!active) return;
          setAdminClients(clients);
        }
        const result = await websiteBuilderRequest<{ sites: SiteRecord[] }>('/website-builder/sites');
        if (!active) return;
        const loadedSites = result.sites || [];
        setAllSites(loadedSites);
        const requestedSite = requestedSiteId ? loadedSites.find((item) => item.id === requestedSiteId) : null;
        const targetClientId = isAdmin
          ? (requestedClientId && clients.some((client) => client.id === requestedClientId)
            ? requestedClientId
            : requestedSite?.client_id || clients[0]?.id || '')
          : '';
        if (isAdmin && targetClientId) setSelectedClientId(targetClientId);
        if (requestedNewWebsite) {
          workspaceLoadIdRef.current += 1;
          enquiriesSiteIdRef.current = '';
          setShowEnquiries(false);
          setEnquiries([]);
          setEnquiriesError('');
          setSite(null);
          setSelectedSiteId('');
          setPages([]);
          setPage(null);
          setDocument(null);
          setManifest(null);
          setAssets([]);
          setSaveMessage('Create a new website for the selected account');
          return;
        }
        const selectedSite = isAdmin
          ? (loadedSites.find((item) => item.id === requestedSiteId && item.client_id === targetClientId)
            ?? loadedSites.find((item) => item.client_id === targetClientId)
            ?? null)
          : (loadedSites.find((item) => item.id === requestedSiteId) ?? loadedSites[0] ?? null);
        if (!selectedSite) {
          setSite(null);
          setPages([]);
          setPage(null);
          setDocument(null);
          setManifest(null);
          setAssets([]);
          setSaveMessage(isAdmin ? 'Select a client to create or manage a website' : 'No website has been created yet');
          return;
        }
        await loadSiteWorkspace(selectedSite);
      } catch (error) {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to load the native Website Studio.');
          setSaveMessage('Connection issue');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, [isAdmin, loadSiteWorkspace, requestedSiteId, requestedClientId, requestedNewWebsite]);
  const createWebsite = async () => {
    setSaving(true);
    setErrorMessage('');
    try {
      if (isAdmin && !selectedClientId) throw new Error('Select a client before creating a website.');
      const existingForAccount = isAdmin ? allSites.filter((item) => item.client_id === selectedClientId) : allSites;
      const accountName = isAdmin
        ? (adminClients.find((client) => client.id === selectedClientId)?.businessName || adminClients.find((client) => client.id === selectedClientId)?.business_name || 'Client')
        : 'My';
      const baseWebsiteName = accountName + ' Website';
      const websiteName = existingForAccount.some((item) => item.name === baseWebsiteName)
        ? baseWebsiteName + ' ' + (existingForAccount.length + 1)
        : baseWebsiteName;
      const created = await websiteBuilderRequest<{ site: SiteRecord; page: PageRecord }>('/website-builder/sites', {
        method: 'POST',
        body: JSON.stringify({ name: websiteName, homepageData: EMPTY_LEGACY_PAGE, ...(isAdmin ? { clientId: selectedClientId } : {}) }),
      });
      const nativeDocument = toNativeDocument(created.page.draft_data, created.page.id, created.page.title);
      const saved = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + created.page.id, {
        method: 'PUT',
        body: JSON.stringify({
          expectedRevision: created.page.revision,
          data: nativeDocument,
          changeNote: 'Initial AVIO-native page',
        }),
      });
      setSite(created.site);
      setSelectedClientId(created.site.client_id);
      setAllSites((current) => [...current, created.site]);
      setSelectedSiteId(created.site.id);
      setPages([saved.page]);
      installPage(saved.page, created.site);
      setSaveMessage('Native website workspace created');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to create your website.');
    } finally {
      setSaving(false);
    }
  };

  const selectClient = async (clientId: string) => {
    if (dirtyRef.current || saving || savingRef.current) {
      if (dirtyRef.current) setErrorMessage('Save your current page before switching clients.');
      return;
    }
    setSelectedClientId(clientId);
    setErrorMessage('');
    const matchingSites = allSites.filter((item) => item.client_id === clientId);
    if (!matchingSites.length) {
      workspaceLoadIdRef.current += 1;
      enquiriesSiteIdRef.current = '';
      setShowEnquiries(false);
      setEnquiries([]);
      setEnquiriesError('');
      setSite(null);
      setPage(null);
      setDocument(null);
      setManifest(null);
      setPages([]);
      setAssets([]);
      setSelectedSiteId('');
      setSaveMessage('No website exists for this client yet');
      return;
    }
    try {
      await loadSiteWorkspace(matchingSites[0]);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to load this client website.');
    }
  };

  const selectSite = async (siteId: string) => {
    if (dirtyRef.current || saving || savingRef.current) {
      if (dirtyRef.current) setErrorMessage('Save your current page before switching websites.');
      return;
    }
    const ownerClientId = isAdmin ? selectedClientId : (site?.client_id ?? '');
    const selected = allSites.find((item) => item.id === siteId && item.client_id === ownerClientId);
    if (!selected) return;
    try {
      await loadSiteWorkspace(selected);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to load this website.');
    }
  };

  const selectPage = async (pageId: string) => {
    if (dirtyRef.current || savingRef.current || !site || pageId === page?.id) {
      if (dirtyRef.current) setErrorMessage('Save your current page before switching to another page.');
      return;
    }
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + pageId);
      installPage(result.page, site);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to open this page.');
    }
  };

  const applySiteStarter = async (starterId: string) => {
    if (!site || !page) return;
    if (site.manifest_revision === undefined) {
      setErrorMessage('Complete website starters require the AVIO site-management schema extension. No pages were created.');
      return;
    }
    if (saving || savingRef.current || dirtyRef.current) {
      setErrorMessage('Save the current page before applying a complete website starter.');
      return;
    }
    const starter = AVIO_SITE_STARTERS.find((item) => item.id === starterId);
    if (!starter) {
      setErrorMessage('The selected website starter is unavailable.');
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm(
      'Build the ' + starter.name + ' starter? This adds four new pages and makes its Home page the website homepage. Existing pages will be kept.'
    )) return;

    setSaving(true);
    savingRef.current = true;
    setErrorMessage('');
    const createdPages: PageRecord[] = [];
    try {
      const usedSlugs = new Set(pages.map((item) => item.slug));
      for (const definition of starter.pages) {
        const baseSlug = definition.slug;
        let slug = baseSlug;
        let suffix = 2;
        while (usedSlugs.has(slug)) slug = baseSlug + '-' + suffix++;
        usedSlugs.add(slug);
        const created = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/sites/' + site.id + '/pages', {
          method: 'POST',
          body: JSON.stringify({ title: definition.title, slug, data: EMPTY_LEGACY_PAGE, sortOrder: pages.length + createdPages.length }),
        });
        createdPages.push(created.page);
      }

      let pageIdIndex = 0;
      const starterResult = createAvioSiteStarter(
        starterId,
        site.id,
        () => {
          const created = createdPages[pageIdIndex++];
          if (!created) throw new Error('The website starter page allocation is incomplete.');
          return created.id;
        },
        makeId,
      );
      const savedPages: PageRecord[] = [];
      for (let index = 0; index < starterResult.pages.length; index += 1) {
        const target = createdPages[index];
        const definition = starterResult.pages[index];
        const saved = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + target.id, {
          method: 'PUT',
          body: JSON.stringify({
            expectedRevision: target.revision,
            data: definition.document,
            changeNote: 'Created from ' + starter.name + ' site starter',
          }),
        });
        savedPages.push(saved.page);
      }

      const finalPageOrder = [
        ...savedPages.map((item) => item.id),
        ...pages.map((item) => item.id).filter((id) => !savedPages.some((item) => item.id === id)),
      ];
      starterResult.manifest.pageOrder = finalPageOrder;
      const manifestSaved = await websiteBuilderRequest<{ site: SiteRecord }>('/website-builder/sites/' + site.id + '/manifest', {
        method: 'PUT',
        body: JSON.stringify({
          expectedRevision: site.manifest_revision,
          manifest: starterResult.manifest,
          changeNote: 'Applied ' + starter.name + ' complete website starter',
        }),
      });
      const home = savedPages[0];
      const homepageResult = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + home.id + '/homepage', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const reordered = await websiteBuilderRequest<{ pages: PageRecord[] }>('/website-builder/sites/' + site.id + '/pages/reorder', {
        method: 'POST',
        body: JSON.stringify({ pageIds: finalPageOrder }),
      });
      const finalPages = reordered.pages.map((item) => ({ ...item, is_homepage: item.id === home.id }));
      setSite(manifestSaved.site);
      setPages(finalPages);
      installPage(homepageResult.page, manifestSaved.site);
      setSaveMessage(starter.name + ' website created');
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message + (createdPages.length ? ' Any pages already created remain as drafts and can be removed from the Pages panel.' : '')
          : 'Unable to apply the website starter.',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const createPage = async (title: string) => {
    if (!site || dirtyRef.current || savingRef.current) {
      if (dirtyRef.current) setErrorMessage('Save your current page before creating another page.');
      return;
    }
    const baseSlug = title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!baseSlug) return;
    let slug = baseSlug;
    let suffix = 2;
    while (pages.some((item) => item.slug === slug)) slug = baseSlug + '-' + suffix++;
    setErrorMessage('');
    setSaving(true);
    try {
      const created = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/sites/' + site.id + '/pages', {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), slug, data: EMPTY_LEGACY_PAGE, sortOrder: pages.length }),
      });
      const nativeDocument = toNativeDocument(created.page.draft_data, created.page.id, created.page.title);
      const saved = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + created.page.id, {
        method: 'PUT',
        body: JSON.stringify({
          expectedRevision: created.page.revision,
          data: nativeDocument,
          changeNote: 'Created AVIO-native page',
        }),
      });
      setPages((current) => [...current, saved.page]);
      installPage(saved.page, site);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to create this page.');
    } finally {
      setSaving(false);
    }
  };


  const loadHistory = React.useCallback(async (): Promise<AvioNativeRevisionOption[]> => {
    if (!page) return [];
    const result = await websiteBuilderRequest<{ revisions: AvioNativeRevisionOption[] }>(
      '/website-builder/pages/' + page.id + '/revisions',
    );
    return result.revisions || [];
  }, [page?.id]);

  const restoreHistoryRevision = React.useCallback(async (revision: number): Promise<AvioPageDocument> => {
    if (!page || !site) throw new Error('The website or page is no longer selected.');
    const result = await websiteBuilderRequest<{ page: PageRecord }>(
      '/website-builder/pages/' + page.id + '/restore/' + revision,
      { method: 'POST', body: JSON.stringify({}) },
    );
    setPages((current) => current.map((item) => item.id === result.page.id ? result.page : item));
    installPage(result.page, site);
    setSaveMessage('Restored version ' + revision);
    return toNativeDocument(result.page.draft_data, result.page.id, result.page.title);
  }, [page, site, installPage]);

  const deletePage = async (pageId: string) => {
    if (!site || saving || savingRef.current) return;
    // Use the synchronous dirty ref for destructive actions; React state may
    // still be one render behind immediately after a revision restore.
    if (dirtyRef.current) {
      setErrorMessage('Save your current page before deleting another page.');
      return;
    }
    const target = pages.find((item) => item.id === pageId);
    if (!target || target.is_homepage) {
      setErrorMessage('The homepage cannot be deleted. Set another page as the homepage first.');
      return;
    }
    if (pages.length <= 1) {
      setErrorMessage('A website must keep at least one page.');
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm('Delete "' + target.title + '"? This cannot be undone.')) return;

    setSaving(true);
    setErrorMessage('');
    try {
      await websiteBuilderRequest('/website-builder/pages/' + pageId, { method: 'DELETE' });
      // Re-read the page collection after the destructive request so the editor
      // reflects the server's authoritative state, even if another session
      // changed the page list while this workspace was open.
      const refreshed = await websiteBuilderRequest<{ pages: PageRecord[] }>(
        '/website-builder/sites/' + site.id + '/pages',
      );
      const remaining = refreshed.pages || [];
      setPages(remaining);
      if (page?.id === pageId) {
        const nextPage = remaining.find((item) => item.is_homepage) ?? remaining[0];
        if (!nextPage) throw new Error('The website must retain at least one page.');
        const loaded = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + nextPage.id);
        installPage(loaded.page, site);
      }
      setSaveMessage('Page deleted');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to delete this page.');
    } finally {
      setSaving(false);
    }
  };

  const renamePage = async (pageId: string, title: string, slug: string) => {
    if (!site || saving || savingRef.current || dirtyRef.current) {
      if (dirtyRef.current) setErrorMessage('Save your current page before changing page settings.');
      return;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + pageId + '/metadata', {
        method: 'PATCH',
        body: JSON.stringify({ title, slug }),
      });
      setPages((current) => current.map((item) => item.id === pageId ? result.page : item));
      if (page?.id === pageId) {
        setPage(result.page);
        setDocument((current) => current ? {
          ...current,
          settings: { ...current.settings, title: result.page.title, slug: result.page.slug },
        } : current);
      }
      setSaveMessage('Page settings updated');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to rename this page.');
    } finally {
      setSaving(false);
    }
  };

  const duplicatePage = async (pageId: string) => {
    if (!site || savingRef.current || dirtyRef.current) {
      if (dirtyRef.current) setErrorMessage('Save your current page before duplicating it.');
      return;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + pageId + '/duplicate', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPages((current) => [...current, result.page]);
      const loaded = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + result.page.id);
      installPage(loaded.page, site);
      setSaveMessage('Page duplicated');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to duplicate this page.');
    } finally {
      setSaving(false);
    }
  };

  const setHomepage = async (pageId: string) => {
    if (!site || saving || hasChanges) {
      if (hasChanges) setErrorMessage('Save your current page before changing the homepage.');
      return;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + pageId + '/homepage', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPages((current) => current.map((item) => ({ ...item, is_homepage: item.id === pageId })));
      if (page?.id === pageId) setPage(result.page);
      setSaveMessage('Homepage updated');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to change the homepage.');
    } finally {
      setSaving(false);
    }
  };

  const movePage = async (pageId: string, direction: 'up' | 'down') => {
    if (!site || saving || hasChanges) {
      if (hasChanges) setErrorMessage('Save your current page before reordering pages.');
      return;
    }
    const currentIndex = pages.findIndex((item) => item.id === pageId);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= pages.length) return;
    const reordered = [...pages];
    const [moved] = reordered.splice(currentIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ pages: PageRecord[] }>('/website-builder/sites/' + site.id + '/pages/reorder', {
        method: 'POST',
        body: JSON.stringify({ pageIds: reordered.map((item) => item.id) }),
      });
      setPages(result.pages || reordered);
      setSaveMessage('Page order updated');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to reorder pages.');
    } finally {
      setSaving(false);
    }
  };

  const saveWorkspace = async (nextDocument: AvioPageDocument, nextManifest: AvioSiteManifest) => {
    if (!site || !page) throw new Error('The website or page is no longer selected.');
    savingRef.current = true;
    setSaving(true);
    setErrorMessage('');
    try {
      const documentValidation = validateAvioPageDocument(nextDocument);
      if (!documentValidation.valid) throw new Error(documentValidation.issues.map((item) => item.message).join(' '));
      const manifestValidation = validateAvioSiteManifest(nextManifest);
      if (!manifestValidation.valid) throw new Error(manifestValidation.issues.map((item) => item.message).join(' '));

      const currentPage = page;
      const baselineManifest = JSON.parse(manifestBaseline) as AvioSiteManifest;
      const manifestChanged = manifestContentKey(nextManifest) !== manifestContentKey(baselineManifest);

      // Save site-wide data first. If its schema is unavailable, fail before
      // persisting the page so the user never receives a misleading partial save.
      if (manifestChanged) {
        if (site.manifest_revision === undefined) {
          throw new Error('Site-wide design, navigation, and settings are unavailable until the site-management schema extension is installed.');
        }
        const saved = await websiteBuilderRequest<{ site: SiteRecord }>('/website-builder/sites/' + site.id + '/manifest', {
          method: 'PUT',
          body: JSON.stringify({
            expectedRevision: site.manifest_revision ?? 0,
            manifest: nextManifest,
            changeNote: 'Updated global site design',
          }),
        });
        setSite(saved.site);
        setManifestBaseline(JSON.stringify(saved.site.manifest));
      }

      if (JSON.stringify(currentPage.draft_data) !== JSON.stringify(nextDocument)) {
        const saved = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + currentPage.id, {
          method: 'PUT',
          body: JSON.stringify({
            expectedRevision: currentPage.revision,
            data: nextDocument,
            changeNote: 'Saved from AVIO Native Website Studio',
          }),
        });
        setPage(saved.page);
        setPages((current) => current.map((item) => item.id === saved.page.id ? saved.page : item));
      }
      dirtyRef.current = false;
      setHasChanges(false);
      setSaveMessage('All changes saved');
    } catch (error) {
      // Keep the workspace status honest when the page or site save fails.
      // The editor retains the dirty document; the parent status must not
      // continue to display the previous successful-save message.
      setSaveMessage('Unsaved changes');
      throw error;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const loadPreviewPage = React.useCallback(async (pageId: string): Promise<AvioPageDocument | null> => {
    const result = await websiteBuilderRequest<{ page: PageRecord }>('/website-builder/pages/' + pageId);
    return toNativeDocument(result.page.draft_data, result.page.id, result.page.title);
  }, []);

  const uploadAsset = async (file: File, altText = ''): Promise<AvioAsset> => {
    const validation = validateAvioAssetFile(file);
    if (!validation.valid) throw new Error(validation.issues.join(' '));
    if (!supabase) throw new Error('Your AVIO account connection is unavailable.');
    if (!site) throw new Error('No website is selected.');

    const prepared = await websiteBuilderRequest<{
      upload: { storageKey: string; token: string; fileName: string; mimeType: string; sizeBytes: number };
    }>('/website-builder/sites/' + site.id + '/assets/upload-url', {
      method: 'POST',
      body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size }),
    });
    const { error: uploadError } = await supabase.storage.from('website-assets').uploadToSignedUrl(
      prepared.upload.storageKey,
      prepared.upload.token,
      file,
      { contentType: file.type, upsert: false },
    );
    if (uploadError) throw new Error(uploadError.message || 'The image upload failed.');

    const finalised = await websiteBuilderRequest<{ asset: AvioAsset }>('/website-builder/sites/' + site.id + '/assets', {
      method: 'POST',
      body: JSON.stringify({
        storageKey: prepared.upload.storageKey,
        fileName: prepared.upload.fileName,
        mimeType: prepared.upload.mimeType,
        sizeBytes: prepared.upload.sizeBytes,
        altText: altText.trim().slice(0, 500),
      }),
    });
    setAssets((current) => [finalised.asset, ...current.filter((item) => item.id !== finalised.asset.id)]);
    return finalised.asset;
  };

  const updateAssetAlt = async (assetId: string, altText: string): Promise<AvioAsset> => {
    if (!site) throw new Error('No website is selected.');
    const updated = await websiteBuilderRequest<{ asset: AvioAsset }>('/website-builder/sites/' + site.id + '/assets/' + assetId, {
      method: 'PATCH',
      body: JSON.stringify({ altText: altText.trim().slice(0, 500) }),
    });
    setAssets((current) => current.map((item) => item.id === updated.asset.id ? updated.asset : item));
    return updated.asset;
  };

  const deleteAsset = async (assetId: string) => {
    if (!site) throw new Error('No website is selected.');
    await websiteBuilderRequest('/website-builder/sites/' + site.id + '/assets/' + assetId, { method: 'DELETE' });
    setAssets((current) => current.filter((asset) => asset.id !== assetId));
  };

  const archiveWebsite = async () => {
    if (!site || saving) return;
    if (dirtyRef.current) {
      setErrorMessage('Save your current changes before archiving this website.');
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm('Archive "' + site.name + '"? Editing, draft previews, and publishing will be locked while any release and deployment history remain preserved.')) {
      return;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ site: SiteRecord }>('/website-builder/sites/' + site.id + '/archive', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAllSites((current) => current.map((item) => item.id === result.site.id ? result.site : item));
      await loadSiteWorkspace(result.site);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to archive this website.');
    } finally {
      setSaving(false);
    }
  };

  const restoreWebsite = async () => {
    if (!site || saving) return;
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ site: SiteRecord }>('/website-builder/sites/' + site.id + '/restore', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setAllSites((current) => current.map((item) => item.id === result.site.id ? result.site : item));
      await loadSiteWorkspace(result.site);
      setSaveMessage('Website restored to draft');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to restore this website.');
    } finally {
      setSaving(false);
    }
  };

  const deleteWebsite = async () => {
    if (!site || saving) return;
    if (dirtyRef.current) {
      setErrorMessage('Save or discard your unsaved changes before deleting this draft website.');
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm('Delete empty draft website "' + site.name + '"? Only websites without release or deployment history can be deleted.')) {
      return;
    }
    setSaving(true);
    setErrorMessage('');
    try {
      await websiteBuilderRequest('/website-builder/sites/' + site.id, { method: 'DELETE' });
      const remaining = allSites.filter((item) => item.id !== site.id);
      setAllSites(remaining);
      const nextSite = isAdmin
        ? remaining.find((item) => item.client_id === selectedClientId) ?? null
        : remaining[0] ?? null;
      if (nextSite) {
        await loadSiteWorkspace(nextSite);
      } else {
        setSite(null);
        setSelectedSiteId('');
        setPages([]);
        setPage(null);
        setDocument(null);
        setManifest(null);
        setAssets([]);
        setSaveMessage('Draft website deleted');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to delete this website.');
    } finally {
      setSaving(false);
    }
  };

  const loadEnquiries = React.useCallback(async () => {
    if (!site) return;
    setEnquiriesLoading(true);
    setEnquiriesError('');
    try {
      const result = await websiteBuilderRequest<{ enquiries: WebsiteEnquiryRecord[] }>(
        '/website-builder/sites/' + site.id + '/enquiries?limit=100',
      );
      if (enquiriesSiteIdRef.current === site.id) setEnquiries(result.enquiries || []);
    } catch (error) {
      if (enquiriesSiteIdRef.current === site.id) {
        setEnquiriesError(error instanceof Error ? error.message : 'Unable to load website enquiries.');
      }
    } finally {
      if (enquiriesSiteIdRef.current === site.id) setEnquiriesLoading(false);
    }
  }, [site]);

  const updateEnquiryStatus = async (enquiryId: string, status: WebsiteEnquiryRecord['status']) => {
    try {
      const result = await websiteBuilderRequest<{ enquiry: { id: string; status: WebsiteEnquiryRecord['status'] } }>(
        '/website-builder/enquiries/' + enquiryId + '/status',
        { method: 'PATCH', body: JSON.stringify({ status }) },
      );
      setEnquiries((current) => current.map((item) => item.id === enquiryId ? { ...item, status: result.enquiry.status } : item));
    } catch (error) {
      setEnquiriesError(error instanceof Error ? error.message : 'Unable to update this enquiry.');
    }
  };

  const handleDirtyChange = React.useCallback((dirty: boolean) => {
    dirtyRef.current = dirty;
    setHasChanges(dirty);
    setSaveMessage(dirty ? 'Unsaved changes' : 'All changes saved');
  }, []);
  const displayPages = pages;
  const activeClientId = isAdmin ? selectedClientId : (site?.client_id ?? '');
  const activePageTitle = page?.title ?? 'Home';

  if (loading) {
    if (!site) return <PortalLoadingScreen />;
    return (
      <div className={isAdmin ? 'avio-native-admin-workspace avio-native-studio-host' : 'avio-native-studio-host'}>
        <div className="avio-native-admin-sitebar" aria-label="Website selector">
          {isAdmin && <span className="avio-native-admin-badge">Admin Studio</span>}
          {isAdmin && <label>Client
            <select aria-label="Select client" value={selectedClientId} onChange={(event) => void selectClient(event.target.value)}>
              {adminClients.map((client) => <option key={client.id} value={client.id}>{client.businessName || client.business_name || client.contactName || client.contact_name || client.email || client.id}</option>)}
            </select>
          </label>}
          <label>Website
            <select aria-label="Select website" value={selectedSiteId || site.id} onChange={(event) => void selectSite(event.target.value)}>
              {allSites.filter((item) => item.client_id === activeClientId).map((item) => (
                <option key={item.id} value={item.id}>{item.status === 'archived' ? item.name + ' (Archived)' : item.name}</option>
              ))}
            </select>
          </label>
        </div>
        <section className="avio-native-editor-setup avio-native-studio-host" aria-live="polite">
          <div className="avio-native-editor-setup__content">
            <div className="avio-native-editor-setup__icon">A</div>
            <h1>Switching websites</h1>
            <p>Loading {site.name}. The previous website's content is hidden until this workspace is ready.</p>
          </div>
        </section>
      </div>
    );
  }

  if (site && site.status === 'archived') {
    const archivedDate = site.archived_at ? new Date(site.archived_at).toLocaleString() : null;
    return (
      <div className={isAdmin ? 'avio-native-admin-workspace avio-native-studio-host' : 'avio-native-studio-host'}>
        <div className="avio-native-admin-sitebar" aria-label="Website selector">
          {isAdmin && <span className="avio-native-admin-badge">Admin Studio</span>}
          {isAdmin && <label>Client
            <select aria-label="Select client" value={selectedClientId} onChange={(event) => void selectClient(event.target.value)}>
              {adminClients.map((client) => <option key={client.id} value={client.id}>{client.businessName || client.business_name || client.contactName || client.contact_name || client.email || client.id}</option>)}
            </select>
          </label>}
          <label>Website
            <select aria-label="Select website" value={selectedSiteId || site.id} onChange={(event) => void selectSite(event.target.value)}>
              {allSites.filter((item) => item.client_id === selectedClientId).map((item) => (
                <option key={item.id} value={item.id}>{item.status === 'archived' ? item.name + ' (Archived)' : item.name}</option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => { workspaceLoadIdRef.current += 1; enquiriesSiteIdRef.current = ''; setShowEnquiries(false); setEnquiries([]); setSite(null); setPage(null); setDocument(null); setManifest(null); setPages([]); setAssets([]); setSaveMessage('Create a new website for the selected account'); }} disabled={saving}>＋ New website</button>
        </div>
        <section className="avio-native-editor-setup avio-native-studio-host">
          <div className="avio-native-editor-setup__header">
            <button type="button" onClick={() => navigate(exitDestination)} aria-label="Exit Website Studio">← Exit Studio</button>
            <div><strong>AVIO Website Studio</strong><span>Archived Website</span></div>
          </div>
          <div className="avio-native-editor-setup__content">
            <div className="avio-native-editor-setup__icon">A</div>
            <h1>{site.name} is archived</h1>
            <p>
              Editing, draft previews, and publishing are disabled while this website is archived. Any immutable release snapshots and deployment history remain preserved.
            </p>
            {archivedDate && <span className="avio-native-archive-meta">Archived {archivedDate}</span>}
            {errorMessage && <p role="alert">{errorMessage}</p>}
            <div className="avio-native-archive-actions">
              <button type="button" onClick={() => void restoreWebsite()} disabled={saving}>
                {saving ? 'Restoring…' : 'Restore website'}
              </button>
              <button type="button" className="avio-native-archive-exit" onClick={() => navigate(exitDestination)} disabled={saving}>
                Exit Studio
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (!site || !page || !document || !manifest) {
    return (
      <section className="avio-native-editor-setup avio-native-studio-host">
        <div className="avio-native-editor-setup__header">
          <button type="button" onClick={() => navigate(exitDestination)} aria-label="Exit Website Studio">← Exit Studio</button>
          <div><strong>AVIO Website Studio</strong><span>{isAdmin ? 'Admin Studio' : 'Client Studio'}</span></div>
        </div>
        <div className="avio-native-editor-setup__content">
          <div className="avio-native-editor-setup__icon">A</div>
          <h1>Create your website workspace</h1>
          <p>Start with a clean AVIO-native page. Your existing client website data will not be changed until you save.</p>
          {errorMessage && <p role="alert">{errorMessage}</p>}
          {isAdmin && (
            <label className="avio-native-setup-client-select">Client
              <select aria-label="Select client" value={selectedClientId} onChange={(event) => void selectClient(event.target.value)}>
                <option value="">Choose a client</option>
                {adminClients.map((client) => <option key={client.id} value={client.id}>{client.businessName || client.business_name || client.contactName || client.contact_name || client.email || client.id}</option>)}
              </select>
            </label>
          )}
          <button type="button" onClick={() => void createWebsite()} disabled={saving || (isAdmin && !selectedClientId)}>{saving ? 'Creating…' : 'Create website'}</button>
        </div>
      </section>
    );
  }

  return (
    <div className={isAdmin ? 'avio-native-admin-workspace avio-native-studio-host' : 'avio-native-studio-host'}>
      <div className="avio-native-admin-sitebar" aria-label="Website selector">
        {isAdmin && <span className="avio-native-admin-badge">Admin Studio</span>}
        {isAdmin && <label>Client
          <select aria-label="Select client" value={selectedClientId} onChange={(event) => void selectClient(event.target.value)}>
            {adminClients.map((client) => <option key={client.id} value={client.id}>{client.businessName || client.business_name || client.contactName || client.contact_name || client.email || client.id}</option>)}
          </select>
        </label>}
        <label>Website
          <select aria-label="Select website" value={selectedSiteId || site.id} onChange={(event) => void selectSite(event.target.value)}>
            {allSites.filter((item) => item.client_id === selectedClientId).map((item) => (
              <option key={item.id} value={item.id}>{item.status === 'archived' ? item.name + ' (Archived)' : item.name}</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => { setSite(null); setPage(null); setDocument(null); setManifest(null); setPages([]); setAssets([]); setSaveMessage('Create a new website for the selected account'); }} disabled={saving || hasChanges || dirtyRef.current}>＋ New website</button>
      </div>
      <div className="avio-native-enquiry-toolbar">
        <button type="button" onClick={() => {
          const next = !showEnquiries;
          setShowEnquiries(next);
          if (next) void loadEnquiries();
        }}>
          {showEnquiries ? 'Close enquiries' : 'Website enquiries'}
          {enquiries.length > 0 ? ' (' + enquiries.length + ')' : ''}
        </button>
      </div>
      {showEnquiries && (
        <section className="avio-native-enquiry-panel" aria-label="Website enquiries">
          <header>
            <div><h2>Website enquiries</h2><p>Messages submitted through this website’s verified domain.</p></div>
            <button type="button" onClick={() => void loadEnquiries()} disabled={enquiriesLoading}>{enquiriesLoading ? 'Refreshing…' : 'Refresh'}</button>
          </header>
          {enquiriesError && <p role="alert">{enquiriesError}</p>}
          {enquiriesLoading && enquiries.length === 0 && <p>Loading enquiries…</p>}
          {!enquiriesLoading && enquiries.length === 0 && !enquiriesError && <p>No customer enquiries have been received yet.</p>}
          <div className="avio-native-enquiry-list">
            {enquiries.map((item) => (
              <article key={item.id} className="avio-native-enquiry-item">
                <div className="avio-native-enquiry-item__top">
                  <div><strong>{item.contact_name}</strong><span>{item.email}{item.phone ? ' · ' + item.phone : ''}</span></div>
                  <select aria-label={'Status for ' + item.contact_name} value={item.status} onChange={(event) => void updateEnquiryStatus(item.id, event.target.value as WebsiteEnquiryRecord['status'])}>
                    {['new', 'read', 'replied', 'archived', 'spam'].map((status) => <option key={status} value={status}>{status.charAt(0).toUpperCase() + status.slice(1)}</option>)}
                  </select>
                </div>
                <strong>{item.subject}</strong>
                <p>{item.message}</p>
                <footer><span>{new Date(item.created_at).toLocaleString()}</span>{item.source_path && <span>Source: {item.source_path}</span>}</footer>
              </article>
            ))}
          </div>
        </section>
      )}
      <AvioNativeEditor
      key={page.id + ':' + page.title + ':' + page.slug}
      initialDocument={document}
      pageRevision={page.revision}
      manifestRevision={site.manifest_revision}
      initialSiteManifest={manifest}
      siteManifestEnabled={site.manifest_revision !== undefined}
      siteStatus={site.status}
      pageTitle={activePageTitle}
      siteName={site.name}
      pages={displayPages}
      currentPageId={page.id}
      onLoadPreviewPage={loadPreviewPage}
      onSelectPage={(pageId) => void selectPage(pageId)}
      onCreatePage={createPage}
      onApplySiteStarter={applySiteStarter}
      onDeletePage={deletePage}
      onRenamePage={renamePage}
      onDuplicatePage={duplicatePage}
      onSetHomepage={site.manifest_revision !== undefined ? setHomepage : undefined}
      onMovePage={site.manifest_revision !== undefined ? movePage : undefined}
      onLoadHistory={loadHistory}
      onRestoreRevision={restoreHistoryRevision}
      onExit={() => navigate(exitDestination)}
      onDirtyChange={handleDirtyChange}
      onSave={saveWorkspace}
      onArchiveSite={archiveWebsite}
      onDeleteSite={deleteWebsite}
      assets={assets}
      onUploadAsset={site.manifest_revision !== undefined ? uploadAsset : undefined}
      onUpdateAssetAlt={site.manifest_revision !== undefined ? updateAssetAlt : undefined}
      onDeleteAsset={site.manifest_revision !== undefined ? deleteAsset : undefined}
      saving={saving}
      saveStatus={saving ? 'Saving…' : saveMessage}
      externalError={errorMessage}
      />
    </div>
  );
}
