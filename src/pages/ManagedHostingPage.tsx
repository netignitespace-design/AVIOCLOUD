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
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 bg-gradient-to-b from-[#F4F6F9] to-[#FFFFFF] dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#35577D]/12 dark:bg-[#35577D]/20 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            {/* Eyebrow */}
            <span className="text-xs font-mono font-medium text-[#526174] dark:text-[#7F91A8] tracking-wider uppercase">
              ONGOING CARE & TECHNICAL SUPPORT
            </span>

            {/* Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8] leading-[1.08] text-balance">
              Keep your digital tools running smoothly.
            </h1>

            {/* Description */}
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] leading-relaxed max-w-2xl text-balance">
              From website hosting and ongoing upkeep to support for dashboards and custom systems, get the right level of care for your setup.
            </p>

            {/* Primary CTA */}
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

      {/* Section 2: Management Plans */}
      <section
        id="plans"
        className="py-16 sm:py-24 lg:py-28 bg-[#FFFFFF] dark:bg-[#101827] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250 scroll-mt-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight mb-5 text-[#172438] dark:text-[#F1F4F8]">
              Simple, transparent pricing.
            </h2>
            <p className="text-base sm:text-lg text-[#526174] dark:text-[#AAB7C7] mb-8 leading-relaxed">
              Choose the plan that fits your needs. No hidden fees, just straightforward support.
            </p>

            {/* Billing Cycle Toggle Switch */}
            <div className="inline-flex items-center p-1.5 rounded-full bg-[#EDF1F5] dark:bg-[#0C1421] border border-[#D6DEE8] dark:border-[#526984]/40 shadow-xs">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`py-2 px-6 rounded-full text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  billingCycle === 'monthly'
                    ? 'bg-[#35577D] text-[#FFFFFF] dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] dark:text-[#F1F4F8] shadow-sm'
                    : 'text-[#526174] dark:text-[#7F91A8] hover:text-[#172438] dark:hover:text-[#F1F4F8]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`py-2 px-6 rounded-full text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                  billingCycle === 'yearly'
                    ? 'bg-[#35577D] text-[#FFFFFF] dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] dark:text-[#F1F4F8] shadow-sm'
                    : 'text-[#526174] dark:text-[#7F91A8] hover:text-[#172438] dark:hover:text-[#F1F4F8]'
                }`}
              >
                Yearly <span className="text-[10px] opacity-90">(Save 20%)</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[
              {
                title: 'Managed Hosting',
                desc: 'Hosting for a supported website.',
                price: billingCycle === 'yearly' ? 'R160' : 'R200',
                features: ['Hosting management', 'SSL configuration', 'Automated backups', 'Hosting support'],
                action: 'Managed Hosting'
              },
              {
                title: 'Website Care',
                desc: 'Hosting + content assistance.',
                price: billingCycle === 'yearly' ? 'R800' : 'R1,000',
                features: ['All Hosting features', 'Routine maintenance', 'Content assistance', 'Copy/notice updates'],
                action: 'Website Care',
                featured: true
              },
              {
                title: 'Systems Management',
                desc: 'Tailored platform support.',
                price: billingCycle === 'yearly' ? 'R4,000+' : 'R5,000+',
                features: ['Dedicated upkeep', 'Infrastructure review', 'Priority support', 'Health checks'],
                action: 'Systems Management'
              }
            ].map((plan) => (
              <div
                key={plan.title}
                className={`flex flex-col p-8 sm:p-9 rounded-3xl border transition-all duration-200 ${
                  plan.featured
                    ? 'border-[#35577D] dark:border-[#35577D] bg-[#FFFFFF] dark:bg-gradient-to-b dark:from-[#1B2A40] dark:to-[#141E30] shadow-xl dark:shadow-[#0C1421]/60 relative ring-1 ring-[#35577D]/20 dark:ring-[#35577D]/40'
                    : 'border-[#D6DEE8] dark:border-[#526984]/30 bg-[#F4F6F9] dark:bg-[#172438]/80 hover:border-[#35577D] dark:hover:border-[#526984]/60'
                }`}
              >
                {plan.featured && (
                  <div className="inline-flex self-start px-3 py-1 mb-4 rounded-full text-[10px] font-bold uppercase tracking-wider bg-gradient-to-r from-[#172438] to-[#35577D] dark:from-[#141E30] dark:to-[#35577D] text-[#FFFFFF] dark:text-[#F1F4F8] border border-[#35577D]/40 dark:border-[#526984]/50 shadow-xs">
                    Recommended
                  </div>
                )}
                <h3 className="text-xl font-bold mb-2 text-[#172438] dark:text-[#F1F4F8]">{plan.title}</h3>
                <p className="text-sm text-[#526174] dark:text-[#AAB7C7] mb-6 min-h-[40px] leading-relaxed">{plan.desc}</p>
                <div className="text-4xl font-extrabold mb-8 text-[#172438] dark:text-[#F1F4F8] tabular-nums">
                  {plan.price}
                  <span className="text-base font-normal text-[#758397] dark:text-[#7F91A8]">/mo</span>
                </div>
                
                <ul className="space-y-3.5 mb-8 flex-1">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-center gap-3 text-sm text-[#526174] dark:text-[#AAB7C7]">
                      <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => handleOpenOnboarding(plan.action)}
                  className={`${
                    plan.featured ? 'btn-mirage-primary' : 'btn-mirage-secondary'
                  } w-full text-center justify-center cursor-pointer`}
                >
                  <span>Select Plan</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: What We Look After */}
      <section className="py-14 sm:py-16 lg:py-20 bg-[#EDF1F5] dark:bg-[#0C1421] border-b border-[#D6DEE8] dark:border-[#526984]/30 text-[#172438] dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#172438] dark:text-[#F1F4F8]">
              What we look after
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8">
            {/* Area 1: Website Hosting */}
            <div className="p-7 sm:p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 flex flex-col gap-4 shadow-xs">
              <div className="w-10 h-10 rounded-xl bg-[#EDF1F5] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs">
                <Server className="w-5 h-5 text-current" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#172438] dark:text-[#F1F4F8] mb-2">
                  Website Hosting
                </h3>
                <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  Hosting and the essential technical setup needed to keep your supported website accessible.
                </p>
              </div>
            </div>

            {/* Area 2: Website Upkeep */}
            <div className="p-7 sm:p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 flex flex-col gap-4 shadow-xs">
              <div className="w-10 h-10 rounded-xl bg-[#EDF1F5] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs">
                <RefreshCw className="w-5 h-5 text-current" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#172438] dark:text-[#F1F4F8] mb-2">
                  Website Upkeep
                </h3>
                <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  Content assistance and routine maintenance for supported websites, within the agreed service scope.
                </p>
              </div>
            </div>

            {/* Area 3: Dashboards & Custom Systems */}
            <div className="p-7 sm:p-8 rounded-2xl bg-[#FFFFFF] dark:bg-[#172438]/80 border border-[#D6DEE8] dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 flex flex-col gap-4 shadow-xs">
              <div className="w-10 h-10 rounded-xl bg-[#EDF1F5] dark:bg-[#1B2A40] border border-[#D6DEE8] dark:border-[#526984]/40 flex items-center justify-center text-[#172438] dark:text-[#F1F4F8] shadow-2xs">
                <LayoutDashboard className="w-5 h-5 text-current" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#172438] dark:text-[#F1F4F8] mb-2">
                  Dashboards & Custom Systems
                </h3>
                <p className="text-sm text-[#526174] dark:text-[#AAB7C7] leading-relaxed">
                  Ongoing technical care tailored to your platform, its complexity and your business requirements.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Final Call to Action */}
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
