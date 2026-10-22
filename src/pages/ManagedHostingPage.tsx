import React from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { CONFIRMED_PRICING } from '../data/pricing';
import { ArrowRight, Check, ArrowUpRight } from 'lucide-react';

export function ManagedHostingPage() {
  const essentialPlan = CONFIRMED_PRICING.find(p => p.id === 'hosting-essential');
  const plusPlan = CONFIRMED_PRICING.find(p => p.id === 'hosting-plus');
  const enterprisePlan = CONFIRMED_PRICING.find(p => p.id === 'hosting-enterprise');

  const essentialPrice = essentialPlan ? essentialPlan.startingPrice.replace(/[^0-9]/g, '') : '200';
  const plusPrice = plusPlan ? plusPlan.startingPrice.replace(/[^0-9]/g, '') : '500';
  const enterprisePrice = enterprisePlan ? enterprisePlan.startingPrice.replace(/[^0-9,]/g, '') : '2,000';

  return (
    <>
      <SEOHead
        title="Managed Hosting & Environment Maintenance | AVIO CLOUD"
        description="Managed website hosting for South African businesses from R200/month. Essential, Plus, and Enterprise plans with transparent inclusions and active oversight."
        path="/managed-hosting"
      />

      {/* Section 1: Hero — Centralized Clean Modern Hero */}
      <section className="pt-16 pb-20 lg:pt-24 lg:pb-32 bg-[#F8F9FA] dark:bg-[#0A0A0A] border-b border-[#E5E5E5] dark:border-[#262626] text-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-6 max-w-3xl mx-auto">
            {/* Tag Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFFFF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs font-semibold text-[#525252] dark:text-[#8E8E8E] w-fit mx-auto shadow-xs">
              <span className="text-[#0A0A0A] dark:text-[#FFFFFF] font-bold">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#A3A3A3] dark:text-[#404040]">·</span>
              <span>Management</span>
            </div>

            {/* Centralized Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-[1.1] text-balance text-center">
              Managed Hosting
            </h1>

            {/* Centralized Supporting Copy */}
            <p className="text-lg sm:text-xl text-[#525252] dark:text-[#A3A3A3] leading-relaxed max-w-2xl text-center text-balance">
              We provide managed hosting plans for suitable websites. We take care of technical environment management, routine maintenance, and optional content support so your online presence stays dependable.
            </p>

            {/* Centralized CTA Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <a
                href="#plans"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-xs tracking-wider uppercase transition-all shadow-sm"
              >
                <span>Compare Plans</span>
                <ArrowRight className="w-4 h-4 text-[#FFFFFF] dark:text-[#0A0A0A]" />
              </a>
              <Link
                href="/contact?service=hosting-essential"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#FFFFFF] dark:bg-[#141414] hover:bg-[#F5F5F5] dark:hover:bg-[#212121] text-[#0A0A0A] dark:text-[#FFFFFF] font-semibold text-xs tracking-wider uppercase border border-[#E5E5E5] dark:border-[#262626] transition-colors shadow-xs"
              >
                <span>Enquire Directly</span>
                <ArrowUpRight className="w-4 h-4 text-[#525252] dark:text-[#A3A3A3]" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Hosting Plans — Centered Header & 3-Plan Clean Responsive Comparison */}
      <section id="plans" className="py-20 lg:py-28 bg-gradient-to-b from-transparent via-[#F8FAFC]/50 to-transparent dark:via-[#0D0D12]/40 border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-16">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">Hosting Plans</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#FFFFFF]">
              Transparent monthly plans.
            </h2>
            <p className="text-base sm:text-lg text-[#475569] dark:text-[#A1A1AA] leading-relaxed text-balance">
              Choose the level of management your business requires. Clear pricing with confirmed inclusions.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* 1. Essential Plan */}
            <div className="flex flex-col justify-between p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-md">
              <div>
                <div className="flex items-center justify-between gap-4 mb-2">
                  <h3 className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">Essential</h3>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA] px-2.5 py-1 rounded bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1]">
                    Hosting
                  </span>
                </div>
                <p className="text-sm text-[#475569] dark:text-[#A1A1AA] mb-6">
                  For businesses that need managed website hosting and environment maintenance.
                </p>

                <div className="mb-6 pb-6 border-b border-[#E2E8F0] dark:border-white/[0.08]">
                  <span className="text-xs text-[#64748B] dark:text-[#A1A1AA] uppercase tracking-wider font-mono block">Monthly Rate</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-4xl font-extrabold text-[#0F172A] dark:text-[#FFFFFF] tabular-nums">R{essentialPrice}</span>
                    <span className="text-sm text-[#64748B] dark:text-[#A1A1AA]">/month</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF]">Verified Inclusions:</span>
                  <ul className="space-y-3 text-xs sm:text-sm text-[#475569] dark:text-[#D4D4D8]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Website environment management & routine maintenance</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>SSL configuration where supported</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Agreed automated backup arrangements</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Basic technical support for hosting-related enquiries</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <Link
                  href="/contact?service=hosting-essential"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#0F172A] dark:bg-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#0F172A] transition-colors shadow-sm"
                >
                  <span>Choose Essential</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </Link>
              </div>
            </div>

            {/* 2. Plus Plan */}
            <div className="flex flex-col justify-between p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#1A1A22] dark:via-[#15151B] dark:to-[#111116] border-2 border-[#0F172A] dark:border-[#FFFFFF] relative shadow-lg">
              <div className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-[#0F172A] dark:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#0F172A] text-[10px] font-bold uppercase tracking-wider shadow-xs">
                Hosting + Content
              </div>
              <div>
                <div className="flex items-center justify-between gap-4 mb-2">
                  <h3 className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">Plus</h3>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-1 rounded bg-white dark:bg-[#22222C] border border-[#0F172A] dark:border-[#FFFFFF]">
                    Enhanced
                  </span>
                </div>
                <p className="text-sm text-[#475569] dark:text-[#A1A1AA] mb-6">
                  For businesses that need hosting alongside agreed-scope content and copy support.
                </p>

                <div className="mb-6 pb-6 border-b border-[#E2E8F0] dark:border-white/[0.08]">
                  <span className="text-xs text-[#64748B] dark:text-[#A1A1AA] uppercase tracking-wider font-mono block">Monthly Rate</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-4xl font-extrabold text-[#0F172A] dark:text-[#FFFFFF] tabular-nums">R{plusPrice}</span>
                    <span className="text-sm text-[#64748B] dark:text-[#A1A1AA]">/month</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF]">All Essential Features, Plus:</span>
                  <ul className="space-y-3 text-xs sm:text-sm text-[#475569] dark:text-[#D4D4D8]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Website text and content updates (agreed monthly scope)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Marketing copy and promotional content assistance</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Social media caption drafting assistance</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span className="text-xs text-[#64748B] dark:text-[#A1A1AA]">Scoped content support; not unlimited account management</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <Link
                  href="/contact?service=hosting-plus"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#0F172A] dark:bg-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#0F172A] transition-colors shadow-sm"
                >
                  <span>Choose Plus</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </Link>
              </div>
            </div>

            {/* 3. Enterprise Plan */}
            <div className="flex flex-col justify-between p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] relative shadow-sm hover:shadow-md">
              <div className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-[#475569] dark:bg-[#272732] text-[#FFFFFF] text-[10px] font-bold uppercase tracking-wider shadow-xs">
                Enterprise
              </div>
              <div>
                <div className="flex items-center justify-between gap-4 mb-2">
                  <h3 className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF]">Enterprise</h3>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF] px-2.5 py-1 rounded bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1]">
                    High-Touch
                  </span>
                </div>
                <p className="text-sm text-[#475569] dark:text-[#A1A1AA] mb-6">
                  For businesses with more complex digital management, monitoring, and oversight needs.
                </p>

                <div className="mb-6 pb-6 border-b border-[#E2E8F0] dark:border-white/[0.08]">
                  <span className="text-xs text-[#64748B] dark:text-[#A1A1AA] uppercase tracking-wider font-mono block">Monthly Rate</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-4xl font-extrabold text-[#0F172A] dark:text-[#FFFFFF] tabular-nums">R{enterprisePrice}</span>
                    <span className="text-sm text-[#64748B] dark:text-[#A1A1AA]">/month</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF]">Enterprise Management Scope:</span>
                  <ul className="space-y-3 text-xs sm:text-sm text-[#475569] dark:text-[#D4D4D8]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Comprehensive website environment management & monitoring</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Priority support coordination under an agreed scope</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Expanded monthly website content and copywriting updates</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Scheduled performance, dependency, and security reviews</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>Monthly maintenance and operational activity reports</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0F172A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span className="text-xs text-[#64748B] dark:text-[#A1A1AA]">Higher-touch service under an agreed scope</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <Link
                  href="/contact?service=hosting-enterprise"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#0F172A] dark:bg-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] dark:text-[#0F172A] transition-colors shadow-sm"
                >
                  <span>Discuss Enterprise</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Already Have a Website? — Centered Banner */}
      <section className="py-20 lg:py-28 border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-8 sm:p-12 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] flex flex-col md:flex-row items-start md:items-center justify-between gap-8 shadow-sm">
            <div className="flex flex-col gap-3 max-w-xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">Existing Websites</span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] dark:text-[#FFFFFF]">
                Already have a website?
              </h2>
              <p className="text-sm sm:text-base text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Existing websites may be eligible for hosting with AVIO CLOUD after an initial technical and compatibility assessment. We evaluate your current stack, dependencies, and configuration before confirming transfer feasibility.
              </p>
            </div>

            <div className="shrink-0">
              <Link
                href="/contact?service=website-migration"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#0F172A] dark:bg-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] text-[#FFFFFF] dark:text-[#0F172A] font-bold text-xs uppercase tracking-wider transition-colors shadow-sm whitespace-nowrap"
              >
                <span>Discuss Migration</span>
                <ArrowRight className="w-4 h-4 text-current" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Final CTA */}
      <section className="py-20 lg:py-28 bg-[#F5F5F5] dark:bg-[#000000] text-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">Next Steps</span>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight text-balance">
            Discuss your hosting requirements.
          </h2>
          <p className="text-base sm:text-lg text-[#525252] dark:text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Whether you are launching a new website or considering moving an existing environment, we're here to help evaluate the best setup.
          </p>
          <div className="pt-2">
            <Link
              href="/contact?service=hosting-essential"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md"
            >
              <span>Get in Touch</span>
              <ArrowRight className="w-4 h-4 text-[#FFFFFF] dark:text-[#0A0A0A]" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
