import {
  AVIO_DOCUMENT_SCHEMA_VERSION,
  type AvioComponentRegistry,
  type AvioDocumentIssue,
  type AvioDocumentValidation,
  type AvioNode,
  type AvioPageDocument,
  type AvioResponsiveStyles,
  type AvioStyleProperty,
} from './types';
import { avioComponentRegistry } from './registry';

const STYLE_PROPERTIES = new Set<AvioStyleProperty>([
  'display', 'position', 'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight',
  'margin', 'marginBlock', 'marginInline', 'padding', 'paddingBlock', 'paddingInline',
  'gap', 'rowGap', 'columnGap', 'gridTemplateColumns', 'flexDirection', 'flexWrap',
  'alignItems', 'justifyContent', 'background', 'backgroundColor', 'color', 'fontFamily',
  'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textAlign', 'border',
  'borderRadius', 'boxShadow', 'overflow', 'aspectRatio', 'objectFit', 'visibility',
]);

const BREAKPOINTS = ['base', 'tablet', 'mobile'] as const;
const MAX_NODES = 1000;
const MAX_DEPTH = 60;
const MAX_TEXT_VALUE = 2048;
const MAX_DOCUMENT_BYTES = 80 * 1024;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
const RESERVED_IDS = new Set(['__proto__', 'prototype', 'constructor', 'toString', 'toLocaleString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__']);

type UnknownRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === 'string';
const isJsonObject = (value: unknown): value is Record<string, any> => isRecord(value);

function addIssue(issues: AvioDocumentIssue[], code: string, path: string, message: string) {
  issues.push({ code, path, message });
}

