import { PortfolioProject } from '../types';

export const PORTFOLIO_PROJECTS: PortfolioProject[] = [
  {
    id: 'mc-projects',
    title: 'MC Projects',
    category: 'Business Websites',
    shortDescription: 'Professional construction, building, and project management services showcase for South African property developments.',
    scopeSummary: 'A robust corporate business website featuring service breakdown, project galleries, and professional client engagement inquiry flow.',
    isConcept: false,
    image: '/portfolio-previews/MC Projects.png',
    fallbackGradient: 'from-neutral-900 to-black',
    keyHighlights: [
      'Comprehensive construction service portfolio',
      'High-impact project imagery and case studies',
      'Responsive mobile-first layout design',
      'Direct client project inquiry routing'
    ],
    liveUrl: 'https://mc-projects-psi.vercel.app/'
  },
  {
    id: 'ladyd',
    title: 'LadyD',
    category: 'Landing Pages',
    shortDescription: 'Thoughtfully made, beautifully knitted handmade garments and artisanal knitwear showcase.',
    scopeSummary: 'An elegant brand presentation and product showcase highlighting hand-crafted knitwear collections and direct customer orders.',
    isConcept: false,
    image: '/portfolio-previews/LadyD.png',
    fallbackGradient: 'from-neutral-900 to-black',
    keyHighlights: [
      'Warm artisanal brand storytelling',
      'Curated knitwear collection gallery',
      'Optimized mobile shopping experience',
      'Direct customer order enquiry flow'
    ],
    liveUrl: 'https://ladyd.vercel.app/'
  },
  {
    id: 'shirzz-iphones',
    title: 'Shirzz iPhones',
    category: 'Business Websites',
    shortDescription: 'Reliable mobile technology retailer offering premium pre-owned and new iPhones in South Africa.',
    scopeSummary: 'A streamlined ecommerce product showcase and store front connecting buyers with verified mobile devices and transparent pricing.',
    isConcept: false,
    image: '/portfolio-previews/Shirzz Online.png',
    fallbackGradient: 'from-neutral-900 to-neutral-950',
    keyHighlights: [
      'Clear device catalog and specification pricing',
      'Secure buyer inquiry and support contact channels',
      'Fast loading responsive catalog grids',
      'Trust-building warranty and verification details'
    ],
    liveUrl: 'https://shirzz-seven.vercel.app/'
  },
  {
    id: 'accounting-buddy',
    title: 'Accounting Buddy',
    category: 'Custom Development',
    shortDescription: 'Professional accounting and tax services providing financial clarity and compliance for growing businesses.',
    scopeSummary: 'A professional advisory website structured to communicate tax accounting expertise, compliance solutions, and consultation bookings.',
    isConcept: false,
    image: '/portfolio-previews/Accounting Buddy.png',
    fallbackGradient: 'from-neutral-900 to-black',
    keyHighlights: [
      'Clear corporate advisory service structure',
      'Financial clarity and tax compliance guidance',
      'Frictionless consultation booking and contact flow',
      'WCAG AA accessible financial presentation'
    ],
    liveUrl: 'https://accountingbuddy.co.za/'
  }
];
