"use client";

import React from 'react';
import { Accessibility, Blocks, FileText, Gauge, Globe2, History, Images, Layers3, Palette, PanelsTopLeft, Settings2, Sparkles, WandSparkles } from 'lucide-react';
import { AvioDocumentHistory } from './history';
import type { AvioCommand } from './commands';
import { getAvioComponent } from './registry';
import { AvioSiteRenderer } from './AvioSiteRenderer';
import { AvioPageRenderer } from './AvioPageRenderer';
import { TemplateLivePreview, type TemplateLivePreviewKind } from './TemplateLivePreview';
import { createAvioGlobalPartContent, createAvioTemplateSubtree, getAvioTemplates, type AvioTemplateCategory } from './templates';
import { AVIO_PAGE_LAYOUTS, AVIO_SITE_STARTERS } from './siteStarters';
import { AVIO_TEMPLATE_CATEGORY_OPTIONS, AVIO_TEMPLATE_STYLE_OPTIONS, AVIO_TEMPLATE_COLLECTION_OPTIONS, matchesAvioTemplateLibraryFilters, getAvioTemplateLibraryMetadata, readAvioTemplateLibraryPreferences, updateAvioTemplateLibraryPreferences, type AvioTemplateLibraryMode } from './templateLibrary';
import { createAvioGlobalPartFromTemplate, createEmptyAvioSiteManifest, validateAvioSiteManifest } from './site';
import { createEmptyAvioPageDocument, validateAvioPageDocument } from './document';
import type { AvioAsset, AvioNode, AvioPageDocument, AvioResponsiveStyles, AvioSiteManifest, AvioSiteTheme, AvioStyleProperty, JsonValue } from './types';
import { filterAvioAssets, isAvioAssetInUse, validateAvioAsset, validateAvioAssetFile } from './assets';
import { AVIO_SITE_THEME_PRESETS, DEFAULT_AVIO_SITE_THEME, applyAvioSiteThemePreset, isSafeAvioThemeTokenKey, mergeAvioSiteTheme, validateAvioSiteTheme } from './theme';
import { applyAvioStylePreset, createAvioStylePreset, getAvioBuiltInStylePresets, readAvioStylePresets } from './stylePresets';
import { analyzeAvioAccessibility, analyzeAvioDesign, analyzeAvioPerformance } from './diagnostics';
import { cloneAvioSavedSection, createAvioSavedSection, createAvioSavedSectionPreviewDocument, readAvioSavedSections, type AvioSavedSection } from './reusableSections';
import { AVIO_ICON_LIBRARY } from './iconLibrary';
import { AvioIconView } from './IconView';
import { cloneAvioSavedComponent, createAvioSavedComponent, createAvioSavedComponentPreviewDocument, readAvioSavedComponents, type AvioSavedComponent } from './reusableComponents';
import {
  buildAvioDraftStorageKey,
  evaluateAvioLocalDraftRecovery,
  parseAvioLocalDraft,
  serializeAvioLocalDraft,
  type AvioDraftRecoveryEvaluation,
  type AvioLocalDraftSnapshot,
} from './draftRecovery';
import { ThemeToggle } from '../../../components/ThemeToggle';
import { InspectorChoiceGroup, SpacingBoxControl, ThemeTokenControl } from './InspectorControls';
import './native-editor.css';

type NativePanel = 'add' | 'layers' | 'pages' | 'history' | 'site' | 'templates' | 'assets' | 'design' | 'settings' | 'accessibility' | 'assistant' | 'performance';
type NativeViewport = 'desktop' | 'tablet' | 'mobile';
type InspectorTab = 'content' | 'layout' | 'style' | 'advanced';
type ThemeTokenGroup = 'colors' | 'typography' | 'spacing' | 'radii' | 'shadows' | 'backgrounds' | 'effects' | 'contentWidths';
const THEME_TOKEN_GROUPS: Array<{ id: ThemeTokenGroup; label: string }> = [
  { id: 'colors', label: 'Brand colours' },
  { id: 'typography', label: 'Typography' },
  { id: 'spacing', label: 'Spacing' },
  { id: 'radii', label: 'Corner radius' },
  { id: 'shadows', label: 'Shadows' },
  { id: 'backgrounds', label: 'Backgrounds' },
  { id: 'effects', label: 'Visual effects' },
  { id: 'contentWidths', label: 'Content widths' },
];
const normalizeThemeTokenKey = (label: string) => {
  const words = label.trim().split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (!words.length) return '';
  return words[0].toLowerCase() + words.slice(1).map((word) => word[0].toUpperCase() + word.slice(1)).join('');
};
type TemplatePreviewState = { kind: TemplateLivePreviewKind; templateId: string; title: string; description: string; actionLabel: string; actionType: 'page' | 'website' | 'template' };
const EMPTY_ASSETS: AvioAsset[] = [];
const EMPTY_PAGES: AvioNativePageOption[] = [];
const EMPTY_SITES: AvioNativeSiteOption[] = [];

function hasThemeTokenName(tokens: Record<string, string | number>, name: string): boolean {
  const normalize = (key: string) => key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()).toLowerCase();
  return Object.keys(tokens).some((existing) => normalize(existing) === normalize(name));
}

export type AvioNativePageOption = { id: string; title: string; slug: string; is_homepage?: boolean };
export type AvioNativeSiteOption = { id: string; name: string; status?: 'draft' | 'published' | 'archived' };
export type AvioNativeRevisionOption = { id: string; revision: number; change_note?: string | null; created_at?: string; created_by?: string | null };

const AVIO_COLOR_PRESETS = [
  '#111827', '#FFFFFF', '#F3F4F6', '#D1D5DB', '#64748B', '#2563EB',
  '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899',
] as const;

const AVIO_ROW_LAYOUT_PRESETS: Array<{ id: string; name: string; description: string; widths: Array<string | null> }> = [
  { id: 'one', name: 'One column', description: 'A single full-width content area.', widths: [null] },
  { id: 'two-equal', name: 'Two equal columns', description: 'Two balanced content areas.', widths: [null, null] },
  { id: 'three-equal', name: 'Three equal columns', description: 'Three balanced content areas.', widths: [null, null, null] },
  { id: 'four-equal', name: 'Four equal columns', description: 'Four balanced content areas.', widths: [null, null, null, null] },
  { id: 'one-third-two-thirds', name: 'One third + two thirds', description: 'A narrow column beside a wider column.', widths: ['33.333%', '66.667%'] },
  { id: 'two-thirds-one-third', name: 'Two thirds + one third', description: 'A wider column beside a narrow column.', widths: ['66.667%', '33.333%'] },
  { id: 'one-quarter-three-quarters', name: 'One quarter + three quarters', description: 'A sidebar beside the main content.', widths: ['25%', '75%'] },
  { id: 'three-quarters-one-quarter', name: 'Three quarters + one quarter', description: 'Main content beside a sidebar.', widths: ['75%', '25%'] },
];

function toPickerHex(value: string) {
  const normalized = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(normalized)) return normalized;
  if (/^#[0-9a-f]{3}$/i.test(normalized)) {
    return '#' + normalized.slice(1).split('').map((part) => part + part).join('');
  }
  return '#000000';
}

function NumericRangeControl({ label, value, min, max, step = 1, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void;
}) {
  const safeValue = Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
  return (
    <div className="avio-native-range-control">
      <label className="avio-native-field">
        <span>{label}</span>
        <div className="avio-native-range-inputs">
          <input type="range" min={min} max={max} step={step} value={safeValue}
            aria-label={label + ' slider'} onChange={(event) => onChange(Number(event.target.value))} />
          <input type="number" min={min} max={max} step={step} value={safeValue} aria-label={label}
            onChange={(event) => {
              const next = event.target.value === '' ? min : Number(event.target.value);
              if (Number.isFinite(next)) onChange(Math.min(max, Math.max(min, next)));
            }} />
        </div>
      </label>
    </div>
  );
}

function cssLengthSliderValue(value: string) {
  const match = value.trim().match(/^(-?[0-9]+(?:[.][0-9]+)?)(px|rem|em)$/i);
  if (!match) return 0;
  const unit = match[2].toLowerCase();
  const pixels = Number(match[1]) * (unit === 'rem' || unit === 'em' ? 16 : 1);
  return Math.min(1600, Math.max(0, Number.isFinite(pixels) ? pixels : 0));
}

function CssLengthControl({ label, value, placeholder, onChange, max = 1600 }: {
  label: string; value: string; placeholder?: string; onChange: (value: string) => void; max?: number;
}) {
  const sliderValue = Math.min(max, cssLengthSliderValue(value));
  return (
    <div className="avio-native-range-control avio-native-css-length-control">
      <label className="avio-native-field">
        <span>{label}</span>
        <div className="avio-native-range-inputs">
          <input type="range" min={0} max={max} step={1} value={sliderValue}
            aria-label={label + ' slider'} onChange={(event) => onChange(event.target.value + 'px')} />
          <input type="text" inputMode="text" value={value} aria-label={label}
            placeholder={placeholder || 'e.g. 24px, 10%, auto'}
            onChange={(event) => onChange(event.target.value)} />
        </div>
      </label>
    </div>
  );
}

function fontSizeSliderValue(value: string) {
  const raw = value.trim();
  const match = raw.match(/^clamp\(\s*(-?(?:\d+\.?\d*|\.\d+))(px|rem|em)?\s*,/i)
    || raw.match(/^(-?(?:\d+\.?\d*|\.\d+))(px|rem|em)?$/i);
  if (!match) return 16;
  const unit = (match[2] || 'px').toLowerCase();
  const pixels = Number(match[1]) * (unit === 'rem' || unit === 'em' ? 16 : 1);
  return Math.min(240, Math.max(8, Number.isFinite(pixels) ? pixels : 16));
}

function FontSizeControl({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="avio-native-range-control avio-native-font-size-control">
      <label className="avio-native-field">
        <span>Font size</span>
        <div className="avio-native-range-inputs">
          <input type="range" min={8} max={240} step={1} value={fontSizeSliderValue(value)}
            aria-label="Font size slider" onChange={(event) => onChange(event.target.value + 'px')} />
          <input type="text" inputMode="text" value={value} aria-label="Font size"
            placeholder="32px or clamp(...)"
            onChange={(event) => {
              const next = event.target.value.trim();
              onChange(/^-?(?:\d+\.?\d*|\.\d+)$/.test(next) ? next + 'px' : event.target.value);
            }} />
        </div>
      </label>
    </div>
  );
}

function ColorControl({ label, value, onChange, pickerValue }: {
  label: string; value: string; onChange: (value: string) => void; pickerValue?: string;
}) {
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => setDraft(value), [value]);
  const commitHex = (next: string) => {
    if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(next.trim())) onChange(next.trim().toUpperCase());
  };
  return (
    <div className="avio-native-color-control">
      <span className="avio-native-color-label">{label}</span>
      <div className="avio-native-color-inputs">
        <input type="color" value={toPickerHex(pickerValue ?? value)} aria-label={label + ' color picker'}
          onChange={(event) => onChange(event.target.value.toUpperCase())} />
        <input type="text" value={draft} aria-label={label} placeholder="#RRGGBB" spellCheck={false}
          onChange={(event) => { setDraft(event.target.value); commitHex(event.target.value); }}
          onBlur={() => setDraft(value)} />
      </div>
      <div className="avio-native-color-swatches" role="group" aria-label={label + ' quick colours'}>
        {AVIO_COLOR_PRESETS.map((color) => (
          <button key={color} type="button"
            className={toPickerHex(pickerValue ?? value).toUpperCase() === color ? 'is-selected' : ''}
            style={{ backgroundColor: color }} aria-label={'Select ' + label + ' ' + color}
            aria-pressed={toPickerHex(pickerValue ?? value).toUpperCase() === color} onClick={() => onChange(color)} />
        ))}
      </div>
    </div>
  );
}


export type AvioNativeEditorProps = {
  initialDocument?: AvioPageDocument;
  pageRevision?: number;
  manifestRevision?: number;
  pageTitle?: string;
  siteId?: string;
  siteName?: string;
  pages?: AvioNativePageOption[];
  sites?: AvioNativeSiteOption[];
  currentSiteId?: string;
  onSelectSite?: (siteId: string) => void | Promise<void>;
  currentPageId?: string;
  previewPages?: AvioPageDocument[];
  onLoadPreviewPage?: (pageId: string) => Promise<AvioPageDocument | null>;
  onSelectPage?: (pageId: string) => void;
  onCreatePage?: (title: string) => void | Promise<void>;
  onApplySiteStarter?: (starterId: string) => void | Promise<void>;
  onDeletePage?: (pageId: string) => void | Promise<void>;
  onRenamePage?: (pageId: string, title: string, slug: string) => void | Promise<void>;
  onDuplicatePage?: (pageId: string) => void | Promise<void>;
  onSetHomepage?: (pageId: string) => void | Promise<void>;
  onMovePage?: (pageId: string, direction: 'up' | 'down') => void | Promise<void>;
  onLoadHistory?: () => Promise<AvioNativeRevisionOption[]>;
  onRestoreRevision?: (revision: number) => Promise<AvioPageDocument>;
  onDocumentChange?: (document: AvioPageDocument, site: AvioSiteManifest) => void;
  externalDirty?: boolean;
  onExit?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  externalError?: string;
  initialSiteManifest?: AvioSiteManifest;
  siteManifestEnabled?: boolean;
  onSave?: (document: AvioPageDocument, site: AvioSiteManifest) => Promise<void> | void;
  autosaveDelayMs?: number;
  saving?: boolean;
  saveStatus?: string;
  resolveAsset?: (assetId: string) => string | undefined;
  assets?: AvioAsset[];
  assetLoading?: boolean;
  assetLoadError?: string;
  onRetryAssets?: () => void | Promise<void>;
  onUploadAsset?: (file: File, altText?: string) => Promise<AvioAsset>;
  onUpdateAssetAlt?: (assetId: string, altText: string) => Promise<AvioAsset>;
  onDeleteAsset?: (assetId: string) => Promise<void> | void;
  siteStatus?: 'draft' | 'published' | 'archived';
  onArchiveSite?: () => Promise<void> | void;
  onDeleteSite?: () => Promise<void> | void;
};

