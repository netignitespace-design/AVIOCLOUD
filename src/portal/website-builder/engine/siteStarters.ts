import { createEmptyAvioPageDocument, validateAvioPageDocument } from './document';
import { createAvioTemplateSubtree } from './templates';
import { createAvioGlobalPartFromTemplate, createEmptyAvioSiteManifest, validateAvioSiteManifest } from './site';
import type { AvioPageDocument, AvioSiteManifest } from './types';

export type AvioSiteStarterPage = {
  title: string;
  slug: string;
  isHomepage: boolean;
  document: AvioPageDocument;
};

export type AvioSiteStarter = {
  id: string;
  name: string;
  category: 'business' | 'professional' | 'property' | 'creative' | 'retail';
  description: string;
  pages: Array<{ title: string; slug: string; sections: string[] }>;
  headerTemplateId: string;
  footerTemplateId: string;
};

export const AVIO_SITE_STARTERS: readonly AvioSiteStarter[] = [
  {
    id: 'starter-small-business',
    name: 'Small business',
    category: 'business',
    description: 'A complete four-page foundation for local and growing businesses.',
    headerTemplateId: 'header-clean-split',
    footerTemplateId: 'footer-columns',
    pages: [
      { title: 'Home', slug: 'home', sections: ['section-hero-split', 'section-features-three', 'section-testimonials', 'section-cta'] },
      { title: 'About', slug: 'about', sections: ['section-split-content', 'section-stats', 'section-cta'] },
      { title: 'Services', slug: 'services', sections: ['section-hero-centred', 'section-features-four', 'section-pricing', 'section-faq'] },
      { title: 'Contact', slug: 'contact', sections: ['section-contact', 'section-faq'] },
    ],
  },
  {
    id: 'starter-professional-services',
    name: 'Professional services',
    category: 'professional',
    description: 'A polished service-business site with clear expertise, process and enquiries.',
    headerTemplateId: 'header-centred-cta',
    footerTemplateId: 'footer-editorial',
    pages: [
      { title: 'Home', slug: 'home', sections: ['section-hero-dark', 'section-features-three', 'section-stats', 'section-testimonials', 'section-cta'] },
      { title: 'About', slug: 'about', sections: ['section-split-content', 'section-stats', 'section-faq'] },
      { title: 'Services', slug: 'services', sections: ['section-hero-centred', 'section-features-four', 'section-pricing', 'section-faq'] },
      { title: 'Contact', slug: 'contact', sections: ['section-contact-professional', 'section-cta'] },
    ],
  },
  {
    id: 'starter-property',
    name: 'Property & real estate',
    category: 'property',
    description: 'A property-focused structure for agencies, rentals and property services.',
    headerTemplateId: 'header-dark',
    footerTemplateId: 'footer-dark',
    pages: [
      { title: 'Home', slug: 'home', sections: ['section-hero-split', 'section-features-three', 'section-stats', 'section-cta'] },
      { title: 'About', slug: 'about', sections: ['section-split-content', 'section-testimonials'] },
      { title: 'Services', slug: 'services', sections: ['section-hero-centred', 'section-features-four', 'section-faq'] },
      { title: 'Contact', slug: 'contact', sections: ['section-contact-property', 'section-faq'] },
    ],
  },
  {
    id: 'starter-creative-studio',
    name: 'Creative studio',
    category: 'creative',
    description: 'A visual multi-page foundation for studios, portfolios and independent creatives.',
    headerTemplateId: 'header-editorial',
    footerTemplateId: 'footer-editorial',
    pages: [
      { title: 'Home', slug: 'home', sections: ['section-hero-split', 'section-portfolio-grid', 'section-services-grid', 'section-testimonials', 'section-cta'] },
      { title: 'Work', slug: 'work', sections: ['section-hero-centred', 'section-portfolio-grid', 'section-cta'] },
      { title: 'About', slug: 'about', sections: ['section-split-content', 'section-stats', 'section-faq'] },
      { title: 'Journal', slug: 'journal', sections: ['section-blog-grid', 'section-cta'] },
      { title: 'Contact', slug: 'contact', sections: ['section-contact-professional', 'section-faq'] },
    ],
  },
  {
    id: 'starter-product-brand',
    name: 'Product brand',
    category: 'retail',
    description: 'A product-led website structure with collection, brand story and enquiry pages.',
    headerTemplateId: 'header-pill',
    footerTemplateId: 'footer-dark',
    pages: [
      { title: 'Home', slug: 'home', sections: ['section-hero-split', 'section-products-grid', 'section-testimonials', 'section-cta'] },
      { title: 'Products', slug: 'products', sections: ['section-hero-centred', 'section-products-grid', 'section-faq'] },
      { title: 'Our story', slug: 'our-story', sections: ['section-split-content', 'section-stats', 'section-cta'] },
      { title: 'Contact', slug: 'contact', sections: ['section-contact', 'section-faq'] },
    ],
  },
];

