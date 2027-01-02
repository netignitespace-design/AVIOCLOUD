import type { AvioComponentDefinition, AvioComponentRegistry, JsonObject } from './types';
import { AVIO_ICON_LIBRARY } from './iconLibrary.js';

const noSlots = {} as const;
const anyContent = ['Section', 'Container', 'Row', 'Stack', 'Grid', 'Flex', 'Heading', 'RichText', 'Icon', 'Button', 'CallToAction', 'Testimonial', 'Gallery', 'Accordion', 'PricingTable', 'ContactForm', 'Image', 'NavigationLink', 'Spacer', 'Divider', 'Navigation', 'Footer', 'Progress', 'VideoEmbed', 'MapEmbed'] as const;

const isString = (value: unknown): value is string => typeof value === 'string';
const isSafeCssValue = (value: unknown): boolean =>
  typeof value === 'string' &&
  value.length <= 256 &&
  !value.includes('\\') &&
  !/[;{}<>\u0000-\u001f\u007f]/.test(value) &&
  !/url\s*\(|expression\s*\(|javascript\s*:|@import|<\/style/i.test(value);
const isSafeUrl = (value: unknown): boolean => {
  if (typeof value !== 'string' || value.trim() === '' || /[\u0000-\u001f\u007f]/.test(value)) return false;
  const url = value.trim();
  if (url.startsWith('//') || url.includes(String.fromCharCode(92))) return false;
  if (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('mailto:') || url.startsWith('tel:') || url.startsWith('/') || url.startsWith('#')) return true;
  return !url.includes(':');
};

const isSafeUrlOrEmpty = (value: unknown): boolean => value === '' || isSafeUrl(value);
const isSafeAnchorId = (value: unknown): boolean => value === '' || (typeof value === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value));

function isSafeVideoEmbedUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    return (
      (host === 'www.youtube.com' || host === 'youtube.com') && url.pathname.startsWith('/embed/') ||
      host === 'youtu.be' && url.pathname.length > 1 ||
      host === 'player.vimeo.com' && url.pathname.startsWith('/video/') ||
      host === 'vimeo.com' && /^\/\d+$/.test(url.pathname)
    );
  } catch {
    return false;
  }
}

function isSafeMapEmbedUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    const validHost = host === 'www.google.com' || host === 'google.com' || host === 'maps.google.com';
    return validHost && url.pathname.startsWith('/maps') && (url.pathname.includes('/embed') || url.searchParams.get('output') === 'embed');
  } catch {
    return false;
  }
}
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
    defaultProps: { background: 'transparent', contentWidth: '1200px', anchorId: '', backgroundAssetId: '', backgroundSize: 'cover', backgroundPosition: 'center' },
    slots: { content: { label: 'Section content', accepts: anyContent } },
    validateProps: propsValidator([], {
      background: isSafeCssValue,
      contentWidth: isSafeCssValue,
      anchorId: isSafeAnchorId,
      backgroundAssetId: (value) => value === '' || (typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)),
      backgroundSize: (value) => isOneOf(value, ['cover', 'contain']),
      backgroundPosition: (value) => isOneOf(value, ['center', 'top', 'bottom', 'left', 'right', 'top left', 'top center', 'top right', 'center left', 'center right', 'bottom left', 'bottom center', 'bottom right']),
    }),
  }),
  Container: component({
    type: 'Container',
    version: 1,
    label: 'Container',
    category: 'structure',
    description: 'A content wrapper that controls width and horizontal alignment.',
    defaultProps: { maxWidth: '1200px', anchorId: '' },
    slots: { content: { label: 'Container content', accepts: anyContent } },
    validateProps: propsValidator([], { maxWidth: isSafeCssValue, anchorId: isSafeAnchorId }),
  }),
  Row: component({
    type: 'Row',
    version: 1,
    label: 'Row',
    category: 'structure',
    description: 'A horizontal layout row that contains one or more columns.',
    defaultProps: { gap: '24px', align: 'stretch', wrap: true },
    slots: { columns: { label: 'Columns', accepts: ['Column'] } },
    validateProps: propsValidator([], {
      gap: (value) => isString(value) || isNumber(value),
      align: (value) => isOneOf(value, ['start', 'center', 'end', 'stretch']),
      wrap: (value) => typeof value === 'boolean',
    }),
  }),
  Column: component({
    type: 'Column',
    version: 1,
    label: 'Column',
    category: 'structure',
    description: 'A flexible column that contains nested layout and content components.',
    defaultProps: {},
    slots: { content: { label: 'Column content', accepts: anyContent } },
    validateProps: propsValidator([], {
      width: (value) => isString(value) && (value.trim() === '' || isSafeCssValue(value)),
    }),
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
      gap: (value) => isNumber(value) || isSafeCssValue(value),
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
  Icon: component({
    type: 'Icon',
    version: 1,
    label: 'Icon',
    category: 'content',
    description: 'A scalable, accessible icon from the AVIO icon library.',
    defaultProps: { name: 'sparkles', size: 28, strokeWidth: 2, color: '#2563eb', ariaLabel: '' },
    slots: noSlots,
    validateProps: propsValidator(['name'], {
      name: (value) => isOneOf(value, AVIO_ICON_LIBRARY.map((item) => item.name)),
      size: (value) => isNumber(value) && value >= 8 && value <= 128,
      strokeWidth: (value) => isNumber(value) && value >= 1 && value <= 4,
      color: isSafeCssValue,
      ariaLabel: isString,
    }),
  }),
  Button: component({
    type: 'Button',
    version: 1,
    label: 'Button',
    category: 'content',
    description: 'A link styled as a button.',
    defaultProps: { label: 'Get started', url: '#contact', variant: 'primary', hoverBackground: '', hoverTextColor: '' },
    slots: noSlots,
    inlineEditableProps: ['label'],
    validateProps: propsValidator(['label', 'url'], {
      url: isSafeUrl,
      variant: (value) => isOneOf(value, ['primary', 'secondary', 'outline', 'text']),
      hoverBackground: (value) => value === '' || (typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)),
      hoverTextColor: (value) => value === '' || (typeof value === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)),
    }),
  }),
  CallToAction: component({
    type: 'CallToAction',
    version: 1,
    label: 'Call to action',
    category: 'content',
    description: 'A focused conversion section with a clear heading, supporting copy and action.',
    defaultProps: { title: 'Ready to take the next step?', description: 'Tell visitors what to do next and why it matters.', buttonLabel: 'Get started', buttonUrl: '#contact', align: 'center', background: '#f3f6fa', textColor: '#172438' },
    slots: { content: { label: 'Additional content', accepts: ['Heading', 'RichText', 'Button', 'Image', 'Divider', 'Spacer'] } },
    validateProps: propsValidator(['title'], {
      title: isString,
      description: isString,
      buttonLabel: isString,
      buttonUrl: isSafeUrlOrEmpty,
      align: (value) => isOneOf(value, ['left', 'center']),
      background: isSafeCssValue,
      textColor: isSafeCssValue,
    }),
  }),
  Testimonial: component({
    type: 'Testimonial',
    version: 1,
    label: 'Testimonial',
    category: 'content',
    description: 'A customer quote with attribution.',
    defaultProps: { quote: 'A clear, useful customer story goes here.', author: 'Customer name', role: '', company: '' },
    slots: noSlots,
    validateProps: propsValidator(['quote'], {
      quote: isString,
      author: isString,
      role: isString,
      company: isString,
    }),
  }),
  Gallery: component({
    type: 'Gallery',
    version: 1,
    label: 'Gallery',
    category: 'content',
    description: 'A responsive image gallery sourced from this website’s media library.',
    defaultProps: { images: [], columns: 3, gap: 16, aspectRatio: '4/3' },
    slots: noSlots,
    validateProps: propsValidator([], {
      images: (value) => Array.isArray(value) && value.length <= 24 && value.every((item) =>
        Boolean(item && typeof item === 'object'
          && typeof (item as Record<string, unknown>).assetId === 'string'
          && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(String((item as Record<string, unknown>).assetId))
          && typeof (item as Record<string, unknown>).alt === 'string'
          && String((item as Record<string, unknown>).alt).length <= 500
          && typeof (item as Record<string, unknown>).caption === 'string'
          && String((item as Record<string, unknown>).caption).length <= 500),
      ),
      columns: (value) => typeof value === 'number' && Number.isInteger(value) && [2, 3, 4].includes(value),
      gap: (value) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 48,
      aspectRatio: (value) => isOneOf(value, ['auto', '1/1', '4/3', '16/9']),
    }),
  }),
  Accordion: component({
    type: 'Accordion',
    version: 1,
    label: 'Accordion',
    category: 'content',
    description: 'Accessible expandable question and answer panels.',
    defaultProps: { items: [{ title: 'What is included?', body: 'Describe the main details here.' }, { title: 'How do I get started?', body: 'Explain the next step here.' }], singleOpen: false },
    slots: noSlots,
    validateProps: propsValidator([], {
      items: (value) => Array.isArray(value) && value.length <= 20 && value.every((item) =>
        Boolean(item && typeof item === 'object'
          && typeof (item as Record<string, unknown>).title === 'string'
          && String((item as Record<string, unknown>).title).trim().length > 0
          && String((item as Record<string, unknown>).title).length <= 240
          && typeof (item as Record<string, unknown>).body === 'string'
          && String((item as Record<string, unknown>).body).length <= 3000),
      ),
      singleOpen: (value) => typeof value === 'boolean',
    }),
  }),
  PricingTable: component({
    type: 'PricingTable',
    version: 1,
    label: 'Pricing table',
    category: 'content',
    description: 'A plan card with price, features and a clear action.',
    defaultProps: { title: 'Starter plan', price: 'R 999', billingPeriod: 'per month', description: 'A good starting point for growing teams.', features: ['Core features', 'Email support', 'Easy setup'], buttonLabel: 'Choose plan', buttonUrl: '#contact', featured: false, badgeText: 'Popular' },
    slots: noSlots,
    validateProps: propsValidator(['title', 'price'], {
      title: isString,
      price: isString,
      billingPeriod: isString,
      description: isString,
      features: (value) => Array.isArray(value) && value.length <= 20 && value.every((item) => typeof item === 'string' && item.length <= 240),
      buttonLabel: isString,
      buttonUrl: isSafeUrlOrEmpty,
      featured: (value) => typeof value === 'boolean',
      badgeText: isString,
    }),
  }),
  ContactForm: component({
    type: 'ContactForm',
    version: 1,
    label: 'Contact form',
    category: 'content',
    description: 'A contact form that routes enquiries to this website owner’s private portal inbox.',
    defaultProps: {
      title: 'Tell us about your project',
      description: 'Complete the form and our team will get back to you.',
      submitLabel: 'Send enquiry',
      serviceLabel: 'Website enquiry',
      endpoint: 'https://aviocloud.space/api/website-builder/enquiries',
      fields: [
        { name: 'fullName', label: 'Full name', type: 'text', required: true },
        { name: 'email', label: 'Email address', type: 'email', required: true },
        { name: 'phone', label: 'Phone or WhatsApp', type: 'tel', required: true },
        { name: 'businessName', label: 'Business name', type: 'text', required: false },
        { name: 'location', label: 'Location', type: 'text', required: false },
        { name: 'message', label: 'How can we help?', type: 'textarea', required: true },
      ],
    },
    slots: noSlots,
    validateProps: (props) => {
      const issues = propsValidator(['title', 'submitLabel', 'serviceLabel'], {
        title: isString,
        description: isString,
        submitLabel: isString,
        serviceLabel: isString,
        endpoint: (value) => value === 'https://aviocloud.space/api/website-enquiries' || value === '/api/website-enquiries' || value === 'https://aviocloud.space/api/website-builder/enquiries' || value === '/api/website-builder/enquiries',
      })(props);
      const allowedTypes = ['text', 'email', 'tel', 'number', 'textarea', 'select'];
      if (!Array.isArray(props.fields) || props.fields.length < 3 || props.fields.length > 16) {
        issues.push('"fields" must contain between 3 and 16 form fields.');
      } else {
        const names = new Set<string>();
        for (const field of props.fields) {
          if (!field || typeof field !== 'object' || Array.isArray(field)) {
            issues.push('Each contact form field must be an object.');
            continue;
          }
          const item = field as Record<string, unknown>;
          if (typeof item.name !== 'string' || !/^[a-z][a-zA-Z0-9_]{0,39}$/.test(item.name) || names.has(item.name) || ['website', 'honeypot', 'requestedService', 'sourcePage'].includes(String(item.name))) {
            issues.push('Contact form field names must be unique safe identifiers and cannot use reserved submission fields.');
          } else names.add(item.name);
          if (typeof item.label !== 'string' || !item.label.trim() || item.label.length > 80) issues.push('Contact form field labels must be between 1 and 80 characters.');
          if (typeof item.type !== 'string' || !allowedTypes.includes(item.type)) issues.push('Contact form field types must be supported.');
          if (item.required !== undefined && typeof item.required !== 'boolean') issues.push('Contact form required flags must be boolean.');
          if (item.options !== undefined && (!Array.isArray(item.options) || item.options.length > 20 || item.options.some((option) => typeof option !== 'string' || option.length > 80))) {
            issues.push('Contact form select options must be short text values.');
          }
        }
        for (const requiredName of ['fullName', 'email', 'phone']) {
          if (!names.has(requiredName)) issues.push('Contact forms must include ' + requiredName + '.');
        }
      }
      return issues;
    },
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
      linkUrl: isSafeUrlOrEmpty,
    }),
  }),
  NavigationLink: component({
    type: 'NavigationLink',
    version: 1,
    label: 'Navigation link',
    category: 'site',
    description: 'An individual editable navigation link.',
    defaultProps: { label: 'New link', url: '/', target: '_self' },
    slots: noSlots,
    inlineEditableProps: ['label'],
    validateProps: propsValidator(['label'], { url: isSafeUrlOrEmpty, target: (value) => isOneOf(value, ['_self', '_blank']) }),
  }),
  Navigation: component({
    type: 'Navigation',
    version: 1,
    label: 'Navigation',
    category: 'site',
    description: 'A site navigation bar with brand, links and an optional call to action.',
    defaultProps: { brand: 'Your brand', logoUrl: '/', links: [], buttonLabel: 'Contact', buttonUrl: '#contact', background: '#ffffff', textColor: '#172438', sticky: false, layout: 'split' },
    slots: { content: { label: 'Content', accepts: ['Section', 'Container', 'Row', 'Stack', 'Grid', 'Flex', 'Heading', 'RichText', 'Button', 'Image', 'NavigationLink', 'Spacer', 'Divider', 'Progress', 'VideoEmbed', 'MapEmbed'] } },
    inlineEditableProps: ['brand', 'buttonLabel'],
    validateProps: (props) => {
      const issues = propsValidator(['brand'], {
        logoUrl: isSafeUrlOrEmpty,
        buttonLabel: isString,
        buttonUrl: isSafeUrlOrEmpty,
        background: isSafeCssValue,
        textColor: isSafeCssValue,
        sticky: (value) => typeof value === 'boolean',
        layout: (value) => isOneOf(value, ['split', 'centered', 'minimal', 'pill']),
      })(props);
      if (props.links !== undefined && (!Array.isArray(props.links) || props.links.some((link) => !link || typeof link !== 'object' || typeof (link as Record<string, unknown>).label !== 'string' || !isSafeUrl((link as Record<string, unknown>).url)))) {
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
    slots: { content: { label: 'Content', accepts: ['Section', 'Container', 'Row', 'Stack', 'Grid', 'Flex', 'Heading', 'RichText', 'Icon', 'Button', 'CallToAction', 'Testimonial', 'Gallery', 'Accordion', 'PricingTable', 'ContactForm', 'Image', 'Spacer', 'Divider', 'Progress', 'VideoEmbed', 'MapEmbed'] } },
    inlineEditableProps: ['brand', 'description', 'copyright'],
    validateProps: (props) => {
      const issues = propsValidator(['brand'], {
        description: isString,
        copyright: isString,
        background: isSafeCssValue,
        textColor: isSafeCssValue,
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
  Progress: component({
    type: 'Progress',
    version: 1,
    label: 'Progress bar',
    category: 'content',
    description: 'A labelled progress indicator.',
    defaultProps: { label: 'Progress', value: 75, color: '#e65a25', height: 8 },
    slots: noSlots,
    validateProps: (props) => {
      const issues: string[] = [];
      if (typeof props.label !== 'string') issues.push('"label" must be a string.');
      if (typeof props.value !== 'number' || !Number.isFinite(props.value) || props.value < 0 || props.value > 100) issues.push('"value" must be between 0 and 100.');
      if (props.color !== undefined && !isSafeCssValue(props.color)) issues.push('"color" must be a safe CSS value.');
      if (props.height !== undefined && (!isNumber(props.height) || props.height < 2 || props.height > 40)) issues.push('"height" must be between 2 and 40.');
      return issues;
    },
  }),
  VideoEmbed: component({
    type: 'VideoEmbed',
    version: 1,
    label: 'Video',
    category: 'content',
    description: 'A secure YouTube or Vimeo video embed.',
    defaultProps: { url: '', title: 'Video' },
    slots: noSlots,
    validateProps: (props) => {
      const issues: string[] = [];
      if (typeof props.url !== 'string' || (props.url !== '' && !isSafeVideoEmbedUrl(props.url))) issues.push('"url" must be a secure YouTube or Vimeo embed URL.');
      if (typeof props.title !== 'string' || props.title.trim().length === 0) issues.push('"title" must be a non-empty string.');
      return issues;
    },
  }),
  MapEmbed: component({
    type: 'MapEmbed',
    version: 1,
    label: 'Map',
    category: 'content',
    description: 'A Google Maps embed with a restricted source.',
    defaultProps: { embedUrl: '', title: 'Map', height: 360 },
    slots: noSlots,
    validateProps: (props) => {
      const issues: string[] = [];
      if (typeof props.embedUrl !== 'string' || (props.embedUrl !== '' && !isSafeMapEmbedUrl(props.embedUrl))) issues.push('"embedUrl" must be a secure Google Maps embed URL.');
      if (typeof props.title !== 'string' || props.title.trim().length === 0) issues.push('"title" must be a non-empty string.');
      if (props.height !== undefined && (!isNumber(props.height) || props.height < 180 || props.height > 800)) issues.push('"height" must be between 180 and 800.');
      return issues;
    },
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
      color: isSafeCssValue,
      thickness: (value) => isNumber(value) && value >= 1 && value <= 12,
    }),
  }),
};

export function getAvioComponent(type: string): AvioComponentDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(avioComponentRegistry, type) ? avioComponentRegistry[type] : undefined;
}