const makeId = () => typeof crypto !== 'undefined' && 'randomUUID' in crypto
  ? crypto.randomUUID()
  : `avio-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

function defaultNode(type: string): AvioNode | null {
  const definition = getAvioComponent(type);
  if (!definition) return null;
  return {
    id: makeId(),
    type,
    componentVersion: definition.version,
    props: structuredClone(definition.defaultProps),
    styles: {},
    slots: Object.fromEntries(Object.keys(definition.slots).map((slot) => [slot, []])),
    meta: { label: definition.label },
  };
}

function findInsertionTarget(document: AvioPageDocument, selectedNodeId: string | null, type: string) {
  const candidates: Array<{ node: AvioNode; selectedSlot?: string }> = [];
  const selectedNode = selectedNodeId ? document.nodes[selectedNodeId] : undefined;
  if (selectedNode) candidates.push({ node: selectedNode });

  if (selectedNodeId) {
    for (const parent of Object.values(document.nodes)) {
      const selectedSlot = Object.entries(parent.slots).find(([, ids]) => ids.includes(selectedNodeId))?.[0];
      if (selectedSlot) candidates.push({ node: parent, selectedSlot });
    }
  }

  const root = document.nodes[document.rootNodeId];
  if (root && !candidates.some((candidate) => candidate.node.id === root.id)) candidates.push({ node: root });

  for (const candidate of candidates) {
    const definition = getAvioComponent(candidate.node.type);
    if (!definition) continue;
    for (const [slotName, slot] of Object.entries(definition.slots)) {
      if (!slot.accepts.includes(type)) continue;
      const children = candidate.node.slots[slotName] ?? [];
      const selectedIndex = candidate.selectedSlot === slotName ? children.indexOf(selectedNodeId ?? '') : -1;
      return {
        parentId: candidate.node.id,
        slot: slotName,
        index: selectedIndex >= 0 ? selectedIndex + 1 : children.length,
      };
    }
  }
  return null;
}

function NodeTree({
  nodeId,
  document,
  selectedId,
  onSelect,
  onToggleHidden,
  onToggleLocked,
  collapsedIds,
  onToggleCollapsed,
  onMoveNode,
  onMoveNodeBy,
  protectedNodeId,
  siblingIndex = -1,
  siblingCount = 0,
  depth = 0,
  ancestorLocked = false,
}: {
  nodeId: string;
  document: AvioPageDocument;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onToggleHidden: (id: string, hidden: boolean) => void;
  onToggleLocked: (id: string, locked: boolean) => void;
  collapsedIds: ReadonlySet<string>;
  onToggleCollapsed: (id: string) => void;
  onMoveNode: (sourceId: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
  onMoveNodeBy: (nodeId: string, direction: -1 | 1) => void;
  protectedNodeId?: string;
  siblingIndex?: number;
  siblingCount?: number;
  depth?: number;
  ancestorLocked?: boolean;
}) {
  const node = document.nodes[nodeId];
  if (!node) return null;
  const definition = getAvioComponent(node.type);
  const childEntries = Object.values(node.slots).flatMap((ids) => ids.map((childId, index) => ({ childId, index, count: ids.length })));
  const childIds = childEntries.map((entry) => entry.childId);
  const hasChildren = childIds.length > 0;
  const collapsed = collapsedIds.has(nodeId);
  const layerName = node.meta?.label || definition?.label || node.type;
  const lockedAncestor = ancestorLocked;
  const effectivelyLocked = Boolean(node.meta?.locked || lockedAncestor);
  const canMoveLayer = node.type !== 'PageRoot' && nodeId !== protectedNodeId && !effectivelyLocked && siblingCount > 1 && siblingIndex >= 0;
  const [dragOver, setDragOver] = React.useState(false);
  const handleLayerDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setDragOver(false);
    const sourceId = event.dataTransfer.getData('application/x-avio-node-id');
    if (!sourceId || sourceId === nodeId || effectivelyLocked || nodeId === protectedNodeId) return;
    const source = document.nodes[sourceId];
    if (!source || source.meta?.locked) return;
    const acceptsSource = Object.values(definition?.slots ?? {}).some((slot) => slot.accepts.includes(source.type));
    const rect = event.currentTarget.getBoundingClientRect();
    const relativeY = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
    const position = acceptsSource && relativeY > 0.25 && relativeY < 0.75
      ? 'inside'
      : relativeY < 0.5 ? 'before' : 'after';
    onMoveNode(sourceId, nodeId, position);
  };
  return (
    <div className="avio-native-layer-group">
      <div
        className={`avio-native-layer-row ${selectedId === nodeId ? 'is-selected' : ''} ${dragOver ? 'is-drop-target' : ''}`}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('application/x-avio-node-id')) return;
          if (effectivelyLocked || nodeId === protectedNodeId) {
            setDragOver(false);
            event.dataTransfer.dropEffect = 'none';
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = 'move';
          setDragOver(true);
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
        }}
        onDrop={handleLayerDrop}
      >
        {hasChildren ? <button type="button" className="avio-native-layer-collapse" style={{ marginLeft: 8 + depth * 14 }} aria-expanded={!collapsed} aria-label={(collapsed ? 'Expand' : 'Collapse') + ' children for ' + layerName} title={collapsed ? 'Expand children' : 'Collapse children'} onClick={() => onToggleCollapsed(nodeId)}>{collapsed ? '▸' : '▾'}</button> : <span className="avio-native-layer-collapse-placeholder" style={{ marginLeft: 8 + depth * 14 }} />}
        <button
          type="button"
          draggable={node.type !== 'PageRoot' && !effectivelyLocked}
          onDragStart={(event) => {
            if (node.type === 'PageRoot' || effectivelyLocked) { event.preventDefault(); return; }
            event.currentTarget.closest('.avio-native-workspace')?.classList.add('is-dragging-component');
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('application/x-avio-node-id', nodeId);
          }}
          className={`avio-native-layer ${selectedId === nodeId ? 'is-selected' : ''}`}
          style={{ paddingLeft: 4 }}
          onClick={() => onSelect(nodeId)}
          onDragEnd={(event) => event.currentTarget.closest('.avio-native-workspace')?.classList.remove('is-dragging-component')}
          aria-label={'Select layer ' + layerName}
          aria-keyshortcuts={node.type !== 'PageRoot' && !effectivelyLocked ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
          title={node.type !== 'PageRoot' && !effectivelyLocked ? 'Drag to move this layer · Use Alt+↑ or Alt+↓ to reorder' : lockedAncestor ? 'This layer is inside a locked container' : undefined}
        >
          <span className="avio-native-layer-dot" />
          <span className="avio-native-layer-name">{node.meta?.label || definition?.label || node.type}</span>
          {node.meta?.hidden && <span className="avio-native-layer-state">Hidden</span>}
          {node.meta?.locked && <span className="avio-native-layer-state">Locked</span>}
        </button>
        <button type="button" className="avio-native-layer-toggle" onClick={() => onToggleHidden(nodeId, !node.meta?.hidden)} aria-label={(node.meta?.hidden ? 'Show' : 'Hide') + ' layer ' + (node.meta?.label || definition?.label || node.type)} title={node.meta?.hidden ? 'Show layer' : 'Hide layer'} disabled={node.type === 'PageRoot' || effectivelyLocked}>{node.meta?.hidden ? '◉' : '◎'}</button>
        <button type="button" className="avio-native-layer-toggle" onClick={() => onToggleLocked(nodeId, !node.meta?.locked)} aria-label={(node.meta?.locked ? 'Unlock' : 'Lock') + ' layer ' + (node.meta?.label || definition?.label || node.type)} title={node.meta?.locked ? 'Unlock layer' : 'Lock layer'} disabled={node.type === 'PageRoot' || lockedAncestor}>{node.meta?.locked ? '🔒' : '⌑'}</button>
        {canMoveLayer && (
          <span className="avio-native-layer-move-controls">
            <button type="button" className="avio-native-layer-move" onClick={() => onMoveNodeBy(nodeId, -1)} aria-label={'Move layer ' + layerName + ' up'} title="Move up" disabled={siblingIndex <= 0}>↑</button>
            <button type="button" className="avio-native-layer-move" onClick={() => onMoveNodeBy(nodeId, 1)} aria-label={'Move layer ' + layerName + ' down'} title="Move down" disabled={siblingIndex >= siblingCount - 1}>↓</button>
          </span>
        )}
      </div>
      {!collapsed && childEntries.map(({ childId, index, count }) => <NodeTree key={childId} nodeId={childId} document={document} selectedId={selectedId} onSelect={onSelect} onToggleHidden={onToggleHidden} onToggleLocked={onToggleLocked} collapsedIds={collapsedIds} onToggleCollapsed={onToggleCollapsed} onMoveNode={onMoveNode} onMoveNodeBy={onMoveNodeBy} protectedNodeId={protectedNodeId} siblingIndex={index} siblingCount={count} depth={depth + 1} ancestorLocked={effectivelyLocked} />)}
    </div>
  );
}

export function AvioNativeEditor({
  initialDocument,
  pageRevision,
  manifestRevision,
  initialSiteManifest,
  siteManifestEnabled = true,
  pageTitle = 'Home',
  siteId = '',
  siteName = 'My website',
  pages = EMPTY_PAGES,
  sites = EMPTY_SITES,
  currentSiteId,
  onSelectSite,
  currentPageId,
  previewPages,
  onLoadPreviewPage,
  onSelectPage,
  onCreatePage,
  onApplySiteStarter,
  onDeletePage,
  onRenamePage,
  onDuplicatePage,
  onSetHomepage,
  onMovePage,
  onLoadHistory,
  onRestoreRevision,
  onDocumentChange,
  externalDirty = false,
  onExit,
  onDirtyChange,
  externalError,
  onSave,
  autosaveDelayMs = 1500,
  saving = false,
  saveStatus,
  resolveAsset,
  assets = EMPTY_ASSETS,
  assetLoading = false,
  assetLoadError = '',
  onRetryAssets,
  onUploadAsset,
  onUpdateAssetAlt,
  onDeleteAsset,
  siteStatus = 'draft',
  onArchiveSite,
  onDeleteSite,
}: AvioNativeEditorProps) {
  const [document, setDocument] = React.useState<AvioPageDocument>(() => initialDocument ?? createEmptyAvioPageDocument('native-page', makeId));
  const [siteManifest, setSiteManifest] = React.useState<AvioSiteManifest>(() => initialSiteManifest ?? createEmptyAvioSiteManifest((siteName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'avio-site').slice(0, 100), document.pageId));
  const latestDocumentRef = React.useRef(document);
  latestDocumentRef.current = document;
  const latestSiteManifestRef = React.useRef(siteManifest);
  latestSiteManifestRef.current = siteManifest;
  // Keep the latest persistence handler without making autosave depend on callback identity.
  const onSaveRef = React.useRef(onSave);
  onSaveRef.current = onSave;
  const theme = mergeAvioSiteTheme(siteManifest.theme);
  const customThemeTokens = THEME_TOKEN_GROUPS.flatMap((group) => {
    const values = theme[group.id] as Record<string, string | number>;
    const defaults = DEFAULT_AVIO_SITE_THEME[group.id] as Record<string, string | number>;
    return Object.entries(values)
      .filter(([key]) => !Object.prototype.hasOwnProperty.call(defaults, key))
      .map(([key, value]) => ({ group: group.id, groupLabel: group.label, key, value }));
  });
  const savedSections = React.useMemo(() => readAvioSavedSections(siteManifest.settings), [siteManifest.settings]);
  const savedComponents = React.useMemo(() => readAvioSavedComponents(siteManifest.settings), [siteManifest.settings]);
  const stylePresets = React.useMemo(() => readAvioStylePresets(siteManifest.settings), [siteManifest.settings]);
  const templateLibraryPreferences = React.useMemo(() => readAvioTemplateLibraryPreferences(siteManifest.settings), [siteManifest.settings]);
  const historyRef = React.useRef<AvioDocumentHistory | null>(null);
  if (!historyRef.current) historyRef.current = new AvioDocumentHistory(document);
  const [selectedId, setSelectedId] = React.useState<string | null>(document.rootNodeId);
  const [editingMode, setEditingMode] = React.useState<'simple' | 'advanced'>('simple');
  const quickStartStorageKey = 'avio-website-studio-quick-start-dismissed-v1:' + (siteId || document.pageId);
  const [showGettingStarted, setShowGettingStarted] = React.useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      return window.localStorage.getItem(quickStartStorageKey) !== 'true';
    } catch {
      return true;
    }
  });
  const dismissGettingStarted = () => {
    setShowGettingStarted(false);
    try {
      window.localStorage.setItem(quickStartStorageKey, 'true');
    } catch {
      // The guide can still be dismissed for this editor session if storage is unavailable.
    }
  };
  const initialCanvasIsEmpty = Object.values(document.nodes[document.rootNodeId]?.slots ?? {}).flat().length === 0;
  const [activePanel, setActivePanel] = React.useState<NativePanel>(initialCanvasIsEmpty ? 'templates' : 'add');
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [desktopPanelCollapsed, setDesktopPanelCollapsed] = React.useState(false);
  const [wireframeMode, setWireframeMode] = React.useState(false);
  const [inspectorOpen, setInspectorOpen] = React.useState(false);
  const [inspectorTab, setInspectorTab] = React.useState<InspectorTab>('content');
  const [sectionPickerOpen, setSectionPickerOpen] = React.useState(false);
  const [sectionInsertIndex, setSectionInsertIndex] = React.useState<number | null>(null);
  const [layoutPickerOpen, setLayoutPickerOpen] = React.useState(false);
  const [layoutInsertSectionId, setLayoutInsertSectionId] = React.useState<string | null>(null);
  const [moreMenuOpen, setMoreMenuOpen] = React.useState(false);
  const moreMenuTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const previousMoreMenuOpenRef = React.useRef(false);
  const [collapsedLayerIds, setCollapsedLayerIds] = React.useState<Set<string>>(() => new Set());
  const [blockSearch, setBlockSearch] = React.useState('');
  const [blockCategory, setBlockCategory] = React.useState<'all' | 'layout' | 'text' | 'media' | 'business' | 'site' | 'icons'>('all');
  const [savedSectionName, setSavedSectionName] = React.useState('');
  const [savedComponentName, setSavedComponentName] = React.useState('');
  const [stylePresetName, setStylePresetName] = React.useState('');
  const [viewport, setViewport] = React.useState<NativeViewport>('desktop');
  const [activeBreakpoint, setActiveBreakpoint] = React.useState<'base' | 'tablet' | 'mobile'>('base');
  const [zoom, setZoom] = React.useState(1);
  const [status, setStatus] = React.useState('All changes saved');
  const [saveError, setSaveError] = React.useState('');
  const [savedSnapshot, setSavedSnapshot] = React.useState(() => JSON.stringify({ document, siteManifest }));
  const savedSnapshotRef = React.useRef(savedSnapshot);
  const [sitePartKind, setSitePartKind] = React.useState<'header' | 'footer'>('header');
  const [globalPartEditingKind, setGlobalPartEditingKind] = React.useState<'header' | 'footer' | null>(null);
  const pageDocumentBackupRef = React.useRef<AvioPageDocument | null>(null);
  const [newPageTitle, setNewPageTitle] = React.useState('');
  const [editingPageId, setEditingPageId] = React.useState<string | null>(null);
  const [editingPageTitle, setEditingPageTitle] = React.useState('');
  const [editingPageSlug, setEditingPageSlug] = React.useState('');
  const [templateCategory, setTemplateCategory] = React.useState<AvioTemplateCategory>('section');
  const [startMode, setStartMode] = React.useState<'page' | 'website' | 'sections' | 'siteParts' | 'components'>('page');
  const [templateSearch, setTemplateSearch] = React.useState('');
  const [templateCategoryFilter, setTemplateCategoryFilter] = React.useState('all');
  const [templateStyleFilter, setTemplateStyleFilter] = React.useState('all');
  const [templateCollectionFilter, setTemplateCollectionFilter] = React.useState('all');
  const [templatePreview, setTemplatePreview] = React.useState<TemplatePreviewState | null>(null);
  const [savedSectionPreview, setSavedSectionPreview] = React.useState<AvioSavedSection | null>(null);
  const [savedComponentPreview, setSavedComponentPreview] = React.useState<AvioSavedComponent | null>(null);
  const [templatePreviewViewport, setTemplatePreviewViewport] = React.useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [activeThemePreset, setActiveThemePreset] = React.useState<'custom' | 'balanced' | 'minimal' | 'bold' | 'dark' | 'warm'>('custom');
  const [newThemeTokenGroup, setNewThemeTokenGroup] = React.useState<ThemeTokenGroup>('colors');
  const [newThemeTokenName, setNewThemeTokenName] = React.useState('');
  const [newThemeTokenValue, setNewThemeTokenValue] = React.useState('');
  const [newThemeTokenError, setNewThemeTokenError] = React.useState('');
  const [customColorTokenName, setCustomColorTokenName] = React.useState('');
  const [customColorTokenValue, setCustomColorTokenValue] = React.useState('#2563eb');
  const [customTypographyTokenName, setCustomTypographyTokenName] = React.useState('');
  const [customTypographyTokenValue, setCustomTypographyTokenValue] = React.useState('Manrope, ui-sans-serif, system-ui, sans-serif');
  const [customSpacingTokenName, setCustomSpacingTokenName] = React.useState('');
  const [customSpacingTokenValue, setCustomSpacingTokenValue] = React.useState('32px');
  const [customAdvancedTokenGroup, setCustomAdvancedTokenGroup] = React.useState<'radii' | 'shadows' | 'backgrounds' | 'effects' | 'contentWidths'>('radii');
  const [customAdvancedTokenName, setCustomAdvancedTokenName] = React.useState('');
  const [customAdvancedTokenValue, setCustomAdvancedTokenValue] = React.useState('16px');
  const [inlineEdit, setInlineEdit] = React.useState<{ nodeId: string; property: string; value: string } | null>(null);
  const [draggingComponentType, setDraggingComponentType] = React.useState<string | null>(null);
  const [assetLibrary, setAssetLibrary] = React.useState<AvioAsset[]>(assets);
  const [assetSearch, setAssetSearch] = React.useState('');
  const [assetAltFilter, setAssetAltFilter] = React.useState<'all' | 'missing' | 'complete'>('all');
  const [assetSort, setAssetSort] = React.useState<'name' | 'largest' | 'smallest'>('name');
  const [uploadAltText, setUploadAltText] = React.useState('');
  const [editingAssetId, setEditingAssetId] = React.useState<string | null>(null);
  const [editingAssetAlt, setEditingAssetAlt] = React.useState('');
  const [savingAssetAlt, setSavingAssetAlt] = React.useState(false);
  const [uploadingAsset, setUploadingAsset] = React.useState(false);
  const assetInputRef = React.useRef<HTMLInputElement | null>(null);
  const inlineEditRef = React.useRef<{ nodeId: string; property: string; value: string } | null>(null);
  const clipboardRef = React.useRef<{ rootId: string; nodes: Record<string, AvioNode> } | null>(null);
  const [hasClipboard, setHasClipboard] = React.useState(false);
  const styleClipboardRef = React.useRef<AvioResponsiveStyles | null>(null);
  const [hasStyleClipboard, setHasStyleClipboard] = React.useState(false);
  const [historyItems, setHistoryItems] = React.useState<AvioNativeRevisionOption[]>([]);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [restoringRevision, setRestoringRevision] = React.useState<number | null>(null);
  const [autosavePaused, setAutosavePaused] = React.useState(false);
  const [saveCycle, setSaveCycle] = React.useState(0);
  // Prevent overlapping saves before the parent `saving` prop catches up.
  const saveInFlightRef = React.useRef(false);
  const externalDirtyAcknowledgedRef = React.useRef(false);
  const followUpSaveRef = React.useRef(false);
  const [recoveryCandidate, setRecoveryCandidate] = React.useState<{
    snapshot: AvioLocalDraftSnapshot;
    evaluation: AvioDraftRecoveryEvaluation;
  } | null>(null);
  const [previewOpen, setPreviewOpen] = React.useState(false);
  const [previewPageId, setPreviewPageId] = React.useState(() => currentPageId ?? document.pageId);
  const [previewViewport, setPreviewViewport] = React.useState<NativeViewport>('desktop');
  const [previewCache, setPreviewCache] = React.useState<Record<string, AvioPageDocument>>({});
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [previewNotice, setPreviewNotice] = React.useState('');

  React.useEffect(() => { setAssetLibrary(assets); }, [assets]);

  React.useEffect(() => {
    const nextDocument = initialDocument ?? document;
    const pageChanged = !!initialDocument && initialDocument.pageId !== document.pageId;
    if (pageChanged) {
      historyRef.current?.replaceDocument(initialDocument);
      setDocument(initialDocument);
      setSelectedId(initialDocument.rootNodeId);
      const nextIsEmpty = Object.values(initialDocument.nodes[initialDocument.rootNodeId]?.slots ?? {}).flat().length === 0;
      if (nextIsEmpty) {
        setActivePanel('templates');
        setPanelOpen(true);
        setDesktopPanelCollapsed(false);
      }
    }
    const nextSite = initialSiteManifest ?? createEmptyAvioSiteManifest(
      (siteName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'avio-site').slice(0, 100),
      nextDocument.pageId,
    );
    const siteIdChanged = nextSite.siteId !== siteManifest.siteId;
    const pageOrderChanged = !siteIdChanged && JSON.stringify(nextSite.pageOrder) !== JSON.stringify(siteManifest.pageOrder);
    if (siteIdChanged) setSiteManifest(nextSite);
    else if (pageOrderChanged) setSiteManifest({ ...siteManifest, pageOrder: nextSite.pageOrder });
    const snapshotDocument = pageChanged ? nextDocument : document;
    const snapshotSite = siteIdChanged ? nextSite : siteManifest;
    const nextSavedSnapshot = JSON.stringify({ document: snapshotDocument, siteManifest: snapshotSite });
    savedSnapshotRef.current = nextSavedSnapshot;
    setSavedSnapshot(nextSavedSnapshot);
    setAutosavePaused(false);

    if (typeof window !== 'undefined') {
      try {
        const key = buildAvioDraftStorageKey(snapshotSite.siteId, snapshotDocument.pageId);
        const parsed = parseAvioLocalDraft(window.localStorage.getItem(key), snapshotSite.siteId, snapshotDocument.pageId);
        const evaluation = evaluateAvioLocalDraftRecovery(parsed, pageRevision, snapshotDocument, snapshotSite);
        if (parsed && evaluation.recoverable) {
          setRecoveryCandidate({ snapshot: parsed, evaluation });
        } else {
          setRecoveryCandidate(null);
        }
      } catch {
        setRecoveryCandidate(null);
      }
    }
  // Hydrate only when the active page/site identity changes. A successful save
  // advances pageRevision while the editor may already contain newer local edits;
  // treating that revision bump as a fresh load can incorrectly mark those edits saved.
  }, [initialDocument?.pageId, initialSiteManifest?.siteId, siteName]);

  React.useEffect(() => {
    if (!globalPartEditingKind) onDocumentChange?.(document, siteManifest);
  }, [document, siteManifest, onDocumentChange, globalPartEditingKind]);

  const currentHistory = historyRef.current!.getState();
  // Avoid serialising the full site document when only transient UI state changes.
  // Large pages now pay this cost only when the document or site manifest changes.
  const editorSnapshot = React.useMemo(() => JSON.stringify({ document, siteManifest }), [document, siteManifest]);
  if (!externalDirty) externalDirtyAcknowledgedRef.current = false;
  const isDirty = editorSnapshot !== savedSnapshot || (externalDirty && !externalDirtyAcknowledgedRef.current);
  React.useEffect(() => { onDirtyChange?.(isDirty); }, [isDirty, onDirtyChange]);
  const selectedNode = selectedId ? document.nodes[selectedId] : null;
  const nodeParentMap = React.useMemo(() => {
    const parents = new Map<string, string>();
    for (const parent of Object.values(document.nodes)) {
      for (const children of Object.values(parent.slots)) {
        for (const childId of children) parents.set(childId, parent.id);
      }
    }
    return parents;
  }, [document.nodes]);
  const selectedNodeIsProtectedGlobalRoot = Boolean(globalPartEditingKind && selectedNode?.id === siteManifest.globalParts[globalPartEditingKind]?.rootId);
  const selectedDefinition = selectedNode ? getAvioComponent(selectedNode.type) : undefined;
  const selectedNodePath = React.useMemo(() => {
    if (!selectedNode) return [];
    const path: AvioNode[] = [];
    const visited = new Set<string>();
    let current: AvioNode | undefined = selectedNode;
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      path.unshift(current);
      if (current.id === document.rootNodeId) break;
      const parentId = nodeParentMap.get(current.id);
      current = parentId ? document.nodes[parentId] : undefined;
    }
    return path;
  }, [document.nodes, document.rootNodeId, nodeParentMap, selectedId]);
  const accessibilityDiagnostics = React.useMemo(() => analyzeAvioAccessibility(document), [document]);
  const designSuggestions = React.useMemo(() => analyzeAvioDesign(document), [document]);
  const performanceDiagnostics = React.useMemo(() => analyzeAvioPerformance(document, assetLibrary), [document, assetLibrary]);
  const toggleLayerCollapsed = (nodeId: string) => setCollapsedLayerIds((current) => {
    const next = new Set(current);
    if (next.has(nodeId)) next.delete(nodeId);
    else next.add(nodeId);
    return next;
  });
  const reviewDiagnostic = (nodeId?: string) => {
    const targetId = nodeId && document.nodes[nodeId] ? nodeId : document.rootNodeId;
    setSelectedId(targetId);
    setInspectorOpen(true);
    setPanelOpen(false);
    setDesktopPanelCollapsed(true);
  };

  const clearLocalDraft = React.useCallback((targetSiteId = siteManifest.siteId, targetPageId = document.pageId) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(buildAvioDraftStorageKey(targetSiteId, targetPageId));
    } catch {
      // Ignore storage quota/access failures.
    }
  }, [siteManifest.siteId, document.pageId]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || globalPartEditingKind || recoveryCandidate) return;
    if (!isDirty) return;
    try {
      const key = buildAvioDraftStorageKey(siteManifest.siteId, document.pageId);
      const snapshot: AvioLocalDraftSnapshot = {
        schemaVersion: 1,
        siteId: siteManifest.siteId,
        pageId: document.pageId,
        pageRevision,
        manifestRevision,
        document,
        siteManifest,
        updatedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(key, serializeAvioLocalDraft(snapshot));
    } catch {
      // Ignore storage quota/private mode errors cleanly.
    }
  }, [isDirty, document, siteManifest, pageRevision, manifestRevision, globalPartEditingKind, recoveryCandidate]);

  React.useEffect(() => {
    if (typeof window === 'undefined' || !window.document?.documentElement || !window.document?.body) return;
    const html = window.document.documentElement;
    const body = window.document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevOverscroll = body.style.overscrollBehavior;
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      body.style.overscrollBehavior = prevOverscroll;
    };
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined' || (!isDirty && !saving)) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty, saving]);

  const commit = React.useCallback((command: AvioCommand, label?: string, mergeKey?: string, createId?: () => string) => {
    try {
      const result = historyRef.current!.execute(command, { label, mergeKey, createId });
      setDocument(result.document);
      setStatus('Unsaved changes');
      setSaveError('');
      setAutosavePaused(false);
      return result;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This edit could not be applied.');
      return undefined;
    }
  }, []);

  const undo = () => {
    const selectedParent = selectedId
      ? Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(selectedId)))
      : undefined;
    const next = historyRef.current!.undo();
    setDocument(next.document);
    if (selectedId && !next.document.nodes[selectedId]) {
      setSelectedId(selectedParent?.id ?? next.document.rootNodeId);
    }
    setStatus('Unsaved changes');
    setSaveError('');
    setAutosavePaused(false);
  };

  const redo = () => {
    const redoStack = historyRef.current!.getState().redoStack;
    const redoCommand = redoStack[redoStack.length - 1]?.redo;
    const restoredId = redoCommand?.type === 'restore-subtree'
      ? Object.keys(redoCommand.nodes)[0]
      : redoCommand?.type === 'insert-node'
        ? redoCommand.node.id
        : undefined;
    const next = historyRef.current!.redo();
    setDocument(next.document);
    if (restoredId && next.document.nodes[restoredId]) setSelectedId(restoredId);
    setStatus('Unsaved changes');
    setSaveError('');
    setAutosavePaused(false);
  };

  const save = React.useCallback(async (): Promise<boolean> => {
    if (!onSaveRef.current || saving || saveInFlightRef.current) return false;
    if (!isDirty) return true;
    saveInFlightRef.current = true;
    setStatus('Saving…');
    setSaveError('');
    setAutosavePaused(false);
    try {
      const nextSite = { ...siteManifest, pageOrder: pages.length > 0 ? pages.map((page) => page.id) : [document.pageId] };
      const savedDocument = document;
      const savedPageId = document.pageId;
      const savedSnapshot = JSON.stringify({ document: savedDocument, siteManifest: nextSite });
      latestSiteManifestRef.current = nextSite;
      setSiteManifest(nextSite);
      await onSaveRef.current(savedDocument, nextSite);
      savedSnapshotRef.current = savedSnapshot;
      setSavedSnapshot(savedSnapshot);
      externalDirtyAcknowledgedRef.current = true;
      const latestSnapshot = JSON.stringify({
        document: latestDocumentRef.current,
        siteManifest: latestSiteManifestRef.current,
      });
      const hasNewerChanges = latestSnapshot !== savedSnapshot;
      onDirtyChange?.(hasNewerChanges);
      if (!hasNewerChanges) {
        clearLocalDraft(nextSite.siteId, savedPageId);
        setRecoveryCandidate(null);
        setStatus('All changes saved');
      } else {
        // A newer edit landed while this request was in flight. Keep its local
        // recovery snapshot and schedule another save once this request finishes.
        setStatus('New changes need saving');
        followUpSaveRef.current = true;
      }
      return true;
    } catch (error) {
      setAutosavePaused(true);
      setStatus('Save failed');
      setSaveError(error instanceof Error ? error.message : 'Unable to save this page.');
      return false;
    } finally {
      saveInFlightRef.current = false;
      if (followUpSaveRef.current) {
        followUpSaveRef.current = false;
        setSaveCycle((cycle) => cycle + 1);
      }
    }
  }, [saving, isDirty, siteManifest, pages, document, clearLocalDraft, onDirtyChange]);

  const exitStudio = async () => {
    if (!onExit || globalPartEditingKind) return;
    if (inlineEdit) {
      setSaveError('Finish inline editing before leaving Website Studio.');
      return;
    }
    if (saving || saveInFlightRef.current) {
      setSaveError('Wait for the current save to finish before leaving Website Studio.');
      return;
    }
    if (isDirty) {
      const saved = await save();
      if (!saved) return;
      const latestSnapshot = JSON.stringify({
        document: latestDocumentRef.current,
        siteManifest: latestSiteManifestRef.current,
      });
      if (latestSnapshot !== savedSnapshotRef.current) {
        setSaveError('Newer changes are still being saved. Wait for the save to finish, then exit.');
        return;
      }
    }
    onExit();
  };

  React.useEffect(() => {
    if (
      !onSaveRef.current
      || autosaveDelayMs <= 0
      || !isDirty
      || saving
      || Boolean(inlineEdit)
      || Boolean(globalPartEditingKind)
      || autosavePaused
      || Boolean(recoveryCandidate)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      void save();
    }, autosaveDelayMs);
    return () => window.clearTimeout(timer);
  }, [autosaveDelayMs, isDirty, saving, inlineEdit, globalPartEditingKind, autosavePaused, recoveryCandidate, saveCycle, save]);

  const restoreLocalDraft = () => {
    if (!recoveryCandidate) return;
    const { snapshot } = recoveryCandidate;
    historyRef.current!.replaceDocument(snapshot.document);
    setDocument(snapshot.document);
    setSelectedId(snapshot.document.rootNodeId);
    if (siteManifestEnabled) setSiteManifest(snapshot.siteManifest);
    setRecoveryCandidate(null);
    setAutosavePaused(false);
    setSaveError('');
    setStatus('Local draft restored · unsaved');
  };

  const discardLocalDraft = () => {
    if (!recoveryCandidate) return;
    clearLocalDraft(recoveryCandidate.snapshot.siteId, recoveryCandidate.snapshot.pageId);
    setRecoveryCandidate(null);
  };

  const refreshHistory = React.useCallback(async () => {
    if (!onLoadHistory) return;
    setHistoryLoading(true);
    setSaveError('');
    try {
      setHistoryItems(await onLoadHistory());
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to load revision history.');
    } finally {
      setHistoryLoading(false);
    }
  }, [onLoadHistory]);

  React.useEffect(() => {
    if (activePanel === 'history') void refreshHistory();
  }, [activePanel, refreshHistory]);

  const restoreRevision = async (revision: number) => {
    if (!onRestoreRevision || saving || restoringRevision !== null) return;
    if (isDirty) {
      setSaveError('Save your current changes before restoring an earlier version.');
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm('Restore version ' + revision + '? Your current saved version will remain in history.')) return;
    setRestoringRevision(revision);
    setSaveError('');
    try {
      const restoredDocument = await onRestoreRevision(revision);
      historyRef.current!.replaceDocument(restoredDocument);
      setDocument(restoredDocument);
      setSelectedId(restoredDocument.rootNodeId);
      const restoredSnapshot = JSON.stringify({ document: restoredDocument, siteManifest });
      savedSnapshotRef.current = restoredSnapshot;
      setSavedSnapshot(restoredSnapshot);
      setStatus('Restored version ' + revision);
      if (onLoadHistory) setHistoryItems(await onLoadHistory());
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to restore this version.');
    } finally {
      setRestoringRevision(null);
    }
  };

  const beginInlineEdit = (nodeId: string, property: string, value: string) => {
    const next = { nodeId, property, value };
    inlineEditRef.current = next;
    setInlineEdit(next);
  };

  const changeInlineEdit = (value: string) => {
    if (!inlineEditRef.current) return;
    const next = { ...inlineEditRef.current, value };
    inlineEditRef.current = next;
    setInlineEdit(next);
  };

  const commitInlineEdit = () => {
    const current = inlineEditRef.current;
    if (!current) return;
    inlineEditRef.current = null;
    setInlineEdit(null);
    commit({ type: 'set-prop', nodeId: current.nodeId, path: [current.property], value: current.value }, 'Edit text');
  };

  const cancelInlineEdit = () => {
    inlineEditRef.current = null;
    setInlineEdit(null);
  };

  const moveNodeBy = (nodeId: string, direction: -1 | 1) => {
    const target = document.nodes[nodeId];
    if (!target || target.id === document.rootNodeId || target.meta?.locked || hasLockedAncestor(nodeId)
      || (globalPartEditingKind && target.id === siteManifest.globalParts[globalPartEditingKind]?.rootId)) return;
    const parent = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(nodeId)));
    const slot = parent && Object.entries(parent.slots).find(([, ids]) => ids.includes(nodeId))?.[0];
    if (!parent || !slot) return;
    const index = parent.slots[slot].indexOf(nodeId);
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= parent.slots[slot].length) return;
    const result = commit({ type: 'move-node', nodeId, parentId: parent.id, slot, index: nextIndex }, direction < 0 ? 'Move element up' : 'Move element down');
    if (result) setSelectedId(nodeId);
  };

  const moveSelected = (direction: -1 | 1) => {
    if (selectedNode) moveNodeBy(selectedNode.id, direction);
  };

  React.useEffect(() => {
    const handleKeys = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(target?.matches('input, textarea, select') || target?.isContentEditable);
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !typing) {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y' && !typing) {
        event.preventDefault();
        redo();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'd' && !typing) {
        event.preventDefault();
        duplicateSelected();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'c' && !typing && copySelected()) {
        event.preventDefault();
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'v' && !typing && pasteCopied()) {
        event.preventDefault();
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (!typing) { event.preventDefault(); removeSelected(); }
      }
      if (event.altKey && event.key === 'ArrowUp' && !typing) {
        event.preventDefault();
        moveSelected(-1);
      }
      if (event.altKey && event.key === 'ArrowDown' && !typing) {
        event.preventDefault();
        moveSelected(1);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      }
      if (event.key === 'Escape') {
        if (previewOpen) setPreviewOpen(false);
        else if (inlineEditRef.current) cancelInlineEdit();
        else if (moreMenuOpen) setMoreMenuOpen(false);
        else if (panelOpen || inspectorOpen) {
          setPanelOpen(false);
          setInspectorOpen(false);
        }
        else if (globalPartEditingKind) finishGlobalPartEdit();
        else setSelectedId(document.rootNodeId);
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  });

  React.useEffect(() => {
    if (moreMenuOpen) {
      window.document.getElementById('avio-native-more-menu')
        ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
        ?.focus();
    } else if (previousMoreMenuOpenRef.current) {
      moreMenuTriggerRef.current?.focus();
    }
    previousMoreMenuOpenRef.current = moreMenuOpen;
  }, [moreMenuOpen]);

  const insertTemplateAtTarget = (templateId: string, targetId: string, position: 'inside' | 'before' | 'after') => {
    const template = getAvioTemplates().find((item) => item.id === templateId);
    const target = document.nodes[targetId];
    if (!template || template.category !== 'section' || !target) return;
    let destination: { parentId: string; slot: string; index: number } | null = null;
    if (position === 'inside') {
      const definition = getAvioComponent(target.type);
      const accepted = definition && Object.entries(definition.slots).find(([, slot]) => slot.accepts.includes('Section'));
      if (accepted) destination = { parentId: target.id, slot: accepted[0], index: target.slots[accepted[0]]?.length ?? 0 };
    }
    if (!destination && targetId === document.rootNodeId) {
      destination = { parentId: target.id, slot: 'content', index: position === 'before' ? 0 : (target.slots.content?.length ?? 0) };
    }
    if (!destination) {
      const parent = Object.values(document.nodes).find((item) => Object.values(item.slots).some((ids) => ids.includes(targetId)));
      const slot = parent && Object.entries(parent.slots).find(([, ids]) => ids.includes(targetId))?.[0];
      if (parent && slot) {
        const targetIndex = parent.slots[slot].indexOf(targetId);
        destination = { parentId: parent.id, slot, index: targetIndex + (position === 'after' ? 1 : 0) };
      }
    }
    if (!destination) return;
    try {
      const subtree = createAvioTemplateSubtree(templateId, makeId);
      const result = commit({
        type: 'restore-subtree',
        ...destination,
        nodes: subtree.nodes,
      }, 'Add ' + template.name);
      if (result) {
        setSelectedId(subtree.rootId);
        setPanelOpen(false);
        setInspectorOpen(false);
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This section could not be added.');
    }
  };

  const handleInsertComponent = (type: string, targetId: string, position: 'inside' | 'before' | 'after') => {
    const globalRootId = globalPartEditingKind ? siteManifest.globalParts[globalPartEditingKind]?.rootId : undefined;
    if (globalPartEditingKind && targetId === document.rootNodeId) return;
    if (globalPartEditingKind && targetId === globalRootId && position !== 'inside') position = 'inside';
    if (type.startsWith('template:')) {
      insertTemplateAtTarget(type.slice('template:'.length), targetId, position);
      return;
    }
    const node = defaultNode(type);
    const target = document.nodes[targetId];
    if (!node || !target) return;
    let destination: { parentId: string; slot: string; index: number } | null = null;
    if (position === 'inside') {
      const definition = getAvioComponent(target.type);
      const accepted = definition && Object.entries(definition.slots).find(([, slot]) => slot.accepts.includes(type));
      if (accepted) destination = { parentId: target.id, slot: accepted[0], index: target.slots[accepted[0]]?.length ?? 0 };
    }
    if (!destination) {
      const parent = Object.values(document.nodes).find((item) => Object.values(item.slots).some((ids) => ids.includes(targetId)));
      const slot = parent && Object.entries(parent.slots).find(([, ids]) => ids.includes(targetId))?.[0];
      if (parent && slot) {
        const targetIndex = parent.slots[slot].indexOf(targetId);
        destination = { parentId: parent.id, slot, index: targetIndex + (position === 'after' ? 1 : 0) };
      }
    }
    if (!destination) return;
    const result = commit({ type: 'insert-node', node, ...destination }, 'Add ' + (node.meta?.label ?? type));
    if (result) setSelectedId(node.id);
  };

  const selectAsset = (asset: AvioAsset) => {
    const validation = validateAvioAsset(asset);
    if (!validation.valid) {
      setSaveError(validation.issues.join(' '));
      return;
    }
    if (asset.siteId !== siteManifest.siteId) {
      setSaveError('Choose an image from this website’s media library.');
      return;
    }
    if (selectedNode?.type === 'Gallery') {
      const currentImages = Array.isArray(selectedNode.props.images)
        ? selectedNode.props.images as Array<{ assetId: string; alt: string; caption: string }>
        : [];
      if (currentImages.some((item) => item.assetId === asset.id)) {
        setSaveError('That image is already in this gallery.');
        return;
      }
      commit({
        type: 'set-prop',
        nodeId: selectedNode.id,
        path: ['images'],
        value: [...currentImages, { assetId: asset.id, alt: asset.altText, caption: '' }],
      }, 'Add gallery image');
      setActivePanel('assets');
      setPanelOpen(true);
      setInspectorOpen(false);
      setDesktopPanelCollapsed(false);
      return;
    }
    if (selectedNode?.type === 'Section') {
      commit({
        type: 'batch',
        commands: [
          { type: 'set-prop', nodeId: selectedNode.id, path: ['backgroundAssetId'], value: asset.id },
          { type: 'set-prop', nodeId: selectedNode.id, path: ['backgroundSize'], value: selectedNode.props.backgroundSize ?? 'cover' },
          { type: 'set-prop', nodeId: selectedNode.id, path: ['backgroundPosition'], value: selectedNode.props.backgroundPosition ?? 'center' },
        ],
      }, 'Choose section background image');
      setActivePanel('layers');
      setPanelOpen(false);
      setInspectorOpen(true);
      return;
    }
    if (selectedNode?.type === 'Image') {
      commit({
        type: 'batch',
        commands: [
          { type: 'set-prop', nodeId: selectedNode.id, path: ['assetId'], value: asset.id },
          { type: 'set-prop', nodeId: selectedNode.id, path: ['src'], value: '' },
          { type: 'set-prop', nodeId: selectedNode.id, path: ['alt'], value: asset.altText },
        ],
      }, 'Choose image asset');
      setActivePanel('layers');
      return;
    }
    const node = defaultNode('Image');
    if (!node) return;
    node.props = { ...node.props, assetId: asset.id, src: '', alt: asset.altText };
    const target = findInsertionTarget(document, selectedId, 'Image');
    if (!target) {
      setSaveError('Select a section or container that can accept an image.');
      return;
    }
    const result = commit({ type: 'insert-node', node, ...target }, 'Insert image');
    if (result) {
      setSelectedId(node.id);
      setActivePanel('layers');
    }
  };

  const uploadAsset = async (file?: File) => {
    if (!file) return;
    const validation = validateAvioAssetFile(file);
    if (!validation.valid) {
      setSaveError(validation.issues.join(' '));
      return;
    }
    if (!onUploadAsset) {
      setSaveError('Media uploads are not connected to storage yet.');
      return;
    }
    setUploadingAsset(true);
    setSaveError('');
    try {
      const asset = await onUploadAsset(file, uploadAltText.trim());
      const assetValidation = validateAvioAsset(asset);
      if (!assetValidation.valid) throw new Error(assetValidation.issues.join(' '));
      setAssetLibrary((current) => [asset, ...current.filter((item) => item.id !== asset.id)]);
      setUploadAltText('');
      setStatus('Image uploaded to your media library');
      // Complete the image action in the current selection context after upload.
      // This also supports section backgrounds and gallery items, not only Image nodes.
      if (selectedNode && ['Image', 'Section', 'Gallery'].includes(selectedNode.type)) {
        selectAsset(asset);
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The image could not be uploaded.');
    } finally {
      setUploadingAsset(false);
      if (assetInputRef.current) assetInputRef.current.value = '';
    }
  };

  const saveAssetAltText = async (assetId: string) => {
    if (!onUpdateAssetAlt || savingAssetAlt) return;
    setSavingAssetAlt(true);
    setSaveError('');
    try {
      const updated = await onUpdateAssetAlt(assetId, editingAssetAlt.trim());
      setAssetLibrary((current) => current.map((item) => item.id === assetId ? updated : item));
      setEditingAssetId(null);
      setEditingAssetAlt('');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to update image alternative text.');
    } finally {
      setSavingAssetAlt(false);
    }
  };

  const deleteAsset = async (assetId: string) => {
    if (!onDeleteAsset) return;
    const allLoadedPages = [...(previewPages ?? []), document];
    if (isAvioAssetInUse(assetId, allLoadedPages, siteManifest)) {
      setSaveError('This image is still used on this website. Replace it in the page or global design before deleting it.');
      return;
    }
    try {
      await onDeleteAsset(assetId);
      setAssetLibrary((current) => current.filter((asset) => asset.id !== assetId));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The image could not be removed.');
    }
  };

  const addTemplate = (templateId: string) => {
    try {
      const template = getAvioTemplates().find((item) => item.id === templateId);
      if (!template) throw new Error('Unknown template.');
      if (template.category === 'header' || template.category === 'footer') {
        const currentPart = siteManifest.globalParts[template.category];
        if (currentPart && !window.confirm('Replace the active site-wide ' + template.category + ' with "' + template.name + '"? The current global part will be replaced across this website.')) return;
        const part = createAvioGlobalPartFromTemplate(template.category, template.id, 'sitepart-' + makeId(), template.name, makeId);
        setSiteManifest((current) => ({ ...current, globalParts: { ...current.globalParts, [template.category]: part } }));
        setStatus('Unsaved changes');
        setSaveError('');
        setActivePanel('site');
        setSitePartKind(template.category);
        return;
      }
      const subtree = createAvioTemplateSubtree(templateId, makeId);
      const root = document.nodes[document.rootNodeId];
      const result = commit({
        type: 'restore-subtree',
        parentId: root.id,
        slot: 'content',
        index: root.slots.content.length,
        nodes: subtree.nodes,
      }, 'Add template');
      if (result) {
        setSelectedId(subtree.rootId);
        setActivePanel('layers');
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This template could not be added.');
    }
  };

  const applyPageLayout = (layoutId: string) => {
    const layout = AVIO_PAGE_LAYOUTS.find((item) => item.id === layoutId);
    const root = document.nodes[document.rootNodeId];
    if (!layout || !root || !root.slots.content) {
      setSaveError('This page layout is unavailable for the current page.');
      return;
    }
    const existing = [...root.slots.content];
    if (existing.length > 0 && typeof window !== 'undefined' && !window.confirm(
      'Replace the current page content with the ' + layout.name + ' layout? You can undo this change immediately after applying it.'
    )) return;
    try {
      const subtrees = layout.sections.map((templateId) => createAvioTemplateSubtree(templateId, makeId));
      const commands: AvioCommand[] = existing.map((nodeId) => ({ type: 'remove-node', nodeId }));
      subtrees.forEach((subtree, index) => commands.push({
        type: 'restore-subtree',
        parentId: root.id,
        slot: 'content',
        index,
        nodes: subtree.nodes,
      }));
      const result = commit({ type: 'batch', commands }, 'Apply ' + layout.name + ' page layout');
      if (result) {
        setSelectedId(subtrees[0]?.rootId ?? root.id);
        setActivePanel('layers');
        setPanelOpen(true);
        setDesktopPanelCollapsed(false);
        setInspectorOpen(true);
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This page layout could not be applied.');
    }
  };

  const enterGlobalPartEdit = (kind: 'header' | 'footer') => {
    const part = siteManifest.globalParts[kind];
    if (!part) return;
    const rootId = makeId();
    const editablePartNodes: Record<string, AvioNode> = Object.fromEntries(Object.entries(part.nodes).map(([nodeId, node]) => {
      const definition = getAvioComponent(node.type);
      const declaredSlots = Object.fromEntries(Object.keys(definition?.slots ?? {}).map((slotName) => [slotName, node.slots[slotName] ?? []]));
      return [nodeId, { ...node, slots: { ...declaredSlots, ...node.slots } }];
    }));
    const legacyRoot = editablePartNodes[part.rootId];
    const hasIndividualNavigationLinks = Object.values(editablePartNodes).some((node) => node.type === 'NavigationLink');
    if (legacyRoot) {
      if (!hasIndividualNavigationLinks && !String(legacyRoot.meta?.label ?? '').startsWith('Blank ')) {
        const generated = createAvioGlobalPartContent(kind, legacyRoot.props, makeId);
        Object.assign(editablePartNodes, generated.nodes);
        legacyRoot.slots = { ...legacyRoot.slots, content: [...generated.childIds, ...(legacyRoot.slots.content?.filter((id) => id !== undefined) ?? [])] };
      }
      legacyRoot.props = { ...legacyRoot.props, builderMode: 'modular' };
    }
    const editDocument: AvioPageDocument = {
      schemaVersion: 1,
      pageId: 'global-' + kind,
      rootNodeId: rootId,
      nodes: {
        ...editablePartNodes,
        [rootId]: {
          id: rootId,
          type: 'PageRoot',
          componentVersion: 1,
          props: {},
          styles: {},
          slots: { content: [part.rootId] },
        },
      },
    };
    const validation = validateAvioPageDocument(editDocument);
    if (!validation.valid) {
      setSaveError('This global ' + kind + ' cannot be edited because its structure is invalid.');
      return;
    }
    pageDocumentBackupRef.current = document;
    historyRef.current?.replaceDocument(editDocument);
    setDocument(editDocument);
    setSelectedId(part.rootId);
    setGlobalPartEditingKind(kind);
    // Global parts are edited directly on the canvas; open the inspector for the
    // selected navigation/footer node so its properties are immediately usable.
    setActivePanel('layers');
    setPanelOpen(false);
    setDesktopPanelCollapsed(true);
    setMoreMenuOpen(false);
    setInspectorOpen(true);
    setInlineEdit(null);
    inlineEditRef.current = null;
    setStatus('Editing global ' + kind);
    setSaveError('');
  };

  const finishGlobalPartEdit = () => {
    const kind = globalPartEditingKind;
    const backup = pageDocumentBackupRef.current;
    const part = kind ? siteManifest.globalParts[kind] : undefined;
    const root = document.nodes[document.rootNodeId];
    const children = root?.slots.content ?? [];
    if (!kind || !backup || !part || children.length !== 1 || children[0] !== part.rootId) {
      setSaveError('The global part structure changed unexpectedly. Restore its root before finishing.');
      return;
    }
    const nodes = { ...document.nodes };
    delete nodes[document.rootNodeId];
    const nextPart = { ...part, nodes };
    const nextSite = { ...siteManifest, globalParts: { ...siteManifest.globalParts, [kind]: nextPart } };
    const validation = validateAvioSiteManifest(nextSite);
    if (!validation.valid) {
      setSaveError(validation.issues.map((item) => item.message).join(' '));
      return;
    }
    setSiteManifest(nextSite);
    pageDocumentBackupRef.current = null;
    historyRef.current?.replaceDocument(backup);
    setDocument(backup);
    setSelectedId(backup.rootNodeId);
    setGlobalPartEditingKind(null);
    setBlockCategory('all');
    setActivePanel('site');
    setStatus('Unsaved changes');
    setSaveError('');
  };

  const addColumnToRow = () => {
    if (!selectedNode || selectedNode.type !== 'Row') return;
    const column = defaultNode('Column');
    if (!column) return;
    const result = commit({
      type: 'insert-node',
      node: column,
      parentId: selectedNode.id,
      slot: 'columns',
      index: selectedNode.slots.columns?.length ?? 0,
    }, 'Add column');
    if (result) setSelectedId(column.id);
  };

  const resizeColumnPair = (firstId: string, secondId: string, firstWidth: string, secondWidth: string) => {
    const first = document.nodes[firstId];
    const second = document.nodes[secondId];
    if (!first || !second || first.type !== 'Column' || second.type !== 'Column'
      || first.meta?.locked || second.meta?.locked) return;
    const parent = Object.values(document.nodes).find((candidate) =>
      candidate.type === 'Row'
      && (candidate.slots.columns ?? []).includes(firstId)
      && (candidate.slots.columns ?? []).includes(secondId)
    );
    if (!parent) return;
    const firstIndex = parent.slots.columns.indexOf(firstId);
    if (parent.slots.columns[firstIndex + 1] !== secondId) return;
    const firstStyles = { ...(first.styles[activeBreakpoint] ?? {}), width: firstWidth };
    const secondStyles = { ...(second.styles[activeBreakpoint] ?? {}), width: secondWidth };
    const result = commit({
      type: 'batch',
      commands: [
        { type: 'set-styles', nodeId: firstId, breakpoint: activeBreakpoint, styles: firstStyles },
        { type: 'set-styles', nodeId: secondId, breakpoint: activeBreakpoint, styles: secondStyles },
      ],
    }, 'Resize columns');
    if (result) {
      setSelectedId(firstId);
      setInspectorTab('layout');
    }
  };

  const resizeGridTracks = (nodeId: string, template: string) => {
    const grid = document.nodes[nodeId];
    if (!grid || grid.type !== 'Grid' || grid.meta?.locked) return;
    const styles = { ...(grid.styles[activeBreakpoint] ?? {}), gridTemplateColumns: template };
    const result = commit({
      type: 'set-styles',
      nodeId,
      breakpoint: activeBreakpoint,
      styles,
    }, 'Resize grid columns');
    if (result) {
      setSelectedId(nodeId);
      setInspectorTab('layout');
    }
  };

  const addComponent = (type: string) => {
    if (globalPartEditingKind && selectedId === document.rootNodeId && type !== 'Section') {
      setSaveError('Add a section to the global header/footer first, then place content inside that section.');
      return;
    }
    const node = defaultNode(type);
    if (!node) return;
    const target = findInsertionTarget(document, selectedId, type);
    if (!target) {
      setSaveError(`${getAvioComponent(type)?.label ?? type} cannot be placed here. Select a section or layout container first.`);
      return;
    }
    const result = commit({ type: 'insert-node', node, ...target }, `Add ${node.meta?.label ?? type}`);
    if (!result) return;
    setSelectedId(node.id);
    setInspectorTab('content');
    setPanelOpen(false);
    setInspectorOpen(true);
  };

  const addIcon = (name: string) => {
    if (globalPartEditingKind && selectedId === document.rootNodeId) {
      setSaveError('Select the global header/footer or one of its nested layout elements before adding an icon.');
      return;
    }
    const node = defaultNode('Icon');
    if (!node) return;
    node.props.name = name;
    const target = findInsertionTarget(document, selectedId, 'Icon');
    if (!target) {
      setSaveError('An icon cannot be placed here. Select a section or layout container first.');
      return;
    }
    const result = commit({ type: 'insert-node', node, ...target }, 'Add ' + (AVIO_ICON_LIBRARY.find((item) => item.name === name)?.label ?? 'icon'));
    if (!result) return;
    setSelectedId(node.id);
    setInspectorTab('content');
    setPanelOpen(false);
    setInspectorOpen(true);
  };

  const openAddPanelForNode = (nodeId: string) => {
    const target = document.nodes[nodeId];
    if (!target || target.meta?.locked) return;
    setSelectedId(nodeId);
    setActivePanel('add');
    setPanelOpen(true);
    setDesktopPanelCollapsed(false);
    setInspectorOpen(false);
    setMoreMenuOpen(false);
  };

  const openSectionPicker = (index: number) => {
    if (saving) return;
    const insertionParentId = globalPartEditingKind
      ? siteManifest.globalParts[globalPartEditingKind]?.rootId
      : document.rootNodeId;
    const insertionParent = insertionParentId ? document.nodes[insertionParentId] : undefined;
    if (!insertionParent || !Object.prototype.hasOwnProperty.call(insertionParent.slots, 'content')) return;
    setSectionInsertIndex(Math.max(0, Math.min(index, insertionParent.slots.content?.length ?? 0)));
    setSectionPickerOpen(true);
    setInspectorOpen(false);
    setPanelOpen(false);
    setMoreMenuOpen(false);
  };

  const insertSectionTemplate = (templateId: string) => {
    try {
      const subtree = createAvioTemplateSubtree(templateId, makeId);
      const parentId = globalPartEditingKind
        ? siteManifest.globalParts[globalPartEditingKind]?.rootId
        : document.rootNodeId;
      const parent = parentId ? document.nodes[parentId] : undefined;
      if (!parent || !Object.prototype.hasOwnProperty.call(parent.slots, 'content')) {
        throw new Error('The selected area cannot contain a section.');
      }
      const index = sectionInsertIndex ?? parent.slots.content.length;
      const result = commit({ type: 'restore-subtree', parentId: parent.id, slot: 'content', index, nodes: subtree.nodes }, 'Add section');
      if (result) { setSelectedId(subtree.rootId); setSectionPickerOpen(false); setSectionInsertIndex(null); }
    } catch (error) { setSaveError(error instanceof Error ? error.message : 'This section could not be added.'); }
  };

  const insertBlankSection = () => {
    const node = defaultNode('Section');
    const parentId = globalPartEditingKind
      ? siteManifest.globalParts[globalPartEditingKind]?.rootId
      : document.rootNodeId;
    const parent = parentId ? document.nodes[parentId] : undefined;
    if (!node || !parent || !Object.prototype.hasOwnProperty.call(parent.slots, 'content')) return;
    const index = sectionInsertIndex ?? parent.slots.content.length;
    const result = commit({ type: 'insert-node', node, parentId: parent.id, slot: 'content', index }, 'Add blank section');
    if (result) { setSelectedId(node.id); setSectionPickerOpen(false); setSectionInsertIndex(null); }
  };

  const openLayoutPicker = (sectionId: string) => {
    if (saving) return;
    const section = document.nodes[sectionId];
    if (!section || section.type !== 'Section') return;
    setLayoutInsertSectionId(sectionId);
    setLayoutPickerOpen(true);
    setInspectorOpen(false);
    setPanelOpen(false);
    setMoreMenuOpen(false);
  };

  const insertRowLayout = (presetId: string) => {
    const preset = AVIO_ROW_LAYOUT_PRESETS.find((item) => item.id === presetId);
    const section = layoutInsertSectionId ? document.nodes[layoutInsertSectionId] : undefined;
    if (!preset || !section || section.type !== 'Section') return;
    const row = defaultNode('Row');
    if (!row) return;
    row.meta = { ...row.meta, label: preset.name };
    const columns = preset.widths.map((width) => {
      const column = defaultNode('Column')!;
      if (width) column.props = { ...column.props, width };
      return column;
    });
    row.slots = { ...row.slots, columns: columns.map((column) => column.id) };
    const nodes = {
      [row.id]: row,
      ...Object.fromEntries(columns.map((column) => [column.id, column])),
    };
    const result = commit({
      type: 'restore-subtree',
      parentId: section.id,
      slot: 'content',
      index: section.slots.content.length,
      nodes,
    }, 'Add ' + preset.name);
    if (result) {
      setSelectedId(row.id);
      setLayoutPickerOpen(false);
      setLayoutInsertSectionId(null);
      setInspectorOpen(true);
    }
  };

  const updatePageSetting = (key: string, value: string | boolean) => {
    commit({ type: 'set-page-setting', key, value }, 'Edit page ' + key, 'page-setting:' + key);
  };

  const updateProp = (key: string, value: JsonValue) => {
    if (!selectedNode) return;
    commit({ type: 'set-prop', nodeId: selectedNode.id, path: [key], value }, 'Edit ' + key, selectedNode.id + ':' + key);
  };

  const updateSiteSetting = (key: 'description' | 'language' | 'faviconUrl' | 'socialImageUrl' | 'domain', value: string) => {
    setSiteManifest((currentSite) => ({
      ...currentSite,
      settings: {
        ...currentSite.settings,
        [key]: value,
      },
    }));
    setSaveError('');
    setAutosavePaused(false);
    setStatus('Unsaved changes');
  };

  const siteSettingsIssues = React.useMemo(() => {
    const validation = validateAvioSiteManifest(siteManifest);
    return validation.issues.filter((item) => item.path.startsWith('$.settings'));
  }, [siteManifest]);

  const saveStylePreset = () => {
    if (!selectedNode || selectedNode.type === 'PageRoot' || selectedNode.meta?.locked) return;
    const name = stylePresetName.trim();
    if (!name) {
      setSaveError('Enter a name for this style preset.');
      return;
    }
    setSiteManifest((currentSite) => {
      try {
        const presets = readAvioStylePresets(currentSite.settings);
        const existing = presets.find((preset) => preset.componentType === selectedNode.type && preset.name.toLowerCase() === name.toLowerCase());
        if (!existing && presets.length >= 40) throw new Error('This website already has 40 style presets. Remove an unused preset before adding another.');
        const nextPreset = createAvioStylePreset(selectedNode, name, existing?.id ?? makeId());
        const nextPresets = existing
          ? presets.map((preset) => preset.id === existing.id ? nextPreset : preset)
          : [...presets, nextPreset];
        const nextSite = { ...currentSite, settings: { ...currentSite.settings, stylePresets: nextPresets as unknown as JsonValue } };
        const validation = validateAvioSiteManifest(nextSite);
        if (!validation.valid) throw new Error(validation.issues.map((item) => item.message).join(' '));
        setSaveError('');
        setAutosavePaused(false);
        setStatus('Unsaved changes');
        setStylePresetName('');
        return nextSite;
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : 'Unable to save this style preset.');
        return currentSite;
      }
    });
  };

  const applyStylePreset = (presetId: string) => {
    if (!selectedNode || selectedNode.meta?.locked) return;
    const preset = stylePresets.find((item) => item.id === presetId) ?? getAvioBuiltInStylePresets(selectedNode.type).find((item) => item.id === presetId);
    if (!preset || preset.componentType !== selectedNode.type) return;
    const styles = applyAvioStylePreset(preset);
    const commands: AvioCommand[] = (['base', 'tablet', 'mobile'] as const).map((breakpoint) => ({
      type: 'set-styles',
      nodeId: selectedNode.id,
      breakpoint,
      styles: styles[breakpoint] ?? null,
    }));
    commit({ type: 'batch', commands }, 'Apply ' + preset.name + ' style preset');
    setInspectorTab('style');
  };

  const removeStylePreset = (presetId: string) => {
    setSiteManifest((currentSite) => {
      const presets = readAvioStylePresets(currentSite.settings);
      const nextSite = {
        ...currentSite,
        settings: { ...currentSite.settings, stylePresets: presets.filter((preset) => preset.id !== presetId) as unknown as JsonValue },
      };
      const validation = validateAvioSiteManifest(nextSite);
      if (!validation.valid) {
        setSaveError(validation.issues.map((item) => item.message).join(' '));
        return currentSite;
      }
      setSaveError('');
      setAutosavePaused(false);
      setStatus('Unsaved changes');
      return nextSite;
    });
  };

  const updateThemeToken = (group: ThemeTokenGroup, key: string, value: string) => {
    setActiveThemePreset('custom');
    setSiteManifest((currentSite) => {
      const current = currentSite.theme;
      const next = {
        ...current,
        [group]: { ...current[group], [key]: value },
      } as AvioSiteTheme;
      const validation = validateAvioSiteTheme(next);
      if (!validation.valid) {
        setSaveError(validation.issues.join(' '));
        return currentSite;
      }
      setSaveError('');
      setAutosavePaused(false);
      setStatus('Unsaved changes');
      return { ...currentSite, theme: next };
    });
  };

  const addCustomThemeToken = () => {
    const key = normalizeThemeTokenKey(newThemeTokenName);
    const value = newThemeTokenValue.trim();
    if (!key || !isSafeAvioThemeTokenKey(key)) {
      setNewThemeTokenError('Enter a variable name using letters and numbers.');
      return;
    }
    if (!value) {
      setNewThemeTokenError('Enter a value for this variable.');
      return;
    }
    if (newThemeTokenGroup === 'colors' && !/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
      setNewThemeTokenError('Use a hex colour such as #e65a25.');
      return;
    }
    const tokens = theme[newThemeTokenGroup] as Record<string, string | number>;
    if (Object.prototype.hasOwnProperty.call(tokens, key)) {
      setNewThemeTokenError('A variable with this name already exists in that group.');
      return;
    }
    const defaults = DEFAULT_AVIO_SITE_THEME[newThemeTokenGroup] as Record<string, string | number>;
    const customCount = Object.keys(tokens).filter((tokenKey) => !Object.prototype.hasOwnProperty.call(defaults, tokenKey)).length;
    if (customCount >= 24) {
      setNewThemeTokenError('This variable group has reached its 24 custom-token limit.');
      return;
    }
    setNewThemeTokenError('');
    updateThemeToken(newThemeTokenGroup, key, value);
    setNewThemeTokenName('');
    setNewThemeTokenValue('');
  };

  const addCustomColorToken = () => {
    const key = customColorTokenName.trim().replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase().replace(/\s+/g, '-');
    if (key.length > 40 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key)) {
      setSaveError('Use a token name starting with a letter and containing only letters, numbers or hyphens.');
      return;
    }
    if (hasThemeTokenName(theme.colors, key)) {
      setSaveError('A colour token with that name already exists.');
      return;
    }
    updateThemeToken('colors', key, customColorTokenValue);
    setCustomColorTokenName('');
  };

  const addCustomTypographyToken = () => {
    const key = customTypographyTokenName.trim().toLowerCase().replace(/\s+/g, '-');
    if (key.length > 40 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key)) {
      setSaveError('Use a typography token name starting with a letter and containing only letters, numbers or hyphens.');
      return;
    }
    if (hasThemeTokenName(theme.typography, key)) {
      setSaveError('A typography token with that name already exists.');
      return;
    }
    updateThemeToken('typography', key, customTypographyTokenValue);
    setCustomTypographyTokenName('');
  };

  const addCustomSpacingToken = () => {
    const key = customSpacingTokenName.trim().toLowerCase().replace(/\s+/g, '-');
    if (key.length > 40 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key)) {
      setSaveError('Use a spacing token name starting with a letter and containing only letters, numbers or hyphens.');
      return;
    }
    if (hasThemeTokenName(theme.spacing, key)) {
      setSaveError('A spacing token with that name already exists.');
      return;
    }
    updateThemeToken('spacing', key, customSpacingTokenValue);
    setCustomSpacingTokenName('');
  };


  const addCustomAdvancedToken = () => {
    const key = customAdvancedTokenName.trim().toLowerCase().replace(/\\s+/g, '-');
    if (key.length > 40 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(key)) {
      setSaveError('Use a token name starting with a letter and containing only letters, numbers or hyphens.');
      return;
    }
    const tokens = theme[customAdvancedTokenGroup] as Record<string, string | number> | undefined;
    if (hasThemeTokenName(tokens ?? {}, key)) {
      setSaveError('A token with that name already exists in this category.');
      return;
    }
    updateThemeToken(customAdvancedTokenGroup, key, customAdvancedTokenValue);
    setCustomAdvancedTokenName('');
  };

  const applyThemePreset = (presetId: 'balanced' | 'minimal' | 'bold' | 'dark' | 'warm') => {
    setSiteManifest((currentSite) => {
      try {
        const next = { ...currentSite, theme: applyAvioSiteThemePreset(currentSite.theme, presetId) };
        const validation = validateAvioSiteManifest(next);
        if (!validation.valid) throw new Error(validation.issues.map((item) => item.message).join(' '));
        setSaveError('');
        setAutosavePaused(false);
        setStatus('Unsaved changes');
        return next;
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : 'Unable to apply this design direction.');
        return currentSite;
      }
    });
    setActiveThemePreset(presetId);
  };

  const updateTemplateLibraryPreference = (update: { favoriteId?: string; recentId?: string }) => {
    if (!siteManifestEnabled) return;
    setSiteManifest((currentSite) => {
      const next = { ...currentSite, settings: updateAvioTemplateLibraryPreferences(currentSite.settings, update) };
      const validation = validateAvioSiteManifest(next);
      if (!validation.valid) {
        setSaveError(validation.issues.map((item) => item.message).join(' '));
        return currentSite;
      }
      setSaveError('');
      setAutosavePaused(false);
      setStatus('Unsaved changes');
      return next;
    });
  };

  const toggleFavoriteTemplate = (templateId: string) => updateTemplateLibraryPreference({ favoriteId: templateId });
  const recordRecentTemplate = (templateId: string) => updateTemplateLibraryPreference({ recentId: templateId });

  const saveSelectedSection = () => {
    if (!siteManifestEnabled || globalPartEditingKind || selectedNode?.type !== 'Section') return;
    try {
      const saved = createAvioSavedSection(document, selectedNode.id, savedSectionName, makeId());
      if (savedSections.length >= 30) throw new Error('Your saved section library is full. Remove an old section before adding another.');
      if (savedSections.some((item) => item.name.toLowerCase() === saved.name.toLowerCase())) throw new Error('A saved section with this name already exists.');
      setSiteManifest((currentSite) => {
        const next = { ...currentSite, settings: { ...currentSite.settings, savedSections: [...savedSections, saved] as unknown as JsonValue } };
        const validation = validateAvioSiteManifest(next);
        if (!validation.valid) {
          setSaveError(validation.issues.map((item) => item.message).join(' '));
          return currentSite;
        }
        setSaveError('');
        setAutosavePaused(false);
        setStatus('Unsaved changes');
        return next;
      });
      setSavedSectionName('');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This section could not be saved.');
    }
  };

  const insertSavedSection = (sectionId: string) => {
    if (!siteManifestEnabled || globalPartEditingKind) return;
    const section = savedSections.find((item) => item.id === sectionId);
    if (!section) return;
    const root = document.nodes[document.rootNodeId];
    if (!root) return;
    const selectedParent = selectedNode && Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(selectedNode.id)));
    const selectedSlot = selectedParent && Object.entries(selectedParent.slots).find(([, ids]) => ids.includes(selectedNode!.id))?.[0];
    const selectedIndex = selectedParent && selectedSlot ? selectedParent.slots[selectedSlot].indexOf(selectedNode!.id) : -1;
    const insertIndex = selectedParent?.id === root.id && selectedSlot === 'content' ? selectedIndex + 1 : (root.slots.content ?? []).length;
    try {
      const nodes = cloneAvioSavedSection(section, makeId);
      const result = commit({ type: 'restore-subtree', parentId: root.id, slot: 'content', index: insertIndex, nodes }, 'Insert saved section');
      if (result) setSelectedId(Object.values(nodes).find((node) => node.type === 'Section')?.id ?? Object.keys(nodes)[0]);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This saved section could not be inserted.');
    }
  };

  const removeSavedSection = (sectionId: string) => {
    const section = savedSections.find((item) => item.id === sectionId);
    if (!section || typeof window !== 'undefined' && !window.confirm('Remove "' + section.name + '" from the saved section library? Existing pages will not be changed.')) return;
    setSiteManifest((currentSite) => {
      const next = { ...currentSite, settings: { ...currentSite.settings, savedSections: savedSections.filter((item) => item.id !== sectionId) as unknown as JsonValue } };
      const validation = validateAvioSiteManifest(next);
      if (!validation.valid) {
        setSaveError(validation.issues.map((item) => item.message).join(' '));
        return currentSite;
      }
      setSaveError('');
      setAutosavePaused(false);
      setStatus('Unsaved changes');
      return next;
    });
  };

  const saveSelectedComponent = () => {
    if (!siteManifestEnabled || globalPartEditingKind || !selectedNode || selectedNode.type === 'PageRoot') return;
    try {
      const saved = createAvioSavedComponent(document, selectedNode.id, savedComponentName, makeId());
      if (savedComponents.length >= 30) throw new Error('Your reusable component library is full. Remove an old component before adding another.');
      if (savedComponents.some((item) => item.name.toLowerCase() === saved.name.toLowerCase())) throw new Error('A reusable component with this name already exists.');
      setSiteManifest((currentSite) => {
        const next = { ...currentSite, settings: { ...currentSite.settings, savedComponents: [...readAvioSavedComponents(currentSite.settings), saved] as unknown as JsonValue } };
        const validation = validateAvioSiteManifest(next);
        if (!validation.valid) {
          setSaveError(validation.issues.map((item) => item.message).join(' '));
          return currentSite;
        }
        setSaveError('');
        setAutosavePaused(false);
        setStatus('Unsaved changes');
        return next;
      });
      setSavedComponentName('');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This component could not be saved.');
    }
  };

  const insertSavedComponent = (componentId: string) => {
    if (!siteManifestEnabled || globalPartEditingKind) return;
    const component = savedComponents.find((item) => item.id === componentId);
    if (!component) return;
    const target = findInsertionTarget(document, selectedId, component.rootType);
    if (!target) {
      setSaveError('This component cannot be inserted into the selected area. Choose a compatible section or layout container.');
      return;
    }
    try {
      const nodes = cloneAvioSavedComponent(component, makeId);
      const result = commit({ type: 'restore-subtree', ...target, nodes }, 'Insert reusable component');
      if (result) setSelectedId(Object.values(nodes)[0]?.id ?? null);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This component could not be inserted.');
    }
  };

  const removeSavedComponent = (componentId: string) => {
    const component = savedComponents.find((item) => item.id === componentId);
    if (!component || typeof window !== 'undefined' && !window.confirm('Remove "' + component.name + '" from this website’s component library? Existing pages will not be changed.')) return;
    setSiteManifest((currentSite) => {
      const next = { ...currentSite, settings: { ...currentSite.settings, savedComponents: readAvioSavedComponents(currentSite.settings).filter((item) => item.id !== componentId) as unknown as JsonValue } };
      const validation = validateAvioSiteManifest(next);
      if (!validation.valid) {
        setSaveError(validation.issues.map((item) => item.message).join(' '));
        return currentSite;
      }
      setSaveError('');
      setAutosavePaused(false);
      setStatus('Unsaved changes');
      return next;
    });
  };

  const updateSavedComponentFromSelection = (componentId: string) => {
    if (!siteManifestEnabled || globalPartEditingKind || !selectedNode || selectedNode.type === 'PageRoot' || selectedNode.meta?.locked) return;
    const existing = savedComponents.find((item) => item.id === componentId);
    if (!existing) return;
    if (selectedNode.type !== existing.rootType) {
      setSaveError('Select an element of type ' + (getAvioComponent(existing.rootType)?.label ?? existing.rootType) + ' to update this reusable component.');
      return;
    }
    if (typeof window !== 'undefined' && !window.confirm('Update "' + existing.name + '" from the selected element? Existing inserted copies will not change.')) return;
    try {
      const updated = createAvioSavedComponent(document, selectedNode.id, existing.name, existing.id);
      setSiteManifest((currentSite) => {
        const currentComponents = readAvioSavedComponents(currentSite.settings);
        if (!currentComponents.some((item) => item.id === componentId)) {
          setSaveError('This reusable component is no longer in the website library. Refresh the library and try again.');
          return currentSite;
        }
        const next = {
          ...currentSite,
          settings: {
            ...currentSite.settings,
            savedComponents: currentComponents.map((item) => item.id === componentId ? updated : item) as unknown as JsonValue,
          },
        };
        const validation = validateAvioSiteManifest(next);
        if (!validation.valid) {
          setSaveError(validation.issues.map((item) => item.message).join(' '));
          return currentSite;
        }
        setSaveError('');
        setAutosavePaused(false);
        setStatus('Unsaved changes');
        return next;
      });
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'This reusable component could not be updated.');
    }
  };

  const updateNodeStyle = (nodeId: string, property: AvioStyleProperty, value: string) => {
    const target = document.nodes[nodeId];
    if (!target || target.meta?.locked) return;
    const styles = { ...(target.styles[activeBreakpoint] ?? {}) };
    if (value === '') delete styles[property];
    else styles[property] = value;
    commit(
      { type: 'set-styles', nodeId, breakpoint: activeBreakpoint, styles },
      'Change ' + property,
      nodeId + ':style:' + property,
    );
  };

  const updateStyleProperties = (updates: Partial<Record<AvioStyleProperty, string>>) => {
    if (!selectedNode || selectedNode.meta?.locked) return;
    const styles = { ...(selectedNode.styles[activeBreakpoint] ?? {}) };
    for (const [property, value] of Object.entries(updates) as Array<[AvioStyleProperty, string]>) {
      if (value === '') delete styles[property];
      else styles[property] = value;
    }
    commit(
      { type: 'set-styles', nodeId: selectedNode.id, breakpoint: activeBreakpoint, styles },
      'Update element layout and style',
      selectedNode.id + ':styles:group',
    );
  };

  const applyBalancedSpacing = () => {
    if (!selectedNode || selectedNode.meta?.locked || !['Section', 'Container'].includes(selectedNode.type)) return;
    const current = selectedNode.styles[activeBreakpoint] ?? {};
    const balancedValue = (value: string | number | undefined) => {
      const raw = typeof value === 'number' ? String(value) : value;
      const match = raw?.trim().match(/^([0-9]+(?:\.[0-9]+)?)px$/);
      const currentPixels = match ? Number(match[1]) : 0;
      return Math.min(160, Math.max(48, currentPixels)) + 'px';
    };
    updateStyleProperties({
      paddingTop: balancedValue(current.paddingTop),
      paddingBottom: balancedValue(current.paddingBottom),
    });
  };

  const updateStyle = (property: AvioStyleProperty, value: string) => {
    updateStyleProperties({ [property]: value });
  };

  const removeNode = (nodeId: string) => {
    const target = document.nodes[nodeId];
    if (!target || target.id === document.rootNodeId || target.meta?.locked
      || (globalPartEditingKind && target.id === siteManifest.globalParts[globalPartEditingKind]?.rootId)) return;
    const parentId = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(nodeId)))?.id;
    const result = commit({ type: 'remove-node', nodeId }, 'Delete element');
    if (result) setSelectedId(parentId ?? document.rootNodeId);
  };

  const removeSelected = () => {
    if (selectedNode) removeNode(selectedNode.id);
  };

  const copySelectedStyles = () => {
    if (!selectedNode || selectedNode.meta?.locked) return;
    styleClipboardRef.current = JSON.parse(JSON.stringify(selectedNode.styles)) as AvioResponsiveStyles;
    setHasStyleClipboard(true);
    setStatus('Element styles copied');
    setSaveError('');
  };

  const pasteSelectedStyles = () => {
    if (!selectedNode || selectedNode.meta?.locked || !styleClipboardRef.current) return;
    const styles = styleClipboardRef.current;
    const commands: AvioCommand[] = (['base', 'tablet', 'mobile'] as const).map((breakpoint) => ({
      type: 'set-styles',
      nodeId: selectedNode.id,
      breakpoint,
      styles: styles[breakpoint] ?? null,
    }));
    commit({ type: 'batch', commands }, 'Paste styles');
  };

  const copySelected = (): boolean => {
    if (!selectedNode || selectedNode.id === document.rootNodeId || selectedNode.meta?.locked) return false;
    const nodes: Record<string, AvioNode> = Object.create(null);
    const visit = (nodeId: string) => {
      const node = document.nodes[nodeId];
      if (!node || nodes[nodeId]) return;
      nodes[nodeId] = JSON.parse(JSON.stringify(node)) as AvioNode;
      for (const childId of Object.values(node.slots).flat()) visit(childId);
    };
    visit(selectedNode.id);
    if (Object.values(nodes).some((node) => node.meta?.locked)) {
      setSaveError('This element contains a locked layer and cannot be copied.');
      return false;
    }
    clipboardRef.current = { rootId: selectedNode.id, nodes };
    setHasClipboard(true);
    setStatus('Element copied');
    setSaveError('');
    return true;
  };

  const pasteCopied = (): boolean => {
    const clipboard = clipboardRef.current;
    if (!clipboard || !selectedNode || selectedNode.meta?.locked || (globalPartEditingKind && selectedNode.id === document.rootNodeId)) return false;

    let parent: AvioNode | undefined;
    let slot: string | undefined;
    let index = 0;
    if (selectedNode.id === document.rootNodeId) {
      parent = selectedNode;
      slot = 'content';
      index = parent.slots[slot]?.length ?? 0;
    } else {
      parent = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(selectedNode.id)));
      slot = parent && Object.entries(parent.slots).find(([, ids]) => ids.includes(selectedNode.id))?.[0];
      if (!parent || !slot) return false;
      index = parent.slots[slot].indexOf(selectedNode.id) + 1;
    }
    if (!parent || !slot) return false;

    const sourceRoot = clipboard.nodes[clipboard.rootId];
    if (!sourceRoot) return false;
    const idMap = new Map(Object.keys(clipboard.nodes).map((oldId) => [oldId, makeId()]));
    const pastedNodes: Record<string, AvioNode> = Object.create(null);
    for (const [oldId, node] of Object.entries(clipboard.nodes)) {
      const id = idMap.get(oldId)!;
      const slots = Object.fromEntries(Object.entries(node.slots).map(([slotName, childIds]) => [
        slotName,
        childIds.map((childId) => idMap.get(childId) ?? childId),
      ]));
      pastedNodes[id] = {
        ...JSON.parse(JSON.stringify(node)) as AvioNode,
        id,
        slots,
      };
    }
    const pastedRootId = idMap.get(clipboard.rootId)!;
    const result = commit({
      type: 'restore-subtree',
      parentId: parent.id,
      slot,
      index,
      nodes: pastedNodes,
    }, 'Paste element');
    if (!result) return false;
    setSelectedId(pastedRootId);
    return true;
  };

  const duplicateNode = (nodeId: string) => {
    const target = document.nodes[nodeId];
    if (!target || target.id === document.rootNodeId || target.meta?.locked
      || (globalPartEditingKind && target.id === siteManifest.globalParts[globalPartEditingKind]?.rootId)) return;
    const parent = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(nodeId)));
    if (!parent) return;
    const slot = Object.entries(parent.slots).find(([, ids]) => ids.includes(nodeId))?.[0];
    if (!slot) return;
    const index = parent.slots[slot].indexOf(nodeId);
    const result = commit({ type: 'duplicate-node', nodeId, parentId: parent.id, slot, index: index + 1 }, 'Duplicate element', undefined, makeId);
    if (result?.normalized.type === 'restore-subtree') {
      const duplicatedRoot = Object.values(result.normalized.nodes)[0];
      if (duplicatedRoot) setSelectedId(duplicatedRoot.id);
    }
  };

  const duplicateSelected = () => {
    if (selectedNode) duplicateNode(selectedNode.id);
  };

  const handleMoveNode = (sourceId: string, targetId: string, position: 'inside' | 'before' | 'after') => {
    const source = document.nodes[sourceId];
    const target = document.nodes[targetId];
    const protectedGlobalRootId = globalPartEditingKind ? siteManifest.globalParts[globalPartEditingKind]?.rootId : undefined;
    if (!source || !target || sourceId === targetId || sourceId === protectedGlobalRootId
      || source.meta?.locked || target.meta?.locked && position === 'inside'
      || hasLockedAncestor(sourceId) || hasLockedAncestor(targetId)) return;
    // The temporary PageRoot exists only to satisfy the page-document engine.
    // Never allow a global part's root to be moved outside that wrapper.
    if (globalPartEditingKind && targetId === document.rootNodeId) return;
    if (globalPartEditingKind && targetId === protectedGlobalRootId && position !== 'inside') position = 'inside';
    if (position === 'inside') {
      const definition = getAvioComponent(target.type);
      const destination = definition && Object.entries(definition.slots).find(([, slot]) => slot.accepts.includes(source.type));
      if (destination) {
        const [slot] = destination;
        const sourceParent = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(sourceId)));
        const sourceSlot = sourceParent && Object.entries(sourceParent.slots).find(([, ids]) => ids.includes(sourceId))?.[0];
        const isSameSlot = sourceParent?.id === targetId && sourceSlot === slot;
        const index = Math.max(0, (target.slots[slot]?.length ?? 0) - (isSameSlot ? 1 : 0));
        const result = commit({ type: 'move-node', nodeId: sourceId, parentId: targetId, slot, index }, 'Move element');
        if (result) setSelectedId(sourceId);
        return;
      }
    }
    const parent = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(targetId)));
    const slot = parent && Object.entries(parent.slots).find(([, ids]) => ids.includes(targetId))?.[0];
    if (!parent || !slot || (globalPartEditingKind && parent.id === document.rootNodeId)) return;
    const targetIndex = parent.slots[slot].indexOf(targetId);
    let index = targetIndex + (position === 'after' ? 1 : 0);
    const sourceParent = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(sourceId)));
    const sourceSlot = sourceParent && Object.entries(sourceParent.slots).find(([, ids]) => ids.includes(sourceId))?.[0];
    if (sourceParent?.id === parent.id && sourceSlot === slot) {
      const sourceIndex = parent.slots[slot].indexOf(sourceId);
      if (sourceIndex < index) index -= 1;
    }
    const result = commit({ type: 'move-node', nodeId: sourceId, parentId: parent.id, slot, index }, 'Move element');
    if (result) setSelectedId(sourceId);
  };

  const getDescendantIds = (nodeId: string, result = new Set<string>()): Set<string> => {
    const node = document.nodes[nodeId];
    if (!node) return result;
    for (const childId of Object.values(node.slots).flat()) {
      if (!result.has(childId)) {
        result.add(childId);
        getDescendantIds(childId, result);
      }
    }
    return result;
  };

  const selectedDescendants = selectedNode ? getDescendantIds(selectedNode.id) : new Set<string>();
  function hasLockedAncestor(nodeId: string): boolean {
    let parentId = nodeParentMap.get(nodeId);
    const visited = new Set<string>();
    while (parentId && !visited.has(parentId)) {
      visited.add(parentId);
      const parent = document.nodes[parentId];
      if (!parent) return false;
      if (parent.meta?.locked) return true;
      parentId = nodeParentMap.get(parentId);
    }
    return false;
  }
  const selectedNodeEffectivelyLocked = Boolean(selectedNode && (selectedNode.meta?.locked || selectedNodeIsProtectedGlobalRoot || hasLockedAncestor(selectedNode.id)));
  const selectedParentId = selectedNode && selectedNode.id !== document.rootNodeId ? nodeParentMap.get(selectedNode.id) : undefined;
  const selectedParentNode = selectedParentId ? document.nodes[selectedParentId] : undefined;
  const selectedParentStyle = selectedParentNode ? {
    ...(selectedParentNode.styles.base ?? {}),
    ...(activeBreakpoint === 'mobile' ? (selectedParentNode.styles.tablet ?? {}) : {}),
    ...(activeBreakpoint !== 'base' ? (selectedParentNode.styles[activeBreakpoint] ?? {}) : {}),
  } : {};
  const selectedParentSupportsOrder = Boolean(selectedParentNode && (
    ['Row', 'Stack', 'Flex', 'Grid'].includes(selectedParentNode.type)
    || selectedParentStyle.display === 'flex'
    || selectedParentStyle.display === 'grid'
  ));
  const selectedSiblingContext = selectedNode && selectedParentNode
    ? (() => {
        const slot = Object.values(selectedParentNode.slots).find((ids) => ids.includes(selectedNode.id));
        const index = slot?.indexOf(selectedNode.id) ?? -1;
        return { index, count: slot?.length ?? 0 };
      })()
    : { index: -1, count: 0 };

  const getNodeContextLabel = (nodeId: string) => {
    if (nodeId === document.rootNodeId) return 'Page';
    const parts: string[] = [];
    let currentId: string | undefined = nodeId;
    const visited = new Set<string>();
    while (currentId && currentId !== document.rootNodeId && !visited.has(currentId)) {
      visited.add(currentId);
      const current = document.nodes[currentId];
      if (!current) break;
      const parentId = nodeParentMap.get(currentId);
      const parent = parentId ? document.nodes[parentId] : undefined;
      const siblings = parent ? Object.values(parent.slots).find((ids) => ids.includes(currentId!)) : undefined;
      const position = siblings && siblings.length > 1 ? ' ' + (siblings.indexOf(currentId) + 1) : '';
      parts.unshift((current.meta?.label || getAvioComponent(current.type)?.label || current.type) + position);
      currentId = parentId;
    }
    parts.unshift('Page');
    return parts.slice(-3).join(' › ');
  };

  const moveTargetOptions = selectedNode && selectedNode.id !== document.rootNodeId && !selectedNodeEffectivelyLocked
    ? Object.values(document.nodes)
      .filter((candidate) => candidate.id !== selectedNode.id && !candidate.meta?.locked && !hasLockedAncestor(candidate.id) && !selectedDescendants.has(candidate.id) && !(globalPartEditingKind && candidate.id === document.rootNodeId))
      .flatMap((candidate) => {
        const definition = getAvioComponent(candidate.type);
        return definition ? Object.entries(definition.slots)
          .filter(([, slot]) => slot.accepts.includes(selectedNode.type))
          .map(([slotName, slot]) => ({
            value: candidate.id + '::' + slotName,
            label: getNodeContextLabel(candidate.id) + ' / ' + slot.label,
          })) : [];
      })
    : [];

  const moveSelectedTo = (value: string) => {
    if (!selectedNode || selectedNodeEffectivelyLocked || !value) return;
    const [parentId, slot] = value.split('::');
    const parent = document.nodes[parentId];
    const parentSlot = parent ? getAvioComponent(parent.type)?.slots[slot] : undefined;
    if (!parent || parent.meta?.locked || hasLockedAncestor(parent.id)
      || (globalPartEditingKind && parent.id === document.rootNodeId)
      || !parentSlot?.accepts.includes(selectedNode.type)
      || !Object.prototype.hasOwnProperty.call(parent.slots, slot)) return;
    const sourceParent = Object.values(document.nodes).find((node) => Object.values(node.slots).some((ids) => ids.includes(selectedNode.id)));
    const sourceSlot = sourceParent && Object.entries(sourceParent.slots).find(([, ids]) => ids.includes(selectedNode.id))?.[0];
    const sameSlot = sourceParent?.id === parentId && sourceSlot === slot;
    const index = Math.max(0, (parent.slots[slot]?.length ?? 0) - (sameSlot ? 1 : 0));
    commit({ type: 'move-node', nodeId: selectedNode.id, parentId, slot, index }, 'Move element');
  };

  const selectedStyle = selectedNode ? {
    ...(selectedNode.styles.base ?? {}),
    ...(activeBreakpoint === 'mobile' ? (selectedNode.styles.tablet ?? {}) : {}),
    ...(activeBreakpoint !== 'base' ? (selectedNode.styles[activeBreakpoint] ?? {}) : {}),
  } : {};
  const activeBreakpointOverrides = activeBreakpoint === 'base' || !selectedNode
    ? []
    : Object.keys(selectedNode.styles[activeBreakpoint] ?? {});

  const resetStyle = (property: AvioStyleProperty) => {
    if (!selectedNode || activeBreakpoint === 'base') return;
    const overrides = { ...(selectedNode.styles[activeBreakpoint] ?? {}) };
    if (overrides[property] === undefined) return;
    delete overrides[property];
    commit({
      type: 'set-styles',
      nodeId: selectedNode.id,
      breakpoint: activeBreakpoint,
      styles: Object.keys(overrides).length ? overrides : null,
    }, 'Reset ' + property + ' to inherited');
  };

  const renderStyleField = (label: string, property: AvioStyleProperty, placeholder = '') => {
    if (!selectedNode) return null;
    const overridden = activeBreakpoint !== 'base' && selectedNode.styles[activeBreakpoint]?.[property] !== undefined;
    const inheritedFrom = activeBreakpoint === 'mobile' && selectedNode.styles.tablet?.[property] !== undefined
      ? 'Tablet'
      : 'Desktop';
    return (
      <div className="avio-native-style-control" key={property}>
        {property === 'backgroundColor' || property === 'color' || property === 'borderColor' ? (
          <>
            <ColorControl
              label={label}
              value={String(selectedStyle[property] ?? '')}
              pickerValue={(() => {
                const selected = String(selectedStyle[property] ?? '');
                const token = Object.entries(theme.colors).find(([key]) => selected === 'var(--avio-color-' + key.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase()) + ')');
                return token ? String(token[1]) : selected;
              })()}
              onChange={(value) => updateStyle(property, value)}
            />
            <ThemeTokenControl label="Use site colour" value={String(selectedStyle[property] ?? '')} tokens={theme.colors} variablePrefix="--avio-color" onChange={(value) => updateStyle(property, value)} />
          </>
        ) : property === 'fontFamily' ? (
          <>
            <label className="avio-native-field">
              <span>{label}</span>
              <input value={String(selectedStyle.fontFamily ?? '')} placeholder="Inherit or enter a font stack"
                onChange={(event) => updateStyle('fontFamily', event.target.value)} />
            </label>
            <ThemeTokenControl label="Use site typography" value={String(selectedStyle.fontFamily ?? '')} tokens={theme.typography} variablePrefix="--avio-font" onChange={(value) => updateStyle('fontFamily', value)} />
          </>
        ) : property === 'fontSize' ? (
          <FontSizeControl value={String(selectedStyle.fontSize ?? '16px')} onChange={(value) => updateStyle('fontSize', value)} />
        ) : ['width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight', 'paddingBlock', 'paddingInline', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'gap', 'flexBasis', 'borderRadius'].includes(property) ? (
          <CssLengthControl label={label} value={String(selectedStyle[property] ?? '')} placeholder={placeholder}
            onChange={(value) => updateStyle(property, value)} />
        ) : (
          <label className="avio-native-field">
            <span>{label}</span>
            <input value={String(selectedStyle[property] ?? '')} placeholder={placeholder}
              onChange={(event) => updateStyle(property, event.target.value)} />
          </label>
        )}
        {activeBreakpoint !== 'base' && (overridden
          ? <button type="button" className="avio-native-reset-style" onClick={() => resetStyle(property)} aria-label={'Reset ' + label + ' to inherited'}>Reset</button>
          : <span className="avio-native-inherited-style">Inherited from {inheritedFrom}</span>)}
      </div>
    );
  };
  const breakpointOverrideCount = (breakpoint: 'tablet' | 'mobile') => selectedNode
    ? Object.keys(selectedNode.styles[breakpoint] ?? {}).length
    : 0;
  const viewportWidth = viewport === 'desktop' ? 1280 : viewport === 'tablet' ? 768 : 390;

  const openPreview = () => {
    setPreviewPageId(currentPageId ?? document.pageId);
    setPreviewViewport(viewport);
    setPreviewNotice('');
    setPreviewOpen(true);
  };

  const switchPreviewPage = async (targetPageId: string) => {
    setPreviewNotice('');
    if (targetPageId === document.pageId) {
      setPreviewPageId(targetPageId);
      return;
    }
    const existing = previewPages?.find((item) => item.pageId === targetPageId) ?? previewCache[targetPageId];
    if (existing) {
      setPreviewPageId(targetPageId);
      return;
    }
    if (!onLoadPreviewPage) {
      setPreviewNotice('This page is not loaded in preview yet.');
      return;
    }
    setPreviewLoading(true);
    try {
      const loaded = await onLoadPreviewPage(targetPageId);
      if (loaded) {
        setPreviewCache((current) => ({ ...current, [targetPageId]: loaded }));
        setPreviewPageId(targetPageId);
      } else {
        setPreviewNotice('Unable to load that page for preview.');
      }
    } catch (error) {
      setPreviewNotice(error instanceof Error ? error.message : 'Unable to load that page for preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const activePreviewDocument: AvioPageDocument = React.useMemo(() => {
    if (previewPageId === document.pageId) return document;
    return previewPages?.find((item) => item.pageId === previewPageId)
      ?? previewCache[previewPageId]
      ?? document;
  }, [previewPageId, document, previewPages, previewCache]);

  const handlePreviewClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>('a[href]');
    if (!anchor) return;
    const href = (anchor.getAttribute('href') || '').trim();
    if (!href) return;
    event.preventDefault();
    if (href.startsWith('#')) {
      const targetId = href.slice(1);
      const targetEl = targetId ? event.currentTarget.querySelector('#' + CSS.escape(targetId)) : null;
      if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth' });
      else setPreviewNotice('Anchor "' + href + '" is not present on this page.');
      return;
    }
    if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) {
      setPreviewNotice('External link (' + href + ') disabled in draft preview.');
      return;
    }
    const cleanSlug = href.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').toLowerCase();
    const matched = cleanSlug === ''
      ? (pages.find((item) => item.is_homepage) ?? pages[0])
      : pages.find((item) => item.slug.toLowerCase() === cleanSlug);
    if (matched) {
      void switchPreviewPage(matched.id);
    } else {
      setPreviewNotice('No draft page matches "' + href + '".');
    }
  };

  return (
    <section className="avio-native-editor" aria-label="AVIO Native Website Builder">
      <header className="avio-native-topbar">
        <div className="avio-native-brand">
          {onExit && (
            <button type="button" className="avio-native-exit" onClick={() => void exitStudio()} disabled={Boolean(globalPartEditingKind) || saving || Boolean(inlineEdit)} aria-label="Exit Website Studio" title="Save changes before leaving Website Studio">
              <span aria-hidden="true">←</span>
              <span className="avio-native-exit-label">Exit</span>
            </button>
          )}
          <span className="avio-native-mark">A</span>
          <div className="avio-native-brand-copy"><strong>AVIO Website Studio</strong><small className="avio-native-context-label" aria-label={'Website: ' + siteName + '; Page: ' + (globalPartEditingKind ? 'Editing global ' + globalPartEditingKind : pageTitle)} title={siteName + ' / ' + (globalPartEditingKind ? 'Editing global ' + globalPartEditingKind : pageTitle)}><span className="avio-native-context-prefix">SITE</span><span className="avio-native-context-value">{siteName}</span><span className="avio-native-context-prefix">PAGE</span><span className="avio-native-context-value">{globalPartEditingKind ? 'Editing global ' + globalPartEditingKind : pageTitle}</span></small></div>
          {sites.length > 1 && currentSiteId && onSelectSite && (
            <label className="avio-native-site-switcher">
              <span>Website</span>
              <select
                aria-label="Switch website"
                value={currentSiteId}
                onChange={(event) => void onSelectSite(event.target.value)}
                disabled={saving}
              >
                {sites.map((site) => <option key={site.id} value={site.id}>{site.name}{site.status === 'archived' ? ' · Archived' : ''}</option>)}
              </select>
            </label>
          )}
          {pages.length > 1 && currentPageId && onSelectPage && (
            <label className="avio-native-site-switcher avio-native-page-switcher">
              <span>Page</span>
              <select
                aria-label="Switch page"
                value={currentPageId}
                onChange={(event) => void onSelectPage(event.target.value)}
                disabled={saving || Boolean(globalPartEditingKind)}
              >
                {pages.map((page) => <option key={page.id} value={page.id}>{page.title}{page.is_homepage ? ' · Home' : ''}</option>)}
              </select>
            </label>
          )}
        </div>
        <div className="avio-native-topbar-center">
          <div className="avio-native-viewport-switch" role="group" aria-label="Device preview">
            {(['desktop', 'tablet', 'mobile'] as const).map((item) => {
              const overrideCount = item === 'desktop' ? 0 : breakpointOverrideCount(item);
              return (
                <button
                  key={item}
                  type="button"
                  className={viewport === item ? 'is-active' : ''}
                  aria-pressed={viewport === item}
                  title={overrideCount ? item + ' preview · ' + overrideCount + ' custom overrides' : item + ' preview'}
                  onClick={() => { setViewport(item); setActiveBreakpoint(item === 'desktop' ? 'base' : item); }}
                >
                  {item}
                  {overrideCount > 0 && <span className="avio-native-breakpoint-count" aria-hidden="true">{overrideCount}</span>}
                </button>
              );
            })}
          </div>
          <nav className="avio-native-breadcrumb" aria-label="Element hierarchy">
            {selectedNodePath.map((node, index) => {
              const label = node.type === 'PageRoot' ? 'Page' : node.meta?.label || getAvioComponent(node.type)?.label || node.type;
              const isCurrent = index === selectedNodePath.length - 1;
              return (
                <React.Fragment key={node.id}>
                  {index > 0 && <span className="avio-native-breadcrumb-separator" aria-hidden="true">›</span>}
                  {isCurrent
                    ? <span className="is-current" aria-current="page">{label}</span>
                    : <button type="button" onClick={() => { setSelectedId(node.id); setInspectorOpen(true); setPanelOpen(false); }}>{label}</button>}
                </React.Fragment>
              );
            })}
          </nav>
          <div className="avio-native-zoom" role="group" aria-label="Canvas zoom">
            <button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(.5, Number((value - .1).toFixed(2))))}>−</button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(1.2, Number((value + .1).toFixed(2))))}>＋</button>
          </div>
        </div>
        <div className="avio-native-top-actions">
          <div className="avio-native-mode-switch" role="group" aria-label="Editing mode">
            <button type="button" className={editingMode === 'simple' ? 'is-active' : ''} aria-pressed={editingMode === 'simple'} onClick={() => { setEditingMode('simple'); setMoreMenuOpen(false); if (['site', 'accessibility', 'performance', 'history', 'settings'].includes(activePanel)) { setActivePanel('add'); setPanelOpen(true); } }}>Simple</button>
            <button type="button" className={editingMode === 'advanced' ? 'is-active' : ''} aria-pressed={editingMode === 'advanced'} onClick={() => { setEditingMode('advanced'); setMoreMenuOpen(false); }}>Advanced</button>
          </div>
          <ThemeToggle variant="portal" className="avio-native-theme-toggle" />
          <button type="button" className={'avio-native-wireframe-toggle ' + (wireframeMode ? 'is-active' : '')} onClick={() => setWireframeMode((value) => !value)} aria-pressed={wireframeMode} title="Show page structure without visual styling"><Layers3 size={14} /><span>Wireframe</span></button>
          <button ref={moreMenuTriggerRef} type="button" className="avio-native-more-trigger" onClick={() => { setMoreMenuOpen((open) => !open); setPanelOpen(false); setInspectorOpen(false); }} aria-haspopup="menu" aria-expanded={moreMenuOpen} aria-controls="avio-native-more-menu">More</button>
          <button type="button" onClick={undo} disabled={!currentHistory.undoStack.length} aria-label="Undo" title="Undo (Ctrl+Z)">↶</button>
          <button type="button" onClick={redo} disabled={!currentHistory.redoStack.length} aria-label="Redo" title="Redo (Ctrl+Y)">↷</button>
          <button type="button" className="avio-native-inspector-toggle" onClick={() => { setInspectorOpen((open) => !open); setPanelOpen(false); }} aria-expanded={inspectorOpen} aria-label="Inspector">Inspector</button>
          <button type="button" className="avio-native-preview-btn" onClick={openPreview} disabled={Boolean(globalPartEditingKind)} aria-label="Preview website">Preview</button>
          <span className={`avio-native-save-state ${saveError || externalError ? 'is-error' : isDirty ? 'is-dirty' : ''}`} role="status" aria-live="polite" aria-atomic="true">
            {saving ? 'Saving…' : isDirty ? 'Unsaved changes' : saveError || externalError ? 'Save failed' : saveStatus || status}
          </span>
          {globalPartEditingKind ? <button type="button" className="avio-native-save" onClick={finishGlobalPartEdit} disabled={Boolean(inlineEdit)}>Done editing {globalPartEditingKind}</button> : <button type="button" className="avio-native-save" onClick={() => void save()} disabled={!isDirty || saving || !onSave || Boolean(inlineEdit)}>{saving ? 'Saving' : 'Save'}</button>}
        </div>
      </header>
      {moreMenuOpen && (
        <div id="avio-native-more-menu" className="avio-native-more-menu" role="menu" aria-label="Website tools" onKeyDown={(event) => {
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
          if (!items.length) return;
          const currentIndex = items.indexOf(window.document.activeElement as HTMLButtonElement);
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            items[(currentIndex + 1 + items.length) % items.length]?.focus();
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            items[currentIndex <= 0 ? items.length - 1 : currentIndex - 1]?.focus();
          } else if (event.key === 'Home') {
            event.preventDefault();
            items[0]?.focus();
          } else if (event.key === 'End') {
            event.preventDefault();
            items[items.length - 1]?.focus();
          }
        }}>
          {([
            ['pages', 'Pages'], ['templates', 'Start & templates'], ['add', 'Add anything'], ['layers', 'Layers'],
            ['site', 'Site parts'], ['assets', 'Media library'], ['design', 'Site design'],
            ['accessibility', 'Accessibility'], ['assistant', 'Design assistant'], ['performance', 'Performance'],
            ['history', 'Version history'], ['settings', 'Website settings'],
          ] as const).filter(([panel]) => editingMode === 'advanced' || !['site', 'accessibility', 'performance', 'history', 'settings'].includes(panel)).map(([panel, label]) => <button key={panel} type="button" role="menuitem" onClick={() => { setActivePanel(panel); setPanelOpen(true); setDesktopPanelCollapsed(false); setMoreMenuOpen(false); }}>{label}</button>)}
        </div>
      )}
      {recoveryCandidate && (
        <div className={`avio-native-recovery-banner ${recoveryCandidate.evaluation.isRevisionConflict ? 'is-conflict' : ''}`} role="status">
          <span>
            {recoveryCandidate.evaluation.isRevisionConflict
              ? recoveryCandidate.evaluation.reason
              : `Recovered an unsaved local draft from ${new Date(recoveryCandidate.snapshot.updatedAt).toLocaleString()}.`}
          </span>
          <div className="avio-native-recovery-actions">
            <button type="button" onClick={restoreLocalDraft}>Restore local draft</button>
            <button type="button" onClick={discardLocalDraft}>Discard local draft</button>
          </div>
        </div>
      )}
      {(saveError || externalError) && <div className="avio-native-error" role="alert">{saveError || externalError}</div>}
      {showGettingStarted && (
        <section className="avio-native-getting-started" aria-label="Website Studio quick start">
          <div className="avio-native-getting-started-copy"><span>QUICK START</span><strong>Build your page one step at a time</strong><small>Choose a starting point, add content, then edit directly on the page. Use Layers to move blocks without dragging. Your changes save to this website only.</small></div>
          <div className="avio-native-getting-started-actions">
            <button type="button" onClick={() => { setActivePanel('templates'); setPanelOpen(true); setDesktopPanelCollapsed(false); setInspectorOpen(false); }}>1. Choose a design</button>
            <button type="button" onClick={() => { setActivePanel('add'); setPanelOpen(true); setDesktopPanelCollapsed(false); setInspectorOpen(false); }}>2. Add content</button>
            <button type="button" onClick={() => { setActivePanel('layers'); setPanelOpen(true); setDesktopPanelCollapsed(false); setInspectorOpen(false); }}>3. Arrange layers</button>
            <button type="button" onClick={() => { setActivePanel('pages'); setPanelOpen(true); setDesktopPanelCollapsed(false); setInspectorOpen(false); }}>4. Manage pages</button>
          </div>
          <button type="button" className="avio-native-getting-started-dismiss" onClick={dismissGettingStarted} aria-label="Dismiss quick start">×</button>
        </section>
      )}
      <div className={`avio-native-workspace ${desktopPanelCollapsed ? 'is-left-collapsed' : ''}`}>
        {panelOpen && !draggingComponentType && (
          <div
            className="avio-native-drawer-backdrop"
            onClick={() => { setPanelOpen(false); setInspectorOpen(false); }}
            aria-hidden="true"
          />
        )}
        <aside className={`avio-native-left-panel ${panelOpen ? "is-open" : ""}`}>
          <nav className="avio-native-rail" aria-label="Builder tools">
            {([
              ['templates', <Sparkles size={17} strokeWidth={1.8} />, 'Library'],
              ['pages', <FileText size={17} strokeWidth={1.8} />, 'Pages'],
              ['add', <Blocks size={17} strokeWidth={1.8} />, 'Add'],
              ['layers', <Layers3 size={17} strokeWidth={1.8} />, 'Layers'],
              ['assets', <Images size={17} strokeWidth={1.8} />, 'Media'],
              ['design', <Palette size={17} strokeWidth={1.8} />, 'Design'],
            ] as const).filter(([id]) => editingMode === 'advanced' || !['site', 'accessibility', 'performance', 'history', 'settings'].includes(id)).map(([id, icon, label]) => (
              <button key={id} type="button" className={activePanel === id && !desktopPanelCollapsed ? 'is-active' : ''} onClick={() => { setActivePanel(id); setPanelOpen(true); setDesktopPanelCollapsed(false); setInspectorOpen(false); setMoreMenuOpen(false); }} aria-label={label} title={label} aria-current={activePanel === id ? 'page' : undefined} disabled={Boolean(globalPartEditingKind) && ['pages', 'history', 'site', 'templates', 'settings'].includes(id)}>
                <span className="avio-native-rail-icon">{icon}</span><span className="avio-native-rail-label">{label}</span>
              </button>
            ))}
          </nav>
          <div className="avio-native-panel-content">
            <div className="avio-native-panel-heading"><span>WORKSPACE</span><h2>{activePanel === 'site' ? 'Site parts' : activePanel === 'settings' ? 'Site settings' : activePanel === 'templates' ? 'Library' : activePanel === 'add' ? 'Add anything' : activePanel === 'assets' ? 'Media' : activePanel === 'assistant' ? 'Design assistant' : activePanel[0].toUpperCase() + activePanel.slice(1)}</h2><button type="button" className="avio-native-panel-close" onClick={() => { setPanelOpen(false); setDesktopPanelCollapsed(true); }} aria-label="Close builder panel">×</button></div>
            {activePanel === 'add' && (
              <>
                <p className="avio-native-panel-copy">Add individual layout and content elements to the selected area. Browse the Library for complete sections, page layouts and website starters.</p>
                <div className="avio-native-add-context">
                  <span>Current selection</span>
                  <strong>{selectedNode?.type === 'PageRoot'
                    ? 'Page content'
                    : selectedNodePath.map((node) => node.type === 'PageRoot' ? 'Page' : node.meta?.label || getAvioComponent(node.type)?.label || node.type).join(' › ') || 'No element selected'}</strong>
                  <small>{selectedNode?.type === 'PageRoot'
                    ? 'Sections and page content will be added to this page.'
                    : 'New blocks go inside this element when supported; otherwise they are placed in a compatible parent or page area.'}</small>
                  <button type="button" onClick={() => { setPanelOpen(false); setInspectorOpen(false); }}>Choose another area on the page</button>
                </div>
                <label className="avio-native-field avio-native-block-search"><span>Find anything</span><input value={blockSearch} onChange={(event) => setBlockSearch(event.target.value)} placeholder="Search layout, text, images, forms…" aria-label="Search blocks" /></label>
                <div className="avio-native-block-categories" role="group" aria-label="Block categories">
                  {([['all', 'All'], ['layout', 'Layout'], ['text', 'Text'], ['media', 'Media'], ['business', 'Business'], ['site', 'Site'], ['icons', 'Icons']] as const).filter(([id]) => id !== 'site' || Boolean(globalPartEditingKind)).map(([id, label]) => (
                    <button key={id} type="button" className={blockCategory === id ? 'is-active' : ''} aria-pressed={blockCategory === id} onClick={() => setBlockCategory(id)}>{label}</button>
                  ))}
                </div>
                <div className="avio-native-add-groups">
                  {(blockCategory === 'all' || blockCategory === 'layout') && <>
                    <h3>Layout</h3>
                    {['Section', 'Container', 'Row', 'Column', 'Stack', 'Grid', 'Flex', 'Spacer', 'Divider'].filter((type) => ((getAvioComponent(type)?.label ?? type) + ' ' + type).toLowerCase().includes(blockSearch.trim().toLowerCase())).map((type) => <button key={type} type="button" draggable onDragStart={(event) => { setDraggingComponentType(type); event.currentTarget.closest('.avio-native-workspace')?.classList.add('is-dragging-component'); event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('application/x-avio-component', type); }} onDragEnd={(event) => { setDraggingComponentType(null); event.currentTarget.closest('.avio-native-workspace')?.classList.remove('is-dragging-component'); }} onClick={() => addComponent(type)}>{getAvioComponent(type)?.label ?? type}<span>＋</span></button>)}
                  </>}
                  {(blockCategory === 'all' || blockCategory === 'text') && <>
                    <h3>Text & actions</h3>
                    {['Heading', 'RichText', 'Button', 'Testimonial', 'Accordion', 'Progress'].filter((type) => ((getAvioComponent(type)?.label ?? type) + ' ' + type).toLowerCase().includes(blockSearch.trim().toLowerCase())).map((type) => <button key={type} type="button" draggable onDragStart={(event) => { setDraggingComponentType(type); event.currentTarget.closest('.avio-native-workspace')?.classList.add('is-dragging-component'); event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('application/x-avio-component', type); }} onDragEnd={(event) => { setDraggingComponentType(null); event.currentTarget.closest('.avio-native-workspace')?.classList.remove('is-dragging-component'); }} onClick={() => addComponent(type)}>{getAvioComponent(type)?.label ?? type}<span>＋</span></button>)}
                  </>}
                  {(blockCategory === 'all' || blockCategory === 'media') && <>
                    <h3>Media</h3>
                    {['Image', 'Gallery', 'VideoEmbed', 'MapEmbed'].filter((type) => ((getAvioComponent(type)?.label ?? type) + ' ' + type).toLowerCase().includes(blockSearch.trim().toLowerCase())).map((type) => <button key={type} type="button" draggable onDragStart={(event) => { setDraggingComponentType(type); event.currentTarget.closest('.avio-native-workspace')?.classList.add('is-dragging-component'); event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('application/x-avio-component', type); }} onDragEnd={(event) => { setDraggingComponentType(null); event.currentTarget.closest('.avio-native-workspace')?.classList.remove('is-dragging-component'); }} onClick={() => addComponent(type)}>{getAvioComponent(type)?.label ?? type}<span>＋</span></button>)}
                  </>}
                  {(blockCategory === 'all' || blockCategory === 'business') && <>
                    <h3>Business</h3>
                    {['CallToAction', 'PricingTable', 'ContactForm'].filter((type) => ((getAvioComponent(type)?.label ?? type) + ' ' + type).toLowerCase().includes(blockSearch.trim().toLowerCase())).map((type) => <button key={type} type="button" draggable onDragStart={(event) => { setDraggingComponentType(type); event.currentTarget.closest('.avio-native-workspace')?.classList.add('is-dragging-component'); event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('application/x-avio-component', type); }} onDragEnd={(event) => { setDraggingComponentType(null); event.currentTarget.closest('.avio-native-workspace')?.classList.remove('is-dragging-component'); }} onClick={() => addComponent(type)}>{getAvioComponent(type)?.label ?? type}<span>＋</span></button>)}
                  </>}
                  {(blockCategory === 'all' || blockCategory === 'icons') && (
                    <section className="avio-native-icon-library" aria-label="Icon library">
                      <h3>Icon library</h3>
                      <p className="avio-native-field-help">Choose an icon to add it to the selected area. You can change its colour and size afterwards.</p>
                      <div className="avio-native-icon-library-grid">
                        {AVIO_ICON_LIBRARY.filter((item) => (item.label + ' ' + item.name + ' ' + item.category).toLowerCase().includes(blockSearch.trim().toLowerCase())).map((item) => (
                          <button key={item.name} type="button" onClick={() => addIcon(item.name)} title={'Add ' + item.label}>
                            <AvioIconView name={item.name} size={20} />
                            <span>{item.label}</span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                  {globalPartEditingKind && <><h3>Site</h3>{(blockCategory === 'all' || blockCategory === 'site') && ['NavigationLink'].filter((type) => ((getAvioComponent(type)?.label ?? type) + ' ' + type).toLowerCase().includes(blockSearch.trim().toLowerCase())).map((type) => <button key={type} type="button" draggable onDragStart={(event) => { setDraggingComponentType(type); event.currentTarget.closest('.avio-native-workspace')?.classList.add('is-dragging-component'); event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('application/x-avio-component', type); }} onDragEnd={(event) => { setDraggingComponentType(null); event.currentTarget.closest('.avio-native-workspace')?.classList.remove('is-dragging-component'); }} onClick={() => addComponent(type)}>{getAvioComponent(type)?.label ?? type}<span>＋</span></button>)}</>}
                </div>
              </>
            )}
            {activePanel === 'layers' && (
              <div className="avio-native-layer-list">
                <NodeTree nodeId={document.rootNodeId} document={document} selectedId={selectedId} collapsedIds={collapsedLayerIds} onToggleCollapsed={toggleLayerCollapsed} onMoveNode={handleMoveNode} onMoveNodeBy={moveNodeBy} protectedNodeId={globalPartEditingKind ? siteManifest.globalParts[globalPartEditingKind]?.rootId : undefined} onSelect={(nodeId) => { if (!globalPartEditingKind || nodeId !== document.rootNodeId) { setSelectedId(nodeId); setInspectorOpen(true); setPanelOpen(true); } }} onToggleHidden={(nodeId, hidden) => commit({ type: 'set-meta', nodeId, patch: { hidden } }, hidden ? 'Hide layer' : 'Show layer')} onToggleLocked={(nodeId, locked) => commit({ type: 'set-meta', nodeId, patch: { locked } }, locked ? 'Lock layer' : 'Unlock layer')} />
              </div>
            )}
            {activePanel === 'accessibility' && (
              <div className="avio-native-diagnostics-panel">
                <p className="avio-native-panel-copy">Review common accessibility issues on this page. These automated checks are helpful indicators, not a complete WCAG audit.</p>
                <div className="avio-native-diagnostics-summary"><strong>{accessibilityDiagnostics.length}</strong><span>{accessibilityDiagnostics.length === 1 ? 'finding' : 'findings'}</span><small>Rechecks automatically as you edit.</small></div>
                {accessibilityDiagnostics.map((issue) => <article key={issue.id} className={`avio-native-diagnostic-card is-${issue.severity}`}><div><span>{issue.severity}</span><strong>{issue.title}</strong></div><p>{issue.message}</p><button type="button" onClick={() => reviewDiagnostic(issue.nodeId)}>Review</button></article>)}
                {accessibilityDiagnostics.length === 0 && <div className="avio-native-coming-soon"><strong>No common issues found</strong><p>Continue checking the published page with keyboard and screen-reader testing.</p></div>}
              </div>
            )}
            {activePanel === 'assistant' && (
              <div className="avio-native-diagnostics-panel">
                <p className="avio-native-panel-copy">Review suggestions, then choose a specific improvement. Changes are limited to the selected element and remain undoable.</p>
                {selectedNode && ['Section', 'Container'].includes(selectedNode.type) && !selectedNode.meta?.locked && (
                  <div className="avio-native-assistant-action">
                    <div><strong>Balance spacing</strong><small>Set a comfortable minimum top and bottom padding on the selected area. Existing larger pixel values are preserved up to 160px.</small></div>
                    <button type="button" onClick={applyBalancedSpacing}>Apply to selected area</button>
                  </div>
                )}
                {designSuggestions.map((issue) => <article key={issue.id} className={`avio-native-diagnostic-card is-${issue.severity}`}><div><span>suggestion</span><strong>{issue.title}</strong></div><p>{issue.message}</p><button type="button" onClick={() => reviewDiagnostic(issue.nodeId)}>Review</button></article>)}
                {designSuggestions.length === 0 && <div className="avio-native-coming-soon"><strong>No suggestions right now</strong><p>Your current page structure passes these basic design checks.</p></div>}
                <small className="avio-native-diagnostics-footnote">This first version uses transparent, rule-based checks. It does not silently rewrite content or claim to be an AI design review.</small>
              </div>
            )}
            {activePanel === 'performance' && (
              <div className="avio-native-diagnostics-panel">
                <p className="avio-native-panel-copy">Potential performance issues inferred from the page structure and media-library metadata. This is not a live Lighthouse score.</p>
                <div className="avio-native-diagnostics-summary"><strong>{performanceDiagnostics.length}</strong><span>{performanceDiagnostics.length === 1 ? 'item to review' : 'items to review'}</span><small>Rechecks automatically as you edit.</small></div>
                {performanceDiagnostics.map((issue) => <article key={issue.id} className={`avio-native-diagnostic-card is-${issue.severity}`}><div><span>{issue.severity}</span><strong>{issue.title}</strong></div><p>{issue.message}</p>{issue.nodeId && <button type="button" onClick={() => reviewDiagnostic(issue.nodeId)}>Review element</button>}</article>)}
                {performanceDiagnostics.length === 0 && <div className="avio-native-coming-soon"><strong>No obvious performance risks found</strong><p>Run a real-world performance audit after publishing to confirm actual load performance.</p></div>}
              </div>
            )}
            {activePanel === 'pages' && (
              <div className="avio-native-pages-panel">
                <p className="avio-native-panel-copy">Manage the pages that make up this website. Changes are saved independently for each page.</p>
                {onCreatePage && (
                  <button type="button" className="avio-native-page-create-trigger" onClick={() => { setActivePanel('templates'); setStartMode('page'); setTemplateSearch(''); setPanelOpen(true); setDesktopPanelCollapsed(false); }}>
                    <span>＋</span><span><strong>New page</strong><small>Name a page, then choose a layout or build it with sections.</small></span>
                  </button>
                )}
                <div className="avio-native-page-list">
                  {pages.map((item, index) => (
                    <div key={item.id} className="avio-native-page-row">
                      {editingPageId === item.id ? (
                        <form className="avio-native-page-edit" onSubmit={(event) => {
                          event.preventDefault();
                          if (!editingPageTitle.trim() || !editingPageSlug.trim()) return;
                          void onRenamePage?.(item.id, editingPageTitle.trim(), editingPageSlug.trim());
                          setEditingPageId(null);
                        }}>
                          <input aria-label="Page title" value={editingPageTitle} onChange={(event) => setEditingPageTitle(event.target.value)} maxLength={160} />
                          <input aria-label="Page URL slug" value={editingPageSlug} onChange={(event) => setEditingPageSlug(event.target.value)} maxLength={120} />
                          <div><button type="submit" disabled={saving || !editingPageTitle.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(editingPageSlug)}>Save</button><button type="button" onClick={() => setEditingPageId(null)}>Cancel</button></div>
                        </form>
                      ) : (
                        <>
                          <button type="button" className={item.id === (currentPageId ?? document.pageId) ? 'is-active' : ''} onClick={() => {
                            void (async () => {
                              if (isDirty && onSave) {
                                const ok = await save();
                                if (!ok) return;
                              }
                              onSelectPage?.(item.id);
                            })();
                          }} disabled={saving || !onSelectPage || item.id === (currentPageId ?? document.pageId)} aria-label={'Open page ' + item.title}>
                            <span className="avio-native-page-icon">▤</span>
                            <span className="avio-native-page-copy"><strong>{item.title}</strong><small>/{item.slug}</small></span>
                            {item.is_homepage && <span className="avio-native-home-tag">HOME</span>}
                          </button>
                          <div className="avio-native-page-actions">
                            {onRenamePage && <button type="button" onClick={() => { setEditingPageId(item.id); setEditingPageTitle(item.title); setEditingPageSlug(item.slug); }} disabled={saving} aria-label={'Rename page ' + item.title} title="Rename page">Rename</button>}
                            {onDuplicatePage && <button type="button" onClick={() => void onDuplicatePage(item.id)} disabled={saving} aria-label={'Duplicate page ' + item.title} title="Duplicate page">Copy</button>}
                            {onSetHomepage && !item.is_homepage && <button type="button" onClick={() => void onSetHomepage(item.id)} disabled={saving} aria-label={'Make ' + item.title + ' the homepage'} title="Make homepage">Home</button>}
                            {onMovePage && <button type="button" onClick={() => void onMovePage(item.id, 'up')} disabled={saving || index === 0} aria-label={'Move ' + item.title + ' up'} title="Move up">↑</button>}
                            {onMovePage && <button type="button" onClick={() => void onMovePage(item.id, 'down')} disabled={saving || index === pages.length - 1} aria-label={'Move ' + item.title + ' down'} title="Move down">↓</button>}
                            {onDeletePage && pages.length > 1 && !item.is_homepage && <button type="button" className="avio-native-page-delete" disabled={saving} onClick={() => void onDeletePage(item.id)} aria-label={'Delete page ' + item.title} title="Delete page">×</button>}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  {pages.length === 0 && <div className="avio-native-coming-soon">No pages have been created yet.</div>}
                  {(!onMovePage || !onSetHomepage) && <p className="avio-native-panel-copy">Page ordering and homepage reassignment will unlock after the approved site-management schema extension is installed.</p>}
                </div>
              </div>
            )}

            {activePanel === 'history' && (
              <div className="avio-native-history-panel">
                <p className="avio-native-panel-copy">Saved page versions are kept separately from your current editing session. Restore an earlier version without deleting the newer history.</p>
                <button type="button" className="avio-native-history-refresh" onClick={() => void refreshHistory()} disabled={!onLoadHistory || historyLoading || restoringRevision !== null}>{historyLoading ? 'Refreshing…' : 'Refresh history'}</button>
                {isDirty && <p className="avio-native-history-warning">Save your current changes before restoring a version.</p>}
                {historyItems.map((item) => (
                  <article key={item.id} className="avio-native-history-item">
                    <div>
                      <strong>Version {item.revision}</strong>
                      <small>{item.change_note || 'Saved page version'}</small>
                      {item.created_at && <time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>}
                    </div>
                    <button type="button" onClick={() => void restoreRevision(item.revision)} disabled={!onRestoreRevision || isDirty || saving || restoringRevision !== null}>{restoringRevision === item.revision ? 'Restoring…' : 'Restore version ' + item.revision}</button>
                  </article>
                ))}
                {!historyLoading && historyItems.length === 0 && <div className="avio-native-coming-soon">{onLoadHistory ? 'No saved revisions were found.' : 'Revision history is unavailable in this preview.'}</div>}
              </div>
            )}
            {activePanel === 'site' && (
              siteManifestEnabled ? (
                <>

                <p className="avio-native-panel-copy">These parts are shared across pages using this site manifest.</p>
                <div className="avio-native-site-switch"><button type="button" className={sitePartKind === 'header' ? 'is-active' : ''} onClick={() => setSitePartKind('header')}>Header</button><button type="button" className={sitePartKind === 'footer' ? 'is-active' : ''} onClick={() => setSitePartKind('footer')}>Footer</button></div>
                {siteManifest.globalParts[sitePartKind] ? (
                  <div className="avio-native-global-part-card">
                    <span className="avio-native-global-part-status">Active site-wide {sitePartKind}</span>
                    <label className="avio-native-field"><span>Global part name</span><input key={sitePartKind + siteManifest.globalParts[sitePartKind]!.name} aria-label={'Global ' + sitePartKind + ' name'} defaultValue={siteManifest.globalParts[sitePartKind]!.name} maxLength={80} onBlur={(event) => {
                      const name = event.currentTarget.value.trim();
                      const currentName = siteManifest.globalParts[sitePartKind]?.name;
                      if (!name) { event.currentTarget.value = currentName ?? ''; return; }
                      if (name !== currentName) {
                        setSiteManifest((current) => {
                          const part = current.globalParts[sitePartKind];
                          return part ? { ...current, globalParts: { ...current.globalParts, [sitePartKind]: { ...part, name } } } : current;
                        });
                        setSaveError('');
                        setAutosavePaused(false);
                        setStatus('Unsaved changes');
                      }
                    }} /></label>
                    <button type="button" className="avio-native-site-part" onClick={() => enterGlobalPartEdit(sitePartKind)}>Edit in canvas</button>
                    <button type="button" className="avio-native-site-part" onClick={() => { setTemplateCategory(sitePartKind); setStartMode('siteParts'); setTemplateSearch(''); setActivePanel('templates'); setPanelOpen(true); setDesktopPanelCollapsed(false); }}>Replace template</button>
                    <button type="button" className="avio-native-global-part-remove" onClick={() => {
                      const confirmed = window.confirm('Remove the site-wide ' + sitePartKind + '? It will no longer appear across this website. This does not delete pages or saved library items.');
                      if (!confirmed) return;
                      setSiteManifest((current) => { const globalParts = { ...current.globalParts }; delete globalParts[sitePartKind]; return { ...current, globalParts }; });
                      setStatus('Unsaved changes');
                    }}>Remove site-wide {sitePartKind}</button>
                  </div>
                ) : (
                  <div className="avio-native-coming-soon"><strong>No global {sitePartKind} yet</strong><p>Start with a professionally designed template or build this {sitePartKind} from an empty canvas.</p><button type="button" className="avio-native-site-part" onClick={() => { setTemplateCategory(sitePartKind); setStartMode('siteParts'); setActivePanel('templates'); setPanelOpen(true); setDesktopPanelCollapsed(false); }}>Browse {sitePartKind} templates</button><button type="button" className="avio-native-site-part" onClick={() => { const root = defaultNode(sitePartKind === 'header' ? 'Navigation' : 'Footer'); if (!root) return; root.meta = { ...(root.meta ?? {}), label: 'Blank ' + sitePartKind }; root.props = { ...root.props, builderMode: 'modular', links: [], buttonLabel: '', buttonUrl: '' }; setSiteManifest((current) => ({ ...current, globalParts: { ...current.globalParts, [sitePartKind]: { id: makeId(), kind: sitePartKind, name: 'Blank ' + sitePartKind, rootId: root.id, nodes: { [root.id]: root }, enabled: true } } })); setStatus('Unsaved changes'); }}>＋ Start from scratch</button></div>
                )}

                </>
              ) : (
                <div className="avio-native-coming-soon">
                  <strong>Global site parts are waiting for the AVIO Website Builder schema extension</strong>
                  <p>These controls remain safely disabled until the private site-management schema is installed and verified.</p>
                </div>
              )
            )}
            {activePanel === 'templates' && (
              <>
                <p className="avio-native-panel-copy">Choose how you want to start. Name a page, import a complete page, build a full website, or add sections one at a time.</p>
                <div className="avio-native-start-mode-tabs" role="group" aria-label="Choose a starting point">
                  <button type="button" className={startMode === 'page' ? 'is-active' : ''} aria-pressed={startMode === 'page'} onClick={() => { setStartMode('page'); setTemplateSearch(''); setTemplateCategoryFilter('all'); setTemplateStyleFilter('all'); }}><Sparkles size={15} /><span>Page</span></button>
                  <button type="button" className={startMode === 'website' ? 'is-active' : ''} aria-pressed={startMode === 'website'} disabled={!siteManifestEnabled || !onApplySiteStarter} onClick={() => { setStartMode('website'); setTemplateSearch(''); setTemplateCategoryFilter('all'); setTemplateStyleFilter('all'); }}><Globe2 size={15} /><span>Full website</span></button>
                  <button type="button" className={startMode === 'sections' ? 'is-active' : ''} aria-pressed={startMode === 'sections'} onClick={() => { setStartMode('sections'); setTemplateCategory('section'); setTemplateSearch(''); setTemplateCategoryFilter('all'); setTemplateStyleFilter('all'); }}><Blocks size={15} /><span>Sections</span></button>
                  <button type="button" className={startMode === 'siteParts' ? 'is-active' : ''} aria-pressed={startMode === 'siteParts'} disabled={!siteManifestEnabled} onClick={() => { setStartMode('siteParts'); setTemplateCategory(sitePartKind); setTemplateSearch(''); setTemplateCategoryFilter('all'); setTemplateStyleFilter('all'); }}><PanelsTopLeft size={15} /><span>Header & footer</span></button>
                  <button type="button" className={startMode === 'components' ? 'is-active' : ''} aria-pressed={startMode === 'components'} disabled={!siteManifestEnabled} onClick={() => { setStartMode('components'); setTemplateSearch(''); setTemplateCategoryFilter('all'); setTemplateStyleFilter('all'); }}><Layers3 size={15} /><span>Saved blocks</span></button>
                </div>
                <label className="avio-native-template-search">
                  <span>{startMode === 'page' ? 'Find a page layout' : startMode === 'website' ? 'Find a website starter' : startMode === 'sections' ? 'Find a section' : startMode === 'components' ? 'Find a saved block' : 'Find a header or footer'}</span>
                  <input value={templateSearch} onChange={(event) => setTemplateSearch(event.target.value)} placeholder={startMode === 'page' ? 'Search page layouts…' : startMode === 'website' ? 'Search complete websites…' : startMode === 'sections' ? 'Search sections…' : startMode === 'components' ? 'Search saved blocks…' : 'Search headers and footers…'} aria-label="Search templates" />
                </label>
                {startMode !== 'components' && (
                  <div className="avio-native-template-filters" aria-label="Filter template library">
                    <label><span>Category</span><select value={templateCategoryFilter} onChange={(event) => setTemplateCategoryFilter(event.target.value)} aria-label="Filter templates by category">
                      {AVIO_TEMPLATE_CATEGORY_OPTIONS[startMode].map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select></label>
                    <label><span>Style</span><select value={templateStyleFilter} onChange={(event) => setTemplateStyleFilter(event.target.value)} aria-label="Filter templates by style">
                      {AVIO_TEMPLATE_STYLE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select></label>
                    <label><span>Collection</span><select value={templateCollectionFilter} onChange={(event) => setTemplateCollectionFilter(event.target.value)} aria-label="Filter templates by collection">
                      {AVIO_TEMPLATE_COLLECTION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select></label>
                    <button type="button" onClick={() => { setTemplateCategoryFilter('all'); setTemplateStyleFilter('all'); setTemplateCollectionFilter('all'); setTemplateSearch(''); }}>Reset filters</button>
                  </div>
                )}

                {startMode === 'components' && (
                  <section className="avio-native-reusable-components" aria-label="Saved blocks">
                    <div className="avio-native-site-starters__heading">
                      <span>Save any editable element or layout and reuse it on other pages in this website. Every insertion is an independent copy; edits do not sync between placements.</span>
                    </div>
                    <div className="avio-native-saved-component-create">
                      <label className="avio-native-field"><span>Block name</span><input value={savedComponentName} onChange={(event) => setSavedComponentName(event.target.value)} placeholder="e.g. Primary feature block" aria-label="Saved block name" maxLength={80} /></label>
                      <button type="button" onClick={saveSelectedComponent} disabled={saving || globalPartEditingKind !== null || !selectedNode || selectedNode.type === 'PageRoot' || Boolean(selectedNode.meta?.locked) || !savedComponentName.trim()}>Save as block</button>
                    </div>
                    {(!selectedNode || selectedNode.type === 'PageRoot') && <small className="avio-native-field-help">Select an element on the canvas or in Layers before saving it.</small>}
                    {globalPartEditingKind && <small className="avio-native-field-help">Finish editing the global header or footer before saving a block.</small>}
                    <div className="avio-native-saved-component-list">
                      {savedComponents.filter((item) => !templateSearch.trim() || item.name.toLowerCase().includes(templateSearch.trim().toLowerCase())).map((item) => (
                        <article key={item.id} className="avio-native-saved-component-card">
                          <TemplateLivePreview kind="section" templateId={'saved-component-' + item.id} label={item.name} document={createAvioSavedComponentPreviewDocument(item)} resolveAsset={(assetId) => assetLibrary.find((asset) => asset.id === assetId)?.url} />
                          <div className="avio-native-saved-component-copy"><strong>{item.name}</strong><small>{getAvioComponent(item.rootType)?.label ?? item.rootType} · {Object.keys(item.nodes).length} elements</small></div>
                          <div className="avio-native-saved-section-actions">
                            <button type="button" className="avio-native-template-preview-action" onClick={() => { setSavedComponentPreview(item); setTemplatePreviewViewport('desktop'); }}>Preview</button>
                            <button type="button" onClick={() => updateSavedComponentFromSelection(item.id)} disabled={saving || globalPartEditingKind !== null || !selectedNode || selectedNode.type !== item.rootType || Boolean(selectedNode.meta?.locked)}>Update from selected</button>
                            <button type="button" onClick={() => insertSavedComponent(item.id)} disabled={saving || globalPartEditingKind !== null}>Insert copy</button>
                            <button type="button" className="avio-native-saved-section-remove" onClick={() => removeSavedComponent(item.id)} disabled={saving} aria-label={'Remove saved block ' + item.name} title="Remove from library">×</button>
                          </div>
                        </article>
                      ))}
                      {savedComponents.length === 0 && <div className="avio-native-coming-soon">No saved blocks yet. Select an element, give it a name and save it here.</div>}
                      {savedComponents.length > 0 && savedComponents.filter((item) => !templateSearch.trim() || item.name.toLowerCase().includes(templateSearch.trim().toLowerCase())).length === 0 && <div className="avio-native-coming-soon">No saved blocks match this search.</div>}
                    </div>
                  </section>
                )}
                {startMode === 'page' && (
                  <>
                    <section className="avio-native-page-start" aria-label="Start here">
                      <div className="avio-native-site-starters__heading">
                        <h3>Start here</h3>
                        <span>Give this page a name, then choose a ready-made layout or build it yourself.</span>
                      </div>
                    </section>
                    {onCreatePage && (
                      <section className="avio-native-page-start" aria-label="Create a page">
                        <div className="avio-native-site-starters__heading">
                          <strong>1. Name your page</strong>
                          <span>Create a blank page first, then add a full layout or build it section by section.</span>
                        </div>
                        <form className="avio-native-page-create" onSubmit={(event) => {
                          event.preventDefault();
                          const title = newPageTitle.trim();
                          if (!title || saving) return;
                          void (async () => {
                            if (isDirty && onSave) {
                              const ok = await save();
                              if (!ok) return;
                            }
                            await onCreatePage(title);
                            setNewPageTitle('');
                          })();
                        }}>
                          <label className="avio-native-page-create__field"><span>Page name</span><input value={newPageTitle} onChange={(event) => setNewPageTitle(event.target.value)} placeholder="e.g. About us" aria-label="New page name" maxLength={80} /></label>
                          <button type="submit" disabled={saving || !newPageTitle.trim()}>Create page</button>
                        </form>
                      </section>
                    )}
                    <section className="avio-native-page-layouts" aria-label="Complete page layouts">
                      <div className="avio-native-site-starters__heading">
                        <strong>2. Or import a complete page</strong>
                        <span>Each layout includes editable sections, content and structure. Replace the copy and images after importing.</span>
                      </div>
                      <div className="avio-native-page-layout-grid">
                        {AVIO_PAGE_LAYOUTS.filter((layout) => (!templateSearch.trim() || (layout.name + ' ' + layout.description).toLowerCase().includes(templateSearch.trim().toLowerCase())) && matchesAvioTemplateLibraryFilters(layout.id, 'page', templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences)).map((layout) => (
                          <article key={layout.id} className="avio-native-page-layout-card">
                            <TemplateLivePreview kind="page" templateId={layout.id} label={layout.name} />
                            <div className="avio-native-template-card__copy"><strong>{layout.name}</strong><p>{layout.description}</p><small>{layout.sections.length} editable sections · {getAvioTemplateLibraryMetadata(layout.id, 'page').styleLabel}</small></div>
                            <div className="avio-native-template-card__actions"><button type="button" className={'avio-native-template-favorite ' + (templateLibraryPreferences.favoriteIds.includes(layout.id) ? 'is-active' : '')} aria-label={templateLibraryPreferences.favoriteIds.includes(layout.id) ? 'Remove ' + layout.name + ' from favourites' : 'Add ' + layout.name + ' to favourites'} aria-pressed={templateLibraryPreferences.favoriteIds.includes(layout.id)} disabled={!siteManifestEnabled} onClick={() => toggleFavoriteTemplate(layout.id)}>{templateLibraryPreferences.favoriteIds.includes(layout.id) ? '★' : '☆'}</button><button type="button" className="avio-native-template-preview-action" onClick={() => { recordRecentTemplate(layout.id); setTemplatePreview({ kind: 'page', templateId: layout.id, title: layout.name, description: layout.description, actionLabel: 'Import full page', actionType: 'page' }); }}>Preview</button><button type="button" disabled={saving || Boolean(globalPartEditingKind)} onClick={() => { recordRecentTemplate(layout.id); applyPageLayout(layout.id); }}>Import full page</button></div>
                          </article>
                        ))}
                      </div>
                      {AVIO_PAGE_LAYOUTS.filter((layout) => (!templateSearch.trim() || (layout.name + ' ' + layout.description).toLowerCase().includes(templateSearch.trim().toLowerCase())) && matchesAvioTemplateLibraryFilters(layout.id, 'page', templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences)).length === 0 && <div className="avio-native-coming-soon">No page layouts match this search.</div>}
                    </section>
                  </>
                )}

                {startMode === 'website' && (
                  <section className="avio-native-site-starters" aria-label="Complete website starters">
                    <div className="avio-native-site-starters__heading">
                      <strong>Start with a complete website</strong>
                      <span>Choose a multi-page foundation with shared navigation and footer, then customise every page.</span>
                    </div>
                    {AVIO_SITE_STARTERS.filter((starter) => !templateSearch.trim() ? matchesAvioTemplateLibraryFilters(starter.id, 'website', templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences) : (starter.name + ' ' + starter.description).toLowerCase().includes(templateSearch.trim().toLowerCase()) && matchesAvioTemplateLibraryFilters(starter.id, 'website', templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences)).map((starter) => (
                      <article key={starter.id} className="avio-native-site-starter-card">
                        <TemplateLivePreview kind="website" templateId={starter.id} label={starter.name} />
                        <div className="avio-native-template-card__copy"><strong>{starter.name}</strong><p>{starter.description}</p><small>{starter.pages.length} pages · {getAvioTemplateLibraryMetadata(starter.id, 'website').categoryLabel}</small></div>
                        <div className="avio-native-template-card__actions"><button type="button" className={'avio-native-template-favorite ' + (templateLibraryPreferences.favoriteIds.includes(starter.id) ? 'is-active' : '')} aria-label={templateLibraryPreferences.favoriteIds.includes(starter.id) ? 'Remove ' + starter.name + ' from favourites' : 'Add ' + starter.name + ' to favourites'} aria-pressed={templateLibraryPreferences.favoriteIds.includes(starter.id)} disabled={!siteManifestEnabled} onClick={() => toggleFavoriteTemplate(starter.id)}>{templateLibraryPreferences.favoriteIds.includes(starter.id) ? '★' : '☆'}</button><button type="button" className="avio-native-template-preview-action" onClick={() => { recordRecentTemplate(starter.id); setTemplatePreview({ kind: 'website', templateId: starter.id, title: starter.name, description: starter.description, actionLabel: 'Build website', actionType: 'website' }); }}>Preview</button><button type="button" disabled={!siteManifestEnabled || !onApplySiteStarter || saving || externalDirty} title={!onApplySiteStarter ? 'Site starter actions are unavailable.' : saving ? 'Wait for the current save to finish.' : externalDirty ? 'Save your current changes before applying a site starter.' : undefined} onClick={() => { recordRecentTemplate(starter.id); void onApplySiteStarter?.(starter.id); }}>Build website</button></div>
                      </article>
                    ))}
                    {AVIO_SITE_STARTERS.filter((starter) => !templateSearch.trim() ? matchesAvioTemplateLibraryFilters(starter.id, 'website', templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences) : (starter.name + ' ' + starter.description).toLowerCase().includes(templateSearch.trim().toLowerCase()) && matchesAvioTemplateLibraryFilters(starter.id, 'website', templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences)).length === 0 && <div className="avio-native-coming-soon">No website starters match this search.</div>}
                  </section>
                )}

                {(startMode === 'sections' || startMode === 'siteParts') && (
                  <>
                    {startMode === 'sections' && (
                      <section className="avio-native-saved-sections" aria-label="Your saved sections">
                        <div className="avio-native-site-starters__heading">
                          <h3>Your saved sections</h3>
                          <span>Reuse your own layouts on any page in this website.</span>
                        </div>
                        {siteManifestEnabled ? (
                          <>
                            <div className="avio-native-saved-section-create">
                              <input value={savedSectionName} onChange={(event) => setSavedSectionName(event.target.value)} placeholder="Name this section…" aria-label="Saved section name" maxLength={80} />
                              <button type="button" onClick={saveSelectedSection} disabled={saving || globalPartEditingKind !== null || selectedNode?.type !== 'Section' || !savedSectionName.trim()}>Save selected section</button>
                            </div>
                            {selectedNode?.type !== 'Section' && <small className="avio-native-field-help">Select a Section on the canvas or in Layers to save it.</small>}
                            <div className="avio-native-saved-section-list">
                              {savedSections.filter((item) => !templateSearch.trim() || item.name.toLowerCase().includes(templateSearch.trim().toLowerCase())).map((item) => (
                                <article key={item.id} className="avio-native-saved-section-card">
                                  <div><strong>{item.name}</strong><small>{Object.keys(item.nodes).length} elements · reusable on this website</small></div>
                                  <div className="avio-native-saved-section-actions">
                                    <button type="button" className="avio-native-template-preview-action" onClick={() => { setSavedSectionPreview(item); setTemplatePreviewViewport('desktop'); }}>Preview</button>
                                    <button type="button" onClick={() => insertSavedSection(item.id)} disabled={saving || globalPartEditingKind !== null}>Add section</button>
                                    <button type="button" className="avio-native-saved-section-remove" onClick={() => removeSavedSection(item.id)} disabled={saving} aria-label={'Remove saved section ' + item.name} title="Remove from library">×</button>
                                  </div>
                                </article>
                              ))}
                              {savedSections.length === 0 && <div className="avio-native-coming-soon">No saved sections yet. Select a section and save it here.</div>}
                            </div>
                          </>
                        ) : (
                          <div className="avio-native-coming-soon">Your saved section library is available when this website has the site-manifest storage enabled.</div>
                        )}
                      </section>
                    )}
                    {startMode === 'siteParts' && (
                      <div className="avio-native-template-tabs">
                        {(['header', 'footer'] as const).map((category) => <button key={category} type="button" className={templateCategory === category ? 'is-active' : ''} onClick={() => { setTemplateCategory(category); setSitePartKind(category); setTemplateCategoryFilter(category); }}>{category === 'header' ? 'Headers' : 'Footers'}</button>)}
                      </div>
                    )}
                    <p className="avio-native-panel-copy">{startMode === 'sections' ? 'Drag a section directly onto the canvas, or click Add section. You can edit every element after insertion.' : 'Choose a shared site-wide header or footer. It will appear across the pages that use the global site parts.'}</p>
                    <div className="avio-native-template-list">
                      {getAvioTemplates(startMode === 'sections' ? 'section' : templateCategory).filter((template) => (!templateSearch.trim() || (template.name + ' ' + template.description).toLowerCase().includes(templateSearch.trim().toLowerCase())) && matchesAvioTemplateLibraryFilters(template.id, startMode as AvioTemplateLibraryMode, templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences)).map((template) => (
                        <article key={template.id} className="avio-native-template-card" draggable={template.category === 'section'} onDragStart={template.category === 'section' ? (event) => { const dragType = 'template:' + template.id; setDraggingComponentType(dragType); event.currentTarget.closest('.avio-native-workspace')?.classList.add('is-dragging-component'); event.dataTransfer.effectAllowed = 'copy'; event.dataTransfer.setData('application/x-avio-component', dragType); } : undefined} onDragEnd={(event) => { setDraggingComponentType(null); event.currentTarget.closest('.avio-native-workspace')?.classList.remove('is-dragging-component'); }}>
                          <TemplateLivePreview kind={template.category} templateId={template.id} label={template.name} />
                          <div className="avio-native-template-card__copy"><strong>{template.name}</strong><p>{template.description}</p><small>{template.category === 'section' ? 'Fully editable section' : 'Shared site-wide part'} · {getAvioTemplateLibraryMetadata(template.id, startMode as AvioTemplateLibraryMode).styleLabel}</small></div>
                          <div className="avio-native-template-card__actions"><button type="button" className={'avio-native-template-favorite ' + (templateLibraryPreferences.favoriteIds.includes(template.id) ? 'is-active' : '')} aria-label={templateLibraryPreferences.favoriteIds.includes(template.id) ? 'Remove ' + template.name + ' from favourites' : 'Add ' + template.name + ' to favourites'} aria-pressed={templateLibraryPreferences.favoriteIds.includes(template.id)} disabled={!siteManifestEnabled} onClick={() => toggleFavoriteTemplate(template.id)}>{templateLibraryPreferences.favoriteIds.includes(template.id) ? '★' : '☆'}</button><button type="button" className="avio-native-template-preview-action" onClick={() => { recordRecentTemplate(template.id); setTemplatePreview({ kind: template.category, templateId: template.id, title: template.name, description: template.description, actionLabel: template.category === 'section' ? 'Add section' : 'Use template', actionType: 'template' }); }}>Preview</button><button type="button" onClick={() => { recordRecentTemplate(template.id); addTemplate(template.id); }}>{template.category === 'section' ? 'Add section' : 'Use template'}</button></div>
                        </article>
                      ))}
                      {getAvioTemplates(startMode === 'sections' ? 'section' : templateCategory).filter((template) => (!templateSearch.trim() || (template.name + ' ' + template.description).toLowerCase().includes(templateSearch.trim().toLowerCase())) && matchesAvioTemplateLibraryFilters(template.id, startMode as AvioTemplateLibraryMode, templateCategoryFilter, templateStyleFilter, templateCollectionFilter, templateLibraryPreferences)).length === 0 && <div className="avio-native-coming-soon">No templates match these filters. Try another category or style.</div>}
                    </div>
                  </>
                )}
              </>
            )}{activePanel === 'assets' && (
              <>
                <p className="avio-native-panel-copy">
                  {selectedNode?.type === 'Gallery'
                    ? 'Choose images from this website’s media library to add them to the selected gallery.'
                    : selectedNode?.type === 'Section'
                      ? 'Choose an image from this website’s media library to use as the section background.'
                      : selectedNode?.type === 'Image'
                      ? 'Choose an image to replace the selected image. The page layout stays in place.'
                      : 'Choose an image already stored for this website to insert it into the selected section, or upload a new one.'}
                </p>
                {onUploadAsset && (
                  <label className="avio-native-field">
                    <span>Upload alternative text (optional)</span>
                    <input value={uploadAltText} onChange={(event) => setUploadAltText(event.target.value)} placeholder="Describe the image for accessibility" maxLength={500} />
                  </label>
                )}
                {assetLoadError && (
                  <div className="avio-native-asset-error" role="alert">
                    <p>{assetLoadError}</p>
                    {onRetryAssets && <button type="button" onClick={() => void onRetryAssets()} disabled={assetLoading}>{assetLoading ? 'Retrying…' : 'Retry loading images'}</button>}
                  </div>
                )}
                {assetLoading && assetLibrary.length === 0 && <div className="avio-native-coming-soon" role="status">Loading images…</div>}
                <div className="avio-native-asset-toolbar">
                  <input value={assetSearch} onChange={(event) => setAssetSearch(event.target.value)} placeholder="Search filename or alt text…" aria-label="Search media assets" />
                  <select value={assetAltFilter} onChange={(event) => setAssetAltFilter(event.target.value as 'all' | 'missing' | 'complete')} aria-label="Filter images by alternative text">
                    <option value="all">All images</option>
                    <option value="missing">Missing alt text</option>
                    <option value="complete">Has alt text</option>
                  </select>
                  <select value={assetSort} onChange={(event) => setAssetSort(event.target.value as 'name' | 'largest' | 'smallest')} aria-label="Sort media assets">
                    <option value="name">Name A–Z</option>
                    <option value="largest">Largest first</option>
                    <option value="smallest">Smallest first</option>
                  </select>
                  <button type="button" onClick={() => assetInputRef.current?.click()} disabled={!onUploadAsset || uploadingAsset}>{uploadingAsset ? 'Uploading…' : 'Upload'}</button>
                  <input ref={assetInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" hidden onChange={(event) => { void uploadAsset(event.target.files?.[0]); event.currentTarget.value = ''; }} />
                </div>
                <p className="avio-native-asset-summary" aria-live="polite">
                  {assetLibrary.length} {assetLibrary.length === 1 ? 'image' : 'images'} · {assetLibrary.filter((asset) => !asset.altText?.trim()).length} missing alternative text
                </p>
                {(() => {
                  const visibleAssets = filterAvioAssets(assetLibrary, assetSearch, assetAltFilter).slice().sort((left, right) => {
                    if (assetSort === 'largest' && right.sizeBytes !== left.sizeBytes) return right.sizeBytes - left.sizeBytes;
                    if (assetSort === 'smallest' && left.sizeBytes !== right.sizeBytes) return left.sizeBytes - right.sizeBytes;
                    return left.fileName.localeCompare(right.fileName, undefined, { numeric: true, sensitivity: 'base' });
                  });
                  const selectedAssetId = selectedNode?.type === 'Image'
                    ? String(selectedNode.props.assetId ?? '')
                    : selectedNode?.type === 'Section' ? String(selectedNode.props.backgroundAssetId ?? '') : '';
                  return (
                    <>
                      <p className="avio-native-asset-summary" aria-live="polite">Showing {visibleAssets.length} of {assetLibrary.length} images</p>
                      <div className="avio-native-asset-grid">
                        {visibleAssets.map((asset) => {
                          const isCurrent = selectedAssetId === asset.id;
                          return (
                    <article key={asset.id} className={`avio-native-asset-card ${isCurrent ? 'is-current' : ''}`}>
                      <button
                        type="button"
                        className="avio-native-asset-select"
                        onClick={() => selectAsset(asset)}
                        title={(selectedNode?.type === 'Image' ? 'Replace selected image with ' : 'Insert ') + asset.fileName}
                        aria-label={(selectedNode?.type === 'Image' ? 'Replace selected image with ' : 'Insert image ') + asset.fileName}
                        aria-pressed={isCurrent}
                      >
                        <img src={asset.url} alt={asset.altText} loading="lazy" />
                        <span>{asset.fileName}</span>
                        <small>{isCurrent ? 'Currently selected' : selectedNode?.type === 'Image' ? 'Replace selected image' : 'Use this image'}</small>
                      </button>
                      <p className="avio-native-asset-details">
                        {asset.width && asset.height ? asset.width + ' × ' + asset.height + ' px' : 'Dimensions unavailable'}
                        {' · '}{Math.max(1, Math.round(asset.sizeBytes / 1024))} KB
                      </p>
                      <div className="avio-native-asset-meta">
                        <span className="avio-native-asset-alt-preview" title={asset.altText || 'No alternative text'}>
                          {asset.altText ? 'Alt: ' + asset.altText : 'No alt text'}
                        </span>
                        {onUpdateAssetAlt && (
                          <button
                            type="button"
                            className="avio-native-asset-alt-edit"
                            onClick={() => { setEditingAssetId(asset.id); setEditingAssetAlt(asset.altText || ''); }}
                            aria-label={'Edit alternative text for ' + asset.fileName}
                          >
                            Alt
                          </button>
                        )}
                      </div>
                      {editingAssetId === asset.id && (
                        <form className="avio-native-asset-alt-form" onSubmit={(event) => { event.preventDefault(); void saveAssetAltText(asset.id); }}>
                          <input
                            aria-label={'Alternative text for ' + asset.fileName}
                            value={editingAssetAlt}
                            onChange={(event) => setEditingAssetAlt(event.target.value)}
                            maxLength={500}
                            placeholder="Describe image"
                          />
                          <div>
                            <button type="submit" disabled={savingAssetAlt}>{savingAssetAlt ? 'Saving…' : 'Save'}</button>
                            <button type="button" onClick={() => { setEditingAssetId(null); setEditingAssetAlt(''); }} disabled={savingAssetAlt}>Cancel</button>
                          </div>
                        </form>
                      )}
                      {onDeleteAsset && <button type="button" className="avio-native-asset-delete" onClick={() => void deleteAsset(asset.id)} aria-label={'Delete ' + asset.fileName}>×</button>}
                    </article>
                          );
                        })}
                      </div>
                      {assetLibrary.length > 0 && visibleAssets.length === 0 && <div className="avio-native-coming-soon"><strong>No matching images</strong><p>Try a different search or alternative-text filter.</p></div>}
                    </>
                  );
                })()}
                {assetLibrary.length === 0 && !assetLoadError && !assetLoading && <div className="avio-native-coming-soon"><strong>No images yet</strong><p>Upload your first image to build this website's media library.</p></div>}
              </>
            )}
            {activePanel === 'design' && (
              siteManifestEnabled ? (
                <>

                <p className="avio-native-panel-copy">These design tokens apply across the site wherever components inherit the global theme.</p>
                <div className="avio-native-design-group">
                  <h3>Design direction</h3>
                  <p className="avio-native-field-help">Start with a balanced foundation, then choose a stronger visual direction if the brand needs it.</p>
                  <div className="avio-native-theme-preset-grid">
                    {AVIO_SITE_THEME_PRESETS.map((preset) => <button type="button" key={preset.id} className={activeThemePreset === preset.id ? 'is-active' : ''} aria-pressed={activeThemePreset === preset.id} onClick={() => applyThemePreset(preset.id)}>
                      <span className="avio-native-theme-preset-swatch" style={{ background: preset.preview }} />
                      <strong>{preset.name}</strong>
                      <small>{preset.description}</small>
                    </button>)}
                  </div>
                  {activeThemePreset === 'custom' && <small className="avio-native-field-help">Custom design · manually edited tokens are preserved.</small>}
                </div>
                <div className="avio-native-design-group">
                  <h3>Brand colours</h3>
                  {([
                    ['primary', 'Primary'],
                    ['secondary', 'Accent'],
                    ['text', 'Text'],
                    ['muted', 'Muted text'],
                    ['background', 'Background'],
                    ['surface', 'Surface'],
                    ['border', 'Border'],
                    ['onPrimary', 'Text on primary'],
                  ] as const).map(([key, label]) => <ColorControl key={key} label={label} value={theme.colors[key] ?? ''} onChange={(value) => updateThemeToken('colors', key, value)} />)}
                  {Object.entries(theme.colors).filter(([key]) => !(['primary', 'secondary', 'text', 'muted', 'background', 'surface', 'border', 'onPrimary'] as string[]).includes(key)).map(([key, value]) => (
                    <ColorControl key={key} label={key.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase())} value={String(value)} onChange={(next) => updateThemeToken('colors', key, next)} />
                  ))}
                  <div className="avio-native-custom-token">
                    <label className="avio-native-field">
                      <span>New colour token name</span>
                      <input value={customColorTokenName} onChange={(event) => setCustomColorTokenName(event.target.value)} placeholder="accent-hover" maxLength={40} />
                    </label>
                    <ColorControl label="New colour value" value={customColorTokenValue} onChange={setCustomColorTokenValue} />
                    <button type="button" onClick={addCustomColorToken} disabled={!customColorTokenName.trim()}>Add colour token</button>
                    <small className="avio-native-field-help">Custom colours become available in the Inspector's site-colour selector.</small>
                  </div>
                </div>
                <div className="avio-native-design-group">
                  <h3>Typography</h3>
                  <label className="avio-native-field"><span>Font pairing</span><select value={(theme.typography.heading ?? '') + '|' + (theme.typography.body ?? '')} onChange={(event) => {
                    const [heading, body] = event.target.value.split('|');
                    if (heading && body) { updateThemeToken('typography', 'heading', heading); updateThemeToken('typography', 'body', body); }
                  }}>
                    <option value="Inter, ui-sans-serif, system-ui, sans-serif|Inter, ui-sans-serif, system-ui, sans-serif">Inter · clean and balanced</option>
                    <option value="Manrope, ui-sans-serif, system-ui, sans-serif|Inter, ui-sans-serif, system-ui, sans-serif">Manrope + Inter · modern</option>
                    <option value="Space Grotesk, ui-sans-serif, system-ui, sans-serif|Inter, ui-sans-serif, system-ui, sans-serif">Space Grotesk + Inter · contemporary</option>
                    <option value="Playfair Display, Georgia, serif|Inter, ui-sans-serif, system-ui, sans-serif">Playfair Display + Inter · editorial</option>
                    <option value="DM Sans, ui-sans-serif, system-ui, sans-serif|DM Sans, ui-sans-serif, system-ui, sans-serif">DM Sans · approachable</option>
                  </select></label>
                  <label className="avio-native-field"><span>Heading font stack</span><input value={theme.typography.heading ?? ''} onChange={(event) => updateThemeToken('typography', 'heading', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Body font stack</span><input value={theme.typography.body ?? ''} onChange={(event) => updateThemeToken('typography', 'body', event.target.value)} /></label>
                  {Object.entries(theme.typography).filter(([key]) => !['heading', 'body'].includes(key)).map(([key, value]) => <label className="avio-native-field" key={key}><span>{key.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase())} font stack</span><input value={String(value)} onChange={(event) => updateThemeToken('typography', key, event.target.value)} /></label>)}
                  <div className="avio-native-custom-token">
                    <label className="avio-native-field"><span>New typography token name</span><input value={customTypographyTokenName} onChange={(event) => setCustomTypographyTokenName(event.target.value)} placeholder="display" maxLength={40} /></label>
                    <label className="avio-native-field"><span>Font stack</span><input value={customTypographyTokenValue} onChange={(event) => setCustomTypographyTokenValue(event.target.value)} placeholder="Font name, sans-serif" /></label>
                    <button type="button" onClick={addCustomTypographyToken} disabled={!customTypographyTokenName.trim()}>Add typography token</button>
                    <small className="avio-native-field-help">Custom font stacks become available in the Inspector's site-typography selector.</small>
                  </div>
                </div>
                <div className="avio-native-design-group">
                  <h3>Layout & spacing</h3>
                  <CssLengthControl label="Section spacing" value={String(theme.spacing.section ?? '')} onChange={(value) => updateThemeToken('spacing', 'section', value)} />
                  <CssLengthControl label="Default content width" value={String(theme.spacing.container ?? '')} onChange={(value) => updateThemeToken('spacing', 'container', value)} />
                  {Object.entries(theme.spacing).filter(([key]) => !['section', 'content', 'container'].includes(key)).map(([key, value]) => <CssLengthControl key={key} label={key.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase()) + ' spacing'} value={String(value)} onChange={(next) => updateThemeToken('spacing', key, next)} />)}
                  <div className="avio-native-custom-token">
                    <label className="avio-native-field"><span>New spacing token name</span><input value={customSpacingTokenName} onChange={(event) => setCustomSpacingTokenName(event.target.value)} placeholder="section-tight" maxLength={40} /></label>
                    <CssLengthControl label="Spacing value" value={customSpacingTokenValue} onChange={setCustomSpacingTokenValue} />
                    <button type="button" onClick={addCustomSpacingToken} disabled={!customSpacingTokenName.trim()}>Add spacing token</button>
                    <small className="avio-native-field-help">Custom spacing tokens become available in spacing controls.</small>
                  </div>
                  {Object.entries(theme.contentWidths ?? {}).map(([key, value]) => <CssLengthControl key={key} label={key[0].toUpperCase() + key.slice(1) + ' content width'} value={String(value)} onChange={(next) => updateThemeToken('contentWidths', key, next)} />)}
                </div>
                <div className="avio-native-design-group">
                  <h3>Background presets</h3>
                  {Object.entries(theme.backgrounds ?? {}).map(([key, value]) => <label className="avio-native-field" key={key}><span>{key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</span><input value={String(value)} onChange={(event) => updateThemeToken('backgrounds', key, event.target.value)} spellCheck={false} /></label>)}
                  <small className="avio-native-field-help">Use these site-wide tokens on sections and containers. Gradient values are supported.</small>
                </div>
                <div className="avio-native-design-group">
                  <h3>Glass & visual effects</h3>
                  {Object.entries(theme.effects ?? {}).map(([key, value]) => <label className="avio-native-field" key={key}><span>{key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</span><input value={String(value)} onChange={(event) => updateThemeToken('effects', key, event.target.value)} spellCheck={false} /></label>)}
                  <small className="avio-native-field-help">Frosted glass uses a translucent background together with a backdrop blur.</small>
                </div>
                <div className="avio-native-design-group">
                  <h3>Corner radius</h3>
                  {Object.entries(theme.radii ?? {}).map(([key, value]) => <CssLengthControl key={key} label={key[0].toUpperCase() + key.slice(1) + ' radius'} value={String(value)} onChange={(next) => updateThemeToken('radii', key, next)} />)}
                </div>
                <div className="avio-native-design-group">
                  <h3>Shadows</h3>
                  {Object.entries(theme.shadows ?? {}).map(([key, value]) => <label className="avio-native-field" key={key}><span>{key[0].toUpperCase() + key.slice(1) + ' shadow'}</span><input value={String(value)} onChange={(event) => updateThemeToken('shadows', key, event.target.value)} spellCheck={false} /></label>)}
                </div>
                <div className="avio-native-design-group">
                  <h3>Custom design variables</h3>
                  <p className="avio-native-field-help">Create reusable tokens for this website. They appear in matching Inspector token pickers.</p>
                  <div className="avio-native-custom-token-form">
                    <label className="avio-native-field">
                      <span>Variable type</span>
                      <select aria-label="New variable type" value={newThemeTokenGroup} onChange={(event) => { setNewThemeTokenGroup(event.target.value as ThemeTokenGroup); setNewThemeTokenError(''); }}>
                        {THEME_TOKEN_GROUPS.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
                      </select>
                    </label>
                    <label className="avio-native-field">
                      <span>Variable name</span>
                      <input aria-label="New variable name" value={newThemeTokenName} onChange={(event) => { setNewThemeTokenName(event.target.value); setNewThemeTokenError(''); }} maxLength={48} placeholder="Brand highlight" />
                    </label>
                    <label className="avio-native-field">
                      <span>Variable value</span>
                      <input aria-label="New variable value" value={newThemeTokenValue} onChange={(event) => { setNewThemeTokenValue(event.target.value); setNewThemeTokenError(''); }} maxLength={256} placeholder={newThemeTokenGroup === 'colors' ? '#e65a25' : newThemeTokenGroup === 'typography' ? 'Inter, sans-serif' : newThemeTokenGroup === 'shadows' ? '0 8px 24px rgba(0,0,0,.12)' : '24px'} spellCheck={false} />
                    </label>
                    <button type="button" className="avio-native-custom-token-add" onClick={addCustomThemeToken} disabled={!newThemeTokenName.trim() || !newThemeTokenValue.trim()}>Add variable</button>
                  </div>
                  {newThemeTokenError && <p className="avio-native-custom-token-error" role="alert">{newThemeTokenError}</p>}
                  <div className="avio-native-custom-token-list">
                    {customThemeTokens.length > 0 ? customThemeTokens.map((token) => (
                      <div className="avio-native-custom-token-row" key={token.group + ':' + token.key}>
                        <div className="avio-native-custom-token-name">
                          <strong>{token.key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())}</strong>
                          <small>{token.groupLabel}</small>
                        </div>
                        {token.group === 'colors'
                          ? <ColorControl label={'Value for ' + token.key} value={String(token.value)} onChange={(value) => updateThemeToken(token.group, token.key, value)} />
                          : <label className="avio-native-field"><span>Value</span><input aria-label={'Value for ' + token.key} value={String(token.value)} onChange={(event) => updateThemeToken(token.group, token.key, event.target.value)} spellCheck={false} /></label>}
                      </div>
                    )) : <p className="avio-native-field-help">No custom variables yet. Add one above to make it available across the site.</p>}
                  </div>
                  <small className="avio-native-field-help">Variables can be edited, but removal is withheld until site-wide usage tracking can protect references on every page.</small>
                </div>
                <div className="avio-native-design-group">
                  <h3>Custom design tokens</h3>
                  <p className="avio-native-panel-copy">Add extra corner-radius, shadow, background, glass-effect or content-width values. They will appear in the matching Inspector controls.</p>
                  <label className="avio-native-field">
                    <span>Token category</span>
                    <select aria-label="New design token category" value={customAdvancedTokenGroup} onChange={(event) => {
                      const next = event.target.value;
                      if (['radii', 'shadows', 'backgrounds', 'effects', 'contentWidths'].includes(next)) {
                        setCustomAdvancedTokenGroup(next as typeof customAdvancedTokenGroup);
                        setCustomAdvancedTokenValue(next === 'radii' || next === 'contentWidths' ? '16px' : next === 'shadows' ? '0 8px 24px rgba(0,0,0,.12)' : next === 'effects' ? 'blur(16px)' : 'linear-gradient(135deg, #172438, #2563eb)');
                      }
                    }}>
                      <option value="radii">Corner radius</option>
                      <option value="shadows">Shadow</option>
                      <option value="backgrounds">Background / gradient</option>
                      <option value="effects">Glass effect</option>
                      <option value="contentWidths">Content width</option>
                    </select>
                  </label>
                  <label className="avio-native-field"><span>New token name</span><input aria-label="New design token name" value={customAdvancedTokenName} onChange={(event) => setCustomAdvancedTokenName(event.target.value)} placeholder="card-soft" maxLength={40} /></label>
                  <label className="avio-native-field"><span>Token value</span><input aria-label="New design token value" value={customAdvancedTokenValue} onChange={(event) => setCustomAdvancedTokenValue(event.target.value)} spellCheck={false} /></label>
                  <button type="button" onClick={addCustomAdvancedToken} disabled={!customAdvancedTokenName.trim()}>Add custom token</button>
                  <small className="avio-native-field-help">Unsafe values and duplicate names are rejected before they can become site CSS variables.</small>
                </div>

                </>
              ) : (
                <div className="avio-native-coming-soon">
                  <strong>Global design tokens are waiting for the AVIO Website Builder schema extension</strong>
                  <p>These controls remain safely disabled until the private site-management schema is installed and verified.</p>
                </div>
              )
            )}
            {activePanel === 'settings' && (
              <>
                {siteManifestEnabled ? (
                  <>
                    <p className="avio-native-panel-copy">Manage site-wide SEO defaults, language, browser icon and domain metadata.</p>
                    <label className="avio-native-field">
                      <span>Site description</span>
                      <textarea
                        rows={3}
                        maxLength={320}
                        placeholder="Default description for pages without their own SEO summary"
                        value={String(siteManifest.settings.description ?? '')}
                        onChange={(event) => updateSiteSetting('description', event.target.value)}
                      />
                    </label>
                    <label className="avio-native-field">
                      <span>Language tag</span>
                      <input
                        placeholder="en or en-ZA"
                        value={String(siteManifest.settings.language ?? '')}
                        onChange={(event) => updateSiteSetting('language', event.target.value)}
                      />
                    </label>
                    <label className="avio-native-field">
                      <span>Favicon HTTPS URL</span>
                      <input
                        type="url"
                        placeholder="https://example.com/favicon.ico"
                        value={String(siteManifest.settings.faviconUrl ?? '')}
                        onChange={(event) => updateSiteSetting('faviconUrl', event.target.value)}
                      />
                    </label>
                    <label className="avio-native-field">
                      <span>Social preview image HTTPS URL</span>
                      <input
                        type="url"
                        placeholder="https://example.com/social-preview.jpg"
                        value={String(siteManifest.settings.socialImageUrl ?? '')}
                        onChange={(event) => updateSiteSetting('socialImageUrl', event.target.value)}
                      />
                    </label>
                    <label className="avio-native-field">
                      <span>Website domain</span>
                      <input
                        placeholder="example.com or https://example.com"
                        value={String(siteManifest.settings.domain ?? '')}
                        onChange={(event) => updateSiteSetting('domain', event.target.value)}
                      />
                    </label>
                    {siteSettingsIssues.length > 0 && (
                      <div className="avio-native-history-warning" role="alert">
                        {siteSettingsIssues.map((item) => item.message).join(' ')}
                      </div>
                    )}
                    <p className="avio-native-site-settings-note">
                      Saving a domain here updates site metadata and SEO tags only. It does not register a domain, configure DNS, provision SSL, or publish your website.
                    </p>
                  </>
                ) : (
                  <div className="avio-native-coming-soon">
                    <strong>Site settings are waiting for the AVIO Website Builder schema extension</strong>
                    <p>These controls remain safely disabled until the private site-management schema is installed and verified.</p>
                  </div>
                )}
                {(onArchiveSite || onDeleteSite) && (
                  <div className="avio-native-design-group">
                    <h3>Website lifecycle</h3>
                    <p className="avio-native-panel-copy">
                      Status: <strong>{siteStatus === 'published' ? 'Published' : siteStatus === 'archived' ? 'Archived' : 'Draft'}</strong>. Archiving preserves release and deployment history and locks editing until restored.
                    </p>
                    <div className="avio-native-lifecycle-actions">
                      {onArchiveSite && (
                        <button
                          type="button"
                          className="avio-native-lifecycle-btn"
                          onClick={() => void onArchiveSite()}
                          disabled={saving}
                        >
                          Archive website
                        </button>
                      )}
                      {onDeleteSite && (
                        <button
                          type="button"
                          className="avio-native-lifecycle-btn avio-native-lifecycle-btn--danger"
                          onClick={() => void onDeleteSite()}
                          disabled={saving}
                        >
                          Delete empty draft
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}

          </div>
        </aside>
        <main className="avio-native-main">
          <div className={`avio-native-canvas-scroll avio-native-canvas-scroll--${viewport}`}>
            <div className="avio-native-canvas-frame" style={{ width: viewportWidth, transform: `scale(${zoom})`, transformOrigin: 'top center' }}>
              {globalPartEditingKind ? <AvioPageRenderer document={document} theme={theme} wireframe={wireframeMode} interactive selectedNodeId={selectedId} protectedNodeIds={[siteManifest.globalParts[globalPartEditingKind]?.rootId ?? '']} onSelectNode={(nodeId) => { setSelectedId(nodeId); setInspectorOpen(true); setPanelOpen(false); setMoreMenuOpen(false); }} onDeleteNode={removeNode} onDuplicateNode={duplicateNode} onMoveNodeBy={moveNodeBy} onResizeColumn={resizeColumnPair} onSpacingChange={(nodeId, property, value) => updateNodeStyle(nodeId, property, value)} onResizeGrid={resizeGridTracks} onInsertRowAt={openLayoutPicker} onInlineEdit={beginInlineEdit} editing={inlineEdit} onInlineEditChange={changeInlineEdit} onInlineEditCommit={commitInlineEdit} onInlineEditCancel={cancelInlineEdit} onMoveNode={handleMoveNode} onRequestAdd={openAddPanelForNode} onInsertComponent={handleInsertComponent} externalDragType={draggingComponentType} resolveAsset={(assetId) => assetLibrary.find((asset) => asset.id === assetId)?.url ?? resolveAsset?.(assetId)} /> : <AvioSiteRenderer page={document} site={siteManifest} wireframe={wireframeMode} interactive selectedNodeId={selectedId} onSelectNode={(nodeId, globalKind) => { if (globalKind) { enterGlobalPartEdit(globalKind); return; } setSelectedId(nodeId); setInspectorOpen(true); setPanelOpen(false); setMoreMenuOpen(false); }} onDeleteNode={removeNode} onDuplicateNode={duplicateNode} onMoveNodeBy={moveNodeBy} onResizeColumn={resizeColumnPair} onResizeGrid={resizeGridTracks} onSpacingChange={(nodeId, property, value) => updateNodeStyle(nodeId, property, value)} onInsertSectionAt={openSectionPicker} onInsertRowAt={openLayoutPicker} onInlineEdit={beginInlineEdit} editing={inlineEdit} onInlineEditChange={changeInlineEdit} onInlineEditCommit={commitInlineEdit} onInlineEditCancel={cancelInlineEdit} onMoveNode={handleMoveNode} onRequestAdd={openAddPanelForNode} onInsertComponent={handleInsertComponent} externalDragType={draggingComponentType} resolveAsset={(assetId) => assetLibrary.find((asset) => asset.id === assetId)?.url ?? resolveAsset?.(assetId)} />}
            </div>
          </div>
        </main>
        <aside className={`avio-native-inspector ${inspectorOpen ? "is-open" : ""}`}>
          <div className="avio-native-panel-heading"><span>INSPECTOR</span><h2>{selectedDefinition?.label ?? 'Page settings'}</h2><button type="button" className="avio-native-panel-close" onClick={() => setInspectorOpen(false)} aria-label="Close inspector">×</button></div>
          {selectedNode ? (
            <>
              <nav className="avio-native-inspector-tabs" role="tablist" aria-label="Element settings">
                {([
                  ['content', 'Content'],
                  ['layout', 'Layout'],
                  ['style', 'Style'],
                  ['advanced', 'Advanced'],
                ] as const).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={inspectorTab === tab}
                    className={inspectorTab === tab ? 'is-active' : ''}
                    onClick={() => setInspectorTab(tab)}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              <div className="avio-native-inspector-actions">
                <button type="button" onClick={() => moveSelected(-1)} disabled={selectedNode.id === document.rootNodeId || selectedNodeEffectivelyLocked || selectedSiblingContext.index <= 0} title="Move up (Alt+ArrowUp)" aria-label="Move selected element up">Move up</button>
                <button type="button" onClick={() => moveSelected(1)} disabled={selectedNode.id === document.rootNodeId || selectedNodeEffectivelyLocked || selectedSiblingContext.index < 0 || selectedSiblingContext.index >= selectedSiblingContext.count - 1} title="Move down (Alt+ArrowDown)" aria-label="Move selected element down">Move down</button>
              </div>
              {moveTargetOptions.length > 0 && (
                <label className="avio-native-field">
                  <span>Move into</span>
                  <select aria-label="Move selected element into a container" defaultValue="" onChange={(event) => { moveSelectedTo(event.target.value); event.target.value = ''; }} disabled={selectedNodeEffectivelyLocked}>
                    <option value="">Choose a container…</option>
                    {moveTargetOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
              )}
              <div className="avio-native-inspector-actions">
                <button type="button" onClick={copySelected} disabled={selectedNode.id === document.rootNodeId || selectedNodeIsProtectedGlobalRoot || selectedNode.meta?.locked} aria-label="Copy selected element" title="Copy (Ctrl+C)">Copy</button>
                <button type="button" onClick={pasteCopied} disabled={!hasClipboard || selectedNode.meta?.locked} aria-label="Paste copied element" title="Paste (Ctrl+V)">Paste</button>
                <button type="button" onClick={duplicateSelected} disabled={selectedNode.id === document.rootNodeId || selectedNodeIsProtectedGlobalRoot || selectedNode.meta?.locked} title="Duplicate (Ctrl+D)">Duplicate</button>
                <button type="button" onClick={removeSelected} disabled={selectedNode.id === document.rootNodeId || selectedNodeIsProtectedGlobalRoot || selectedNode.meta?.locked} title="Delete">Delete</button>
              </div>
              <div className="avio-native-inspector-actions avio-native-inspector-style-actions">
                <button type="button" onClick={copySelectedStyles} disabled={selectedNode.meta?.locked} title="Copy all responsive styles">Copy styles</button>
                <button type="button" onClick={pasteSelectedStyles} disabled={!hasStyleClipboard || selectedNode.meta?.locked} title="Paste all responsive styles">Paste styles</button>
              </div>
              <label className="avio-native-field"><span>Layer name</span><input value={selectedNode.meta?.label ?? ''} onChange={(event) => commit({ type: 'set-meta', nodeId: selectedNode.id, patch: { label: event.target.value } }, 'Rename layer', selectedNode.id + ':meta:label')} /></label>
              {inspectorTab === 'content' && (
              <>
{selectedNode.type === 'Column' && (
                <section className="avio-native-column-content-actions" aria-label="Add content to this column">
                  <strong>Add content to this column</strong>
                  <p className="avio-native-field-help">Start with a block. It will be placed inside this column.</p>
                  <div className="avio-native-inspector-actions">
                    {[
                      ['Heading', 'Add heading to this column'],
                      ['RichText', 'Add text to this column'],
                      ['Button', 'Add button to this column'],
                      ['Image', 'Add image to this column'],
                    ].map(([type, label]) => (
                      <button key={type} type="button" aria-label={label} disabled={saving || Boolean(selectedNode.meta?.locked)}
                        onClick={() => handleInsertComponent(type, selectedNode.id, 'inside')}>
                        ＋ {type === 'RichText' ? 'Text' : type}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="avio-native-add-layout-button" disabled={saving || Boolean(selectedNode.meta?.locked)}
                    onClick={() => openAddPanelForNode(selectedNode.id)}>
                    Browse all content blocks
                  </button>
                </section>
              )}
{(selectedNode.type === 'Section' || selectedNode.type === 'Container') && (
                <label className="avio-native-field"><span>HTML anchor ID</span><input aria-label="HTML anchor ID" value={String(selectedNode.props.anchorId ?? '')} onChange={(event) => updateProp('anchorId', event.target.value)} placeholder="contact" maxLength={64} /></label>
              )}
              {(selectedNode.type === 'Navigation' || selectedNode.type === 'Footer') && globalPartEditingKind && (
                <button
                  type="button"
                  className="avio-native-add-layout-button"
                  onClick={() => openSectionPicker(selectedNode.slots.content?.length ?? 0)}
                  disabled={saving}
                >
                  ＋ Add section or layout
                </button>
              )}
              {selectedNode.type === 'NavigationLink' && (
                <>
                  <label className="avio-native-field"><span>Link label</span><input value={String(selectedNode.props.label ?? '')} onChange={(event) => updateProp('label', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Destination</span><input value={String(selectedNode.props.url ?? '')} onChange={(event) => updateProp('url', event.target.value)} placeholder="/page, #section, https://" /></label>
                  <label className="avio-native-field"><span>Open link</span><select value={String(selectedNode.props.target ?? '_self')} onChange={(event) => updateProp('target', event.target.value)}><option value="_self">In this tab</option><option value="_blank">New tab</option></select></label>
                </>
              )}
              {selectedNode.type === 'Icon' && (
                <section className="avio-native-inspector-section" aria-label="Icon settings">
                  <h3>Icon</h3>
                  <label className="avio-native-field">
                    <span>Choose icon</span>
                    <select value={String(selectedNode.props.name ?? 'sparkles')} onChange={(event) => updateProp('name', event.target.value)}>
                      {(['business', 'communication', 'creative', 'interface', 'social'] as const).map((category) => (
                        <optgroup key={category} label={category[0].toUpperCase() + category.slice(1)}>
                          {AVIO_ICON_LIBRARY.filter((item) => item.category === category).map((item) => <option key={item.name} value={item.name}>{item.label}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  </label>
                  <NumericRangeControl label="Icon size (px)" min={8} max={128} value={Number(selectedNode.props.size ?? 28)} onChange={(value) => updateProp('size', value)} />
                  <NumericRangeControl label="Stroke width" min={1} max={4} step={0.25} value={Number(selectedNode.props.strokeWidth ?? 2)} onChange={(value) => updateProp('strokeWidth', value)} />
                  <ColorControl label="Icon colour" value={String(selectedNode.props.color ?? '#2563eb')} onChange={(value) => updateProp('color', value)} />
                  <label className="avio-native-field"><span>Accessible label (optional)</span><input value={String(selectedNode.props.ariaLabel ?? '')} onChange={(event) => updateProp('ariaLabel', event.target.value)} placeholder="e.g. Email us" maxLength={120} /></label>
                </section>
              )}
              {selectedNode.type === 'Navigation' && <small className="avio-native-field-help">Add and edit the logo, navigation links and call-to-action as separate canvas elements.</small>}
              {selectedNode.type === 'Footer' && <small className="avio-native-field-help">Build every footer column, link, logo and action from editable canvas elements.</small>}
              {selectedNode.type === 'PageRoot' && !globalPartEditingKind && (
                <>
                  <label className="avio-native-field"><span>SEO title</span><input value={String(document.settings?.title ?? pageTitle)} onChange={(event) => updatePageSetting('title', event.target.value)} /></label>
                  <label className="avio-native-field"><span>SEO description</span><textarea value={String(document.settings?.seoDescription ?? '')} onChange={(event) => updatePageSetting('seoDescription', event.target.value)} rows={3} /></label>
                  <ColorControl label="Link colour" value={String(document.settings?.linkColor ?? '')} onChange={(value) => updatePageSetting('linkColor', value)} />
                  <label className="avio-native-lock"><input type="checkbox" checked={Boolean(document.settings?.noIndex)} onChange={(event) => updatePageSetting('noIndex', event.target.checked)} />Hide from search engines (noindex)</label>
                </>
              )}
              {selectedNode.type === 'Heading' && <label className="avio-native-field"><span>Heading text</span><textarea value={String(selectedNode.props.text ?? '')} onChange={(event) => updateProp('text', event.target.value)} rows={3} /></label>}
              {selectedNode.type === 'RichText' && <label className="avio-native-field"><span>Text content</span><textarea value={String(selectedNode.props.content ?? '')} onChange={(event) => updateProp('content', event.target.value)} rows={5} /></label>}
              {selectedNode.type === 'Heading' && (
                <>
                  <label className="avio-native-field"><span>Heading level</span><select value={String(selectedNode.props.level ?? 'h2')} onChange={(event) => updateProp('level', event.target.value)}>{['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((value) => <option key={value} value={value}>{value.toUpperCase()}</option>)}</select></label>
                </>
              )}
              {selectedNode.type === 'Progress' && (
                <>
                  <label className="avio-native-field"><span>Progress label</span><input value={String(selectedNode.props.label ?? 'Progress')} onChange={(event) => updateProp('label', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Progress value (%)</span><input type="number" min="0" max="100" value={String(selectedNode.props.value ?? 0)} onChange={(event) => updateProp('value', Number(event.target.value))} /></label>
                </>
              )}
              {selectedNode.type === 'VideoEmbed' && (
                <>
                  <label className="avio-native-field"><span>Video title</span><input value={String(selectedNode.props.title ?? 'Video')} onChange={(event) => updateProp('title', event.target.value)} /></label>
                  <label className="avio-native-field"><span>YouTube or Vimeo embed URL</span><input type="url" value={String(selectedNode.props.url ?? '')} onChange={(event) => updateProp('url', event.target.value)} /></label>
                </>
              )}
              {selectedNode.type === 'MapEmbed' && (
                <>
                  <label className="avio-native-field"><span>Map title</span><input value={String(selectedNode.props.title ?? 'Map')} onChange={(event) => updateProp('title', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Google Maps embed URL</span><input type="url" value={String(selectedNode.props.embedUrl ?? '')} onChange={(event) => updateProp('embedUrl', event.target.value)} /></label>
                  <NumericRangeControl label="Map height (px)" min={180} max={800} value={Number(selectedNode.props.height ?? 360)} onChange={(value) => updateProp('height', value)} />
                </>
              )}
              {selectedNode.type === 'CallToAction' && (
                <>
                  <label className="avio-native-field"><span>Heading</span><input value={String(selectedNode.props.title ?? '')} onChange={(event) => updateProp('title', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Description</span><textarea rows={3} value={String(selectedNode.props.description ?? '')} onChange={(event) => updateProp('description', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Button label</span><input value={String(selectedNode.props.buttonLabel ?? '')} onChange={(event) => updateProp('buttonLabel', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Button destination</span><input value={String(selectedNode.props.buttonUrl ?? '')} onChange={(event) => updateProp('buttonUrl', event.target.value)} placeholder="/page, #section, mailto:, tel:, https://" /></label>
                </>
              )}
              {selectedNode.type === 'Accordion' && (
                <>
                  <label className="avio-native-field"><span>Open one at a time</span><select value={String(selectedNode.props.singleOpen ?? false)} onChange={(event) => updateProp('singleOpen', event.target.value === 'true')}><option value="false">Allow multiple open</option><option value="true">Only one open</option></select></label>
                  {Array.isArray(selectedNode.props.items) && (selectedNode.props.items as Array<{title: string; body: string}>).map((item, index, items) => (
                    <div className="avio-native-accordion-editor-item" key={index}>
                      <label className="avio-native-field"><span>Question {index + 1}</span><input value={item.title ?? ''} onChange={(event) => updateProp('items', items.map((entry, itemIndex) => itemIndex === index ? { ...entry, title: event.target.value } : entry))} /></label>
                      <label className="avio-native-field"><span>Answer</span><textarea rows={3} value={item.body ?? ''} onChange={(event) => updateProp('items', items.map((entry, itemIndex) => itemIndex === index ? { ...entry, body: event.target.value } : entry))} /></label>
                      <button type="button" className="avio-native-reset-style" onClick={() => updateProp('items', items.filter((_, itemIndex) => itemIndex !== index))}>Remove question</button>
                    </div>
                  ))}
                  <button type="button" className="avio-native-site-part" onClick={() => updateProp('items', [...(Array.isArray(selectedNode.props.items) ? selectedNode.props.items as Array<{title: string; body: string}> : []), { title: 'New question', body: 'Add an answer.' }])}>＋ Add question</button>
                </>
              )}
              {selectedNode.type === 'PricingTable' && (
                <>
                  <label className="avio-native-field"><span>Plan name</span><input value={String(selectedNode.props.title ?? '')} onChange={(event) => updateProp('title', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Price</span><input value={String(selectedNode.props.price ?? '')} onChange={(event) => updateProp('price', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Billing period</span><input value={String(selectedNode.props.billingPeriod ?? '')} onChange={(event) => updateProp('billingPeriod', event.target.value)} placeholder="per month, once-off, per year" /></label>
                  <label className="avio-native-field"><span>Description</span><textarea rows={2} value={String(selectedNode.props.description ?? '')} onChange={(event) => updateProp('description', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Features (one per line)</span><textarea rows={5} value={Array.isArray(selectedNode.props.features) ? (selectedNode.props.features as string[]).join('\n') : ''} onChange={(event) => updateProp('features', event.target.value.split('\n').slice(0, 20))} /></label>
                  <label className="avio-native-field"><span>Button label</span><input value={String(selectedNode.props.buttonLabel ?? '')} onChange={(event) => updateProp('buttonLabel', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Button destination</span><input value={String(selectedNode.props.buttonUrl ?? '')} onChange={(event) => updateProp('buttonUrl', event.target.value)} placeholder="/page, #section, mailto:, tel:, https://" /></label>
                  <label className="avio-native-field"><span>Featured plan</span><select value={String(selectedNode.props.featured ?? false)} onChange={(event) => updateProp('featured', event.target.value === 'true')}><option value="false">No</option><option value="true">Yes</option></select></label>
                  {selectedNode.props.featured === true && <label className="avio-native-field"><span>Badge text</span><input value={String(selectedNode.props.badgeText ?? 'Popular')} onChange={(event) => updateProp('badgeText', event.target.value)} /></label>}
                </>
              )}
              {selectedNode.type === 'Gallery' && (
                <>
                  <button type="button" className="avio-native-site-part" onClick={() => { setActivePanel('assets'); setPanelOpen(true); setInspectorOpen(false); setDesktopPanelCollapsed(false); }}>＋ Add images from media library</button>
                  <label className="avio-native-field"><span>Columns</span><select value={String(selectedNode.props.columns ?? 3)} onChange={(event) => updateProp('columns', Number(event.target.value))}><option value="2">2 columns</option><option value="3">3 columns</option><option value="4">4 columns</option></select></label>
                  <NumericRangeControl label="Image gap (px)" min={0} max={48} value={Number(selectedNode.props.gap ?? 16)} onChange={(value) => updateProp('gap', value)} />
                  <label className="avio-native-field"><span>Image ratio</span><select value={String(selectedNode.props.aspectRatio ?? '4/3')} onChange={(event) => updateProp('aspectRatio', event.target.value)}><option value="auto">Original ratio</option><option value="1/1">Square</option><option value="4/3">4:3</option><option value="16/9">16:9</option></select></label>
                  {Array.isArray(selectedNode.props.images) && (selectedNode.props.images as Array<{assetId: string; alt: string; caption: string}>).map((item, index, items) => (
                    <div className="avio-native-gallery-editor-item" key={item.assetId}>
                      <span>{assetLibrary.find((asset) => asset.id === item.assetId)?.fileName ?? 'Gallery image ' + (index + 1)}</span>
                      <label className="avio-native-field"><span>Alternative text</span><input value={item.alt ?? ''} onChange={(event) => updateProp('images', items.map((image, imageIndex) => imageIndex === index ? { ...image, alt: event.target.value } : image))} /></label>
                      <label className="avio-native-field"><span>Caption</span><input value={item.caption ?? ''} onChange={(event) => updateProp('images', items.map((image, imageIndex) => imageIndex === index ? { ...image, caption: event.target.value } : image))} /></label>
                      <button type="button" className="avio-native-reset-style" onClick={() => updateProp('images', items.filter((_, imageIndex) => imageIndex !== index))}>Remove image</button>
                    </div>
                  ))}
                </>
              )}
              {selectedNode.type === 'Testimonial' && (
                <>
                  <label className="avio-native-field"><span>Customer quote</span><textarea rows={5} value={String(selectedNode.props.quote ?? '')} onChange={(event) => updateProp('quote', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Customer name</span><input value={String(selectedNode.props.author ?? '')} onChange={(event) => updateProp('author', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Role</span><input value={String(selectedNode.props.role ?? '')} onChange={(event) => updateProp('role', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Company</span><input value={String(selectedNode.props.company ?? '')} onChange={(event) => updateProp('company', event.target.value)} /></label>
                </>
              )}
              {selectedNode.type === 'Button' && (
                <>
                  <label className="avio-native-field"><span>Button label</span><input value={String(selectedNode.props.label ?? '')} onChange={(event) => updateProp('label', event.target.value)} /></label>
                  <label className="avio-native-field"><span>Destination</span><input aria-label="Button destination" value={String(selectedNode.props.url ?? '')} onChange={(event) => updateProp('url', event.target.value)} placeholder="/page, #section, mailto:, tel:, https://" /><small className="avio-native-field-help">Use /page, #section, mailto:name@example.com, tel:+27123456789 or a full https:// URL.</small></label>
                </>
              )}
              {selectedNode.type === 'Image' && (
                <>
                  <button type="button" className="avio-native-site-part" onClick={() => { setActivePanel('assets'); setPanelOpen(true); setInspectorOpen(false); setDesktopPanelCollapsed(false); }}>Choose from media library</button>
                  <label className="avio-native-field"><span>Image URL</span><input value={String(selectedNode.props.src ?? '')} onChange={(event) => updateProp('src', event.target.value)} placeholder="Choose media or paste an image URL" /></label>
                  <label className="avio-native-field"><span>Alternative text</span><input value={String(selectedNode.props.alt ?? '')} onChange={(event) => updateProp('alt', event.target.value)} placeholder="Describe the image for screen readers" /><small className="avio-native-field-help">Describe the image's purpose. Leave blank only when the image is decorative.</small></label>
                  <label className="avio-native-field"><span>Caption</span><input value={String(selectedNode.props.caption ?? '')} onChange={(event) => updateProp('caption', event.target.value)} placeholder="Optional caption shown below the image" /></label>
                  <label className="avio-native-field"><span>Image link</span><input value={String(selectedNode.props.linkUrl ?? '')} onChange={(event) => updateProp('linkUrl', event.target.value)} placeholder="/, /about, https://" /></label>
                  <label className="avio-native-field"><span>Open image link</span><select value={String(selectedNode.props.target ?? '_self')} onChange={(event) => updateProp('target', event.target.value)}><option value="_self">In this tab</option><option value="_blank">In a new tab</option></select></label>
                </>
              )}
                            </>
              )}
              {inspectorTab === 'layout' && (
                <div className="avio-native-inspector-tab-content">
                  <p className="avio-native-panel-copy">Control how this element is sized and how its children are arranged. Values apply to the selected device.</p>
                  {['Section', 'Container', 'Column', 'Row'].includes(selectedNode.type) && (
                    <InspectorChoiceGroup
                      label="Layout mode"
                      value={String(selectedStyle.display ?? 'block')}
                      options={[
                        { value: 'block', label: 'Stacked', shortLabel: 'Block' },
                        { value: 'flex', label: 'Flex layout', shortLabel: 'Flex' },
                        { value: 'grid', label: 'Grid layout', shortLabel: 'Grid' },
                      ]}
                      onChange={(value) => updateStyleProperties({
                        display: value,
                        ...(value === 'grid' && !selectedStyle.gridTemplateColumns ? { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } : {}),
                      })}
                      columns={3}
                    />
                  )}
                  {selectedParentSupportsOrder && (
                    <div className="avio-native-inspector-section">
                      <h3>Order in parent</h3>
                      <small className="avio-native-field-help">Lower numbers appear first inside Flex or Grid layouts. This setting is saved separately for each device.</small>
                      <NumericRangeControl
                        label="Order"
                        min={-10}
                        max={10}
                        value={Math.min(10, Math.max(-10, Number.parseInt(String(selectedStyle.order ?? '0'), 10) || 0))}
                        onChange={(value) => updateStyle('order', String(value))}
                      />
                      {activeBreakpoint !== 'base' && (selectedNode.styles[activeBreakpoint]?.order !== undefined
                        ? <button type="button" className="avio-native-reset-style" onClick={() => resetStyle('order')} aria-label="Reset Order to inherited">Reset</button>
                        : <span className="avio-native-inherited-style">Inherited from {activeBreakpoint === 'mobile' && selectedNode.styles.tablet?.order !== undefined ? 'Tablet' : 'Desktop'}</span>)}
                    </div>
                  )}
                  {(selectedNode.type === 'Row' || selectedNode.type === 'Stack' || selectedNode.type === 'Flex' || ['Section', 'Container', 'Column'].includes(selectedNode.type) && selectedStyle.display === 'flex') && (
                    <>
                      <InspectorChoiceGroup
                        label="Direction"
                        value={String(selectedStyle.flexDirection ?? (selectedNode.type === 'Stack' ? 'column' : 'row'))}
                        options={[
                          { value: 'row', label: 'Horizontal', shortLabel: '↔' },
                          { value: 'column', label: 'Vertical', shortLabel: '↕' },
                          { value: 'row-reverse', label: 'Horizontal reverse', shortLabel: '⇄' },
                          { value: 'column-reverse', label: 'Vertical reverse', shortLabel: '⇅' },
                        ]}
                        onChange={(value) => updateStyle('flexDirection', value)}
                        columns={4}
                      />
                      <InspectorChoiceGroup
                        label="Align items"
                        value={String(selectedStyle.alignItems ?? (selectedNode.props.align === 'center' ? 'center' : selectedNode.props.align === 'end' ? 'flex-end' : selectedNode.props.align === 'start' ? 'flex-start' : 'stretch'))}
                        options={[
                          { value: 'flex-start', label: 'Start', shortLabel: 'Start' },
                          { value: 'center', label: 'Centre', shortLabel: 'Centre' },
                          { value: 'flex-end', label: 'End', shortLabel: 'End' },
                          { value: 'stretch', label: 'Stretch', shortLabel: 'Stretch' },
                          { value: 'baseline', label: 'Baseline', shortLabel: 'Base' },
                        ]}
                        onChange={(value) => updateStyle('alignItems', value)}
                      />
                      <InspectorChoiceGroup
                        label="Justify content"
                        value={String(selectedStyle.justifyContent ?? (selectedNode.props.justify === 'between' ? 'space-between' : selectedNode.props.justify === 'around' ? 'space-around' : selectedNode.props.justify === 'center' ? 'center' : selectedNode.props.justify === 'end' ? 'flex-end' : 'flex-start'))}
                        options={[
                          { value: 'flex-start', label: 'Start', shortLabel: 'Start' },
                          { value: 'center', label: 'Centre', shortLabel: 'Centre' },
                          { value: 'flex-end', label: 'End', shortLabel: 'End' },
                          { value: 'space-between', label: 'Space between', shortLabel: 'Between' },
                          { value: 'space-around', label: 'Space around', shortLabel: 'Around' },
                          { value: 'space-evenly', label: 'Space evenly', shortLabel: 'Evenly' },
                        ]}
                        onChange={(value) => updateStyle('justifyContent', value)}
                        columns={3}
                      />
                      <CssLengthControl label="Gap between items" value={String(selectedStyle.gap ?? selectedNode.props.gap ?? '16px')} onChange={(value) => updateStyle('gap', value)} />
                      <InspectorChoiceGroup
                        label="Wrapping"
                        value={String(selectedStyle.flexWrap ?? (selectedNode.props.wrap === false ? 'nowrap' : 'wrap'))}
                        options={[
                          { value: 'nowrap', label: 'No wrap', shortLabel: 'No wrap' },
                          { value: 'wrap', label: 'Wrap', shortLabel: 'Wrap' },
                          { value: 'wrap-reverse', label: 'Reverse wrap', shortLabel: 'Reverse' },
                        ]}
                        onChange={(value) => updateStyle('flexWrap', value)}
                        columns={3}
                      />
                    </>
                  )}
                  {(selectedNode.type === 'Grid' || (['Section', 'Container', 'Column', 'Row'].includes(selectedNode.type) && selectedStyle.display === 'grid')) && (
                    <>
                      {selectedNode.type === 'Grid' ? (
                        <label className="avio-native-field">
                          <span>Grid columns</span>
                          <select value={String(selectedNode.props.columns ?? 3)} onChange={(event) => updateProp('columns', Number(event.target.value))}>
                            {[1, 2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value} columns</option>)}
                          </select>
                        </label>
                      ) : (
                        <InspectorChoiceGroup
                          label="Grid columns"
                          value={String(selectedStyle.gridTemplateColumns ?? 'repeat(2, minmax(0, 1fr))')}
                          options={[
                            { value: 'repeat(1, minmax(0, 1fr))', label: 'One column', shortLabel: '1' },
                            { value: 'repeat(2, minmax(0, 1fr))', label: 'Two columns', shortLabel: '2' },
                            { value: 'repeat(3, minmax(0, 1fr))', label: 'Three columns', shortLabel: '3' },
                            { value: 'repeat(4, minmax(0, 1fr))', label: 'Four columns', shortLabel: '4' },
                          ]}
                          onChange={(value) => updateStyle('gridTemplateColumns', value)}
                          columns={4}
                        />
                      )}
                      <CssLengthControl label="Grid gap" value={String(selectedStyle.gap ?? selectedNode.props.gap ?? '24px')} onChange={(value) => updateStyle('gap', value)} />
                      <label className="avio-native-field">
                        <span>Custom grid tracks</span>
                        <input value={String(selectedStyle.gridTemplateColumns ?? '')} placeholder="repeat(3, minmax(0, 1fr))" onChange={(event) => updateStyle('gridTemplateColumns', event.target.value)} />
                      </label>
                      <small className="avio-native-field-help">Use the column count for common layouts or customise grid tracks for more precise arrangements.</small>
                      <InspectorChoiceGroup
                        label="Align grid items"
                        value={String(selectedStyle.alignItems ?? 'stretch')}
                        options={[
                          { value: 'start', label: 'Start', shortLabel: 'Start' },
                          { value: 'center', label: 'Centre', shortLabel: 'Centre' },
                          { value: 'end', label: 'End', shortLabel: 'End' },
                          { value: 'stretch', label: 'Stretch', shortLabel: 'Stretch' },
                        ]}
                        onChange={(value) => updateStyle('alignItems', value)}
                        columns={4}
                      />
                      <InspectorChoiceGroup
                        label="Distribute grid content"
                        value={String(selectedStyle.justifyContent ?? 'start')}
                        options={[
                          { value: 'start', label: 'Start', shortLabel: 'Start' },
                          { value: 'center', label: 'Centre', shortLabel: 'Centre' },
                          { value: 'end', label: 'End', shortLabel: 'End' },
                          { value: 'space-between', label: 'Between', shortLabel: 'Between' },
                          { value: 'space-around', label: 'Around', shortLabel: 'Around' },
                          { value: 'space-evenly', label: 'Evenly', shortLabel: 'Evenly' },
                        ]}
                        onChange={(value) => updateStyle('justifyContent', value)}
                        columns={3}
                      />
                    </>
                  )}
                  {selectedNode.type === 'Row' && (
                    <button type="button" className="avio-native-add-layout-button" onClick={addColumnToRow}>＋ Add column</button>
                  )}
                  {selectedNode.type === 'Spacer' && <NumericRangeControl label="Spacer size (px)" min={0} max={600} value={Number(selectedNode.props.size ?? 32)} onChange={(value) => updateProp('size', value)} />}
                  {selectedNode.type === 'Grid' && <small className="avio-native-field-help">The grid automatically adapts its tracks at smaller breakpoints. Use the device selector to set a different column count or track definition.</small>}
                  {(selectedNode.type === 'Navigation' || selectedNode.type === 'Footer') && (
                    <label className="avio-native-field">
                      <span>Layout</span>
                      <select value={String(selectedNode.props.layout ?? (selectedNode.type === 'Navigation' ? 'split' : 'columns'))} onChange={(event) => updateProp('layout', event.target.value)}>
                        {(selectedNode.type === 'Navigation' ? ['split', 'centered', 'minimal', 'pill'] : ['columns', 'minimal', 'split', 'centered']).map((value) => <option key={value} value={value}>{value.charAt(0).toUpperCase() + value.slice(1)}</option>)}
                      </select>
                    </label>
                  )}
                  {selectedNode.type === 'Navigation' && <label className="avio-native-lock"><input type="checkbox" checked={Boolean(selectedNode.props.sticky)} onChange={(event) => updateProp('sticky', event.target.checked)} />Keep header visible while scrolling</label>}
                  {selectedNode.type === 'Column' && (
                    <>
                      <CssLengthControl label="Column width" value={String(selectedStyle.width ?? selectedNode.props.width ?? '')} placeholder="Auto, 50%, 33.333%" onChange={(value) => updateStyle('width', value)} />
                      <small className="avio-native-field-help">Set a custom width or leave it empty to share available space equally. Columns stack on mobile unless you set a mobile override.</small>
                    </>
                  )}
                  {selectedNode.type === 'Section' && (
                    <>
                      <CssLengthControl label="Content width" value={String(selectedNode.props.contentWidth ?? '1200px')} onChange={(value) => updateProp('contentWidth', value)} />
                      <ThemeTokenControl label="Use site content width" value={String(selectedNode.props.contentWidth ?? '')} tokens={theme.contentWidths ?? {}} variablePrefix="--avio-width" onChange={(value) => updateProp('contentWidth', value)} />
                    </>
                  )}
                  {selectedNode.type === 'Section' && <button type="button" className="avio-native-add-layout-button" onClick={() => openLayoutPicker(selectedNode.id)}>＋ Add row and columns</button>}
                  {selectedNode.type === 'Container' && (
                    <>
                      <CssLengthControl label="Maximum content width" value={String(selectedNode.props.maxWidth ?? '1200px')} onChange={(value) => updateProp('maxWidth', value)} />
                      <ThemeTokenControl label="Use site content width" value={String(selectedNode.props.maxWidth ?? '')} tokens={theme.contentWidths ?? {}} variablePrefix="--avio-width" onChange={(value) => updateProp('maxWidth', value)} />
                    </>
                  )}
                  {!['PageRoot', 'Section', 'Row', 'Stack', 'Grid', 'Flex'].includes(selectedNode.type) && (
                    <InspectorChoiceGroup
                      label="Align this element in its parent"
                      value={String(selectedStyle.alignSelf ?? 'auto')}
                      options={[
                        { value: 'auto', label: 'Auto', shortLabel: 'Auto' },
                        { value: 'start', label: 'Start', shortLabel: 'Start' },
                        { value: 'center', label: 'Centre', shortLabel: 'Centre' },
                        { value: 'end', label: 'End', shortLabel: 'End' },
                        { value: 'stretch', label: 'Stretch', shortLabel: 'Stretch' },
                      ]}
                      onChange={(value) => updateStyle('alignSelf', value)}
                    />
                  )}
                  {!['PageRoot', 'Section', 'Row', 'Stack', 'Grid', 'Flex'].includes(selectedNode.type) && (
                    <InspectorChoiceGroup
                      label="Horizontal placement"
                      value={selectedStyle.marginLeft === 'auto' && selectedStyle.marginRight === 'auto'
                        ? 'center'
                        : selectedStyle.marginLeft === 'auto'
                          ? 'end'
                          : selectedStyle.marginRight === 'auto'
                            ? 'start'
                            : 'start'}
                      options={[
                        { value: 'start', label: 'Left', shortLabel: 'Left' },
                        { value: 'center', label: 'Centre', shortLabel: 'Centre' },
                        { value: 'end', label: 'Right', shortLabel: 'Right' },
                      ]}
                      onChange={(value) => updateStyleProperties({
                        marginLeft: value === 'end' || value === 'center' ? 'auto' : '0px',
                        marginRight: value === 'start' || value === 'center' ? 'auto' : '0px',
                        width: value === 'start'
                          ? (selectedStyle.width === 'fit-content' ? '' : String(selectedStyle.width ?? ''))
                          : String(selectedStyle.width ?? 'fit-content'),
                      })}
                      columns={3}
                    />
                  )}
                  <CssLengthControl label="Width" value={String(selectedStyle.width ?? '')} placeholder="Auto or 100%" onChange={(value) => updateStyle('width', value)} />
                  <CssLengthControl label="Minimum width" value={String(selectedStyle.minWidth ?? '')} placeholder="e.g. 240px" onChange={(value) => updateStyle('minWidth', value)} />
                  <CssLengthControl label="Maximum width" value={String(selectedStyle.maxWidth ?? '')} placeholder="e.g. 1200px" onChange={(value) => updateStyle('maxWidth', value)} />
                  <CssLengthControl label="Height" value={String(selectedStyle.height ?? '')} placeholder="Auto or 320px" onChange={(value) => updateStyle('height', value)} />
                  <CssLengthControl label="Minimum height" value={String(selectedStyle.minHeight ?? '')} placeholder="e.g. 240px" onChange={(value) => updateStyle('minHeight', value)} />
                  <CssLengthControl label="Maximum height" value={String(selectedStyle.maxHeight ?? '')} placeholder="e.g. 720px" onChange={(value) => updateStyle('maxHeight', value)} />
                  <InspectorChoiceGroup
                    label="Visibility on this device"
                    value={selectedStyle.display === 'none' ? 'hidden' : 'visible'}
                    options={[{ value: 'visible', label: 'Show', shortLabel: 'Show' }, { value: 'hidden', label: 'Hide', shortLabel: 'Hide' }]}
                    onChange={(value) => updateStyle('display', value === 'hidden' ? 'none' : '')}
                    columns={2}
                  />
                  <small className="avio-native-field-help">Visibility and sizing are saved independently for Desktop, Tablet and Mobile. Switch the device above to set a different layout.</small>
                </div>
              )}
              {inspectorTab === 'style' && (
                <div className="avio-native-inspector-tab-content">
                  <p className="avio-native-panel-copy">Style the selected element. Unset values inherit from the website design and parent layout.</p>
                  {activeBreakpoint !== 'base' && <p className="avio-native-inherited-help">Editing {activeBreakpoint}. Unset values inherit from {activeBreakpoint === 'mobile' ? 'tablet, then desktop' : 'desktop'}.</p>}
                  {activeBreakpoint !== 'base' && (
                    <div className="avio-native-breakpoint-summary">
                      <span>{activeBreakpointOverrides.length} custom {activeBreakpointOverrides.length === 1 ? 'override' : 'overrides'} on {activeBreakpoint}.</span>
                      <button
                        type="button"
                        onClick={() => commit({ type: 'set-styles', nodeId: selectedNode.id, breakpoint: activeBreakpoint, styles: null }, 'Reset all ' + activeBreakpoint + ' overrides')}
                        disabled={!activeBreakpointOverrides.length || Boolean(selectedNode.meta?.locked)}
                      >Reset device overrides</button>
                    </div>
                  )}
                  {renderStyleField('Background colour', 'backgroundColor', 'Transparent')}
                  {renderStyleField('Background or gradient', 'background', 'colour or linear-gradient(...)')}
                  {selectedNode.type === 'Image' && (
                    <div className="avio-native-inspector-section">
                      <h3>Image crop & focal point</h3>
                      <InspectorChoiceGroup label="Image fit" value={String(selectedStyle.objectFit ?? 'cover')} options={[
                        { value: 'cover', label: 'Fill frame', shortLabel: 'Cover' },
                        { value: 'contain', label: 'Show all', shortLabel: 'Contain' },
                        { value: 'fill', label: 'Stretch', shortLabel: 'Fill' },
                        { value: 'none', label: 'Original', shortLabel: 'Original' },
                      ]} onChange={(value) => updateStyle('objectFit', value)} columns={2} />
                      <InspectorChoiceGroup label="Focal point" value={String(selectedStyle.objectPosition ?? 'center center')} options={[
                        { value: 'left top', label: 'Top left', shortLabel: '↖' },
                        { value: 'center top', label: 'Top centre', shortLabel: '↑' },
                        { value: 'right top', label: 'Top right', shortLabel: '↗' },
                        { value: 'left center', label: 'Centre left', shortLabel: '←' },
                        { value: 'center center', label: 'Centre', shortLabel: '•' },
                        { value: 'right center', label: 'Centre right', shortLabel: '→' },
                        { value: 'left bottom', label: 'Bottom left', shortLabel: '↙' },
                        { value: 'center bottom', label: 'Bottom centre', shortLabel: '↓' },
                        { value: 'right bottom', label: 'Bottom right', shortLabel: '↘' },
                      ]} onChange={(value) => updateStyle('objectPosition', value)} columns={3} />
                      <small className="avio-native-field-help">Choose which part of the image stays visible when the frame is cropped. These settings are responsive.</small>
                    </div>
                  )}
                  {renderStyleField('Text colour', 'color', 'Inherit')}
                  {['Heading', 'RichText', 'Button', 'CallToAction', 'Testimonial', 'PricingTable', 'NavigationLink', 'Navigation', 'Footer', 'ContactForm', 'Accordion', 'Progress'].includes(selectedNode.type) && (
                    <InspectorChoiceGroup
                      label="Text alignment"
                      value={String(selectedStyle.textAlign ?? (selectedNode.type === 'Heading' ? selectedNode.props.align ?? 'left' : selectedNode.type === 'CallToAction' ? selectedNode.props.align ?? 'center' : 'left'))}
                      options={[
                        { value: 'left', label: 'Left', shortLabel: 'Left' },
                        { value: 'center', label: 'Centre', shortLabel: 'Centre' },
                        { value: 'right', label: 'Right', shortLabel: 'Right' },
                        { value: 'justify', label: 'Justify', shortLabel: 'Justify' },
                      ]}
                      onChange={(value) => updateStyle('textAlign', value)}
                      columns={4}
                    />
                  )}
                  {renderStyleField('Font family', 'fontFamily', 'Inherit')}
                  {renderStyleField('Font size', 'fontSize', 'e.g. 32px')}
                  {['Heading', 'RichText', 'Button', 'CallToAction', 'Testimonial'].includes(selectedNode.type) && (
                    <InspectorChoiceGroup label="Quick type scale" value={String(selectedStyle.fontSize ?? '')} options={[
                      { value: '14px', label: 'Small', shortLabel: 'S' },
                      { value: '16px', label: 'Body', shortLabel: 'M' },
                      { value: '20px', label: 'Large', shortLabel: 'L' },
                      { value: '24px', label: 'Title', shortLabel: 'XL' },
                      { value: '36px', label: 'Display', shortLabel: '2XL' },
                      { value: '48px', label: 'Hero', shortLabel: '3XL' },
                    ]} onChange={(value) => updateStyle('fontSize', value)} columns={3} />
                  )}
                  <label className="avio-native-field">
                    <span>Font weight</span>
                    <select value={String(selectedStyle.fontWeight ?? '400')} onChange={(event) => updateStyle('fontWeight', event.target.value)}>
                      {[
                        ['300', 'Light'], ['400', 'Regular'], ['500', 'Medium'],
                        ['600', 'Semi-bold'], ['700', 'Bold'], ['800', 'Extra bold'], ['900', 'Black'],
                      ].map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </label>
                  <label className="avio-native-field">
                    <span>Font style</span>
                    <select value={String(selectedStyle.fontStyle ?? 'normal')} onChange={(event) => updateStyle('fontStyle', event.target.value)}>
                      <option value="normal">Normal</option><option value="italic">Italic</option>
                    </select>
                  </label>
                  <InspectorChoiceGroup
                    label="Text transform"
                    value={String(selectedStyle.textTransform ?? 'none')}
                    options={[
                      { value: 'none', label: 'Normal', shortLabel: 'Aa' },
                      { value: 'uppercase', label: 'Uppercase', shortLabel: 'AA' },
                      { value: 'lowercase', label: 'Lowercase', shortLabel: 'aa' },
                      { value: 'capitalize', label: 'Capitalize', shortLabel: 'Ab' },
                    ]}
                    onChange={(value) => updateStyle('textTransform', value)}
                    columns={4}
                  />
                  <InspectorChoiceGroup
                    label="Text decoration"
                    value={String(selectedStyle.textDecoration ?? 'none')}
                    options={[
                      { value: 'none', label: 'None', shortLabel: 'None' },
                      { value: 'underline', label: 'Underline', shortLabel: 'U' },
                      { value: 'line-through', label: 'Strike through', shortLabel: 'S' },
                    ]}
                    onChange={(value) => updateStyle('textDecoration', value)}
                    columns={3}
                  />
                  {renderStyleField('Line height', 'lineHeight', 'e.g. 1.4')}
                  {renderStyleField('Letter spacing', 'letterSpacing', 'e.g. 0.02em')}
                  <div className="avio-native-inspector-section">
                    <h3>Spacing · {activeBreakpoint === 'base' ? 'Desktop' : activeBreakpoint === 'tablet' ? 'Tablet' : 'Mobile'}</h3>
                    <InspectorChoiceGroup
                      label="Quick padding preset"
                      value={['12px', '24px', '40px'].includes(String(selectedStyle.paddingTop ?? '')) && String(selectedStyle.paddingTop ?? '') === String(selectedStyle.paddingRight ?? '') && String(selectedStyle.paddingTop ?? '') === String(selectedStyle.paddingBottom ?? '') && String(selectedStyle.paddingTop ?? '') === String(selectedStyle.paddingLeft ?? '') ? String(selectedStyle.paddingTop) : 'custom'}
                      options={[
                        { value: '12px', label: 'Compact', shortLabel: 'S' },
                        { value: '24px', label: 'Comfortable', shortLabel: 'M' },
                        { value: '40px', label: 'Spacious', shortLabel: 'L' },
                        { value: 'custom', label: 'Custom', shortLabel: 'Custom' },
                      ]}
                      onChange={(value) => { if (value !== 'custom') updateStyleProperties({ paddingTop: value, paddingRight: value, paddingBottom: value, paddingLeft: value }); }}
                      columns={4}
                    />
                    <SpacingBoxControl
                      label="Padding"
                      values={{
                        top: String(selectedStyle.paddingTop ?? selectedStyle.paddingBlock ?? ''),
                        right: String(selectedStyle.paddingRight ?? selectedStyle.paddingInline ?? ''),
                        bottom: String(selectedStyle.paddingBottom ?? selectedStyle.paddingBlock ?? ''),
                        left: String(selectedStyle.paddingLeft ?? selectedStyle.paddingInline ?? ''),
                      }}
                      onChange={(values) => updateStyleProperties({
                        paddingTop: values.top, paddingRight: values.right, paddingBottom: values.bottom, paddingLeft: values.left,
                      })}
                      tokens={theme.spacing}
                      variablePrefix="--avio-space"
                    />
                    <SpacingBoxControl
                      label="Margin"
                      values={{
                        top: String(selectedStyle.marginTop ?? selectedStyle.marginBlock ?? ''),
                        right: String(selectedStyle.marginRight ?? selectedStyle.marginInline ?? ''),
                        bottom: String(selectedStyle.marginBottom ?? selectedStyle.marginBlock ?? ''),
                        left: String(selectedStyle.marginLeft ?? selectedStyle.marginInline ?? ''),
                      }}
                      onChange={(values) => updateStyleProperties({
                        marginTop: values.top, marginRight: values.right, marginBottom: values.bottom, marginLeft: values.left,
                      })}
                      tokens={theme.spacing}
                      variablePrefix="--avio-space"
                    />
                  </div>
                  <div className="avio-native-inspector-section">
                    <h3>Borders & effects</h3>
                    {renderStyleField('Border colour', 'borderColor', 'Inherit')}
                    <NumericRangeControl label="Border width (px)" min={0} max={12}
                      value={Math.max(0, Math.min(12, Number.parseFloat(String(selectedStyle.borderWidth ?? '0')) || 0))}
                      onChange={(value) => updateStyle('borderWidth', value === 0 ? '' : value + 'px')}
                    />
                    <InspectorChoiceGroup label="Border style" value={String(selectedStyle.borderStyle ?? 'solid')}
                      options={[
                        { value: 'solid', label: 'Solid', shortLabel: 'Solid' },
                        { value: 'dashed', label: 'Dashed', shortLabel: 'Dash' },
                        { value: 'dotted', label: 'Dotted', shortLabel: 'Dots' },
                        { value: 'double', label: 'Double', shortLabel: 'Double' },
                        { value: 'none', label: 'None', shortLabel: 'None' },
                      ]}
                      onChange={(value) => updateStyle('borderStyle', value)}
                    />
                    <InspectorChoiceGroup
                      label="Corner radius preset"
                      value={['0px', '8px', '16px', '24px'].includes(String(selectedStyle.borderRadius ?? '')) ? String(selectedStyle.borderRadius) : 'custom'}
                      options={[
                        { value: '0px', label: 'Square', shortLabel: '0' },
                        { value: '8px', label: 'Soft', shortLabel: '8' },
                        { value: '16px', label: 'Rounded', shortLabel: '16' },
                        { value: '24px', label: 'Pillowy', shortLabel: '24' },
                      ]}
                      onChange={(value) => updateStyle('borderRadius', value)}
                      columns={4}
                    />
                    {renderStyleField('Corner radius', 'borderRadius', 'e.g. 12px')}
                    <ThemeTokenControl label="Use site corner radius" value={String(selectedStyle.borderRadius ?? '')} tokens={theme.radii ?? {}} variablePrefix="--avio-radius" onChange={(value) => updateStyle('borderRadius', value)} />
                    {renderStyleField('Shadow', 'boxShadow', 'e.g. 0 8px 24px rgba(0,0,0,.12)')}
                    <ThemeTokenControl label="Use site shadow" value={String(selectedStyle.boxShadow ?? '')} tokens={theme.shadows ?? {}} variablePrefix="--avio-shadow" onChange={(value) => updateStyle('boxShadow', value)} />
                    {renderStyleField('Backdrop blur', 'backdropFilter', 'e.g. blur(18px)')}
                    <ThemeTokenControl label="Use site glass blur" value={String(selectedStyle.backdropFilter ?? '')} tokens={theme.effects ?? {}} variablePrefix="--avio-effect" onChange={(value) => updateStyle('backdropFilter', value)} />
                    <NumericRangeControl label="Opacity (%)" min={0} max={100}
                      value={Math.round(Math.max(0, Math.min(1, Number(selectedStyle.opacity ?? 1))) * 100)}
                      onChange={(value) => updateStyle('opacity', String(value / 100))}
                    />
                  </div>
                  {selectedNode.type === 'Image' && <label className="avio-native-field"><span>Image fit</span><select value={String(selectedNode.props.fit ?? 'cover')} onChange={(event) => updateProp('fit', event.target.value)}><option value="cover">Cover</option><option value="contain">Contain</option></select></label>}
                  {selectedNode.type === 'Divider' && <ColorControl label="Divider colour" value={String(selectedNode.props.color ?? '#e2e8f0')} onChange={(value) => updateProp('color', value)} />}
                  {selectedNode.type === 'Divider' && <NumericRangeControl label="Divider thickness (px)" min={1} max={12} value={Number(selectedNode.props.thickness ?? 1)} onChange={(value) => updateProp('thickness', value)} />}
                  {selectedNode.type === 'Progress' && <ColorControl label="Progress colour" value={String(selectedNode.props.color ?? '#e65a25')} onChange={(value) => updateProp('color', value)} />}
                  {selectedNode.type === 'Progress' && <NumericRangeControl label="Progress thickness (px)" min={2} max={40} value={Number(selectedNode.props.height ?? 8)} onChange={(value) => updateProp('height', value)} />}
                  {selectedNode.type === 'Section' && (
                    <>
                      <ColorControl label="Section background" value={String(selectedNode.props.background ?? 'transparent')} onChange={(value) => updateProp('background', value)} />
                      <label className="avio-native-field"><span>Custom background / gradient</span><input value={String(selectedStyle.background ?? '')} placeholder="linear-gradient(135deg, #172438, #2563eb)" onChange={(event) => updateStyle('background', event.target.value)} spellCheck={false} /></label>
                      <ThemeTokenControl label="Use site background preset" value={String(selectedStyle.background ?? '')} tokens={theme.backgrounds ?? {}} variablePrefix="--avio-background" onChange={(value) => updateStyle('background', value)} />
                      <button type="button" className="avio-native-site-part" onClick={() => { setActivePanel('assets'); setPanelOpen(true); setInspectorOpen(false); setDesktopPanelCollapsed(false); }}>Choose background image</button>
                      {String(selectedNode.props.backgroundAssetId ?? '') && (
                        <>
                          <small className="avio-native-field-help">Background: {assetLibrary.find((asset) => asset.id === selectedNode.props.backgroundAssetId)?.fileName ?? 'Saved media image'}</small>
                          <label className="avio-native-field"><span>Image sizing</span><select value={String(selectedNode.props.backgroundSize ?? 'cover')} onChange={(event) => updateProp('backgroundSize', event.target.value)}><option value="cover">Cover section</option><option value="contain">Contain</option></select></label>
                          <label className="avio-native-field"><span>Image position</span><select value={String(selectedNode.props.backgroundPosition ?? 'center')} onChange={(event) => updateProp('backgroundPosition', event.target.value)}>{['center', 'top', 'bottom', 'left', 'right', 'top left', 'top center', 'top right', 'center left', 'center right', 'bottom left', 'bottom center', 'bottom right'].map((value) => <option key={value} value={value}>{value.replace(/\b\w/g, (letter) => letter.toUpperCase())}</option>)}</select></label>
                          <button type="button" className="avio-native-reset-style" onClick={() => updateProp('backgroundAssetId', '')}>Remove background image</button>
                        </>
                      )}
                    </>
                  )}
                  {selectedNode.type === 'CallToAction' && (
                    <>
                      <ColorControl label="Background" value={String(selectedNode.props.background ?? '#f3f6fa')} onChange={(value) => updateProp('background', value)} />
                      <ColorControl label="Text colour" value={String(selectedNode.props.textColor ?? '#172438')} onChange={(value) => updateProp('textColor', value)} />
                    </>
                  )}
                  {(selectedNode.type === 'Navigation' || selectedNode.type === 'Footer') && (
                    <>
                      <ColorControl label="Background" value={String(selectedNode.props.background ?? (selectedNode.type === 'Navigation' ? '#ffffff' : '#101827'))} onChange={(value) => updateProp('background', value)} />
                      <ColorControl label="Text colour" value={String(selectedNode.props.textColor ?? (selectedNode.type === 'Navigation' ? '#172438' : '#ffffff'))} onChange={(value) => updateProp('textColor', value)} />
                    </>
                  )}
                  {selectedNode.type === 'Button' && (
                    <div className="avio-native-inspector-section">
                      <h3>Hover & focus colours</h3>
                      <ColorControl label="Hover background" value={String(selectedNode.props.hoverBackground ?? '')} onChange={(value) => updateProp('hoverBackground', value)} />
                      <ColorControl label="Hover text colour" value={String(selectedNode.props.hoverTextColor ?? '')} onChange={(value) => updateProp('hoverTextColor', value)} />
                      <small className="avio-native-field-help">These colours apply on pointer hover and keyboard focus. Leave blank to keep the normal button colours.</small>
                    </div>
                  )}

                  <div className="avio-native-inspector-section">
                    <h3>Reusable style presets</h3>
                    <p className="avio-native-field-help">Save this element's desktop, tablet and mobile styling for reuse on other elements of the same type on this website.</p>
                    <label className="avio-native-field">
                      <span>Preset name</span>
                      <input value={stylePresetName} onChange={(event) => setStylePresetName(event.target.value)} placeholder="e.g. Primary heading" maxLength={60} />
                    </label>
                    <button type="button" className="avio-native-add-layout-button" onClick={saveStylePreset} disabled={!siteManifestEnabled || !stylePresetName.trim() || selectedNode.meta?.locked || selectedNode.type === 'PageRoot'}>
                      Save as reusable preset
                    </button>
                    <div className="avio-native-style-preset-list">
                      {getAvioBuiltInStylePresets(selectedNode.type).map((preset) => (
                        <div className="avio-native-style-preset-row" key={preset.id}>
                          <button type="button" onClick={() => applyStylePreset(preset.id)} disabled={Boolean(selectedNode.meta?.locked)}>{preset.name}</button>
                          <small>AVIO preset</small>
                        </div>
                      ))}
                      {stylePresets.filter((preset) => preset.componentType === selectedNode.type).map((preset) => (
                        <div className="avio-native-style-preset-row" key={preset.id}>
                          <button type="button" onClick={() => applyStylePreset(preset.id)} disabled={Boolean(selectedNode.meta?.locked)}>{preset.name}</button>
                          <button type="button" className="avio-native-style-preset-remove" onClick={() => removeStylePreset(preset.id)} aria-label={'Remove style preset ' + preset.name} title="Remove preset">×</button>
                        </div>
                      ))}
                      {getAvioBuiltInStylePresets(selectedNode.type).length + stylePresets.filter((preset) => preset.componentType === selectedNode.type).length === 0 && (
                        <small className="avio-native-field-help">No presets are available for this element type yet.</small>
                      )}
                    </div>
                  </div>
                </div>
              )}
              {inspectorTab === 'advanced' && (
                <div className="avio-native-inspector-tab-content">
                  <details className="avio-native-inspector-advanced" open>
                    <summary>Advanced layout and styling</summary>
                    {renderStyleField('Display', 'display', 'block, flex or grid')}
                    {renderStyleField('Position', 'position', 'static, relative or absolute')}
                    {renderStyleField('Width', 'width', 'Auto')}
                    {renderStyleField('Minimum width', 'minWidth', 'Auto')}
                    {renderStyleField('Maximum width', 'maxWidth', 'None')}
                    {renderStyleField('Height', 'height', 'Auto')}
                    {renderStyleField('Minimum height', 'minHeight', 'Auto')}
                    {renderStyleField('Maximum height', 'maxHeight', 'None')}
                    {renderStyleField('Flex basis', 'flexBasis', 'e.g. 240px or 40%')}
                    {renderStyleField('Flex grow', 'flexGrow', 'e.g. 1')}
                    {renderStyleField('Flex shrink', 'flexShrink', 'e.g. 1')}
                    {renderStyleField('Order', 'order', 'e.g. 2')}
                    {renderStyleField('Grid columns', 'gridTemplateColumns', 'e.g. repeat(2, minmax(0, 1fr))')}
                    {renderStyleField('Flex direction', 'flexDirection', 'row or column')}
                    {renderStyleField('Flex wrapping', 'flexWrap', 'wrap or nowrap')}
                    {renderStyleField('Align items', 'alignItems', 'flex-start, center, flex-end')}
                    {renderStyleField('Justify content', 'justifyContent', 'space-between or center')}
                    {renderStyleField('Align self', 'alignSelf', 'auto, center, flex-end')}
                    {renderStyleField('Justify self', 'justifySelf', 'auto, center, end')}
                    {renderStyleField('Overflow', 'overflow', 'e.g. hidden')}
                    {renderStyleField('Aspect ratio', 'aspectRatio', 'e.g. 16 / 9')}
                    {renderStyleField('Object fit', 'objectFit', 'cover or contain')}
                    {renderStyleField('Border sides', 'borderTop', '1px solid #e2e8f0')}
                  </details>
                  <section className="avio-native-inspector-section avio-native-motion-controls">
                    <h3>Entrance animation</h3>
                    <label className="avio-native-field"><span>Motion preset</span><select value={selectedNode.meta?.motion ?? 'none'} onChange={(event) => commit({ type: 'set-meta', nodeId: selectedNode.id, patch: { motion: event.target.value as 'none' | 'fade-in' | 'fade-up' | 'slide-up' | 'scale-in' } }, 'Set entrance animation', selectedNode.id + ':meta:motion')} disabled={Boolean(selectedNode.meta?.locked)}>
                      <option value="none">No animation</option>
                      <option value="fade-in">Fade in</option>
                      <option value="fade-up">Fade up</option>
                      <option value="slide-up">Slide up</option>
                      <option value="scale-in">Scale in</option>
                    </select></label>
                    <small className="avio-native-field-help">Runs when the page loads. Respects the visitor's reduced-motion setting.</small>
                    <label className="avio-native-field"><span>Hover interaction</span><select value={selectedNode.meta?.hover ?? 'none'} onChange={(event) => commit({ type: 'set-meta', nodeId: selectedNode.id, patch: { hover: event.target.value as 'none' | 'lift' | 'glow' | 'scale' } }, 'Set hover interaction', selectedNode.id + ':meta:hover')} disabled={Boolean(selectedNode.meta?.locked)}>
                      <option value="none">No hover effect</option>
                      <option value="lift">Lift on hover</option>
                      <option value="glow">Soft glow</option>
                      <option value="scale">Subtle scale</option>
                    </select></label>
                    <small className="avio-native-field-help">Hover effects only activate on devices that support hover.</small>
                  </section>
                </div>
              )}
              <label className="avio-native-lock"><input type="checkbox" checked={Boolean(selectedNode.meta?.locked)} onChange={(event) => commit({ type: 'set-meta', nodeId: selectedNode.id, patch: { locked: event.target.checked } }, 'Lock layer')} />Lock element</label>
            </>
          ) : <div className="avio-native-coming-soon">Select an element on the canvas to edit its properties.</div>}
        </aside>
      </div>
      {sectionPickerOpen && (
        <div className="avio-native-section-picker-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSectionPickerOpen(false); setSectionInsertIndex(null); } }}>
          <section className="avio-native-section-picker" role="dialog" aria-modal="true" aria-labelledby="avio-section-picker-title">
            <header><div><span>{globalPartEditingKind ? 'SITE BUILDER' : 'PAGE BUILDER'}</span><h2 id="avio-section-picker-title">Add a section</h2><p>{globalPartEditingKind ? 'Add a section inside the shared ' + globalPartEditingKind + '. It will appear across this website.' : 'Choose a ready-made layout or start with a blank section.'}</p></div><button type="button" onClick={() => { setSectionPickerOpen(false); setSectionInsertIndex(null); }} aria-label="Close section picker">×</button></header>
            <button type="button" className="avio-native-section-blank" onClick={insertBlankSection}><span className="avio-native-section-blank-icon">＋</span><span><strong>Blank section</strong><small>Start simple and add your own content.</small></span></button>
            <div className="avio-native-section-template-grid">
              {getAvioTemplates('section').map((template) => <article className="avio-native-section-template-card" key={template.id}><TemplateLivePreview kind="section" templateId={template.id} label={template.name} /><div><strong>{template.name}</strong><small>{template.description}</small></div><button type="button" onClick={() => insertSectionTemplate(template.id)}>Add section</button></article>)}
            </div>
          </section>
        </div>
      )}
      {layoutPickerOpen && (
        <div className="avio-native-section-picker-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setLayoutPickerOpen(false); setLayoutInsertSectionId(null); } }}>
          <section className="avio-native-section-picker avio-native-layout-picker" role="dialog" aria-modal="true" aria-labelledby="avio-layout-picker-title">
            <header><div><span>PAGE BUILDER</span><h2 id="avio-layout-picker-title">Choose a column layout</h2><p>Select a starting structure. You can add, move and resize content afterwards.</p></div><button type="button" onClick={() => { setLayoutPickerOpen(false); setLayoutInsertSectionId(null); }} aria-label="Close layout picker">×</button></header>
            <div className="avio-native-layout-preset-grid">
              {AVIO_ROW_LAYOUT_PRESETS.map((preset) => (
                <button type="button" key={preset.id} onClick={() => insertRowLayout(preset.id)} aria-label={preset.name}>
                  <span className="avio-native-layout-preset-preview" aria-hidden="true">
                    {preset.widths.map((width, index) => <i key={index} style={{ flex: width ? '0 1 ' + width : '1 1 0' }} />)}
                  </span>
                  <strong>{preset.name}</strong><small>{preset.description}</small>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
      {templatePreview && (
        <div className="avio-native-template-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setTemplatePreview(null); }}>
          <section className="avio-native-template-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="avio-template-preview-title">
            <header>
              <div><span>LIVE TEMPLATE PREVIEW</span><h2 id="avio-template-preview-title">{templatePreview.title}</h2><p>{templatePreview.description}</p></div>
              <button type="button" onClick={() => setTemplatePreview(null)} aria-label="Close template preview">×</button>
            </header>
            <div className="avio-native-template-preview-dialog__devices" role="group" aria-label="Template preview device size">
              <span>Preview size</span>
              <button type="button" className={templatePreviewViewport === 'desktop' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'desktop'} onClick={() => setTemplatePreviewViewport('desktop')}>Desktop</button>
              <button type="button" className={templatePreviewViewport === 'tablet' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'tablet'} onClick={() => setTemplatePreviewViewport('tablet')}>Tablet</button>
              <button type="button" className={templatePreviewViewport === 'mobile' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'mobile'} onClick={() => setTemplatePreviewViewport('mobile')}>Mobile</button>
            </div>
            <div className="avio-native-template-preview-dialog__canvas">
              <TemplateLivePreview kind={templatePreview.kind} templateId={templatePreview.templateId} label={templatePreview.title} viewport={templatePreviewViewport} />
            </div>
            <footer>
              <span>Preview only · Nothing has been added to your website yet.</span>
              <div>
                <button type="button" className="avio-native-template-preview-action" onClick={() => setTemplatePreview(null)}>Keep browsing</button>
                <button type="button" disabled={saving || (templatePreview.actionType === 'website' && (!siteManifestEnabled || !onApplySiteStarter || externalDirty))} onClick={() => {
                  const selectedTemplate = templatePreview;
                  recordRecentTemplate(selectedTemplate.templateId);
                  if (selectedTemplate.actionType === 'page') applyPageLayout(selectedTemplate.templateId);
                  else if (selectedTemplate.actionType === 'website') void onApplySiteStarter?.(selectedTemplate.templateId);
                  else addTemplate(selectedTemplate.templateId);
                  setTemplatePreview(null);
                }}>{templatePreview.actionLabel}</button>
              </div>
            </footer>
          </section>
        </div>
      )}
      {savedSectionPreview && (
        <div className="avio-native-template-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSavedSectionPreview(null); }}>
          <section className="avio-native-template-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="avio-saved-section-preview-title">
            <header>
              <div><span>MY SAVED SECTION</span><h2 id="avio-saved-section-preview-title">{savedSectionPreview.name}</h2><p>{Object.keys(savedSectionPreview.nodes).length} editable elements · saved for this website</p></div>
              <button type="button" onClick={() => setSavedSectionPreview(null)} aria-label="Close saved section preview">×</button>
            </header>
            <div className="avio-native-template-preview-dialog__devices" role="group" aria-label="Saved section preview device size">
              <span>Preview size</span>
              <button type="button" className={templatePreviewViewport === 'desktop' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'desktop'} onClick={() => setTemplatePreviewViewport('desktop')}>Desktop</button>
              <button type="button" className={templatePreviewViewport === 'tablet' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'tablet'} onClick={() => setTemplatePreviewViewport('tablet')}>Tablet</button>
              <button type="button" className={templatePreviewViewport === 'mobile' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'mobile'} onClick={() => setTemplatePreviewViewport('mobile')}>Mobile</button>
            </div>
            <div className="avio-native-template-preview-dialog__canvas">
              <TemplateLivePreview kind="section" templateId={'saved-section-' + savedSectionPreview.id} label={savedSectionPreview.name} viewport={templatePreviewViewport} document={createAvioSavedSectionPreviewDocument(savedSectionPreview)} resolveAsset={(assetId) => assetLibrary.find((asset) => asset.id === assetId)?.url} />
            </div>
            <footer>
              <span>Preview only · Your page has not changed.</span>
              <div>
                <button type="button" className="avio-native-template-preview-action" onClick={() => setSavedSectionPreview(null)}>Keep browsing</button>
                <button type="button" disabled={saving || globalPartEditingKind !== null} onClick={() => { insertSavedSection(savedSectionPreview.id); setSavedSectionPreview(null); }}>Insert saved section</button>
              </div>
            </footer>
          </section>
        </div>
      )}
      {savedComponentPreview && (
        <div className="avio-native-template-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSavedComponentPreview(null); }}>
          <section className="avio-native-template-preview-dialog" role="dialog" aria-modal="true" aria-labelledby="avio-saved-component-preview-title">
            <header>
              <div><span>MY REUSABLE COMPONENT</span><h2 id="avio-saved-component-preview-title">{savedComponentPreview.name}</h2><p>{getAvioComponent(savedComponentPreview.rootType)?.label ?? savedComponentPreview.rootType} · {Object.keys(savedComponentPreview.nodes).length} editable elements</p><small className="avio-native-field-help">This inserts a fresh editable copy. Changes to this placement will not update the saved component or other copies.</small></div>
              <button type="button" onClick={() => setSavedComponentPreview(null)} aria-label="Close component preview">×</button>
            </header>
            <div className="avio-native-template-preview-dialog__devices" role="group" aria-label="Component preview device size">
              <span>Preview size</span>
              <button type="button" className={templatePreviewViewport === 'desktop' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'desktop'} onClick={() => setTemplatePreviewViewport('desktop')}>Desktop</button>
              <button type="button" className={templatePreviewViewport === 'tablet' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'tablet'} onClick={() => setTemplatePreviewViewport('tablet')}>Tablet</button>
              <button type="button" className={templatePreviewViewport === 'mobile' ? 'is-active' : ''} aria-pressed={templatePreviewViewport === 'mobile'} onClick={() => setTemplatePreviewViewport('mobile')}>Mobile</button>
            </div>
            <div className="avio-native-template-preview-dialog__canvas">
              <TemplateLivePreview kind="section" templateId={'saved-component-' + savedComponentPreview.id} label={savedComponentPreview.name} viewport={templatePreviewViewport} document={createAvioSavedComponentPreviewDocument(savedComponentPreview)} resolveAsset={(assetId) => assetLibrary.find((asset) => asset.id === assetId)?.url} />
            </div>
            <footer>
              <span>Preview only · Your page has not changed.</span>
              <div>
                <button type="button" className="avio-native-template-preview-action" onClick={() => setSavedComponentPreview(null)}>Keep browsing</button>
                <button type="button" disabled={saving || globalPartEditingKind !== null} onClick={() => { insertSavedComponent(savedComponentPreview.id); setSavedComponentPreview(null); }}>Insert component</button>
              </div>
            </footer>
          </section>
        </div>
      )}
      {previewOpen && (
        <div className="avio-native-preview-overlay" role="dialog" aria-modal="true" aria-label="Website draft preview">
          <div className="avio-native-preview-topbar">
            <div className="avio-native-preview-meta">
              <span className="avio-native-preview-badge">Draft preview · not published</span>
              {pages.length > 0 && (
                <select
                  aria-label="Preview page"
                  value={previewPageId}
                  onChange={(event) => void switchPreviewPage(event.target.value)}
                  disabled={previewLoading}
                >
                  {pages.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} ({item.is_homepage ? '/' : '/' + item.slug})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="avio-native-preview-controls">
              <div className="avio-native-viewport-switch">
                {(['desktop', 'tablet', 'mobile'] as const).map((item) => (
                  <button key={item} type="button" className={previewViewport === item ? 'is-active' : ''} onClick={() => setPreviewViewport(item)}>
                    {item}
                  </button>
                ))}
              </div>
              <button type="button" className="avio-native-preview-close" onClick={() => setPreviewOpen(false)}>Back to editor</button>
            </div>
          </div>
          {(previewLoading || previewNotice) && (
            <div className="avio-native-preview-notice" role="status">
              {previewLoading ? 'Loading page preview…' : previewNotice}
            </div>
          )}
          <div className="avio-native-preview-body" onClick={handlePreviewClick}>
            <div
              className={`avio-native-preview-frame avio-native-preview-frame--${previewViewport}`}
              style={{ width: previewViewport === 'desktop' ? 1280 : previewViewport === 'tablet' ? 768 : 390 }}
            >
              <AvioSiteRenderer
                page={activePreviewDocument}
                site={siteManifest}
                interactive={false}
                previewMode
                resolveAsset={(assetId) => assetLibrary.find((asset) => asset.id === assetId)?.url ?? resolveAsset?.(assetId)}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
