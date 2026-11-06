export type ServiceType = 
  | 'website-design'
  | 'custom-development'
  | 'hosting-essential'
  | 'hosting-plus'
  | 'hosting-enterprise'
  | 'website-migration'
  | 'other';

export interface PortfolioProject {
  id: string;
  title: string;
  category: 'Business Websites' | 'Custom Development' | 'Landing Pages' | 'Redesign Concepts';
  shortDescription: string;
  scopeSummary: string;
  isConcept: boolean;
  image: string;
  fallbackGradient: string;
  keyHighlights: string[];
  liveUrl?: string;
}

export interface PricingPlan {
  id: string;
  name: string;
  billingType: 'once-off' | 'monthly';
  startingPrice: string;
  currency: 'ZAR';
  cadenceLabel?: string;
  shortDescription: string;
  targetAudience: string;
  keyPoints: string[];
  caveat?: string;
  ctaText: string;
  ctaLink: string;
  popular?: boolean;
}

export interface FAQItem {
  id: string;
  question: string;
  answer: string;
  category?: 'general' | 'design' | 'development' | 'hosting';
}

export type EnquiryType =
  | 'General enquiry'
  | 'Project discussion'
  | 'Existing client support'
  | 'Partnership opportunity'
  | 'Other';

export interface GeneralContactFormData {
  fullName: string;
  email: string;
  phone?: string;
  enquiryType: EnquiryType;
  message: string;
  honeypot?: string;
}

export interface ContactFormData {
  fullName: string;
  email: string;
  phone: string;
  businessName?: string;
  service: string;
  websiteType?: string;
  budget?: string;
  timeline?: string;
  currentUrl?: string;
  hasWebsite?: 'Yes' | 'No' | '';
  hostingNeed?: string;
  supportNeed?: string;
  description: string;
  honeypot?: string;
}

export interface ContactApiResponse {
  success: boolean;
  delivered?: boolean;
  status?: 'sent' | 'setup_required' | 'unsupported_provider';
  message?: string;
  error?: string;
  details?: any;
  enquirySummary?: Record<string, any>;
}

export interface ProjectInquiryData {
  fullName: string;
  email: string;
  dialCode: string;
  phone: string;
  businessName?: string;
  projectType: string;
  description: string;
  budget?: string;
  timeline?: string;
}

export interface ProjectInquiryApiResponse {
  success: boolean;
  delivered?: boolean;
  status?: 'sent' | 'setup_required' | 'unsupported_provider';
  message?: string;
  error?: string;
  details?: any;
  inquirySummary?: Record<string, any>;
}

export interface Testimonial {
  id: string;
  name: string;
  initials: string;
  role: string;
  quote: string;
}

