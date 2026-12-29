import { createEmptyAvioPageDocument, validateAvioPageDocument } from './document.js';
import { avioTemplateLibrary, createAvioTemplateSubtree, type AvioTemplateCategory, type AvioTemplateDefinition } from './templates.js';
import { AVIO_PAGE_LAYOUTS, AVIO_SITE_STARTERS, createAvioSiteStarter } from './siteStarters.js';
import { createAvioGlobalPartFromTemplate, createEmptyAvioSiteManifest, validateAvioSiteManifest } from './site.js';
import type { JsonObject } from './types.js';

export type AvioTemplateLibraryMode = 'page' | 'website' | 'sections' | 'siteParts';
export type AvioTemplateLibraryStyle = 'balanced' | 'minimal' | 'bold' | 'dark' | 'warm';

export type AvioTemplateLibraryPreferences = {
  favoriteIds: string[];
  recentIds: string[];
};

export const AVIO_TEMPLATE_COLLECTION_OPTIONS = [
  { value: 'all', label: 'All templates' },
  { value: 'favorites', label: 'Favourites' },
  { value: 'recent', label: 'Recently used' },
] as const;

const KNOWN_TEMPLATE_IDS = new Set([
  ...avioTemplateLibrary.map((template) => template.id),
  ...AVIO_PAGE_LAYOUTS.map((layout) => layout.id),
  ...AVIO_SITE_STARTERS.map((starter) => starter.id),
]);

function readKnownTemplateIds(value: unknown, maxItems: number): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !KNOWN_TEMPLATE_IDS.has(item) || result.includes(item)) continue;
    result.push(item);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function readAvioTemplateLibraryPreferences(settings: JsonObject): AvioTemplateLibraryPreferences {
  const value = settings.templateLibraryPreferences;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { favoriteIds: [], recentIds: [] };
  const preferences = value as Record<string, unknown>;
  return {
    favoriteIds: readKnownTemplateIds(preferences.favoriteIds, 100),
    recentIds: readKnownTemplateIds(preferences.recentIds, 12),
  };
}

export function updateAvioTemplateLibraryPreferences(
  settings: JsonObject,
  update: { favoriteId?: string; recentId?: string },
): JsonObject {
  const current = readAvioTemplateLibraryPreferences(settings);
  let favoriteIds = current.favoriteIds;
  let recentIds = current.recentIds;
  if (update.favoriteId && KNOWN_TEMPLATE_IDS.has(update.favoriteId)) {
    favoriteIds = favoriteIds.includes(update.favoriteId)
      ? favoriteIds.filter((id) => id !== update.favoriteId)
      : [...favoriteIds, update.favoriteId].slice(-100);
  }
  if (update.recentId && KNOWN_TEMPLATE_IDS.has(update.recentId)) {
    recentIds = [update.recentId, ...recentIds.filter((id) => id !== update.recentId)].slice(0, 12);
  }
  return { ...settings, templateLibraryPreferences: { favoriteIds, recentIds } };
}

export const AVIO_TEMPLATE_CATEGORY_OPTIONS: Record<AvioTemplateLibraryMode, readonly { value: string; label: string }[]> = {
  page: [
    { value: 'all', label: 'All page types' },
    { value: 'landing', label: 'Landing pages' },
    { value: 'about', label: 'About pages' },
    { value: 'services', label: 'Services pages' },
    { value: 'contact', label: 'Contact pages' },
    { value: 'portfolio', label: 'Portfolio pages' },
    { value: 'blog', label: 'Blog pages' },
    { value: 'products', label: 'Product pages' },
  ],
  website: [
    { value: 'all', label: 'All industries' },
    { value: 'business', label: 'Business' },
    { value: 'professional', label: 'Professional services' },
    { value: 'property', label: 'Property' },
    { value: 'creative', label: 'Creative studios' },
    { value: 'retail', label: 'Retail & product brands' },
  ],
  sections: [
    { value: 'all', label: 'All sections' },
    { value: 'hero', label: 'Hero' },
    { value: 'features', label: 'Features' },
    { value: 'services', label: 'Services' },
    { value: 'products', label: 'Products' },
    { value: 'portfolio', label: 'Portfolio' },
    { value: 'blog', label: 'Blog & journal' },
    { value: 'about', label: 'About & content' },
    { value: 'statistics', label: 'Statistics' },
    { value: 'testimonials', label: 'Testimonials' },
    { value: 'pricing', label: 'Pricing' },
    { value: 'faq', label: 'FAQ' },
    { value: 'forms', label: 'Forms & contact' },
    { value: 'cta', label: 'Call to action' },
  ],
  siteParts: [
    { value: 'all', label: 'All site parts' },
    { value: 'header', label: 'Headers' },
    { value: 'footer', label: 'Footers' },
  ],
};

