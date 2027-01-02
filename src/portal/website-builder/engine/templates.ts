import type { AvioNode, AvioResponsiveStyles } from './types';
import { getAvioComponent } from './registry.js';

export type AvioTemplateCategory = 'header' | 'footer' | 'section';

export type AvioTemplateSubtree = {
  rootId: string;
  nodes: Record<string, AvioNode>;
};

/** Versioned envelope for every reusable native template. */
export const AVIO_TEMPLATE_SCHEMA_VERSION = 1 as const;
export type AvioTemplateDocument = {
  schemaVersion: typeof AVIO_TEMPLATE_SCHEMA_VERSION;
  templateId: string;
  category: AvioTemplateCategory;
  subtree: AvioTemplateSubtree;
};

export function validateAvioTemplateDocument(value: unknown): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { valid: false, issues: ['A template document must be an object.'] };
  }
  const document = value as Record<string, unknown>;
  if (document.schemaVersion !== AVIO_TEMPLATE_SCHEMA_VERSION) issues.push('The template schema version is not supported.');
  if (typeof document.templateId !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(document.templateId)) issues.push('The template ID is invalid.');
  if (!['header', 'footer', 'section'].includes(String(document.category))) issues.push('The template category is invalid.');
  if (!document.subtree || typeof document.subtree !== 'object' || Array.isArray(document.subtree)) {
    issues.push('A template must contain a native editable subtree.');
  } else {
    const subtree = document.subtree as Record<string, unknown>;
    if (typeof subtree.rootId !== 'string' || !subtree.nodes || typeof subtree.nodes !== 'object' || Array.isArray(subtree.nodes)) {
      issues.push('The native template subtree is incomplete.');
    } else {
      const nodes = subtree.nodes as Record<string, unknown>;
      const root = nodes[subtree.rootId];
      if (!root || typeof root !== 'object' || (root as Record<string, unknown>).id !== subtree.rootId) {
        issues.push('The template root node is missing or invalid.');
      } else {
        const expectedRoot = document.category === 'header' ? 'Navigation' : document.category === 'footer' ? 'Footer' : 'Section';
        if ((root as Record<string, unknown>).type !== expectedRoot) issues.push('The template root does not match its category.');
      }
      for (const [nodeId, node] of Object.entries(nodes)) {
        if (!node || typeof node !== 'object' || (node as Record<string, unknown>).id !== nodeId) {
          issues.push('Template node IDs must match their map keys.');
          break;
        }
      }
    }
  }
  return { valid: issues.length === 0, issues };
}

export type AvioTemplateDefinition = {
  id: string;
  name: string;
  category: AvioTemplateCategory;
  description: string;
  create: (createId: () => string) => AvioTemplateSubtree;
};

type NodeBuilder = {
  nodes: Record<string, AvioNode>;
  add: (type: string, props?: Record<string, unknown>, styles?: AvioResponsiveStyles, slots?: Record<string, string[]>, label?: string) => string;
};

function createNodeBuilder(createId: () => string): NodeBuilder {
  const nodes: Record<string, AvioNode> = Object.create(null);
  const add = (
    type: string,
    props: Record<string, unknown> = {},
    styles: AvioResponsiveStyles = {},
    slots: Record<string, string[]> = {},
    label?: string,
  ) => {
    const definition = getAvioComponent(type);
    if (!definition) throw new Error('Unknown native component: ' + type);
    const id = createId();
    const mergedSlots = Object.fromEntries(Object.keys(definition.slots).map((slot) => [slot, slots[slot] ?? []]));
    nodes[id] = {
      id,
      type,
      componentVersion: definition.version,
      props: { ...definition.defaultProps, ...props } as AvioNode['props'],
      styles,
      slots: mergedSlots,
      ...(label ? { meta: { label } } : {}),
    };
    return id;
  };
  return { nodes, add };
}

function buildNavigationContent(builder: NodeBuilder, props: Record<string, unknown>) {
  const section = builder.add('Section', {}, { base: { backgroundColor: 'transparent', paddingBlock: '18px', paddingInline: '5%' } }, { content: [] }, 'Header section');
  const container = builder.add('Container', { maxWidth: '1200px' }, {}, { content: [] }, 'Header container');
  const row = builder.add('Row', { gap: '28px', align: 'center', wrap: true }, { base: { justifyContent: 'space-between', alignItems: 'center' } }, { columns: [] }, 'Header layout');
  const brandColumn = builder.add('Column', { width: '180px' }, { base: { width: '180px' } }, { content: [] }, 'Brand');
  const menuColumn = builder.add('Column', {}, { base: { width: 'auto' } }, { content: [] }, 'Navigation menu');
  builder.nodes[section].slots.content.push(container);
  builder.nodes[container].slots.content.push(row);
  builder.nodes[row].slots.columns.push(brandColumn, menuColumn);
  const logoSrc = typeof props.logoUrl === 'string' && props.logoUrl !== '/' ? props.logoUrl : '';
  const brandChild = logoSrc
    ? builder.add('Image', { src: logoSrc, alt: String(props.brand ?? 'Brand logo'), linkUrl: '/' }, { base: { width: '100%', maxWidth: '180px', maxHeight: '64px', objectFit: 'contain' } }, {}, 'Site logo')
    : builder.add('Heading', { text: String(props.brand ?? 'YOUR BRAND'), level: 'h3', align: 'left' }, { base: { fontSize: '22px', margin: '0' } }, {}, 'Site brand');
  builder.nodes[brandColumn].slots.content.push(brandChild);
  const menu = builder.add('Flex', { direction: 'row', gap: '24px', wrap: true, align: 'center', justify: 'end' }, { base: { justifyContent: 'flex-end', alignItems: 'center' } }, { items: [] }, 'Navigation links');
  builder.nodes[menuColumn].slots.content.push(menu);
  const links = Array.isArray(props.links) ? props.links : [{ label: 'Home', url: '/' }, { label: 'Services', url: '/services' }, { label: 'About', url: '/about' }, { label: 'Contact', url: '/contact' }];
  for (const item of links) {
    if (!item || typeof item !== 'object') continue;
    const link = item as Record<string, unknown>;
    builder.nodes[menu].slots.items.push(builder.add('NavigationLink', { label: String(link.label ?? 'Link'), url: String(link.url ?? '/'), target: '_self' }, { base: { color: String(props.textColor ?? '#172438'), fontSize: '14px', fontWeight: '600' } }, {}, String(link.label ?? 'Navigation link')));
  }
  if (typeof props.buttonLabel === 'string' && props.buttonLabel.trim()) {
    const actionColumn = builder.add('Column', { width: 'auto' }, { base: { width: 'auto' } }, { content: [] }, 'Header action');
    builder.nodes[row].slots.columns.push(actionColumn);
    builder.nodes[actionColumn].slots.content.push(builder.add('Button', { label: props.buttonLabel, url: String(props.buttonUrl ?? '/contact'), variant: 'primary' }, {}, {}, 'Header call to action'));
  }
  return section;
}

