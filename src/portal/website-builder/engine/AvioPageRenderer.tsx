"use client";

import React from 'react';
import { Copy, MoveDown, MoveUp, Settings2, Trash2 } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { AvioNode, AvioPageDocument, AvioSiteTheme, AvioStyleProperty } from './types';
import { createAvioThemeCssVariables, validateAvioSiteTheme } from './theme.js';
import { isSafeAvioCssColor, validateAvioPageDocument } from './document.js';
import { getAvioComponent } from './registry.js';

export type AvioPageRendererProps = {
  document: AvioPageDocument;
  interactive?: boolean;
  previewMode?: boolean;
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string, globalPartKind?: 'header' | 'footer') => void;
  onDeleteNode?: (nodeId: string) => void;
  onDuplicateNode?: (nodeId: string) => void;
  onMoveNodeBy?: (nodeId: string, direction: -1 | 1) => void;
  onSpacingChange?: (nodeId: string, property: 'paddingTop' | 'paddingBottom', value: string) => void;
  protectedNodeIds?: string[];
  resolveAsset?: (assetId: string) => string | undefined;
  onInlineEdit?: (nodeId: string, property: string, value: string) => void;
  editing?: { nodeId: string; property: string; value: string } | null;
  onInlineEditChange?: (value: string) => void;
  onInlineEditCommit?: () => void;
  onInlineEditCancel?: () => void;
  onMoveNode?: (sourceId: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
  onInsertComponent?: (type: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
  onInsertSectionAt?: (index: number) => void;
  onInsertRowAt?: (sectionId: string) => void;
  externalDragType?: string | null;
  theme?: AvioSiteTheme;
  className?: string;
};

const RESPONSIVE_MEDIA: Record<'tablet' | 'mobile', string> = {
  tablet: '(max-width: 1024px)',
  mobile: '(max-width: 767px)',
};

const CSS_PROPERTY_NAMES: Record<AvioStyleProperty, string> = {
  display: 'display',
  position: 'position',
  width: 'width',
  minWidth: 'min-width',
  maxWidth: 'max-width',
  height: 'height',
  minHeight: 'min-height',
  maxHeight: 'max-height',
  margin: 'margin',
  marginBlock: 'margin-block',
  marginInline: 'margin-inline',
  padding: 'padding',
  paddingBlock: 'padding-block',
  paddingInline: 'padding-inline',
  paddingTop: 'padding-top',
  paddingBottom: 'padding-bottom',
  gap: 'gap',
  rowGap: 'row-gap',
  columnGap: 'column-gap',
  gridTemplateColumns: 'grid-template-columns',
  flexDirection: 'flex-direction',
  flexWrap: 'flex-wrap',
  alignItems: 'align-items',
  justifyContent: 'justify-content',
  background: 'background',
  backgroundColor: 'background-color',
  color: 'color',
  fontFamily: 'font-family',
  fontSize: 'font-size',
  fontWeight: 'font-weight',
  lineHeight: 'line-height',
  letterSpacing: 'letter-spacing',
  textAlign: 'text-align',
  border: 'border',
  borderTop: 'border-top',
  borderBottom: 'border-bottom',
  borderLeft: 'border-left',
  borderRight: 'border-right',
  borderRadius: 'border-radius',
  boxShadow: 'box-shadow',
  overflow: 'overflow',
  aspectRatio: 'aspect-ratio',
  objectFit: 'object-fit',
  visibility: 'visibility',
};

const safeUrl = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const url = value.trim();
  if (/[\u0000-\u001f\u007f]/.test(url) || url.startsWith('//') || url.includes(String.fromCharCode(92))) return undefined;
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(url)) return url;
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) ? undefined : url;
};

function safeEmbedUrl(value: unknown, allowedHosts: string[]): string | undefined {
  if (typeof value !== 'string') return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !allowedHosts.includes(url.hostname.toLowerCase())) return undefined;
    return url.toString();
  } catch { return undefined; }
}

const stringProp = (node: AvioNode, key: string, fallback = ''): string => {
  const value = node.props[key];
  return typeof value === 'string' ? value : fallback;
};

const linkListProp = (node: AvioNode, key: string): Array<{ label: string; url: string }> => {
  const value = node.props[key];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is { label: string; url: string } => Boolean(item) && typeof item === 'object' && !Array.isArray(item) && typeof (item as Record<string, unknown>).label === 'string' && typeof (item as Record<string, unknown>).url === 'string') as Array<{ label: string; url: string }>;
};

