import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { createEmptyAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { AvioPageRenderer, renderAvioDocumentToHtml, renderAvioSiteToHtml } from '../src/portal/website-builder/engine/renderer';
import { createEmptyAvioSiteManifest } from '../src/portal/website-builder/engine/site';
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
heading.styles = { base: { color: '#172438', fontSize: '52px' }, mobile: { fontSize: '32px', textAlign: 'center' } };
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
assert.ok(markup.includes('href="#contact"'), 'Valid local links must be preserved.');
assert.ok(!markup.includes('javascript:alert'));
assert.ok(markup.includes('Choose an image'), 'Unsafe image sources should render a safe placeholder.');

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

console.log('AVIO native renderer and responsive security checks passed.');