function navigationTemplate(
  createId: () => string,
  layout: 'split' | 'centered' | 'minimal' | 'pill',
  background: string,
  textColor: string,
  buttonLabel: string,
  sticky = false,
): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Navigation', { brand: 'YOUR BRAND', builderMode: 'modular', logoUrl: '', links: [
    { label: 'Home', url: '/' }, { label: 'Services', url: '/services' }, { label: 'About', url: '/about' }, { label: 'Contact', url: '/contact' },
  ], buttonLabel, buttonUrl: '/contact', background, textColor, sticky, layout }, {}, { content: [] }, 'Global header');
  builder.nodes[rootId].slots.content.push(buildNavigationContent(builder, builder.nodes[rootId].props));
  return { rootId, nodes: builder.nodes };
}

function buildFooterContent(builder: NodeBuilder, props: Record<string, unknown>) {
  const section = builder.add('Section', {}, { base: { backgroundColor: 'transparent', paddingBlock: '48px', paddingInline: '5%' } }, { content: [] }, 'Footer section');
  const container = builder.add('Container', { maxWidth: '1200px' }, {}, { content: [] }, 'Footer container');
  const stack = builder.add('Stack', { direction: 'column', gap: '28px', align: 'stretch' }, {}, { items: [] }, 'Footer content');
  const row = builder.add('Row', { gap: '36px', align: 'start', wrap: true }, { base: { justifyContent: 'space-between' } }, { columns: [] }, 'Footer columns');
  builder.nodes[section].slots.content.push(container);
  builder.nodes[container].slots.content.push(stack);
  builder.nodes[stack].slots.items.push(row);
  const brandColumn = builder.add('Column', { width: '40%' }, { base: { width: '40%' } }, { content: [] }, 'Footer brand');
  const linksColumn = builder.add('Column', { width: '30%' }, { base: { width: '30%' } }, { content: [] }, 'Footer links');
  const contactColumn = builder.add('Column', { width: '30%' }, { base: { width: '30%' } }, { content: [] }, 'Footer contact');
  builder.nodes[row].slots.columns.push(brandColumn, linksColumn, contactColumn);
  builder.nodes[brandColumn].slots.content.push(builder.add('Heading', { text: String(props.brand ?? 'YOUR BRAND'), level: 'h3', align: 'left' }, { base: { fontSize: '22px' } }, {}, 'Footer brand name'));
  const footerDescription = String(props.description ?? '').trim();
  if (footerDescription) builder.nodes[brandColumn].slots.content.push(builder.add('RichText', { content: footerDescription }, { base: { maxWidth: '420px', lineHeight: '1.7' } }, {}, 'Footer description'));
  builder.nodes[linksColumn].slots.content.push(builder.add('Heading', { text: 'Explore', level: 'h4', align: 'left' }, { base: { fontSize: '15px' } }, {}, 'Footer links heading'));
  const links = Array.isArray(props.links) ? props.links : [{ label: 'Privacy', url: '/privacy' }, { label: 'Terms', url: '/terms' }, { label: 'Contact', url: '/contact' }];
  for (const item of links) {
    if (!item || typeof item !== 'object') continue;
    const link = item as Record<string, unknown>;
    builder.nodes[linksColumn].slots.content.push(builder.add('NavigationLink', { label: String(link.label ?? 'Link'), url: String(link.url ?? '/'), target: '_self' }, { base: { color: String(props.textColor ?? '#ffffff'), fontSize: '14px' } }, {}, String(link.label ?? 'Footer link')));
  }
  builder.nodes[contactColumn].slots.content.push(builder.add('Heading', { text: 'Get in touch', level: 'h4', align: 'left' }, { base: { fontSize: '15px' } }, {}, 'Contact heading'));
  builder.nodes[contactColumn].slots.content.push(builder.add('RichText', { content: 'Tell visitors how to reach your team.' }, { base: { lineHeight: '1.7' } }, {}, 'Contact details'));
  if (typeof props.buttonLabel === 'string' && props.buttonLabel.trim()) builder.nodes[contactColumn].slots.content.push(builder.add('Button', { label: String(props.buttonLabel), url: String(props.buttonUrl ?? '/contact'), variant: 'outline' }, {}, {}, 'Footer call to action'));
  const copyright = String(props.copyright ?? '').trim();
  if (copyright) builder.nodes[stack].slots.items.push(builder.add('RichText', { content: copyright }, { base: { fontSize: '12px', borderTop: '1px solid rgba(148,163,184,.28)' } }, {}, 'Copyright'));
  return section;
}