const numberProp = (node: AvioNode, key: string, fallback: number): number => {
  const value = node.props[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
};

function baseStyle(node: AvioNode): CSSProperties {
  return { ...(node.styles?.base ?? {}), ...(node.meta?.hidden ? { display: 'none' } : {}) } as CSSProperties;
}

function responsiveCss(document: AvioPageDocument, nodeIndexes: Map<string, number>): string {
  const rules: string[] = [];
  for (const breakpoint of ['tablet', 'mobile'] as const) {
    const declarations: string[] = [];
    for (const [nodeId, node] of Object.entries(document.nodes)) {
      const styles = node.styles?.[breakpoint];
      const index = nodeIndexes.get(nodeId);
      if (!styles || index === undefined) continue;
      const values = Object.entries(styles).map(([property, value]) => {
        const cssProperty = CSS_PROPERTY_NAMES[property as AvioStyleProperty];
        if (!cssProperty) return '';
        const cssValue = String(value).trim();
        if (cssValue.includes('\\') || /[;{}<>\u0000-\u001f\u007f]/.test(cssValue) || /url\s*\(|expression\s*\(|javascript\s*:|@import|<\/style/i.test(cssValue)) return '';
        return cssValue ? `${cssProperty}:${cssValue} !important` : '';
      }).filter(Boolean);
      if (values.length) declarations.push(`[data-avio-node-index="${index}"]{${values.join(';')};}`);
    }
    if (declarations.length) rules.push(`@media ${RESPONSIVE_MEDIA[breakpoint]}{${declarations.join('')}}`);
  }
  return rules.join('\n');
}

type SectionSpacingEdge = 'top' | 'bottom';

function SectionSpacingHandle({ nodeId, edge, onCommit }: {
  nodeId: string;
  edge: SectionSpacingEdge;
  onCommit: NonNullable<AvioPageRendererProps['onSpacingChange']>;
}) {
  const dragRef = React.useRef<{
    pointerId: number;
    startY: number;
    startValue: number;
    value: number;
    scaleY: number;
    section: HTMLElement;
  } | null>(null);
  const [displayValue, setDisplayValue] = React.useState<number | null>(null);
  const property = edge === 'top' ? 'paddingTop' : 'paddingBottom';
  const cssProperty = edge === 'top' ? 'padding-top' : 'padding-bottom';
  const readValue = (section: HTMLElement) => {
    const value = Number.parseFloat(window.getComputedStyle(section)[property]);
    return Number.isFinite(value) ? value : 0;
  };
  const applyValue = (section: HTMLElement, value: number) => {
    section.style.setProperty(cssProperty, value + 'px', 'important');
  };
  const finishDrag = (event: React.PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    drag.section.style.removeProperty(cssProperty);
    setDisplayValue(null);
    if (commit && Math.abs(drag.value - drag.startValue) >= 1) {
      onCommit(nodeId, property, Math.round(drag.value) + 'px');
    }
    event.stopPropagation();
  };
  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const section = event.currentTarget.closest<HTMLElement>('[data-avio-node-id]');
    if (!section) return;
    const rect = section.getBoundingClientRect();
    const scaleY = section.offsetHeight > 0 ? rect.height / section.offsetHeight : 1;
    const startValue = readValue(section);
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startValue,
      value: startValue,
      scaleY: scaleY || 1,
      section,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDisplayValue(Math.round(startValue));
    event.preventDefault();
    event.stopPropagation();
  };
  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const movement = (event.clientY - drag.startY) / drag.scaleY;
    const delta = edge === 'top' ? -movement : movement;
    const nextValue = Math.round(Math.min(480, Math.max(0, drag.startValue + delta)));
    drag.value = nextValue;
    applyValue(drag.section, nextValue);
    setDisplayValue(nextValue);
    event.preventDefault();
    event.stopPropagation();
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    const section = event.currentTarget.closest<HTMLElement>('[data-avio-node-id]');
    if (!section) return;
    const current = readValue(section);
    const increase = edge === 'top' ? event.key === 'ArrowUp' : event.key === 'ArrowDown';
    const next = Math.min(480, Math.max(0, current + (increase ? 4 : -4)));
    onCommit(nodeId, property, next + 'px');
    event.preventDefault();
    event.stopPropagation();
  };
  return (
    <button
      type="button"
      className={'avio-native-section-spacing-handle avio-native-section-spacing-handle--' + edge}
      aria-label={'Adjust section ' + edge + ' spacing. Drag vertically or use arrow keys.'}
      title={'Drag to adjust ' + edge + ' spacing'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => finishDrag(event, true)}
      onPointerCancel={(event) => finishDrag(event, false)}
      onLostPointerCapture={(event) => finishDrag(event, false)}
      onKeyDown={handleKeyDown}
      onClick={(event) => event.stopPropagation()}
    >
      <span aria-hidden="true">↕</span>
      <span>{displayValue === null ? (edge === 'top' ? 'Top space' : 'Bottom space') : displayValue + 'px'}</span>
    </button>
  );
}

function childNodes(node: AvioNode, document: AvioPageDocument, slotName: string, nodeIndexes: Map<string, number>, selectedNodeId?: string | null, resolveAsset?: (assetId: string) => string | undefined, editProps?: Pick<AvioPageRendererProps, 'editing' | 'onInlineEditChange' | 'onInlineEditCommit' | 'onInlineEditCancel' | 'previewMode' | 'onInsertRowAt' | 'onSpacingChange'>, interactive = false, dropTarget?: { nodeId: string; position: 'inside' | 'before' | 'after' } | null): ReactNode[] {
  return (node.slots[slotName] ?? []).map((id) => {
    const child = document.nodes[id];
    return child ? <AvioNodeView key={id} node={child} document={document} nodeIndexes={nodeIndexes} selectedNodeId={selectedNodeId} resolveAsset={resolveAsset} {...editProps} interactive={interactive} dropTarget={dropTarget} /> : null;
  });
}

type NodeViewProps = {
  node: AvioNode;
  document: AvioPageDocument;
  nodeIndexes: Map<string, number>;
  selectedNodeId?: string | null;
  resolveAsset?: (assetId: string) => string | undefined;
  editing?: AvioPageRendererProps['editing'];
  previewMode?: boolean;
  onInlineEditChange?: AvioPageRendererProps['onInlineEditChange'];
  onInlineEditCommit?: AvioPageRendererProps['onInlineEditCommit'];
  onInlineEditCancel?: AvioPageRendererProps['onInlineEditCancel'];
  interactive?: boolean;
  dropTarget?: { nodeId: string; position: 'inside' | 'before' | 'after' } | null;
  onInsertSectionAt?: (index: number) => void;
  onInsertRowAt?: (sectionId: string) => void;
  onSpacingChange?: AvioPageRendererProps['onSpacingChange'];
};

function AvioNodeView({ node, document, nodeIndexes, selectedNodeId, resolveAsset, editing, previewMode = false, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, interactive = false, dropTarget, onInsertSectionAt, onInsertRowAt, onSpacingChange }: NodeViewProps) {
  const common = {
    'data-avio-node-id': node.id,
    'data-avio-node-index': nodeIndexes.get(node.id),
    'data-avio-selected': selectedNodeId === node.id ? 'true' : undefined,
    'data-avio-inline-prop': node.type === 'Heading' ? 'text' : node.type === 'RichText' ? 'content' : node.type === 'Button' ? 'label' : undefined,
    'data-avio-drop-position': dropTarget?.nodeId === node.id ? dropTarget.position : undefined,
    draggable: interactive && node.type !== 'PageRoot' && !editing,
    style: { ...baseStyle(node), ...(node.meta?.hidden ? { display: 'none' } : {}) },
  } as const;

  switch (node.type) {
    case 'PageRoot': {
      const children = node.slots.content ?? [];
      return (
        <div {...common} className="avio-native-page-root">
          {interactive && onInsertSectionAt && !String(children[0] ?? '').startsWith('global_') && <button type="button" className="avio-native-section-insert" onClick={() => onInsertSectionAt(0)} aria-label="Add section at top"><span>＋</span><span>Add section</span></button>}
          {children.map((childId, index) => {
            const child = document.nodes[childId];
            if (!child) return null;
            return (
              <React.Fragment key={childId}>
                <AvioNodeView node={child} document={document} nodeIndexes={nodeIndexes} selectedNodeId={selectedNodeId} resolveAsset={resolveAsset} editing={editing} previewMode={previewMode} onInlineEditChange={onInlineEditChange} onInlineEditCommit={onInlineEditCommit} onInlineEditCancel={onInlineEditCancel} interactive={interactive} dropTarget={dropTarget} onInsertRowAt={onInsertRowAt} onSpacingChange={onSpacingChange} />
                {interactive && onInsertSectionAt && child.type !== 'Footer' && <button type="button" className="avio-native-section-insert" onClick={() => onInsertSectionAt(index + 1)} aria-label="Add section here"><span>＋</span><span>Add section</span></button>}
              </React.Fragment>
            );
          })}
        </div>
      );
    }
    case 'Section': {
      const backgroundAssetId = stringProp(node, 'backgroundAssetId');
      const resolvedBackgroundUrl = backgroundAssetId ? resolveAsset?.(backgroundAssetId) : undefined;
      const safeBackgroundUrl = resolvedBackgroundUrl && /^(https:\/\/|\/(?!\/))[^\s"'()<>\\]+$/i.test(resolvedBackgroundUrl)
        ? resolvedBackgroundUrl
        : undefined;
      const backgroundImage = safeBackgroundUrl
        ? 'url("' + safeBackgroundUrl.replace(/["\\\n\r]/g, '') + '")'
        : undefined;
      return (
        <section {...common} id={stringProp(node, 'anchorId') || undefined} className="avio-native-section" style={{
          background: stringProp(node, 'background', 'transparent'),
          ...baseStyle(node),
          ...(backgroundImage ? {
            backgroundImage,
            backgroundSize: stringProp(node, 'backgroundSize', 'cover'),
            backgroundPosition: stringProp(node, 'backgroundPosition', 'center'),
            backgroundRepeat: 'no-repeat',
          } : {}),
        }}>
          <div className="avio-native-section__inner" style={{ width: '100%', minWidth: 0, maxWidth: stringProp(node, 'contentWidth', '1200px'), marginInline: 'auto' }}>
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}
            {interactive && onInsertRowAt && <button type="button" className="avio-native-layout-insert" onClick={(event) => { event.stopPropagation(); onInsertRowAt(node.id); }} aria-label="Add columns to section" title="Add columns"><span aria-hidden="true">＋</span></button>}
            {interactive && onSpacingChange && <>
              <SectionSpacingHandle nodeId={node.id} edge="top" onCommit={onSpacingChange} />
              <SectionSpacingHandle nodeId={node.id} edge="bottom" onCommit={onSpacingChange} />
            </>}
          </div>
        </section>
      );
    }
    case 'Container':
      return (
        <div {...common} id={stringProp(node, 'anchorId') || undefined} className="avio-native-container" style={{ width: '100%', minWidth: 0, maxWidth: stringProp(node, 'maxWidth', '1200px'), marginInline: 'auto', ...baseStyle(node) }}>
          {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}
        </div>
      );
    case 'Row': {
      const gap = node.props.gap ?? '24px';
      const align = stringProp(node, 'align', 'stretch');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      const styles = baseStyle(node);
      return <div {...common} data-avio-mobile-direction={node.styles?.mobile?.flexDirection ? 'custom' : undefined} className="avio-native-row" style={{ ...styles, display: styles.display ?? 'flex', flexDirection: styles.flexDirection ?? 'row', flexWrap: styles.flexWrap ?? (node.props.wrap === false ? 'nowrap' : 'wrap'), gap: styles.gap ?? gap as CSSProperties['gap'], alignItems: styles.alignItems ?? alignItems }}>{childNodes(node, document, 'columns', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}</div>;
    }
    case 'Column': {
      const styles = baseStyle(node);
      const width = String(styles.width ?? stringProp(node, 'width', '')).trim();
      return <div {...common} data-avio-mobile-width={node.styles?.mobile?.width ? 'custom' : undefined} className="avio-native-column" style={{ ...styles, flex: width && width !== 'auto' ? '0 1 ' + width : '1 1 0', minWidth: 0 }}>{childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}</div>;
    }
    case 'Stack': {
      const direction = stringProp(node, 'direction', 'column');
      const gap = node.props.gap ?? '16px';
      const align = stringProp(node, 'align', 'stretch');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      const styles = baseStyle(node);
      return <div {...common} className="avio-native-stack" style={{ ...styles, display: styles.display ?? 'flex', flexDirection: styles.flexDirection ?? direction as CSSProperties['flexDirection'], gap: styles.gap ?? gap as CSSProperties['gap'], alignItems: styles.alignItems ?? alignItems, ...(node.meta?.hidden ? { display: 'none' } : {}) }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}</div>;
    }
    case 'Grid': {
      const columns = Math.min(6, Math.max(1, Math.round(numberProp(node, 'columns', 3))));
      const gap = node.props.gap ?? '24px';
      const hasMobileGridOverride = Boolean(node.styles?.mobile?.gridTemplateColumns);
      const styles = baseStyle(node);
      return <div {...common} data-avio-mobile-grid={hasMobileGridOverride ? 'true' : undefined} className="avio-native-grid" style={{ ...styles, display: styles.display ?? 'grid', gridTemplateColumns: styles.gridTemplateColumns ?? `repeat(${columns}, minmax(0, 1fr))`, gap: styles.gap ?? gap as CSSProperties['gap'], ...(node.meta?.hidden ? { display: 'none' } : {}) }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}</div>;
    }
    case 'Flex': {
      const direction = stringProp(node, 'direction', 'row');
      const gap = node.props.gap ?? '16px';
      const align = stringProp(node, 'align', 'center');
      const justify = stringProp(node, 'justify', 'start');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      const justifyContent = justify === 'between' ? 'space-between' : justify === 'around' ? 'space-around' : justify === 'center' ? 'center' : justify === 'end' ? 'flex-end' : 'flex-start';
      const styles = baseStyle(node);
      return <div {...common} className="avio-native-flex" style={{ ...styles, display: styles.display ?? 'flex', flexDirection: styles.flexDirection ?? direction as CSSProperties['flexDirection'], flexWrap: styles.flexWrap ?? (node.props.wrap === false ? 'nowrap' : 'wrap'), gap: styles.gap ?? gap as CSSProperties['gap'], alignItems: styles.alignItems ?? alignItems, justifyContent: styles.justifyContent ?? justifyContent, ...(node.meta?.hidden ? { display: 'none' } : {}) }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}</div>;
    }
    case 'Heading': {
      if (editing?.nodeId === node.id && editing.property === 'text') return <textarea {...common} autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); onInlineEditCommit?.(); } }} rows={2} />;
      const level = stringProp(node, 'level', 'h2');
      const text = stringProp(node, 'text', 'Your heading');
      const align = stringProp(node, 'align', 'left');
      const style = { ...baseStyle(node), textAlign: align as CSSProperties['textAlign'] };
      switch (level) {
        case 'h1': return <h1 {...common} style={style}>{text}</h1>;
        case 'h3': return <h3 {...common} style={style}>{text}</h3>;
        case 'h4': return <h4 {...common} style={style}>{text}</h4>;
        case 'h5': return <h5 {...common} style={style}>{text}</h5>;
        case 'h6': return <h6 {...common} style={style}>{text}</h6>;
        default: return <h2 {...common} style={style}>{text}</h2>;
      }
    }
    case 'RichText':
      if (editing?.nodeId === node.id && editing.property === 'content') return <textarea {...common} autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); onInlineEditCommit?.(); } }} rows={4} />;
      return <p {...common}>{stringProp(node, 'content')}</p>;
    case 'Button': {
      if (editing?.nodeId === node.id && editing.property === 'label') return <input {...common} autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} />;
      const href = safeUrl(node.props.url);
      const variant = stringProp(node, 'variant', 'primary');
      const label = stringProp(node, 'label', 'Get started');
      const hoverBackground = stringProp(node, 'hoverBackground');
      const hoverTextColor = stringProp(node, 'hoverTextColor');
      const buttonBaseStyle = { ...common.style };
      const buttonBackground = typeof buttonBaseStyle.backgroundColor === 'string' ? buttonBaseStyle.backgroundColor : undefined;
      const buttonColor = typeof buttonBaseStyle.color === 'string' ? buttonBaseStyle.color : undefined;
      delete buttonBaseStyle.backgroundColor;
      delete buttonBaseStyle.color;
      const buttonStyle = {
        ...buttonBaseStyle,
        ...(buttonBackground ? { '--avio-button-default-background': buttonBackground } : {}),
        ...(buttonColor ? { '--avio-button-default-color': buttonColor } : {}),
        ...(isSafeAvioCssColor(hoverBackground) ? { '--avio-button-hover-background': hoverBackground } : {}),
        ...(isSafeAvioCssColor(hoverTextColor) ? { '--avio-button-hover-color': hoverTextColor } : {}),
      } as CSSProperties;
      if (!href) return <span {...common} style={buttonStyle} className={`avio-native-button avio-native-button--${variant}`}>{label}</span>;
      return <a {...common} style={buttonStyle} className={`avio-native-button avio-native-button--${variant}`} href={href}>{label}</a>;
    }
    case 'Accordion': {
      const items = Array.isArray(node.props.items) ? node.props.items : [];
      const singleOpen = node.props.singleOpen === true;
      return (
        <div {...common} className="avio-native-accordion">
          {items.map((item, index) => {
            if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
            const title = typeof item.title === 'string' ? item.title : '';
            const body = typeof item.body === 'string' ? item.body : '';
            if (!title.trim()) return null;
            return (
              <details key={node.id + '-' + index} name={singleOpen ? 'avio-accordion-' + node.id : undefined} className="avio-native-accordion__item">
                <summary>{title}</summary>
                <div className="avio-native-accordion__body">{body}</div>
              </details>
            );
          })}
        </div>
      );
    }
    case 'PricingTable': {
      const title = stringProp(node, 'title', 'Starter plan');
      const price = stringProp(node, 'price', 'R 999');
      const billingPeriod = stringProp(node, 'billingPeriod');
      const description = stringProp(node, 'description');
      const features = Array.isArray(node.props.features) ? node.props.features.filter((item): item is string => typeof item === 'string') : [];
      const buttonLabel = stringProp(node, 'buttonLabel', 'Choose plan');
      const buttonUrl = safeUrl(node.props.buttonUrl);
      const featured = node.props.featured === true;
      const badgeText = stringProp(node, 'badgeText', 'Popular');
      return (
        <article {...common} className={`avio-native-pricing-card${featured ? ' avio-native-pricing-card--featured' : ''}`} aria-labelledby={'avio-pricing-' + node.id}>
          {featured && badgeText && <span className="avio-native-pricing-card__badge">{badgeText}</span>}
          <h3 id={'avio-pricing-' + node.id}>{title}</h3>
          <p className="avio-native-pricing-card__price"><strong>{price}</strong>{billingPeriod && <span>{billingPeriod}</span>}</p>
          {description && <p className="avio-native-pricing-card__description">{description}</p>}
          <ul>{features.map((feature, index) => <li key={node.id + '-feature-' + index}>{feature}</li>)}</ul>
          {buttonLabel && buttonUrl && <a className="avio-native-button avio-native-button--primary" href={buttonUrl}>{buttonLabel}</a>}
        </article>
      );
    }
    case 'Gallery': {
      const images = Array.isArray(node.props.images) ? node.props.images : [];
      const columns = [2, 3, 4].includes(Number(node.props.columns)) ? Number(node.props.columns) : 3;
      const gap = Number.isInteger(node.props.gap) && Number(node.props.gap) >= 0 && Number(node.props.gap) <= 48 ? Number(node.props.gap) : 16;
      const aspectRatio = ['auto', '1/1', '4/3', '16/9'].includes(String(node.props.aspectRatio)) ? String(node.props.aspectRatio) : '4/3';
      const renderedImages = images.map((item, index) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
        const assetId = typeof item.assetId === 'string' ? item.assetId : '';
        const src = assetId ? resolveAsset?.(assetId) : undefined;
        if (!src) return null;
        const alt = typeof item.alt === 'string' ? item.alt : '';
        const caption = typeof item.caption === 'string' ? item.caption : '';
        return (
          <figure key={assetId + '-' + index} className="avio-native-gallery__item">
            <img src={src} alt={alt} loading="lazy" decoding="async" />
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        );
      }).filter(Boolean);
      return (
        <div {...common} className="avio-native-gallery" style={{
          ...common.style,
          '--avio-gallery-columns': columns,
          '--avio-gallery-gap': gap + 'px',
          '--avio-gallery-aspect-ratio': aspectRatio,
        } as CSSProperties}>
          {renderedImages.length > 0 ? renderedImages : <p className="avio-native-gallery__empty">Add images from this website’s media library.</p>}
        </div>
      );
    }
    case 'CallToAction': {
      const title = stringProp(node, 'title', 'Ready to take the next step?');
      const description = stringProp(node, 'description');
      const buttonLabel = stringProp(node, 'buttonLabel', 'Get started');
      const buttonUrl = safeUrl(node.props.buttonUrl);
      const align = stringProp(node, 'align', 'center');
      return (
        <section {...common} className={`avio-native-cta avio-native-cta--${align}`} style={{
          backgroundColor: stringProp(node, 'background', '#f3f6fa'),
          color: stringProp(node, 'textColor', '#172438'),
          ...baseStyle(node),
        }}>
          <div className="avio-native-cta__inner">
            <h2>{title}</h2>
            {description && <p>{description}</p>}
            {buttonLabel && buttonUrl && <a className="avio-native-button avio-native-button--primary" href={buttonUrl}>{buttonLabel}</a>}
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}
          </div>
        </section>
      );
    }
    case 'Testimonial': {
      const quote = stringProp(node, 'quote', 'A clear, useful customer story goes here.');
      const author = stringProp(node, 'author');
      const role = stringProp(node, 'role');
      const company = stringProp(node, 'company');
      return (
        <figure {...common} className="avio-native-testimonial" style={baseStyle(node)}>
          <blockquote>{quote}</blockquote>
          {(author || role || company) && (
            <figcaption>
              {author && <strong>{author}</strong>}
              {(role || company) && <span>{[role, company].filter(Boolean).join(' · ')}</span>}
            </figcaption>
          )}
        </figure>
      );
    }
    case 'ContactForm': {
      const endpoint = safeUrl(node.props.endpoint) || 'https://aviocloud.space/api/website-builder/enquiries';
      const fields = (Array.isArray(node.props.fields) ? node.props.fields : [])
        .filter((field) => Boolean(field) && typeof field === 'object' && !Array.isArray(field)) as unknown as Array<Record<string, unknown>>;
      const title = stringProp(node, 'title', 'Tell us about your project');
      const description = stringProp(node, 'description');
      const submitLabel = stringProp(node, 'submitLabel', 'Send enquiry');
      const serviceLabel = stringProp(node, 'serviceLabel', 'Website enquiry');
      const disableSubmission = interactive || previewMode;
      const renderedFields = fields.map((field, index) => {
        const name = typeof field.name === 'string' ? field.name : 'field' + index;
        const label = typeof field.label === 'string' ? field.label : 'Field';
        const type = typeof field.type === 'string' ? field.type : 'text';
        const required = field.required === true;
        const placeholder = typeof field.placeholder === 'string' ? field.placeholder : '';
        const options = Array.isArray(field.options) ? (field.options as unknown[]).filter((option): option is string => typeof option === 'string') : [];
        return (
          <label key={name} className="avio-native-contact-form__field">
            <span>{label}{required ? ' *' : ''}</span>
            {type === 'textarea' ? (
              <textarea name={name} placeholder={placeholder} required={required} rows={4} maxLength={4000} />
            ) : type === 'select' ? (
              <select name={name} required={required} defaultValue="">
                <option value="" disabled>Select an option</option>
                {options.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            ) : (
              <input name={name} type={['text', 'email', 'tel', 'number'].includes(type) ? type : 'text'} placeholder={placeholder} required={required} maxLength={500} />
            )}
          </label>
        );
      });
      const submitButton = <button type={disableSubmission ? 'button' : 'submit'} className="avio-native-button avio-native-button--primary" disabled={disableSubmission}>{submitLabel}</button>;
      return (
        <section {...common} className="avio-native-contact-form">
          {title && <h2>{title}</h2>}
          {description && <p>{description}</p>}
          {disableSubmission ? (
            <div className="avio-native-contact-form__preview-fields" role="group" aria-label="Contact form preview">
              {renderedFields}
              {submitButton}
              <p className="avio-native-contact-form__preview-note" role="note">{previewMode ? 'Form submissions are disabled in draft preview.' : 'Form submissions are disabled in the editor.'}</p>
            </div>
          ) : (
            <form action={endpoint} method="POST" acceptCharset="UTF-8">
              <input type="hidden" name="requestedService" value={serviceLabel} />
              <input type="hidden" name="sourcePage" value={stringProp(node, "sourcePage")} />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="avio-native-contact-form__honeypot" />
              {renderedFields}
              {submitButton}
            </form>
          )}
        </section>
      );
    }
    case 'Image': {
      const assetId = stringProp(node, 'assetId');
      const resolved = assetId ? resolveAsset?.(assetId) : undefined;
      // A fresh private-bucket URL from the asset library takes precedence
      // over any URL left in an older document. When an asset ID is present
      // and a resolver is supplied, never fall back to an expired signed URL.
      const src = assetId && resolveAsset
        ? safeUrl(resolved)
        : safeUrl(node.props.src) ?? safeUrl(resolved);
      if (!src) return <div {...common} className="avio-native-image-placeholder" role="img" aria-label={stringProp(node, 'alt', 'Image placeholder')}>Choose an image</div>;
      const alt = stringProp(node, 'alt');
      const caption = stringProp(node, 'caption');
      if (caption) return <figure {...common} className="avio-native-image-figure"><img src={src} alt={alt} loading="lazy" /><figcaption>{caption}</figcaption></figure>;
      return <img {...common} className="avio-native-image" src={src} alt={alt} loading="lazy" />;
    }
    case 'Progress': {
      const value = Math.min(100, Math.max(0, numberProp(node, 'value', 0)));
      const height = Math.min(40, Math.max(2, numberProp(node, 'height', 8)));
      const color = stringProp(node, 'color', '#e65a25');
      const label = stringProp(node, 'label', 'Progress');
      return (
        <div {...common} className="avio-native-progress" style={baseStyle(node)}>
          <div className="avio-native-progress__label"><span>{label}</span><span>{value}%</span></div>
          <div className="avio-native-progress__track" style={{ height }} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
            <span className="avio-native-progress__value" style={{ width: value + '%', backgroundColor: color }} />
          </div>
        </div>
      );
    }
    case 'VideoEmbed': {
      const url = safeUrl(node.props.url);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Video source unavailable</div>;
      return (
        <div {...common} className="avio-native-embed avio-native-embed--video avio-native-video">
          <iframe src={url} title={stringProp(node, 'title', 'Video')} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" />
        </div>
      );
    }
    case 'MapEmbed': {
      const url = safeUrl(node.props.embedUrl);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Map source unavailable</div>;
      return (
        <div {...common} className="avio-native-embed avio-native-embed--map avio-native-map" style={baseStyle(node)}>
          <iframe src={url} title={stringProp(node, 'title', 'Map')} loading="lazy" height={numberProp(node, 'height', 360)} referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" />
        </div>
      );
    }
    case 'Navigation': {
      const links = linkListProp(node, 'links');
      const brandUrl = safeUrl(node.props.logoUrl) ?? '/';
      const style = { ...baseStyle(node), backgroundColor: stringProp(node, 'background', '#ffffff'), color: stringProp(node, 'textColor', '#172438'), ...(node.props.sticky === true ? { position: 'sticky' as const, top: 0, zIndex: 50 } : {}) };
      const layout = stringProp(node, 'layout', 'split');
      return (
        <header {...common} className={`avio-native-navigation avio-native-navigation--${layout}`} style={style}>
          <a className="avio-native-navigation__brand" href={brandUrl} data-avio-node-id={node.id} data-avio-inline-prop="brand">{editing?.nodeId === node.id && editing.property === 'brand' ? <input autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} aria-label="Edit brand name" /> : stringProp(node, 'brand', 'Your brand')}</a>
          <nav aria-label="Main navigation">
            {links.map((link, index) => {
              const href = safeUrl(link.url);
              return href ? <a key={index} href={href}>{link.label}</a> : null;
            })}
          </nav>
          {stringProp(node, 'buttonLabel') && safeUrl(node.props.buttonUrl) && (
            <a className="avio-native-button avio-native-button--primary" href={safeUrl(node.props.buttonUrl)}>{stringProp(node, 'buttonLabel')}</a>
          )}
          <div className="avio-native-global-part-content" style={{ width: '100%', flexBasis: '100%' }}>
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}
          </div>
        </header>
      );
    }
    case 'Footer': {
      const links = linkListProp(node, 'links');
      const style = { ...baseStyle(node), backgroundColor: stringProp(node, 'background', '#101827'), color: stringProp(node, 'textColor', '#ffffff') };
      const layout = stringProp(node, 'layout', 'columns');
      return (
        <footer {...common} className={`avio-native-footer avio-native-footer--${layout}`} style={style}>
          <div className="avio-native-footer__brand">
            <strong data-avio-node-id={node.id} data-avio-inline-prop="brand">{editing?.nodeId === node.id && editing.property === 'brand' ? <input autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} aria-label="Edit brand name" /> : stringProp(node, 'brand', 'Your brand')}</strong>
            {stringProp(node, 'description') && <p>{stringProp(node, 'description')}</p>}
          </div>
          <nav aria-label="Footer navigation">
            {links.map((link, index) => {
              const href = safeUrl(link.url);
              return href ? <a key={index} href={href}>{link.label}</a> : null;
            })}
          </nav>
          {stringProp(node, 'copyright') && <small>{stringProp(node, 'copyright')}</small>}
          <div className="avio-native-global-part-content" style={{ width: '100%', flexBasis: '100%' }}>
            {childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, previewMode, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, onInsertRowAt, onSpacingChange }, interactive, dropTarget)}
          </div>
        </footer>
      );
    }
    case 'Spacer':
      return <div {...common} aria-hidden="true" style={{ ...baseStyle(node), height: numberProp(node, 'size', 32) }} />;
    case 'Divider':
      return <hr {...common} style={{ ...baseStyle(node), border: 0, borderTop: `${numberProp(node, 'thickness', 1)}px solid ${stringProp(node, 'color', '#e2e8f0')}` }} />;
    default:
      return <div {...common} className="avio-native-unsupported">This element is not yet supported in the native renderer.</div>;
  }
}

