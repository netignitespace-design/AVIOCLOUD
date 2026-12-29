import { validateAvioPageDocument } from './document';
import type { AvioNode, AvioPageDocument, JsonObject } from './types';

export type AvioSavedComponent = {
  id: string;
  name: string;
  rootId: string;
  rootType: string;
  nodes: Record<string, AvioNode>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function validateSavedComponent(value: unknown): value is AvioSavedComponent {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value.id)) return false;
  if (typeof value.name !== 'string' || value.name.trim().length === 0 || value.name.length > 80) return false;
  if (typeof value.rootId !== 'string' || typeof value.rootType !== 'string' || !isRecord(value.nodes)) return false;
  const nodes = value.nodes as Record<string, AvioNode>;
  const nodeIds = Object.keys(nodes);
  if (nodeIds.length === 0 || nodeIds.length > 60) return false;
  const root = nodes[value.rootId];
  if (!root || root.id !== value.rootId || root.type !== value.rootType) return false;
  if (['PageRoot', 'Navigation', 'Footer'].includes(root.type)) return false;
  const pageRootId = 'saved-component-validation-root';
  const rowId = 'saved-component-validation-row';
  if (Object.prototype.hasOwnProperty.call(nodes, pageRootId) || Object.prototype.hasOwnProperty.call(nodes, rowId)) return false;
  const wrapsColumn = value.rootType === 'Column';
  const document: AvioPageDocument = {
    schemaVersion: 1,
    pageId: 'saved-component-validation',
    rootNodeId: pageRootId,
    nodes: {
      [pageRootId]: {
        id: pageRootId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [wrapsColumn ? rowId : value.rootId] },
      },
      ...(wrapsColumn ? {
        [rowId]: { id: rowId, type: 'Row', componentVersion: 1, props: { gap: '24px', align: 'stretch', wrap: true }, styles: {}, slots: { columns: [value.rootId] } } as AvioNode,
      } : {}),
      ...nodes,
    },
  };
  return validateAvioPageDocument(document).valid;
}

export function readAvioSavedComponents(settings: JsonObject): AvioSavedComponent[] {
  const saved = settings.savedComponents;
  if (!Array.isArray(saved)) return [];
  return saved.filter(validateSavedComponent)
    .map((component) => JSON.parse(JSON.stringify(component)) as AvioSavedComponent)
    .slice(0, 30);
}

export function createAvioSavedComponent(
  document: AvioPageDocument,
  rootId: string,
  name: string,
  id: string,
): AvioSavedComponent {
  const root = document.nodes[rootId];
  const normalizedName = name.trim();
  if (!root || ['PageRoot', 'Navigation', 'Footer'].includes(root.type)) {
    throw new Error('Select a reusable page element before saving it as a component.');
  }
  if (!normalizedName || normalizedName.length > 80) throw new Error('Give this component a name of 1–80 characters.');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('The saved component ID is invalid.');

  const nodes: Record<string, AvioNode> = Object.create(null);
  const visiting = new Set<string>();
  const visit = (nodeId: string) => {
    if (visiting.has(nodeId)) throw new Error('This component contains a circular layout and cannot be saved.');
    if (nodes[nodeId]) return;
    const node = document.nodes[nodeId];
    if (!node) throw new Error('This component contains a missing element and cannot be saved.');
    if (node.meta?.locked) throw new Error('Unlock every element in this component before saving it.');
    if (Object.keys(nodes).length >= 60) throw new Error('This component is too large to save. Keep reusable components to 60 elements or fewer.');
    visiting.add(nodeId);
    nodes[nodeId] = JSON.parse(JSON.stringify(node)) as AvioNode;
    for (const childId of Object.values(node.slots).flat()) visit(childId);
    visiting.delete(nodeId);
  };
  visit(rootId);

  const saved: AvioSavedComponent = { id, name: normalizedName, rootId, rootType: root.type, nodes };
  if (!validateSavedComponent(saved)) throw new Error('This element does not pass document validation and cannot be saved.');
  return saved;
}

export function cloneAvioSavedComponent(component: AvioSavedComponent, createId: () => string): Record<string, AvioNode> {
  const idMap = new Map<string, string>();
  const usedIds = new Set<string>();
  for (const oldId of Object.keys(component.nodes)) {
    const nextId = createId();
    if (!nextId || usedIds.has(nextId)) throw new Error('The ID generator returned an empty or duplicate ID.');
    usedIds.add(nextId);
    idMap.set(oldId, nextId);
  }
  const cloned: Record<string, AvioNode> = Object.create(null);
  for (const [oldId, original] of Object.entries(component.nodes)) {
    const id = idMap.get(oldId);
    if (!id) throw new Error('The saved component contains an invalid node reference.');
    cloned[id] = {
      ...JSON.parse(JSON.stringify(original)) as AvioNode,
      id,
      slots: Object.fromEntries(Object.entries(original.slots).map(([slot, children]) => [
        slot,
        children.map((childId) => {
          const mapped = idMap.get(childId);
          if (!mapped) throw new Error('The saved component contains an invalid child reference.');
          return mapped;
        }),
      ])),
      meta: original.meta ? { ...original.meta } : undefined,
    };
  }
  return cloned;
}

export function createAvioSavedComponentPreviewDocument(component: AvioSavedComponent): AvioPageDocument {
  let rootId = 'preview_saved_component_' + component.id + '_root';
  let rowId = 'preview_saved_component_' + component.id + '_row';
  while (Object.prototype.hasOwnProperty.call(component.nodes, rootId)) rootId += '_preview';
  while (Object.prototype.hasOwnProperty.call(component.nodes, rowId) || rowId === rootId) rowId += '_preview';
  const wrapsColumn = component.rootType === 'Column';
  const document: AvioPageDocument = {
    schemaVersion: 1,
    pageId: 'preview_saved_component_' + component.id,
    rootNodeId: rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [wrapsColumn ? rowId : component.rootId] },
      },
      ...(wrapsColumn ? {
        [rowId]: { id: rowId, type: 'Row', componentVersion: 1, props: { gap: '24px', align: 'stretch', wrap: true }, styles: {}, slots: { columns: [component.rootId] } } as AvioNode,
      } : {}),
      ...JSON.parse(JSON.stringify(component.nodes)) as Record<string, AvioNode>,
    },
  };
  if (!validateAvioPageDocument(document).valid) {
    throw new Error('This saved component cannot be previewed because its document is invalid.');
  }
  return document;
}
