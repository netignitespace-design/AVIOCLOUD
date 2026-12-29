import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { isAvioAssetInUse } from '../src/portal/website-builder/engine/assets';
import React from 'react';
import { createEmptyAvioPageDocument, validateAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { AvioPageRenderer, renderAvioDocumentToHtml, renderAvioSiteToHtml } from '../src/portal/website-builder/engine/renderer';
import { createEmptyAvioSiteManifest } from '../src/portal/website-builder/engine/site';
import { createAvioTemplateSubtree } from '../src/portal/website-builder/engine/templates';
import { getAvioComponent } from '../src/portal/website-builder/engine/registry';
import type { AvioNode } from '../src/portal/website-builder/engine/types';

let counter = 0;
const id = () => 'render-' + (++counter);
function node(type: string, nodeId: string, props: Record<string, any> = {}): AvioNode {
  const definition = getAvioComponent(type);
  if (!definition) throw new Error('Missing component: ' + type);
  return {
    id: nodeId,
    type,
    componentVersion: definition.version,
    props: { ...definition.defaultProps, ...props },
    styles: {},
    slots: Object.fromEntries(Object.keys(definition.slots).map((slot) => [slot, []])),
  };
}
let document = createEmptyAvioPageDocument('renderer-page', id);
const rootId = document.rootNodeId;
const section = node('Section', 'section', { background: '#f8fafc', contentWidth: '1180px' });
const heading = node('Heading', 'heading', { text: '<Welcome to AVIO>', level: 'h1' });
heading.styles = { base: { color: '#172438', fontSize: '52px', textAlign: 'right' }, mobile: { fontSize: '32px', textAlign: 'center' } };
const button = node('Button', 'button', { label: 'Get started', url: '#contact', variant: 'primary' });
const image = node('Image', 'image', { src: 'javascript:alert(1)', alt: 'Hero image' });
section.slots.content = ['heading', 'button', 'image'];
document = {
  ...document,
  nodes: {
    ...document.nodes,
    [rootId]: { ...document.nodes[rootId], slots: { content: ['section'] } },
    section,
    heading,
    button,
    image,
  },
};

const markup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document }));
assert.ok(markup.includes('data-avio-node-id="heading"'));
assert.ok(markup.includes('&lt;Welcome to AVIO&gt;'));
assert.ok(markup.includes('@media (max-width: 767px)'));
assert.ok(markup.includes('font-size:32px'));
assert.ok(markup.includes('text-align:right'), 'Base text alignment must render on editable content modules.');
assert.ok(markup.includes('text-align:center !important'), 'Responsive text alignment must override the base style at the selected breakpoint.');
assert.ok(markup.includes('color:#172438'), 'Regular element colour styles must render on content modules.');
assert.ok(markup.includes('href="#contact"'), 'Valid local links must be preserved.');
assert.ok(!markup.includes('javascript:alert'));
assert.ok(markup.includes('Choose an image'), 'Unsafe image sources should render a safe placeholder.');

const headerTemplate = createAvioTemplateSubtree('header-clean-split', id);
const headerDocumentBase = createEmptyAvioPageDocument('renderer-header', id);
const headerDocument = {
  ...headerDocumentBase,
  nodes: {
    ...headerDocumentBase.nodes,
    ...headerTemplate.nodes,
    [headerDocumentBase.rootNodeId]: { ...headerDocumentBase.nodes[headerDocumentBase.rootNodeId], slots: { content: [headerTemplate.rootId] } },
  },
};
const headerMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: headerDocument }));
assert.ok(headerMarkup.includes('avio-native-navigation--builder'), 'Header templates must use the editable global-part layout renderer.');
assert.ok(headerMarkup.includes('class="avio-native-navigation-link"'), 'Header navigation items must render as individual link modules.');
assert.ok(headerMarkup.includes('href="/services"'), 'Individual header link destinations must be preserved.');
assert.ok(headerMarkup.includes('Get in touch'), 'Header CTA must render as an ordinary editable button module.');