export const AVIO_TEMPLATE_STYLE_OPTIONS: readonly { value: 'all' | AvioTemplateLibraryStyle; label: string }[] = [
  { value: 'all', label: 'All styles' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'minimal', label: 'Minimal' },
  { value: 'bold', label: 'Bold' },
  { value: 'dark', label: 'Dark' },
  { value: 'warm', label: 'Warm neutral' },
];

export type AvioTemplateLibraryMetadata = {
  category: string;
  categoryLabel: string;
  style: AvioTemplateLibraryStyle;
  styleLabel: string;
  tags: string[];
};

const CATEGORY_LABELS: Record<string, string> = {
  landing: 'Landing page',
  about: 'About',
  services: 'Services',
  contact: 'Contact',
  portfolio: 'Portfolio',
  blog: 'Blog',
  products: 'Products',
  business: 'Business',
  professional: 'Professional services',
  property: 'Property',
  creative: 'Creative studio',
  retail: 'Retail & product brand',
  hero: 'Hero',
  features: 'Features',
  statistics: 'Statistics',
  testimonials: 'Testimonials',
  pricing: 'Pricing',
  faq: 'FAQ',
  forms: 'Forms & contact',
  cta: 'Call to action',
  header: 'Header',
  footer: 'Footer',
};

export function getAvioTemplateLibraryMetadata(
  templateId: string,
  mode?: AvioTemplateLibraryMode,
): AvioTemplateLibraryMetadata {
  const id = templateId.toLowerCase();
  let category = 'content';
  if (mode === 'page' || id.startsWith('page-')) category = id.replace(/^page-/, '');
  else if (mode === 'website' || id.startsWith('starter-')) {
    category = id.includes('property') ? 'property' : id.includes('professional') ? 'professional' : id.includes('creative') ? 'creative' : id.includes('product') ? 'retail' : 'business';
  } else if (mode === 'siteParts' || id.startsWith('header-') || id.startsWith('footer-')) {
    category = id.startsWith('footer-') ? 'footer' : 'header';
  } else if (id.includes('hero')) category = 'hero';
  else if (id.includes('features')) category = 'features';
  else if (id.includes('services')) category = 'services';
  else if (id.includes('products')) category = 'products';
  else if (id.includes('portfolio')) category = 'portfolio';
  else if (id.includes('blog')) category = 'blog';
  else if (id.includes('stats')) category = 'statistics';
  else if (id.includes('testimonial')) category = 'testimonials';
  else if (id.includes('pricing')) category = 'pricing';
  else if (id.includes('faq')) category = 'faq';
  else if (id.includes('contact')) category = 'forms';
  else if (id.includes('cta')) category = 'cta';
  else if (id.includes('split-content')) category = 'about';

  const style: AvioTemplateLibraryStyle = id.includes('dark')
    ? 'dark'
    : id.includes('warm') || id.includes('neutral')
      ? 'warm'
      : id.includes('minimal') || id.includes('editorial') || id.includes('compact')
        ? 'minimal'
        : id.includes('pill') || id.includes('brand') || id.includes('pricing')
          ? 'bold'
          : 'balanced';

  const tags = [category, style];
  if (id.includes('hero')) tags.push('first impression');
  if (id.includes('contact') || id.includes('form')) tags.push('lead generation');
  if (id.includes('pricing')) tags.push('conversion');
  if (id.includes('testimonial') || id.includes('stats')) tags.push('trust');
  return {
    category,
    categoryLabel: CATEGORY_LABELS[category] ?? 'Content',
    style,
    styleLabel: style === 'warm' ? 'Warm neutral' : style[0].toUpperCase() + style.slice(1),
    tags,
  };
}

