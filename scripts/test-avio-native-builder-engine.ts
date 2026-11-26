import assert from 'node:assert/strict';
import {
  createEmptyAvioPageDocument,
  validateAvioPageDocument,
} from '../src/portal/website-builder/engine/document';
import { avioComponentRegistry } from '../src/portal/website-builder/engine/registry';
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

assert.ok(avioComponentRegistry.Heading.inlineEditableProps?.includes('text'));
assert.ok(avioComponentRegistry.Button.inlineEditableProps?.includes('label'));
assert.equal(avioComponentRegistry.Section.slots.content.accepts.includes('Heading'), true);

console.log('AVIO native website-builder document engine contract checks passed.');