const footerTemplate = createAvioTemplateSubtree('footer-columns', id);
const footerDocumentBase = createEmptyAvioPageDocument('renderer-footer', id);
const footerDocument = {
  ...footerDocumentBase,
  nodes: {
    ...footerDocumentBase.nodes,
    ...footerTemplate.nodes,
    [footerDocumentBase.rootNodeId]: { ...footerDocumentBase.nodes[footerDocumentBase.rootNodeId], slots: { content: [footerTemplate.rootId] } },
  },
};
const footerMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: footerDocument }));
assert.ok(footerMarkup.includes('avio-native-footer--builder'), 'Footer templates must use the editable global-part layout renderer.');
assert.ok((footerMarkup.match(/avio-native-navigation-link/g) ?? []).length >= 3, 'Footer links must be separate editable navigation link modules.');


const themeTokenHeading = {
  ...heading,
  styles: {
    base: {
      color: 'var(--avio-color-primary)',
      fontFamily: 'var(--avio-font-heading)',
      backgroundColor: 'var(--avio-color-surface)',
      borderColor: 'var(--avio-color-border)',
      borderWidth: '1px',
      borderStyle: 'solid',
      opacity: 0.9,
    },
  },
};
const themeTokenDocument = {
  ...document,
  nodes: { ...document.nodes, heading: themeTokenHeading },
};
assert.equal(validateAvioPageDocument(themeTokenDocument).valid, true, 'Site theme variables must be accepted as safe style values.');
const themeTokenMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: themeTokenDocument,
  theme: {
    colors: { primary: '#172438', surface: '#f7f8fa', border: '#e2e8f0' },
    typography: { heading: 'Inter, sans-serif' },
    spacing: {},
  },
}));
assert.ok(themeTokenMarkup.includes('var(--avio-color-primary)'), 'Element styles must preserve references to global site colour variables.');
assert.ok(themeTokenMarkup.includes('var(--avio-font-heading)'), 'Element styles must preserve references to global site typography variables.');
assert.ok(themeTokenMarkup.includes('--avio-color-primary:#172438'), 'The site renderer must define theme colour variables consumed by element styling.');
assert.ok(themeTokenMarkup.includes('--avio-space-section:72px'), 'The site renderer must define global spacing variables used by linked padding and margin controls.');
assert.ok(themeTokenMarkup.includes('--avio-radius-card:14px') && themeTokenMarkup.includes('--avio-shadow-card:0 8px 28px rgba(23, 36, 56, 0.08)'), 'The site renderer must define radius and shadow variables for reusable design values.');

const privateAssetDocument = {
  ...document,
  nodes: {
    ...document.nodes,
    image: { ...image, props: { ...image.props, assetId: 'asset-hero-1', src: 'https://expired.example/signed-image' } },
  },
};
const privateAssetMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: privateAssetDocument,
  resolveAsset: (assetId) => assetId === 'asset-hero-1' ? 'https://fresh.example/signed-image' : undefined,
}));
assert.ok(privateAssetMarkup.includes('src="https://fresh.example/signed-image"'), 'The editor must render the freshly signed private asset URL.');
assert.ok(!privateAssetMarkup.includes('expired.example'), 'An expired stored preview URL must never override a fresh private asset URL.');
assert.ok(markup.includes('data-avio-node-id="button"'));

const sectionSpacingDocument = {
  ...document,
  nodes: {
    ...document.nodes,
    section: {
      ...section,
      styles: { base: { paddingTop: '104px', paddingBottom: '56px' }, mobile: { paddingTop: '64px' } },
    },
  },
};
assert.equal(validateAvioPageDocument(sectionSpacingDocument).valid, true, 'Independent section top/bottom spacing must be accepted by the document validator.');
const sectionSpacingMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: sectionSpacingDocument,
  interactive: true,
  onSpacingChange: () => undefined,
}));
assert.ok(sectionSpacingMarkup.includes('padding-top:104px'), 'Section top spacing must render from its document style.');
assert.ok(sectionSpacingMarkup.includes('padding-bottom:56px'), 'Section bottom spacing must render from its document style.');
assert.ok(sectionSpacingMarkup.includes('padding-top:64px'), 'Mobile section spacing overrides must render at the mobile breakpoint.');
assert.ok(sectionSpacingMarkup.includes('avio-native-section-spacing-handle--top'), 'Interactive sections must expose a top spacing handle.');
assert.ok(sectionSpacingMarkup.includes('avio-native-section-spacing-handle--bottom'), 'Interactive sections must expose a bottom spacing handle.');

