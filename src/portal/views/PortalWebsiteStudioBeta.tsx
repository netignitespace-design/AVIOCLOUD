import React, { useState } from 'react';
import { Puck, createUsePuck } from '@puckeditor/core';
import {
  ArrowLeft, ChevronDown, Cloud, Layers3, FileText, Image as ImageIcon, PanelsTopLeft, PanelLeftClose, History, LayoutTemplate,
  PanelRightClose, Plus, Save, UploadCloud, Monitor, Tablet, Smartphone, Undo2, Redo2, ZoomIn, ZoomOut, Maximize2,
} from 'lucide-react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button, PortalLoadingScreen } from '../../components/portal-ui';
import { initialWebsiteData, websitePuckConfig, websitePageTemplates, websiteSitePartTemplates } from '../website-builder/websitePuckConfig';
import { supabase } from '../../lib/supabase';
import './website-studio.css';

const usePuck = createUsePuck();

type StudioTab = 'add' | 'layers' | 'pages' | 'site-parts' | 'assets' | 'history' | 'templates';

function StudioWorkspace({ Puck, pageTitle, pages, currentPageId, onSelectPage, onCreatePage, revisions, onLoadHistory, onRestoreRevision, loadingHistory, canRestoreHistory }: { Puck: typeof import('@puckeditor/core').Puck; pageTitle: string; pages: any[]; currentPageId: string; onSelectPage: (pageId: string) => void; onCreatePage: (title: string) => void; revisions: any[]; onLoadHistory: () => void; onRestoreRevision: (revision: number) => void; loadingHistory: boolean; canRestoreHistory: boolean }) {
  const [activeTab, setActiveTab] = useState<StudioTab>('add');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [zoom, setZoom] = useState(1);
  const [newPageTitle, setNewPageTitle] = useState('');
  const selectedItem = usePuck((state) => state.selectedItem);
  const appStateData = usePuck((state) => state.appState.data);
  const [sitePartKind, setSitePartKind] = useState<'header' | 'footer'>('header');
  const history = usePuck((state) => state.history);
  const dispatch = usePuck((state) => state.dispatch);

  const navigateHistory = (direction: 'back' | 'forward') => {
    if (direction === 'back' && !history.hasPast) return;
    if (direction === 'forward' && !history.hasFuture) return;
    if (direction === 'back') history.back();
    else history.forward();
  };
  const selected = Boolean(selectedItem);

  React.useEffect(() => {
    if (selected) setRightOpen(true);
    else setRightOpen(false);
  }, [selected]);

  const applySitePart = (template: (typeof websiteSitePartTemplates)[number]) => {
    const content = Array.isArray(appStateData.content) ? [...appStateData.content] : [];
    const componentType = template.componentType;
    const id = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now());
    const replacement = { type: componentType, props: { ...template.props, variant: template.variant, id: componentType + '-' + id } };
    const existingIndex = content.findIndex((item: any) => item.type === componentType);
    if (existingIndex >= 0) content[existingIndex] = replacement as any;
    else if (template.kind === 'header') content.unshift(replacement as any);
    else content.push(replacement as any);
    dispatch({ type: 'setData', data: { ...appStateData, content } });
  };

  const tabs: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
    { id: 'add', label: 'Add', icon: <Plus /> },
    { id: 'layers', label: 'Layers', icon: <Layers3 /> },
    { id: 'pages', label: 'Pages', icon: <FileText /> },
    { id: 'site-parts', label: 'Site parts', icon: <PanelsTopLeft /> },
    { id: 'assets', label: 'Media', icon: <ImageIcon /> },
    { id: 'history', label: 'History', icon: <History /> },
    { id: 'templates', label: 'Page templates', icon: <LayoutTemplate /> },
  ];

  return (
    <div className={`avio-workspace ${leftOpen ? '' : 'is-left-collapsed'} ${rightOpen ? 'has-inspector' : ''}`}>
      <aside className="avio-left-dock" aria-label="Website tools">
        <div className="avio-tool-rail">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" className={`avio-tool-button ${activeTab === tab.id ? 'is-active' : ''}`} onClick={() => { setActiveTab(tab.id); setLeftOpen(true); }} aria-label={tab.label} title={tab.label}>
              {tab.icon}
            </button>
          ))}
          <div className="avio-rail-spacer" />
          {!leftOpen && (
            <button type="button" className="avio-tool-button avio-rail-collapse" onClick={() => setLeftOpen(true)} aria-label="Expand tools panel" title="Expand tools panel">
              <PanelLeftClose />
            </button>
          )}
        </div>
        {leftOpen && (
          <div className="avio-tool-panel">
            <div className="avio-panel-heading">
              <div><span className="avio-panel-eyebrow">WORKSPACE</span><h2>{tabs.find((tab) => tab.id === activeTab)?.label}</h2></div>
              <button type="button" className="avio-icon-button" onClick={() => setLeftOpen(false)} aria-label="Collapse tools panel"><PanelLeftClose /></button>
            </div>
            {activeTab === 'add' && (
              <>
                <div className="avio-drag-hint">
                  <span className="avio-drag-hint__icon" aria-hidden="true"><Layers3 /></span>
                  <div><strong>Drag to add</strong><p>Drop a section onto the page preview. Use Layers to select, reorder or duplicate sections.</p></div>
                </div>
                <div className="avio-puck-list"><Puck.Components /></div>
              </>
            )}
            {activeTab === 'layers' && (
              <>
                <p className="avio-panel-description">Select and organise the sections on this page.</p>
                <div className="avio-puck-list avio-outline"><Puck.Outline /></div>
              </>
            )}
            {activeTab === 'pages' && (
              <div className="avio-pages-panel">
                <p className="avio-panel-description">Manage the pages that make up this website.</p>
                <form className="avio-new-page-form" onSubmit={(event) => { event.preventDefault(); const title = newPageTitle.trim(); if (title) { onCreatePage(title); setNewPageTitle(''); } }}>
                  <input value={newPageTitle} onChange={(event) => setNewPageTitle(event.target.value)} placeholder="New page name" aria-label="New page name" maxLength={80} />
                  <button type="submit" disabled={!newPageTitle.trim()} title="Add page"><Plus /></button>
                </form>
                <div className="avio-page-list">
                  {pages.map((item) => (
                    <button key={item.id} type="button" className={item.id === currentPageId ? 'is-active' : ''} onClick={() => onSelectPage(item.id)}>
                      <span className="avio-page-list-icon"><FileText /></span>
                      <span className="avio-page-list-copy"><strong>{item.title}</strong><small>/{item.slug}</small></span>
                      {item.is_homepage && <span className="avio-home-tag">HOME</span>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {activeTab === 'site-parts' && (
              <div className="avio-site-parts-panel">
                <p className="avio-panel-description">Choose a pre-designed header or footer. Applying a design replaces the current matching site part on this page.</p>
                <div className="avio-site-part-switch" role="group" aria-label="Site part type">
                  <button type="button" className={sitePartKind === 'header' ? 'is-active' : ''} onClick={() => setSitePartKind('header')}>Headers <span>10</span></button>
                  <button type="button" className={sitePartKind === 'footer' ? 'is-active' : ''} onClick={() => setSitePartKind('footer')}>Footers <span>10</span></button>
                </div>
                <div className="avio-site-part-list">
                  {websiteSitePartTemplates.filter((template) => template.kind === sitePartKind).map((template) => (
                    <article key={template.id} className="avio-site-part-card">
                      <div className={`avio-site-part-preview avio-site-part-preview--${template.kind} avio-site-part-preview--${template.variant}`}>
                        <strong>{template.kind === 'header' ? 'BRAND' : 'Your brand'}</strong>
                        <span />
                        <i />
                      </div>
                      <div className="avio-site-part-card__copy">
                        <h3>{template.name}</h3>
                        <p>{template.description}</p>
                      </div>
                      <button type="button" onClick={() => applySitePart(template)}>Apply {sitePartKind === 'header' ? 'header' : 'footer'}</button>
                    </article>
                  ))}
                </div>
              </div>
            )}
            {activeTab === 'assets' && (
              <div className="avio-panel-empty">
                <ImageIcon />
                <h3>Media library</h3>
                <p>Images and files will appear here when the AVIO asset library is connected. For now, use the media fields in the inspector where available.</p>
                <span className="avio-feature-state">ASSET LIBRARY NOT CONNECTED</span>
              </div>
            )}
            {activeTab === 'templates' && (
              <div className="avio-template-panel">
                <p className="avio-panel-description">Start with a professionally structured page. Applying a template replaces the current page content; you can undo the change or save it as a new revision.</p>
                {websitePageTemplates.map((template) => (
                  <article key={template.id} className="avio-template-card">
                    <div className="avio-template-card__preview"><LayoutTemplate /></div>
                    <div className="avio-template-card__copy"><h3>{template.name}</h3><p>{template.description}</p></div>
                    <button type="button" onClick={() => {
                      if (window.confirm('Replace the current page with the ' + template.name + ' template? You can undo this change before saving.')) {
                        dispatch({ type: 'setData', data: template.data as any });
                      }
                    }}>Use template</button>
                  </article>
                ))}
              </div>
            )}
            {activeTab === 'history' && (
              <div className="avio-history-panel">
                <p className="avio-panel-description">Saved versions of this page. Restore a previous version if you need to undo an earlier save.</p>
                <button type="button" className="avio-history-refresh" onClick={onLoadHistory} disabled={loadingHistory}>{loadingHistory ? 'Loading history…' : 'Refresh history'}</button>
                {!canRestoreHistory && <p className="avio-history-notice">Save or discard your current edits before restoring an older version.</p>}
                {revisions.length === 0 && !loadingHistory ? <div className="avio-history-empty">No saved versions found yet.</div> : (
                  <div className="avio-revision-list">
                    {revisions.map((revision) => (
                      <article key={revision.id || revision.revision} className="avio-revision-item">
                        <div className="avio-revision-meta"><strong>Version {revision.revision}</strong><time>{revision.created_at ? new Date(revision.created_at).toLocaleString() : 'Saved version'}</time></div>
                        <p>{revision.change_note || 'Page update'}</p>
                        <button type="button" onClick={() => onRestoreRevision(Number(revision.revision))} disabled={!canRestoreHistory || loadingHistory}>Restore this version</button>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </aside>

      <main className="avio-canvas-column">
        <div className="avio-canvas-toolbar">
          <button type="button" className="avio-canvas-page" onClick={() => { setActiveTab('pages'); setLeftOpen(true); }} title="Open page list"><span className="avio-page-dot" /><span>{pageTitle}</span><ChevronDown /></button>
          <div className="avio-canvas-hint">Drag sections here · Select any element to edit</div>
          <div className="avio-history-controls" role="group" aria-label="Edit history">
            <button type="button" onClick={() => navigateHistory('back')} disabled={!history.hasPast} title="Undo (Ctrl/Cmd + Z)" aria-label="Undo"><Undo2 /></button>
            <button type="button" onClick={() => navigateHistory('forward')} disabled={!history.hasFuture} title="Redo (Ctrl/Cmd + Shift + Z)" aria-label="Redo"><Redo2 /></button>
          </div>
          <div className="avio-zoom-controls" role="group" aria-label="Canvas zoom">
            <button type="button" onClick={() => setZoom((value) => Math.max(0.5, Number((value - 0.1).toFixed(2))))} disabled={zoom <= 0.5} title="Zoom out" aria-label="Zoom out"><ZoomOut /></button>
            <button type="button" className="avio-zoom-value" onClick={() => setZoom(1)} title="Reset zoom to 100%">{Math.round(zoom * 100)}%</button>
            <button type="button" onClick={() => setZoom((value) => Math.min(1.25, Number((value + 0.1).toFixed(2))))} disabled={zoom >= 1.25} title="Zoom in" aria-label="Zoom in"><ZoomIn /></button>
            <button type="button" onClick={() => setZoom(1)} title="Fit preview" aria-label="Fit preview"><Maximize2 /></button>
          </div>
          <div className="avio-viewport-switcher" role="group" aria-label="Preview device">
            <button type="button" className={viewport === 'desktop' ? 'is-active' : ''} onClick={() => setViewport('desktop')} aria-pressed={viewport === 'desktop'} title="Desktop preview"><Monitor /></button>
            <button type="button" className={viewport === 'tablet' ? 'is-active' : ''} onClick={() => setViewport('tablet')} aria-pressed={viewport === 'tablet'} title="Tablet preview"><Tablet /></button>
            <button type="button" className={viewport === 'mobile' ? 'is-active' : ''} onClick={() => setViewport('mobile')} aria-pressed={viewport === 'mobile'} title="Mobile preview"><Smartphone /></button>
          </div>
          <button type="button" className="avio-icon-button" onClick={() => setRightOpen((value) => !value)} aria-label={rightOpen ? 'Hide properties' : 'Show properties'} title={rightOpen ? 'Hide properties' : 'Show properties'}>
            <PanelRightClose />
          </button>
        </div>
        <div className={`avio-preview-stage avio-preview-${viewport}`}>
          <div className="avio-preview-frame" style={{ width: viewport === 'desktop' ? `calc(100% / ${zoom})` : viewport === 'tablet' ? '768px' : '390px', maxWidth: viewport === 'desktop' ? '100%' : 'none', transform: `scale(${zoom})` }}>
            <Puck.Preview id="avio-website-preview" />
          </div>
        </div>
      </main>

      {rightOpen && (
        <aside className="avio-inspector" aria-label="Element properties">
          <div className="avio-panel-heading avio-inspector-heading">
            <div><span className="avio-panel-eyebrow">PROPERTIES</span><h2>{selectedItem?.type ? selectedItem.type.replace(/([A-Z])/g, ' $1').trim() : 'Page settings'}</h2></div>
            <button type="button" className="avio-icon-button" onClick={() => setRightOpen(false)} aria-label="Close properties"><PanelRightClose /></button>
          </div>
          <div className="avio-fields">
            <Puck.Fields />
          </div>
        </aside>
      )}
    </div>
  );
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
      ...(options.headers || {}),
    },
  });
  const result = await response.json();
  if (!response.ok || !result?.success) throw new Error(result?.error || 'Website Studio request failed.');
  return result as T;
}

export function PortalWebsiteStudioBeta() {
  const { navigate } = useRouter();
  const [hasChanges, setHasChanges] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [site, setSite] = useState<any>(null);
  const [pages, setPages] = useState<any[]>([]);
  const [page, setPage] = useState<any>(null);
  const [editorData, setEditorData] = useState<any>(initialWebsiteData);
  const [editorInstanceVersion, setEditorInstanceVersion] = useState(0);
  const editorDataRef = React.useRef<any>(initialWebsiteData);
  const [errorMessage, setErrorMessage] = useState('');
  const [saveMessage, setSaveMessage] = useState('Loading website workspace');
  const [revisions, setRevisions] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  React.useEffect(() => {
    let active = true;
    const loadWorkspace = async () => {
      try {
        const result = await websiteBuilderRequest<{ sites: any[] }>('/website-builder/sites');
        if (!active) return;
        const selectedSite = result.sites?.[0] || null;
        setSite(selectedSite);
        if (!selectedSite) {
          setSaveMessage('No website has been created yet');
          return;
        }
        const pagesResult = await websiteBuilderRequest<{ pages: any[] }>('/website-builder/sites/' + selectedSite.id + '/pages');
        if (!active) return;
        setPages(pagesResult.pages || []);
        let selectedPage = pagesResult.pages?.find((item) => item.is_homepage) || pagesResult.pages?.[0] || null;
        if (!selectedPage) {
          const created = await websiteBuilderRequest<{ page: any }>('/website-builder/sites/' + selectedSite.id + '/pages', {
            method: 'POST',
            body: JSON.stringify({ title: 'Home', slug: 'home', data: initialWebsiteData }),
          });
          selectedPage = created.page;
          setPages([created.page]);
        } else {
          const loaded = await websiteBuilderRequest<{ page: any }>('/website-builder/pages/' + selectedPage.id);
          selectedPage = loaded.page;
        }
        if (!active) return;
        setPage(selectedPage);
        const nextData = selectedPage.draft_data || initialWebsiteData;
        editorDataRef.current = nextData;
        setEditorData(nextData);
        setSaveMessage('All changes saved');
      } catch (error: any) {
        if (active) {
          setErrorMessage(error?.message || 'Unable to load the website workspace.');
          setSaveMessage('Connection issue');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadWorkspace();
    return () => { active = false; };
  }, []);

  const selectPage = async (pageId: string) => {
    if (hasChanges) {
      setErrorMessage('Save your current page before switching to another page.');
      return;
    }
    if (pageId === page?.id) return;
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ page: any }>('/website-builder/pages/' + pageId);
      setPage(result.page);
      const nextData = result.page.draft_data || initialWebsiteData;
      editorDataRef.current = nextData;
      setEditorData(nextData);
      setHasChanges(false);
      setSaveMessage('All changes saved');
    } catch (error: any) {
      setErrorMessage(error?.message || 'Unable to open this page.');
    }
  };

  const createPage = async (title: string) => {
    if (hasChanges) {
      setErrorMessage('Save your current page before creating another page.');
      return;
    }
    const slug = title.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    if (!slug) return;
    try {
      setErrorMessage('');
      const result = await websiteBuilderRequest<{ page: any }>('/website-builder/sites/' + site.id + '/pages', {
        method: 'POST',
        body: JSON.stringify({ title, slug, data: initialWebsiteData, sortOrder: pages.length }),
      });
      setPages((current) => [...current, result.page]);
      setPage(result.page);
      const nextData = result.page.draft_data || initialWebsiteData;
      editorDataRef.current = nextData;
      setEditorData(nextData);
      setHasChanges(false);
      setSaveMessage('New page created');
    } catch (error: any) {
      setErrorMessage(error?.message || 'Unable to create this page.');
    }
  };

  const createWebsite = async () => {
    setSaving(true);
    setErrorMessage('');
    try {
      const created = await websiteBuilderRequest<{ site: any; page: any }>('/website-builder/sites', {
        method: 'POST',
        body: JSON.stringify({ name: 'My Website', homepageData: initialWebsiteData }),
      });
      setSite(created.site);
      setPages([created.page]);
      setPage(created.page);
      const nextData = created.page.draft_data || initialWebsiteData;
      editorDataRef.current = nextData;
      setEditorData(nextData);
      setHasChanges(false);
      setSaveMessage('Website created');
    } catch (error: any) {
      setErrorMessage(error?.message || 'Unable to create your website.');
    } finally {
      setSaving(false);
    }
  };

  const loadHistory = async () => {
    if (!page?.id || loadingHistory) return;
    setLoadingHistory(true);
    try {
      const result = await websiteBuilderRequest<{ revisions: any[] }>('/website-builder/pages/' + page.id + '/revisions');
      setRevisions(result.revisions || []);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Unable to load page history.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const restoreRevision = async (revision: number) => {
    if (!page?.id || hasChanges || saving || !Number.isInteger(revision) || revision < 1) return;
    setSaving(true);
    setErrorMessage('');
    try {
      const result = await websiteBuilderRequest<{ page: any }>('/website-builder/pages/' + page.id + '/restore/' + revision, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setPage(result.page);
      const nextData = result.page.draft_data || initialWebsiteData;
      editorDataRef.current = nextData;
      setEditorData(nextData);
      setHasChanges(false);
      setSaveMessage('Restored version ' + revision);
      // Puck keeps its own internal document state after mount. Recreate it only
      // after an explicit revision restore so the preview and inspector show the snapshot.
      setEditorInstanceVersion((version) => version + 1);
      const historyResult = await websiteBuilderRequest<{ revisions: any[] }>('/website-builder/pages/' + page.id + '/revisions');
      setRevisions(historyResult.revisions || []);
    } catch (error: any) {
      setErrorMessage(error?.message || 'Unable to restore this version.');
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = async () => {
    if (!page?.id || !hasChanges || saving) return;
    setSaving(true);
    setErrorMessage('');
    setSaveMessage('Saving changes…');
    const dataToSave = editorDataRef.current;
    try {
      const result = await websiteBuilderRequest<{ page: any }>('/website-builder/pages/' + page.id, {
        method: 'PUT',
        body: JSON.stringify({
          expectedRevision: page.revision,
          data: dataToSave,
          changeNote: 'Saved from AVIO Website Studio',
        }),
      });
      setPage(result.page);
      const hasEditsDuringSave = editorDataRef.current !== dataToSave;
      setHasChanges(hasEditsDuringSave);
      setSaveMessage(hasEditsDuringSave ? 'New edits not yet saved' : 'All changes saved');
    } catch (error: any) {
      setErrorMessage(error?.message || 'Unable to save your changes.');
      setSaveMessage('Save failed');
    } finally {
      setSaving(false);
    }
  };

  React.useEffect(() => {
    const handleSaveShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (hasChanges && !saving) void saveDraft();
      }
    };
    window.addEventListener('keydown', handleSaveShortcut);
    return () => window.removeEventListener('keydown', handleSaveShortcut);
  }, [hasChanges, saving, saveDraft]);

  if (loading) return <PortalLoadingScreen />;

  if (!site || !page) {
    return (
      <section className="avio-website-studio" aria-label="AVIO Website Studio">
        <header className="avio-studio-toolbar">
          <div className="avio-studio-heading">
            <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/portal/website/platform')}>Exit editor</Button>
            <span className="avio-studio-brand-mark" aria-hidden="true">A</span>
            <div className="min-w-0"><div className="flex items-center gap-2"><h1>Website Studio</h1><Badge tone="warning" size="sm">Beta</Badge></div><p>Set up your website workspace</p></div>
          </div>
        </header>
        <div className="avio-studio-empty-state">
          <div className="avio-studio-empty-icon"><ImageIcon /></div>
          <h2>Your website workspace is ready to be created.</h2>
          <p>Start with a structured homepage, then add your own sections, images, services and content in the visual editor.</p>
          {errorMessage && <p className="avio-studio-error" role="alert">{errorMessage}</p>}
          <Button variant="primary" size="md" onClick={createWebsite} disabled={saving}>{saving ? 'Creating website…' : 'Create my website'}</Button>
        </div>
      </section>
    );
  }

  return (
    <section className="avio-website-studio" aria-label="AVIO Website Studio">
      <header className="avio-studio-toolbar">
        <div className="avio-studio-heading">
          <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/portal/website/platform')}>Exit editor</Button>
          <span className="avio-studio-brand-mark" aria-hidden="true">A</span>
          <div className="min-w-0"><div className="flex items-center gap-2"><h1>Website Studio</h1><Badge tone="warning" size="sm">Beta</Badge></div><p>{site.name} · {page.title}</p></div>
        </div>
        <div className="avio-studio-actions">
          <span className="avio-studio-save-state" aria-live="polite"><Cloud className="h-3.5 w-3.5" />{saving ? 'Saving…' : hasChanges ? 'Unsaved changes' : saveMessage}</span>
          <Button variant="secondary" size="sm" disabled={!hasChanges || saving} onClick={saveDraft}><Save className="mr-1.5 h-3.5 w-3.5" />{saving ? 'Saving' : 'Save'}</Button>
          <Button variant="primary" size="sm" disabled title="Publishing will be enabled after the deployment workflow is complete"><UploadCloud className="mr-1.5 h-3.5 w-3.5" />Publish</Button>
        </div>
      </header>
      {errorMessage && <div className="avio-studio-error-banner" role="alert">{errorMessage}</div>}
      <div className="avio-studio-editor-frame">
        <Puck key={page.id + ':' + editorInstanceVersion} config={websitePuckConfig} data={editorData} onChange={(data) => { editorDataRef.current = data; setHasChanges(true); setSaveMessage('Unsaved changes'); }} headerTitle=" " height="100%" dnd={{ behavior: 'auto', enableDragHandle: true }} permissions={{ delete: true, drag: true, duplicate: true, edit: true, insert: true }}>
          <StudioWorkspace Puck={Puck} pageTitle={page.title} pages={pages} currentPageId={page.id} onSelectPage={selectPage} onCreatePage={createPage} revisions={revisions} onLoadHistory={loadHistory} onRestoreRevision={restoreRevision} loadingHistory={loadingHistory} canRestoreHistory={!hasChanges && !saving} />
        </Puck>
      </div>
    </section>
  );
}
