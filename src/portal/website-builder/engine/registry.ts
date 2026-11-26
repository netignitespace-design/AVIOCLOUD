import type { AvioComponentDefinition, AvioComponentRegistry, JsonObject } from './types';

const noSlots = {} as const;
const anyContent = ['Section', 'Container', 'Stack', 'Grid', 'Flex', 'Heading', 'RichText', 'Button', 'Image', 'Spacer', 'Divider', 'Navigation', 'Footer'] as const;

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isOneOf = (value: unknown, allowed: readonly string[]) => typeof value === 'string' && allowed.includes(value);

function propsValidator(requiredStrings: readonly string[], optional: Record<string, (value: unknown) => boolean> = {}) {
  return (props: JsonObject): string[] => {
    const issues: string[] = [];
    for (const key of requiredStrings) {
      if (!isString(props[key]) || props[key].length === 0) issues.push(`"${key}" must be a non-empty string.`);
    }
    for (const [key, validate] of Object.entries(optional)) {
      if (props[key] !== undefined && !validate(props[key])) issues.push(`"${key}" has an invalid value.`);
    }
    return issues;
  };
}

function component(definition: AvioComponentDefinition): AvioComponentDefinition {
  return definition;
}

/**
 * The initial native registry is deliberately small. Layout primitives come
 * first; richer section patterns are composed from these registered nodes.
 */