export type AvioSiteStarterResult = {
  starter: AvioSiteStarter;
  pages: AvioSiteStarterPage[];
  manifest: AvioSiteManifest;
};

export function createAvioSiteStarter(
  starterId: string,
  siteId: string,
  createPageId: () => string,
  createNodeId: () => string,
): AvioSiteStarterResult {
  const starter = AVIO_SITE_STARTERS.find((item) => item.id === starterId);
  if (!starter) throw new Error('Unknown AVIO site starter: ' + starterId);
  if (!siteId || siteId.length > 160) throw new Error('A valid AVIO site ID is required.');

  const pages = starter.pages.map((definition, index) => {
    const pageId = createPageId();
    const document = createEmptyAvioPageDocument(pageId, createNodeId);
    for (const templateId of definition.sections) {
      const subtree = createAvioTemplateSubtree(templateId, createNodeId);
      Object.assign(document.nodes, subtree.nodes);
      document.nodes[document.rootNodeId].slots.content.push(subtree.rootId);
    }
    const validation = validateAvioPageDocument(document);
    if (!validation.valid) {
      throw new Error('The ' + definition.title + ' starter page is invalid: ' + validation.issues.map((issue) => issue.message).join(' '));
    }
    return { title: definition.title, slug: definition.slug, isHomepage: index === 0, document };
  });

  const manifest = createEmptyAvioSiteManifest(siteId, pages[0].document.pageId);
  manifest.pageOrder = pages.map((page) => page.document.pageId);
  manifest.globalParts = {
    header: createAvioGlobalPartFromTemplate('header', starter.headerTemplateId, 'starter-header-' + starter.id, 'Site header', createNodeId),
    footer: createAvioGlobalPartFromTemplate('footer', starter.footerTemplateId, 'starter-footer-' + starter.id, 'Site footer', createNodeId),
  };
  const manifestValidation = validateAvioSiteManifest(manifest);
  if (!manifestValidation.valid) {
    throw new Error('The site starter manifest is invalid: ' + manifestValidation.issues.map((issue) => issue.message).join(' '));
  }
  return { starter, pages, manifest };
}

export type AvioPageLayout = {
  id: string;
  name: string;
  description: string;
  sections: string[];
};

/** Complete, single-page compositions. Each section remains editable after insertion. */
export const AVIO_PAGE_LAYOUTS: readonly AvioPageLayout[] = [
  {
    id: 'page-landing',
    name: 'Landing page',
    description: 'A strong opening, key benefits, social proof and a clear next step.',
    sections: ['section-hero-split', 'section-features-three', 'section-stats', 'section-testimonials', 'section-cta'],
  },
  {
    id: 'page-about',
    name: 'About page',
    description: 'Introduce your story, explain your approach and build trust.',
    sections: ['section-hero-centred', 'section-split-content', 'section-stats', 'section-testimonials', 'section-cta'],
  },
  {
    id: 'page-services',
    name: 'Services page',
    description: 'Present your offer, outline the value and answer common questions.',
    sections: ['section-hero-dark', 'section-features-four', 'section-pricing', 'section-faq', 'section-cta'],
  },
  {
    id: 'page-contact',
    name: 'Contact page',
    description: 'Give visitors a clear way to reach your business or request a quote.',
    sections: ['section-hero-centred', 'section-contact-professional', 'section-faq'],
  },
  {
    id: 'page-portfolio',
    name: 'Portfolio page',
    description: 'Showcase selected work, explain your approach and build confidence.',
    sections: ['section-hero-centred', 'section-portfolio-grid', 'section-testimonials', 'section-cta'],
  },
  {
    id: 'page-blog',
    name: 'Blog and journal page',
    description: 'Introduce your ideas and give visitors a clear route into your latest articles.',
    sections: ['section-hero-centred', 'section-blog-grid', 'section-faq'],
  },
  {
    id: 'page-products',
    name: 'Products page',
    description: 'Present a product collection with supporting details and customer reassurance.',
    sections: ['section-hero-split', 'section-products-grid', 'section-testimonials', 'section-faq', 'section-cta'],
  },
];
