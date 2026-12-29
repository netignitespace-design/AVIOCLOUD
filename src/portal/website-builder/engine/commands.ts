import { validateAvioPageDocument } from './document';
import { getAvioComponent } from './registry';
import type {
  AvioNode,
  AvioNodeMotionPreset,
  AvioNodeHoverPreset,
  AvioPageDocument,
  AvioResponsiveStyles,
  JsonObject,
  JsonValue,
} from './types';

export type AvioCommand =
  | { type: 'insert-node'; node: AvioNode; parentId: string; slot: string; index: number }
  | { type: 'remove-node'; nodeId: string }
  | { type: 'duplicate-node'; nodeId: string; parentId: string; slot: string; index: number }
  | { type: 'move-node'; nodeId: string; parentId: string; slot: string; index: number }
  | { type: 'set-prop'; nodeId: string; path: string[]; value: JsonValue }
  | { type: 'unset-prop'; nodeId: string; path: string[] }
  | { type: 'set-styles'; nodeId: string; breakpoint: 'base' | 'tablet' | 'mobile'; styles: Record<string, string | number> | null }
  | { type: 'set-meta'; nodeId: string; patch: { label?: string | null; locked?: boolean | null; hidden?: boolean | null; motion?: AvioNodeMotionPreset | null; hover?: AvioNodeHoverPreset | null } }
  | { type: 'set-page-setting'; key: string; value: JsonValue }
  | { type: 'unset-page-setting'; key: string }
  | { type: 'restore-subtree'; parentId: string; slot: string; index: number; nodes: Record<string, AvioNode> }
  | { type: 'batch'; commands: AvioCommand[] };

export type AvioCommandResult = {
  document: AvioPageDocument;
  /** Execute this command to reverse the operation. */
  inverse: AvioCommand;
  /** A replayable command with generated IDs and resolved positions made explicit. */
  normalized: AvioCommand;
};

export type AvioCommandOptions = {
  createId?: () => string;
  validate?: boolean;
};

export class AvioCommandError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'AvioCommandError';
  }
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function assertSafePathSegment(segment: string) {
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(segment) || ['__proto__', 'prototype', 'constructor'].includes(segment)) {
    throw new AvioCommandError('Property path contains an invalid segment.', 'invalid_prop_path');
  }
}

function requireNode(document: AvioPageDocument, nodeId: string): AvioNode {
  const node = Object.prototype.hasOwnProperty.call(document.nodes, nodeId) ? document.nodes[nodeId] : undefined;
  if (!node) throw new AvioCommandError(`Node "${nodeId}" does not exist.`, 'node_not_found');
  return node;
}

function getParentLocation(document: AvioPageDocument, nodeId: string) {
  for (const parent of Object.values(document.nodes)) {
    for (const [slot, children] of Object.entries(parent.slots)) {
      const index = children.indexOf(nodeId);
      if (index !== -1) return { parentId: parent.id, slot, index };
    }
  }
  return null;
}

function assertInsertTarget(document: AvioPageDocument, parentId: string, slotName: string, node: AvioNode) {
  const parent = requireNode(document, parentId);
  const parentDefinition = getAvioComponent(parent.type);
  const slot = parentDefinition?.slots[slotName];
  if (!slot) throw new AvioCommandError(`Slot "${slotName}" is not available on ${parent.type}.`, 'invalid_slot');
  if (!slot.accepts.includes(node.type)) {
    throw new AvioCommandError(`${node.type} cannot be inserted into ${parent.type}.`, 'invalid_child_type');
  }
  if (parent.meta?.locked) throw new AvioCommandError('The destination is locked.', 'destination_locked');
  return parent;
}

function assertIndex(index: number, length: number) {
  if (!Number.isInteger(index) || index < 0 || index > length) {
    throw new AvioCommandError('The target position is outside the destination slot.', 'invalid_index');
  }
}

