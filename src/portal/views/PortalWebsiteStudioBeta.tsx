import React, { useMemo, useState } from 'react';
import { useRouter } from '../../router/RouterContext';
import { Badge, Button, Card } from '../../components/portal-ui';
import {
  ArrowLeft, Eye, Monitor, Plus, Smartphone, Type, Image as ImageIcon,
  LayoutGrid, MessageSquare, Settings2, Sparkles, Trash2, Layers3,
  Globe, ChevronDown, Undo2, Redo2, PanelLeft, PanelRight,
} from 'lucide-react';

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
  { kind: 'Contact', icon: Globe, title: 'Contact section' },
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

  const removeSelected = () => {
    if (!selected) return;
    const next = blocks.filter((block) => block.id !== selected.id);
    setBlocks(next);
    setSelectedId(next[0]?.id || '');
  };

  return (
    <div className="flex flex-col gap-4 min-h-[75vh]">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="secondary" size="sm" leftIcon={<ArrowLeft className="w-4 h-4" />} onClick={() => navigate('/portal/website/platform')}>Back</Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-[var(--portal-text)]">Website Studio</h2>
              <Badge tone="info" size="sm">Design preview</Badge>
              <Badge tone="warning" size="sm">Not connected</Badge>
            </div>
            <p className="text-[11px] text-[var(--portal-text-muted)]">Explore the editing experience. Changes are temporary and are not saved.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="secondary" size="sm" leftIcon={<Eye className="w-4 h-4" />} onClick={() => setPreviewMode((value) => !value)}>{previewMode ? 'Back to editor' : 'Preview page'}</Button>
          <Button variant="secondary" size="sm" disabled title="Draft saving will be connected in a later phase">Save draft</Button>
          <Button variant="primary" size="sm" disabled title="Publishing will be connected after GitHub and Cloudflare integration">Publish</Button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--portal-border)] bg-[var(--portal-surface)] px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--portal-surface-subtle)] flex items-center justify-center"><Globe className="w-4 h-4 text-[var(--portal-text-secondary)]" /></div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--portal-text)] truncate">{siteName}</p>
            <p className="text-[10px] text-[var(--portal-text-muted)]">Unpublished website · Preview workspace</p>
          </div>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--portal-text-muted)]" />
        </div>
        <div className="hidden sm:flex items-center gap-1 text-[11px] text-[var(--portal-text-muted)]">
          <Undo2 className="w-3.5 h-3.5" /> <Redo2 className="w-3.5 h-3.5 ml-2" />
          <span className="ml-2">History will be available with saved revisions</span>
        </div>
      </div>

      <div className={`grid grid-cols-1 ${previewMode ? 'xl:grid-cols-[minmax(0,1fr)]' : 'xl:grid-cols-[210px_minmax(0,1fr)_250px]'} gap-3 flex-1 min-h-0`}>
        {!previewMode && (
          <Card padding="md" className="flex flex-col gap-4">
            <div className="flex items-center gap-2"><PanelLeft className="w-4 h-4 text-[var(--portal-text-secondary)]" /><h3 className="text-xs font-semibold text-[var(--portal-text)]">Pages & sections</h3></div>
            <div className="rounded-lg border border-[var(--portal-accent)]/35 bg-[var(--portal-accent)]/5 px-3 py-2.5">
              <p className="text-xs font-semibold text-[var(--portal-text)]">Home</p>
              <p className="text-[10px] text-[var(--portal-text-muted)] mt-0.5">/{pageTitle === 'Home' ? '' : pageTitle.toLowerCase()}</p>
            </div>
            <div className="pt-1">
              <div className="flex items-center justify-between mb-2"><p className="text-[11px] font-semibold text-[var(--portal-text-secondary)]">Page sections</p><Badge>{blocks.length}</Badge></div>
              <div className="flex flex-col gap-1">
                {blocks.map((block, index) => (
                  <button key={block.id} type="button" onClick={() => setSelectedId(block.id)} className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${selectedId === block.id ? 'bg-[var(--portal-accent)]/10 text-[var(--portal-text)]' : 'text-[var(--portal-text-secondary)] hover:bg-[var(--portal-surface-hover)]'}`}>
                    <Layers3 className="w-3.5 h-3.5 shrink-0" />
                    <span className="text-[11px] truncate">{index + 1}. {block.kind}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="border-t border-[var(--portal-border)] pt-3">
              <p className="text-[11px] font-semibold text-[var(--portal-text-secondary)] mb-2">Add a section</p>
              <div className="grid grid-cols-1 gap-1">
                {componentOptions.map((option) => (
                  <button key={option.kind} type="button" onClick={() => addBlock(option.kind)} className="flex items-center gap-2 rounded-lg px-2 py-2 text-left hover:bg-[var(--portal-surface-hover)] transition-colors">
                    <option.icon className="w-3.5 h-3.5 text-[var(--portal-text-muted)]" />
                    <span className="text-[11px] text-[var(--portal-text)]">{option.title}</span>
                    <Plus className="w-3 h-3 ml-auto text-[var(--portal-text-muted)]" />
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-auto rounded-lg bg-[var(--portal-surface-subtle)] p-3">
              <p className="text-[10px] font-semibold text-[var(--portal-text)]">AVIO component library</p>
              <p className="text-[10px] text-[var(--portal-text-muted)] mt-1 leading-relaxed">A controlled set of sections keeps websites consistent, responsive and secure.</p>
            </div>
          </Card>
        )}

        <Card padding="none" className="overflow-hidden flex flex-col min-h-[620px]">
          <div className="h-12 px-3 sm:px-4 border-b border-[var(--portal-border)] flex items-center justify-between gap-3 bg-[var(--portal-surface-subtle)]">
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
            <div className="flex items-center gap-2"><PanelRight className="w-4 h-4 text-[var(--portal-text-secondary)]" /><h3 className="text-xs font-semibold text-[var(--portal-text)]">Properties</h3></div>
            <label className="flex flex-col gap-1.5"><span className="text-[11px] font-medium text-[var(--portal-text-secondary)]">Website name</span><input value={siteName} onChange={(event) => setSiteName(event.target.value)} className="h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" /></label>
            <label className="flex flex-col gap-1.5"><span className="text-[11px] font-medium text-[var(--portal-text-secondary)]">Page name</span><input value={pageTitle} onChange={(event) => setPageTitle(event.target.value)} className="h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" /></label>
            <div className="border-t border-[var(--portal-border)] pt-3">
              <div className="flex items-center justify-between gap-2"><p className="text-[11px] font-semibold text-[var(--portal-text)]">Selected section</p>{selected && <button type="button" onClick={removeSelected} className="inline-flex items-center gap-1 text-[10px] text-rose-500 hover:text-rose-600"><Trash2 className="w-3 h-3" />Remove</button>}</div>
              {selected ? (
                <div className="flex flex-col gap-3 mt-3">
                  <Badge tone="neutral">{selected.kind}</Badge>
                  <label className="flex flex-col gap-1.5"><span className="text-[11px] text-[var(--portal-text-secondary)]">Heading</span><input value={selected.title} onChange={(event) => updateSelected('title', event.target.value)} className="h-9 rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)]" /></label>
                  <label className="flex flex-col gap-1.5"><span className="text-[11px] text-[var(--portal-text-secondary)]">Text</span><textarea rows={4} value={selected.body} onChange={(event) => updateSelected('body', event.target.value)} className="rounded-lg border border-[var(--portal-border)] bg-[var(--portal-surface)] px-2.5 py-2 text-xs text-[var(--portal-text)] outline-none focus:border-[var(--portal-accent)] resize-y" /></label>
                </div>
              ) : <p className="text-xs text-[var(--portal-text-muted)] mt-2">Add a section to begin editing.</p>}
            </div>
            <div className="mt-auto rounded-lg bg-[var(--portal-surface-subtle)] p-3 text-[10px] leading-relaxed text-[var(--portal-text-muted)]">This is a visual prototype. The real editor will use Puck, AVIO components and saved revisions.</div>
          </Card>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 text-[10px] text-[var(--portal-text-muted)]">
        <span>Prototype only · No GitHub commit or Cloudflare deployment is triggered</span>
        <span className="hidden sm:inline">Page: {pageTitle}</span>
      </div>
    </div>
  );
}
