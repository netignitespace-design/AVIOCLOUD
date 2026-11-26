import { validateAvioPageDocument } from './document';
import type { AvioNode, AvioPageDocument, AvioResponsiveStyles, JsonObject, JsonValue } from './types';

type LegacyPageData = {
  root?: { props?: Record<string, unknown> };
  content?: Array<{ type?: string; props?: Record<string, unknown> }>;
};

type IdFactory = () => string;

function asJson(value: unknown): JsonValue | undefined {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) return value.map(asJson).filter((item): item is JsonValue => item !== undefined);
  if (value && typeof value === 'object') {
    const result: Record<string, JsonValue> = Object.create(null);
    const reserved = new Set(['__proto__', 'prototype', 'constructor', 'toString', 'toLocaleString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable']);
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (reserved.has(key)) continue;
      const json = asJson(child);
      if (json !== undefined) result[key] = json;
    }
    return result;
  }
  return undefined;
}

function jsonObject(value: unknown): JsonObject {
  const result = asJson(value);
  return result && typeof result === 'object' && !Array.isArray(result) ? result as JsonObject : {};
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function numeric(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stylesFromLegacy(props: Record<string, unknown>): AvioResponsiveStyles {
  const base: Record<string, string | number> = {};
  const tablet: Record<string, string | number> = {};
  const mobile: Record<string, string | number> = {};
  if (typeof props.avioBackgroundColor === 'string' && props.avioBackgroundColor) base.backgroundColor = props.avioBackgroundColor;
  if (typeof props.avioTextColor === 'string' && props.avioTextColor) base.color = props.avioTextColor;
  if (numeric(props.avioPaddingTop) > 0 || numeric(props.avioPaddingBottom) > 0) base.paddingBlock = `${numeric(props.avioPaddingTop)}px ${numeric(props.avioPaddingBottom)}px`;
  if (numeric(props.avioPaddingInline) > 0) base.paddingInline = `${numeric(props.avioPaddingInline)}px`;
  if (numeric(props.avioBorderRadius) > 0) base.borderRadius = `${numeric(props.avioBorderRadius)}px`;
  if (numeric(props.avioBorderWidth) > 0) base.border = `${numeric(props.avioBorderWidth)}px solid ${text(props.avioBorderColor, '#e2e8f0')}`;
  if (props.avioHideDesktop === true) base.display = 'none';
  if (props.avioHideTablet === true) tablet.display = 'none';
  if (props.avioHideMobile === true) mobile.display = 'none';
  return {
    ...(Object.keys(base).length ? { base } : {}),
    ...(Object.keys(tablet).length ? { tablet } : {}),
    ...(Object.keys(mobile).length ? { mobile } : {}),
  };
}

export type LegacyImportResult = {
  document: AvioPageDocument;
  warnings: string[];
  sourceComponentCount: number;
};

export function importLegacyPuckPage(
  input: unknown,
  pageId: string,
  createId: IdFactory,
): LegacyImportResult {
  const legacy = (input && typeof input === 'object' ? input : {}) as LegacyPageData;
  const rootProps = legacy.root?.props ?? {};
  const nodes: Record<string, AvioNode> = {};
  const warnings: string[] = [];

  const addNode = (
    type: string,
    props: Record<string, unknown> = {},
    styles: AvioResponsiveStyles = {},
    slots: Record<string, string[]> = {},
    label?: string,
  ): string => {
    const id = createId();
    nodes[id] = {
      id,
      type,
      componentVersion: 1,
      props: jsonObject(props),
      styles,
      slots,
      ...(label ? { meta: { label } } : {}),
    };
    return id;
  };

  const heading = (value: string, level = 'h2') => addNode('Heading', { text: value, level, align: 'left' }, {}, {}, 'Heading');
  const paragraph = (value: string) => addNode('RichText', { content: value }, {}, {}, 'Text');
  const button = (label: string, url: string) => addNode('Button', { label, url: url || '#', variant: 'primary' }, {}, {}, 'Button');

  const rootId = createId();
  const rootStyles: AvioResponsiveStyles = {
    base: {
      backgroundColor: text(rootProps.pageBackground, '#ffffff'),
      color: text(rootProps.pageTextColor, '#1e293b'),
      fontFamily: text(rootProps.pageFont, 'Inter, ui-sans-serif, system-ui, sans-serif'),
      width: '100%',
      maxWidth: text(rootProps.pageContentWidth, '100%'),
      marginInline: 'auto',
    },
  };
  const contentIds: string[] = [];

  const importComponent = (component: { type?: string; props?: Record<string, unknown> }): string => {
    const type = text(component.type, 'Unknown');
    const props = component.props ?? {};
    const styles = stylesFromLegacy(props);
    const componentLabel = type.replace(/([A-Z])/g, ' $1').trim();

    if (type === 'Navigation') {
      return addNode('Navigation', {
        brand: text(props.brand, 'Your brand'),
        logoUrl: text(props.logoUrl, '/'),
        links: Array.isArray(props.links) ? props.links : [],
        buttonLabel: text(props.buttonLabel),
        buttonUrl: text(props.buttonUrl, '#contact'),
        background: text(props.background, '#ffffff'),
        textColor: text(props.textColor, '#172438'),
        sticky: props.sticky === true,
      }, styles, {}, 'Navigation');
    }

    if (type === 'FooterSection') {
      return addNode('Footer', {
        brand: text(props.brand, 'Your brand'),
        description: text(props.description),
        links: Array.isArray(props.links) ? props.links : [],
        copyright: text(props.copyright),
        background: text(props.background, '#101827'),
        textColor: text(props.textColor, '#ffffff'),
      }, styles, {}, 'Footer');
    }

    if (type === 'Heading') return addNode('Heading', { text: text(props.text, 'Your heading'), level: text(props.level, 'h2'), align: text(props.align, 'left') }, styles, {}, 'Heading');
    if (type === 'Paragraph') return addNode('RichText', { content: text(props.text) }, styles, {}, 'Text');
    if (type === 'Button') return addNode('Button', { label: text(props.label, 'Learn more'), url: text(props.url, '#'), variant: text(props.variant, 'primary') }, styles, {}, 'Button');
    if (type === 'Image') return addNode('Image', { src: text(props.src, text(props.url)), assetId: text(props.assetId), alt: text(props.alt, text(props.caption, '')) }, styles, {}, 'Image');
    if (type === 'Spacer') return addNode('Spacer', { size: numeric(props.size, 32) }, styles, {}, 'Spacer');
    if (type === 'Divider') return addNode('Divider', { color: text(props.color, '#e2e8f0'), thickness: numeric(props.thickness, 1) }, styles, {}, 'Divider');
    if (type === 'Container') return addNode('Container', { maxWidth: text(props.maxWidth, '1200px') }, styles, { content: [] }, 'Container');
    if (type === 'Columns') return addNode('Grid', { columns: Math.min(6, Math.max(1, numeric(props.columns, 2))), gap: text(props.gap, '24px') }, styles, { items: [] }, 'Columns');

    const childIds: string[] = [];
    const eyebrow = text(props.eyebrow);
    const title = text(props.title, text(props.heading));
    const body = text(props.description, text(props.body, text(props.intro)));
    if (eyebrow) childIds.push(paragraph(eyebrow));
    if (title) childIds.push(heading(title, type === 'HeroSection' ? 'h1' : 'h2'));
    if (body) childIds.push(paragraph(body));

    const featurePairs = [
      ['itemOneTitle', 'itemOneBody'],
      ['itemTwoTitle', 'itemTwoBody'],
      ['itemThreeTitle', 'itemThreeBody'],
      ['itemFourTitle', 'itemFourBody'],
      ['itemFiveTitle', 'itemFiveBody'],
      ['itemSixTitle', 'itemSixBody'],
    ];
    const featureIds = featurePairs.flatMap(([titleKey, bodyKey]) => {
      const featureTitle = text(props[titleKey]);
      const featureBody = text(props[bodyKey]);
      if (!featureTitle && !featureBody) return [];
      const featureChildren = [featureTitle ? heading(featureTitle, 'h3') : '', featureBody ? paragraph(featureBody) : ''].filter(Boolean);
      const stackId = addNode('Stack', { direction: 'column', gap: '8px', align: 'stretch' }, {}, { items: featureChildren }, 'Feature');
      return [stackId];
    });

    if (featureIds.length) {
      const gridId = addNode('Grid', { columns: Math.min(3, featureIds.length), gap: '24px' }, {}, { items: featureIds }, 'Feature grid');
      childIds.push(gridId);
    }

    const buttonLabel = text(props.buttonLabel, text(props.ctaLabel));
    const buttonUrl = text(props.buttonUrl, text(props.ctaUrl, '#contact'));
    if (buttonLabel) childIds.push(button(buttonLabel, buttonUrl));

    if (type === 'ImageGallery' && Array.isArray(props.images)) {
      const images = props.images.flatMap((item) => {
        if (typeof item === 'string') return [addNode('Image', { src: item, alt: '' }, {}, {}, 'Gallery image')];
        if (item && typeof item === 'object') {
          const record = item as Record<string, unknown>;
          return [addNode('Image', { src: text(record.src, text(record.url)), alt: text(record.alt) }, {}, {}, 'Gallery image')];
        }
        return [];
      });
      if (images.length) childIds.push(addNode('Grid', { columns: Math.min(4, images.length), gap: '16px' }, {}, { items: images }, 'Image gallery'));
    }

    const excluded = new Set(['id', 'avioBackgroundColor', 'avioTextColor', 'avioPaddingTop', 'avioPaddingBottom', 'avioPaddingInline', 'avioBorderRadius', 'avioBorderColor', 'avioBorderWidth', 'avioAnchorId', 'avioCustomClass', 'avioHideDesktop', 'avioHideTablet', 'avioHideMobile', 'eyebrow', 'title', 'heading', 'description', 'body', 'intro', 'buttonLabel', 'buttonUrl', 'ctaLabel', 'ctaUrl', ...featurePairs.flat()]);
    const additionalText = Object.entries(props)
      .filter(([key, value]) => !excluded.has(key) && typeof value === 'string' && value.trim())
      .map(([key, value]) => `${key.replace(/([A-Z])/g, ' $1').trim()}: ${value as string}`);
    for (const value of additionalText) childIds.push(paragraph(value));

    if (!childIds.length) childIds.push(paragraph(`${componentLabel} content is preserved for native editing.`));
    const stackId = addNode('Stack', { direction: 'column', gap: '16px', align: 'stretch' }, {}, { items: childIds }, componentLabel + ' content');
    return addNode('Section', {}, styles, { content: [stackId] }, componentLabel);
  };

  for (const component of Array.isArray(legacy.content) ? legacy.content : []) {
    try {
      contentIds.push(importComponent(component ?? {}));
    } catch {
      warnings.push('A legacy component could not be fully converted and was represented by a placeholder.');
    }
  }

  nodes[rootId] = {
    id: rootId,
    type: 'PageRoot',
    componentVersion: 1,
    props: {},
    styles: rootStyles,
    slots: { content: contentIds },
    meta: { label: 'Page' },
  };

  const document: AvioPageDocument = {
    schemaVersion: 1,
    pageId,
    rootNodeId: rootId,
    settings: {
      title: text(rootProps.pageTitle, 'Home'),
      seoDescription: text(rootProps.seoDescription),
      linkColor: text(rootProps.pageLinkColor, '#e65a25'),
      importedFrom: 'puck-legacy',
    },
    nodes,
  };
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) throw new Error('Legacy page conversion produced an invalid native document: ' + validation.issues.map((issue) => issue.message).join(' '));
  return { document, warnings, sourceComponentCount: Array.isArray(legacy.content) ? legacy.content.length : 0 };
}
