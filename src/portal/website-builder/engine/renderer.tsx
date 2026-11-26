import React, { type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { validateAvioPageDocument } from './document';
import { avioComponentRegistry } from './registry';
import type { AvioNode, AvioPageDocument, AvioStyleProperties, AvioStyleProperty, AvioStyleValue } from './types';

export type AvioRenderMode = 'editor' | 'published';

export type AvioPageRendererProps = {
  document: AvioPageDocument;
  mode?: AvioRenderMode;
  className?: string;
};

type RenderContext = {
  document: AvioPageDocument;
  mode: AvioRenderMode;
  classes: Map<string, string>;
};

const UNIT_LESS = new Set<AvioStyleProperty>(['fontWeight', 'lineHeight']);
const ALLOWED_URL_PROTOCOL = /^(https?:|mailto:|tel:)/i;

function cssIdentifier(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/^-+/, '').slice(0, 60) || 'page';
}

function stableHash(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function safeUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const url = value.trim();
  if (!url || /[\u0000-\u001f\u007f]/.test(url)) return undefined;
  if (url.startsWith('//')) return undefined;
  if (ALLOWED_URL_PROTOCOL.test(url)) return url;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) return undefined;
  return url;
}

function cssName(property: string) {
  return property.replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
}

function cssValue(property: AvioStyleProperty, value: AvioStyleValue) {
  if (typeof value === 'number') return UNIT_LESS.has(property) ? String(value) : value + 'px';
  const normalized = value.trim();
  if (normalized.includes('\\') || /[;{}<>\u0000-\u001f\u007f]/.test(normalized) || /url\s*\(|expression\s*\(|javascript\s*:|@import|<\/style/i.test(normalized)) return 'initial';
  return normalized;
}

function propStyles(node: AvioNode): AvioStyleProperties {
  const props = node.props;
  switch (node.type) {
    case 'Section':
      return {
        background: typeof props.background === 'string' ? props.background : 'transparent',
      };
    case 'Container':
      return {
        width: '100%',
        maxWidth: typeof props.maxWidth === 'string' ? props.maxWidth : '1200px',
        marginInline: 'auto',
      };
    case 'Stack':
      return {
        display: 'flex',
        flexDirection: props.direction === 'row' ? 'row' : 'column',
        gap: typeof props.gap === 'number' || typeof props.gap === 'string' ? props.gap : '16px',
        alignItems: props.align === 'center' ? 'center' : props.align === 'end' ? 'flex-end' : props.align === 'start' ? 'flex-start' : 'stretch',
      };
    case 'Grid': {
      const columns = typeof props.columns === 'number' ? Math.max(1, Math.min(6, Math.trunc(props.columns))) : 3;
      return {
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap: typeof props.gap === 'number' || typeof props.gap === 'string' ? props.gap : '24px',
      };
    }
    case 'Flex':
      return {
        display: 'flex',
        flexDirection: props.direction === 'column' ? 'column' : 'row',
        flexWrap: props.wrap === false ? 'nowrap' : 'wrap',
        gap: typeof props.gap === 'number' || typeof props.gap === 'string' ? props.gap : '16px',
        alignItems: props.align === 'center' ? 'center' : props.align === 'end' ? 'flex-end' : props.align === 'start' ? 'flex-start' : 'stretch',
        justifyContent: props.justify === 'center' ? 'center' : props.justify === 'end' ? 'flex-end' : props.justify === 'between' ? 'space-between' : props.justify === 'around' ? 'space-around' : 'flex-start',
      };
    case 'Heading':
      return { textAlign: props.align === 'center' ? 'center' : props.align === 'right' ? 'right' : 'left' };
    case 'Image':
      return { width: '100%', objectFit: props.fit === 'contain' ? 'contain' : 'cover' };
    case 'Spacer':
      return { height: typeof props.size === 'number' ? props.size : 32 };
    case 'Divider':
      return { border: 0, borderTop: `${typeof props.thickness === 'number' ? props.thickness : 1}px solid ${typeof props.color === 'string' ? props.color : '#e2e8f0'}` };
    default:
      return {};
  }
}

function responsiveDefaults(node: AvioNode, breakpoint: 'tablet' | 'mobile'): AvioStyleProperties {
  if (node.type === 'Grid') {
    const baseColumns = typeof node.props.columns === 'number' ? Math.max(1, Math.min(6, Math.trunc(node.props.columns))) : 3;
    return { gridTemplateColumns: `repeat(${breakpoint === 'mobile' ? 1 : Math.min(2, baseColumns)}, minmax(0, 1fr))` };
  }
  if ((node.type === 'Stack' || node.type === 'Flex') && node.props.direction === 'row' && breakpoint === 'mobile') {
    return { flexDirection: 'column', alignItems: 'stretch' };
  }
  return {};
}

function collectCss(document: AvioPageDocument, classes: Map<string, string>, scope: string) {
  const baseRules: string[] = [];
  const tabletRules: string[] = [];
  const mobileRules: string[] = [];

  for (const node of Object.values(document.nodes)) {
    const className = classes.get(node.id);
    if (!className) continue;
    const selector = '.' + scope + ' .' + className;
    const base = { ...propStyles(node), ...(node.styles.base || {}) };
    const tablet = { ...responsiveDefaults(node, 'tablet'), ...(node.styles.tablet || {}) };
    const mobile = { ...responsiveDefaults(node, 'mobile'), ...(node.styles.mobile || {}) };
    const toDeclarations = (styles: AvioStyleProperties) => Object.entries(styles)
      .map(([key, value]) => `${cssName(key)}:${cssValue(key as AvioStyleProperty, value)}`)
      .join(';');
    const baseCss = toDeclarations(base);
    const tabletCss = toDeclarations(tablet);
    const mobileCss = toDeclarations(mobile);
    if (baseCss) baseRules.push(`${selector}{${baseCss}}`);
    if (tabletCss) tabletRules.push(`${selector}{${tabletCss}}`);
    if (mobileCss) mobileRules.push(`${selector}{${mobileCss}}`);
  }

  return [
    '.' + scope + ',.' + scope + ' *{box-sizing:border-box}',
    '.' + scope + ' .avio-page{width:100%;min-height:100%;margin:0 auto}',
    '.' + scope + ' .avio-page img{display:block;max-width:100%;height:auto}',
    '.' + scope + ' .avio-page figure{margin:0}',
    '.' + scope + ' .avio-page a{color:inherit}',
    '.' + scope + ' .avio-page .avio-button{display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none;cursor:pointer}',
    '.' + scope + ' .avio-page .avio-button--primary{background:#172438;color:#fff;padding:12px 20px;border-radius:8px}',
    '.' + scope + ' .avio-page .avio-button--secondary{background:#eef2f7;color:#172438;padding:12px 20px;border-radius:8px}',
    '.' + scope + ' .avio-page .avio-button--outline{border:1px solid currentColor;padding:11px 19px;border-radius:8px}',
    '.' + scope + ' .avio-page .avio-button--text{padding:8px 0}',
    '.' + scope + ' .avio-page .avio-image-placeholder{display:grid;min-height:180px;place-items:center;background:#f1f4f8;color:#7b8798;font:12px sans-serif}',
    ...baseRules,
    '@media(max-width:1024px){' + tabletRules.join('') + '}',
    '@media(max-width:640px){' + mobileRules.join('') + '}',
  ].join('\n');
}

function childrenFor(node: AvioNode, context: RenderContext): ReactNode[] {
  return Object.values(node.slots).flatMap((ids) => ids.map((id) => renderNode(context.document.nodes[id], context)));
}

function nodeAttributes(node: AvioNode, context: RenderContext) {
  return {
    className: [context.classes.get(node.id), 'avio-component-' + cssIdentifier(node.type)].filter(Boolean).join(' '),
    'data-avio-node-id': node.id,
    'data-avio-component': node.type,
    'data-avio-locked': node.meta?.locked ? 'true' : undefined,
    'data-avio-hidden': node.meta?.hidden ? 'true' : undefined,
  };
}

function renderNode(node: AvioNode, context: RenderContext): ReactNode {
  if (!node || node.meta?.hidden) return null;
  const children = childrenFor(node, context);
  const attributes = nodeAttributes(node, context);
  const props = node.props;

  switch (node.type) {
    case 'PageRoot':
      return <main {...attributes} data-avio-page={context.document.pageId}>{children}</main>;
    case 'Section': {
      const contentWidth = typeof props.contentWidth === 'string' && cssValue('maxWidth', props.contentWidth) !== 'initial' ? props.contentWidth : '1200px';
      return <section {...attributes}><div style={{ width: '100%', maxWidth: contentWidth, marginInline: 'auto' }}>{children}</div></section>;
    }
    case 'Container':
    case 'Stack':
    case 'Grid':
    case 'Flex':
      return <div {...attributes}>{children}</div>;
    case 'Heading': {
      const level = typeof props.level === 'string' && /^h[1-6]$/.test(props.level) ? props.level : 'h2';
      const text = typeof props.text === 'string' ? props.text : '';
      return React.createElement(level, attributes, text);
    }
    case 'RichText':
      return <p {...attributes}>{typeof props.content === 'string' ? props.content : ''}</p>;
    case 'Button': {
      const href = safeUrl(props.url) || '#';
      const variant = typeof props.variant === 'string' && ['primary', 'secondary', 'outline', 'text'].includes(props.variant) ? props.variant : 'primary';
      return <a {...attributes} href={href} className={attributes.className + ' avio-button avio-button--' + variant}>{typeof props.label === 'string' ? props.label : 'Learn more'}</a>;
    }
    case 'Image': {
      const src = safeUrl(props.src);
      const alt = typeof props.alt === 'string' ? props.alt : '';
      if (!src) return <div {...attributes} className={attributes.className + ' avio-image-placeholder'} role="img" aria-label={alt || 'Image placeholder'}>Choose an image</div>;
      return <figure {...attributes}><img src={src} alt={alt} loading="lazy" decoding="async" />{typeof props.caption === 'string' && props.caption ? <figcaption>{props.caption}</figcaption> : null}</figure>;
    }
    case 'Spacer':
      return <div {...attributes} aria-hidden="true" />;
    case 'Divider':
      return <hr {...attributes} />;
    default:
      return null;
  }
}

export function AvioPageRenderer({ document, mode = 'published', className }: AvioPageRendererProps) {
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) {
    return <div className="avio-render-error" role="alert">This page could not be rendered because its document is invalid.</div>;
  }

  const classes = new Map<string, string>();
  let index = 0;
  const visit = (nodeId: string) => {
    const node = document.nodes[nodeId];
    if (!node) return;
    classes.set(nodeId, `avio-node-${index++}`);
    for (const children of Object.values(node.slots)) children.forEach(visit);
  };
  visit(document.rootNodeId);

  const context: RenderContext = { document, mode, classes };
  const scope = 'avio-page-' + cssIdentifier(document.pageId) + '-' + stableHash(document.pageId);
  const markup = renderNode(document.nodes[document.rootNodeId], context);
  return (
    <div className={['avio-render-surface', scope, className].filter(Boolean).join(' ')} data-avio-render-mode={mode}>
      <style>{collectCss(document, classes, scope)}</style>
      <div className="avio-page">{markup}</div>
    </div>
  );
}

export function renderAvioDocumentToHtml(document: AvioPageDocument) {
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) throw new Error('Cannot render invalid AVIO page: ' + validation.issues.map((issue) => issue.message).join(' '));
  return '<!doctype html>' + renderToStaticMarkup(<AvioPageRenderer document={document} mode="published" />);
}