export const avioComponentRegistry: AvioComponentRegistry = {
  PageRoot: component({
    type: 'PageRoot',
    version: 1,
    label: 'Page',
    category: 'structure',
    description: 'The root of a website page.',
    defaultProps: {},
    slots: { content: { label: 'Page content', accepts: anyContent } },
    validateProps: () => [],
  }),
  Section: component({
    type: 'Section',
    version: 1,
    label: 'Section',
    category: 'structure',
    description: 'A full-width page section with its own background and spacing.',
    defaultProps: { background: 'transparent', contentWidth: '1200px' },
    slots: { content: { label: 'Section content', accepts: anyContent } },
    validateProps: propsValidator([], {
      background: isString,
      contentWidth: isString,
    }),
  }),
  Container: component({
    type: 'Container',
    version: 1,
    label: 'Container',
    category: 'structure',
    description: 'A content wrapper that controls width and horizontal alignment.',
    defaultProps: { maxWidth: '1200px' },
    slots: { content: { label: 'Container content', accepts: anyContent } },
    validateProps: propsValidator([], { maxWidth: isString }),
  }),
  Stack: component({
    type: 'Stack',
    version: 1,
    label: 'Stack',
    category: 'structure',
    description: 'A layout that arranges children in a consistent direction and gap.',
    defaultProps: { direction: 'column', gap: '16px', align: 'stretch' },
    slots: { items: { label: 'Stack items', accepts: anyContent } },
    validateProps: propsValidator([], {
      direction: (value) => isOneOf(value, ['row', 'column']),
      gap: (value) => isString(value) || isNumber(value),
      align: (value) => isOneOf(value, ['start', 'center', 'end', 'stretch']),
    }),
  }),
  Grid: component({
    type: 'Grid',
    version: 1,
    label: 'Grid',
    category: 'structure',
    description: 'A responsive grid for arranging content in columns.',
    defaultProps: { columns: 3, gap: '24px' },
    slots: { items: { label: 'Grid items', accepts: anyContent, minChildren: 0 } },
    validateProps: propsValidator([], {
      columns: (value) => isNumber(value) && Number.isInteger(value) && value >= 1 && value <= 6,
      gap: (value) => isString(value) || isNumber(value),
    }),
  }),
  Flex: component({
    type: 'Flex',
    version: 1,
    label: 'Flex layout',
    category: 'structure',
    description: 'A flexible row or column layout with alignment and wrapping.',
    defaultProps: { direction: 'row', gap: '16px', wrap: true, align: 'center', justify: 'start' },
    slots: { items: { label: 'Flex items', accepts: anyContent } },
    validateProps: propsValidator([], {
      direction: (value) => isOneOf(value, ['row', 'column']),
      gap: (value) => isString(value) || isNumber(value),
      wrap: (value) => typeof value === 'boolean',
      align: (value) => isOneOf(value, ['start', 'center', 'end', 'stretch']),
      justify: (value) => isOneOf(value, ['start', 'center', 'end', 'between', 'around']),
    }),
  }),
  Heading: component({
    type: 'Heading',
    version: 1,
    label: 'Heading',
    category: 'content',
    description: 'A semantic heading with inline text editing.',
    defaultProps: { text: 'Your heading', level: 'h2', align: 'left' },
    slots: noSlots,
    inlineEditableProps: ['text'],
    validateProps: propsValidator(['text'], {
      level: (value) => isOneOf(value, ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']),
      align: (value) => isOneOf(value, ['left', 'center', 'right']),
    }),
  }),
  RichText: component({
    type: 'RichText',
    version: 1,
    label: 'Text',
    category: 'content',
    description: 'A rich-text content block with safe inline formatting.',
    defaultProps: { content: 'Write something useful here.' },
    slots: noSlots,
    inlineEditableProps: ['content'],
    validateProps: propsValidator(['content']),
  }),
  Button: component({
    type: 'Button',
    version: 1,
    label: 'Button',
    category: 'content',
    description: 'A link styled as a button.',
    defaultProps: { label: 'Get started', url: '#contact', variant: 'primary' },
    slots: noSlots,
    inlineEditableProps: ['label'],
    validateProps: propsValidator(['label', 'url'], {
      variant: (value) => isOneOf(value, ['primary', 'secondary', 'outline', 'text']),
    }),
  }),
  Image: component({
    type: 'Image',
    version: 1,
    label: 'Image',
    category: 'content',
    description: 'An image that references an AVIO asset or approved source.',
    defaultProps: { assetId: '', src: '', alt: '' },
    slots: noSlots,
    validateProps: propsValidator([], {
      assetId: isString,
      src: isString,
      alt: isString,
      caption: isString,
      fit: (value) => isOneOf(value, ['cover', 'contain']),
    }),
  }),
  Navigation: component({
    type: 'Navigation',
    version: 1,
    label: 'Navigation',
    category: 'site',
    description: 'A site navigation bar with brand, links and an optional call to action.',
    defaultProps: { brand: 'Your brand', logoUrl: '/', links: [], buttonLabel: 'Contact', buttonUrl: '#contact', background: '#ffffff', textColor: '#172438', sticky: false, layout: 'split' },
    slots: noSlots,
    validateProps: (props) => {
      const issues = propsValidator(['brand'], {
        logoUrl: isString,
        buttonLabel: isString,
        buttonUrl: isString,
        background: isString,
        textColor: isString,
        sticky: (value) => typeof value === 'boolean',
        layout: (value) => isOneOf(value, ['split', 'centered', 'minimal', 'pill']),
      })(props);
      if (props.links !== undefined && (!Array.isArray(props.links) || props.links.some((link) => !link || typeof link !== 'object' || typeof (link as Record<string, unknown>).label !== 'string' || typeof (link as Record<string, unknown>).url !== 'string'))) {
        issues.push('"links" must be an array of label/url objects.');
      }
      return issues;
    },
  }),
  Footer: component({
    type: 'Footer',
    version: 1,
    label: 'Footer',
    category: 'site',
    description: 'A site footer with brand information and useful links.',
    defaultProps: { brand: 'Your brand', description: '', links: [], copyright: '', background: '#101827', textColor: '#ffffff', layout: 'columns' },
    slots: noSlots,
    validateProps: (props) => {
      const issues = propsValidator(['brand'], {
        description: isString,
        copyright: isString,
        background: isString,
        textColor: isString,
        layout: (value) => isOneOf(value, ['columns', 'minimal', 'split', 'centered']),
      })(props);
      if (props.links !== undefined && (!Array.isArray(props.links) || props.links.some((link) => !link || typeof link !== 'object' || typeof (link as Record<string, unknown>).label !== 'string' || typeof (link as Record<string, unknown>).url !== 'string'))) {
        issues.push('"links" must be an array of label/url objects.');
      }
      return issues;
    },
  }),
  Spacer: component({
    type: 'Spacer',
    version: 1,
    label: 'Spacer',
    category: 'structure',
    description: 'A controlled spacing element.',
    defaultProps: { size: 32 },
    slots: noSlots,
    validateProps: propsValidator([], {
      size: (value) => isNumber(value) && value >= 0 && value <= 600,
    }),
  }),
  Divider: component({
    type: 'Divider',
    version: 1,
    label: 'Divider',
    category: 'structure',
    description: 'A semantic visual separator.',
    defaultProps: { color: '#e2e8f0', thickness: 1 },
    slots: noSlots,
    validateProps: propsValidator([], {
      color: isString,
      thickness: (value) => isNumber(value) && value >= 1 && value <= 12,
    }),
  }),
};

export function getAvioComponent(type: string): AvioComponentDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(avioComponentRegistry, type) ? avioComponentRegistry[type] : undefined;
}
