import assert from 'node:assert/strict';
import { createEmptyAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { exportAvioSite } from '../src/portal/website-builder/engine/export';
import { getAvioComponent } from '../src/portal/website-builder/engine/registry';
import { createEmptyAvioSiteManifest } from '../src/portal/website-builder/engine/site';
import type { AvioNode, AvioPageDocument } from '../src/portal/website-builder/engine/types';

let counter = 0;
const id = () => 'export-' + (++counter);
function addHeading(document: AvioPageDocument, text: string, title: string, description: string): AvioPageDocument {
  const definition = getAvioComponent('Heading');
  if (!definition) throw new Error('Heading component is missing.');
  const heading: AvioNode = {
    id: id(),
    type: 'Heading',
    componentVersion: definition.version,
    props: { ...definition.defaultProps, text, level: 'h1' },
    styles: { base: { fontSize: '48px' } },
    slots: {},
  };
  return {
    ...document,
    settings: { title, seoDescription: description },
    nodes: {
      ...document.nodes,
      [document.rootNodeId]: { ...document.nodes[document.rootNodeId], slots: { content: [heading.id] } },
      [heading.id]: heading,
    },
  };
}

const homeId = 'page-home';
const aboutId = 'page-about';
const homeDocument = addHeading(createEmptyAvioPageDocument(homeId, id), 'Welcome home', '<Home & Co>', 'A description with "quotes" & details.');
const aboutDocument = addHeading(createEmptyAvioPageDocument(aboutId, id), 'About our business', 'About us', 'Learn more about our business.');
const site = createEmptyAvioSiteManifest('site-export', homeId);
site.pageOrder = [aboutId, homeId];
site.settings = { domain: 'https://example.com', language: 'en', faviconUrl: 'https://example.com/favicon.ico' };

const imageDefinition = getAvioComponent('Image');
if (!imageDefinition) throw new Error('Image component is missing.');
const imageNode: AvioNode = {
  id: id(),
  type: 'Image',
  componentVersion: imageDefinition.version,
  props: { ...imageDefinition.defaultProps, assetId: 'asset-export-1', src: '', alt: 'Homepage image' },
  styles: {},
  slots: {},
};
const homeWithAsset: AvioPageDocument = {
  ...homeDocument,
  nodes: {
    ...homeDocument.nodes,
    [homeDocument.rootNodeId]: {
      ...homeDocument.nodes[homeDocument.rootNodeId],
      slots: { content: [...homeDocument.nodes[homeDocument.rootNodeId].slots.content, imageNode.id] },
    },
    [imageNode.id]: imageNode,
  },
};

const output = exportAvioSite(site, [
  { id: aboutId, slug: 'about', title: 'About', document: aboutDocument },
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeWithAsset },
], { generatedAt: '2026-11-26T00:00:00.000Z', resolveAsset: (assetId) => assetId === 'asset-export-1' ? 'https://cdn.example.test/assets/home.webp' : undefined });

assert.equal(output.schemaVersion, 1);
assert.equal(output.siteId, 'site-export');
assert.equal(output.pageCount, 2);
assert.ok(output.totalBytes > 100);
assert.ok(output.files['index.html'].includes('<title>&lt;Home &amp; Co&gt;</title>'));
assert.ok(output.files['index.html'].includes('name="description" content="A description with &quot;quotes&quot; &amp; details."'));
assert.ok(output.files['index.html'].includes('rel="canonical" href="https://example.com/"'));
assert.ok(output.files['index.html'].includes('src="https://cdn.example.test/assets/home.webp"'), 'Published HTML must use durable asset URLs resolved by the deployment pipeline.');
assert.ok(output.files['about/index.html'].includes('<title>About us</title>'));
assert.ok(output.files['sitemap.xml'].includes('https://example.com/about/'));
assert.ok(output.files['robots.txt'].includes('Sitemap: https://example.com/sitemap.xml'));
assert.ok(output.files['404.html'].includes('Page not found'));

assert.throws(() => exportAvioSite(site, [
  { id: aboutId, slug: '../escape', title: 'Invalid', document: aboutDocument },
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeDocument },
]), /Invalid page slug/);

assert.throws(() => exportAvioSite(site, [
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeDocument },
  { id: aboutId, slug: 'about', title: 'About', isHomepage: true, document: aboutDocument },
]), /only one homepage/);

assert.throws(() => exportAvioSite(site, [
  { id: aboutId, slug: 'about', title: 'About', document: aboutDocument },
  { id: 'page-other', slug: 'about', title: 'Duplicate', document: { ...aboutDocument, pageId: 'page-other' } },
]), /Duplicate page slug/);

console.log('AVIO native multi-page static export checks passed.');
