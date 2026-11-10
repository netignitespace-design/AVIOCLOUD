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
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#090909] dark:to-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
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


      {/* Section 3: Management Plans */}
      <section
        id="plans"
        className="py-16 sm:py-24 lg:py-32 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250 scroll-mt-24"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center mb-16">
            <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight mb-6">
              Simple, transparent pricing.
            </h2>
            <p className="text-lg text-[#666666] dark:text-[#A3A3A3] mb-10">
              Choose the plan that fits your needs. No hidden fees, just straightforward support.
            </p>

            {/* Billing Cycle Toggle */}
            <div className="inline-flex items-center p-1 rounded-full bg-[#F4F4F5] dark:bg-[#18181B] border border-[#E4E4E7] dark:border-[#27272A]">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`py-2 px-6 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${
                  billingCycle === 'monthly'
                    ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#F5F5F5] dark:text-[#090909]'
                    : 'text-[#71717A]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`py-2 px-6 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${
                  billingCycle === 'yearly'
                    ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#F5F5F5] dark:text-[#090909]'
                    : 'text-[#71717A]'
                }`}
              >
                Yearly <span className="text-[10px] opacity-70">(Save 20%)</span>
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
                className={`flex flex-col p-8 rounded-3xl border transition-all ${
                  plan.featured
                    ? 'border-[#171717] dark:border-[#F5F5F5] bg-[#FAFAFA] dark:bg-[#141414]'
                    : 'border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#090909]'
                }`}
              >
                <h3 className="text-xl font-bold mb-2">{plan.title}</h3>
                <p className="text-sm text-[#666666] dark:text-[#A3A3A3] mb-6 min-h-[40px]">{plan.desc}</p>
                <div className="text-4xl font-extrabold mb-8">{plan.price}<span className="text-base font-normal text-[#666666] dark:text-[#A3A3A3]">/mo</span></div>
                
                <ul className="space-y-4 mb-8 flex-1">
                  {plan.features.map(f => (
                    <li key={f} className="flex items-center gap-3 text-sm">
                      <Check className="w-4 h-4 text-emerald-500" />
                      {f}
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={() => handleOpenOnboarding(plan.action)}
                  className={`w-full py-3 px-6 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                    plan.featured
                      ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#F5F5F5] dark:text-[#090909]'
                      : 'border border-[#171717] dark:border-[#F5F5F5]'
                  }`}
                >
                  Select Plan
                </button>
              </div>
            ))}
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
