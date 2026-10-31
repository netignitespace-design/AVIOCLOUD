import React, { useState, useEffect } from 'react';
import { useRouter } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { ArrowRight, ArrowDown, Check, Server, RefreshCw, LayoutDashboard } from 'lucide-react';
import { ManagementOnboardingModal } from '../components/ManagementOnboardingModal';

export function ManagedHostingPage() {
  const { getSearchParam } = useRouter();
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [selectedModalService, setSelectedModalService] = useState<string>('Managed Hosting');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');

  const handleOpenOnboarding = (serviceName: string) => {
    setSelectedModalService(serviceName);
    setIsOnboardingModalOpen(true);
  };

  useEffect(() => {
    const serviceParam = getSearchParam('service');
    if (serviceParam === 'managed-hosting') {
      handleOpenOnboarding('Managed Hosting');
    } else if (serviceParam === 'website-care') {
      handleOpenOnboarding('Website Care');
    } else if (serviceParam === 'systems-management' || serviceParam === 'existing-system') {
      handleOpenOnboarding('Systems Management');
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

  return (
    <>
      <SEOHead
        title="Website & Systems Management | AVIO CLOUD"
        description="Keep your digital tools running smoothly. Managed hosting at R200/month, website care at R1,000/month, and tailored systems management at R5,000/month."
        path="/managed-hosting"
      />

      {/* Section 1: Hero */}
      <section className="pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#090909] dark:to-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            {/* Eyebrow */}
            <span className="text-xs font-mono font-medium text-[#666666] dark:text-[#A3A3A3] tracking-wider uppercase">
              ONGOING CARE & TECHNICAL SUPPORT
            </span>

            {/* Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-[1.1] text-balance">
              Keep your digital tools running smoothly.
            </h1>

            {/* Description */}
            <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-2xl text-balance">
              From website hosting and ongoing upkeep to support for dashboards and custom systems, get the right level of care for your setup.
            </p>

            {/* Primary CTA */}
            <div className="pt-1">
              <a
                href="#plans"
                onClick={handleScrollToPlans}
                className="group inline-flex items-center gap-2 px-7 py-3.5 sm:py-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-all shadow-sm"
              >
                <span>Explore management plans</span>
                <ArrowDown className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-y-0.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: What We Look After */}
      <section className="py-14 sm:py-16 lg:py-20 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              What we look after
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {/* Area 1: Website Hosting */}
            <div className="p-7 sm:p-8 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200 flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] shadow-2xs">
                <Server className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                  Website Hosting
                </h3>
                <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  Hosting and the essential technical setup needed to keep your supported website accessible.
                </p>
              </div>
            </div>

            {/* Area 2: Website Upkeep */}
            <div className="p-7 sm:p-8 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200 flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] shadow-2xs">
                <RefreshCw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                  Website Upkeep
                </h3>
                <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  Content assistance and routine maintenance for supported websites, within the agreed service scope.
                </p>
              </div>
            </div>

            {/* Area 3: Dashboards & Custom Systems */}
            <div className="p-7 sm:p-8 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200 flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] shadow-2xs">
                <LayoutDashboard className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                  Dashboards & Custom Systems
                </h3>
                <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                  Ongoing technical care tailored to your platform, its complexity and your business requirements.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Management Plans */}
      <section
        id="plans"
        className="py-16 sm:py-20 lg:py-24 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250 scroll-mt-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12 sm:mb-14">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#666666] dark:text-[#A3A3A3] block mb-2">
              Management Plans
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] mb-3">
              Choose your level of support.
            </h2>
            <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] leading-relaxed text-balance">
              Straightforward website care or tailored support for more complex systems.
            </p>
          </div>

          {/* Billing Cycle Toggle */}
          <div className="flex justify-center items-center mb-10 sm:mb-12">
            <div
              role="radiogroup"
              aria-label="Billing cycle"
              className="inline-flex items-center p-1.5 rounded-2xl bg-[#F4F4F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A] shadow-xs"
            >
              <button
                type="button"
                role="radio"
                aria-checked={billingCycle === 'monthly'}
                onClick={() => setBillingCycle('monthly')}
                className={`py-2 px-4 sm:px-5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-200 cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-[#FFFFFF] dark:bg-[#27272A] text-[#171717] dark:text-[#F5F5F5] shadow-xs'
                    : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={billingCycle === 'yearly'}
                onClick={() => setBillingCycle('yearly')}
                className={`py-2 px-4 sm:px-5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-200 flex items-center gap-2 cursor-pointer ${
                  billingCycle === 'yearly'
                    ? 'bg-[#FFFFFF] dark:bg-[#27272A] text-[#171717] dark:text-[#F5F5F5] shadow-xs'
                    : 'text-[#71717A] dark:text-[#A1A1AA] hover:text-[#171717] dark:hover:text-[#F5F5F5]'
                }`}
              >
                <span>Yearly</span>
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 dark:bg-emerald-500/20 px-2 py-0.5 rounded-md">
                  Save 20%
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8 items-stretch">
            {/* Plan 1: Managed Hosting */}
            <div className="flex flex-col justify-between p-7 sm:p-8 rounded-3xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200 shadow-xs">
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                    Managed Hosting
                  </h3>
                  <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed min-h-[40px]">
                    Managed hosting for a supported website.
                  </p>
                </div>

                <div className="py-4 border-y border-[#E2E2E2] dark:border-[#303030] min-h-[96px] flex flex-col justify-center">
                  <span className="text-xs text-[#858585] dark:text-[#737373] uppercase tracking-wider font-mono block">
                    {billingCycle === 'yearly' ? 'Effective Monthly Rate' : 'Monthly Rate'}
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="text-3xl sm:text-4xl font-extrabold text-[#171717] dark:text-[#F5F5F5] tabular-nums">
                      {billingCycle === 'yearly' ? 'R160' : 'R200'}
                    </span>
                    <span className="text-sm text-[#858585] dark:text-[#737373]">
                      / month
                    </span>
                  </div>
                  {billingCycle === 'yearly' && (
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 block mt-1">
                      Billed annually at R1,920 / yr (Save R480)
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] block mb-3">
                    Plan Inclusions:
                  </span>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Website environment management</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>SSL configuration and technical setup</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Automated backup arrangements</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Hosting technical support</span>
                    </li>
                  </ul>
                  <p className="text-[11px] text-[#858585] dark:text-[#737373] mt-4 pt-3 border-t border-[#E2E2E2] dark:border-[#303030] leading-relaxed">
                    Ideal for businesses that need dependable hosting for a supported site without an ongoing content-assistance arrangement.
                  </p>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-[#E2E2E2] dark:border-[#303030]">
                <button
                  type="button"
                  onClick={() => handleOpenOnboarding('Managed Hosting')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#F5F5F5] dark:text-[#090909] transition-colors shadow-sm cursor-pointer"
                >
                  <span>Enquire about hosting</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </button>
              </div>
            </div>

            {/* Plan 2: Website Care */}
            <div className="flex flex-col justify-between p-7 sm:p-8 rounded-3xl bg-[#FFFFFF] dark:bg-[#141414] border-2 border-[#171717] dark:border-[#F5F5F5] transition-all duration-200 shadow-sm relative">
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                    Website Care
                  </h3>
                  <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed min-h-[40px]">
                    Managed hosting with content assistance and agreed routine upkeep.
                  </p>
                </div>

                <div className="py-4 border-y border-[#E2E2E2] dark:border-[#303030] min-h-[96px] flex flex-col justify-center">
                  <span className="text-xs text-[#858585] dark:text-[#737373] uppercase tracking-wider font-mono block">
                    {billingCycle === 'yearly' ? 'Effective Monthly Rate' : 'Monthly Rate'}
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="text-3xl sm:text-4xl font-extrabold text-[#171717] dark:text-[#F5F5F5] tabular-nums">
                      {billingCycle === 'yearly' ? 'R800' : 'R1,000'}
                    </span>
                    <span className="text-sm text-[#858585] dark:text-[#737373]">
                      / month
                    </span>
                  </div>
                  {billingCycle === 'yearly' && (
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 block mt-1">
                      Billed annually at R9,600 / yr (Save R2,400)
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] block mb-3">
                    All Managed Hosting Features, Plus:
                  </span>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Agreed routine website maintenance</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Content assistance and text updates</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Marketing copy and notice adjustments</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Defined monthly assistance boundaries</span>
                    </li>
                  </ul>
                  <p className="text-[11px] text-[#858585] dark:text-[#737373] mt-4 pt-3 border-t border-[#E2E2E2] dark:border-[#303030] leading-relaxed">
                    For businesses needing hosting plus a defined level of ongoing assistance with content; excludes full redesigns or bespoke development.
                  </p>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-[#E2E2E2] dark:border-[#303030]">
                <button
                  type="button"
                  onClick={() => handleOpenOnboarding('Website Care')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#F5F5F5] dark:text-[#090909] transition-colors shadow-sm cursor-pointer"
                >
                  <span>Choose Website Care</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </button>
              </div>
            </div>

            {/* Plan 3: Systems Management */}
            <div className="flex flex-col justify-between p-7 sm:p-8 rounded-3xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200 shadow-xs">
              <div className="flex flex-col gap-6">
                <div>
                  <h3 className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                    Systems Management
                  </h3>
                  <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed min-h-[40px]">
                    Tailored ongoing management for dashboards and custom business systems, based on the required scope.
                  </p>
                </div>

                <div className="py-4 border-y border-[#E2E2E2] dark:border-[#303030] min-h-[96px] flex flex-col justify-center">
                  <span className="text-xs text-[#858585] dark:text-[#737373] uppercase tracking-wider font-mono block">
                    {billingCycle === 'yearly' ? 'Starting Effective Monthly' : 'Starting Monthly Rate'}
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-1">
                    <span className="text-3xl sm:text-4xl font-extrabold text-[#171717] dark:text-[#F5F5F5] tabular-nums">
                      {billingCycle === 'yearly' ? 'R4,000' : 'R5,000'}
                    </span>
                    <span className="text-sm text-[#858585] dark:text-[#737373]">
                      / month
                    </span>
                  </div>
                  {billingCycle === 'yearly' && (
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 block mt-1">
                      Billed annually from R48,000 / yr (Save R12,000)
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] block mb-3">
                    Management Scope:
                  </span>
                  <ul className="space-y-2.5 text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Dedicated platform and dashboard upkeep</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Infrastructure and dependency reviews</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Priority support under agreed scope</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>Periodic operational health checks</span>
                    </li>
                  </ul>
                  <p className="text-[11px] text-[#858585] dark:text-[#737373] mt-4 pt-3 border-t border-[#E2E2E2] dark:border-[#303030] leading-relaxed">
                    Pricing is quoted based on complexity and scope. Major revisions and new feature development are quoted separately.
                  </p>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-[#E2E2E2] dark:border-[#303030]">
                <button
                  type="button"
                  onClick={() => handleOpenOnboarding('Systems Management')}
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-xs font-bold uppercase tracking-wider text-[#F5F5F5] dark:text-[#090909] transition-colors shadow-sm cursor-pointer"
                >
                  <span>Discuss your system</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Existing Websites & Systems */}
      <section className="py-14 sm:py-16 lg:py-20 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-7 sm:p-10 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-2xs">
            <div className="flex flex-col gap-2 max-w-xl">
              <h2 className="text-xl sm:text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
                Already have a website or system?
              </h2>
              <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                We can review your existing setup and discuss the right management arrangement. Suitability and scope depend on your current technology, code quality, and access.
              </p>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={() => handleOpenOnboarding('Systems Management')}
                className="group inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-colors shadow-sm whitespace-nowrap cursor-pointer"
              >
                <span>Discuss your setup</span>
                <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Final Call to Action */}
      <section className="py-16 sm:py-20 lg:py-24 bg-[#FAFAFA] dark:bg-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-4 sm:gap-5">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-tight text-balance">
            Leave the technical upkeep to us.
          </h2>
          <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Tell us what needs managing, and we'll help you work out the next step.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleOpenOnboarding('Not sure — help me choose')}
              className="group inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] focus:ring-offset-2 cursor-pointer"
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
