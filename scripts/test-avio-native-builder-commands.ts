import assert from 'node:assert/strict';
import { createEmptyAvioPageDocument, validateAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { applyAvioCommand, AvioCommandError } from '../src/portal/website-builder/engine/commands';
import { getAvioComponent } from '../src/portal/website-builder/engine/registry';
import { AvioDocumentHistory } from '../src/portal/website-builder/engine/history';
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

const history = new AvioDocumentHistory(document, { maxEntries: 5, now: () => 100 });
const executed = history.execute({ type: 'set-prop', nodeId: 'heading-a', path: ['text'], value: 'Saved later' });
assert.equal(executed.document.nodes['heading-a'].props.text, 'Saved later');
assert.equal(history.canUndo(), true);
const undone = history.undo();
assert.equal(undone.document.nodes['heading-a'].props.text, 'A better heading');
assert.equal(history.canRedo(), true);
const redone = history.redo();
assert.equal(redone.document.nodes['heading-a'].props.text, 'Saved later');

let time = 100;
const mergedHistory = new AvioDocumentHistory(document, { maxEntries: 5, mergeWindowMs: 1000, now: () => time++ });
mergedHistory.execute({ type: 'set-prop', nodeId: 'heading-a', path: ['text'], value: 'First edit' }, { mergeKey: 'heading-a:text' });
mergedHistory.execute({ type: 'set-prop', nodeId: 'heading-a', path: ['text'], value: 'Second edit' }, { mergeKey: 'heading-a:text' });
assert.equal(mergedHistory.getState().undoStack.length, 1, 'Rapid edits to the same field should merge into one undo step.');
assert.equal(mergedHistory.undo().document.nodes['heading-a'].props.text, 'A better heading');
assert.equal(mergedHistory.redo().document.nodes['heading-a'].props.text, 'Second edit');

const barrierHistory = new AvioDocumentHistory(document, { maxEntries: 10, mergeWindowMs: 1000, now: () => time++ });
barrierHistory.execute({ type: 'set-prop', nodeId: 'heading-a', path: ['text'], value: 'First heading edit' }, { mergeKey: 'heading-a:text' });
barrierHistory.execute({ type: 'set-meta', nodeId: 'section-a', patch: { label: 'Temporary label' } }, { mergeKey: 'section-a:label' });
barrierHistory.undo();
barrierHistory.execute({ type: 'set-prop', nodeId: 'heading-a', path: ['text'], value: 'Second heading edit' }, { mergeKey: 'heading-a:text' });
assert.equal(barrierHistory.getState().undoStack.length, 2, 'Undo must close the previous merge group.');
assert.equal(barrierHistory.undo().document.nodes['heading-a'].props.text, 'First heading edit');
assert.equal(barrierHistory.undo().document.nodes['heading-a'].props.text, 'A better heading');

const rename = applyAvioCommand(history.getState().document, { type: 'set-meta', nodeId: 'section-a', patch: { label: 'Hero section' } });
assert.equal(rename.document.nodes['section-a'].meta?.label, 'Hero section');
assert.equal(validateAvioPageDocument(rename.document).valid, true);
console.log('AVIO native command and history engine checks passed.');
