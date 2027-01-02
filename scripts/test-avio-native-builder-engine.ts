import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AvioPageRenderer } from '../src/portal/website-builder/engine/AvioPageRenderer';
import { AvioSiteRenderer } from '../src/portal/website-builder/engine/AvioSiteRenderer';
import { renderAvioSiteToHtml } from '../src/portal/website-builder/engine/renderer';
import {
  createEmptyAvioPageDocument,
  validateAvioPageDocument,
} from '../src/portal/website-builder/engine/document';
import { avioComponentRegistry } from '../src/portal/website-builder/engine/registry';
import { applyAvioCommand, AvioCommandError } from '../src/portal/website-builder/engine/commands';
import { AvioDocumentHistory } from '../src/portal/website-builder/engine/history';
import { importLegacyWebsitePage } from '../src/portal/website-builder/engine/legacyImport';
import { createAvioTemplateSubtree, getAvioTemplates } from '../src/portal/website-builder/engine/templates';
import { createAvioSiteStarter, AVIO_SITE_STARTERS } from '../src/portal/website-builder/engine/siteStarters';
import { composeAvioPageWithGlobalParts, createAvioGlobalPartFromTemplate, validateAvioSiteManifest } from '../src/portal/website-builder/engine/site';
import { DEFAULT_AVIO_SITE_THEME, createAvioThemeCssVariables, mergeAvioSiteTheme, validateAvioSiteTheme } from '../src/portal/website-builder/engine/theme';
import { validateAvioAsset, validateAvioAssetFile } from '../src/portal/website-builder/engine/assets';
import { applyAvioStylePreset, createAvioStylePreset, readAvioStylePresets, validateAvioStylePreset, validateAvioStylePresetCollection } from '../src/portal/website-builder/engine/stylePresets';
import {
  buildAvioDraftStorageKey,
  evaluateAvioLocalDraftRecovery,
  parseAvioLocalDraft,
  serializeAvioLocalDraft,
} from '../src/portal/website-builder/engine/draftRecovery';
import type { AvioNode } from '../src/portal/website-builder/engine/types';

let nextId = 0;
const id = () => 'node-' + (++nextId);

const empty = createEmptyAvioPageDocument('page-home', id);
assert.equal(validateAvioPageDocument(empty).valid, true, 'A new empty AVIO page must validate');

const rootId = empty.rootNodeId;
const section: AvioNode = {
  id: 'section-1',
  type: 'Section',
  componentVersion: 1,
  props: { background: '#ffffff', contentWidth: '1200px' },
  styles: { base: { paddingBlock: '64px', backgroundColor: '#ffffff' } },
  slots: { content: ['heading-1', 'text-1', 'button-1'] },
};
const heading: AvioNode = {
  id: 'heading-1',
  type: 'Heading',
  componentVersion: 1,
  props: { text: 'Build a better website', level: 'h1', align: 'left' },
  styles: { base: { fontSize: '48px', color: '#172438' }, mobile: { fontSize: '34px' } },
  slots: {},
};
const text: AvioNode = {
  id: 'text-1',
  type: 'RichText',
  componentVersion: 1,
  props: { content: 'A clear message for your customers.' },
  styles: {},
  slots: {},
};
const button: AvioNode = {
  id: 'button-1',
  type: 'Button',
  componentVersion: 1,
  props: { label: 'Get started', url: '#contact', variant: 'primary' },
  styles: {},
  slots: {},
};
const populated = {
  ...empty,
  nodes: {
    ...empty.nodes,
    [rootId]: { ...empty.nodes[rootId], slots: { content: ['section-1'] } },
    'section-1': section,
    'heading-1': heading,
    'text-1': text,
    'button-1': button,
  },
};
assert.equal(validateAvioPageDocument(populated).valid, true, 'A valid nested page must validate');

const duplicateParent = {
  ...populated,
  nodes: {
    ...populated.nodes,
    [rootId]: { ...populated.nodes[rootId], slots: { content: ['section-1', 'heading-1'] } },
  },
};
assert.ok(validateAvioPageDocument(duplicateParent).issues.some((issue) => issue.code === 'multiple_parents'));

const missingChild = {
  ...populated,
  nodes: {
    ...populated.nodes,
    [rootId]: { ...populated.nodes[rootId], slots: { content: ['missing-node'] } },
  },
};
assert.ok(validateAvioPageDocument(missingChild).issues.some((issue) => issue.code === 'missing_child'));

const cycle = {
  ...populated,
  nodes: {
    ...populated.nodes,
    'section-1': { ...section, slots: { content: ['heading-1', rootId] } },
  },
};
assert.ok(validateAvioPageDocument(cycle).issues.some((issue) => issue.code === 'document_cycle'));

const unknownComponent = {
  ...populated,
  nodes: {
    ...populated.nodes,
    'heading-1': { ...heading, type: 'UnknownWidget' },
  },
};
assert.ok(validateAvioPageDocument(unknownComponent).issues.some((issue) => issue.code === 'unknown_component'));

const unsafeStyle = {
  ...populated,
  nodes: {
    ...populated.nodes,
    'heading-1': { ...heading, styles: { base: { background: 'url(javascript:alert(1))' } } },
  },
};
assert.ok(validateAvioPageDocument(unsafeStyle).issues.some((issue) => issue.code === 'unsafe_style_value'));

const malformedNode = {
  ...populated,
  nodes: { ...populated.nodes, 'heading-1': { ...heading, slots: null } },
};
assert.doesNotThrow(() => validateAvioPageDocument(malformedNode), 'Malformed input must return validation issues rather than throw.');
assert.equal(validateAvioPageDocument(malformedNode).valid, false);

