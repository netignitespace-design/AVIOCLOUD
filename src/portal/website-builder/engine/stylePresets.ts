import { validateAvioPageDocument } from './document.js';
import { getAvioComponent } from './registry.js';
import type { AvioNode, AvioPageDocument, AvioResponsiveStyles, JsonObject } from './types.js';

export type AvioStylePreset = {
  id: string;
  name: string;
  componentType: string;
  styles: AvioResponsiveStyles;
};

const PRESET_ID = /^[A-Za-z0-9_-]{1,128}$/;
const MAX_PRESETS = 40;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function validateAvioStylePreset(value: unknown): value is AvioStylePreset {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || !PRESET_ID.test(value.id)
    || typeof value.name !== 'string'
    || !value.name.trim()
    || value.name.length > 60
    || typeof value.componentType !== 'string'
    || !isRecord(value.styles)) return false;

  const definition = getAvioComponent(value.componentType);
  if (!definition || value.componentType === 'PageRoot') return false;
  const rootId = 'style-preset-validation-root';
  const nodeId = 'style-preset-validation-node';
  const node: AvioNode = {
    id: nodeId,
    type: definition.type,
    componentVersion: definition.version,
    props: structuredClone(definition.defaultProps),
    styles: value.styles as AvioResponsiveStyles,
    slots: Object.fromEntries(Object.keys(definition.slots).map((slot) => [slot, []])),
  };
  const document: AvioPageDocument = {
    schemaVersion: 1,
    pageId: 'style-preset-validation',
    rootNodeId: rootId,
    nodes: {
      [rootId]: {
        id: rootId,
        type: 'PageRoot',
        componentVersion: 1,
        props: {},
        styles: {},
        slots: { content: [nodeId] },
      },
      [nodeId]: node,
    },
  };
  return validateAvioPageDocument(document).valid;
}

export function validateAvioStylePresetCollection(value: unknown): boolean {
  if (!Array.isArray(value) || value.length > MAX_PRESETS) return false;
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const preset of value) {
    if (!validateAvioStylePreset(preset)) return false;
    if (ids.has(preset.id)) return false;
    ids.add(preset.id);
    const name = preset.name.trim().toLowerCase() + ':' + preset.componentType;
    if (names.has(name)) return false;
    names.add(name);
  }
  return true;
}

export function readAvioStylePresets(settings: JsonObject): AvioStylePreset[] {
  const value = settings.stylePresets;
  if (!Array.isArray(value) || !validateAvioStylePresetCollection(value)) return [];
  return value.map((preset) => JSON.parse(JSON.stringify(preset)) as AvioStylePreset);
}

export function createAvioStylePreset(node: AvioNode, name: string, id: string): AvioStylePreset {
  const normalizedName = name.trim();
  if (!normalizedName || normalizedName.length > 60) throw new Error('Preset names must be between 1 and 60 characters.');
  if (!PRESET_ID.test(id)) throw new Error('The style preset ID is invalid.');
  if (!getAvioComponent(node.type) || node.type === 'PageRoot') throw new Error('This element type cannot be saved as a style preset.');
  const preset: AvioStylePreset = {
    id,
    name: normalizedName,
    componentType: node.type,
    styles: JSON.parse(JSON.stringify(node.styles ?? {})) as AvioResponsiveStyles,
  };
  if (!validateAvioStylePreset(preset)) throw new Error('This element contains styling that cannot be saved as a reusable preset.');
  return preset;
}

export function applyAvioStylePreset(preset: AvioStylePreset): AvioResponsiveStyles {
  if (!validateAvioStylePreset(preset)) throw new Error('This style preset is invalid.');
  return JSON.parse(JSON.stringify(preset.styles)) as AvioResponsiveStyles;
}