function footerTemplate(
  createId: () => string,
  layout: 'columns' | 'minimal' | 'split' | 'centered',
  background: string,
  textColor: string,
  description: string,
): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Footer', { brand: 'YOUR BRAND', builderMode: 'modular', description, links: [
    { label: 'Privacy', url: '/privacy' }, { label: 'Terms', url: '/terms' }, { label: 'Contact', url: '/contact' },
  ], copyright: '© 2026 Your Company. All rights reserved.', background, textColor, layout }, {}, { content: [] }, 'Global footer');
  builder.nodes[rootId].slots.content.push(buildFooterContent(builder, builder.nodes[rootId].props));
  return { rootId, nodes: builder.nodes };
}

export function createAvioGlobalPartContent(kind: 'header' | 'footer', props: Record<string, unknown>, createId: () => string) {
  const builder = createNodeBuilder(createId);
  const childId = kind === 'header' ? buildNavigationContent(builder, props) : buildFooterContent(builder, props);
  return { childIds: [childId], nodes: builder.nodes };
}

function sectionTemplate(
  createId: () => string,
  config: {
    title: string;
    eyebrow?: string;
    body: string;
    buttonLabel?: string;
    buttonUrl?: string;
    background?: string;
    textColor?: string;
    align?: 'left' | 'center';
    padding?: string;
    image?: string;
  },
): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, {
    base: {
      backgroundColor: config.background ?? '#ffffff',
      color: config.textColor ?? '#172438',
      paddingBlock: config.padding ?? '72px',
      paddingInline: '5%',
    },
  }, { content: [] }, config.title);
  const stackId = builder.add('Stack', { direction: 'column', gap: '18px', align: config.align === 'center' ? 'center' : 'start' }, {}, { items: [] }, 'Section content');
  builder.nodes[rootId].slots.content.push(stackId);
  if (config.eyebrow) {
    const eyebrowId = builder.add('RichText', { content: config.eyebrow }, { base: { fontSize: '12px', fontWeight: 700, letterSpacing: '0.12em', textAlign: config.align ?? 'left' } }, {}, 'Eyebrow');
    builder.nodes[stackId].slots.items.push(eyebrowId);
  }
  const headingId = builder.add('Heading', { text: config.title, level: 'h2', align: config.align ?? 'left' }, { base: { fontSize: 'clamp(30px, 4vw, 48px)', lineHeight: 1.1, maxWidth: '820px' } }, {}, 'Heading');
  builder.nodes[stackId].slots.items.push(headingId);
  const bodyId = builder.add('RichText', { content: config.body }, { base: { fontSize: '17px', lineHeight: 1.7, maxWidth: '720px', textAlign: config.align ?? 'left' } }, {}, 'Description');
  builder.nodes[stackId].slots.items.push(bodyId);
  if (config.image) {
    const imageId = builder.add('Image', { src: config.image, alt: 'Section image', fit: 'cover' }, { base: { width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: '18px' } }, {}, 'Section image');
    builder.nodes[stackId].slots.items.push(imageId);
  }
  if (config.buttonLabel) {
    const buttonId = builder.add('Button', { label: config.buttonLabel, url: config.buttonUrl ?? '#contact', variant: 'primary' }, {}, {}, 'Call to action');
    builder.nodes[stackId].slots.items.push(buttonId);
  }
  return { rootId, nodes: builder.nodes };
}

function splitHeroTemplate(createId: () => string): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { backgroundColor: '#f3f6fa', paddingBlock: '80px', paddingInline: '5%' } }, { content: [] }, 'Split hero');
  const flexId = builder.add('Flex', { direction: 'row', gap: '48px', wrap: true, align: 'center', justify: 'between' }, {}, { items: [] }, 'Hero layout');
  const copyId = builder.add('Stack', { direction: 'column', gap: '18px', align: 'start' }, {}, { items: [] }, 'Hero copy');
  builder.nodes[rootId].slots.content.push(flexId);
  builder.nodes[flexId].slots.items.push(copyId);
  const eyebrow = builder.add('RichText', { content: 'BUILT AROUND YOUR NEXT CHAPTER' }, { base: { fontSize: '11px', fontWeight: 700, letterSpacing: '0.14em' } }, {}, 'Eyebrow');
  const heading = builder.add('Heading', { text: 'A better way to move your business forward.', level: 'h1', align: 'left' }, { base: { fontSize: 'clamp(36px, 5vw, 60px)', lineHeight: 1.04, maxWidth: '650px' } }, {}, 'Hero heading');
  const body = builder.add('RichText', { content: 'Make your value clear with a confident message, a considered layout and one useful next step.' }, { base: { fontSize: '17px', lineHeight: 1.7, maxWidth: '540px' } }, {}, 'Hero description');
  const button = builder.add('Button', { label: 'Start a conversation', url: '#contact', variant: 'primary' }, {}, {}, 'Hero button');
  builder.nodes[copyId].slots.items.push(eyebrow, heading, body, button);
  const image = builder.add('Image', { src: 'https://images.unsplash.com/photo-1497366754035-f200968a6e72?w=1200', alt: 'Modern workspace', fit: 'cover' }, { base: { width: '100%', maxWidth: '560px', aspectRatio: '5 / 4', objectFit: 'cover', borderRadius: '20px' } }, {}, 'Hero image');
  builder.nodes[flexId].slots.items.push(image);
  return { rootId, nodes: builder.nodes };
}