const imageNode: AvioNode = {
  id: 'decorative-image',
  type: 'Image',
  componentVersion: 1,
  props: { ...avioComponentRegistry.Image.defaultProps },
  styles: {},
  slots: {},
};
const imageDocument = applyAvioCommand(empty, { type: 'insert-node', node: imageNode, parentId: rootId, slot: 'content', index: 0 }).document;
assert.equal(validateAvioPageDocument(imageDocument).valid, true, 'Decorative images may have empty alt text.');

assert.ok(avioComponentRegistry.Heading.inlineEditableProps?.includes('text'));
assert.ok(avioComponentRegistry.Button.inlineEditableProps?.includes('label'));
assert.equal(avioComponentRegistry.Section.slots.content.accepts.includes('Heading'), true);

console.log('AVIO native website-builder document engine contract checks passed.');


const commandDocument = populated as typeof empty;
const inserted: AvioNode = {
  id: 'inserted-1',
  type: 'Heading',
  componentVersion: 1,
  props: { text: 'New heading', level: 'h2', align: 'left' },
  styles: {},
  slots: {},
};
const insertedResult = applyAvioCommand(commandDocument, {
  type: 'insert-node', node: inserted, parentId: 'section-1', slot: 'content', index: 1,
});
assert.deepEqual(insertedResult.document.nodes['section-1'].slots.content, ['heading-1', 'inserted-1', 'text-1', 'button-1']);
assert.equal(validateAvioPageDocument(applyAvioCommand(insertedResult.document, insertedResult.inverse).document).valid, true);
assert.equal(applyAvioCommand(insertedResult.document, insertedResult.inverse).document.nodes['inserted-1'], undefined);

const removedResult = applyAvioCommand(commandDocument, { type: 'remove-node', nodeId: 'section-1' });
assert.equal(removedResult.document.nodes['heading-1'], undefined);
const restoredResult = applyAvioCommand(removedResult.document, removedResult.inverse);
assert.equal(validateAvioPageDocument(restoredResult.document).valid, true);
assert.ok(restoredResult.document.nodes['heading-1']);

const movedResult = applyAvioCommand(commandDocument, {
  type: 'move-node', nodeId: 'button-1', parentId: rootId, slot: 'content', index: 0,
});
assert.deepEqual(movedResult.document.nodes[rootId].slots.content, ['button-1', 'section-1']);
assert.deepEqual(movedResult.document.nodes['section-1'].slots.content, ['heading-1', 'text-1']);
assert.equal(validateAvioPageDocument(applyAvioCommand(movedResult.document, movedResult.inverse).document).valid, true);

assert.throws(
  () => applyAvioCommand(commandDocument, { type: 'move-node', nodeId: 'section-1', parentId: 'section-1', slot: 'content', index: 0 }),
  (error) => error instanceof AvioCommandError && error.code === 'document_cycle',
);

const propResult = applyAvioCommand(commandDocument, {
  type: 'set-prop', nodeId: 'heading-1', path: ['text'], value: 'Changed heading',
});
assert.equal(propResult.document.nodes['heading-1'].props.text, 'Changed heading');
assert.equal(applyAvioCommand(propResult.document, propResult.inverse).document.nodes['heading-1'].props.text, 'Build a better website');

const styleResult = applyAvioCommand(commandDocument, {
  type: 'set-styles', nodeId: 'heading-1', breakpoint: 'mobile', styles: { fontSize: '30px' },
});
assert.equal(styleResult.document.nodes['heading-1'].styles.mobile?.fontSize, '30px');
assert.equal(applyAvioCommand(styleResult.document, styleResult.inverse).document.nodes['heading-1'].styles.mobile?.fontSize, '34px');

let duplicateId = 0;
const duplicateResult = applyAvioCommand(commandDocument, {
  type: 'duplicate-node', nodeId: 'section-1', parentId: rootId, slot: 'content', index: 1,
}, { createId: () => 'copy-' + (++duplicateId) });
assert.equal(duplicateResult.document.nodes['copy-1'].type, 'Section');
assert.equal(duplicateResult.document.nodes['copy-2'].props.text, 'Build a better website');
assert.equal(duplicateResult.document.nodes['copy-1'].slots.content[0], 'copy-2');
assert.equal(validateAvioPageDocument(duplicateResult.document).valid, true);
const duplicateRedo = applyAvioCommand(commandDocument, duplicateResult.normalized);
assert.equal(validateAvioPageDocument(duplicateRedo.document).valid, true);
assert.equal(duplicateResult.normalized.type, 'restore-subtree');
if (duplicateResult.normalized.type === 'restore-subtree') {
  assert.deepEqual(Object.keys(duplicateResult.normalized.nodes).sort(), Object.keys(duplicateRedo.document.nodes).filter((id) => id.startsWith('copy-')).sort(), 'Redo must replay the exact generated IDs.');
}

const history = new AvioDocumentHistory(commandDocument, { now: () => 100 });
history.execute({ type: 'set-prop', nodeId: 'heading-1', path: ['text'], value: 'First edit' }, { label: 'Edit heading', mergeKey: 'heading-1:text' });
history.execute({ type: 'set-prop', nodeId: 'heading-1', path: ['text'], value: 'Final edit' }, { label: 'Edit heading', mergeKey: 'heading-1:text' });
assert.equal(history.getState().undoStack.length, 1, 'Adjacent edits with the same merge key should coalesce.');
assert.equal(history.getState().document.nodes['heading-1'].props.text, 'Final edit');
history.undo();
assert.equal(history.getState().document.nodes['heading-1'].props.text, 'Build a better website');
assert.equal(history.canRedo(), true);
history.redo();
assert.equal(history.getState().document.nodes['heading-1'].props.text, 'Final edit');
history.execute({ type: 'set-styles', nodeId: 'heading-1', breakpoint: 'tablet', styles: { fontSize: '40px' } });
assert.equal(history.canRedo(), false, 'A new edit after undo/redo must clear the redo stack.');