const nestedSection = node('Section', 'nested-section');
const nestedContainer = node('Container', 'nested-container');
nestedContainer.slots.content = ['nested-section'];
const nestedSpacingDocument = {
  ...document,
  nodes: {
    ...document.nodes,
    section: {
      ...section,
      slots: { ...section.slots, content: [...section.slots.content, 'nested-container'] },
    },
    'nested-container': nestedContainer,
    'nested-section': nestedSection,
  },
};
assert.equal(validateAvioPageDocument(nestedSpacingDocument).valid, true, 'Nested section spacing coverage must use a valid, fully reachable document tree.');
const nestedSpacingMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: nestedSpacingDocument,
  interactive: true,
  onSpacingChange: () => undefined,
}));
assert.ok(nestedSpacingMarkup.includes('avio-native-section-spacing-handle--top'), 'Spacing handles must propagate through nested containers to nested sections.');

const publishedSectionSpacingMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: sectionSpacingDocument }));
assert.ok(!publishedSectionSpacingMarkup.includes('avio-native-section-spacing-handle'), 'Published output must not expose editor spacing handles.');
const protectedSectionSpacingMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: sectionSpacingDocument,
  interactive: true,
  protectedNodeIds: ['section'],
  onSpacingChange: () => undefined,
}));
assert.ok(!protectedSectionSpacingMarkup.includes('avio-native-section-spacing-handle'), 'Protected global-part sections must not expose spacing handles in the composed page editor.');


const ctaNode = node('CallToAction', 'cta', { title: 'Make the next move', description: 'A clear action helps visitors know what to do.', buttonLabel: 'Contact us', buttonUrl: '#contact' });
const testimonialNode = node('Testimonial', 'testimonial', { quote: 'The process was clear and the result was excellent.', author: 'Alex Morgan', role: 'Founder', company: 'Example Co.' });
const contentModuleDocument = {
  ...document,
  nodes: {
    ...document.nodes,
    [rootId]: { ...document.nodes[rootId], slots: { content: ['section', 'cta', 'testimonial'] } },
    cta: ctaNode,
    testimonial: testimonialNode,
  },
};
const galleryNode = node('Gallery', 'gallery', { images: [{ assetId: 'asset-gallery-1', alt: 'Office interior', caption: 'Our workspace' }], columns: 3, gap: 12, aspectRatio: '4/3' });
const galleryDocument = {
  ...contentModuleDocument,
  nodes: { ...contentModuleDocument.nodes, section: { ...section, slots: { content: ['heading', 'button', 'image', 'gallery'] } }, gallery: galleryNode },
};
const galleryMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: galleryDocument,
  resolveAsset: (assetId) => assetId === 'asset-gallery-1' ? 'https://fresh.example/gallery.webp' : undefined,
}));
assert.ok(galleryMarkup.includes('https://fresh.example/gallery.webp'), 'Gallery items must resolve through the website media library.');
assert.ok(galleryMarkup.includes('alt="Office interior"'), 'Gallery items must preserve alternative text.');
assert.ok(galleryMarkup.includes('Our workspace'), 'Gallery items must render captions.');
ctaNode.styles = { base: { textAlign: 'right' } };
const contentModuleMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: contentModuleDocument }));
assert.ok(contentModuleMarkup.includes('Make the next move'), 'Call to action modules must render their heading.');
assert.ok(contentModuleMarkup.includes('avio-native-cta--right'), 'CTA alignment must support right aligned content.');
assert.ok(contentModuleMarkup.includes('align-items:flex-end'), 'CTA layout must align its content group to the selected text alignment.');
assert.ok(contentModuleMarkup.includes('href="#contact"'), 'Call to action modules must preserve safe button destinations.');
assert.ok(contentModuleMarkup.includes('Alex Morgan'), 'Testimonials must render customer attribution.');
assert.ok(contentModuleMarkup.includes('<blockquote>'), 'Testimonials must use semantic blockquote markup.');
const accordionNode = node('Accordion', 'accordion', { items: [{ title: 'Can I change plans?', body: 'Yes, at any time.' }], singleOpen: true });
const pricingNode = node('PricingTable', 'pricing', { title: 'Growth', price: 'R 1,499', billingPeriod: 'per month', features: ['More pages', 'Priority support'], buttonLabel: 'Choose Growth', buttonUrl: '#plans', featured: true, badgeText: 'Recommended' });
const businessModulesDocument = {
  ...contentModuleDocument,
  nodes: {
    ...contentModuleDocument.nodes,
    [rootId]: { ...contentModuleDocument.nodes[rootId], slots: { content: ['section', 'cta', 'testimonial', 'accordion', 'pricing'] } },
    accordion: accordionNode,
    pricing: pricingNode,
  },
};
const businessModulesMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: businessModulesDocument }));
assert.ok(businessModulesMarkup.includes('<details'), 'Accordion modules must use native accessible disclosure elements.');
assert.ok(businessModulesMarkup.includes('Can I change plans?'), 'Accordion question titles must render.');
assert.ok(businessModulesMarkup.includes('R 1,499'), 'Pricing tables must render their price.');
assert.ok(businessModulesMarkup.includes('Priority support'), 'Pricing tables must render their feature list.');
assert.ok(businessModulesMarkup.includes('Recommended'), 'Featured pricing tables must render their badge.');
const hoverButtonDocument = {
  ...document,
  nodes: {
    ...document.nodes,
    button: { ...button, props: { ...button.props, hoverBackground: '#0f766e', hoverTextColor: '#ffffff' } },
  },
};
const hoverButtonMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: hoverButtonDocument }));
assert.ok(hoverButtonMarkup.includes('--avio-button-hover-background:#0f766e'), 'Button hover background must be rendered as a validated style token.');
assert.ok(hoverButtonMarkup.includes('--avio-button-hover-color:#ffffff'), 'Button hover text colour must be rendered as a validated style token.');

