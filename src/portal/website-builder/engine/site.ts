import { validateAvioPageDocument } from './document';
import { createAvioTemplateSubtree } from './templates';
import { mergeAvioSiteTheme, validateAvioSiteTheme } from './theme';
import type {
  AvioGlobalPart,
  AvioGlobalPartKind,
  AvioNode,
  AvioPageDocument,
  AvioSiteManifest,
  AvioDocumentIssue,
  AvioDocumentValidation,
} from './types';

const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const RESERVED = new Set(['__proto__', 'prototype', 'constructor', 'toString', 'toLocaleString', 'valueOf', 'hasOwnProperty']);

type RecordValue = Record<string, unknown>;
const isRecord = (value: unknown): value is RecordValue =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isSafeId = (value: unknown): value is string =>
  typeof value === 'string' && SAFE_ID.test(value) && !RESERVED.has(value);

function issue(issues: AvioDocumentIssue[], code: string, path: string, message: string) {
  issues.push({ code, path, message });
}

export function createEmptyAvioSiteManifest(siteId: string, pageId: string): AvioSiteManifest {
  return {
    schemaVersion: 1,
    siteId,
    pageOrder: [pageId],
    theme: mergeAvioSiteTheme(),
    globalParts: {},
    settings: {},
  };
}

export function validateAvioSiteManifest(input: unknown): AvioDocumentValidation {
  const issues: AvioDocumentIssue[] = [];
  if (!isRecord(input)) {
    issue(issues, 'invalid_site_manifest', '$', 'A site manifest must be an object.');
    return { valid: false, issues };
  }
  if (input.schemaVersion !== 1) issue(issues, 'unsupported_site_schema', '$.schemaVersion', 'This site manifest version is not supported.');
  if (!isSafeId(input.siteId)) issue(issues, 'invalid_site_id', '$.siteId', 'Site ID must be a safe stable identifier.');
  if (!Array.isArray(input.pageOrder) || input.pageOrder.some((id) => !isSafeId(id))) {
    issue(issues, 'invalid_page_order', '$.pageOrder', 'Page order must be an array of safe page IDs.');
  } else if (new Set(input.pageOrder).size !== input.pageOrder.length) {
    issue(issues, 'duplicate_page_order', '$.pageOrder', 'Page order cannot contain duplicate page IDs.');
  }
  if (!isRecord(input.theme)) {
    issue(issues, 'invalid_site_theme', '$.theme', 'A site theme must be an object.');
  } else {
    for (const message of validateAvioSiteTheme(input.theme).issues) issue(issues, 'invalid_site_theme_token', '$.theme', message);
  }
  if (!isRecord(input.settings)) issue(issues, 'invalid_site_settings', '$.settings', 'Site settings must be an object.');
  if (!isRecord(input.globalParts)) {
    issue(issues, 'invalid_global_parts', '$.globalParts', 'Global parts must be an object.');
    return { valid: false, issues };
  }

  try {
    const serialized = JSON.stringify(input);
    if (typeof serialized !== 'string' || new TextEncoder().encode(serialized).length > 250 * 1024) {
      issue(issues, 'site_manifest_too_large', '
    const part = input.globalParts[kind];
    if (part === undefined) continue;
    if (!isRecord(part)) {
      issue(issues, 'invalid_global_part', '$.globalParts.' + kind, 'A global part must be an object.');
      continue;
    }
    if (!isSafeId(part.id) || typeof part.name !== 'string' || part.name.trim().length === 0 || part.name.length > 120 || part.kind !== kind || typeof part.enabled !== 'boolean' || !isSafeId(part.rootId)) {
      issue(issues, 'invalid_global_part_metadata', '$.globalParts.' + kind, 'Global part metadata is invalid.');
      continue;
    }
    if (globalPartIds.has(part.id)) issue(issues, 'duplicate_global_part_id', '$.globalParts.' + kind + '.id', 'Global part IDs must be unique.');
    globalPartIds.add(part.id);
    if (!isRecord(part.nodes)) {
      issue(issues, 'invalid_global_part_nodes', '$.globalParts.' + kind + '.nodes', 'Global part nodes must be an object.');
      continue;
    }
    const root = part.nodes[part.rootId] as AvioNode | undefined;
    const expectedType = kind === 'header' ? 'Navigation' : 'Footer';
    if (!root || root.type !== expectedType) {
      issue(issues, 'invalid_global_part_root', '$.globalParts.' + kind + '.rootId', 'The ' + kind + ' must have a ' + expectedType + ' root.');
      continue;
    }
    const validationRootId = 'avio-site-validation-root';
    const validationDocument: AvioPageDocument = {
      schemaVersion: 1,
      pageId: 'avio-site-validation',
      rootNodeId: validationRootId,
      nodes: {
        [validationRootId]: {
          id: validationRootId,
          type: 'PageRoot',
          componentVersion: 1,
          props: {},
          styles: {},
          slots: { content: [part.rootId] },
        },
        ...(part.nodes as Record<string, AvioNode>),
      },
    };
    const partValidation = validateAvioPageDocument(validationDocument);
    for (const item of partValidation.issues) {
      issues.push({
        ...item,
        path: '$.globalParts.' + kind + item.path.slice(1),
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

export function createAvioGlobalPartFromTemplate(
  kind: AvioGlobalPartKind,
  templateId: string,
  id: string,
  name: string,
  createId: () => string,
): AvioGlobalPart {
  if (!isSafeId(id)) throw new Error('Global part ID must be a safe stable identifier.');
  const subtree = createAvioTemplateSubtree(templateId, createId);
  const root = subtree.nodes[subtree.rootId];
  const expectedType = kind === 'header' ? 'Navigation' : 'Footer';
  if (!root || root.type !== expectedType) throw new Error('The selected template is not a valid ' + kind + ' template.');
  return {
    id,
    kind,
    name,
    rootId: subtree.rootId,
    nodes: subtree.nodes,
    enabled: true,
  };
}

function hashId(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function removeSubtree(nodes: Record<string, AvioNode>, nodeId: string) {
  const node = nodes[nodeId];
  if (!node) return;
  for (const childId of Object.values(node.slots).flat()) removeSubtree(nodes, childId);
  delete nodes[nodeId];
}

function appendGlobalPart(
  pageNodes: Record<string, AvioNode>,
  part: AvioGlobalPart,
  partIndex: number,
): { rootId: string; nodes: Record<string, AvioNode> } {
  const idMap = new Map<string, string>();
  for (const originalId of Object.keys(part.nodes)) {
    const mappedId = 'global_' + hashId(part.id + ':' + originalId) + '_' + originalId.slice(0, 72);
    if (Object.prototype.hasOwnProperty.call(pageNodes, mappedId)) {
      throw new Error('A global part node ID collided with a page node ID.');
    }
    idMap.set(originalId, mappedId);
  }
  const nodes: Record<string, AvioNode> = Object.create(null);
  for (const [originalId, original] of Object.entries(part.nodes)) {
    const id = idMap.get(originalId)!;
    nodes[id] = {
      ...JSON.parse(JSON.stringify(original)) as AvioNode,
      id,
      slots: Object.fromEntries(
        Object.entries(original.slots).map(([slot, children]) => [slot, children.map((childId) => idMap.get(childId) ?? childId)]),
      ),
      meta: { ...(original.meta ?? {}), label: original.meta?.label ?? (partIndex === 0 ? 'Global header' : 'Global footer') },
    };
  }
  return { rootId: idMap.get(part.rootId)!, nodes };
}

export function composeAvioPageWithGlobalParts(
  page: AvioPageDocument,
  site: AvioSiteManifest,
): AvioPageDocument {
  const siteValidation = validateAvioSiteManifest(site);
  if (!siteValidation.valid) throw new Error('Cannot compose an invalid site manifest: ' + siteValidation.issues.map((item) => item.message).join(' '));
  const next: AvioPageDocument = JSON.parse(JSON.stringify(page)) as AvioPageDocument;
  const root = next.nodes[next.rootNodeId];
  if (!root) throw new Error('Cannot compose global parts onto a page without a root.');
  const nodes: Record<string, AvioNode> = { ...next.nodes };
  let content = [...(root.slots.content ?? [])];

  const header = site.globalParts.header?.enabled ? site.globalParts.header : undefined;
  const footer = site.globalParts.footer?.enabled ? site.globalParts.footer : undefined;

  if (header) {
    content = content.filter((id) => {
      const node = nodes[id];
      if (node?.type !== 'Navigation') return true;
      removeSubtree(nodes, id);
      return false;
    });
  }
  if (footer) {
    content = content.filter((id) => {
      const node = nodes[id];
      if (node?.type !== 'Footer') return true;
      removeSubtree(nodes, id);
      return false;
    });
  }

  const additions: string[] = [];
  if (header) {
    const inserted = appendGlobalPart(nodes, header, 0);
    Object.assign(nodes, inserted.nodes);
    additions.push(inserted.rootId);
  }
  if (footer) {
    const inserted = appendGlobalPart(nodes, footer, 1);
    Object.assign(nodes, inserted.nodes);
    content.push(inserted.rootId);
  }

  root.slots = { ...root.slots, content: [...additions, ...content] };
  next.nodes = nodes;
  const validation = validateAvioPageDocument(next);
  if (!validation.valid) {
    throw new Error('Composed page is invalid: ' + validation.issues.map((item) => item.message).join(' '));
  }
  return next;
}
, 'A site manifest cannot exceed 250 KB.');
    }
  } catch {
    issue(issues, 'invalid_site_manifest_json', '
    const part = input.globalParts[kind];
    if (part === undefined) continue;
    if (!isRecord(part)) {
      issue(issues, 'invalid_global_part', '$.globalParts.' + kind, 'A global part must be an object.');
      continue;
    }
    if (!isSafeId(part.id) || typeof part.name !== 'string' || part.kind !== kind || typeof part.enabled !== 'boolean' || !isSafeId(part.rootId)) {
      issue(issues, 'invalid_global_part_metadata', '$.globalParts.' + kind, 'Global part metadata is invalid.');
      continue;
    }
    if (!isRecord(part.nodes)) {
      issue(issues, 'invalid_global_part_nodes', '$.globalParts.' + kind + '.nodes', 'Global part nodes must be an object.');
      continue;
    }
    const root = part.nodes[part.rootId] as AvioNode | undefined;
    const expectedType = kind === 'header' ? 'Navigation' : 'Footer';
    if (!root || root.type !== expectedType) {
      issue(issues, 'invalid_global_part_root', '$.globalParts.' + kind + '.rootId', 'The ' + kind + ' must have a ' + expectedType + ' root.');
      continue;
    }
    const validationRootId = 'avio-site-validation-root';
    const validationDocument: AvioPageDocument = {
      schemaVersion: 1,
      pageId: 'avio-site-validation',
      rootNodeId: validationRootId,
      nodes: {
        [validationRootId]: {
          id: validationRootId,
          type: 'PageRoot',
          componentVersion: 1,
          props: {},
          styles: {},
          slots: { content: [part.rootId] },
        },
        ...(part.nodes as Record<string, AvioNode>),
      },
    };
    const partValidation = validateAvioPageDocument(validationDocument);
    for (const item of partValidation.issues) {
      issues.push({
        ...item,
        path: '$.globalParts.' + kind + item.path.slice(1),
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

export function createAvioGlobalPartFromTemplate(
  kind: AvioGlobalPartKind,
  templateId: string,
  id: string,
  name: string,
  createId: () => string,
): AvioGlobalPart {
  if (!isSafeId(id)) throw new Error('Global part ID must be a safe stable identifier.');
  const subtree = createAvioTemplateSubtree(templateId, createId);
  const root = subtree.nodes[subtree.rootId];
  const expectedType = kind === 'header' ? 'Navigation' : 'Footer';
  if (!root || root.type !== expectedType) throw new Error('The selected template is not a valid ' + kind + ' template.');
  return {
    id,
    kind,
    name,
    rootId: subtree.rootId,
    nodes: subtree.nodes,
    enabled: true,
  };
}

function hashId(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function removeSubtree(nodes: Record<string, AvioNode>, nodeId: string) {
  const node = nodes[nodeId];
  if (!node) return;
  for (const childId of Object.values(node.slots).flat()) removeSubtree(nodes, childId);
  delete nodes[nodeId];
}

function appendGlobalPart(
  pageNodes: Record<string, AvioNode>,
  part: AvioGlobalPart,
  partIndex: number,
): { rootId: string; nodes: Record<string, AvioNode> } {
  const idMap = new Map<string, string>();
  for (const originalId of Object.keys(part.nodes)) {
    const mappedId = 'global_' + hashId(part.id + ':' + originalId) + '_' + originalId.slice(0, 72);
    if (Object.prototype.hasOwnProperty.call(pageNodes, mappedId)) {
      throw new Error('A global part node ID collided with a page node ID.');
    }
    idMap.set(originalId, mappedId);
  }
  const nodes: Record<string, AvioNode> = Object.create(null);
  for (const [originalId, original] of Object.entries(part.nodes)) {
    const id = idMap.get(originalId)!;
    nodes[id] = {
      ...JSON.parse(JSON.stringify(original)) as AvioNode,
      id,
      slots: Object.fromEntries(
        Object.entries(original.slots).map(([slot, children]) => [slot, children.map((childId) => idMap.get(childId) ?? childId)]),
      ),
      meta: { ...(original.meta ?? {}), label: original.meta?.label ?? (partIndex === 0 ? 'Global header' : 'Global footer') },
    };
  }
  return { rootId: idMap.get(part.rootId)!, nodes };
}

export function composeAvioPageWithGlobalParts(
  page: AvioPageDocument,
  site: AvioSiteManifest,
): AvioPageDocument {
  const siteValidation = validateAvioSiteManifest(site);
  if (!siteValidation.valid) throw new Error('Cannot compose an invalid site manifest: ' + siteValidation.issues.map((item) => item.message).join(' '));
  const next: AvioPageDocument = JSON.parse(JSON.stringify(page)) as AvioPageDocument;
  const root = next.nodes[next.rootNodeId];
  if (!root) throw new Error('Cannot compose global parts onto a page without a root.');
  const nodes: Record<string, AvioNode> = { ...next.nodes };
  let content = [...(root.slots.content ?? [])];

  const header = site.globalParts.header?.enabled ? site.globalParts.header : undefined;
  const footer = site.globalParts.footer?.enabled ? site.globalParts.footer : undefined;

  if (header) {
    content = content.filter((id) => {
      const node = nodes[id];
      if (node?.type !== 'Navigation') return true;
      removeSubtree(nodes, id);
      return false;
    });
  }
  if (footer) {
    content = content.filter((id) => {
      const node = nodes[id];
      if (node?.type !== 'Footer') return true;
      removeSubtree(nodes, id);
      return false;
    });
  }

  const additions: string[] = [];
  if (header) {
    const inserted = appendGlobalPart(nodes, header, 0);
    Object.assign(nodes, inserted.nodes);
    additions.push(inserted.rootId);
  }
  if (footer) {
    const inserted = appendGlobalPart(nodes, footer, 1);
    Object.assign(nodes, inserted.nodes);
    content.push(inserted.rootId);
  }

  root.slots = { ...root.slots, content: [...additions, ...content] };
  next.nodes = nodes;
  const validation = validateAvioPageDocument(next);
  if (!validation.valid) {
    throw new Error('Composed page is invalid: ' + validation.issues.map((item) => item.message).join(' '));
  }
  return next;
}
, 'A site manifest must contain serializable JSON data.');
  }

  const globalPartIds = new Set<string>();
  for (const kind of ['header', 'footer'] as const) {
    const part = input.globalParts[kind];
    if (part === undefined) continue;
    if (!isRecord(part)) {
      issue(issues, 'invalid_global_part', '$.globalParts.' + kind, 'A global part must be an object.');
      continue;
    }
    if (!isSafeId(part.id) || typeof part.name !== 'string' || part.kind !== kind || typeof part.enabled !== 'boolean' || !isSafeId(part.rootId)) {
      issue(issues, 'invalid_global_part_metadata', '$.globalParts.' + kind, 'Global part metadata is invalid.');
      continue;
    }
    if (!isRecord(part.nodes)) {
      issue(issues, 'invalid_global_part_nodes', '$.globalParts.' + kind + '.nodes', 'Global part nodes must be an object.');
      continue;
    }
    const root = part.nodes[part.rootId] as AvioNode | undefined;
    const expectedType = kind === 'header' ? 'Navigation' : 'Footer';
    if (!root || root.type !== expectedType) {
      issue(issues, 'invalid_global_part_root', '$.globalParts.' + kind + '.rootId', 'The ' + kind + ' must have a ' + expectedType + ' root.');
      continue;
    }
    const validationRootId = 'avio-site-validation-root';
    const validationDocument: AvioPageDocument = {
      schemaVersion: 1,
      pageId: 'avio-site-validation',
      rootNodeId: validationRootId,
      nodes: {
        [validationRootId]: {
          id: validationRootId,
          type: 'PageRoot',
          componentVersion: 1,
          props: {},
          styles: {},
          slots: { content: [part.rootId] },
        },
        ...(part.nodes as Record<string, AvioNode>),
      },
    };
    const partValidation = validateAvioPageDocument(validationDocument);
    for (const item of partValidation.issues) {
      issues.push({
        ...item,
        path: '$.globalParts.' + kind + item.path.slice(1),
      });
    }
  }

  return { valid: issues.length === 0, issues };
}

export function createAvioGlobalPartFromTemplate(
  kind: AvioGlobalPartKind,
  templateId: string,
  id: string,
  name: string,
  createId: () => string,
): AvioGlobalPart {
  if (!isSafeId(id)) throw new Error('Global part ID must be a safe stable identifier.');
  const subtree = createAvioTemplateSubtree(templateId, createId);
  const root = subtree.nodes[subtree.rootId];
  const expectedType = kind === 'header' ? 'Navigation' : 'Footer';
  if (!root || root.type !== expectedType) throw new Error('The selected template is not a valid ' + kind + ' template.');
  return {
    id,
    kind,
    name,
    rootId: subtree.rootId,
    nodes: subtree.nodes,
    enabled: true,
  };
}

function hashId(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function removeSubtree(nodes: Record<string, AvioNode>, nodeId: string) {
  const node = nodes[nodeId];
  if (!node) return;
  for (const childId of Object.values(node.slots).flat()) removeSubtree(nodes, childId);
  delete nodes[nodeId];
}

function appendGlobalPart(
  pageNodes: Record<string, AvioNode>,
  part: AvioGlobalPart,
  partIndex: number,
): { rootId: string; nodes: Record<string, AvioNode> } {
  const idMap = new Map<string, string>();
  for (const originalId of Object.keys(part.nodes)) {
    const mappedId = 'global_' + hashId(part.id + ':' + originalId) + '_' + originalId.slice(0, 72);
    if (Object.prototype.hasOwnProperty.call(pageNodes, mappedId)) {
      throw new Error('A global part node ID collided with a page node ID.');
    }
    idMap.set(originalId, mappedId);
  }
  const nodes: Record<string, AvioNode> = Object.create(null);
  for (const [originalId, original] of Object.entries(part.nodes)) {
    const id = idMap.get(originalId)!;
    nodes[id] = {
      ...JSON.parse(JSON.stringify(original)) as AvioNode,
      id,
      slots: Object.fromEntries(
        Object.entries(original.slots).map(([slot, children]) => [slot, children.map((childId) => idMap.get(childId) ?? childId)]),
      ),
      meta: { ...(original.meta ?? {}), label: original.meta?.label ?? (partIndex === 0 ? 'Global header' : 'Global footer') },
    };
  }
  return { rootId: idMap.get(part.rootId)!, nodes };
}

export function composeAvioPageWithGlobalParts(
  page: AvioPageDocument,
  site: AvioSiteManifest,
): AvioPageDocument {
  const siteValidation = validateAvioSiteManifest(site);
  if (!siteValidation.valid) throw new Error('Cannot compose an invalid site manifest: ' + siteValidation.issues.map((item) => item.message).join(' '));
  const next: AvioPageDocument = JSON.parse(JSON.stringify(page)) as AvioPageDocument;
  const root = next.nodes[next.rootNodeId];
  if (!root) throw new Error('Cannot compose global parts onto a page without a root.');
  const nodes: Record<string, AvioNode> = { ...next.nodes };
  let content = [...(root.slots.content ?? [])];

  const header = site.globalParts.header?.enabled ? site.globalParts.header : undefined;
  const footer = site.globalParts.footer?.enabled ? site.globalParts.footer : undefined;

  if (header) {
    content = content.filter((id) => {
      const node = nodes[id];
      if (node?.type !== 'Navigation') return true;
      removeSubtree(nodes, id);
      return false;
    });
  }
  if (footer) {
    content = content.filter((id) => {
      const node = nodes[id];
      if (node?.type !== 'Footer') return true;
      removeSubtree(nodes, id);
      return false;
    });
  }

  const additions: string[] = [];
  if (header) {
    const inserted = appendGlobalPart(nodes, header, 0);
    Object.assign(nodes, inserted.nodes);
    additions.push(inserted.rootId);
  }
  if (footer) {
    const inserted = appendGlobalPart(nodes, footer, 1);
    Object.assign(nodes, inserted.nodes);
    content.push(inserted.rootId);
  }

  root.slots = { ...root.slots, content: [...additions, ...content] };
  next.nodes = nodes;
  const validation = validateAvioPageDocument(next);
  if (!validation.valid) {
    throw new Error('Composed page is invalid: ' + validation.issues.map((item) => item.message).join(' '));
  }
  return next;
}