const batchResult = applyAvioCommand(commandDocument, {
  type: 'batch',
  commands: [
    { type: 'set-prop', nodeId: 'heading-1', path: ['text'], value: 'Transactional edit' },
    { type: 'set-styles', nodeId: 'heading-1', breakpoint: 'tablet', styles: { fontSize: '42px' } },
  ],
});
assert.equal(batchResult.document.nodes['heading-1'].props.text, 'Transactional edit');
const batchUndone = applyAvioCommand(batchResult.document, batchResult.inverse);
assert.equal(batchUndone.document.nodes['heading-1'].props.text, 'Build a better website');
assert.equal(batchUndone.document.nodes['heading-1'].styles.tablet, undefined);

console.log('AVIO native command and history checks passed.');


const optionalPropResult = applyAvioCommand(commandDocument, {
  type: 'set-prop', nodeId: 'heading-1', path: ['propsMeta', 'trackingId'], value: 'hero-heading',
});
assert.equal(optionalPropResult.document.nodes['heading-1'].props.propsMeta && (optionalPropResult.document.nodes['heading-1'].props.propsMeta as Record<string, unknown>).trackingId, 'hero-heading');
const optionalPropUndone = applyAvioCommand(optionalPropResult.document, optionalPropResult.inverse);
assert.equal(optionalPropUndone.document.nodes['heading-1'].props.propsMeta, undefined);

const metadataResult = applyAvioCommand(commandDocument, {
  type: 'set-meta', nodeId: 'heading-1', patch: { label: 'Hero title', locked: true },
});
assert.equal(metadataResult.document.nodes['heading-1'].meta?.locked, true);
const metadataUndone = applyAvioCommand(metadataResult.document, metadataResult.inverse);
assert.equal(metadataUndone.document.nodes['heading-1'].meta?.label, undefined);
assert.equal(metadataUndone.document.nodes['heading-1'].meta?.locked, undefined);

let historyTime = 1000;
const timedHistory = new AvioDocumentHistory(commandDocument, { now: () => historyTime, mergeWindowMs: 500 });
timedHistory.execute({ type: 'set-prop', nodeId: 'heading-1', path: ['text'], value: 'Edit one' }, { mergeKey: 'heading-text' });
historyTime += 800;
timedHistory.execute({ type: 'set-prop', nodeId: 'heading-1', path: ['text'], value: 'Edit two' }, { mergeKey: 'heading-text' });
assert.equal(timedHistory.getState().undoStack.length, 2, 'Edits outside the coalescing window must remain separate undo steps.');
timedHistory.undo();
assert.equal(timedHistory.getState().document.nodes['heading-1'].props.text, 'Edit one');

console.log('AVIO native property metadata and history-window checks passed.');


let legacyId = 0;
let legacyCoverageId = 0;

const legacyCoverage = importLegacyWebsitePage({
  root: { props: { pageTitle: 'Imported content coverage', pageBackground: '#ffffff' } },
  content: [
    { type: 'StatsBar', props: { items: [{ value: '10+', label: 'Years' }, { value: '200+', label: 'Projects' }] } },
    { type: 'Testimonials', props: { title: 'Clients', items: [{ quote: 'Excellent work.', name: 'Alex', role: 'Founder' }] } },
    { type: 'FaqSection', props: { title: 'FAQ', items: [{ question: 'How?', answer: 'Like this.' }] } },
    { type: 'PricingTable', props: { title: 'Plans', currency: 'R', items: [{ name: 'Basic', price: '500', period: 'once-off', description: 'A plan.', features: 'One\nTwo', buttonLabel: 'Choose', buttonUrl: '#contact' }] } },
    { type: 'ContactSection', props: { title: 'Contact', email: 'hello@example.com', phone: '+27000000000', location: 'Johannesburg' } },
    { type: 'ImageGallery', props: { columns: '2', items: [{ src: 'https://cdn.example.com/one.webp', alt: 'One', caption: 'First' }, { src: 'https://cdn.example.com/two.webp', alt: 'Two', caption: 'Second' }] } },
    { type: 'IconList', props: { title: 'Benefits', items: [{ icon: 'check', title: 'Safe', body: 'Secure.' }] } },
    { type: 'ProgressBar', props: { title: 'Progress', value: 120, color: '#e65a25' } },
    { type: 'SocialLinks', props: { title: 'Follow', items: [{ network: 'Instagram', url: 'https://instagram.com/example' }] } },
    { type: 'VideoEmbed', props: { title: 'Intro', url: 'https://www.youtube.com/watch?v=abc123' } },
    { type: 'MapEmbed', props: { title: 'Find us', embedUrl: 'https://www.google.com/maps?q=Johannesburg&output=embed', height: 360 } },
    { type: 'Container', props: { layout: 'row', gap: 16, maxWidth: '900px' }, content: [{ type: 'Heading', props: { text: 'Nested heading' } }, { type: 'Button', props: { label: 'Nested button', url: '#contact' } }] },
    { type: 'Columns', props: { columnCount: '2', leftColumn: [{ type: 'Heading', props: { text: 'Left column' } }], rightColumn: [{ type: 'Paragraph', props: { text: 'Right column' } }] } },
  ],
}, 'page-legacy-coverage', () => 'legacy-coverage-' + (++legacyCoverageId));

