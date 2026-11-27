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
], { generatedAt: '2026-11-26T00:00:00.000Z', assets: [{ id: 'asset-export-1', fileName: 'home.png', mimeType: 'image/png', content: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }] });

assert.equal(output.schemaVersion, 1);
assert.equal(output.siteId, 'site-export');
assert.equal(output.pageCount, 2);
assert.ok(output.totalBytes > 100);
const readText = (path: string) => { const file = output.files[path]; assert.equal(typeof file, 'string'); return file as string; };
assert.ok(readText('index.html').includes('<title>&lt;Home &amp; Co&gt;</title>'));
assert.ok(readText('index.html').includes('name="description" content="A description with &quot;quotes&quot; &amp; details."'));
assert.ok(readText('index.html').includes('rel="canonical" href="https://example.com/"'));
assert.ok(readText('index.html').includes('src="/assets/asset-export-1/home.png"'), 'Exported page HTML must reference the packaged private image asset.');
assert.ok(output.files['assets/asset-export-1/home.png'] instanceof Uint8Array, 'Private image bytes must be included in the export artifact.');

const cdnOutput = exportAvioSite(site, [
  { id: aboutId, slug: 'about', title: 'About', document: aboutDocument },
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeWithAsset },
], {
  resolveAsset: (assetId) => assetId === 'asset-export-1' ? 'https://cdn.example.test/assets/home.webp' : undefined,
});
assert.ok((cdnOutput.files['index.html'] as string).includes('src="https://cdn.example.test/assets/home.webp"'), 'Published HTML must support durable external asset URLs.');
assert.throws(() => exportAvioSite(site, [
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeWithAsset },
]), /Missing asset/);
assert.throws(() => exportAvioSite(site, [
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeWithAsset },
], {
  assets: [{ id: 'asset-export-1', fileName: 'home.jpg', mimeType: 'image/jpeg', content: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) }],
}), /do not match/);
assert.ok(readText('about/index.html').includes('<title>About us</title>'));
assert.ok(readText('sitemap.xml').includes('https://example.com/about/'));
assert.ok(readText('robots.txt').includes('Sitemap: https://example.com/sitemap.xml'));
assert.ok(readText('404.html').includes('Page not found'));
assert.ok(readText('404.html').includes('.avio-native-page-root'), '404.html must include AVIO_PUBLISHED_STYLES.');
assert.ok(readText('404.html').includes('--avio-color-background'), '404.html must include site theme CSS variables.');

// Stage 1 export checks: OpenGraph/Twitter, noIndex exclusion, bare domain canonical URLs.
const hiddenDoc: AvioPageDocument = {
  ...aboutDocument,
  pageId: 'page-hidden',
  settings: { title: 'Private Preview', seoDescription: 'Internal page', noIndex: true },
};
const seoSite = createEmptyAvioSiteManifest('site-seo', homeId);
seoSite.pageOrder = [homeId, 'page-hidden'];
seoSite.settings = {
  siteName: 'AVIO Co',
  description: 'Default site description.',
  domain: 'example.com',
  language: 'en-ZA',
  faviconUrl: 'https://example.com/favicon.ico',
  socialImageUrl: 'https://example.com/og-cover.png',
};
const seoOutput = exportAvioSite(seoSite, [
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeWithAsset },
  { id: 'page-hidden', slug: 'hidden', title: 'Hidden', document: hiddenDoc },
], {
  resolveAsset: (assetId) => assetId === 'asset-export-1' ? 'https://cdn.example.test/assets/home.webp' : undefined,
});
const seoHomeHtml = seoOutput.files['index.html'] as string;
const seoHiddenHtml = seoOutput.files['hidden/index.html'] as string;
const seoSitemap = seoOutput.files['sitemap.xml'] as string;
assert.ok(seoHomeHtml.includes('rel="canonical" href="https://example.com/"'), 'Bare domain must normalize to https:// canonical URL.');
assert.ok(seoHomeHtml.includes('<meta property="og:url" content="https://example.com/"'));
assert.ok(seoHomeHtml.includes('<meta property="og:image" content="https://example.com/og-cover.png"'));
assert.ok(seoHomeHtml.includes('<meta name="twitter:card" content="summary_large_image"'));
assert.ok(seoHomeHtml.includes('<meta name="twitter:title" content="&lt;Home &amp; Co&gt;"'));
assert.ok(seoHiddenHtml.includes('<meta name="robots" content="noindex, nofollow"'), 'noIndex page must emit noindex meta tag.');
assert.ok(!seoSitemap.includes('/hidden/'), 'noIndex page must be excluded from sitemap.xml.');
assert.ok(seoSitemap.includes('https://example.com/'), 'Indexed homepage must appear in sitemap.xml.');

const httpSite = createEmptyAvioSiteManifest('site-http', homeId);
httpSite.settings = { domain: 'http://example.com' };
assert.throws(() => exportAvioSite(httpSite, [
  { id: homeId, slug: 'home', title: 'Home', isHomepage: true, document: homeDocument },
]), /HTTPS domain URL/i);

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