const sectionWithBackground = {
  ...document,
  nodes: {
    ...document.nodes,
    section: { ...section, props: { ...section.props, backgroundAssetId: 'asset-section-bg', backgroundSize: 'cover', backgroundPosition: 'center' } },
  },
};
const sectionBackgroundMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: sectionWithBackground,
  resolveAsset: (assetId) => assetId === 'asset-section-bg' ? 'https://fresh.example/section-background.webp' : undefined,
}));
assert.ok(sectionBackgroundMarkup.includes('background-image:url'), 'Section background images must be rendered from the current asset URL.');
assert.ok(sectionBackgroundMarkup.includes('https://fresh.example/section-background.webp'), 'Section backgrounds must resolve from the current site asset library.');
assert.ok(sectionBackgroundMarkup.includes('background-size:cover'), 'Section background sizing must be respected.');
const backgroundAssetSite = createEmptyAvioSiteManifest('renderer-site', document.pageId);
assert.equal(isAvioAssetInUse('asset-section-bg', [sectionWithBackground], backgroundAssetSite), true, 'Section background assets must be protected from deletion while in use.');
assert.equal(isAvioAssetInUse('asset-gallery-1', [galleryDocument], backgroundAssetSite), true, 'Gallery assets must be protected from deletion while in use.');

const html = renderAvioDocumentToHtml(document);
assert.ok(html.startsWith('<!doctype html>'));
assert.ok(html.includes('Get started'));