const legacyImport = importLegacyWebsitePage({
  root: { props: { pageTitle: 'Imported home', seoDescription: 'Legacy SEO description', pageBackground: '#fafafa', pageTextColor: '#101010', pageFont: 'Arial, sans-serif', pageContentWidth: '1200px' } },
  content: [
    { type: 'Navigation', props: { brand: 'Legacy brand', links: [{ label: 'Home', url: '/' }], buttonLabel: 'Contact', buttonUrl: '#contact' } },
    { type: 'HeroSection', props: { eyebrow: 'WELCOME', title: 'A legacy hero', description: 'Imported content', buttonLabel: 'Get started', buttonUrl: '#contact' } },
    { type: 'FeatureGrid', props: { title: 'Services', itemOneTitle: 'Design', itemOneBody: 'Build websites', itemTwoTitle: 'Development', itemTwoBody: 'Build systems' } },
    { type: 'Image', props: { src: '/assets/hero.webp', alt: 'Business team' } },
    { type: 'FooterSection', props: { brand: 'Legacy brand', description: 'Footer content', links: [{ label: 'Privacy', url: '/privacy' }], copyright: 'Copyright' } },
  ],
}, 'page-imported', () => 'legacy-' + (++legacyId));
assert.equal(legacyImport.sourceComponentCount, 5);
assert.equal(legacyImport.document.settings?.title, 'Imported home');
assert.equal(validateAvioPageDocument(legacyImport.document).valid, true);
const importedTypes = Object.values(legacyImport.document.nodes).map((node) => node.type);
assert.ok(importedTypes.includes('Navigation'));
assert.ok(importedTypes.includes('Footer'));
assert.ok(importedTypes.includes('Grid'));
assert.ok(importedTypes.includes('Image'));
assert.ok(importedTypes.includes('Button'));

console.log('AVIO native legacy-import compatibility checks passed.');


const duplicateHistory = new AvioDocumentHistory(commandDocument);
let historyDuplicateId = 0;
duplicateHistory.execute(
  { type: 'duplicate-node', nodeId: 'section-1', parentId: rootId, slot: 'content', index: 1 },
  { label: 'Duplicate section', createId: () => 'history-copy-' + (++historyDuplicateId) },
);
assert.ok(duplicateHistory.getState().document.nodes['history-copy-1']);
duplicateHistory.undo();
assert.equal(duplicateHistory.getState().document.nodes['history-copy-1'], undefined);
duplicateHistory.redo();
assert.ok(duplicateHistory.getState().document.nodes['history-copy-1']);
assert.equal(validateAvioPageDocument(duplicateHistory.getState().document).valid, true);

const lockedSubtree = {
  ...commandDocument,
  nodes: {
    ...commandDocument.nodes,
    'heading-1': { ...commandDocument.nodes['heading-1'], meta: { label: 'Protected heading', locked: true } },
  },
};
assert.throws(
  () => applyAvioCommand(lockedSubtree, { type: 'remove-node', nodeId: 'section-1' }),
  (error) => error instanceof AvioCommandError && error.code === 'subtree_locked',
);

const lockedMetadataResult = applyAvioCommand(commandDocument, { type: 'set-meta', nodeId: 'heading-1', patch: { locked: true } });
assert.throws(
  () => applyAvioCommand(lockedMetadataResult.document, { type: 'set-prop', nodeId: 'heading-1', path: ['text'], value: 'Blocked edit' }),
  (error) => error instanceof AvioCommandError && error.code === 'node_locked',
);
assert.throws(
  () => applyAvioCommand(lockedMetadataResult.document, { type: 'set-meta', nodeId: 'heading-1', patch: { hidden: true } }),
  (error) => error instanceof AvioCommandError && error.code === 'node_locked',
);
const unlockedMetadataResult = applyAvioCommand(lockedMetadataResult.document, { type: 'set-meta', nodeId: 'heading-1', patch: { locked: false } });
assert.equal(unlockedMetadataResult.document.nodes['heading-1'].meta?.locked, false);

console.log('AVIO native history duplication and lock protections passed.');


const renderableDocument = {
  ...legacyImport.document,
  nodes: Object.fromEntries(Object.entries(legacyImport.document.nodes).map(([id, node]) => [
    id,
    node.type === 'Heading' ? { ...node, styles: { ...node.styles, tablet: { fontSize: '34px' }, mobile: { fontSize: '28px' } } } : node,
  ])),
};
const renderedHtml = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: renderableDocument,
  interactive: true,
  selectedNodeId: Object.values(renderableDocument.nodes).find((node) => node.type === 'Heading')?.id,
  onInsertSectionAt: () => undefined,
}));
assert.ok(renderedHtml.includes('A legacy hero'));
assert.ok(renderedHtml.includes('avio-native-section-insert'));
assert.ok(renderedHtml.includes('Add section here'));
assert.ok(renderedHtml.includes('@container avio-page (max-width: 1024px)'));
assert.ok(renderedHtml.includes('@container avio-page (max-width: 767px)'));
assert.ok(renderedHtml.includes('data-avio-selected="true"'));

