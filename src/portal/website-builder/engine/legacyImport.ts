import { validateAvioPageDocument } from './document';
import type { AvioNode, AvioPageDocument, AvioResponsiveStyles, JsonObject, JsonValue } from './types';

type LegacyComponentData = { type?: string; props?: Record<string, unknown>; content?: LegacyComponentData[]; [key: string]: unknown };
type LegacyPageData = {
  root?: { props?: Record<string, unknown> };
  content?: LegacyComponentData[];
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
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return fallback;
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

export function importLegacyWebsitePage(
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

  const importComponent = (component: LegacyComponentData): string => {
    const type = text(component.type, 'Unknown');
    const props = component.props ?? {};
    const styles = stylesFromLegacy(props);
    const componentLabel = type.replace(/([A-Z])/g, ' $1').trim();
    const knownLegacyTypes = new Set(['Navigation', 'FooterSection', 'Heading', 'Paragraph', 'Button', 'Image', 'Spacer', 'Divider', 'Container', 'Columns', 'StatsBar', 'Testimonials', 'FaqSection', 'PricingTable', 'ContactSection', 'ProgressBar', 'VideoEmbed', 'MapEmbed', 'ImageGallery', 'IconList', 'SocialLinks', 'HeroSection', 'TextSection', 'FeatureGrid', 'CallToAction']);
    if (!knownLegacyTypes.has(type)) warnings.push('Unsupported legacy component "' + type + '" was converted to an editable text and layout placeholder.');
    const importChildren = (value: unknown): string[] => Array.isArray(value)
      ? value.filter((item): item is LegacyComponentData => !!item && typeof item === 'object').map((item) => importComponent(item))
      : value && typeof value === 'object' && Array.isArray((value as Record<string, unknown>).content)
        ? importChildren((value as Record<string, unknown>).content)
        : [];
    const nestedContent = importChildren(component.content ?? props.content);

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
        layout: ['centered'].includes(text(props.variant)) ? 'centered' : ['minimal', 'compact', 'mobile-first'].includes(text(props.variant)) ? 'minimal' : text(props.variant) === 'pill' ? 'pill' : 'split',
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
        layout: ['minimal', 'compact'].includes(text(props.variant)) ? 'minimal' : text(props.variant) === 'centered' ? 'centered' : text(props.variant) === 'agency' ? 'split' : 'columns',
      }, styles, {}, 'Footer');
    }

    if (type === 'Heading') return addNode('Heading', { text: text(props.text, 'Your heading'), level: text(props.level, 'h2'), align: text(props.align, 'left') }, styles, {}, 'Heading');
    if (type === 'Paragraph') return addNode('RichText', { content: text(props.text) }, styles, {}, 'Text');
    if (type === 'Button') return addNode('Button', { label: text(props.label, 'Learn more'), url: text(props.url, '#'), variant: text(props.variant, 'primary') }, styles, {}, 'Button');
    if (type === 'Image') return addNode('Image', { src: text(props.src, text(props.url)), assetId: text(props.assetId), alt: text(props.alt, text(props.caption, '')) }, styles, {}, 'Image');
    if (type === 'Spacer') return addNode('Spacer', { size: numeric(props.size, 32) }, styles, {}, 'Spacer');
    if (type === 'Divider') return addNode('Divider', { color: text(props.color, '#e2e8f0'), thickness: numeric(props.thickness, 1) }, styles, {}, 'Divider');
    if (type === 'Container') {
      const layout = text(props.layout, 'column');
      const childIds = nestedContent;
      const layoutNode = layout === 'grid'
        ? addNode('Grid', { columns: Math.min(6, Math.max(1, numeric(props.columns, 2))), gap: numeric(props.gap, 24) + 'px' }, {}, { items: childIds }, 'Container grid')
        : layout === 'row'
          ? addNode('Flex', { direction: 'row', gap: numeric(props.gap, 24) + 'px', wrap: true, align: text(props.alignment, 'stretch') === 'center' ? 'center' : 'stretch', justify: 'start' }, {}, { items: childIds }, 'Container row')
          : addNode('Stack', { direction: 'column', gap: numeric(props.gap, 24) + 'px', align: 'stretch' }, {}, { items: childIds }, 'Container stack');
      return addNode('Container', { maxWidth: text(props.maxWidth, '1200px') }, styles, { content: [layoutNode] }, 'Container');
    }
    if (type === 'Columns') {
      const count = text(props.columnCount, '2') === '3' ? 3 : 2;
      const columns = [
        importChildren(props.leftColumn ?? component.leftColumn),
        ...(count === 3 ? [importChildren(props.middleColumn ?? component.middleColumn)] : []),
        importChildren(props.rightColumn ?? component.rightColumn),
      ];
      const columnNodes = columns.map((items, index) => addNode('Stack', { direction: 'column', gap: numeric(props.gap, 24) + 'px', align: 'stretch' }, {}, { items }, 'Column ' + (index + 1)));
      return addNode('Grid', { columns: count, gap: numeric(props.gap, 24) + 'px' }, styles, { items: columnNodes }, 'Columns');
    }
    if (type === 'StatsBar') {
      const items = Array.isArray(props.items) ? props.items : [];
      const cards = items.slice(0, 6).map((item, index) => {
        const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
        const value = heading(text(record.value, '100+'), 'h2');
        const label = paragraph(text(record.label, 'Statistic'));
        return addNode('Stack', { direction: 'column', gap: '6px', align: 'center' }, {}, { items: [value, label] }, 'Statistic ' + (index + 1));
      });
      const grid = addNode('Grid', { columns: Math.max(1, cards.length), gap: '24px' }, {}, { items: cards }, 'Statistics');
      return addNode('Section', {}, styles, { content: [grid] }, 'Statistics');
    }
    if (type === 'Testimonials') {
      const cards = (Array.isArray(props.items) ? props.items : []).slice(0, 9).map((item, index) => {
        const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
        const quote = paragraph(text(record.quote, 'Add a customer quote.'));
        const name = heading(text(record.name, 'Client name'), 'h4');
        const role = paragraph(text(record.role, ''));
        return addNode('Stack', { direction: 'column', gap: '12px', align: 'stretch' }, { base: { padding: '24px', border: '1px solid #e2e8f0', borderRadius: '14px', backgroundColor: '#ffffff' } }, { items: [quote, name, role] }, 'Testimonial ' + (index + 1));
      });
      const title = heading(text(props.title, 'What our clients say'));
      const grid = addNode('Grid', { columns: Math.min(3, Math.max(1, cards.length)), gap: '18px' }, {}, { items: cards }, 'Testimonials');
      const stack = addNode('Stack', { direction: 'column', gap: '24px', align: 'stretch' }, {}, { items: [title, grid] }, 'Testimonials content');
      return addNode('Section', {}, styles, { content: [stack] }, 'Testimonials');
    }
    if (type === 'FaqSection') {
      const items = (Array.isArray(props.items) ? props.items : []).slice(0, 20);
      const children = [heading(text(props.title, 'Frequently asked questions'))];
      items.forEach((item, index) => {
        const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
        children.push(heading(text(record.question, 'Question ' + (index + 1)), 'h3'));
        children.push(paragraph(text(record.answer, 'Add an answer to this question.')));
      });
      const stack = addNode('Stack', { direction: 'column', gap: '14px', align: 'stretch' }, {}, { items: children }, 'FAQ list');
      return addNode('Section', {}, styles, { content: [stack] }, 'FAQ');
    }
    if (type === 'PricingTable') {
      const plans = (Array.isArray(props.items) ? props.items : []).slice(0, 4).map((item, index) => {
        const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
        const features = text(record.features).split('\\n').map((line) => line.trim()).filter(Boolean).map((line) => paragraph('✓ ' + line));
        const items = [
          heading(text(record.name, 'Plan ' + (index + 1)), 'h3'),
          heading(text(props.currency, 'R') + text(record.price, '0') + (record.period ? ' / ' + text(record.period) : ''), 'h2'),
          paragraph(text(record.description)),
          ...features,
          button(text(record.buttonLabel, 'Choose plan'), text(record.buttonUrl, '#contact')),
        ];
        return addNode('Stack', { direction: 'column', gap: '12px', align: 'stretch' }, { base: { padding: '26px', border: record.featured === true ? '2px solid #172438' : '1px solid #e2e8f0', borderRadius: '16px', backgroundColor: '#ffffff' } }, { items }, 'Pricing plan ' + (index + 1));
      });
      const title = heading(text(props.title, 'Simple, transparent pricing'));
      const grid = addNode('Grid', { columns: Math.min(3, Math.max(1, plans.length)), gap: '18px' }, {}, { items: plans }, 'Pricing plans');
      const stack = addNode('Stack', { direction: 'column', gap: '24px', align: 'stretch' }, {}, { items: [title, grid] }, 'Pricing content');
      return addNode('Section', {}, styles, { content: [stack] }, 'Pricing');
    }
    if (type === 'ContactSection') {
      const items = [heading(text(props.title, 'Contact us'))];
      if (text(props.email)) items.push(paragraph('Email · ' + text(props.email)));
      if (text(props.phone)) items.push(paragraph('Phone · ' + text(props.phone)));
      if (text(props.location)) items.push(paragraph('Location · ' + text(props.location)));
      const stack = addNode('Stack', { direction: 'column', gap: '14px', align: 'stretch' }, {}, { items }, 'Contact details');
      return addNode('Section', {}, styles, { content: [stack] }, 'Contact');
    }
    if (type === 'ProgressBar') {
      return addNode('Progress', { label: text(props.title, 'Progress'), value: Math.min(100, Math.max(0, numeric(props.value, 0))), color: text(props.color, '#e65a25'), height: 8 }, styles, {}, 'Progress bar');
    }
    if (type === 'VideoEmbed') {
      const rawUrl = text(props.url);
      let url = rawUrl;
      try {
        const parsed = new URL(rawUrl);
        const host = parsed.hostname.toLowerCase();
        if (parsed.protocol === 'https:' && host === 'youtu.be') url = 'https://www.youtube.com/embed/' + parsed.pathname.slice(1);
        else if (parsed.protocol === 'https:' && (host === 'www.youtube.com' || host === 'youtube.com') && parsed.pathname === '/watch') url = 'https://www.youtube.com/embed/' + (parsed.searchParams.get('v') ?? '');
        else if (parsed.protocol === 'https:' && (host === 'vimeo.com' || host === 'www.vimeo.com')) {
          const videoId = parsed.pathname.startsWith('/') ? parsed.pathname.slice(1) : parsed.pathname;
          if (videoId && Number.isInteger(Number(videoId))) url = 'https://player.vimeo.com/video/' + videoId;
        }
      } catch { warnings.push('A video URL could not be parsed and needs review.'); }
      let safeVideo = false;
      try {
        const parsed = new URL(url);
        const host = parsed.hostname.toLowerCase();
        safeVideo = parsed.protocol === 'https:' && (
          ((host === 'www.youtube.com' || host === 'youtube.com') && parsed.pathname.startsWith('/embed/')) ||
          (host === 'player.vimeo.com' && parsed.pathname.startsWith('/video/'))
        );
      } catch { safeVideo = false; }
      if (!safeVideo) { warnings.push('A video embed was replaced with a placeholder because its source was not an approved YouTube or Vimeo URL.'); return paragraph('Video embed needs a valid YouTube or Vimeo URL.'); }
      return addNode('VideoEmbed', { url, title: text(props.title, 'Video') }, styles, {}, 'Video');
    }
    if (type === 'MapEmbed') {
      const embedUrl = text(props.embedUrl);
      let safeMap = false;
      try {
        const parsed = new URL(embedUrl);
        const host = parsed.hostname.toLowerCase();
        const validHost = host === 'www.google.com' || host === 'google.com' || host === 'maps.google.com';
        safeMap = parsed.protocol === 'https:' && validHost && parsed.pathname.startsWith('/maps') && (parsed.pathname.includes('/embed') || parsed.searchParams.get('output') === 'embed');
      } catch { safeMap = false; }
      if (!safeMap) { warnings.push('A map embed was replaced with a placeholder because its source was not an approved Google Maps URL.'); return paragraph('Map embed needs a valid Google Maps embed URL.'); }
      return addNode('MapEmbed', { embedUrl, title: text(props.title, 'Map'), height: Math.min(800, Math.max(180, numeric(props.height, 360))) }, styles, {}, 'Map');
    }
    if (type === 'ImageGallery') {
      const items = Array.isArray(props.items) ? props.items : Array.isArray(props.images) ? props.images : [];
      const cards = items.slice(0, 24).map((item, index) => {
        const record: Record<string, unknown> = item && typeof item === 'object' ? item as Record<string, unknown> : { src: item };
        const image = addNode('Image', { src: text(record.src, text(record.url)), alt: text(record.alt) }, {}, {}, 'Gallery image');
        const caption = text(record.caption);
        const children = caption ? [image, paragraph(caption)] : [image];
        return addNode('Stack', { direction: 'column', gap: '6px', align: 'stretch' }, {}, { items: children }, 'Gallery item ' + (index + 1));
      });
      return addNode('Grid', { columns: Math.min(4, Math.max(1, numeric(props.columns, 3))), gap: '16px' }, styles, { items: cards }, 'Image gallery');
    }
    if (type === 'IconList') {
      const cards = (Array.isArray(props.items) ? props.items : []).slice(0, 16).map((item, index) => {
        const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
        const icon = paragraph(text(record.icon, '✓'));
        const title = heading(text(record.title, 'Feature'), 'h3');
        const body = paragraph(text(record.body));
        return addNode('Stack', { direction: 'column', gap: '8px', align: 'stretch' }, {}, { items: [icon, title, body] }, 'Feature ' + (index + 1));
      });
      const title = heading(text(props.title, 'What you can expect'));
      const grid = addNode('Grid', { columns: 2, gap: '18px' }, {}, { items: cards }, 'Feature list');
      const stack = addNode('Stack', { direction: 'column', gap: '20px', align: 'stretch' }, {}, { items: [title, grid] }, 'Icon list content');
      return addNode('Section', {}, styles, { content: [stack] }, 'Icon list');
    }
    if (type === 'SocialLinks') {
      const links = (Array.isArray(props.items) ? props.items : []).slice(0, 12).flatMap((item) => {
        const record = item && typeof item === 'object' ? item as Record<string, unknown> : {};
        const url = text(record.url);
        return url ? [button(text(record.network, 'Social profile'), url)] : [];
      });
      const stack = addNode('Flex', { direction: 'row', gap: '10px', wrap: true, align: 'center', justify: 'start' }, {}, { items: links }, 'Social links');
      return addNode('Section', {}, styles, { content: [stack] }, text(props.title, 'Social links'));
    }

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

    childIds.push(...nestedContent);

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
      importedFrom: 'legacy-website-builder',
    },
    nodes,
  };
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) throw new Error('Legacy page conversion produced an invalid native document: ' + validation.issues.map((issue) => issue.message).join(' '));
  const countComponents = (value: unknown, seen = new Set<object>()): number => {
    if (Array.isArray(value)) return value.reduce((total, item) => total + countComponents(item, seen), 0);
    if (!value || typeof value !== 'object' || seen.has(value as object)) return 0;
    seen.add(value as object);
    const record = value as Record<string, unknown>;
    const props = record.props && typeof record.props === 'object' ? record.props as Record<string, unknown> : {};
    const isComponent = typeof record.type === 'string';
    return (isComponent ? 1 : 0)
      + countComponents(record.content, seen)
      + countComponents(props.content, seen)
      + countComponents(props.leftColumn, seen)
      + countComponents(props.middleColumn, seen)
      + countComponents(props.rightColumn, seen);
  };
  return { document, warnings, sourceComponentCount: countComponents(legacy.content) };
}