const publishedAssetDocument = {
  ...document,
  nodes: {
    ...document.nodes,
    image: { ...image, props: { ...image.props, assetId: 'asset-published-1', src: '' } },
  },
};
const publishedSite = createEmptyAvioSiteManifest('renderer-site', publishedAssetDocument.pageId);
const publishedAssetHtml = renderAvioSiteToHtml(
  publishedAssetDocument as any,
  publishedSite,
  (assetId) => assetId === 'asset-published-1' ? 'https://cdn.example.test/assets/hero.webp' : undefined,
);
assert.ok(publishedAssetHtml.includes('src="https://cdn.example.test/assets/hero.webp"'), 'Static publishing must resolve durable asset URLs supplied by the publish pipeline.');
const unsafeStyle = {
  ...document,
  nodes: {
    ...document.nodes,
    heading: { ...heading, styles: { base: { color: 'red};</style><script>alert(1)</script>' } } },
  },
};
const rejected = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: unsafeStyle as any }));
assert.ok(rejected.includes('document structure is invalid'));
assert.throws(() => renderAvioDocumentToHtml(unsafeStyle as any));

// Stage 1 renderer parity: embed/progress classes, linkColor CSS var, and mobile grid collapse.
const gridAuto = node('Grid', 'grid-auto', { columns: 3, gap: '20px' });
const gridOverride = node('Grid', 'grid-override', { columns: 3, gap: '20px' });
gridOverride.styles = { mobile: { gridTemplateColumns: 'repeat(2,minmax(0,1fr))' } };
const progressNode = node('Progress', 'progress-1', { label: 'Completion', value: 75, color: '#2563eb' });
const videoNode = node('VideoEmbed', 'video-1', { title: 'Demo video', url: 'https://www.youtube.com/embed/dQw4w9WgXcQ' });
const mapNode = node('MapEmbed', 'map-1', { title: 'Office map', embedUrl: 'https://www.google.com/maps?q=Cape+Town&output=embed', height: 320 });
const contactFormNode = node('ContactForm', 'contact-form-1', { serviceLabel: 'Property management enquiry' });
const paritySection = node('Section', 'parity-section', { background: '#ffffff', contentWidth: '1200px' });
paritySection.slots.content = ['grid-auto', 'grid-override', 'progress-1', 'video-1', 'map-1', 'contact-form-1'];
const parityDoc = {
  ...createEmptyAvioPageDocument('parity-page', id),
  settings: { title: 'Parity', linkColor: '#c2410c', noIndex: true },
};
parityDoc.nodes = {
  ...parityDoc.nodes,
  [parityDoc.rootNodeId]: { ...parityDoc.nodes[parityDoc.rootNodeId], slots: { content: ['parity-section'] } },
  'parity-section': paritySection,
  'grid-auto': gridAuto,
  'grid-override': gridOverride,
  'progress-1': progressNode,
  'video-1': videoNode,
  'map-1': mapNode,
  'contact-form-1': contactFormNode,
};
const parityMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: parityDoc }));
assert.ok(parityMarkup.includes('--avio-color-link:#c2410c'), 'Document linkColor must bind to --avio-color-link.');
assert.ok(parityMarkup.includes('avio-native-progress__value'), 'Progress value bar must emit .avio-native-progress__value.');
assert.ok(parityMarkup.includes('avio-native-embed avio-native-embed--video avio-native-video'), 'VideoEmbed must emit embed + video classes.');
assert.ok(parityMarkup.includes('avio-native-embed avio-native-embed--map avio-native-map'), 'MapEmbed must emit embed + map classes.');
assert.ok(parityMarkup.includes('action="https://aviocloud.space/api/website-builder/enquiries"'), 'New published website enquiry forms must route to the tenant-aware enquiry endpoint.');
assert.ok(parityMarkup.includes('name="fullName"') && parityMarkup.includes('name="email"') && parityMarkup.includes('name="phone"'), 'Contact forms must include required lead identity fields.');
assert.ok(parityMarkup.includes('.avio-native-grid:not([data-avio-mobile-grid="true"]),.avio-native-grid-layout:not([data-avio-mobile-grid="true"]){grid-template-columns:minmax(0,1fr)!important'), 'Published styles must include mobile grid collapse fallback for Grid modules and nested Grid-enabled containers.');
assert.ok(!parityMarkup.includes('data-avio-node-id="grid-auto" data-avio-mobile-grid="true"'));
assert.ok(parityMarkup.includes('data-avio-mobile-grid="true"'), 'Explicit mobile gridTemplateColumns must opt out of auto collapse.');
const collapsePos = parityMarkup.indexOf('not([data-avio-mobile-grid="true"])');
const overridePos = parityMarkup.indexOf('data-avio-node-id="grid-override"');
assert.ok(collapsePos >= 0 && overridePos > collapsePos);