const hiddenNodeId = Object.values(renderableDocument.nodes).find((node) => node.type === 'Heading')!.id;
const hiddenDocument = {
  ...renderableDocument,
  nodes: {
    ...renderableDocument.nodes,
    [hiddenNodeId]: { ...renderableDocument.nodes[hiddenNodeId], meta: { hidden: true } },
  },
};
const hiddenMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: hiddenDocument }));
assert.ok(hiddenMarkup.includes('display:none'));
assert.ok(renderedHtml.includes('avio-native-navigation'));
assert.ok(renderedHtml.includes('avio-native-footer'));

const componentCoverageMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: legacyCoverage.document,
}));
assert.ok(componentCoverageMarkup.includes('role="progressbar"'));
assert.ok(componentCoverageMarkup.includes('youtube'));
assert.ok(componentCoverageMarkup.includes('www.google.com'));
assert.equal(componentCoverageMarkup.includes('This element is not yet supported'), false);

const unsafeLinkDocument = {
  ...commandDocument,
  nodes: {
    ...commandDocument.nodes,
    'button-1': { ...commandDocument.nodes['button-1'], props: { label: 'Unsafe', url: 'javascript:alert(1)', variant: 'primary' } },
  },
};
const safeMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: unsafeLinkDocument }));
assert.ok(!safeMarkup.includes('href="javascript:alert(1)"'));

console.log('AVIO native renderer and responsive output checks passed.');


const delimiterInjection = {
  ...populated,
  nodes: {
    ...populated.nodes,
    'heading-1': { ...heading, styles: { base: { color: 'red;display:none' } } },
  },
};
assert.ok(validateAvioPageDocument(delimiterInjection).issues.some((issue) => issue.code === 'unsafe_style_value'));

const missingStyleMap = {
  ...populated,
  nodes: {
    ...populated.nodes,
    'heading-1': { id: 'heading-1', type: 'Heading', componentVersion: 1, props: heading.props, slots: {} },
  },
};
assert.ok(validateAvioPageDocument(missingStyleMap).issues.some((issue) => issue.code === 'invalid_styles'));

console.log('AVIO native schema hardening checks passed.');


const sameParentMove = applyAvioCommand(commandDocument, {
  type: 'move-node', nodeId: 'heading-1', parentId: 'section-1', slot: 'content', index: 2,
});
assert.deepEqual(sameParentMove.document.nodes['section-1'].slots.content, ['text-1', 'button-1', 'heading-1']);
assert.deepEqual(applyAvioCommand(sameParentMove.document, sameParentMove.inverse).document.nodes['section-1'].slots.content, ['heading-1', 'text-1', 'button-1']);

console.log('AVIO native same-slot movement checks passed.');


const inlineHeading = Object.values(legacyImport.document.nodes).find((node) => node.type === 'Heading');
assert.ok(inlineHeading);
const inlineMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: legacyImport.document,
  interactive: true,
  selectedNodeId: inlineHeading.id,
  editing: { nodeId: inlineHeading.id, property: 'text', value: 'Edit directly on the canvas' },
}));
assert.ok(inlineMarkup.includes('avio-native-inline-editor'));
assert.ok(inlineMarkup.includes('Edit directly on the canvas'));
const dragMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, { document: legacyImport.document, interactive: true }));
assert.ok(dragMarkup.includes('data-avio-node-id'));
assert.equal(dragMarkup.includes('draggable="true"'), false, 'canvas content must not be a native drag source');

console.log('AVIO native inline editing and deliberate canvas drag checks passed.');


assert.throws(
  () => applyAvioCommand(commandDocument, { type: 'set-prop', nodeId: 'heading-1', path: ['text', 'nested'], value: 'bad' }),
  (error) => error instanceof AvioCommandError && error.code === 'invalid_prop_path',
);
assert.throws(
  () => applyAvioCommand(commandDocument, { type: 'set-prop', nodeId: 'heading-1', path: ['__proto__', 'polluted'], value: true }),
  (error) => error instanceof AvioCommandError && error.code === 'invalid_prop_path',
);

const unsafeIdentifier = {
  ...commandDocument,
  pageId: '__proto__',
};
assert.ok(validateAvioPageDocument(unsafeIdentifier).issues.some((issue) => issue.code === 'invalid_page_id'));

const oversizedDocument = {
  ...commandDocument,
  settings: { note: 'x'.repeat(90 * 1024) },
};
assert.ok(validateAvioPageDocument(oversizedDocument).issues.some((issue) => issue.code === 'document_too_large'));

console.log('AVIO native command path and document-boundary security checks passed.');


assert.equal(getAvioTemplates('header').length, 10);
assert.equal(getAvioTemplates('footer').length, 10);
assert.ok(getAvioTemplates('section').length >= 10);
let templateId = 0;
let templateDocument = createEmptyAvioPageDocument('template-test', () => 'template-root-' + (++templateId));
for (const template of getAvioTemplates('section')) {
  const subtree = createAvioTemplateSubtree(template.id, () => 'template-node-' + (++templateId));
  const root = templateDocument.nodes[templateDocument.rootNodeId];
  templateDocument = applyAvioCommand(templateDocument, {
    type: 'restore-subtree',
    parentId: root.id,
    slot: 'content',
    index: root.slots.content.length,
    nodes: subtree.nodes,
  }).document;
}
assert.equal(validateAvioPageDocument(templateDocument).valid, true);
assert.equal(templateDocument.nodes[templateDocument.rootNodeId].slots.content.length, getAvioTemplates('section').length);

