"use client";

import React from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { AvioNode, AvioPageDocument, AvioSiteTheme, AvioStyleProperty } from './types';
import { createAvioThemeCssVariables, validateAvioSiteTheme } from './theme';
import { validateAvioPageDocument } from './document';
import { getAvioComponent } from './registry';

export type AvioPageRendererProps = {
  document: AvioPageDocument;
  interactive?: boolean;
  selectedNodeId?: string | null;
  onSelectNode?: (nodeId: string) => void;
  resolveAsset?: (assetId: string) => string | undefined;
  onInlineEdit?: (nodeId: string, property: string, value: string) => void;
  editing?: { nodeId: string; property: string; value: string } | null;
  onInlineEditChange?: (value: string) => void;
  onInlineEditCommit?: () => void;
  onInlineEditCancel?: () => void;
  onMoveNode?: (sourceId: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
  onInsertComponent?: (type: string, targetId: string, position: 'inside' | 'before' | 'after') => void;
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
  return (node.styles?.base ?? {}) as CSSProperties;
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

function childNodes(node: AvioNode, document: AvioPageDocument, slotName: string, nodeIndexes: Map<string, number>, selectedNodeId?: string | null, resolveAsset?: (assetId: string) => string | undefined, editProps?: Pick<AvioPageRendererProps, 'editing' | 'onInlineEditChange' | 'onInlineEditCommit' | 'onInlineEditCancel'>, interactive = false, dropTarget?: { nodeId: string; position: 'inside' | 'before' | 'after' } | null): ReactNode[] {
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
  onInlineEditChange?: AvioPageRendererProps['onInlineEditChange'];
  onInlineEditCommit?: AvioPageRendererProps['onInlineEditCommit'];
  onInlineEditCancel?: AvioPageRendererProps['onInlineEditCancel'];
  interactive?: boolean;
  dropTarget?: { nodeId: string; position: 'inside' | 'before' | 'after' } | null;
};

function AvioNodeView({ node, document, nodeIndexes, selectedNodeId, resolveAsset, editing, onInlineEditChange, onInlineEditCommit, onInlineEditCancel, interactive = false, dropTarget }: NodeViewProps) {
  const common = {
    'data-avio-node-id': node.id,
    'data-avio-node-index': nodeIndexes.get(node.id),
    'data-avio-selected': selectedNodeId === node.id ? 'true' : undefined,
    'data-avio-inline-prop': node.type === 'Heading' ? 'text' : node.type === 'RichText' ? 'content' : node.type === 'Button' ? 'label' : node.type === 'Navigation' || node.type === 'Footer' ? 'brand' : undefined,
    'data-avio-drop-position': dropTarget?.nodeId === node.id ? dropTarget.position : undefined,
    draggable: interactive && node.type !== 'PageRoot' && !editing,
    style: baseStyle(node),
  } as const;

  switch (node.type) {
    case 'PageRoot':
      return <div {...common} className="avio-native-page-root">{childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, onInlineEditChange, onInlineEditCommit, onInlineEditCancel }, interactive, dropTarget)}</div>;
    case 'Section':
      return <section {...common} className="avio-native-section">{childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, onInlineEditChange, onInlineEditCommit, onInlineEditCancel }, interactive, dropTarget)}</section>;
    case 'Container':
      return <div {...common} className="avio-native-container">{childNodes(node, document, 'content', nodeIndexes, selectedNodeId, resolveAsset, { editing, onInlineEditChange, onInlineEditCommit, onInlineEditCancel }, interactive, dropTarget)}</div>;
    case 'Stack': {
      const direction = stringProp(node, 'direction', 'column');
      const gap = node.props.gap ?? '16px';
      const align = stringProp(node, 'align', 'stretch');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      return <div {...common} className="avio-native-stack" style={{ ...baseStyle(node), display: 'flex', flexDirection: direction as CSSProperties['flexDirection'], gap: gap as CSSProperties['gap'], alignItems }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, onInlineEditChange, onInlineEditCommit, onInlineEditCancel }, interactive, dropTarget)}</div>;
    }
    case 'Grid': {
      const columns = Math.min(6, Math.max(1, Math.round(numberProp(node, 'columns', 3))));
      const gap = node.props.gap ?? '24px';
      return <div {...common} className="avio-native-grid" style={{ ...baseStyle(node), display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: gap as CSSProperties['gap'] }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, onInlineEditChange, onInlineEditCommit, onInlineEditCancel }, interactive, dropTarget)}</div>;
    }
    case 'Flex': {
      const direction = stringProp(node, 'direction', 'row');
      const gap = node.props.gap ?? '16px';
      const align = stringProp(node, 'align', 'center');
      const justify = stringProp(node, 'justify', 'start');
      const alignItems = align === 'start' ? 'flex-start' : align === 'end' ? 'flex-end' : align === 'center' ? 'center' : 'stretch';
      const justifyContent = justify === 'between' ? 'space-between' : justify === 'around' ? 'space-around' : justify === 'center' ? 'center' : justify === 'end' ? 'flex-end' : 'flex-start';
      return <div {...common} className="avio-native-flex" style={{ ...baseStyle(node), display: 'flex', flexDirection: direction as CSSProperties['flexDirection'], flexWrap: node.props.wrap === false ? 'nowrap' : 'wrap', gap: gap as CSSProperties['gap'], alignItems, justifyContent }}>{childNodes(node, document, 'items', nodeIndexes, selectedNodeId, resolveAsset, { editing, onInlineEditChange, onInlineEditCommit, onInlineEditCancel }, interactive, dropTarget)}</div>;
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
      if (!href) return <span {...common} className={`avio-native-button avio-native-button--${variant}`}>{label}</span>;
      return <a {...common} className={`avio-native-button avio-native-button--${variant}`} href={href}>{label}</a>;
    }
    case 'Image': {
      const assetId = stringProp(node, 'assetId');
      const resolved = assetId ? resolveAsset?.(assetId) : undefined;
      const src = safeUrl(node.props.src) ?? safeUrl(resolved);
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
            <span style={{ width: value + '%', backgroundColor: color }} />
          </div>
        </div>
      );
    }
    case 'VideoEmbed': {
      const url = safeUrl(node.props.url);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Video source unavailable</div>;
      return (
        <div {...common} className="avio-native-video">
          <iframe src={url} title={stringProp(node, 'title', 'Video')} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" />
        </div>
      );
    }
    case 'MapEmbed': {
      const url = safeUrl(node.props.embedUrl);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Map source unavailable</div>;
      return (
        <div {...common} className="avio-native-map" style={baseStyle(node)}>
          <iframe src={url} title={stringProp(node, 'title', 'Map')} loading="lazy" height={numberProp(node, 'height', 360)} referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-popups" />
        </div>
      );
    }
    case 'Navigation': {
      const links = linkListProp(node, 'links');
      const brandUrl = safeUrl(node.props.logoUrl) ?? '/';
      const style = { ...baseStyle(node), backgroundColor: stringProp(node, 'background', '#ffffff'), color: stringProp(node, 'textColor', '#172438') };
      const layout = stringProp(node, 'layout', 'split');
      return (
        <header {...common} className={`avio-native-navigation avio-native-navigation--${layout}`} style={style}>
          <a className="avio-native-navigation__brand" href={brandUrl}>{editing?.nodeId === node.id && editing.property === 'brand' ? <input autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} aria-label="Edit brand name" /> : stringProp(node, 'brand', 'Your brand')}</a>
          <nav aria-label="Main navigation">
            {links.map((link, index) => {
              const href = safeUrl(link.url);
              return href ? <a key={index} href={href}>{link.label}</a> : null;
            })}
          </nav>
          {stringProp(node, 'buttonLabel') && safeUrl(node.props.buttonUrl) && (
            <a className="avio-native-button avio-native-button--primary" href={safeUrl(node.props.buttonUrl)}>{stringProp(node, 'buttonLabel')}</a>
          )}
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
            <strong>{editing?.nodeId === node.id && editing.property === 'brand' ? <input autoFocus className="avio-native-inline-editor" value={editing.value} onChange={(event) => onInlineEditChange?.(event.target.value)} onBlur={() => onInlineEditCommit?.()} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); onInlineEditCancel?.(); } else if (event.key === 'Enter') { event.preventDefault(); onInlineEditCommit?.(); } }} aria-label="Edit brand name" /> : stringProp(node, 'brand', 'Your brand')}</strong>
            {stringProp(node, 'description') && <p>{stringProp(node, 'description')}</p>}
          </div>
          <nav aria-label="Footer navigation">
            {links.map((link, index) => {
              const href = safeUrl(link.url);
              return href ? <a key={index} href={href}>{link.label}</a> : null;
            })}
          </nav>
          {stringProp(node, 'copyright') && <small>{stringProp(node, 'copyright')}</small>}
        </footer>
      );
    }
    case 'Progress': {
      const value = Math.min(100, Math.max(0, numberProp(node, 'value', 75)));
      const height = Math.min(40, Math.max(2, numberProp(node, 'height', 8)));
      const color = stringProp(node, 'color', '#e65a25');
      return (
        <div {...common} className="avio-native-progress">
          <div className="avio-native-progress__label"><span>{stringProp(node, 'label', 'Progress')}</span><span>{value}%</span></div>
          <div className="avio-native-progress__track" role="progressbar" aria-label={stringProp(node, 'label', 'Progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} style={{ height, backgroundColor: '#e8edf3' }}>
            <div className="avio-native-progress__value" style={{ width: value + '%', height: '100%', backgroundColor: color, borderRadius: 'inherit' }} />
          </div>
        </div>
      );
    }
    case 'VideoEmbed': {
      const url = safeEmbedUrl(node.props.url, ['youtube.com', 'www.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com', 'player.vimeo.com']);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Add a secure YouTube or Vimeo embed URL</div>;
      return <div {...common} className="avio-native-embed avio-native-embed--video"><iframe src={url} title={stringProp(node, 'title', 'Video')} loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" /></div>;
    }
    case 'MapEmbed': {
      const url = safeEmbedUrl(node.props.embedUrl, ['google.com', 'www.google.com', 'maps.google.com']);
      if (!url) return <div {...common} className="avio-native-embed-placeholder">Add a secure Google Maps embed URL</div>;
      const height = Math.min(800, Math.max(180, numberProp(node, 'height', 360)));
      return <div {...common} className="avio-native-embed avio-native-embed--map"><iframe src={url} title={stringProp(node, 'title', 'Map')} loading="lazy" height={height} referrerPolicy="no-referrer-when-downgrade" sandbox="allow-scripts allow-same-origin allow-popups" /></div>;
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
  selectedNodeId = null,
  onSelectNode,
  resolveAsset,
  onInlineEdit,
  editing,
  onInlineEditChange,
  onInlineEditCommit,
  onInlineEditCancel,
  onMoveNode,
  onInsertComponent,
  externalDragType,
  theme,
  className,
}: AvioPageRendererProps) {
  const validation = React.useMemo(() => validateAvioPageDocument(document), [document]);
  const themeValidation = React.useMemo(() => validateAvioSiteTheme(theme ?? {}), [theme]);
  const themeVariables = React.useMemo(() => createAvioThemeCssVariables(theme), [theme]);
  const nodeIndexes = React.useMemo(() => new Map(Object.keys(document.nodes).map((id, index) => [id, index])), [document.nodes]);
  const draggingNodeRef = React.useRef<string | null>(null);
  const [dropTarget, setDropTarget] = React.useState<{ nodeId: string; position: 'inside' | 'before' | 'after' } | null>(null);
  const responsiveStyles = React.useMemo(() => responsiveCss(document, nodeIndexes), [document, nodeIndexes]);
  const root = document.nodes[document.rootNodeId];

  const renderTree = (node: AvioNode): ReactNode => {
    const rendered = <AvioNodeView key={node.id} node={node} document={document} nodeIndexes={nodeIndexes} selectedNodeId={selectedNodeId} resolveAsset={resolveAsset} editing={editing} onInlineEditChange={onInlineEditChange} onInlineEditCommit={onInlineEditCommit} onInlineEditCancel={onInlineEditCancel} interactive={interactive} dropTarget={dropTarget} />;
    return rendered;
  };

  if (!validation.valid || !root) return <div className="avio-native-render-error" role="alert">This page cannot be rendered because its document structure is invalid.</div>;
  if (!themeValidation.valid) return <div className="avio-native-render-error" role="alert">This site theme contains invalid design tokens.</div>;

  return (
    <div className={['avio-native-renderer', className].filter(Boolean).join(' ')} data-avio-renderer style={themeVariables as React.CSSProperties}>
      <style>{`.avio-native-canvas--interactive [data-avio-node-id]{cursor:pointer;transition:outline-color 120ms ease;}.avio-native-canvas--interactive [data-avio-node-id]:hover{outline:1px dashed rgba(34,119,255,.65);outline-offset:2px;}.avio-native-canvas--interactive [data-avio-drop-position=\"before\"]{box-shadow:inset 0 3px #2878ff;}.avio-native-canvas--interactive [data-avio-drop-position=\"after\"]{box-shadow:inset 0 -3px #2878ff;}.avio-native-canvas--interactive [data-avio-drop-position=\"inside\"]{outline:2px solid #2878ff!important;outline-offset:-2px;}.avio-native-canvas--interactive [data-avio-selected=\"true\"]{outline:2px solid #2878ff;outline-offset:2px;}.avio-native-inline-editor{box-sizing:border-box;width:100%;max-width:100%;min-height:2.5em;border:1px solid #2878ff!important;border-radius:4px;background:#fff;color:#172438;padding:8px;font:inherit;resize:vertical;outline:none;}\n${responsiveStyles}`}</style>
      <div
        className={interactive ? 'avio-native-canvas avio-native-canvas--interactive' : 'avio-native-canvas'}
        onClick={interactive ? (event) => {
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id]');
          const nodeId = element?.dataset.avioNodeId;
          if (target?.closest('input, textarea, [contenteditable=\"true\"]')) return;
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
          const sourceType = sourceId ? document.nodes[sourceId]?.type : componentType;
          if ((!sourceId && !componentType) || !targetId || sourceId === targetId) { setDropTarget(null); return; }
          const targetNode = document.nodes[targetId];
          if (!targetNode || !sourceType) return;
          const targetDefinition = getAvioComponent(targetNode.type);
          const acceptsInside = targetDefinition && Object.values(targetDefinition.slots).some((slot) => slot.accepts.includes(sourceType));
          const rect = element!.getBoundingClientRect();
          const ratio = rect.height > 0 ? (event.clientY - rect.top) / rect.height : 0.5;
          const position = acceptsInside && ratio > 0.2 && ratio < 0.8 ? 'inside' : ratio < 0.5 ? 'before' : 'after';
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
          setDropTarget((current) => current?.nodeId === targetId && current.position === position ? current : { nodeId: targetId, position });
        } : undefined}
        onDrop={interactive ? (event) => {
          event.preventDefault();
          const target = event.target as HTMLElement | null;
          const element = target?.closest<HTMLElement>('[data-avio-node-id]');
          const targetId = element?.dataset.avioNodeId;
          const sourceId = event.dataTransfer.getData('application/x-avio-node') || draggingNodeRef.current;
          const componentType = externalDragType || event.dataTransfer.getData('application/x-avio-component');
          if (sourceId && targetId && sourceId !== targetId && dropTarget?.nodeId === targetId) {
            onMoveNode?.(sourceId, targetId, dropTarget.position);
          } else if (componentType && targetId && dropTarget?.nodeId === targetId) {
            onInsertComponent?.(componentType, targetId, dropTarget.position);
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
      </div>
      {interactive && selectedNodeId && <span className="sr-only" aria-live="polite">Selected element {selectedNodeId}</span>}
    </div>
  );
}