function validateStyles(value: unknown, path: string, issues: AvioDocumentIssue[]) {
  if (!isRecord(value)) {
    addIssue(issues, 'invalid_styles', path, 'Styles must be an object keyed by breakpoint.');
    return;
  }
  for (const [breakpoint, properties] of Object.entries(value)) {
    if (!BREAKPOINTS.includes(breakpoint as typeof BREAKPOINTS[number])) {
      addIssue(issues, 'unknown_breakpoint', path + '.' + breakpoint, 'This breakpoint is not supported.');
      continue;
    }
    if (!isRecord(properties)) {
      addIssue(issues, 'invalid_style_group', path + '.' + breakpoint, 'Breakpoint styles must be an object.');
      continue;
    }
    for (const [property, styleValue] of Object.entries(properties)) {
      const propertyPath = path + '.' + breakpoint + '.' + property;
      if (!STYLE_PROPERTIES.has(property as AvioStyleProperty)) {
        addIssue(issues, 'unknown_style_property', propertyPath, 'This style property is not supported.');
        continue;
      }
      if (!(typeof styleValue === 'string' || (typeof styleValue === 'number' && Number.isFinite(styleValue)))) {
        addIssue(issues, 'invalid_style_value', propertyPath, 'Style values must be strings or finite numbers.');
        continue;
      }
      if (typeof styleValue === 'string') {
        if (styleValue.length > MAX_TEXT_VALUE) addIssue(issues, 'style_value_too_long', propertyPath, 'Style values are too long.');
        if (/[;{}<>]/.test(styleValue) || /url\s*\(|expression\s*\(|javascript\s*:|@import|<\/style/i.test(styleValue)) {
          addIssue(issues, 'unsafe_style_value', propertyPath, 'This style value contains a disallowed construct.');
        }
      }
    }
  }
}

function validateNodeShape(value: unknown, key: string, path: string, issues: AvioDocumentIssue[]): value is AvioNode {
  if (!isRecord(value)) {
    addIssue(issues, 'invalid_node', path, 'Each node must be an object.');
    return false;
  }
  let structurallyValid = true;
  if (!isString(value.id) || !SAFE_ID.test(value.id) || RESERVED_IDS.has(value.id) || value.id !== key) {
    addIssue(issues, 'invalid_node_id', path + '.id', 'Node ID must be a non-empty stable ID matching its map key.');
    structurallyValid = false;
  }
  if (!isString(value.type) || value.type.length < 1 || value.type.length > 80) {
    addIssue(issues, 'invalid_node_type', path + '.type', 'Node type must be a non-empty string.');
    structurallyValid = false;
  }
  if (typeof value.componentVersion !== 'number' || !Number.isInteger(value.componentVersion) || value.componentVersion < 1) {
    addIssue(issues, 'invalid_component_version', path + '.componentVersion', 'Component version must be a positive integer.');
    structurallyValid = false;
  }
  if (!isJsonObject(value.props)) {
    addIssue(issues, 'invalid_props', path + '.props', 'Component props must be a JSON object.');
    structurallyValid = false;
  }
  if (!isRecord(value.slots)) {
    addIssue(issues, 'invalid_slots', path + '.slots', 'Node slots must be an object.');
    structurallyValid = false;
  } else {
    for (const [slotName, children] of Object.entries(value.slots)) {
      if (!/^[a-z][a-zA-Z0-9_-]{0,63}$/.test(slotName) || RESERVED_IDS.has(slotName)) {
        addIssue(issues, 'invalid_slot_name', path + '.slots.' + slotName, 'Slot names must be stable identifiers.');
        structurallyValid = false;
      }
      if (!Array.isArray(children) || children.some((child) => !isString(child))) {
        addIssue(issues, 'invalid_slot_children', path + '.slots.' + slotName, 'Slot children must be an array of node IDs.');
        structurallyValid = false;
      }
    }
  }
  if (!isRecord(value.styles)) {
    addIssue(issues, 'invalid_styles', path + '.styles', 'Styles must be an object keyed by breakpoint.');
    structurallyValid = false;
  } else {
    validateStyles(value.styles, path + '.styles', issues);
  }
  if (value.meta !== undefined && !isRecord(value.meta)) {
    addIssue(issues, 'invalid_node_meta', path + '.meta', 'Node metadata must be an object.');
    structurallyValid = false;
  }
  return structurallyValid;
}

export function validateAvioPageDocument(
  input: unknown,
  registry: AvioComponentRegistry = avioComponentRegistry,
): AvioDocumentValidation {
  const issues: AvioDocumentIssue[] = [];
  if (!isRecord(input)) {
    addIssue(issues, 'invalid_document', '$', 'A page document must be an object.');
    return { valid: false, issues };
  }
  if (input.schemaVersion !== AVIO_DOCUMENT_SCHEMA_VERSION) {
    addIssue(issues, 'unsupported_schema_version', '$.schemaVersion', 'This document schema version is not supported.');
  }
  if (!isString(input.pageId) || !SAFE_ID.test(input.pageId) || RESERVED_IDS.has(input.pageId)) {
    addIssue(issues, 'invalid_page_id', '$.pageId', 'Page ID must be a non-empty stable identifier.');
  }
  if (!isString(input.rootNodeId) || !SAFE_ID.test(input.rootNodeId) || RESERVED_IDS.has(input.rootNodeId)) {
    addIssue(issues, 'invalid_root_id', '$.rootNodeId', 'A root node ID is required.');
  }
  if (input.settings !== undefined && !isRecord(input.settings)) {
    addIssue(issues, 'invalid_page_settings', '$.settings', 'Page settings must be a JSON object.');
  }
  try {
    const serialized = JSON.stringify(input);
    if (typeof serialized !== 'string') {
      addIssue(issues, 'non_serializable_document', '$', 'A page document must contain serializable JSON data.');
    } else if (new TextEncoder().encode(serialized).length > MAX_DOCUMENT_BYTES) {
      addIssue(issues, 'document_too_large', '$', 'A page document cannot exceed ' + MAX_DOCUMENT_BYTES + ' bytes.');
    }
  } catch {
    addIssue(issues, 'non_serializable_document', '$', 'A page document must contain only serializable JSON data.');
  }

  if (!isRecord(input.nodes)) {
    addIssue(issues, 'invalid_nodes', '$.nodes', 'Nodes must be an object keyed by stable node IDs.');
    return { valid: false, issues };
  }
  const entries = Object.entries(input.nodes);
  if (entries.length === 0 || entries.length > MAX_NODES) {
    addIssue(issues, 'invalid_node_count', '$.nodes', `A page must contain between 1 and ${MAX_NODES} nodes.`);
  }

  const nodes: Record<string, AvioNode> = {};
  for (const [id, value] of entries) {
    if (validateNodeShape(value, id, '$.nodes.' + id, issues)) nodes[id] = value as unknown as AvioNode;
  }

  const root = nodes[String(input.rootNodeId)];
  if (!root) {
    addIssue(issues, 'missing_root', '$.rootNodeId', 'The root node does not exist.');
  } else if (root.type !== 'PageRoot') {
    addIssue(issues, 'invalid_root_type', '$.rootNodeId', 'The root node must use the PageRoot component.');
  }

  const parentByChild = new Map<string, string>();
  for (const [nodeId, node] of Object.entries(nodes)) {
    const definition = Object.prototype.hasOwnProperty.call(registry, node.type) ? registry[node.type] : undefined;
    if (!definition) {
      addIssue(issues, 'unknown_component', '$.nodes.' + nodeId + '.type', `Component "${node.type}" is not registered.`);
      continue;
    }
    if (node.componentVersion !== definition.version) {
      addIssue(issues, 'component_version_mismatch', '$.nodes.' + nodeId + '.componentVersion', `Component "${node.type}" requires version ${definition.version}.`);
    }
    for (const issue of definition.validateProps(node.props)) {
      addIssue(issues, 'invalid_component_props', '$.nodes.' + nodeId + '.props', issue);
    }
    for (const slotName of Object.keys(node.slots)) {
      if (!definition.slots[slotName]) {
        addIssue(issues, 'unknown_component_slot', '$.nodes.' + nodeId + '.slots.' + slotName, `Slot "${slotName}" is not supported by ${node.type}.`);
      }
    }
    for (const [slotName, children] of Object.entries(node.slots)) {
      const slot = definition.slots[slotName];
      if (!slot || !Array.isArray(children)) continue;
      if (slot.minChildren !== undefined && children.length < slot.minChildren) {
        addIssue(issues, 'slot_min_children', '$.nodes.' + nodeId + '.slots.' + slotName, 'This slot does not contain enough children.');
      }
      if (slot.maxChildren !== undefined && children.length > slot.maxChildren) {
        addIssue(issues, 'slot_max_children', '$.nodes.' + nodeId + '.slots.' + slotName, 'This slot contains too many children.');
      }
      for (const childId of children) {
        if (!nodes[childId]) {
          addIssue(issues, 'missing_child', '$.nodes.' + nodeId + '.slots.' + slotName, `Child node "${childId}" does not exist.`);
          continue;
        }
        const child = nodes[childId];
        if (!slot.accepts.includes(child.type)) {
          addIssue(issues, 'invalid_child_type', '$.nodes.' + nodeId + '.slots.' + slotName, `Component "${child.type}" cannot be placed in this slot.`);
        }
        const previousParent = parentByChild.get(childId);
        if (previousParent) {
          addIssue(issues, 'multiple_parents', '$.nodes.' + nodeId + '.slots.' + slotName, `Node "${childId}" is already assigned to parent "${previousParent}".`);
        } else {
          parentByChild.set(childId, nodeId);
        }
      }
    }
  }

  const visited = new Set<string>();
  const active = new Set<string>();
  const visit = (nodeId: string, depth: number) => {
    if (depth > MAX_DEPTH) {
      addIssue(issues, 'maximum_depth_exceeded', '$.nodes.' + nodeId, `Page nesting cannot exceed ${MAX_DEPTH} levels.`);
      return;
    }
    if (active.has(nodeId)) {
      addIssue(issues, 'document_cycle', '$.nodes.' + nodeId, 'The document contains a circular node reference.');
      return;
    }
    if (visited.has(nodeId)) return;
    const node = nodes[nodeId];
    if (!node) return;
    active.add(nodeId);
    for (const children of Object.values(node.slots)) {
      if (Array.isArray(children)) for (const childId of children) visit(childId, depth + 1);
    }
    active.delete(nodeId);
    visited.add(nodeId);
  };
  if (root) visit(root.id, 0);

  for (const nodeId of Object.keys(nodes)) {
    if (!visited.has(nodeId)) addIssue(issues, 'orphan_node', '$.nodes.' + nodeId, 'Every node must be reachable from the page root.');
  }
  if (root && parentByChild.has(root.id)) {
    addIssue(issues, 'root_has_parent', '$.rootNodeId', 'The page root cannot be nested inside another node.');
  }

  return { valid: issues.length === 0, issues };
}

export function createEmptyAvioPageDocument(pageId: string, createId: () => string): AvioPageDocument {
  const rootNodeId = createId();
  return {
    schemaVersion: AVIO_DOCUMENT_SCHEMA_VERSION,
    pageId,
    rootNodeId,
    settings: {},
    nodes: {
      [rootNodeId]: {
        id: rootNodeId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [] },
      },
    },
  };
}

export function isValidAvioResponsiveStyles(value: unknown): value is AvioResponsiveStyles {
  const issues: AvioDocumentIssue[] = [];
  validateStyles(value, '$', issues);
  return issues.length === 0;
}
, `A page document cannot exceed ${MAX_DOCUMENT_BYTES} characters.`);
    }
  } catch {
    addIssue(issues, 'non_serializable_document', '
    addIssue(issues, 'invalid_nodes', '$.nodes', 'Nodes must be an object keyed by stable node IDs.');
    return { valid: false, issues };
  }

  const entries = Object.entries(input.nodes);
  if (entries.length === 0 || entries.length > MAX_NODES) {
    addIssue(issues, 'invalid_node_count', '$.nodes', `A page must contain between 1 and ${MAX_NODES} nodes.`);
  }

  const nodes: Record<string, AvioNode> = {};
  for (const [id, value] of entries) {
    if (validateNodeShape(value, id, '$.nodes.' + id, issues)) nodes[id] = value as unknown as AvioNode;
  }

  const root = nodes[String(input.rootNodeId)];
  if (!root) {
    addIssue(issues, 'missing_root', '$.rootNodeId', 'The root node does not exist.');
  } else if (root.type !== 'PageRoot') {
    addIssue(issues, 'invalid_root_type', '$.rootNodeId', 'The root node must use the PageRoot component.');
  }

  const parentByChild = new Map<string, string>();
  for (const [nodeId, node] of Object.entries(nodes)) {
    const definition = registry[node.type];
    if (!definition) {
      addIssue(issues, 'unknown_component', '$.nodes.' + nodeId + '.type', `Component "${node.type}" is not registered.`);
      continue;
    }
    if (node.componentVersion !== definition.version) {
      addIssue(issues, 'component_version_mismatch', '$.nodes.' + nodeId + '.componentVersion', `Component "${node.type}" requires version ${definition.version}.`);
    }
    for (const issue of definition.validateProps(node.props)) {
      addIssue(issues, 'invalid_component_props', '$.nodes.' + nodeId + '.props', issue);
    }
    for (const slotName of Object.keys(node.slots)) {
      if (!definition.slots[slotName]) {
        addIssue(issues, 'unknown_component_slot', '$.nodes.' + nodeId + '.slots.' + slotName, `Slot "${slotName}" is not supported by ${node.type}.`);
      }
    }
    for (const [slotName, children] of Object.entries(node.slots)) {
      const slot = definition.slots[slotName];
      if (!slot || !Array.isArray(children)) continue;
      if (slot.minChildren !== undefined && children.length < slot.minChildren) {
        addIssue(issues, 'slot_min_children', '$.nodes.' + nodeId + '.slots.' + slotName, 'This slot does not contain enough children.');
      }
      if (slot.maxChildren !== undefined && children.length > slot.maxChildren) {
        addIssue(issues, 'slot_max_children', '$.nodes.' + nodeId + '.slots.' + slotName, 'This slot contains too many children.');
      }
      for (const childId of children) {
        if (!nodes[childId]) {
          addIssue(issues, 'missing_child', '$.nodes.' + nodeId + '.slots.' + slotName, `Child node "${childId}" does not exist.`);
          continue;
        }
        const child = nodes[childId];
        if (!slot.accepts.includes(child.type)) {
          addIssue(issues, 'invalid_child_type', '$.nodes.' + nodeId + '.slots.' + slotName, `Component "${child.type}" cannot be placed in this slot.`);
        }
        const previousParent = parentByChild.get(childId);
        if (previousParent) {
          addIssue(issues, 'multiple_parents', '$.nodes.' + nodeId + '.slots.' + slotName, `Node "${childId}" is already assigned to parent "${previousParent}".`);
        } else {
          parentByChild.set(childId, nodeId);
        }
      }
    }
  }

  const visited = new Set<string>();
  const active = new Set<string>();
  const visit = (nodeId: string, depth: number) => {
    if (depth > MAX_DEPTH) {
      addIssue(issues, 'maximum_depth_exceeded', '$.nodes.' + nodeId, `Page nesting cannot exceed ${MAX_DEPTH} levels.`);
      return;
    }
    if (active.has(nodeId)) {
      addIssue(issues, 'document_cycle', '$.nodes.' + nodeId, 'The document contains a circular node reference.');
      return;
    }
    if (visited.has(nodeId)) return;
    const node = nodes[nodeId];
    if (!node) return;
    active.add(nodeId);
    for (const children of Object.values(node.slots)) {
      if (Array.isArray(children)) for (const childId of children) visit(childId, depth + 1);
    }
    active.delete(nodeId);
    visited.add(nodeId);
  };
  if (root) visit(root.id, 0);

  for (const nodeId of Object.keys(nodes)) {
    if (!visited.has(nodeId)) addIssue(issues, 'orphan_node', '$.nodes.' + nodeId, 'Every node must be reachable from the page root.');
  }
  if (root && parentByChild.has(root.id)) {
    addIssue(issues, 'root_has_parent', '$.rootNodeId', 'The page root cannot be nested inside another node.');
  }

  return { valid: issues.length === 0, issues };
}

