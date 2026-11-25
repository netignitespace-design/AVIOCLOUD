import React, { useMemo, useState } from 'react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button, Card } from '../../components/portal-ui';
import { ArrowLeft, Eye, Monitor, Plus, Smartphone, Type, Image as ImageIcon, LayoutGrid, MessageSquare, Settings2, Sparkles } from 'lucide-react';

type Block = { id: string; kind: string; title: string; body: string };

const initialBlocks: Block[] = [
  { id: 'hero', kind: 'Hero', title: 'A better space for your business.', body: 'Thoughtful service. Clear communication. Work that moves your business forward.' },
  { id: 'intro', kind: 'Text & image', title: 'Built around what matters.', body: 'Introduce your business, explain what makes it different and help visitors take the next step.' },
  { id: 'services', kind: 'Services', title: 'What we do', body: 'Present your main services in a clean, easy-to-scan layout.' },
];

const componentOptions = [
  { kind: 'Hero', icon: Sparkles, title: 'Hero section' },
  { kind: 'Text & image', icon: Type, title: 'Text and image' },
  { kind: 'Services', icon: LayoutGrid, title: 'Service cards' },
  { kind: 'Gallery', icon: ImageIcon, title: 'Image gallery' },
  { kind: 'Testimonials', icon: MessageSquare, title: 'Testimonials' },
];

