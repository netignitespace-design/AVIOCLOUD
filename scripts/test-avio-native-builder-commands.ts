import assert from 'node:assert/strict';
import { createEmptyAvioPageDocument, validateAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { applyAvioCommand, AvioCommandError } from '../src/portal/website-builder/engine/commands';
import { getAvioComponent } from '../src/portal/website-builder/engine/registry';
import { AvioEditorStore } from '../src/portal/website-builder/engine/store';
import type { AvioNode } from '../src/portal/website-builder/engine/types';

let counter = 0;
const id = () => 'command-' + (++counter);
function makeNode(type: string, nodeId: string, props?: Record<string, any>): AvioNode {
  const definition = getAvioComponent(type);
  if (!definition) throw new Error('Missing registry component: ' + type);
  return {
    id: nodeId,
    type,
    componentVersion: definition.version,
    props: { ...definition.defaultProps, ...(props || {}) },
    styles: {},
    slots: Object.fromEntries(Object.keys(definition.slots).map((slot) => [slot, []])),
  };
}

let document = createEmptyAvioPageDocument('commands-page', id);
const rootId = document.rootNodeId;
let result = applyAvioCommand(document, {
  type: 'insert-node',
  node: makeNode('Section', 'section-a'),
  parentId: rootId,
  slot: 'content',
  index: 0,
});
document = result.document;

result = applyAvioCommand(document, {
  type: 'insert-node',
  node: makeNode('Heading', 'heading-a', { text: 'Hello AVIO' }),
  parentId: 'section-a',
  slot: 'content',
  index: 0,
});
document = result.document;

result = applyAvioCommand(document, { type: 'set-prop', nodeId: 'heading-a', path: ['text'], value: 'A better heading' });
document = result.document;
assert.equal(document.nodes['heading-a'].props.text, 'A better heading');

result = applyAvioCommand(document, {
  type: 'set-styles',
  nodeId: 'heading-a',
  breakpoint: 'mobile',
  styles: { fontSize: '32px', textAlign: 'center' },
});
document = result.document;
assert.deepEqual(document.nodes['heading-a'].styles.mobile, { fontSize: '32px', textAlign: 'center' });

result = applyAvioCommand(document, {
  type: 'duplicate-node',
  nodeId: 'section-a',
  parentId: rootId,
  slot: 'content',
  index: 1,
}, { createId: id });
document = result.document;
const copiedSection = document.nodes[rootId].slots.content[1];
const copiedHeading = document.nodes[copiedSection].slots.content[0];
assert.notEqual(copiedHeading, 'heading-a');
assert.equal(document.nodes[copiedHeading].props.text, 'A better heading');

result = applyAvioCommand(document, {
  type: 'move-node',
  nodeId: copiedHeading,
  parentId: 'section-a',
  slot: 'content',
  index: 0,
});
document = result.document;
assert.equal(document.nodes['section-a'].slots.content[0], copiedHeading);

result = applyAvioCommand(document, {
  type: 'insert-node',
  node: makeNode('Section', 'nested-section'),
  parentId: 'section-a',
  slot: 'content',
  index: 1,
});
document = result.document;
assert.throws(() => applyAvioCommand(document, {
  type: 'move-node',
  nodeId: 'section-a',
  parentId: 'nested-section',
  slot: 'content',
  index: 0,
}), (error) => error instanceof AvioCommandError && error.code === 'document_cycle');

result = applyAvioCommand(document, { type: 'remove-node', nodeId: copiedSection });
document = result.document;
assert.equal(document.nodes[copiedSection], undefined);
assert.ok(document.nodes[copiedHeading], 'A moved descendant must survive deletion of its former parent.');

assert.throws(() => applyAvioCommand(document, {
  type: 'batch',
  commands: [
    { type: 'set-meta', nodeId: 'section-a', patch: { locked: true } },
    { type: 'remove-node', nodeId: 'section-a' },
  ],
}), AvioCommandError, 'A failed batch must not mutate the caller document.');

const store = new AvioEditorStore(document, { maxHistory: 5, now: () => 100 });
let notifications = 0;
const unsubscribe = store.subscribe(() => { notifications += 1; });
const original = store.getSnapshot().document;
const dispatched = store.dispatch({ type: 'set-prop', nodeId: 'heading-a', path: ['text'], value: 'Saved later' });
assert.equal(dispatched.ok, true);
assert.equal(store.getSnapshot().dirty, true);
assert.equal(store.getSnapshot().canUndo, true);
assert.equal(store.undo(), true);
assert.equal(store.getSnapshot().document.nodes['heading-a'].props.text, 'A better heading');
assert.equal(store.getSnapshot().canRedo, true);
assert.equal(store.redo(), true);
assert.equal(store.getSnapshot().document.nodes['heading-a'].props.text, 'Saved later');
assert.equal(store.markSaved(), true);
assert.equal(store.getSnapshot().dirty, false);
assert.equal(store.markSaved(original), false, 'A stale save response must not mark newer edits as saved.');
assert.ok(notifications >= 4);
assert.equal(Object.isFrozen(store.getSnapshot().document), true, 'Published document snapshots must be immutable.');
unsubscribe();

const rename = store.dispatch({ type: 'set-meta', nodeId: 'section-a', patch: { label: 'Hero section' } });
assert.equal(rename.ok, true);
assert.equal(store.getSnapshot().document.nodes['section-a'].meta?.label, 'Hero section');
assert.equal(validateAvioPageDocument(store.getSnapshot().document).valid, true);
console.log('AVIO native command and history engine checks passed.');
