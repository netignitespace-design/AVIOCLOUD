import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import {
  ArrowRight,
  ArrowDown,
  Check,
  AlertCircle,
  Minus,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import { ManagementOnboardingModal } from '../components/ManagementOnboardingModal';
import type { ServicePackage, ServicePackageBillingInterval } from '../portal/types';

interface ComparisonRow {
  feature: string;
  essential: string;
  plus: string;
  enterprise: string;
}

interface ComparisonCategory {
  category: string;
  rows: ComparisonRow[];
}

const COMPARISON_DATA: ComparisonCategory[] = [
  {
    category: 'Hosting & Infrastructure',
    rows: [
      {
        feature: 'NVMe Cloud Server Resource Allocation',
        essential: 'Defined per customer',
        plus: 'Defined per customer',
        enterprise: 'Custom allowance after assessment',
      },
      {
        feature: 'SSL Certificate Provisioning & Renewal',
        essential: 'Included',
        plus: 'Included',
        enterprise: 'Included',
      },
      {
        feature: 'Automated Offsite Backups',
        essential: 'Daily (7-day retention)',
        plus: 'Daily (30-day retention)',
        enterprise: 'Daily & custom retention',
      },
      {
        feature: 'Server Uptime & Health Monitoring',
        essential: '24/7 basic monitoring',
        plus: '24/7 continuous monitoring',
        enterprise: 'Agreed monitoring scope',
      },
    ],
  },
  {
    category: 'Website Care & Maintenance',
    rows: [
      {
        feature: 'CMS & Core Security Patching',
        essential: '—',
        plus: 'Included',
        enterprise: 'Included for agreed systems',
      },
      {
        feature: 'Routine Software & Plugin Upkeep',
        essential: '—',
        plus: 'Included',
        enterprise: 'Included for agreed systems',
      },
      {
        feature: 'Content & Copy Assistance',
        essential: '—',
        plus: 'Fair-use policy included',
        enterprise: 'Within agreed scope',
      },
      {
        feature: 'Major Redesigns & New Features',
        essential: 'Separately quoted',
        plus: 'Separately quoted',
        enterprise: 'Subject to assessment',
      },
    ],
  },
  {
    category: 'System & Application Management',
    rows: [
      {
        feature: 'Custom Platform & Dashboard Support',
        essential: '—',
        plus: '—',
        enterprise: 'Included for agreed systems',
      },
      {
        feature: 'Database Health & Maintenance',
        essential: '—',
        plus: '—',
        enterprise: 'Included for agreed systems',
      },
      {
        feature: 'Performance Tuning & Optimization',
        essential: '—',
        plus: 'Basic optimization',
        enterprise: 'Agreed engineering scope',
      },
      {
        feature: 'API & Integration Health Checks',
        essential: '—',
        plus: '—',
        enterprise: 'Included for agreed systems',
      },
    ],
  },
  {
    category: 'Monitoring & Proactive Upkeep',
    rows: [
      {
        feature: 'Continuous Health Checks',
        essential: 'Hosting-related',
        plus: 'Website-related',
        enterprise: 'Agreed system scope',
      },
      {
        feature: 'Proactive Issue Resolution',
        essential: 'Hosting-related',
        plus: 'Website-related',
        enterprise: 'Agreed system scope',
      },
      {
        feature: 'Security Audits & Vulnerability Checks',
        essential: 'Periodic',
        plus: 'Ongoing',
        enterprise: 'Agreed frequency',
      },
      {
        feature: 'Automated Failover & Disaster Recovery',
        essential: '—',
        plus: 'Standard restore',
        enterprise: 'Dedicated DR strategy',
      },
    ],
  },
  {
    category: 'Technical Support & SLAs',
    rows: [
      {
        feature: 'Priority Email & WhatsApp Channel',
        essential: 'Standard email',
        plus: 'Priority email & WhatsApp',
        enterprise: 'Dedicated operations channel',
      },
      {
        feature: 'Emergency Technical Escalation',
        essential: '—',
        plus: 'Standard priority',
        enterprise: 'Dedicated operations channel',
      },
      {
        feature: 'Guaranteed SLA & Response Targets',
        essential: 'Standard support scope',
        plus: 'Priority response',
        enterprise: 'Defined in service agreement',
      },
      {
        feature: 'Dedicated Technical Account Operations',
        essential: '—',
        plus: '—',
        enterprise: 'Dedicated manager',
      },
    ],
  },
  {
    category: 'Scope & Additional Development',
    rows: [
      {
        feature: 'Scope Boundary Enforcement',
        essential: 'Strict infrastructure scope',
        plus: 'Fair-use website care',
        enterprise: 'Agreed management scope',
      },
      {
        feature: 'Out-of-Scope Feature Requests',
        essential: 'Separately quoted',
        plus: 'Separately quoted',
        enterprise: 'Separately quoted',
      },
      {
        feature: 'Technical Onboarding Assessment',
        essential: 'Standard onboarding',
        plus: 'Standard onboarding',
        enterprise: 'Technical assessment required',
      },
      {
        feature: 'Third-Party Software Compatibility',
        essential: 'Standard web stack',
        plus: 'Supported CMS stack',
        enterprise: 'Assessed per environment',
      },
      {
        feature: 'Service & SLA Documentation',
        essential: 'Standard hosting terms',
        plus: 'Service agreement',
        enterprise: 'Custom SLA contract',
      },
    ],
  },
];

function formatPriceCents(cents: number): string {
  const hasCents = cents % 100 !== 0;
  return `R${(cents / 100).toLocaleString('en-ZA', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  })}`;
}

function getIntervalUnit(interval: ServicePackageBillingInterval): string {
  if (interval === 'annual') return '/year';
  if (interval === 'once_off') return 'once-off';
  return '/month';
}

function getIntervalHeading(interval: ServicePackageBillingInterval): string {
  if (interval === 'annual') return 'Annual Management Fee';
  if (interval === 'once_off') return 'Once-Off Engagement Fee';
  return 'Monthly Management Fee';
}

function getCategoryEyebrow(pkg: ServicePackage): string {
  if (pkg.id === 'hosting-essential') return 'Infrastructure & Hosting';
  if (pkg.id === 'hosting-plus' || pkg.category === 'care') return 'Website Care & Upkeep';
  if (pkg.id === 'hosting-enterprise') return 'Dedicated Technical Management';
  if (pkg.category === 'design') return 'Design & Digital Experience';
  if (pkg.category === 'custom') return 'Custom Cloud Engineering';
  return 'Managed Cloud Service';
}

export function ManagedHostingPage() {
  const { getSearchParam } = useRouter();
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [selectedModalService, setSelectedModalService] = useState<string>('hosting-essential');
  const [isExpandedTable, setIsExpandedTable] = useState(false);

  // Authoritative package catalogue loaded from PostgreSQL via GET /api/services/packages
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [isLoadingPackages, setIsLoadingPackages] = useState(true);
  const [packagesError, setPackagesError] = useState<string | null>(null);

  const loadPackages = useCallback(async () => {
    try {
      setIsLoadingPackages(true);
      setPackagesError(null);
      const res = await fetch('/api/services/packages');
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success || !Array.isArray(data.packages)) {
        throw new Error(data.error || 'Unable to load current service packages.');
      }

      const activeSorted = (data.packages as ServicePackage[])
        .filter((pkg) => pkg.isActive !== false)
        .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));

      setPackages(activeSorted);
    } catch (err: any) {
      setPackages([]);
      setPackagesError(err?.message || 'Unable to load live service packages.');
    } finally {
      setIsLoadingPackages(false);
    }
  }, []);

  useEffect(() => {
    loadPackages();
  }, [loadPackages]);

  const packagesById = useMemo(() => {
    const map = new Map<string, ServicePackage>();
    for (const pkg of packages) {
      map.set(pkg.id, pkg);
    }
    return map;
  }, [packages]);

  const visibleComparisonCategories = useMemo(() => {
    if (isExpandedTable) return COMPARISON_DATA;

    let rowCount = 0;
    const result: typeof COMPARISON_DATA = [];

    for (const catGroup of COMPARISON_DATA) {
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

  const handleOpenOnboarding = (serviceIdOrName: string) => {
    setSelectedModalService(serviceIdOrName);
    setIsOnboardingModalOpen(true);
  };

  useEffect(() => {
    const serviceParam = getSearchParam('service');
    if (serviceParam === 'managed-hosting') {
      handleOpenOnboarding('hosting-essential');
    } else if (serviceParam === 'website-care') {
      handleOpenOnboarding('hosting-plus');
    } else if (
      serviceParam === 'systems-management' ||
      serviceParam === 'existing-system'
    ) {
      handleOpenOnboarding('hosting-enterprise');
    } else if (serviceParam) {
      handleOpenOnboarding(serviceParam);
    } else if (getSearchParam('onboarding') === 'true') {
      handleOpenOnboarding('Not sure — help me choose');
    }
  }, []);

  const handleScrollToPlans = (e: React.MouseEvent) => {
    e.preventDefault();
    const element = document.getElementById('plans');
    if (element) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      element.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    }
  };

  const renderCellValue = (val: string) => {
    if (val === 'Included') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>Included</span>
        </span>
      );
    }
    if (val === '—') {
      return (
        <span className="inline-flex items-center text-xs text-[#526174]/60 dark:text-[#7F91A8]/50">
          <Minus className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (val.includes('Separately quoted')) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-500/10 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/20">
          Separately quoted
        </span>
      );
    }
    return <span className="text-xs text-[#172438] dark:text-[#F1F4F8] font-medium">{val}</span>;
  };

  const essentialPkg = packagesById.get('hosting-essential');
  const plusPkg = packagesById.get('hosting-plus');
  const enterprisePkg = packagesById.get('hosting-enterprise');

  const formatHeaderPrice = (pkg: ServicePackage | undefined) => {
    if (isLoadingPackages) return 'Loading...';
    if (!pkg) return 'Currently unavailable';
    const unit =
      pkg.billingInterval === 'annual'
        ? '/yr'
        : pkg.billingInterval === 'once_off'
          ? ' once-off'
          : '/mo';
    return `${formatPriceCents(pkg.subtotalCents)}${unit} ex VAT`;
  };

  return (
    <>
      <SEOHead
        title="Website & Systems Management | AVIO CLOUD"
        description="Transparent managed hosting, ongoing website care, and dedicated systems management plans tailored to keep your business platforms reliable, secure, and supported."
        path="/managed-hosting"
      />

      {/* Section 1: Hero */}
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 relative overflow-hidden">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#35577D]/12 dark:bg-[#35577D]/20 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
              ONGOING CARE & TECHNICAL SUPPORT
            </span>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-[1.08] text-balance">
              Keep your digital tools running smoothly.
            </h1>

            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed max-w-2xl text-balance">
              From website hosting and ongoing upkeep to support for dashboards and custom systems, get the right level of care for your setup.
            </p>

            <div className="pt-2">
              <a
                href="#plans"
                onClick={handleScrollToPlans}
                className="btn-mirage-primary text-xs uppercase tracking-wider gap-2 px-8 py-3.5"
              >
                <span>Explore management plans</span>
                <ArrowDown className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Live Management Plans */}
      <section
        id="plans"
        className="py-16 sm:py-24 lg:py-28 bg-[#FFFFFF] dark:bg-[#101827] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 scroll-mt-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-12 sm:mb-16">
            <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight mb-5 text-[#172438] dark:text-[#F1F4F8]">
              Simple, transparent pricing.
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
              Choose the plan that fits your needs. Live pricing with clear VAT transparency and no hidden automatic card debits.
            </p>
          </div>

          {isLoadingPackages ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="p-8 sm:p-9 rounded-3xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/60 animate-pulse space-y-6"
                >
                  <div className="space-y-2">
                    <div className="h-3 w-32 bg-[#D6DEE8] dark:bg-[#526984]/40 rounded" />
                    <div className="h-7 w-48 bg-[#D6DEE8] dark:bg-[#526984]/40 rounded" />
                    <div className="h-12 w-full bg-[#D6DEE8]/70 dark:bg-[#526984]/30 rounded" />
                  </div>
                  <div className="h-16 border-y border-[#D6DEE8] dark:border-[#526984]/30" />
                  <div className="space-y-3">
                    <div className="h-3 w-4/5 bg-[#D6DEE8] dark:bg-[#526984]/30 rounded" />
                    <div className="h-3 w-3/4 bg-[#D6DEE8] dark:bg-[#526984]/30 rounded" />
                    <div className="h-3 w-5/6 bg-[#D6DEE8] dark:bg-[#526984]/30 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : packagesError ? (
            <div className="max-w-xl mx-auto p-6 rounded-3xl border border-red-500/30 bg-red-500/5 text-center space-y-4">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#172438] dark:text-[#F1F4F8]">
                  Unable to load service pricing
                </h3>
                <p className="text-xs text-[#526174] dark:text-[#AAB7C7]">{packagesError}</p>
              </div>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={loadPackages}
                  className="btn-mirage-secondary text-xs gap-2 px-5 py-2.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenOnboarding('Not sure — help me choose')}
                  className="btn-mirage-primary text-xs gap-2 px-5 py-2.5 cursor-pointer"
                >
                  <span>Request Custom Quote</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : packages.length === 0 ? (
            <div className="max-w-xl mx-auto p-8 rounded-3xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/60 text-center space-y-4">
              <h3 className="text-lg font-bold text-[#172438] dark:text-[#F1F4F8]">
                No public packages are currently open for self-checkout
              </h3>
              <p className="text-sm text-[#526174] dark:text-[#AAB7C7]">
                Tell us about your website or cloud platform requirements and our engineering team will prepare a tailored plan.
              </p>
              <button
                type="button"
                onClick={() => handleOpenOnboarding('Not sure — help me choose')}
                className="btn-mirage-primary text-xs gap-2 px-6 py-3 cursor-pointer"
              >
                <span>Talk to AVIO CLOUD</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-stretch">
              {packages.map((pkg) => {
                const isFeatured = pkg.id === 'hosting-plus';

                return (
                  <div key={pkg.id} className="flex flex-col h-full">
                    <div className="h-8 mb-2.5 flex items-center" aria-hidden={!isFeatured}>
                      {isFeatured && (
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#FF5A1F] text-[#101827] border border-[#FF5A1F] shadow-xs">
                          Recommended
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex flex-col justify-between h-full p-8 sm:p-9 rounded-3xl transition-all duration-200 ${
                        isFeatured
                          ? 'border-2 border-[#FF5A1F] dark:border-[#FF5A1F] bg-[#FFFFFF] dark:bg-gradient-to-b dark:from-[#1B2A40] dark:to-[#141E30] shadow-xl dark:shadow-[#0C1421]/60 relative ring-1 ring-[#FF5A1F]/30 dark:ring-[#FF5A1F]/40'
                          : 'border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 hover:border-[#FF5A1F] dark:hover:border-[#FF5A1F]/60'
                      }`}
                    >
                      <div>
                        <span className="text-[10px] font-mono font-bold text-[#FF5A1F] dark:text-[#FF5A1F] uppercase tracking-wider mb-1 block">
                          {getCategoryEyebrow(pkg)}
                        </span>
                        <h3 className="text-xl sm:text-2xl font-bold mb-2.5 text-[#172438] dark:text-[#F1F4F8] min-h-[32px] sm:min-h-[64px] flex items-center">
                          {pkg.name}
                        </h3>
                        <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed min-h-[60px] sm:min-h-[72px]">
                          {pkg.description}
                        </p>
                      </div>

                      <div className="py-4 border-y border-[#D6DEE8] dark:border-[#526984]/30 min-h-[96px] flex flex-col justify-center my-6">
                        <span className="text-[11px] text-[#758397] dark:text-[#7F91A8] uppercase tracking-wider font-mono block">
                          {getIntervalHeading(pkg.billingInterval)}
                        </span>
                        <div className="flex items-baseline gap-2 mt-1">
                          <span className="text-3xl font-extrabold text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                            {formatPriceCents(pkg.subtotalCents)}
                          </span>
                          <span className="text-sm text-[#758397] dark:text-[#7F91A8]">
                            {getIntervalUnit(pkg.billingInterval)}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-[#758397] dark:text-[#7F91A8] mt-1 tabular-nums">
                          {pkg.vatRate > 0
                            ? `${formatPriceCents(pkg.totalCents)} incl. ${pkg.vatRate}% VAT`
                            : `${formatPriceCents(pkg.totalCents)} (No VAT charged)`}
                        </span>
                      </div>

                      <div className="flex-1 flex flex-col justify-between">
                        <div>
                          <h4 className="text-xs font-bold text-[#172438] dark:text-[#F1F4F8] uppercase tracking-wider mb-3">
                            Included features & capabilities
                          </h4>
                          <ul className="space-y-3.5">
                            {(pkg.features || []).map((feature, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-3 text-sm text-[#526174] dark:text-[#AAB7C7]"
                              >
                                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                                <span>{feature}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="pt-6 mt-6 border-t border-[#D6DEE8] dark:border-[#526984]/30">
                          <button
                            type="button"
                            onClick={() => handleOpenOnboarding(pkg.id)}
                            className={`${
                              isFeatured ? 'btn-mirage-primary' : 'btn-mirage-secondary'
                            } w-full text-center justify-center cursor-pointer`}
                          >
                            <span>
                              {pkg.id === 'hosting-enterprise'
                                ? 'Get Started'
                                : 'Select Plan'}
                            </span>
                            <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Section 3: Standalone Feature Comparison Matrix */}
      <section className="py-16 sm:py-24 lg:py-28 bg-[#F4F6F9] dark:bg-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-12 sm:mb-16">
            <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
              DETAILED TECHNICAL COMPARISON
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight mt-2 mb-4 text-[#172438] dark:text-[#F1F4F8]">
              Compare our managed services
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
              Explore the features and level of technical support included in each package to find the right level of management for your business.
            </p>
          </div>

          <div className="rounded-3xl border border-[#D6DEE8] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#172438] shadow-lg overflow-hidden relative">
            <div className="overflow-x-auto relative">
              <table className="w-full text-left border-collapse min-w-[768px]">
                <thead>
                  <tr className="border-b border-[#D6DEE8] dark:border-[#526984]/40 bg-[#EDF1F5] dark:bg-[#101827]">
                    <th className="py-4 px-6 text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] w-2/5 sticky left-0 bg-[#EDF1F5] dark:bg-[#101827] z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">
                      Feature & Capability
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] w-1/5 text-center">
                      {essentialPkg?.name || 'Managed Hosting'}
                      <span className="block text-[10px] font-normal font-mono text-[#526174] dark:text-[#7F91A8] tabular-nums mt-0.5">
                        {formatHeaderPrice(essentialPkg)}
                      </span>
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#FF5A1F] dark:text-[#FF5A1F] w-1/5 text-center bg-[#FF5A1F]/10 dark:bg-[#FF5A1F]/20">
                      {plusPkg?.name || 'Website Care'}
                      <span className="block text-[10px] font-normal font-mono text-[#C83B0B] dark:text-[#AAB7C7] tabular-nums mt-0.5">
                        {formatHeaderPrice(plusPkg)}
                      </span>
                    </th>
                    <th className="py-4 px-5 text-xs font-bold uppercase tracking-wider text-[#172438] dark:text-[#F1F4F8] w-1/5 text-center">
                      {enterprisePkg?.name || 'Systems Management'}
                      <span className="block text-[10px] font-normal font-mono text-[#526174] dark:text-[#7F91A8] tabular-nums mt-0.5">
                        {formatHeaderPrice(enterprisePkg)}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D6DEE8] dark:divide-[#526984]/20">
                  {visibleComparisonCategories.map((catGroup) => (
                    <React.Fragment key={catGroup.category}>
                      <tr className="bg-[#F4F6F9]/90 dark:bg-[#1B2A40]/70 border-t border-[#D6DEE8] dark:border-[#526984]/40">
                        <td
                          colSpan={4}
                          className="py-3 px-6 text-xs font-extrabold uppercase tracking-widest text-[#FF5A1F] dark:text-[#FF5A1F] sticky left-0 z-10 bg-[#F4F6F9]/90 dark:bg-[#1B2A40]/70"
                        >
                          {catGroup.category}
                        </td>
                      </tr>
                      {catGroup.rows.map((row) => (
                        <tr
                          key={row.feature}
                          className="hover:bg-[#EDF1F5]/50 dark:hover:bg-[#141E30]/40 transition-colors"
                        >
                          <td className="py-3.5 px-6 text-xs font-medium text-[#172438] dark:text-[#F1F4F8] sticky left-0 bg-[#FFFFFF] dark:bg-[#172438] z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)]">
                            {row.feature}
                          </td>
                          <td className="py-3.5 px-5 text-center text-xs">
                            {renderCellValue(row.essential)}
                          </td>
                          <td className="py-3.5 px-5 text-center text-xs bg-[#FF5A1F]/5 dark:bg-[#FF5A1F]/10">
                            {renderCellValue(row.plus)}
                          </td>
                          <td className="py-3.5 px-5 text-center text-xs">
                            {renderCellValue(row.enterprise)}
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>

              {!isExpandedTable && (
                <div className="absolute bottom-0 left-0 right-0 h-20 bg-gradient-to-b from-transparent via-[#FFFFFF]/80 to-[#FFFFFF] dark:via-[#172438]/80 dark:to-[#172438] pointer-events-none z-20" />
              )}
            </div>

            <div className="p-4 sm:p-5 bg-[#EDF1F5]/80 dark:bg-[#101827]/80 border-t border-[#D6DEE8] dark:border-[#526984]/30 text-xs text-[#526174] dark:text-[#AAB7C7] flex items-start gap-2.5 relative z-30">
              <AlertCircle className="w-4 h-4 text-[#FF5A1F] dark:text-[#FF5A1F] shrink-0 mt-0.5" />
              <span>
                <strong>Service Boundary Note:</strong> All managed service packages operate within defined technical service boundaries. Out-of-scope feature development, complete website redesigns, or un-agreed third-party integrations are quoted transparently prior to work commencement.
              </span>
            </div>
          </div>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => setIsExpandedTable(!isExpandedTable)}
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-wider text-[#FF5A1F] dark:text-[#FF5A1F] hover:text-[#E94B16] transition-colors py-2.5 px-5 cursor-pointer rounded-full border border-[#D6DEE8] dark:border-[#526984]/40 bg-[#FFFFFF] dark:bg-[#172438] shadow-xs group"
              aria-expanded={isExpandedTable}
            >
              <span>{isExpandedTable ? 'Show less' : 'View all features and details'}</span>
              {isExpandedTable ? (
                <ChevronUp className="w-4 h-4 text-current transition-transform duration-200 group-hover:-translate-y-0.5" />
              ) : (
                <ChevronDown className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-y-0.5" />
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Section 4: Commercial Scope & Service Clarity Notes */}
      <section className="py-16 sm:py-20 lg:py-24 bg-[#FFFFFF] dark:bg-[#101827] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
              TRANSPARENT SERVICE GUIDELINES
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-2 mb-4 text-[#172438] dark:text-[#F1F4F8]">
              Commercial & service scope clarity
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
              Clear boundaries ensure reliable service delivery and transparent technical support expectations for every customer.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center font-mono font-bold text-xs">
                01
              </div>
              <h3 className="font-bold text-sm text-[#172438] dark:text-[#F1F4F8]">
                Hosting Resource Allocation
              </h3>
              <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                Managed Hosting resource allocations are configured per customer setup during onboarding to meet specific traffic, memory, and NVMe storage requirements.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center font-mono font-bold text-xs">
                02
              </div>
              <h3 className="font-bold text-sm text-[#172438] dark:text-[#F1F4F8]">
                Fair-Use Website Care
              </h3>
              <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                Website Care covers routine maintenance, security patching, copy adjustments, and text updates under a fair-use policy. Architectural overhauls or new features are quoted separately.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center font-mono font-bold text-xs">
                03
              </div>
              <h3 className="font-bold text-sm text-[#172438] dark:text-[#F1F4F8]">
                Systems Management Technical Assessment
              </h3>
              <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                Systems Management covers existing, mutually agreed systems. Third-party or legacy platforms undergo a technical assessment during onboarding to define custom resource and SLA scope.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center font-mono font-bold text-xs">
                04
              </div>
              <h3 className="font-bold text-sm text-[#172438] dark:text-[#F1F4F8]">
                Continuous Health Monitoring
              </h3>
              <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                Monitoring checks are tuned to your plan's scope—from core server ping and SSL validation on Managed Hosting to full application endpoint checks on Systems Management.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center font-mono font-bold text-xs">
                05
              </div>
              <h3 className="font-bold text-sm text-[#172438] dark:text-[#F1F4F8]">
                Support SLA & Channels
              </h3>
              <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                Technical support escalations follow defined response targets. Website Care and Systems Management tiers include direct priority channels for swift issue resolution.
              </p>
            </div>

            <div className="p-6 rounded-2xl border border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 space-y-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#FF5A1F]/10 text-[#FF5A1F] flex items-center justify-center font-mono font-bold text-xs">
                06
              </div>
              <h3 className="font-bold text-sm text-[#172438] dark:text-[#F1F4F8]">
                Out-of-Scope Quoting
              </h3>
              <p className="text-xs text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                Any feature expansion, custom module creation, or integration request outside your monthly management agreement is scoped and quoted transparently upfront.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Final Call to Action */}
      <section className="py-16 sm:py-20 lg:py-24 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:to-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-4 sm:gap-5">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-tight text-balance">
            Leave the technical upkeep to us.
          </h2>
          <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] max-w-xl leading-relaxed text-balance">
            Tell us what needs managing, and we'll help you work out the next step.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleOpenOnboarding('Not sure — help me choose')}
              className="btn-mirage-primary text-xs uppercase tracking-wider gap-2 px-8 py-3.5"
            >
              <span>Talk to AVIO CLOUD</span>
              <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
            </button>
          </div>
        </div>
      </section>

      {/* 3-Step Management Onboarding Modal Funnel */}
      <ManagementOnboardingModal
        isOpen={isOnboardingModalOpen}
        onClose={() => setIsOnboardingModalOpen(false)}
        initialService={selectedModalService}
      />
    </>
  );
}