const navigationTemplate = createAvioTemplateSubtree('header-clean-split', () => 'navigation-check-' + (++templateId));
const navigationProps = navigationTemplate.nodes[navigationTemplate.rootId].props as Record<string, any>;
assert.deepEqual(navigationProps.links.map((link: { url: string }) => link.url), ['/', '/services', '/about', '/contact']);
assert.equal(navigationProps.buttonUrl, '/contact');
const footerTemplate = createAvioTemplateSubtree('footer-columns', () => 'footer-check-' + (++templateId));
const footerProps = footerTemplate.nodes[footerTemplate.rootId].props as Record<string, any>;
assert.ok(footerProps.links.some((link: { label: string; url: string }) => link.label === 'Contact' && link.url === '/contact'));

console.log('AVIO native header footer and section template checks passed.');


let globalPartId = 0;
const siteManifest = {
  schemaVersion: 1 as const,
  siteId: 'site-demo',
  pageOrder: ['page-imported'],
  theme: { colors: {}, typography: {}, spacing: {} },
  globalParts: {
    header: createAvioGlobalPartFromTemplate('header', 'header-clean-split', 'global-header', 'Main header', () => 'site-node-' + (++globalPartId)),
    footer: createAvioGlobalPartFromTemplate('footer', 'footer-columns', 'global-footer', 'Main footer', () => 'site-node-' + (++globalPartId)),
  },
  settings: { siteName: 'AVIO Native Site', description: 'A site rendered by the AVIO engine.', language: 'en', canonicalUrl: 'https://example.com/', stylesheetUrl: 'https://cdn.example.com/avio.css' },
};
assert.equal(validateAvioSiteManifest(siteManifest).valid, true);
const composedSitePage = composeAvioPageWithGlobalParts(legacyImport.document, siteManifest);
const composedRoot = composedSitePage.nodes[composedSitePage.rootNodeId];
assert.equal(composedSitePage.nodes[composedRoot.slots.content[0]].type, 'Navigation');
assert.equal(composedSitePage.nodes[composedRoot.slots.content[composedRoot.slots.content.length - 1]].type, 'Footer');
assert.equal(composedRoot.slots.content.filter((id) => composedSitePage.nodes[id].type === 'Navigation').length, 1);
assert.equal(composedRoot.slots.content.filter((id) => composedSitePage.nodes[id].type === 'Footer').length, 1);
assert.equal(validateAvioPageDocument(composedSitePage).valid, true);

const invalidGlobalSite = {
  ...siteManifest,
  globalParts: {
    ...siteManifest.globalParts,
    header: { ...siteManifest.globalParts.header, rootId: 'missing-global-root' },
  },
};
assert.equal(validateAvioSiteManifest(invalidGlobalSite).valid, false);

console.log('AVIO native site manifest and global-part composition checks passed.');


const customTheme = mergeAvioSiteTheme({ colors: { primary: '#123456' }, typography: { heading: 'Georgia, serif' } });
assert.equal(customTheme.colors.primary, '#123456');
assert.equal(customTheme.colors.text, DEFAULT_AVIO_SITE_THEME.colors.text);
assert.equal(validateAvioSiteTheme(customTheme).valid, true);
assert.equal(createAvioThemeCssVariables(customTheme)['--avio-color-primary'], '#123456');
assert.equal(createAvioThemeCssVariables(customTheme)['--avio-font-heading'], 'Georgia, serif');
assert.equal(validateAvioSiteTheme({ colors: { primary: 'url(javascript:alert(1))' } }).valid, false);
const extendedTheme = mergeAvioSiteTheme({
  colors: { brandHighlight: '#e65a25' },
  typography: { display: 'Manrope, sans-serif' },
});
assert.equal(validateAvioSiteTheme(extendedTheme).valid, true, 'Custom theme tokens with safe names and values must validate');
assert.equal(createAvioThemeCssVariables(extendedTheme)['--avio-color-brand-highlight'], '#e65a25');
assert.equal(createAvioThemeCssVariables(extendedTheme)['--avio-font-display'], 'Manrope, sans-serif');
assert.equal(validateAvioSiteTheme({ colors: { 'brand;bad': '#ffffff' } }).valid, false, 'Theme token keys must not be able to inject CSS declarations');

const themedMarkup = renderToStaticMarkup(React.createElement(AvioPageRenderer, {
  document: legacyImport.document,
  theme: customTheme,
}));
assert.ok(themedMarkup.includes('--avio-color-primary:#123456'));

console.log('AVIO native global theme and design-token checks passed.');


const pageSettingResult = applyAvioCommand(commandDocument, { type: 'set-page-setting', key: 'title', value: 'Updated title' });
assert.equal(pageSettingResult.document.settings?.title, 'Updated title');
assert.equal(applyAvioCommand(pageSettingResult.document, pageSettingResult.inverse).document.settings?.title, undefined);
assert.throws(() => applyAvioCommand(commandDocument, { type: 'set-page-setting', key: '__proto__', value: 'unsafe' }), (error) => error instanceof AvioCommandError && error.code === 'invalid_prop_path');

console.log('AVIO native page metadata command checks passed.');


const validAsset = {
  id: 'asset-hero-1',
  siteId: 'site-demo',
  fileName: 'hero.webp',
  mimeType: 'image/webp',
  sizeBytes: 1024 * 1024,
  storageKey: 'site-demo/hero.webp',
  url: 'https://cdn.example.com/site-demo/hero.webp',
  altText: 'A team working together',
  width: 1600,
  height: 900,
};
assert.equal(validateAvioAsset(validAsset).valid, true);
assert.equal(validateAvioAsset({ ...validAsset, mimeType: 'image/svg+xml' }).valid, false);
assert.equal(validateAvioAsset({ ...validAsset, url: '//untrusted.example/image.webp' }).valid, false);
assert.equal(validateAvioAsset({ ...validAsset, storageKey: 'site-demo/../private.webp' }).valid, false);
assert.equal(validateAvioAssetFile({ name: 'image.png', type: 'image/png', size: 1024 }).valid, true);
assert.equal(validateAvioAssetFile({ name: 'image.svg', type: 'image/svg+xml', size: 1024 }).valid, false);
assert.equal(validateAvioAssetFile({ name: 'large.png', type: 'image/png', size: 25 * 1024 * 1024 }).valid, false);

