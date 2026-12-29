import { validateAvioPageDocument } from './document';
import type { AvioNode, AvioPageDocument, JsonObject } from './types';

export type AvioSavedSection = {
  id: string;
  name: string;
  rootId: string;
  nodes: Record<string, AvioNode>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function validateSavedSection(value: unknown): value is AvioSavedSection {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value.id)) return false;
  if (typeof value.name !== 'string' || value.name.trim().length === 0 || value.name.length > 80) return false;
  if (typeof value.rootId !== 'string' || !isRecord(value.nodes)) return false;
  const nodes = value.nodes as Record<string, AvioNode>;
  if (Object.keys(nodes).length === 0 || Object.keys(nodes).length > 60) return false;
  const root = nodes[value.rootId];
  if (!root || root.id !== value.rootId || root.type !== 'Section') return false;
  const rootId = 'saved-section-validation-root';
  if (Object.prototype.hasOwnProperty.call(nodes, rootId)) return false;
  const document: AvioPageDocument = {
    schemaVersion: 1,
    pageId: 'saved-section-validation',
    rootNodeId: rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [value.rootId] },
      },
      ...nodes,
    },
  };
  return validateAvioPageDocument(document).valid;
}

export function readAvioSavedSections(settings: JsonObject): AvioSavedSection[] {
  const saved = settings.savedSections;
  if (!Array.isArray(saved)) return [];
  return saved.filter(validateSavedSection).map((section) => JSON.parse(JSON.stringify(section)) as AvioSavedSection).slice(0, 30);
}

export function createAvioSavedSection(
  document: AvioPageDocument,
  rootId: string,
  name: string,
  id: string,
): AvioSavedSection {
  const root = document.nodes[rootId];
  const normalizedName = name.trim();
  if (!root || root.type !== 'Section') throw new Error('Select a section before saving it to your library.');
  if (!normalizedName || normalizedName.length > 80) throw new Error('Give this saved section a name of 1–80 characters.');
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new Error('The saved section ID is invalid.');

  const nodes: Record<string, AvioNode> = Object.create(null);
  const visiting = new Set<string>();
  const visit = (nodeId: string) => {
    if (visiting.has(nodeId)) throw new Error('This section contains a circular layout and cannot be saved.');
    if (nodes[nodeId]) return;
    const node = document.nodes[nodeId];
    if (!node) throw new Error('This section contains a missing element and cannot be saved.');
    if (node.meta?.locked) throw new Error('Unlock every element in this section before saving it.');
    if (Object.keys(nodes).length >= 60) throw new Error('This section is too large to save. Keep reusable sections to 60 elements or fewer.');
    visiting.add(nodeId);
    nodes[nodeId] = JSON.parse(JSON.stringify(node)) as AvioNode;
    for (const childId of Object.values(node.slots).flat()) visit(childId);
    visiting.delete(nodeId);
  };
  visit(rootId);

  const saved: AvioSavedSection = { id, name: normalizedName, rootId, nodes };
  if (!validateSavedSection(saved)) throw new Error('This section does not pass document validation and cannot be saved.');
  return saved;
}

export function cloneAvioSavedSection(section: AvioSavedSection, createId: () => string): Record<string, AvioNode> {
  const idMap = new Map<string, string>();
  for (const oldId of Object.keys(section.nodes)) {
    const nextId = createId();
    if (!nextId || idMap.has(nextId) || [...idMap.values()].includes(nextId)) {
      throw new Error('The ID generator returned an empty or duplicate ID.');
    }
    idMap.set(oldId, nextId);
  }
  const cloned: Record<string, AvioNode> = Object.create(null);
  for (const [oldId, original] of Object.entries(section.nodes)) {
    const id = idMap.get(oldId)!;
    cloned[id] = {
      ...JSON.parse(JSON.stringify(original)) as AvioNode,
      id,
      slots: Object.fromEntries(Object.entries(original.slots).map(([slot, children]) => [
        slot,
        children.map((childId) => {
          const mapped = idMap.get(childId);
          if (!mapped) throw new Error('The saved section contains an invalid child reference.');
          return mapped;
        }),
      ])),
      meta: original.meta ? { ...original.meta } : undefined,
    };
  }
  return cloned;
}


/** Build a non-editable preview document around a saved section without changing the saved source. */
export function createAvioSavedSectionPreviewDocument(section: AvioSavedSection): AvioPageDocument {
  let rootId = 'preview_saved_section_' + section.id + '_root';
  while (Object.prototype.hasOwnProperty.call(section.nodes, rootId)) rootId += '_preview';
  const document: AvioPageDocument = {
    schemaVersion: 1,
    pageId: 'preview_saved_section_' + section.id,
    rootNodeId: rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [section.rootId] },
      },
      ...JSON.parse(JSON.stringify(section.nodes)) as Record<string, AvioNode>,
    },
  };
  const validation = validateAvioPageDocument(document);
  if (!validation.valid) throw new Error('This saved section cannot be previewed because its document is invalid.');
  return document;
}