const unsafeLinkColorDoc = {
  ...parityDoc,
  settings: { ...parityDoc.settings, linkColor: 'javascript:alert(1)' },
};
const unsafeLinkMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: unsafeLinkColorDoc as any }));
assert.ok(unsafeLinkMarkup.includes('document structure is invalid'), 'Unsafe linkColor must fail document validation.');


const resizeBase = createEmptyAvioPageDocument('renderer-resize', id);
const resizeSection = node('Section', 'resize-section');
const resizeRow = node('Row', 'resize-row');
const resizeColumnA = node('Column', 'resize-column-a');
const resizeColumnB = node('Column', 'resize-column-b');
resizeColumnA.styles = { tablet: { width: '60%', flexGrow: 0, flexShrink: 1, flexBasis: '60%', alignSelf: 'center', paddingLeft: '12px' } };
resizeRow.slots.columns = ['resize-column-a', 'resize-column-b'];
resizeSection.slots.content = ['resize-row'];
const resizeDocument = {
  ...resizeBase,
  nodes: {
    ...resizeBase.nodes,
    [resizeBase.rootNodeId]: { ...resizeBase.nodes[resizeBase.rootNodeId], slots: { content: ['resize-section'] } },
    'resize-section': resizeSection,
    'resize-row': resizeRow,
    'resize-column-a': resizeColumnA,
    'resize-column-b': resizeColumnB,
  },
};
assert.equal(validateAvioPageDocument(resizeDocument).valid, true, 'The expanded flex, spacing and individual alignment properties must validate.');
const resizeMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: resizeDocument,
  interactive: true,
  onResizeColumn: () => undefined,
}));
assert.equal((resizeMarkup.match(/avio-native-column-resize/g) ?? []).length, 1, 'Interactive two-column rows must render one resize handle between the columns.');
const nestedGridContainer = node('Container', 'nested-grid-container');
nestedGridContainer.styles = { base: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } };
resizeSection.slots.content = ['nested-grid-container'];
const nestedGridDocument = {
  ...resizeBase,
  nodes: {
    ...resizeBase.nodes,
    [resizeBase.rootNodeId]: { ...resizeBase.nodes[resizeBase.rootNodeId], slots: { content: ['resize-section'] } },
    'resize-section': resizeSection,
    'nested-grid-container': nestedGridContainer,
  },
};
const nestedGridMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: nestedGridDocument,
  interactive: true,
  onResizeGrid: () => undefined,
}));
assert.ok(nestedGridMarkup.includes('avio-native-grid-layout') && nestedGridMarkup.includes('avio-native-grid-resize-overlay'), 'Containers using the visual Grid layout mode must render direct track resize handles.');
const flexAlignmentNode = node('Flex', 'flex-alignment-node');
flexAlignmentNode.props = { ...flexAlignmentNode.props, align: 'start' };
const flexAlignmentDocument = {
  ...resizeBase,
  nodes: {
    ...resizeBase.nodes,
    [resizeBase.rootNodeId]: { ...resizeBase.nodes[resizeBase.rootNodeId], slots: { content: ['flex-alignment-node'] } },
    'flex-alignment-node': flexAlignmentNode,
  },
};
const flexAlignmentMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: flexAlignmentDocument }));
assert.ok(flexAlignmentMarkup.includes('align-items:flex-start'), 'Flex node alignment props must remain distinct from content text alignment.');

assert.ok(resizeMarkup.includes('flex-basis:60% !important'), 'Responsive column widths must override the flex basis used by the renderer.');
const publishedResizeMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: resizeDocument }));
assert.ok(!publishedResizeMarkup.includes('avio-native-column-resize'), 'Column resize handles must not appear on published or non-interactive output.');

console.log('AVIO native renderer and responsive security checks passed.');