console.log('AVIO native asset validation checks passed.');


const siteRenderedMarkup = renderToStaticMarkup(React.createElement(AvioSiteRenderer, {
  page: legacyImport.document,
  site: siteManifest,
}));
assert.ok(siteRenderedMarkup.includes('YOUR BRAND'));
assert.ok(siteRenderedMarkup.includes('Main footer') || siteRenderedMarkup.includes('YOUR BRAND'));
assert.ok(siteRenderedMarkup.includes('--avio-color-primary'));
assert.equal((siteRenderedMarkup.match(/avio-native-navigation/g) || []).length >= 1, true);
assert.equal((siteRenderedMarkup.match(/avio-native-footer/g) || []).length >= 1, true);

console.log('AVIO native site renderer output checks passed.');

assert.equal(validateAvioPageDocument(legacyCoverage.document).valid, true);
const legacyTypes = new Set(Object.values(legacyCoverage.document.nodes).map((node) => node.type));
for (const type of ['Progress', 'VideoEmbed', 'MapEmbed', 'Grid', 'Flex', 'Stack', 'Container', 'Image']) assert.ok(legacyTypes.has(type));
assert.ok(legacyCoverage.sourceComponentCount >= 17);
assert.equal(legacyCoverage.warnings.length, 0);

const unsafeLegacyEmbeds = importLegacyWebsitePage({
  content: [
    { type: 'VideoEmbed', props: { title: 'Unsafe video', url: 'https://evil.example/video' } },
    { type: 'MapEmbed', props: { title: 'Unsafe map', embedUrl: 'https://evil.example/map' } },
  ],
}, 'page-legacy-unsafe', () => 'legacy-unsafe-' + (++legacyCoverageId));
assert.equal(validateAvioPageDocument(unsafeLegacyEmbeds.document).valid, true);
assert.ok(unsafeLegacyEmbeds.warnings.length >= 2);

console.log('AVIO native legacy component and nested-slot migration coverage checks passed.');

const publishedSiteHtml = renderAvioSiteToHtml(legacyImport.document, siteManifest);
assert.ok(publishedSiteHtml.startsWith('<!doctype html>'));
assert.ok(publishedSiteHtml.includes('YOUR BRAND'));
assert.ok(publishedSiteHtml.includes('avio-native-footer'));
assert.ok(publishedSiteHtml.includes('<title>'));
assert.ok(publishedSiteHtml.includes('name="description"'));
assert.ok(publishedSiteHtml.includes('rel="canonical"'));
assert.ok(publishedSiteHtml.includes('.avio-native-grid{display:grid'));
assert.ok(publishedSiteHtml.includes('.avio-native-navigation{'));
assert.ok(publishedSiteHtml.includes('href="https://cdn.example.com/avio.css"'));

console.log('AVIO native publish renderer and shared site layout checks passed.');

// Stage 1: site.settings validation, 256 KB manifest ceiling, and draft recovery / revision conflicts.
const savedHeadingStyle = createAvioStylePreset(heading, 'Hero heading', 'preset-hero-heading');
assert.equal(validateAvioStylePreset(savedHeadingStyle), true, 'A safe element style must be saveable as a preset.');
assert.deepEqual(applyAvioStylePreset(savedHeadingStyle), heading.styles, 'Applying a style preset must preserve desktop, tablet and mobile styles.');
assert.deepEqual(readAvioStylePresets({ stylePresets: [savedHeadingStyle] }), [savedHeadingStyle], 'A valid site-scoped style preset must be readable from site settings.');
assert.equal(validateAvioStylePresetCollection(Array.from({ length: 41 }, (_, index) => ({ ...savedHeadingStyle, id: 'preset-' + index, name: 'Heading ' + index }))), false, 'The style preset collection must enforce its 40-preset limit.');
assert.equal(validateAvioStylePreset({ ...savedHeadingStyle, styles: { base: { color: 'javascript:alert(1)' } } }), false, 'Unsafe CSS must not be accepted in a saved style preset.');
const validSiteSettings = {
  ...siteManifest,
  settings: {
    ...siteManifest.settings,
    description: 'Short business summary',
    language: 'en-ZA',
    faviconUrl: 'https://example.com/favicon.ico',
    socialImageUrl: 'https://example.com/social.png',
    domain: 'example.com',
    stylePresets: [savedHeadingStyle],
  },
};
assert.equal(validateAvioSiteManifest(validSiteSettings).valid, true, 'Validated site-specific style presets must be accepted by the site manifest.');
assert.equal(validateAvioSiteManifest({ ...validSiteSettings, settings: { ...validSiteSettings.settings, stylePresets: [{ ...savedHeadingStyle, styles: { base: { color: 'javascript:alert(1)' } } }] } }).valid, false, 'Invalid style presets must be rejected by site manifest validation.');
assert.equal(validateAvioSiteManifest({ ...validSiteSettings, settings: { faviconUrl: 'http://example.com/f.ico' } }).valid, false);
assert.equal(validateAvioSiteManifest({ ...validSiteSettings, settings: { socialImageUrl: 'javascript:alert(1)' } }).valid, false);
assert.equal(validateAvioSiteManifest({ ...validSiteSettings, settings: { language: 'english invalid!' } }).valid, false);
assert.equal(validateAvioSiteManifest({ ...validSiteSettings, settings: { domain: 'http://example.com' } }).valid, false);

