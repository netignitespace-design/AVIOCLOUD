import assert from 'node:assert/strict';
import { applyAvioCommand } from '../src/portal/website-builder/engine/commands';
import { createEmptyAvioPageDocument, validateAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { getAvioComponent } from '../src/portal/website-builder/engine/registry';
import { cloneAvioSavedSection, createAvioSavedSection, readAvioSavedSections } from '../src/portal/website-builder/engine/reusableSections';
import { createEmptyAvioSiteManifest, validateAvioSiteManifest } from '../src/portal/website-builder/engine/site';
import { createAvioThemeCssVariables, validateAvioSiteTheme } from '../src/portal/website-builder/engine/theme';
import type { AvioNode } from '../src/portal/website-builder/engine/types';

let nextId = 0;
const makeId = () => 'generated-' + (++nextId);
const page = createEmptyAvioPageDocument('saved-sections-test', makeId);
const sectionDefinition = getAvioComponent('Section')!;
const section: AvioNode = {
  id: 'section-original',
  type: 'Section',
  componentVersion: sectionDefinition.version,
  props: { ...sectionDefinition.defaultProps },
  styles: {},
  slots: { content: [] },
};
const insertedSection = applyAvioCommand(page, {
  type: 'insert-node',
  node: section,
  parentId: page.rootNodeId,
  slot: 'content',
  index: 0,
});
const headingDefinition = getAvioComponent('Heading')!;
const heading: AvioNode = {
  id: 'heading-original',
  type: 'Heading',
  componentVersion: headingDefinition.version,
  props: { ...headingDefinition.defaultProps, text: 'Reusable headline' },
  styles: {},
  slots: {},
};
const withHeading = applyAvioCommand(insertedSection.document, {
  type: 'insert-node',
  node: heading,
  parentId: section.id,
  slot: 'content',
  index: 0,
});

const saved = createAvioSavedSection(withHeading.document, section.id, 'Hero section', 'saved-hero');
assert.equal(saved.rootId, section.id);
assert.equal(Object.keys(saved.nodes).length, 2);
assert.equal(readAvioSavedSections({ savedSections: [saved] }).length, 1);
assert.equal(readAvioSavedSections({ savedSections: [{ ...saved, rootId: 'missing' }] }).length, 0);

const cloned = cloneAvioSavedSection(saved, makeId);
assert.notEqual(Object.keys(cloned)[0], saved.rootId);
assert.notEqual(Object.values(cloned).find((item) => item.type === 'Heading')?.id, heading.id);
const restored = applyAvioCommand(withHeading.document, {
  type: 'restore-subtree',
  parentId: withHeading.document.rootNodeId,
  slot: 'content',
  index: 1,
  nodes: cloned,
});
assert.equal(restored.document.nodes[restored.document.rootNodeId].slots.content.length, 2);
assert.equal(validateAvioPageDocument(restored.document).valid, true);
assert.equal(Object.values(restored.document.nodes).filter((item) => item.type === 'Section').length, 2);

const lockedDocument = {
  ...withHeading.document,
  nodes: {
    ...withHeading.document.nodes,
    [heading.id]: { ...withHeading.document.nodes[heading.id], meta: { locked: true } },
  },
};
assert.throws(() => createAvioSavedSection(lockedDocument, section.id, 'Locked section', 'saved-locked'), /Unlock every element/);

const theme = {
  colors: { primary: '#123456' },
  typography: { heading: 'Inter, sans-serif' },
  spacing: { section: '80px' },
  radii: { card: '18px' },
  shadows: { card: '0 8px 28px rgba(0, 0, 0, 0.12)' },
  contentWidths: { wide: '1440px' },
};
assert.equal(validateAvioSiteTheme(theme).valid, true);
const variables = createAvioThemeCssVariables(theme);
assert.equal(variables['--avio-radius-card'], '18px');
assert.equal(variables['--avio-shadow-card'], theme.shadows.card);
assert.equal(variables['--avio-width-wide'], '1440px');

const manifest = createEmptyAvioSiteManifest('saved-sections-site', page.pageId);
manifest.settings.savedSections = [saved] as unknown as typeof manifest.settings.savedSections;
assert.equal(validateAvioSiteManifest(manifest).valid, true);

console.log('Website Studio reusable sections and expanded design token tests passed.');