export function createEmptyAvioPageDocument(pageId: string, createId: () => string): AvioPageDocument {
  const rootNodeId = createId();
  return {
    schemaVersion: AVIO_DOCUMENT_SCHEMA_VERSION,
    pageId,
    rootNodeId,
    settings: {},
    nodes: {
      [rootNodeId]: {
        id: rootNodeId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [] },
      },
    },
  };
}

export function isValidAvioResponsiveStyles(value: unknown): value is AvioResponsiveStyles {
  const issues: AvioDocumentIssue[] = [];
  validateStyles(value, '$', issues);
  return issues.length === 0;
}
, 'A page document must contain only serializable JSON data.');
  }
  if (!isRecord(input.nodes)) {
    addIssue(issues, 'invalid_nodes', '$.nodes', 'Nodes must be an object keyed by stable node IDs.');
    return { valid: false, issues };
  }

  const entries = Object.entries(input.nodes);
  if (entries.length === 0 || entries.length > MAX_NODES) {
    addIssue(issues, 'invalid_node_count', '$.nodes', `A page must contain between 1 and ${MAX_NODES} nodes.`);
  }

  const nodes: Record<string, AvioNode> = {};
  for (const [id, value] of entries) {
    if (validateNodeShape(value, id, '$.nodes.' + id, issues)) nodes[id] = value as unknown as AvioNode;
  }

  const root = nodes[String(input.rootNodeId)];
  if (!root) {
    addIssue(issues, 'missing_root', '$.rootNodeId', 'The root node does not exist.');
  } else if (root.type !== 'PageRoot') {
    addIssue(issues, 'invalid_root_type', '$.rootNodeId', 'The root node must use the PageRoot component.');
  }

  const parentByChild = new Map<string, string>();
  for (const [nodeId, node] of Object.entries(nodes)) {
    const definition = registry[node.type];
    if (!definition) {
      addIssue(issues, 'unknown_component', '$.nodes.' + nodeId + '.type', `Component "${node.type}" is not registered.`);
      continue;
    }
    if (node.componentVersion !== definition.version) {
      addIssue(issues, 'component_version_mismatch', '$.nodes.' + nodeId + '.componentVersion', `Component "${node.type}" requires version ${definition.version}.`);
    }
    for (const issue of definition.validateProps(node.props)) {
      addIssue(issues, 'invalid_component_props', '$.nodes.' + nodeId + '.props', issue);
    }
    for (const slotName of Object.keys(node.slots)) {
      if (!definition.slots[slotName]) {
        addIssue(issues, 'unknown_component_slot', '$.nodes.' + nodeId + '.slots.' + slotName, `Slot "${slotName}" is not supported by ${node.type}.`);
      }
    }
    for (const [slotName, children] of Object.entries(node.slots)) {
      const slot = definition.slots[slotName];
      if (!slot || !Array.isArray(children)) continue;
      if (slot.minChildren !== undefined && children.length < slot.minChildren) {
        addIssue(issues, 'slot_min_children', '$.nodes.' + nodeId + '.slots.' + slotName, 'This slot does not contain enough children.');
      }
      if (slot.maxChildren !== undefined && children.length > slot.maxChildren) {
        addIssue(issues, 'slot_max_children', '$.nodes.' + nodeId + '.slots.' + slotName, 'This slot contains too many children.');
      }
      for (const childId of children) {
        if (!nodes[childId]) {
          addIssue(issues, 'missing_child', '$.nodes.' + nodeId + '.slots.' + slotName, `Child node "${childId}" does not exist.`);
          continue;
        }
        const child = nodes[childId];
        if (!slot.accepts.includes(child.type)) {
          addIssue(issues, 'invalid_child_type', '$.nodes.' + nodeId + '.slots.' + slotName, `Component "${child.type}" cannot be placed in this slot.`);
        }
        const previousParent = parentByChild.get(childId);
        if (previousParent) {
          addIssue(issues, 'multiple_parents', '$.nodes.' + nodeId + '.slots.' + slotName, `Node "${childId}" is already assigned to parent "${previousParent}".`);
        } else {
          parentByChild.set(childId, nodeId);
        }
      }
    }
  }

  const visited = new Set<string>();
  const active = new Set<string>();
  const visit = (nodeId: string, depth: number) => {
    if (depth > MAX_DEPTH) {
      addIssue(issues, 'maximum_depth_exceeded', '$.nodes.' + nodeId, `Page nesting cannot exceed ${MAX_DEPTH} levels.`);
      return;
    }
    if (active.has(nodeId)) {
      addIssue(issues, 'document_cycle', '$.nodes.' + nodeId, 'The document contains a circular node reference.');
      return;
    }
    if (visited.has(nodeId)) return;
    const node = nodes[nodeId];
    if (!node) return;
    active.add(nodeId);
    for (const children of Object.values(node.slots)) {
      if (Array.isArray(children)) for (const childId of children) visit(childId, depth + 1);
    }
    active.delete(nodeId);
    visited.add(nodeId);
  };
  if (root) visit(root.id, 0);

  for (const nodeId of Object.keys(nodes)) {
    if (!visited.has(nodeId)) addIssue(issues, 'orphan_node', '$.nodes.' + nodeId, 'Every node must be reachable from the page root.');
  }
  if (root && parentByChild.has(root.id)) {
    addIssue(issues, 'root_has_parent', '$.rootNodeId', 'The page root cannot be nested inside another node.');
  }

  return { valid: issues.length === 0, issues };
}

export function createEmptyAvioPageDocument(pageId: string, createId: () => string): AvioPageDocument {
  const rootNodeId = createId();
  return {
    schemaVersion: AVIO_DOCUMENT_SCHEMA_VERSION,
    pageId,
    rootNodeId,
    settings: {},
    nodes: {
      [rootNodeId]: {
        id: rootNodeId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [] },
      },
    },
  };
}

export function isValidAvioResponsiveStyles(value: unknown): value is AvioResponsiveStyles {
  const issues: AvioDocumentIssue[] = [];
  validateStyles(value, '$', issues);
  return issues.length === 0;
}