function featureGridTemplate(createId: () => string, columns: 3 | 4): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { paddingBlock: '72px', paddingInline: '5%' } }, { content: [] }, 'Feature grid');
  const stackId = builder.add('Stack', { direction: 'column', gap: '28px', align: 'stretch' }, {}, { items: [] }, 'Feature content');
  builder.nodes[rootId].slots.content.push(stackId);
  const headingId = builder.add('Heading', { text: 'Everything you need to do your best work.', level: 'h2', align: 'center' }, { base: { fontSize: 'clamp(28px, 3vw, 42px)', textAlign: 'center', maxWidth: '760px' } }, {}, 'Feature heading');
  builder.nodes[stackId].slots.items.push(headingId);
  const gridId = builder.add('Grid', { columns, gap: '22px' }, {}, { items: [] }, 'Features');
  builder.nodes[stackId].slots.items.push(gridId);
  const features = [
    ['Clear strategy', 'Start with a focused plan that makes the next step obvious.'],
    ['Considered design', 'Create a consistent experience across every important touchpoint.'],
    ['Useful technology', 'Choose tools that solve real problems and support growth.'],
    ['Room to evolve', 'Build a flexible foundation that can change with your business.'],
  ].slice(0, columns);
  for (const [title, body] of features) {
    const card = builder.add('Stack', { direction: 'column', gap: '10px', align: 'start' }, { base: { padding: '24px', border: '1px solid #e2e8f0', borderRadius: '14px' } }, { items: [] }, title);
    const cardTitle = builder.add('Heading', { text: title, level: 'h3', align: 'left' }, { base: { fontSize: '20px' } }, {}, 'Feature title');
    const cardBody = builder.add('RichText', { content: body }, { base: { color: '#64748b', lineHeight: 1.65 } }, {}, 'Feature description');
    builder.nodes[card].slots.items.push(cardTitle, cardBody);
    builder.nodes[gridId].slots.items.push(card);
  }
  return { rootId, nodes: builder.nodes };
}

function statsTemplate(createId: () => string): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { backgroundColor: '#172438', color: '#ffffff', paddingBlock: '48px', paddingInline: '5%' } }, { content: [] }, 'Stats strip');
  const gridId = builder.add('Grid', { columns: 4, gap: '20px' }, {}, { items: [] }, 'Statistics');
  builder.nodes[rootId].slots.content.push(gridId);
  for (const [value, label] of [['12+', 'Years of experience'], ['240+', 'Projects delivered'], ['98%', 'Client satisfaction'], ['24/7', 'Support when needed']]) {
    const card = builder.add('Stack', { direction: 'column', gap: '6px', align: 'center' }, {}, { items: [] }, label);
    const number = builder.add('Heading', { text: value, level: 'h2', align: 'center' }, { base: { fontSize: '36px', color: '#ffffff' } }, {}, 'Statistic');
    const caption = builder.add('RichText', { content: label }, { base: { fontSize: '12px', color: '#d4dce6', textAlign: 'center' } }, {}, 'Statistic label');
    builder.nodes[card].slots.items.push(number, caption);
    builder.nodes[gridId].slots.items.push(card);
  }
  return { rootId, nodes: builder.nodes };
}

function testimonialsTemplate(createId: () => string): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { backgroundColor: '#f7f8fa', paddingBlock: '72px', paddingInline: '5%' } }, { content: [] }, 'Testimonials');
  const stack = builder.add('Stack', { direction: 'column', gap: '26px', align: 'stretch' }, {}, { items: [] }, 'Testimonials content');
  const heading = builder.add('Heading', { text: 'Trusted by people building what comes next.', level: 'h2', align: 'center' }, {}, {}, 'Testimonials heading');
  const grid = builder.add('Grid', { columns: 3, gap: '18px' }, {}, { items: [] }, 'Testimonial cards');
  builder.nodes[rootId].slots.content.push(stack);
  builder.nodes[stack].slots.items.push(heading, grid);
  for (const [quote, author, role] of [
    ['“The process was clear, thoughtful and genuinely collaborative.”', 'Alex Morgan', 'Founder'],
    ['“We finally have a digital experience that reflects our business.”', 'Jordan Lee', 'Director'],
    ['“A reliable partner who understands both design and delivery.”', 'Sam Taylor', 'Operations lead'],
  ]) {
    const card = builder.add('Stack', { direction: 'column', gap: '14px', align: 'start' }, { base: { padding: '24px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px' } }, { items: [] }, author);
    const quoteNode = builder.add('RichText', { content: quote }, { base: { fontSize: '15px', lineHeight: 1.7 } }, {}, 'Quote');
    const authorNode = builder.add('Heading', { text: author, level: 'h4', align: 'left' }, {}, {}, 'Author');
    const roleNode = builder.add('RichText', { content: role }, { base: { fontSize: '11px', color: '#64748b' } }, {}, 'Role');
    builder.nodes[card].slots.items.push(quoteNode, authorNode, roleNode);
    builder.nodes[grid].slots.items.push(card);
  }
  return { rootId, nodes: builder.nodes };
}

function faqTemplate(createId: () => string): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { paddingBlock: '72px', paddingInline: '5%' } }, { content: [] }, 'Frequently asked questions');
  const stack = builder.add('Stack', { direction: 'column', gap: '18px', align: 'stretch' }, { base: { maxWidth: '900px', marginInline: 'auto' } }, { items: [] }, 'FAQ list');
  const heading = builder.add('Heading', { text: 'Questions, answered.', level: 'h2', align: 'center' }, {}, {}, 'FAQ heading');
  builder.nodes[rootId].slots.content.push(stack);
  builder.nodes[stack].slots.items.push(heading);
  for (const [question, answer] of [
    ['How does the process start?', 'We begin with a conversation about your goals, audience and the outcome you need.'],
    ['How long does a project take?', 'Timing depends on the scope. We agree on milestones before work begins.'],
    ['Can the website grow with us?', 'Yes. The structure is designed to support future pages, content and functionality.'],
    ['Who manages the website after launch?', 'Your team can manage approved content, with support available when needed.'],
  ]) {
    const questionId = builder.add('Heading', { text: question, level: 'h3', align: 'left' }, { base: { fontSize: '18px' } }, {}, 'Question');
    const answerId = builder.add('RichText', { content: answer }, { base: { color: '#64748b', lineHeight: 1.65 } }, {}, 'Answer');
    builder.nodes[stack].slots.items.push(questionId, answerId);
  }
  return { rootId, nodes: builder.nodes };
}