export function PortalWebsiteStudioBeta() {
  const { navigate } = useRouter();
  const [blocks, setBlocks] = useState<Block[]>(initialBlocks);
  const [selectedId, setSelectedId] = useState('hero');
  const [pageTitle, setPageTitle] = useState('Home');
  const [siteName, setSiteName] = useState('Your Business');
  const [mobilePreview, setMobilePreview] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const selected = useMemo(() => blocks.find((block) => block.id === selectedId) || null, [blocks, selectedId]);

  const addBlock = (kind: string) => {
    const next: Block = {
      id: `block-${Date.now()}`,
      kind,
      title: kind === 'Hero' ? 'Your headline goes here.' : kind === 'Services' ? 'Our services' : `New ${kind.toLowerCase()} section`,
      body: 'Add your content here. You can refine the text and layout in the editor.',
    };
    setBlocks((current) => [...current, next]);
    setSelectedId(next.id);
  };

  const updateSelected = (field: 'title' | 'body', value: string) => {
    setBlocks((current) => current.map((block) => block.id === selectedId ? { ...block, [field]: value } : block));
  };

  return (
    <div className="flex flex-col gap-4 min-h-[70vh]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="secondary" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />} onClick={() => navigate('/portal/website/platform')}>Back</Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap"><h2 className="text-sm font-semibold text-[var(--portal-text)]">Website Studio</h2><Badge tone="info" size="sm">Prototype</Badge></div>
            <p className="text-[11px] text-[var(--portal-text-muted)]">Visual workspace concept · changes are temporary</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<Eye className="w-4 h-4" />} onClick={() => setPreviewMode((value) => !value)}>{previewMode ? 'Back to editor' : 'Preview page'}</Button>
          <Button variant="primary" size="sm" disabled title="Publishing is not connected in this prototype">Publish website</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[220px_minmax(0,1fr)_260px] gap-3 flex-1 min-h-0">
        {!previewMode && (
          <Card padding="md" className="flex flex-col gap-4">
            <div><h3 className="text-xs font-semibold text-[var(--portal-text)]">Add components</h3><p className="text-[11px] text-[var(--portal-text-muted)] mt-1">Build with AVIO-approved sections.</p></div>
            <div className="flex flex-col gap-1.5">
              {componentOptions.map((option) => (
                <button key={option.kind} type="button" onClick={() => addBlock(option.kind)} className="flex items-center gap-2.5 rounded-lg border border-transparent hover:border-[var(--portal-border)] hover:bg-[var(--portal-surface-hover)] px-2.5 py-2.5 text-left transition-colors">
                  <option.icon className="w-4 h-4 text-[var(--portal-text-secondary)]" />
                  <span className="text-xs font-medium text-[var(--portal-text)]">{option.title}</span>
                  <Plus className="w-3.5 h-3.5 ml-auto text-[var(--portal-text-muted)]" />
                </button>
              ))}
            </div>
            <div className="mt-auto rounded-lg bg-[var(--portal-surface-subtle)] p-3">
              <p className="text-[11px] font-semibold text-[var(--portal-text)]">Editor engine</p>
              <p className="text-[11px] text-[var(--portal-text-secondary)] mt-1">Puck is the selected candidate. This prototype is a layout preview, not the Puck editor.</p>
            </div>
          </Card>
        )}

        <Card padding="none" className="overflow-hidden flex flex-col min-h-[620px]">
          <div className="h-12 px-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-3 bg-[var(--portal-surface-subtle)]">
            <div className="flex items-center gap-2 min-w-0"><span className="w-2 h-2 rounded-full bg-amber-500" /><span className="text-[11px] font-medium text-[var(--portal-text-secondary)] truncate">{siteName.toLowerCase().replace(/\s+/g, '-')}.preview</span></div>
            <div className="flex items-center gap-1">
              <button type="button" aria-label="Desktop preview" onClick={() => setMobilePreview(false)} className={`h-8 w-8 rounded-md flex items-center justify-center ${!mobilePreview ? 'bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-sm' : 'text-[var(--portal-text-muted)]'}`}><Monitor className="w-4 h-4" /></button>
              <button type="button" aria-label="Mobile preview" onClick={() => setMobilePreview(true)} className={`h-8 w-8 rounded-md flex items-center justify-center ${mobilePreview ? 'bg-[var(--portal-surface)] text-[var(--portal-text)] shadow-sm' : 'text-[var(--portal-text-muted)]'}`}><Smartphone className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="flex-1 overflow-auto bg-[var(--portal-surface-subtle)] p-3 sm:p-5">
            <div className={`mx-auto min-h-full bg-white text-slate-900 shadow-xl transition-all ${mobilePreview ? 'max-w-[390px]' : 'max-w-5xl'}`}>
              <div className="h-14 px-5 sm:px-8 flex items-center justify-between border-b border-slate-100">
                <span className="font-semibold text-sm tracking-tight">{siteName || 'Your Business'}</span>
                <div className="hidden sm:flex items-center gap-5 text-[10px] text-slate-500"><span>Home</span><span>About</span><span>Services</span><span>Contact</span></div>
                <span className="rounded-full bg-slate-900 text-white px-3 py-2 text-[9px] font-semibold">Get in touch</span>
              </div>
              <div className="px-6 sm:px-12 py-14 sm:py-20 bg-gradient-to-br from-slate-950 via-slate-800 to-slate-700 text-white">
                <span className="text-[9px] uppercase tracking-[0.22em] text-slate-300">A clear message about your business</span>
                <h1 className="max-w-2xl text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.08] mt-4">{blocks[0]?.title || 'Your website headline'}</h1>
                <p className="max-w-xl text-sm leading-relaxed text-slate-300 mt-5">{blocks[0]?.body || 'Your supporting message appears here.'}</p>
                <span className="inline-flex mt-8 rounded-full bg-white text-slate-900 px-5 py-3 text-[10px] font-semibold">Start a conversation</span>
              </div>
              <div className="px-6 sm:px-12 py-12 flex flex-col gap-8">
                {blocks.slice(1).map((block) => (
                  <button key={block.id} type="button" disabled={previewMode} onClick={() => setSelectedId(block.id)} className={`w-full text-left rounded-xl p-4 sm:p-6 transition-all ${!previewMode && selectedId === block.id ? 'outline outline-2 outline-blue-500 bg-blue-50/40' : 'hover:bg-slate-50'}`}>
                    <span className="text-[9px] uppercase tracking-[0.18em] text-slate-400">{block.kind}</span>
                    <h2 className="text-xl sm:text-2xl font-semibold tracking-tight mt-2">{block.title}</h2>
                    <p className="text-sm leading-relaxed text-slate-500 mt-3 max-w-2xl">{block.body}</p>
                  </button>
                ))}
              </div>
              <div className="px-6 sm:px-12 py-8 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400"><span>{siteName}</span><span>Website preview</span></div>
            </div>
          </div>
        </Card>

        {!previewMode && (
          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex items-center gap-2"><Settings2 className="w-4 h-4 text-[var(--portal-text-secondary)]" /><h3 className="text-xs font-semibold text-[var(--portal-text)]">Page settings</h3></div>
            <label className="flex flex-col gap-1.5"><span className="text-[11px] font-medium text-[var(--portal-text-secondary)]">Website name</span><input value={siteName} onChange={(event) => setSiteName(event.target.value)} className="h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" /></label>
            <label className="flex flex-col gap-1.5"><span className="text-[11px] font-medium text-[var(--portal-text-secondary)]">Page name</span><input value={pageTitle} onChange={(event) => setPageTitle(event.target.value)} className="h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" /></label>
            <div className="pt-3 border-t border-[var(--portal-border)]">
              <p className="text-[11px] font-semibold text-[var(--portal-text)]">Selected section</p>
              {selected ? (
                <div className="flex flex-col gap-3 mt-3">
                  <span className="text-[10px] text-[var(--portal-text-muted)]">{selected.kind}</span>
                  <label className="flex flex-col gap-1.5"><span className="text-[11px] text-[var(--portal-text-secondary)]">Heading</span><input value={selected.title} onChange={(event) => updateSelected('title', event.target.value)} className="h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" /></label>
                  <label className="flex flex-col gap-1.5"><span className="text-[11px] text-[var(--portal-text-secondary)]">Text</span><textarea rows={4} value={selected.body} onChange={(event) => updateSelected('body', event.target.value)} className="rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 py-2 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)] resize-y" /></label>
                </div>
              ) : <p className="text-xs text-[var(--portal-text-muted)] mt-2">Select a section to edit its content.</p>}
            </div>
            <div className="mt-auto rounded-lg bg-[var(--portal-surface-subtle)] p-3 text-[11px] leading-relaxed text-[var(--portal-text-muted)]">Changes exist only in this browser session. Saving, version history, custom domains and publishing will be connected in later phases.</div>
          </Card>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--portal-text-muted)]">
        <span>Preview only · Not connected to GitHub, Supabase or Vercel publishing</span>
        <span className="hidden sm:inline">Page: {pageTitle}</span>
      </div>
    </div>
  );
}
