import assert from 'node:assert/strict';
import { createEmptyAvioPageDocument, validateAvioPageDocument } from '../src/portal/website-builder/engine/document';
import { applyAvioCommand, applyAvioCommands } from '../src/portal/website-builder/engine/commands';
import { AvioEditorStore } from '../src/portal/website-builder/engine/store';

let counter = 0;
const id = () => 'cmd-' + (++counter);
let document = createEmptyAvioPageDocument('commands-page', id);
const rootId = document.rootNodeId;

let result = applyAvioCommand(document, { type: 'insert', parentId: rootId, slot: 'content', nodeType: 'Section', id: 'section-a' });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
document = result.document;

result = applyAvioCommand(document, { type: 'insert', parentId: 'section-a', slot: 'content', nodeType: 'Heading', id: 'heading-a', props: { text: 'Hello AVIO' } });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
document = result.document;

result = applyAvioCommand(document, { type: 'update-props', nodeId: 'heading-a', patch: { text: 'A better heading' } });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
document = result.document;
assert.equal(document.nodes['heading-a'].props.text, 'A better heading');

result = applyAvioCommand(document, { type: 'set-styles', nodeId: 'heading-a', breakpoint: 'mobile', patch: { fontSize: '32px', textAlign: 'center' } });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
document = result.document;

result = applyAvioCommand(document, { type: 'duplicate', nodeId: 'section-a', createId: id });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
document = result.document;
const copiedSection = document.nodes[rootId].slots.content[1];
const copiedHeading = document.nodes[copiedSection].slots.content[0];
assert.notEqual(copiedHeading, 'heading-a');
assert.equal(document.nodes[copiedHeading].props.text, 'A better heading');

result = applyAvioCommand(document, { type: 'move', nodeId: copiedHeading, parentId: 'section-a', slot: 'content', index: 0 });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
document = result.document;

result = applyAvioCommand(document, { type: 'move', nodeId: 'section-a', parentId: copiedSection, slot: 'content', index: 0 });
assert.equal(result.ok, false);
if (!result.ok) assert.equal(result.code, 'move_into_descendant');

result = applyAvioCommand(document, { type: 'delete', nodeId: copiedSection });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
document = result.document;
assert.equal(document.nodes[copiedSection], undefined);
assert.ok(document.nodes[copiedHeading], 'The moved child must survive deletion of its former parent.');

const atomic = applyAvioCommands(document, [
  { type: 'set-meta', nodeId: 'section-a', patch: { locked: true } },
  { type: 'delete', nodeId: 'section-a' },
]);
assert.equal(atomic.ok, false);
assert.ok(document.nodes['section-a']);

const store = new AvioEditorStore(document, { maxHistory: 5, now: () => 100 });
let notifications = 0;
const unsubscribe = store.subscribe(() => { notifications += 1; });
const originalSnapshot = store.getSnapshot();
result = store.dispatch({ type: 'update-props', nodeId: 'heading-a', patch: { text: 'Saved later' } });
assert.equal(result.ok, true);
assert.equal(store.getSnapshot().dirty, true);
assert.equal(store.undo(), true);
assert.equal(store.getSnapshot().document.nodes['heading-a'].props.text, 'A better heading');
assert.equal(store.redo(), true);
assert.equal(store.getSnapshot().document.nodes['heading-a'].props.text, 'Saved later');
assert.equal(store.markSaved(), true);
assert.equal(store.getSnapshot().dirty, false);
assert.equal(store.markSaved(originalSnapshot.document), false, 'Stale save responses cannot mark newer edits as saved.');
assert.ok(notifications >= 4);
unsubscribe();

result = applyAvioCommand(store.getSnapshot().document, { type: 'rename', nodeId: 'section-a', label: 'Hero section' });
assert.equal(result.ok, true);
if (!result.ok) throw new Error(result.error);
assert.equal(result.document.nodes['section-a'].meta?.label, 'Hero section');
assert.equal(validateAvioPageDocument(result.document).valid, true);
console.log('AVIO native command and history engine checks passed.');
