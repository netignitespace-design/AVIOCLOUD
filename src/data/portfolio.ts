import { PortfolioProject } from '../types';

export const PORTFOLIO_PROJECTS: PortfolioProject[] = [
  {
    id: 'studio-nor-architecture',
    title: 'Studio Nør Architectural Practice',
    category: 'Business Websites',
    shortDescription: 'Monochrome editorial portfolio structure developed for a boutique design and architectural studio.',
    scopeSummary: 'Custom portfolio layout emphasizing visual restraint, architectural project galleries, responsive typography, and project enquiry routing.',
    isConcept: true,
    image: '/src/assets/images/concept_arch_studio_1792588935468.jpg',
    fallbackGradient: 'from-neutral-900 to-black',
    keyHighlights: [
      'Clean typography and generous whitespace',
      'High-resolution architectural showcase grids',
      'Frictionless client consultation inquiry flow',
      'Mobile-optimized touch navigation'
    ]
  },
  {
    id: 'fintech-analytics-portal',
    title: 'Fintech Operations & Analytics Portal',
    category: 'Custom Development',
    shortDescription: 'Custom web portal interface designed for internal asset tracking, metrics visualization, and data review.',
    scopeSummary: 'A purpose-built web application concept demonstrating secure state handling, data tables with tabular numerals, and responsive dashboard modules.',
    isConcept: true,
    image: '/src/assets/images/concept_fintech_portal_1792588935247.jpg',
    fallbackGradient: 'from-neutral-900 to-neutral-950',
    keyHighlights: [
      'Tailored responsive dashboard components',
      'Tabular data tables with clear typography',
      'Clean modular interface structure',
      'Custom filtering and operational status views'
    ]
  },
  {
    id: 'fields-grain-roasters',
    title: 'Fields & Grain Specialty Roasters',
    category: 'Landing Pages',
    shortDescription: 'Product presentation and direct-order digital showcase for a regional artisanal coffee roastery.',
    scopeSummary: 'Editorial product presentation concept balancing brand storytelling, transparent origin details, and focused order enquiry paths.',
    isConcept: true,
    image: '/src/assets/images/concept_retail_brand_1792588935335.jpg',
    fallbackGradient: 'from-neutral-900 to-black',
    keyHighlights: [
      'Warm editorial aesthetic with product storytelling',
      'Clear catalog showcase and specification notes',
      'Optimised fast loading image grids',
      'Direct order enquiry capture flow'
    ]
  },
  {
    id: 'meridian-logistics-redesign',
    title: 'Meridian Supply & Distribution',
    category: 'Redesign Concepts',
    shortDescription: 'Modernization concept for a regional B2B freight forwarding and warehouse distribution company.',
    scopeSummary: 'Structural website overhaul concept transforming outdated multi-tier navigation into a streamlined service architecture with quote calculation enquiry.',
    isConcept: true,
    image: '/src/assets/images/hero_digital_craft_1792588934157.jpg',
    fallbackGradient: 'from-neutral-900 to-black',
    keyHighlights: [
      'Clarified service hierarchy and capabilities',
      'Streamlined quote request flow',
      'WCAG AA accessible contrast throughout',
      'Fast responsive page loading'
    ]
  }
];
