import { PricingPlan } from '../types';

export const CONFIRMED_PRICING: PricingPlan[] = [
  {
    id: 'website-design',
    name: 'Website Design',
    billingType: 'once-off',
    startingPrice: 'From R9,000',
    currency: 'ZAR',
    cadenceLabel: 'once-off starting price',
    shortDescription: 'Tailored websites and full redesigns built around your business goals, brand identity, and audience.',
    targetAudience: 'Businesses establishing a new web presence or modernising an existing site.',
    keyPoints: [
      'Tailored responsive layouts for desktop, tablet, and mobile',
      'Structured enquiry and lead capture forms',
      'Basic on-page search engine optimisation foundations',
      'Content presentation aligned with business priorities',
      'Pre-launch testing and deployment preparation'
    ],
    caveat: 'Final project cost depends on agreed page scope, content requirements, and specific deliverables.',
    ctaText: 'Start a Website Project',
    ctaLink: '/contact?service=website-design'
  },
  {
    id: 'custom-development',
    name: 'Custom Development',
    billingType: 'once-off',
    startingPrice: 'From R15,000',
    currency: 'ZAR',
    cadenceLabel: 'once-off starting price',
    shortDescription: 'Purpose-built web functionality, internal portals, API integrations, and business workflow tools.',
    targetAudience: 'Businesses requiring specialized tools and functionality beyond a traditional brochure website.',
    keyPoints: [
      'Purpose-built portals and operational dashboards',
      'Business automation and digital workflow tools',
      'Third-party API and external system integrations',
      'Bespoke web applications built to specification',
      'Technical architecture tailored to business requirements'
    ],
    caveat: 'Final investment depends on functional complexity, integrations, data flows, and project scope.',
    ctaText: 'Discuss Your Project',
    ctaLink: '/contact?service=custom-development'
  },
  {
    id: 'hosting-essential',
    name: 'Managed Hosting Essential',
    billingType: 'monthly',
    startingPrice: 'R200',
    currency: 'ZAR',
    cadenceLabel: 'per month',
    shortDescription: 'Reliable managed website hosting and environment maintenance to keep your website online and accessible.',
    targetAudience: 'Businesses wanting dependable hosting without managing server environments themselves.',
    keyPoints: [
      'Website hosting environment management',
      'SSL provision and configuration where supported',
      'Agreed backup arrangements for the hosting service',
      'Basic hosting support within agreed scope',
      'Technical assessment available for existing websites'
    ],
    caveat: 'Specific technical scope and backup details confirmed before onboarding.',
    ctaText: 'Enquire About Essential',
    ctaLink: '/contact?service=hosting-essential'
  },
  {
    id: 'hosting-plus',
    name: 'Managed Hosting Plus',
    billingType: 'monthly',
    startingPrice: 'R1,000',
    currency: 'ZAR',
    cadenceLabel: 'per month',
    shortDescription: 'Managed website hosting combined with hands-on content assistance and marketing copy updates.',
    targetAudience: 'Businesses that want their hosting handled plus regular support updating website content and copy.',
    keyPoints: [
      'Includes all Essential managed hosting services',
      'Help refining website text and service descriptions',
      'Website content updates within agreed monthly scope',
      'Marketing and promotional copy assistance',
      'Social media caption drafting assistance'
    ],
    caveat: 'Does not include unlimited content production or ad management; volume and frequency agreed with customer.',
    ctaText: 'Enquire About Plus',
    ctaLink: '/contact?service=hosting-plus',
    popular: true
  },
  {
    id: 'hosting-enterprise',
    name: 'Managed Hosting Enterprise',
    billingType: 'monthly',
    startingPrice: 'R5,000',
    currency: 'ZAR',
    cadenceLabel: 'per month',
    shortDescription: 'Higher-touch managed hosting and operational digital support for businesses with more complex requirements.',
    targetAudience: 'Businesses requiring expanded technical oversight, scheduled maintenance, and priority coordination.',
    keyPoints: [
      'Comprehensive website environment management and monitoring',
      'Priority support coordination under an agreed scope',
      'Expanded monthly website content and copywriting updates',
      'Scheduled performance, dependency, and security reviews',
      'Monthly maintenance and operational activity reports',
      'Custom technical assistance scoped to your requirements'
    ],
    caveat: 'Services are delivered under an individual written service scope; does not include unlimited development.',
    ctaText: 'Discuss Enterprise',
    ctaLink: '/contact?service=hosting-enterprise'
  }
];