function pricingTemplate(createId: () => string): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { backgroundColor: '#f7f8fa', paddingBlock: '72px', paddingInline: '5%' } }, { content: [] }, 'Pricing');
  const stack = builder.add('Stack', { direction: 'column', gap: '26px', align: 'stretch' }, {}, { items: [] }, 'Pricing content');
  const heading = builder.add('Heading', { text: 'Simple options. Clear value.', level: 'h2', align: 'center' }, {}, {}, 'Pricing heading');
  const grid = builder.add('Grid', { columns: 3, gap: '18px' }, {}, { items: [] }, 'Pricing plans');
  builder.nodes[rootId].slots.content.push(stack);
  builder.nodes[stack].slots.items.push(heading, grid);
  for (const [name, price, description] of [
    ['Starter', 'R 4,900', 'A focused foundation for a growing business.'],
    ['Growth', 'R 8,900', 'More flexibility for teams ready to scale.'],
    ['Custom', 'Let’s talk', 'A tailored solution for more complex needs.'],
  ]) {
    const card = builder.add('Stack', { direction: 'column', gap: '12px', align: 'start' }, { base: { padding: '26px', border: '1px solid #e2e8f0', borderRadius: '16px', backgroundColor: '#ffffff' } }, { items: [] }, name);
    const title = builder.add('Heading', { text: name, level: 'h3', align: 'left' }, {}, {}, 'Plan');
    const amount = builder.add('Heading', { text: price, level: 'h2', align: 'left' }, { base: { fontSize: '30px' } }, {}, 'Price');
    const body = builder.add('RichText', { content: description }, { base: { color: '#64748b' } }, {}, 'Plan description');
    const action = builder.add('Button', { label: 'Choose plan', url: '#contact', variant: 'outline' }, {}, {}, 'Plan action');
    builder.nodes[card].slots.items.push(title, amount, body, action);
    builder.nodes[grid].slots.items.push(card);
  }
  return { rootId, nodes: builder.nodes };
}

function showcaseGridTemplate(
  createId: () => string,
  config: {
    title: string;
    eyebrow: string;
    description: string;
    cards: Array<{ title: string; description: string; image: string; detail?: string; actionLabel?: string }>;
  },
): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { backgroundColor: '#f7f8fa', paddingBlock: '76px', paddingInline: '5%' } }, { content: [] }, config.title);
  const stackId = builder.add('Stack', { direction: 'column', gap: '18px', align: 'stretch' }, {}, { items: [] }, 'Showcase content');
  builder.nodes[rootId].slots.content.push(stackId);
  const eyebrow = builder.add('RichText', { content: config.eyebrow }, { base: { fontSize: '11px', fontWeight: 700, letterSpacing: '0.13em', textAlign: 'center', color: '#64748b' } }, {}, 'Section eyebrow');
  const heading = builder.add('Heading', { text: config.title, level: 'h2', align: 'center' }, { base: { fontSize: 'clamp(30px, 4vw, 46px)', lineHeight: 1.1, textAlign: 'center', maxWidth: '820px', marginInline: 'auto' } }, {}, 'Showcase heading');
  const intro = builder.add('RichText', { content: config.description }, { base: { maxWidth: '680px', marginInline: 'auto', color: '#64748b', lineHeight: 1.7, textAlign: 'center' } }, {}, 'Showcase introduction');
  const grid = builder.add('Grid', { columns: 3, gap: '20px' }, {}, { items: [] }, 'Showcase cards');
  builder.nodes[stackId].slots.items.push(eyebrow, heading, intro, grid);
  for (const item of config.cards) {
    const card = builder.add('Stack', { direction: 'column', gap: '12px', align: 'stretch' }, { base: { padding: '16px', border: '1px solid #e2e8f0', borderRadius: '16px', backgroundColor: '#ffffff', boxShadow: '0 8px 24px rgba(23, 36, 56, 0.06)' } }, { items: [] }, item.title);
    const image = builder.add('Image', { src: item.image, alt: item.title + ' visual', fit: 'cover' }, { base: { width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: '11px' } }, {}, 'Card image');
    const title = builder.add('Heading', { text: item.title, level: 'h3', align: 'left' }, { base: { fontSize: '19px' } }, {}, 'Card title');
    const body = builder.add('RichText', { content: item.description }, { base: { color: '#64748b', lineHeight: 1.6, fontSize: '13px' } }, {}, 'Card description');
    builder.nodes[card].slots.items.push(image, title);
    if (item.detail) builder.nodes[card].slots.items.push(builder.add('Heading', { text: item.detail, level: 'h4', align: 'left' }, { base: { fontSize: '16px' } }, {}, 'Card detail'));
    builder.nodes[card].slots.items.push(body);
    if (item.actionLabel) builder.nodes[card].slots.items.push(builder.add('Button', { label: item.actionLabel, url: '#contact', variant: 'outline' }, {}, {}, 'Card action'));
    builder.nodes[grid].slots.items.push(card);
  }
  return { rootId, nodes: builder.nodes };
}