function collectSubtree(document: AvioPageDocument, rootId: string): Record<string, AvioNode> {
  const result: Record<string, AvioNode> = {};
  const visit = (nodeId: string) => {
    const node = requireNode(document, nodeId);
    if (result[nodeId]) return;
    result[nodeId] = clone(node);
    for (const children of Object.values(node.slots)) for (const childId of children) visit(childId);
  };
  visit(rootId);
  if (Object.values(result).some((node) => node.meta?.locked)) {
    throw new AvioCommandError('The subtree contains a locked element.', 'subtree_locked');
  }
  return result;
}

function removeSubtree(document: AvioPageDocument, nodeId: string) {
  const target = requireNode(document, nodeId);
  if (target.meta?.locked) throw new AvioCommandError('This node is locked.', 'node_locked');
  const location = getParentLocation(document, nodeId);
  if (!location) throw new AvioCommandError('The page root cannot be removed or moved.', 'root_operation');
  const parent = requireNode(document, location.parentId);
  if (parent.meta?.locked) throw new AvioCommandError('The parent is locked.', 'parent_locked');
  const subtree = collectSubtree(document, nodeId);
  const nodes = { ...document.nodes };
  for (const id of Object.keys(subtree)) delete nodes[id];
  const children = [...parent.slots[location.slot]];
  children.splice(location.index, 1);
  nodes[parent.id] = { ...parent, slots: { ...parent.slots, [location.slot]: children } };
  return {
    document: { ...document, nodes },
    location,
    subtree,
  };
}

function setPath(target: JsonObject, path: string[], value: JsonValue): JsonObject {
  if (path.length === 0) throw new AvioCommandError('A property path cannot be empty.', 'invalid_prop_path');
  const next = clone(target);
  let cursor: Record<string, JsonValue> = next;
  for (const segment of path.slice(0, -1)) {
    assertSafePathSegment(segment);
    const current = cursor[segment];
    if (current === undefined) {
      cursor[segment] = {};
    } else if (current === null || typeof current !== 'object' || Array.isArray(current)) {
      throw new AvioCommandError('The property path crosses a non-object value.', 'invalid_prop_path');
    }
    cursor = cursor[segment] as Record<string, JsonValue>;
  }
  const last = path[path.length - 1];
  assertSafePathSegment(last);
  cursor[last] = clone(value);
  return next;
}

