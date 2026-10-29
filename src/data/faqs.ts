import { FAQItem } from '../types';

export const GENERAL_FAQS: FAQItem[] = [
  {
    id: 'faq-cost',
    category: 'general',
    question: 'How much does a website cost?',
    answer: 'Website design projects at AVIO CLOUD start from R9,000 once-off. Custom development projects start from R15,000 once-off. Because every business has distinct functional and content requirements, our final quotation is based on an agreed project scope after understanding your specific goals.'
  },
  {
    id: 'faq-redesign',
    category: 'design',
    question: 'Can you redesign my existing website?',
    answer: 'Yes. We frequently work with businesses whose existing websites look outdated, are difficult to navigate on mobile devices, or no longer reflect their current services. We audit the current structure and develop a modern, responsive redesign.'
  },
  {
    id: 'faq-custom',
    category: 'development',
    question: 'Can you build something more custom than a standard website?',
    answer: 'Yes. For businesses needing more than a brochure website, we build custom portals, operational dashboards, workflow automations, third-party API integrations, and specialized web applications. Custom development projects start from R15,000 once-off.'
  },
  {
    id: 'faq-hosting-migration',
    category: 'hosting',
    question: 'Can AVIO CLOUD host a website built by another developer?',
    answer: 'Yes, subject to an initial technical review. We review your current technology stack, dependencies, and configuration to verify compatibility with our hosting arrangements before agreeing on a migration plan.'
  },
  {
    id: 'faq-plans-difference',
    category: 'hosting',
    question: 'What is the difference between the two hosting plans?',
    answer: 'Managed Hosting Essential (R200/month) focuses on keeping your website online with environment management, SSL configuration where supported, agreed backup arrangements, and basic hosting support. Managed Hosting Plus (R1,000/month) includes all Essential hosting services plus hands-on content assistance, such as refining website text, updating service descriptions, and helping with promotional copy within an agreed monthly scope.'
  },
  {
    id: 'faq-start',
    category: 'general',
    question: 'How do I start a project?',
    answer: 'You can begin by submitting an enquiry through our Contact page. Share a summary of what you are looking to build, redesign, or host, along with any relevant timelines or requirements. We will review your details and arrange a straightforward discussion to confirm the next steps.'
  }
];

export const DESIGN_SPECIFIC_FAQS: FAQItem[] = [
  {
    id: 'faq-design-scope',
    category: 'design',
    question: 'What is included in the Website Design starting price?',
    answer: 'The starting price from R9,000 once-off covers discovery, bespoke page structuring, responsive interface design for desktop and mobile, essential lead forms, basic on-page SEO setup, and pre-launch testing. Specific inclusions and page counts are clearly documented in each project proposal.'
  },
  {
    id: 'faq-design-copy',
    category: 'design',
    question: 'Do I need to supply the text and images for the website?',
    answer: 'Clients typically provide their core business information, logos, and high-resolution photos. If you need assistance structuring, refining, or drafting website copy, this can be included in your project proposal or managed through our Hosting Plus plan.'
  },
  {
    id: 'faq-design-delivery',
    category: 'design',
    question: 'How long does a website project take to complete?',
    answer: 'Timelines vary based on the scope, number of pages, technical requirements, and promptness of client feedback and content provision. A realistic timeline is confirmed once the detailed requirements are established.'
  }
];

export const HOSTING_SPECIFIC_FAQS: FAQItem[] = [
  {
    id: 'faq-hosting-migration-fee',
    category: 'hosting',
    question: 'Is website migration included for free with hosting?',
    answer: 'Website migration is assessed on a case-by-case basis. Some straightforward migrations may be accommodated readily, while complex websites requiring database extraction, custom configurations, or code adjustments will have their migration scope confirmed prior to transfer.'
  },
  {
    id: 'faq-hosting-switch',
    category: 'hosting',
    question: 'Can I upgrade from Essential to Plus at a later stage?',
    answer: 'Yes. You can switch between the Essential (R200/month) and Plus (R1,000/month) plans as your business needs evolve, such as when you plan promotional campaigns or regular content updates.'
  },
  {
    id: 'faq-hosting-guarantee',
    category: 'hosting',
    question: 'What happens before my website is onboarded to AVIO CLOUD hosting?',
    answer: 'Before onboarding, we confirm all technical arrangements, backup schedules, support channels, and scope boundaries so you have complete transparency about how your website environment is looked after.'
  }
];