const mediumManifest = { ...siteManifest, settings: { description: 'a'.repeat(300), canonicalUrl: 'https://example.com/' + 'x'.repeat(1800) } };
// Validate manifest size limit accepts >80 KB up to 256 KB, and rejects >256 KB.
const over80kbManifest = {
  ...siteManifest,
  pageOrder: Array.from({ length: 1600 }, (_, idx) => `page-${idx}-${'a'.repeat(50)}`),
};
assert.equal(validateAvioSiteManifest(mediumManifest).valid, true);
assert.equal(validateAvioSiteManifest(over80kbManifest).valid, true, 'Manifests between 80 KB and 256 KB must pass validation.');
const over256kbManifest = {
  ...siteManifest,
  pageOrder: Array.from({ length: 4500 }, (_, idx) => `page-${idx}-${'a'.repeat(55)}`),
};
assert.ok(validateAvioSiteManifest(over256kbManifest).issues.some((issue) => issue.code === 'site_manifest_too_large'));

const draftKey = buildAvioDraftStorageKey('site-demo', legacyImport.document.pageId);
assert.equal(draftKey, 'avio:website-builder:draft:site-demo:' + legacyImport.document.pageId);
const dirtyDraftDoc = {
  ...legacyImport.document,
  settings: { ...legacyImport.document.settings, title: 'Unsaved edited title' },
};
const serializedDraft = serializeAvioLocalDraft({
  schemaVersion: 1,
  siteId: 'site-demo',
  pageId: legacyImport.document.pageId,
  pageRevision: 3,
  manifestRevision: 2,
  document: dirtyDraftDoc,
  siteManifest,
  updatedAt: '2026-11-27T08:00:00.000Z',
});
assert.equal(parseAvioLocalDraft(serializedDraft, 'wrong-site', legacyImport.document.pageId), null);
const parsedDraft = parseAvioLocalDraft(serializedDraft, 'site-demo', legacyImport.document.pageId);
assert.ok(parsedDraft);
const cleanEval = evaluateAvioLocalDraftRecovery(parsedDraft, 3, dirtyDraftDoc, siteManifest);
assert.equal(cleanEval.recoverable, false, 'Identical draft must not trigger recovery.');
const dirtyEval = evaluateAvioLocalDraftRecovery(parsedDraft, 3, legacyImport.document, siteManifest);
assert.equal(dirtyEval.recoverable, true);
assert.equal(dirtyEval.isRevisionConflict, false);
const conflictEval = evaluateAvioLocalDraftRecovery(parsedDraft, 5, legacyImport.document, siteManifest);
assert.equal(conflictEval.recoverable, true);
assert.equal(conflictEval.isRevisionConflict, true);

for (const starter of AVIO_SITE_STARTERS) {
  let pageSequence = 0;
  let nodeSequence = 0;
  const generated = createAvioSiteStarter(
    starter.id,
    'site-' + starter.id,
    () => 'page-' + starter.id + '-' + (++pageSequence),
    () => 'node-' + starter.id + '-' + (++nodeSequence),
  );
  assert.equal(generated.pages.length, 4, starter.name + ' must create a complete four-page website.');
  assert.equal(generated.pages[0].title, 'Home');
  assert.equal(generated.pages[0].isHomepage, true);
  assert.deepEqual(generated.manifest.pageOrder, generated.pages.map((page) => page.document.pageId));
  assert.ok(generated.manifest.globalParts.header?.enabled, starter.name + ' must include an enabled global header.');
  assert.ok(generated.manifest.globalParts.footer?.enabled, starter.name + ' must include an enabled global footer.');
  assert.equal(validateAvioSiteManifest(generated.manifest).valid, true, starter.name + ' manifest must validate.');
  for (const page of generated.pages) {
    assert.equal(validateAvioPageDocument(page.document).valid, true, starter.name + ' page ' + page.title + ' must validate.');
    assert.ok(page.document.nodes[page.document.rootNodeId].slots.content.length >= 2, starter.name + ' pages must include composed sections.');
  }
  const contactPage = generated.pages.find((page) => page.slug === 'contact');
  assert.ok(contactPage, starter.name + ' must include a Contact page.');
  const publishedContact = renderAvioSiteToHtml(contactPage!.document, generated.manifest);
  assert.ok(publishedContact.startsWith('<!doctype html>'), starter.name + ' Contact page must render as a complete HTML document.');
  assert.ok(publishedContact.includes('<form'), starter.name + ' Contact page must include a rendered enquiry form.');
  if (starter.category === 'property') {
    assert.ok(publishedContact.includes('Property type') && publishedContact.includes('Number of units') && publishedContact.includes('Property location'), 'Property starter must render property-specific enquiry fields.');
  }
  if (starter.category === 'professional') {
    assert.ok(publishedContact.includes('Business name') && publishedContact.includes('Team size') && publishedContact.includes('When do you need help?'), 'Professional starter must render professional-services enquiry fields.');
  }
}
assert.throws(
  () => createAvioSiteStarter('unknown-starter', 'site-demo', () => 'page-x', () => 'node-x'),
  /Unknown AVIO site starter/,
);

console.log('AVIO native Website Studio templates, site starters, manifest settings, and draft-recovery checks passed.');