export function matchesAvioTemplateLibraryFilters(
  templateId: string,
  mode: AvioTemplateLibraryMode,
  categoryFilter: string,
  styleFilter: string,
  collectionFilter: string = 'all',
  preferences: AvioTemplateLibraryPreferences = { favoriteIds: [], recentIds: [] },
): boolean {
  const metadata = getAvioTemplateLibraryMetadata(templateId, mode);
  return (categoryFilter === 'all' || metadata.category === categoryFilter)
    && (styleFilter === 'all' || metadata.style === styleFilter)
    && (collectionFilter === 'all'
      || collectionFilter === 'favorites' && preferences.favoriteIds.includes(templateId)
      || collectionFilter === 'recent' && preferences.recentIds.includes(templateId));
}

export type AvioTemplateLibraryAudit = {
  valid: boolean;
  templateCount: number;
  pageLayoutCount: number;
  websiteStarterCount: number;
  issues: string[];
};

/**
 * Validates every built-in section/header/footer subtree and every composed
 * page/website starter through the same native document validator used by the editor.
 * This is a source-level compatibility guard, not a database migration.
 */
export function validateAvioTemplateLibrary(): AvioTemplateLibraryAudit {
  const issues: string[] = [];
  let idCounter = 0;
  const createId = () => 'template_audit_node_' + idCounter++;
  const validateComposition = (pageId: string, sectionIds: string[], label: string) => {
    const page = createEmptyAvioPageDocument(pageId, createId);
    for (const sectionId of sectionIds) {
      const subtree = createAvioTemplateSubtree(sectionId, createId);
      Object.assign(page.nodes, subtree.nodes);
      page.nodes[page.rootNodeId].slots.content.push(subtree.rootId);
    }
    const result = validateAvioPageDocument(page);
    if (!result.valid) issues.push(label + ': ' + result.issues.map((item) => item.path + ' ' + item.message).join('; '));
  };

  for (const template of avioTemplateLibrary) {
    try {
      if (template.category === 'section') {
        validateComposition('template_audit_' + template.id, [template.id], 'Template ' + template.id);
      } else {
        const manifest = createEmptyAvioSiteManifest('template_audit_site', 'template_audit_page');
        manifest.globalParts = {
          [template.category]: createAvioGlobalPartFromTemplate(
            template.category,
            template.id,
            'template_audit_' + template.id,
            template.name,
            createId,
          ),
        };
        const result = validateAvioSiteManifest(manifest);
        if (!result.valid) issues.push('Template ' + template.id + ': ' + result.issues.map((item) => item.path + ' ' + item.message).join('; '));
      }
    } catch (error) {
      issues.push('Template ' + template.id + ': ' + (error instanceof Error ? error.message : 'Unable to create template.'));
    }
  }

  for (const layout of AVIO_PAGE_LAYOUTS) {
    try {
      validateComposition('template_audit_' + layout.id, layout.sections, 'Page layout ' + layout.id);
    } catch (error) {
      issues.push('Page layout ' + layout.id + ': ' + (error instanceof Error ? error.message : 'Unable to create page layout.'));
    }
  }

  for (const starter of AVIO_SITE_STARTERS) {
    try {
      idCounter = 0;
      createAvioSiteStarter(starter.id, 'template_audit_site_' + starter.id,
        () => 'template_audit_page_' + idCounter++,
        () => 'template_audit_site_node_' + idCounter++,
      );
    } catch (error) {
      issues.push('Website starter ' + starter.id + ': ' + (error instanceof Error ? error.message : 'Unable to create website starter.'));
    }
  }

  return {
    valid: issues.length === 0,
    templateCount: avioTemplateLibrary.length,
    pageLayoutCount: AVIO_PAGE_LAYOUTS.length,
    websiteStarterCount: AVIO_SITE_STARTERS.length,
    issues,
  };
}

export function getAvioTemplateLibraryCounts() {
  return {
    sections: avioTemplateLibrary.filter((item: AvioTemplateDefinition) => item.category === 'section').length,
    headers: avioTemplateLibrary.filter((item: AvioTemplateDefinition) => item.category === 'header').length,
    footers: avioTemplateLibrary.filter((item: AvioTemplateDefinition) => item.category === 'footer').length,
    pages: AVIO_PAGE_LAYOUTS.length,
    websites: AVIO_SITE_STARTERS.length,
  };
}

export type { AvioTemplateCategory };