export function AvioPageRenderer({
  document,
  interactive = false,
  previewMode = false,
  selectedNodeId = null,
  onSelectNode,
  onDeleteNode,
  onDuplicateNode,
  onMoveNodeBy,
  onSpacingChange,
  protectedNodeIds = [],
  resolveAsset,
  onInlineEdit,
  editing,
  onInlineEditChange,
  onInlineEditCommit,
  onInlineEditCancel,
  onMoveNode,
  onInsertComponent,
  onInsertSectionAt,
  onInsertRowAt,
  externalDragType,
  theme,
  className,
}: AvioPageRendererProps) {
  const validation = React.useMemo(() => validateAvioPageDocument(document), [document]);
  const themeValidation = React.useMemo(() => validateAvioSiteTheme(theme ?? {}), [theme]);
  const themeVariables = React.useMemo(() => {
    const vars = createAvioThemeCssVariables(theme);
    const linkColor = typeof document.settings?.linkColor === 'string' && isSafeAvioCssColor(document.settings.linkColor)
      ? document.settings.linkColor.trim()
      : undefined;
    if (linkColor) vars['--avio-color-link'] = linkColor;
    return vars;
  }, [theme, document.settings?.linkColor]);
  const nodeIndexes = React.useMemo(() => new Map(Object.keys(document.nodes).map((id, index) => [id, index])), [document.nodes]);
  const draggingNodeRef = React.useRef<string | null>(null);
  const canvasRef = React.useRef<HTMLDivElement>(null);
  const [dropTarget, setDropTarget] = React.useState<{ nodeId: string; position: 'inside' | 'before' | 'after' } | null>(null);
  const [toolbarTarget, setToolbarTarget] = React.useState<{ nodeId: string; top: number; left: number } | null>(null);
  const handleCanvasMouseMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null;
    if (target?.closest('.avio-native-node-toolbar')) return;
    const element = target?.closest<HTMLElement>('[data-avio-node-id]');
    const nodeId = element?.dataset.avioNodeId;
    const node = nodeId ? document.nodes[nodeId] : undefined;
    if (!nodeId || !element || !node || nodeId === document.rootNodeId || node.meta?.hidden) {
      setToolbarTarget(null);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const canvasRect = canvas.getBoundingClientRect();
    const nodeRect = element.getBoundingClientRect();
    const scaleX = canvas.offsetWidth > 0 ? canvasRect.width / canvas.offsetWidth : 1;
    const scaleY = canvas.offsetHeight > 0 ? canvasRect.height / canvas.offsetHeight : 1;
    const left = Math.min(
      Math.max(4, (nodeRect.left - canvasRect.left) / (scaleX || 1)),
      Math.max(4, canvas.offsetWidth - 176),
    );
    const top = Math.max(4, (nodeRect.top - canvasRect.top) / (scaleY || 1) - 38);
    setToolbarTarget((current) => {
      if (current && current.nodeId === nodeId
        && Math.abs(current.left - left) < 2
        && Math.abs(current.top - top) < 2) return current;
      return { nodeId, top, left };
    });
  };
  const responsiveStyles = React.useMemo(() => responsiveCss(document, nodeIndexes), [document, nodeIndexes]);
  const root = document.nodes[document.rootNodeId];

  const renderTree = (node: AvioNode): ReactNode => {
    const rendered = <AvioNodeView key={node.id} node={node} document={document} nodeIndexes={nodeIndexes} selectedNodeId={selectedNodeId} resolveAsset={resolveAsset} editing={editing} previewMode={previewMode} onInlineEditChange={onInlineEditChange} onInlineEditCommit={onInlineEditCommit} onInlineEditCancel={onInlineEditCancel} interactive={interactive} dropTarget={dropTarget} onInsertSectionAt={onInsertSectionAt} onInsertRowAt={onInsertRowAt} onSpacingChange={onSpacingChange} />;
    return rendered;
  };

  if (!validation.valid || !root) return <div className="avio-native-render-error" role="alert">This page cannot be rendered because its document structure is invalid.</div>;
  if (!themeValidation.valid) return <div className="avio-native-render-error" role="alert">This site theme contains invalid design tokens.</div>;

  return (
    <div className={['avio-native-renderer', className].filter(Boolean).join(' ')} data-avio-renderer style={themeVariables as React.CSSProperties}>
      <style>{`.avio-native-canvas--interactive [data-avio-node-id]{cursor:pointer;transition:outline-color 120ms ease;}.avio-native-canvas--interactive [data-avio-node-id]:hover{outline:1px dashed rgba(34,119,255,.65);outline-offset:2px;}.avio-native-canvas--interactive [data-avio-drop-position=\"before\"]{box-shadow:inset 0 3px #2878ff;}.avio-native-canvas--interactive [data-avio-drop-position=\"after\"]{box-shadow:inset 0 -3px #2878ff;}.avio-native-canvas--interactive [data-avio-drop-position=\"inside\"]{outline:2px solid #2878ff!important;outline-offset:-2px;}.avio-native-canvas--interactive [data-avio-selected=\"true\"]{outline:2px solid #2878ff;outline-offset:2px;}.avio-native-inline-editor{box-sizing:border-box;width:100%;max-width:100%;min-height:2.5em;border:1px solid #2878ff!important;border-radius:4px;background:#fff;color:#172438;padding:8px;font:inherit;resize:vertical;outline:none;}.avio-native-page-root a:not(.avio-native-button){color:var(--avio-color-link,inherit);}.avio-native-page-root .avio-native-navigation a,.avio-native-page-root .avio-native-footer a{color:inherit;text-decoration:none;}@media (max-width:767px){.avio-native-grid:not([data-avio-mobile-grid=\"true\"]){grid-template-columns:minmax(0,1fr)!important;}}\n@media(max-width:767px){.avio-native-row:not([data-avio-mobile-direction="custom"]){flex-direction:column!important;}.avio-native-row:not([data-avio-mobile-direction="custom"])>.avio-native-column:not([data-avio-mobile-width="custom"]){flex:1 1 auto!important;width:100%!important;max-width:100%!important;}.avio-native-row:not([data-avio-mobile-direction="custom"])>.avio-native-column[data-avio-mobile-width="custom"]{flex-basis:auto!important;}.avio-native-row[data-avio-mobile-direction="custom"]>.avio-native-column[data-avio-mobile-width="custom"]{flex-basis:auto!important;}}\n${responsiveStyles}`}</style>
      <div
        ref={canvasRef}
        className={interactive ? 'avio-native-canvas avio-native-canvas--interactive' : 'avio-native-canvas'}
        onMouseMove={interactive ? handleCanvasMouseMove : undefined}
        onMouseLeave={interactive ? () => setToolbarTarget(null) : undefined}
        onClick={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id]');
          const nodeId = element?.dataset.avioNodeId;
          if (target?.closest('input, textarea, .avio-native-section-insert, .avio-native-layout-insert') || target?.closest('[contenteditable="true"]')) return;
          if (nodeId) {
            event.preventDefault();
            event.stopPropagation();
            onSelectNode?.(nodeId);
          }
        } : undefined}
        onDragStart={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          if (target?.closest('input, textarea, [contenteditable="true"]')) { event.preventDefault(); return; }
          const element = target?.closest<HTMLElement>('[data-avio-node-id]');
          const nodeId = element?.dataset.avioNodeId;
          if (!nodeId || nodeId === document.rootNodeId) { event.preventDefault(); return; }
          draggingNodeRef.current = nodeId;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('application/x-avio-node', nodeId);
          event.dataTransfer.setData('text/plain', nodeId);
        } : undefined}
        onDragOver={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id]');
          const targetId = element?.dataset.avioNodeId;
          const sourceId = draggingNodeRef.current || event.dataTransfer.getData('application/x-avio-node');
          const componentType = externalDragType || event.dataTransfer.getData('application/x-avio-component');
          const sourceType = sourceId ? document.nodes[sourceId]?.type : componentType?.startsWith('template:') ? 'Section' : componentType;
          if ((!sourceId && !componentType) || !targetId || sourceId === targetId) { setDropTarget(null); return; }
          const targetNode = document.nodes[targetId];
          if (!targetNode || !sourceType) return;
          const targetDefinition = getAvioComponent(targetNode.type);
          const acceptsInside = targetDefinition && Object.values(targetDefinition.slots).some((slot) => slot.accepts.includes(sourceType));
          const rect = element!.getBoundingClientRect();
          const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
          const position = acceptsInside && ratio > 0.2 && ratio < 0.8 ? 'inside' : ratio < 0.5 ? 'before' : 'after';
          event.preventDefault();
          event.dataTransfer.dropEffect = componentType ? 'copy' : 'move';
          setDropTarget((current) => current?.nodeId === targetId && current.position === position ? current : { nodeId: targetId, position });
        } : undefined}
        onDrop={interactive ? (event) => {
          event.preventDefault();
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id]');
          const targetId = element?.dataset.avioNodeId;
          const sourceId = event.dataTransfer.getData('application/x-avio-node') || draggingNodeRef.current;
          const componentType = externalDragType || event.dataTransfer.getData('application/x-avio-component');
          const sourceType = sourceId
            ? document.nodes[sourceId]?.type
            : componentType?.startsWith('template:') ? 'Section' : componentType;
          const targetNode = targetId ? document.nodes[targetId] : undefined;
          if (targetId && element && targetNode && sourceType) {
            const targetDefinition = getAvioComponent(targetNode.type);
            const acceptsInside = targetDefinition && Object.values(targetDefinition.slots).some((slot) => slot.accepts.includes(sourceType));
            const rect = element.getBoundingClientRect();
            const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
            const position = acceptsInside && ratio > 0.2 && ratio < 0.8 ? 'inside' : ratio < 0.5 ? 'before' : 'after';
            if (sourceId && sourceId !== targetId) {
              onMoveNode?.(sourceId, targetId, position);
            } else if (componentType) {
              onInsertComponent?.(componentType, targetId, position);
            }
          }
          draggingNodeRef.current = null;
          setDropTarget(null);
        } : undefined}
        onDragEnd={interactive ? () => { draggingNodeRef.current = null; setDropTarget(null); } : undefined}
        onDoubleClick={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id][data-avio-inline-prop]');
          const nodeId = element?.dataset.avioNodeId;
          const property = element?.dataset.avioInlineProp;
          const node = nodeId ? document.nodes[nodeId] : undefined;
          const value = node && property ? node.props[property] : undefined;
          if (nodeId && property && typeof value === 'string') {
            event.preventDefault();
            event.stopPropagation();
            onSelectNode?.(nodeId);
            onInlineEdit?.(nodeId, property, value);
          }
        } : undefined}
      >
        {renderTree(root)}
        {interactive && toolbarTarget && document.nodes[toolbarTarget.nodeId] && (() => {
          const targetNode = document.nodes[toolbarTarget.nodeId];
          const protectedNode = protectedNodeIds.includes(targetNode.id) || targetNode.type === 'PageRoot';
          const locked = Boolean(targetNode.meta?.locked);
          return (
            <div
              className="avio-native-node-toolbar"
              style={{ top: toolbarTarget.top, left: toolbarTarget.left }}
              role="toolbar"
              aria-label={(targetNode.meta?.label || getAvioComponent(targetNode.type)?.label || targetNode.type) + ' controls'}
              onMouseDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              <button type="button" aria-label="Edit element" title="Edit settings" onClick={() => onSelectNode?.(targetNode.id)}><Settings2 size={14} /></button>
              {!protectedNode && <>
                <button type="button" aria-label="Duplicate element" title="Duplicate" disabled={locked || !onDuplicateNode} onClick={() => onDuplicateNode?.(targetNode.id)}><Copy size={14} /></button>
                <button type="button" aria-label="Move element up" title="Move up" disabled={locked || !onMoveNodeBy} onClick={() => onMoveNodeBy?.(targetNode.id, -1)}><MoveUp size={14} /></button>
                <button type="button" aria-label="Move element down" title="Move down" disabled={locked || !onMoveNodeBy} onClick={() => onMoveNodeBy?.(targetNode.id, 1)}><MoveDown size={14} /></button>
                <button type="button" className="is-danger" aria-label="Delete element" title="Delete" disabled={locked || !onDeleteNode} onClick={() => onDeleteNode?.(targetNode.id)}><Trash2 size={14} /></button>
              </>}
            </div>
          );
        })()}
      </div>
      {interactive && selectedNodeId && <span className="sr-only" aria-live="polite">Selected element {selectedNodeId}</span>}
    </div>
  );
}
