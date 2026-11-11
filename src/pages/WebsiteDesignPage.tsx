import React, { useState, useEffect } from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import {
  Monitor,
  LayoutDashboard,
  Code2,
  ArrowRight,
  ArrowDown,
  Check,
  CheckCircle2,
  AlertCircle,
  Clock,
  Sparkles,
  HelpCircle,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Layers,
  ShieldCheck,
  Minus,
} from 'lucide-react';
import { DesignInquiryModal } from '../components/DesignInquiryModal';

interface ComparisonRow {
  capability: string;
  websites: string;
  dashboards: string;
  custom: string;
}

interface ComparisonCategory {
  category: string;
  rows: ComparisonRow[];
}

const DESIGN_COMPARISON_DATA: ComparisonCategory[] = [
  {
    category: 'Design & Experience',
    rows: [
      {
        capability: 'Custom visual design',
        websites: 'Included',
        dashboards: 'Included',
        custom: 'Included',
      },
      {
        capability: 'Responsive interfaces',
        websites: 'Included',
        dashboards: 'Included',
        custom: 'Included',
      },
      {
        capability: 'Custom layouts and components',
        websites: 'Included',
        dashboards: 'Included',
        custom: 'Included',
      },
      {
        capability: 'User experience design',
        websites: 'Included',
        dashboards: 'Included',
        custom: 'Included',
      },
    ],
  },
  {
    category: 'Website & Application Features',
    rows: [
      {
        capability: 'Business pages and content',
        websites: 'Where applicable',
        dashboards: 'Where applicable',
        custom: 'Where applicable',
      },
      {
        capability: 'Contact and enquiry forms',
        websites: 'Where applicable',
        dashboards: 'Where applicable',
        custom: 'Where applicable',
      },
      {
        capability: 'E-commerce functionality',
        websites: 'Where applicable',
        dashboards: 'Where applicable',
        custom: 'Where applicable',
      },
      {
        capability: 'Customer-facing interfaces',
        websites: 'Where applicable',
        dashboards: 'Where applicable',
        custom: 'Where applicable',
      },
    ],
  },
  {
    category: 'Data & System Functionality',
    rows: [
      {
        capability: 'Database integration',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
      {
        capability: 'Data management',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
      {
        capability: 'User accounts and authentication',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
      {
        capability: 'User roles and permissions',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
    ],
  },
  {
    category: 'Automation & Integrations',
    rows: [
      {
        capability: 'Workflow automation',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
      {
        capability: 'Third-party integrations',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
      {
        capability: 'API integrations',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
      {
        capability: 'Custom business logic',
        websites: 'Scoped',
        dashboards: 'Scoped',
        custom: 'Scoped',
      },
    ],
  },
  {
    category: 'Testing & Deployment',
    rows: [
      {
        capability: 'Responsive testing',
        websites: 'Included',
        dashboards: 'Included',
        custom: 'Included',
      },
      {
        capability: 'Functional testing',
        websites: 'Included',
        dashboards: 'Included',
        custom: 'Included',
      },
      {
        capability: 'Deployment and launch',
        websites: 'Agreed scope',
        dashboards: 'Agreed scope',
        custom: 'Agreed scope',
      },
    ],
  },
  {
    category: 'Project Delivery',
    rows: [
      {
        capability: 'Project-specific requirements',
        websites: 'Agreed scope',
        dashboards: 'Agreed scope',
        custom: 'Agreed scope',
      },
      {
        capability: 'Documentation and handover',
        websites: 'Agreed scope',
        dashboards: 'Agreed scope',
        custom: 'Agreed scope',
      },
      {
        capability: 'Additional development',
        websites: 'Separately quoted',
        dashboards: 'Separately quoted',
        custom: 'Separately quoted',
      },
    ],
  },
];

export function WebsiteDesignPage() {
  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [selectedModalService, setSelectedModalService] = useState('Business Websites');
  const [isExpandedTable, setIsExpandedTable] = useState(false);

  const visibleComparisonCategories = React.useMemo(() => {
    if (isExpandedTable) return DESIGN_COMPARISON_DATA;

    let rowCount = 0;
    const result: typeof DESIGN_COMPARISON_DATA = [];

    for (const catGroup of DESIGN_COMPARISON_DATA) {
      if (rowCount >= 7) break;
      const remaining = 7 - rowCount;
      const rowsToTake = catGroup.rows.slice(0, remaining);
      if (rowsToTake.length > 0) {
        result.push({
          category: catGroup.category,
          rows: rowsToTake,
        });
        rowCount += rowsToTake.length;
      }
    }

    return result;
  }, [isExpandedTable]);

  const handleOpenInquiry = (service: string) => {
    setSelectedModalService(service);
    setIsInquiryModalOpen(true);
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const serviceParam = params.get('service') || params.get('inquire');
      if (serviceParam) {
        handleOpenInquiry(serviceParam);
      }
    }
  }, []);

  const handleScrollToServices = (e: React.MouseEvent) => {
    e.preventDefault();
    const element = document.getElementById('services');
    if (element) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'Included':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <Check className="w-3.5 h-3.5 shrink-0" />
            <span>Included</span>
          </span>
        );
      case 'Where applicable':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#35577D]/10 dark:bg-[#35577D]/20 text-[#35577D] dark:text-[#AAB7C7] border border-[#35577D]/20">
            Where applicable
          </span>
        );
      case 'Scoped':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-500/10 dark:bg-slate-500/20 text-slate-700 dark:text-slate-300 border border-slate-500/20">
            Scoped
          </span>
        );
      case 'Agreed scope':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-500/10 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/20">
            Agreed scope
          </span>
        );
      case 'Separately quoted':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/20">
            Separately quoted
          </span>
        );
      default:
        return <span className="text-xs text-[#172438] dark:text-[#F1F4F8] font-medium">{status}</span>;
    }
  };

  return (
    <>
      <SEOHead
        title="Website Design & Custom Development | AVIO CLOUD"
        description="Professionally designed business websites from R7,000, dashboards & systems from R15,000, and bespoke custom digital solutions tailored to your growth."
        path="/website-design"
      />

      {/* Section 1: Hero */}
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 relative overflow-hidden">
        {/* Ambient radial glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#35577D]/12 dark:bg-[#35577D]/20 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            {/* Eyebrow */}
            <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
              DESIGN & CUSTOM DEVELOPMENT
            </span>

            {/* Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-[1.08] text-balance">
              You have the vision. Let's build it.
            </h1>

            {/* Description */}
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed max-w-2xl text-balance">
              Whether you're establishing your online presence, streamlining your operations, or building something entirely new, let's find the right solution to move your business forward.
            </p>

            {/* Primary CTA */}
            <div className="pt-2">
              <a
                href="#services"
                onClick={handleScrollToServices}
                className="btn-mirage-primary text-xs uppercase tracking-wider gap-2 px-8 py-3.5"
              >
                <span>Let's get started</span>
                <ArrowDown className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Three Independent Service Cards */}
      <section
        id="services"
        className="py-16 sm:py-20 lg:py-24 bg-[#FFFFFF] dark:bg-[#101827] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 scroll-mt-24"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Section Header */}
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-12 sm:mb-16">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#526174] dark:text-[#7F91A8]">
              Development Options
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
              Clear options for every stage.
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed text-balance">
              Transparent starting prices and flexible custom solutions tailored to your operational goals.
            </p>
          </div>

          {/* Three Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
            {/* Card 1 — Business Websites */}
            <div
              onClick={() => handleOpenInquiry('Business Websites')}
              className="flex flex-col justify-between p-8 sm:p-9 rounded-3xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 shadow-xs cursor-pointer group"
            >
              <div className="flex flex-col gap-6">
                {/* Header & Icon */}
                <div className="flex items-center justify-between gap-4 min-h-[32px]">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFFFFF] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs group-hover:scale-105 transition-transform">
                    <Monitor className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-mono uppercase font-bold tracking-wider px-3 py-1 rounded-full bg-[#EDF1F5] dark:bg-[#1B2A40] text-[#172438] dark:text-[#AAB7C7] border border-[#D6DEE8] dark:border-[#526984]/40">
                    Established Brand
                  </span>
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-2.5 min-h-[32px] sm:min-h-[64px] flex items-center">
                    Business Websites
                  </h3>
                  <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed min-h-[60px] sm:min-h-[72px]">
                    Professionally designed websites built to establish your brand, communicate your value and help your business grow.
                  </p>
                </div>

                {/* Price Display */}
                <div className="py-4 border-y border-[#D6DEE8] dark:border-[#526984]/30 min-h-[82px] flex flex-col justify-center">
                  <span className="text-[11px] text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono block">
                    Starting Price
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                      From R7,000
                    </span>
                  </div>
                </div>

                {/* Heading & 5 Project Examples */}
                <div>
                  <h4 className="text-xs font-bold text-[#172438] dark:text-[#F1F4F8] uppercase tracking-wider mb-3">
                    Types of websites we develop
                  </h4>
                  <ul className="space-y-2.5">
                    {[
                      'Corporate and company websites',
                      'Professional service websites',
                      'E-commerce websites and online stores',
                      'Portfolio and personal brand websites',
                      'Business landing pages and promotional websites',
                    ].map((example) => (
                      <li
                        key={example}
                        className="flex items-start gap-2.5 text-xs text-[#526174] dark:text-[#AAB7C7] leading-normal"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F] mt-1.5 shrink-0" />
                        <span>{example}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Closing line */}
                <p className="text-xs italic text-[#758397] dark:text-[#7F91A8] pt-2 border-t border-[#D6DEE8]/60 dark:border-[#526984]/20">
                  Have something different in mind? Let's discuss your requirements.
                </p>
              </div>

              {/* Card CTA */}
              <div className="pt-6 mt-6 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenInquiry('Business Websites');
                  }}
                  className="btn-mirage-secondary w-full text-center justify-center cursor-pointer"
                >
                  <span>Let's get started</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>

            {/* Card 2 — Dashboards & Systems (Featured Card) */}
            <div
              onClick={() => handleOpenInquiry('Dashboards & Systems')}
              className="flex flex-col justify-between p-8 sm:p-9 rounded-3xl bg-[#FFFFFF] dark:bg-gradient-to-b dark:from-[#1B2A40] dark:to-[#141E30] border-2 border-[#FF5A1F] dark:border-[#FF5A1F] hover:border-[#E94B16] transition-all duration-200 shadow-xl dark:shadow-[#0C1421]/60 cursor-pointer group relative"
            >
              <div className="flex flex-col gap-6">
                {/* Header & Icon */}
                <div className="flex items-center justify-between gap-4 min-h-[32px]">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFF0E9] dark:bg-[#223650] border border-[#FF5A1F]/30 dark:border-[#526984]/50 flex items-center justify-center text-[#FF5A1F] dark:text-[#F1F4F8] shadow-2xs group-hover:scale-105 transition-transform">
                    <LayoutDashboard className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-mono uppercase font-bold tracking-wider px-3 py-1 rounded-full bg-[#FFF0E9] dark:bg-[#FF5A1F]/20 text-[#C83B0B] dark:text-[#F1F4F8] border border-[#FF5A1F]/30">
                    Operations & Systems
                  </span>
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-2.5 min-h-[32px] sm:min-h-[64px] flex items-center">
                    Dashboards & Systems
                  </h3>
                  <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed min-h-[60px] sm:min-h-[72px]">
                    Custom-built business systems that simplify operations, centralise information and give your team better control over everyday processes.
                  </p>
                </div>

                {/* Price Display */}
                <div className="py-4 border-y border-[#D6DEE8] dark:border-[#526984]/30 min-h-[82px] flex flex-col justify-center">
                  <span className="text-[11px] text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono block">
                    Starting Price
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                      From R15,000
                    </span>
                  </div>
                </div>

                {/* Heading & 5 Project Examples */}
                <div>
                  <h4 className="text-xs font-bold text-[#172438] dark:text-[#F1F4F8] uppercase tracking-wider mb-3">
                    Types of projects we develop
                  </h4>
                  <ul className="space-y-2.5">
                    {[
                      'Business dashboards and reporting systems',
                      'CRM and customer management systems',
                      'HR and employee management platforms',
                      'Finance and administration systems',
                      'Custom workflow and business management platforms',
                    ].map((example) => (
                      <li
                        key={example}
                        className="flex items-start gap-2.5 text-xs text-[#526174] dark:text-[#AAB7C7] leading-normal"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F] mt-1.5 shrink-0" />
                        <span>{example}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Closing line */}
                <p className="text-xs italic text-[#758397] dark:text-[#7F91A8] pt-2 border-t border-[#D6DEE8]/60 dark:border-[#526984]/20">
                  Have something different in mind? Let's discuss your requirements.
                </p>
              </div>

              {/* Card CTA */}
              <div className="pt-6 mt-6 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenInquiry('Dashboards & Systems');
                  }}
                  className="btn-mirage-primary w-full text-center justify-center cursor-pointer"
                >
                  <span>Let's get started</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>

            {/* Card 3 — Custom Digital Solutions */}
            <div
              onClick={() => handleOpenInquiry('Custom Digital Solutions')}
              className="flex flex-col justify-between p-8 sm:p-9 rounded-3xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#FF5A1F] dark:hover:border-[#FF5A1F] transition-all duration-200 shadow-xs cursor-pointer group"
            >
              <div className="flex flex-col gap-6">
                {/* Header & Icon */}
                <div className="flex items-center justify-between gap-4 min-h-[32px]">
                  <div className="w-12 h-12 rounded-2xl bg-[#FFFFFF] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs group-hover:scale-105 transition-transform">
                    <Code2 className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-mono uppercase font-bold tracking-wider px-3 py-1 rounded-full bg-[#EDF1F5] dark:bg-[#1B2A40] text-[#172438] dark:text-[#AAB7C7] border border-[#D6DEE8] dark:border-[#526984]/40">
                    Bespoke & SaaS
                  </span>
                </div>

                <div>
                  <h3 className="text-2xl font-bold text-[#172438] dark:text-[#F1F4F8] mb-2.5 min-h-[32px] sm:min-h-[64px] flex items-center">
                    Custom Digital Solutions
                  </h3>
                  <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed min-h-[60px] sm:min-h-[72px]">
                    For businesses with specialised requirements that need tailored software, advanced functionality or unique digital experiences.
                  </p>
                </div>

                {/* Price Display */}
                <div className="py-4 border-y border-[#D6DEE8] dark:border-[#526984]/30 min-h-[82px] flex flex-col justify-center">
                  <span className="text-[11px] text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono block">
                    Tailored Scope
                  </span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-[#172438] dark:text-[#F1F4F8] whitespace-nowrap">
                      Custom Quote
                    </span>
                  </div>
                </div>

                {/* Heading & 5 Project Examples */}
                <div>
                  <h4 className="text-xs font-bold text-[#172438] dark:text-[#F1F4F8] uppercase tracking-wider mb-3">
                    Types of projects we develop
                  </h4>
                  <ul className="space-y-2.5">
                    {[
                      'SaaS platforms and web applications',
                      'Multi-user digital platforms',
                      'Customer-facing digital products',
                      'Advanced business integrations',
                      'Bespoke software solutions',
                    ].map((example) => (
                      <li
                        key={example}
                        className="flex items-start gap-2.5 text-xs text-[#526174] dark:text-[#AAB7C7] leading-normal"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A1F] mt-1.5 shrink-0" />
                        <span>{example}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Closing line */}
                <p className="text-xs italic text-[#758397] dark:text-[#7F91A8] pt-2 border-t border-[#D6DEE8]/60 dark:border-[#526984]/20">
                  Have a unique idea or complex requirement? Let's discuss what we can build.
                </p>
              </div>

              {/* Card CTA */}
              <div className="pt-6 mt-6 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenInquiry('Custom Digital Solutions');
                  }}
                  className="btn-mirage-secondary w-full text-center justify-center cursor-pointer"
                >
                  <span>Discuss your project</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Detailed Development Services Comparison Table */}
      <section className="py-16 sm:py-24 lg:py-28 bg-[#F4F6F9] dark:bg-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-12 sm:mb-16">
            <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
              DETAILED TECHNICAL SCOPE
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight mt-2 mb-4 text-[#172438] dark:text-[#F1F4F8]">
              Compare our development services
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
              Explore the capabilities available across our website development, business systems and custom digital solutions.
            </p>
          </div>

          {/* Table Container */}
          <div className="rounded-3xl border border-[#D6DEE8] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#172438] shadow-lg overflow-hidden relative">
            <div className="overflow-x-auto relative">
              <table className="w-full text-left border-collapse min-w-[768px]">
                <thead>
                  <tr className="border-b border-[#D6DEE8] dark:border-[#526984]/40 bg-[#EDF1F5] dark:bg-[#101827]">
                    <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] w-2/5 sticky left-0 bg-[#EDF1F5] dark:bg-[#101827] z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                      Capability & Feature
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] w-1/5 text-center">
                      Business Websites
                      <span className="block text-[10px] font-normal text-[#526174] dark:text-[#7F91A8]">
                        From R7,000
                      </span>
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#FF5A1F] dark:text-[#FF5A1F] w-1/5 text-center bg-[#FF5A1F]/10 dark:bg-[#FF5A1F]/20">
                      Dashboards & Systems
                      <span className="block text-[10px] font-normal text-[#C83B0B] dark:text-[#AAB7C7]">
                        From R15,000
                      </span>
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] w-1/5 text-center">
                      Custom Digital Solutions
                      <span className="block text-[10px] font-normal text-[#526174] dark:text-[#7F91A8]">
                        Custom Quote
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6DEE8] dark:divide-[#526984]/20">
                  {visibleComparisonCategories.map((catGroup) => (
                    <React.Fragment key={catGroup.category}>
                      {/* Category Header Row */}
                      <tr className="bg-[#F4F6F9]/90 dark:bg-[#1B2A40]/70 border-t border-[#D6DEE8] dark:border-[#526984]/40">
                        <td
                          colSpan={4}
                          className="py-3 px-6 text-xs font-extrabold uppercase tracking-widest text-[#FF5A1F] dark:text-[#FF5A1F] sticky left-0 z-10 bg-[#F4F6F9]/90 dark:bg-[#1B2A40]/70"
                        >
                          {catGroup.category}
                        </td>
                      </tr>
                      {/* Capability Rows */}
                      {catGroup.rows.map((row) => (
                        <tr
                          key={row.capability}
                          className="hover:bg-[#EDF1F5]/50 dark:hover:bg-[#141E30]/40 transition-colors"
                        >
                          <td className="py-3.5 px-6 text-xs font-medium text-[#172438] dark:text-[#F1F4F8] sticky left-0 bg-[#FFFFFF] dark:bg-[#172438] z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                            {row.capability}
                          </td>
                          <td className="py-3.5 px-5 text-center text-xs">
                            {renderStatusBadge(row.websites)}
                          </td>
                          <td className="py-3.5 px-5 text-center text-xs bg-[#FF5A1F]/5 dark:bg-[#FF5A1F]/10">
                            {renderStatusBadge(row.dashboards)}
                          </td>
                          <td className="py-3.5 px-5 text-center text-xs">
                            {renderStatusBadge(row.custom)}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>

              {/* Gradient Fade Overlay when collapsed */}
              {!isExpandedTable && (
                <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-b from-transparent via-[#FFFFFF]/80 to-[#FFFFFF] dark:via-[#172438]/80 dark:to-[#172438] pointer-events-none z-20" />
              )}
            </div>

            {/* Small Legend Block */}
            <div className="p-4 sm:p-5 bg-[#EDF1F5]/80 dark:bg-[#101827]/80 border-t border-[#D6DEE8] dark:border-[#526984]/30 text-xs text-[#526174] dark:text-[#AAB7C7] space-y-2 relative z-30">
              <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8]">
                Comparison Status Legend
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">Included</span>
                  <span className="text-[#758397] dark:text-[#7F91A8]">— Part of defined project scope.</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">Where applicable</span>
                  <span className="text-[#758397] dark:text-[#7F91A8]">— Depends on project requirements.</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">Scoped</span>
                  <span className="text-[#758397] dark:text-[#7F91A8]">— Defined during discovery & planning.</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">Agreed scope</span>
                  <span className="text-[#758397] dark:text-[#7F91A8]">— Documented in proposal.</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#172438] dark:text-[#F1F4F8]">Separately quoted</span>
                  <span className="text-[#758397] dark:text-[#7F91A8]">— Outside approved scope.</span>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Expand / Collapse Link Button */}
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setIsExpandedTable(!isExpandedTable)}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-wider text-[#35577D] dark:text-[#AAB7C7] hover:text-[#172438] dark:hover:text-[#F1F4F8] transition-colors py-2.5 px-5 cursor-pointer rounded-full border border-[#D6DEE8] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#172438] shadow-xs group"
              aria-expanded={isExpandedTable}
            >
              <span>
                {isExpandedTable ? 'Show less' : 'View all features and details'}
              </span>
              {isExpandedTable ? (
                <ChevronUp className="w-4 h-4 text-current transition-transform duration-200 group-hover:-translate-y-0.5" />
              ) : (
                <ChevronDown className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-y-0.5" />
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Section 4: Development Process Section */}
      <section className="py-16 sm:py-24 lg:py-28 bg-[#FFFFFF] dark:bg-[#101827] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-14">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#526174] dark:text-[#7F91A8]">
              METHODOLOGY & WORKFLOW
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
              How our development process works
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed text-balance">
              A structured five-step approach designed to keep your project clear, transparent and moving forward.
            </p>
          </div>

          {/* 5-Step Process Layout */}
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
            {/* Step 01 */}
            <div className="p-6 rounded-2xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 flex flex-col justify-between gap-4 space-y-1 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all">
              <div>
                <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#AAB7C7] uppercase tracking-wider block mb-2">
                  01 — Discovery
                </span>
                <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  We learn about your business, objectives, challenges and project requirements.
                </p>
              </div>
            </div>

            {/* Step 02 */}
            <div className="p-6 rounded-2xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 flex flex-col justify-between gap-4 space-y-1 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all">
              <div>
                <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#AAB7C7] uppercase tracking-wider block mb-2">
                  02 — Proposal
                </span>
                <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  We define the proposed solution, deliverables, scope, timeline and pricing.
                </p>
              </div>
            </div>

            {/* Step 03 */}
            <div className="p-6 rounded-2xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 flex flex-col justify-between gap-4 space-y-1 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all">
              <div>
                <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#AAB7C7] uppercase tracking-wider block mb-2">
                  03 — Design & Development
                </span>
                <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  We design and build the approved solution according to the agreed requirements.
                </p>
              </div>
            </div>

            {/* Step 04 */}
            <div className="p-6 rounded-2xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 flex flex-col justify-between gap-4 space-y-1 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all">
              <div>
                <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#AAB7C7] uppercase tracking-wider block mb-2">
                  04 — Review & Testing
                </span>
                <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  We test the functionality, review the implementation and complete agreed refinements.
                </p>
              </div>
            </div>

            {/* Step 05 */}
            <div className="p-6 rounded-2xl bg-[#F4F6F9] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 flex flex-col justify-between gap-4 space-y-1 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all">
              <div>
                <span className="text-xs font-mono font-bold text-[#35577D] dark:text-[#AAB7C7] uppercase tracking-wider block mb-2">
                  05 — Deployment
                </span>
                <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  We launch and hand over the completed project according to the agreed delivery scope.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Managed Services Cross-Link */}
      <section className="py-14 sm:py-16 lg:py-20 bg-[#EDF1F5] dark:bg-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-4">
          <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
            ONGOING TECHNICAL CARE
          </span>
          <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
            Need ongoing technical support?
          </h2>
          <p className="text-base text-[#526174] dark:text-[#AAB7C7] max-w-2xl leading-relaxed">
            Once your website or platform is launched, AVIO CLOUD can also help manage and maintain your digital systems through our Managed Services offering.
          </p>
          <div className="pt-2">
            <Link
              href="/managed-hosting"
              className="btn-mirage-secondary text-xs uppercase tracking-wider px-7 py-3 gap-2"
            >
              <span>Explore Managed Services</span>
              <ArrowRight className="w-4 h-4 text-current" />
            </Link>
          </div>
        </div>
      </section>

      {/* Design Services Inquiry Modal */}
      <DesignInquiryModal
        isOpen={isInquiryModalOpen}
        onClose={() => setIsInquiryModalOpen(false)}
        initialService={selectedModalService}
      />
    </>
  );
}