function servicesGridTemplate(createId: () => string): AvioTemplateSubtree {
  return showcaseGridTemplate(createId, {
    eyebrow: 'WHAT WE DO',
    title: 'Services designed around your goals.',
    description: 'Make your offer easy to understand with clear service descriptions and a practical next step.',
    cards: [
      { title: 'Strategy and planning', description: 'Define the priorities, audience and direction before the work begins.', image: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=900', actionLabel: 'Explore service' },
      { title: 'Design and experience', description: 'Create a consistent, useful experience across the moments that matter.', image: 'https://images.unsplash.com/photo-1558655146-9f40138edfeb?w=900', actionLabel: 'Explore service' },
      { title: 'Technology and support', description: 'Use reliable tools and ongoing support to keep moving forward.', image: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?w=900', actionLabel: 'Explore service' },
    ],
  });
}

function productGridTemplate(createId: () => string): AvioTemplateSubtree {
  return showcaseGridTemplate(createId, {
    eyebrow: 'THE COLLECTION',
    title: 'Find the right fit for your everyday.',
    description: 'Present products with strong imagery, concise descriptions and clear product actions.',
    cards: [
      { title: 'Essential', detail: 'From R 499', description: 'A versatile starting point for everyday use.', image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=900', actionLabel: 'View product' },
      { title: 'Signature', detail: 'From R 899', description: 'A considered upgrade with more room to personalise.', image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900', actionLabel: 'View product' },
      { title: 'Premium', detail: 'From R 1,499', description: 'A refined option for customers who want more.', image: 'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=900', actionLabel: 'View product' },
    ],
  });
}

function portfolioGridTemplate(createId: () => string): AvioTemplateSubtree {
  return showcaseGridTemplate(createId, {
    eyebrow: 'SELECTED WORK',
    title: 'A closer look at what we create.',
    description: 'Showcase a focused selection of projects and explain the thinking behind each one.',
    cards: [
      { title: 'Brand identity', description: 'A clear visual system built to make a growing brand recognisable.', image: 'https://images.unsplash.com/photo-1634942536790-253d6f7a2b89?w=900', actionLabel: 'View project' },
      { title: 'Digital experience', description: 'A considered website experience designed around real customer needs.', image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=900', actionLabel: 'View project' },
      { title: 'Campaign system', description: 'A connected set of creative assets with one consistent direction.', image: 'https://images.unsplash.com/photo-1558655146-d09347e92766?w=900', actionLabel: 'View project' },
    ],
  });
}

function blogGridTemplate(createId: () => string): AvioTemplateSubtree {
  return showcaseGridTemplate(createId, {
    eyebrow: 'FROM THE JOURNAL',
    title: 'Ideas worth spending time with.',
    description: 'Give visitors a useful preview of your latest articles, updates and practical insights.',
    cards: [
      { title: 'A clearer digital strategy', description: 'Start with the customer problem, then choose the tools that support it.', image: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?w=900', actionLabel: 'Read article' },
      { title: 'What makes a useful website?', description: 'Clarity, structure and a good next step matter more than decoration.', image: 'https://images.unsplash.com/photo-1499951360447-b19be8fe80f5?w=900', actionLabel: 'Read article' },
      { title: 'Building trust online', description: 'Small details can make a digital experience feel more dependable.', image: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=900', actionLabel: 'Read article' },
    ],
  });
}

type ContactFormField = {
  name: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'number' | 'textarea' | 'select';
  required: boolean;
  options?: string[];
};

const defaultContactFields: ContactFormField[] = [
  { name: 'fullName', label: 'Full name', type: 'text', required: true },
  { name: 'email', label: 'Email address', type: 'email', required: true },
  { name: 'phone', label: 'Phone or WhatsApp', type: 'tel', required: true },
  { name: 'businessName', label: 'Business name', type: 'text', required: false },
  { name: 'serviceType', label: 'What do you need help with?', type: 'select', required: true, options: ['Website design', 'Hosting', 'Digital services', 'Other'] },
  { name: 'location', label: 'Your location', type: 'text', required: false },
  { name: 'message', label: 'Tell us more', type: 'textarea', required: true },
];

function contactTemplate(createId: () => string, fields: ContactFormField[] = defaultContactFields): AvioTemplateSubtree {
  const builder = createNodeBuilder(createId);
  const rootId = builder.add('Section', {}, { base: { backgroundColor: '#172438', color: '#ffffff', paddingBlock: '72px', paddingInline: '5%' } }, { content: [] }, 'Contact');
  const flex = builder.add('Flex', { direction: 'row', gap: '40px', wrap: true, align: 'start', justify: 'between' }, {}, { items: [] }, 'Contact layout');
  const copy = builder.add('Stack', { direction: 'column', gap: '16px', align: 'start' }, {}, { items: [] }, 'Contact introduction');
  const title = builder.add('Heading', { text: 'Let’s talk about what you need.', level: 'h2', align: 'left' }, { base: { color: '#ffffff', fontSize: 'clamp(30px, 4vw, 46px)' } }, {}, 'Contact heading');
  const body = builder.add('RichText', { content: 'Tell us a little about your project and we will help you work out the next step.' }, { base: { color: '#d5deea', lineHeight: 1.7 } }, {}, 'Contact description');
  const action = builder.add('ContactForm', {
    title: 'Send us an enquiry',
    description: 'Share a few details and the team will follow up with you.',
    submitLabel: 'Send enquiry',
    serviceLabel: 'Website enquiry',
    fields,
  }, {}, {}, 'Contact enquiry form');
  builder.nodes[rootId].slots.content.push(flex);
  builder.nodes[flex].slots.items.push(copy);
  builder.nodes[copy].slots.items.push(title, body, action);
  const details = builder.add('Stack', { direction: 'column', gap: '12px', align: 'start' }, { base: { minWidth: '260px' } }, { items: [] }, 'Contact details');
  const email = builder.add('RichText', { content: 'Email  ·  hello@example.com' }, {}, {}, 'Email');
  const phone = builder.add('RichText', { content: 'Phone  ·  +27 00 000 0000' }, {}, {}, 'Phone');
  const location = builder.add('RichText', { content: 'Location  ·  Your city' }, {}, {}, 'Location');
  builder.nodes[details].slots.items.push(email, phone, location);
  builder.nodes[flex].slots.items.push(details);
  return { rootId, nodes: builder.nodes };
}

function professionalContactTemplate(createId: () => string): AvioTemplateSubtree {
  return contactTemplate(createId, [
    { name: 'fullName', label: 'Full name', type: 'text', required: true },
    { name: 'email', label: 'Work email', type: 'email', required: true },
    { name: 'phone', label: 'Phone or WhatsApp', type: 'tel', required: true },
    { name: 'businessName', label: 'Business name', type: 'text', required: true },
    { name: 'serviceType', label: 'Service required', type: 'select', required: true, options: ['Consulting', 'Professional services', 'Technology', 'Operations support', 'Other'] },
    { name: 'teamSize', label: 'Team size', type: 'select', required: false, options: ['Just me', '2–10', '11–50', '51–200', '200+'] },
    { name: 'timeline', label: 'When do you need help?', type: 'select', required: false, options: ['Immediately', 'Within 30 days', 'Within 3 months', 'Just researching'] },
    { name: 'message', label: 'Project details', type: 'textarea', required: true },
  ]);
}

function propertyContactTemplate(createId: () => string): AvioTemplateSubtree {
  return contactTemplate(createId, [
    { name: 'fullName', label: 'Full name', type: 'text', required: true },
    { name: 'email', label: 'Email address', type: 'email', required: true },
    { name: 'phone', label: 'Phone or WhatsApp', type: 'tel', required: true },
    { name: 'propertyType', label: 'Property type', type: 'select', required: true, options: ['Residential', 'Commercial', 'Industrial', 'Holiday accommodation'] },
    { name: 'numberOfUnits', label: 'Number of units', type: 'number', required: false },
    { name: 'location', label: 'Property location', type: 'text', required: true },
    { name: 'serviceType', label: 'Service required', type: 'select', required: true, options: ['Full property management', 'Tenant placement', 'Maintenance', 'Inspections', 'Other'] },
    { name: 'message', label: 'Tell us about the property', type: 'textarea', required: true },
  ]);
}

const headerTemplates: AvioTemplateDefinition[] = [
  { id: 'header-clean-split', name: 'Clean split', category: 'header', description: 'Brand left, navigation centre and a clear call to action.', create: (id) => navigationTemplate(id, 'split', '#ffffff', '#172438', 'Get in touch') },
  { id: 'header-centred', name: 'Centred', category: 'header', description: 'A centred brand and navigation for a calm editorial look.', create: (id) => navigationTemplate(id, 'centered', '#ffffff', '#172438', '') },
  { id: 'header-minimal', name: 'Minimal', category: 'header', description: 'Compact navigation with minimal visual weight.', create: (id) => navigationTemplate(id, 'minimal', '#ffffff', '#172438', 'Contact') },
  { id: 'header-pill', name: 'Floating pill', category: 'header', description: 'Rounded floating navigation with a soft surface.', create: (id) => navigationTemplate(id, 'pill', '#ffffff', '#172438', 'Let’s talk') },
  { id: 'header-dark', name: 'Dark contrast', category: 'header', description: 'A dark navigation bar for high-contrast brands.', create: (id) => navigationTemplate(id, 'split', '#172438', '#ffffff', 'Start a project') },
  { id: 'header-warm', name: 'Warm neutral', category: 'header', description: 'Warm neutral navigation with a restrained accent.', create: (id) => navigationTemplate(id, 'split', '#f7f4ef', '#342f2a', 'Explore') },
  { id: 'header-centred-cta', name: 'Centred with CTA', category: 'header', description: 'Centred navigation with a prominent next step.', create: (id) => navigationTemplate(id, 'centered', '#f7f8fa', '#172438', 'Book a call') },
  { id: 'header-brand', name: 'Brand colour', category: 'header', description: 'A confident brand-colour header.', create: (id) => navigationTemplate(id, 'split', '#263f5b', '#ffffff', 'Contact us') },
  { id: 'header-soft-pill', name: 'Soft pill', category: 'header', description: 'A soft pill navigation with a subtle border.', create: (id) => navigationTemplate(id, 'pill', '#f8fafc', '#172438', '') },
  { id: 'header-editorial', name: 'Editorial minimal', category: 'header', description: 'A stripped-back editorial header.', create: (id) => navigationTemplate(id, 'minimal', '#ffffff', '#111827', '') },
];

const footerTemplates: AvioTemplateDefinition[] = [
  { id: 'footer-columns', name: 'Multi-column', category: 'footer', description: 'A classic footer with brand, links and legal details.', create: (id) => footerTemplate(id, 'columns', '#101827', '#ffffff', 'A short description of your business and what customers can expect.') },
  { id: 'footer-minimal', name: 'Minimal line', category: 'footer', description: 'A compact footer for simple websites.', create: (id) => footerTemplate(id, 'minimal', '#ffffff', '#172438', '') },
  { id: 'footer-split', name: 'Split layout', category: 'footer', description: 'Brand information on one side and links on the other.', create: (id) => footerTemplate(id, 'split', '#172438', '#ffffff', 'Built with care. Made to grow with you.') },
  { id: 'footer-centred', name: 'Centred', category: 'footer', description: 'A centred footer for a balanced, quiet finish.', create: (id) => footerTemplate(id, 'centered', '#f7f8fa', '#172438', 'A considered approach to better experiences.') },
  { id: 'footer-light', name: 'Light neutral', category: 'footer', description: 'A light footer with subtle visual separation.', create: (id) => footerTemplate(id, 'columns', '#f1f4f7', '#172438', 'Useful information and links for your customers.') },
  { id: 'footer-dark', name: 'Deep dark', category: 'footer', description: 'A bold dark footer for high-contrast brands.', create: (id) => footerTemplate(id, 'columns', '#0b1220', '#ffffff', 'A clear statement about your brand.') },
  { id: 'footer-editorial', name: 'Editorial', category: 'footer', description: 'A simple editorial footer with plenty of breathing room.', create: (id) => footerTemplate(id, 'split', '#ffffff', '#172438', 'Independent thinking. Thoughtful work.') },
  { id: 'footer-compact', name: 'Compact links', category: 'footer', description: 'A compact footer focused on navigation and copyright.', create: (id) => footerTemplate(id, 'minimal', '#172438', '#ffffff', '') },
  { id: 'footer-warm', name: 'Warm neutral', category: 'footer', description: 'A warmer neutral finish for service businesses.', create: (id) => footerTemplate(id, 'columns', '#f4f0e9', '#302c27', 'Here when you need us.') },
  { id: 'footer-brand', name: 'Brand colour', category: 'footer', description: 'A footer that carries the primary brand colour.', create: (id) => footerTemplate(id, 'centered', '#263f5b', '#ffffff', 'Thank you for being here.') },
];

const sectionTemplates: AvioTemplateDefinition[] = [
  { id: 'section-hero-centred', name: 'Centred hero', category: 'section', description: 'A focused headline and one clear call to action.', create: (id) => sectionTemplate(id, { eyebrow: 'WELCOME', title: 'Make a strong first impression.', body: 'Introduce your business with a clear message that speaks to the people you want to reach.', buttonLabel: 'Get started', align: 'center', background: '#f3f6fa' }) },
  { id: 'section-hero-split', name: 'Split hero', category: 'section', description: 'A strong headline beside a supporting image.', create: splitHeroTemplate },
  { id: 'section-hero-dark', name: 'Dark hero', category: 'section', description: 'A bold dark hero for a confident brand statement.', create: (id) => sectionTemplate(id, { eyebrow: 'BUILT FOR WHAT’S NEXT', title: 'A clearer way to do business.', body: 'Bring your offer, story and next step together in one focused experience.', buttonLabel: 'Talk to our team', background: '#172438', textColor: '#ffffff', align: 'center', padding: '96px' }) },
  { id: 'section-features-three', name: 'Three feature cards', category: 'section', description: 'A three-column feature grid with concise descriptions.', create: (id) => featureGridTemplate(id, 3) },
  { id: 'section-features-four', name: 'Four feature cards', category: 'section', description: 'A four-column feature grid for compact benefits.', create: (id) => featureGridTemplate(id, 4) },
  { id: 'section-split-content', name: 'Split content', category: 'section', description: 'A content section with a supporting image.', create: (id) => sectionTemplate(id, { eyebrow: 'OUR APPROACH', title: 'The right details make the difference.', body: 'Explain how your process works and why it matters. Keep the message direct and useful.', image: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?w=1200', align: 'left' }) },
  { id: 'section-stats', name: 'Statistics strip', category: 'section', description: 'Four clear metrics that build confidence.', create: statsTemplate },
  { id: 'section-testimonials', name: 'Testimonials', category: 'section', description: 'Three customer quote cards.', create: testimonialsTemplate },
  { id: 'section-faq', name: 'FAQ', category: 'section', description: 'A structured question-and-answer section.', create: faqTemplate },
  { id: 'section-pricing', name: 'Pricing cards', category: 'section', description: 'Three pricing options with clear actions.', create: pricingTemplate },
  { id: 'section-cta', name: 'Call to action band', category: 'section', description: 'A strong closing message with one next step.', create: (id) => sectionTemplate(id, { title: 'Ready to take the next step?', body: 'Start a conversation and find the right way forward.', buttonLabel: 'Contact us', align: 'center', background: '#eaf0f6' }) },
  { id: 'section-contact', name: 'Contact details', category: 'section', description: 'A contact introduction with practical details.', create: contactTemplate },
  { id: 'section-contact-property', name: 'Property enquiry form', category: 'section', description: 'A property enquiry form with property type, unit count, location and service fields.', create: propertyContactTemplate },
  { id: 'section-contact-professional', name: 'Professional services enquiry form', category: 'section', description: 'A business enquiry form with service, team size and project timeline fields.', create: professionalContactTemplate },
  { id: 'section-services-grid', name: 'Services showcase', category: 'section', description: 'Three image-led service cards with descriptions and clear actions.', create: servicesGridTemplate },
  { id: 'section-products-grid', name: 'Product collection', category: 'section', description: 'An image-led product grid with editable product details and actions.', create: productGridTemplate },
  { id: 'section-portfolio-grid', name: 'Portfolio gallery', category: 'section', description: 'A visual project showcase for creative studios and service businesses.', create: portfolioGridTemplate },
  { id: 'section-blog-grid', name: 'Journal and articles', category: 'section', description: 'A three-card article preview for blogs, news and insights.', create: blogGridTemplate },
];

export const avioTemplateLibrary: readonly AvioTemplateDefinition[] = [
  ...headerTemplates,
  ...footerTemplates,
  ...sectionTemplates,
];

export function getAvioTemplates(category?: AvioTemplateCategory): readonly AvioTemplateDefinition[] {
  return category ? avioTemplateLibrary.filter((template) => template.category === category) : avioTemplateLibrary;
}

export function createAvioTemplateDocument(templateId: string, createId: () => string): AvioTemplateDocument {
  const template = avioTemplateLibrary.find((item) => item.id === templateId);
  if (!template) throw new Error('Unknown AVIO template: ' + templateId);
  const document: AvioTemplateDocument = {
    schemaVersion: AVIO_TEMPLATE_SCHEMA_VERSION,
    templateId: template.id,
    category: template.category,
    subtree: template.create(createId),
  };
  const validation = validateAvioTemplateDocument(document);
  if (!validation.valid) throw new Error('Invalid AVIO template ' + templateId + ': ' + validation.issues.join(' '));
  return document;
}

export function createAvioTemplateSubtree(templateId: string, createId: () => string): AvioTemplateSubtree {
  return createAvioTemplateDocument(templateId, createId).subtree;
}