function applyOne(
  document: AvioPageDocument,
  command: Exclude<AvioCommand, { type: 'batch' }>,
  options: AvioCommandOptions,
): AvioCommandResult {
  switch (command.type) {
    case 'insert-node': {
      if (Object.prototype.hasOwnProperty.call(document.nodes, command.node.id)) throw new AvioCommandError('A node with this ID already exists.', 'duplicate_node_id');
      const parent = assertInsertTarget(document, command.parentId, command.slot, command.node);
      const children = parent.slots[command.slot] ?? [];
      assertIndex(command.index, children.length);
      const node = clone(command.node);
      if (Object.values(node.slots).some((items) => items.length > 0)) {
        throw new AvioCommandError('Insert one node at a time; use a batch to insert a subtree.', 'nested_insert_not_supported');
      }
      const nextChildren = [...children];
      nextChildren.splice(command.index, 0, node.id);
      const next = {
        ...document,
        nodes: {
          ...document.nodes,
          [node.id]: node,
          [parent.id]: { ...parent, slots: { ...parent.slots, [command.slot]: nextChildren } },
        },
      };
      return { document: next, inverse: { type: 'remove-node', nodeId: node.id }, normalized: { ...command, node } };
    }
    case 'duplicate-node': {
      if (!options.createId) throw new AvioCommandError('Duplicating a node requires an ID generator.', 'id_generator_required');
      const source = requireNode(document, command.nodeId);
      if (source.meta?.locked) throw new AvioCommandError('This node is locked.', 'node_locked');
      if (source.id === document.rootNodeId) throw new AvioCommandError('The page root cannot be duplicated.', 'root_operation');
      const parent = assertInsertTarget(document, command.parentId, command.slot, source);
      const children = parent.slots[command.slot] ?? [];
      assertIndex(command.index, children.length);
      const sourceTree = collectSubtree(document, source.id);
      const idMap = new Map<string, string>();
      for (const oldId of Object.keys(sourceTree)) {
        const nextId = options.createId();
        if (!nextId || document.nodes[nextId] || [...idMap.values()].includes(nextId)) {
          throw new AvioCommandError('The ID generator returned an empty or duplicate ID.', 'duplicate_node_id');
        }
        idMap.set(oldId, nextId);
      }
      const duplicatedNodes: Record<string, AvioNode> = {};
      for (const [oldId, original] of Object.entries(sourceTree)) {
        const nextId = idMap.get(oldId)!;
        const slots = Object.fromEntries(
          Object.entries(original.slots).map(([slotName, childIds]) => [
            slotName,
            childIds.map((childId) => idMap.get(childId)!),
          ]),
        );
        duplicatedNodes[nextId] = { ...clone(original), id: nextId, slots, meta: original.meta ? { ...original.meta } : undefined };
      }
      const rootId = idMap.get(source.id)!;
      const nextChildren = [...children];
      nextChildren.splice(command.index, 0, rootId);
      return {
        document: {
          ...document,
          nodes: {
            ...document.nodes,
            ...duplicatedNodes,
            [parent.id]: { ...parent, slots: { ...parent.slots, [command.slot]: nextChildren } },
          },
        },
        inverse: { type: 'remove-node', nodeId: rootId },
        normalized: {
          type: 'restore-subtree',
          parentId: command.parentId,
          slot: command.slot,
          index: command.index,
          nodes: duplicatedNodes,
        },
      };
    }
    case 'remove-node': {
      const removed = removeSubtree(document, command.nodeId);
      return {
        document: removed.document,
        inverse: {
          type: 'restore-subtree',
          parentId: removed.location.parentId,
          slot: removed.location.slot,
          index: removed.location.index,
          nodes: removed.subtree,
        },
        normalized: command,
      };
    }
    case 'restore-subtree': {
      const parent = requireNode(document, command.parentId);
      const root = command.nodes[Object.keys(command.nodes)[0]];
      if (!root) throw new AvioCommandError('The restored subtree is empty.', 'empty_subtree');
      assertInsertTarget(document, command.parentId, command.slot, root);
      const children = parent.slots[command.slot] ?? [];
      assertIndex(command.index, children.length);
      for (const id of Object.keys(command.nodes)) {
        if (Object.prototype.hasOwnProperty.call(document.nodes, id)) throw new AvioCommandError(`Node ID "${id}" is already in use.`, 'duplicate_node_id');
      }
      const nextChildren = [...children];
      nextChildren.splice(command.index, 0, root.id);
      return {
        document: {
          ...document,
          nodes: {
            ...document.nodes,
            ...clone(command.nodes),
            [parent.id]: { ...parent, slots: { ...parent.slots, [command.slot]: nextChildren } },
          },
        },
        inverse: { type: 'remove-node', nodeId: root.id },
        normalized: clone(command),
      };
    }
    case 'move-node': {
      const node = requireNode(document, command.nodeId);
      if (node.id === document.rootNodeId) throw new AvioCommandError('The page root cannot be moved.', 'root_operation');
      if (node.meta?.locked) throw new AvioCommandError('This node is locked.', 'node_locked');
      const origin = getParentLocation(document, node.id);
      if (!origin) throw new AvioCommandError('The node has no parent.', 'missing_parent');
      const destination = assertInsertTarget(document, command.parentId, command.slot, node);
      if (destination.id === node.id) throw new AvioCommandError('A node cannot contain itself.', 'document_cycle');
      const subtree = collectSubtree(document, node.id);
      if (Object.keys(subtree).includes(destination.id)) throw new AvioCommandError('A node cannot be moved into its own descendants.', 'document_cycle');
      const originParent = requireNode(document, origin.parentId);
      const originChildren = [...originParent.slots[origin.slot]];
      originChildren.splice(origin.index, 1);
      const nodesAfterRemoval = {
        ...document.nodes,
        [originParent.id]: { ...originParent, slots: { ...originParent.slots, [origin.slot]: originChildren } },
      };
      const nextDestination = nodesAfterRemoval[destination.id];
      const destinationChildren = [...(nextDestination.slots[command.slot] ?? [])];
      assertIndex(command.index, destinationChildren.length);
      destinationChildren.splice(command.index, 0, node.id);
      const next = {
        ...document,
        nodes: {
          ...nodesAfterRemoval,
          [destination.id]: { ...nextDestination, slots: { ...nextDestination.slots, [command.slot]: destinationChildren } },
        },
      };
      return {
        document: next,
        inverse: { type: 'move-node', nodeId: node.id, parentId: origin.parentId, slot: origin.slot, index: origin.index },
        normalized: clone(command),
      };
    }
    case 'set-prop': {
      const node = requireNode(document, command.nodeId);
      if (node.meta?.locked) throw new AvioCommandError('This node is locked.', 'node_locked');
      const oldValue = command.path.reduce<unknown>((value, key) => {
        if (value === null || typeof value !== 'object') return undefined;
        return (value as Record<string, unknown>)[key];
      }, node.props);
      const props = setPath(node.props, command.path, command.value);
      return {
        document: { ...document, nodes: { ...document.nodes, [node.id]: { ...node, props } } },
        inverse: oldValue === undefined
          ? { type: 'unset-prop', nodeId: node.id, path: [...command.path] }
          : { ...command, value: clone(oldValue) as JsonValue },
        normalized: clone(command),
      };
    }
    case 'unset-prop': {
      const node = requireNode(document, command.nodeId);
      if (node.meta?.locked) throw new AvioCommandError('This node is locked.', 'node_locked');
      if (command.path.length === 0) throw new AvioCommandError('A property path cannot be empty.', 'invalid_prop_path');
      const nextProps = clone(node.props);
      let cursor: Record<string, JsonValue> = nextProps;
      const ancestors: Array<{ parent: Record<string, JsonValue>; key: string }> = [];
      for (const segment of command.path.slice(0, -1)) {
        assertSafePathSegment(segment);
        const current = cursor[segment];
        if (current === null || typeof current !== 'object' || Array.isArray(current)) {
          throw new AvioCommandError('The property path does not exist.', 'unknown_prop');
        }
        ancestors.push({ parent: cursor, key: segment });
        cursor = current as Record<string, JsonValue>;
      }
      const last = command.path[command.path.length - 1];
      assertSafePathSegment(last);
      if (!(last in cursor)) throw new AvioCommandError('The property does not exist.', 'unknown_prop');
      const previous = clone(cursor[last]);
      delete cursor[last];
      for (let index = ancestors.length - 1; index >= 0; index -= 1) {
        const ancestor = ancestors[index];
        const value = ancestor.parent[ancestor.key];
        if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0) {
          delete ancestor.parent[ancestor.key];
        } else {
          break;
        }
      }
      return {
        document: { ...document, nodes: { ...document.nodes, [node.id]: { ...node, props: nextProps } } },
        inverse: { type: 'set-prop', nodeId: node.id, path: [...command.path], value: previous },
        normalized: clone(command),
      };
    }
    case 'set-styles': {
      const node = requireNode(document, command.nodeId);
      if (node.meta?.locked) throw new AvioCommandError('This node is locked.', 'node_locked');
      const oldStyles = node.styles[command.breakpoint] ?? null;
      const styles = { ...node.styles };
      if (command.styles === null || Object.keys(command.styles).length === 0) delete styles[command.breakpoint];
      else styles[command.breakpoint] = clone(command.styles) as AvioResponsiveStyles['base'];
      return {
        document: { ...document, nodes: { ...document.nodes, [node.id]: { ...node, styles } } },
        inverse: { ...command, styles: oldStyles },
        normalized: clone(command),
      };
    }
    case 'set-page-setting': {
      assertSafePathSegment(command.key);
      const oldValue = document.settings?.[command.key];
      const settings = { ...(document.settings ?? {}), [command.key]: clone(command.value) };
      return {
        document: { ...document, settings },
        inverse: oldValue === undefined
          ? { type: 'unset-page-setting', key: command.key }
          : { type: 'set-page-setting', key: command.key, value: clone(oldValue) },
        normalized: clone(command),
      };
    }
    case 'unset-page-setting': {
      assertSafePathSegment(command.key);
      const oldValue = document.settings?.[command.key];
      if (oldValue === undefined) throw new AvioCommandError('The page setting does not exist.', 'unknown_page_setting');
      const settings = { ...(document.settings ?? {}) };
      delete settings[command.key];
      return {
        document: { ...document, settings },
        inverse: { type: 'set-page-setting', key: command.key, value: clone(oldValue) },
        normalized: clone(command),
      };
    }
    case 'set-meta': {
      const node = requireNode(document, command.nodeId);
      const metaKeys = Object.keys(command.patch);
      const unlockOnly = metaKeys.length === 1 && metaKeys[0] === 'locked' && command.patch.locked === false;
      const undoLock = command.patch.locked === null && metaKeys.every((key) => key === 'locked' || command.patch[key as keyof typeof command.patch] === null);
      if (node.meta?.locked && !unlockOnly && !undoLock) throw new AvioCommandError('This node is locked. Unlock it before changing its metadata.', 'node_locked');
      const oldMeta = node.meta ?? {};
      const nextMeta = { ...oldMeta };
      const inversePatch: { label?: string | null; locked?: boolean | null; hidden?: boolean | null; motion?: AvioNodeMotionPreset | null; hover?: AvioNodeHoverPreset | null } = {};
      for (const key of ['label', 'locked', 'hidden', 'motion', 'hover'] as const) {
        const value = command.patch[key];
        if (value === undefined) continue;
        const previous = oldMeta[key];
        (inversePatch as Record<string, unknown>)[key] = previous ?? null;
        if (value === null) delete nextMeta[key];
        else (nextMeta as Record<string, unknown>)[key] = value;
      }
      return {
        document: { ...document, nodes: { ...document.nodes, [node.id]: { ...node, meta: Object.keys(nextMeta).length ? nextMeta : undefined } } },
        inverse: { type: 'set-meta', nodeId: node.id, patch: inversePatch },
        normalized: clone(command),
      };
    }
  }
}

export function applyAvioCommand(
  document: AvioPageDocument,
  command: AvioCommand,
  options: AvioCommandOptions = {},
): AvioCommandResult {
  if (command.type === 'batch') {
    if (command.commands.length === 0) throw new AvioCommandError('A transaction must contain at least one command.', 'empty_batch');
    let current = document;
    const inverses: AvioCommand[] = [];
    const normalized: AvioCommand[] = [];
    for (const child of command.commands) {
      const result = applyAvioCommand(current, child, { ...options, validate: false });
      current = result.document;
      inverses.unshift(result.inverse);
      normalized.push(result.normalized);
    }
    if (options.validate !== false) {
      const validation = validateAvioPageDocument(current);
      if (!validation.valid) throw new AvioCommandError(validation.issues.map((issue) => issue.message).join(' '), 'invalid_document');
    }
    return {
      document: current,
      inverse: { type: 'batch', commands: inverses },
      normalized: { type: 'batch', commands: normalized },
    };
  }

  const result = applyOne(document, command, options);
  if (options.validate !== false) {
    const validation = validateAvioPageDocument(result.document);
    if (!validation.valid) {
      throw new AvioCommandError(validation.issues.map((issue) => issue.message).join(' '), 'invalid_document');
    }
  }
  return result;
}
