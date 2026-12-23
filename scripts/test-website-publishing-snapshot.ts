import assert from 'node:assert/strict';
import { createEmptyAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { getAvioComponent } from '../src/portal/website-builder/engine/registry';
import { createEmptyAvioSiteManifest } from '../src/portal/website-builder/engine/site';
import type { AvioNode, AvioPageDocument } from '../src/portal/website-builder/engine/types';
import { buildWebsitePublishingSnapshot } from '../server/websitePublishingSnapshot';

const siteId = '123e4567-e89b-42d3-a456-426614174000';
const pageId = '223e4567-e89b-42d3-a456-426614174001';
let counter = 0;
const createId = () => 'snapshot-node-' + (++counter);
const document = createEmptyAvioPageDocument(pageId, createId);
const site = createEmptyAvioSiteManifest(siteId, pageId);
const page = {
  id: pageId,
  slug: 'home',
  title: 'Home',
  is_homepage: true,
  sort_order: 0,
  draft_data: document,
};
const emptyAssets: Array<{ id: string; storage_path: string; file_name: string; mime_type: string; size_bytes: number }> = [];

const first = await buildWebsitePublishingSnapshot({
  siteId,
  manifest: site,
  pages: [page],
  assets: emptyAssets,
  downloadAsset: async () => { throw new Error('No asset download should be requested.'); },
  generatedAt: '2026-12-23T00:00:00.000Z',
});
const second = await buildWebsitePublishingSnapshot({
  siteId,
  manifest: site,
  pages: [page],
  assets: emptyAssets,
  downloadAsset: async () => { throw new Error('No asset download should be requested.'); },
  generatedAt: '2026-12-24T00:00:00.000Z',
});
assert.equal(first.exportSha256, second.exportSha256, 'The digest must not depend on release creation time.');
assert.ok(first.files['index.html']);
assert.ok(first.files['404.html']);
assert.equal(first.pageCount, 1);
assert.ok(first.releaseManifest.pages);

await assert.rejects(() => buildWebsitePublishingSnapshot({
  siteId,
  manifest: { ...site, schemaVersion: 99 },
  pages: [page],
  assets: emptyAssets,
  downloadAsset: async () => new Uint8Array(),
}), /manifest failed validation/);

const imageDefinition = getAvioComponent('Image');
assert.ok(imageDefinition);
const imageNode: AvioNode = {
  id: createId(),
  type: 'Image',
  componentVersion: imageDefinition.version,
  props: { ...imageDefinition.defaultProps, assetId: 'asset-1', src: '', alt: 'Hero image' },
  styles: {},
  slots: {},
};
const imageDocument: AvioPageDocument = {
  ...document,
  nodes: {
    ...document.nodes,
    [document.rootNodeId]: {
      ...document.nodes[document.rootNodeId],
      slots: { content: [imageNode.id] },
    },
    [imageNode.id]: imageNode,
  },
};
const imagePage = { ...page, draft_data: imageDocument };
await assert.rejects(() => buildWebsitePublishingSnapshot({
  siteId,
  manifest: site,
  pages: [imagePage],
  assets: emptyAssets,
  downloadAsset: async () => new Uint8Array(),
}), /required website image is missing/);

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const imageAsset = {
  id: 'asset-1',
  storage_path: siteId + '/hero.png',
  file_name: 'hero.png',
  mime_type: 'image/png',
  size_bytes: png.byteLength,
};
let downloadCount = 0;
const withImage = await buildWebsitePublishingSnapshot({
  siteId,
  manifest: site,
  pages: [imagePage],
  assets: [imageAsset],
  downloadAsset: async (path) => {
    assert.equal(path, imageAsset.storage_path);
    downloadCount += 1;
    return png;
  },
});
assert.equal(downloadCount, 1);
assert.ok(withImage.files['assets/asset-1/hero.png'] instanceof Uint8Array);
assert.equal(withImage.releaseManifest.assets instanceof Array, true);
assert.match(withImage.exportSha256, /^[a-f0-9]{64}$/);

await assert.rejects(() => buildWebsitePublishingSnapshot({
  siteId,
  manifest: site,
  pages: [imagePage],
  assets: [{ ...imageAsset, storage_path: 'another-site/hero.png' }],
  downloadAsset: async () => png,
}), /invalid private storage location/);

await assert.rejects(() => buildWebsitePublishingSnapshot({
  siteId,
  manifest: site,
  pages: [imagePage],
  assets: [imageAsset],
  downloadAsset: async () => png.slice(0, 4),
}), /stored size does not match/);

console.log('Website publishing snapshot validation, private asset packaging and deterministic SHA-256 checks passed.');
