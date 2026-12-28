import assert from 'node:assert/strict';
import type { AvioAsset, AvioNode, AvioPageDocument } from '../src/portal/website-builder/engine/types';
import { analyzeAvioAccessibility, analyzeAvioDesign, analyzeAvioPerformance } from '../src/portal/website-builder/engine/diagnostics';

function node(id: string, type: string, props: AvioNode['props'] = {}, slots: Record<string, string[]> = {}, styles: AvioNode['styles'] = {}): AvioNode {
  return { id, type, componentVersion: 1, props, slots, styles };
}

const document: AvioPageDocument = {
  schemaVersion: 1,
  pageId: 'diagnostics-test',
  rootNodeId: 'root',
  nodes: {
    root: node('root', 'PageRoot', {}, { content: ['section'] }),
    section: node('section', 'Section', {}, { content: ['heading', 'heading-skip', 'image', 'button', 'gallery', 'contrast', 'video', 'video-two', 'map', 'map-two'] }),
    heading: node('heading', 'Heading', { text: 'Section title', level: 'h2' }),
    'heading-skip': node('heading-skip', 'Heading', { text: 'Skipped level', level: 'h4' }),
    image: node('image', 'Image', { assetId: 'large-image', alt: '' }),
    button: node('button', 'Button', { label: '' }),
    gallery: node('gallery', 'Gallery', { images: [{ assetId: 'gallery-large', alt: '', caption: '' }], columns: 3, gap: 16, aspectRatio: '4/3' }),
    contrast: node('contrast', 'RichText', { text: 'Low contrast' }, {}, { base: { color: '#777777', backgroundColor: '#888888' } }),
    video: node('video', 'VideoEmbed', { url: 'https://example.com/video' }),
    'video-two': node('video-two', 'VideoEmbed', { url: 'https://example.com/video-two' }),
    map: node('map', 'MapEmbed', { address: 'Example' }),
    'map-two': node('map-two', 'MapEmbed', { address: 'Example two' }),
  },
};

const assets: AvioAsset[] = [{
  id: 'large-image',
  siteId: 'site-test',
  fileName: 'hero-original.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 6_000_000,
  storageKey: 'test/hero-original.jpg',
  url: 'https://example.com/hero-original.jpg',
  altText: '',
  width: 4000,
  height: 3000,
}, {
  id: 'gallery-large',
  siteId: 'site-test',
  fileName: 'gallery-original.jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 6_500_000,
  storageKey: 'test/gallery-original.jpg',
  url: 'https://example.com/gallery-original.jpg',
  altText: '',
  width: 4000,
  height: 3000,
}];

const accessibility = analyzeAvioAccessibility(document);
assert.ok(accessibility.some((issue) => issue.id === 'image-alt:image'));
assert.ok(accessibility.some((issue) => issue.id === 'gallery-image-alt:gallery:0'));
assert.ok(accessibility.some((issue) => issue.id === 'button-label:button'));
assert.ok(accessibility.some((issue) => issue.id === 'heading-order:heading-skip'));
assert.ok(accessibility.some((issue) => issue.id === 'contrast:contrast'));

const design = analyzeAvioDesign(document);
assert.ok(design.some((issue) => issue.id === 'design-missing-h1'));
assert.ok(!design.some((issue) => issue.id === 'design-no-cta'));

const performance = analyzeAvioPerformance(document, assets);
assert.ok(performance.some((issue) => issue.id === 'large-image:image'));
assert.ok(performance.some((issue) => issue.id === 'large-gallery-image:gallery:0'));
assert.ok(performance.some((issue) => issue.id === 'oversized-image-dimensions:image'));
assert.ok(performance.some((issue) => issue.id === 'embed-count'));

console.log('Website Studio diagnostics tests passed.');
