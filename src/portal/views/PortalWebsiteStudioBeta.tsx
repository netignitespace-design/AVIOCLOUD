import React, { useState } from 'react';
import { Puck, createUsePuck } from '@puckeditor/core';
import {
  ArrowLeft, ChevronDown, Cloud, Layers3, LibraryBig, PanelLeftClose,
  PanelRightClose, Plus, Save, UploadCloud, WandSparkles, Monitor, Tablet, Smartphone, Undo2, Redo2,
} from 'lucide-react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button, PortalLoadingScreen } from '../../components/portal-ui';
import { initialWebsiteData, websitePuckConfig } from '../website-builder/websitePuckConfig';
import './website-studio.css';

const usePuck = createUsePuck();

type StudioTab = 'add' | 'layers' | 'pages' | 'assets';
type InspectorTab = 'content' | 'style' | 'advanced';

function StudioWorkspace({ Puck }: { Puck: typeof import('@puckeditor/core').Puck }) {
  const [activeTab, setActiveTab] = useState<StudioTab>('add');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('content');
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const selectedItem = usePuck((state) => state.selectedItem);\n  const history = usePuck((state) => state.history);
  const selected = Boolean(selectedItem);

  React.useEffect(() => {
    if (selected) setRightOpen(true);
    else setRightOpen(false);
  }, [selected]);

  const tabs: { id: StudioTab; label: string; icon: React.ReactNode }[] = [
    { id: 'add', label: 'Add', icon: <Plus /> },
    { id: 'layers', label: 'Layers', icon: <Layers3 /> },
    { id: 'pages', label: 'Pages', icon: <LibraryBig /> },
    { id: 'assets', label: 'Assets', icon: <WandSparkles /> },
  ];

  return (
    <div className={`avio-workspace ${leftOpen ? '' : 'is-left-collapsed'} ${rightOpen ? 'has-inspector' : ''}`}>
      <aside className="avio-left-dock" aria-label="Website tools">
        <div className="avio-tool-rail">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" className={`avio-tool-button ${activeTab === tab.id ? 'is-active' : ''}`} onClick={() => { setActiveTab(tab.id); setLeftOpen(true); }} aria-label={tab.label} title={tab.label}>
              {tab.icon}<span>{tab.label}</span>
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
                <p className="avio-panel-description">Drag a section onto your page, or select it to add.</p>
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
              <div className="avio-panel-empty">
                <LibraryBig />
                <h3>Page management</h3>
                <p>This workspace currently edits the Home page. Multi-page management is the next connected capability.</p>
                <span className="avio-feature-state">HOME · CURRENT PAGE</span>
              </div>
            )}
            {activeTab === 'assets' && (
              <div className="avio-panel-empty">
                <WandSparkles />
                <h3>Media library</h3>
                <p>Images and files will appear here when the AVIO asset library is connected. For now, use the media fields in the inspector where available.</p>
                <span className="avio-feature-state">ASSET LIBRARY NOT CONNECTED</span>
              </div>
            )}
          </div>
        )}
      </aside>

      <main className="avio-canvas-column">
        <div className="avio-canvas-toolbar">
          <div className="avio-canvas-page"><span className="avio-page-dot" /><span>Home</span><ChevronDown /></div>
          <div className="avio-canvas-hint">Select an element to edit its content</div>
          <div className="avio-history-controls" role="group" aria-label="Edit history">
            <button type="button" onClick={() => history.back()} disabled={!history.hasPast} title="Undo (Ctrl/Cmd + Z)" aria-label="Undo"><Undo2 /></button>
            <button type="button" onClick={() => history.forward()} disabled={!history.hasFuture} title="Redo (Ctrl/Cmd + Shift + Z)" aria-label="Redo"><Redo2 /></button>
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
          <div className="avio-preview-frame" style={{ width: viewport === 'desktop' ? '100%' : viewport === 'tablet' ? '768px' : '390px', maxWidth: viewport === 'desktop' ? '100%' : 'none' }}>
            <Puck.Preview />
          </div>
        </div>
      </main>

      {rightOpen && (
        <aside className="avio-inspector" aria-label="Element properties">
          <div className="avio-panel-heading avio-inspector-heading">
            <div><span className="avio-panel-eyebrow">PROPERTIES</span><h2>{selectedItem?.type ? selectedItem.type.replace(/([A-Z])/g, ' $1').trim() : 'Page settings'}</h2></div>
            <button type="button" className="avio-icon-button" onClick={() => setRightOpen(false)} aria-label="Close properties"><PanelRightClose /></button>
          </div>
          {selected ? (
            <>
              <div className="avio-inspector-tabs" role="tablist" aria-label="Property groups">
                {(['content', 'style', 'advanced'] as InspectorTab[]).map((tab) => <button key={tab} type="button" role="tab" aria-selected={inspectorTab === tab} className={inspectorTab === tab ? 'is-active' : ''} onClick={() => setInspectorTab(tab)}>{tab}</button>)}
              </div>
              {inspectorTab === 'content' ? <div className="avio-fields"><Puck.Fields /></div> : (
                <div className="avio-panel-empty avio-inspector-empty">
                  <WandSparkles />
                  <h3>{inspectorTab === 'style' ? 'Design controls' : 'Advanced settings'}</h3>
                  <p>{inspectorTab === 'style' ? 'Component-specific styling controls are being added without changing the published component data format.' : 'Responsive visibility and advanced layout controls will be enabled after their data model is in place.'}</p>
                </div>
              )}
            </>
          ) : (
            <div className="avio-panel-empty avio-inspector-empty">
              <WandSparkles />
              <h3>Nothing selected</h3>
              <p>Select a section on the canvas or choose one from Layers to edit its content.</p>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}

export function PortalWebsiteStudioBeta() {
  const { navigate } = useRouter();
  const [hasChanges, setHasChanges] = useState(false);

  return (
    <section className="avio-website-studio" aria-label="AVIO Website Studio">
      <header className="avio-studio-toolbar">
        <div className="avio-studio-heading">
          <Button variant="ghost" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => navigate('/portal/website/platform')}>Exit editor</Button>
          <span className="avio-studio-brand-mark" aria-hidden="true">A</span>
          <div className="min-w-0"><div className="flex items-center gap-2"><h1>Website Studio</h1><Badge tone="warning" size="sm">Beta</Badge></div><p>Build and edit your website</p></div>
        </div>
        <div className="avio-studio-actions">
          <span className="avio-studio-save-state" aria-live="polite"><Cloud className="h-3.5 w-3.5" />{hasChanges ? 'Unsaved changes · local only' : 'All changes are local'}</span>
          <Button variant="secondary" size="sm" disabled title="Draft storage is not connected yet"><Save className="mr-1.5 h-3.5 w-3.5" />Save</Button>
          <Button variant="primary" size="sm" disabled title="Publishing will be enabled after the publishing workflow is ready"><UploadCloud className="mr-1.5 h-3.5 w-3.5" />Publish</Button>
        </div>
      </header>
      <div className="avio-studio-editor-frame">
        <Puck config={websitePuckConfig} data={initialWebsiteData} onChange={() => setHasChanges(true)} headerTitle=" " height="100%" dnd={{ behavior: 'fluid', enableDragHandle: true }} permissions={{ delete: true, drag: true, duplicate: true, edit: true, insert: true }}>
          <StudioWorkspace Puck={Puck} />
        </Puck>
      </div>
    </section>
  );
}
