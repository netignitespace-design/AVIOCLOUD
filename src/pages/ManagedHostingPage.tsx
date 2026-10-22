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

      {/* Section 1: Hero — Confident Dark Composition */}
      <section className="pt-16 pb-20 lg:pt-24 lg:pb-32 bg-[#0A0A0A] border-b border-[#262626] text-[#FFFFFF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141414] border border-[#262626] text-xs font-semibold text-[#8E8E8E] w-fit">
              <span className="text-[#FFFFFF] font-bold">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#404040]">·</span>
              <span>Management</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#FFFFFF] leading-[1.1] text-balance">
              Managed Hosting
            </h1>

            <p className="text-lg sm:text-xl text-[#A3A3A3] leading-relaxed">
              We provide managed hosting plans for suitable websites. We take care of technical environment management, routine maintenance, and optional content support so your online presence stays dependable.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href="#plans"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] font-bold text-xs tracking-wider uppercase transition-all shadow-sm"
              >
                <span>Compare Plans</span>
                <ArrowRight className="w-4 h-4 text-[#0A0A0A]" />
              </a>
              <Link
                href="/contact?service=hosting-essential"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#141414] hover:bg-[#212121] text-[#FFFFFF] font-semibold text-xs tracking-wider uppercase border border-[#262626] transition-colors"
              >
                <span>Enquire Directly</span>
                <ArrowUpRight className="w-4 h-4 text-[#A3A3A3]" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Hosting Plans — 3-Plan Clean Responsive Comparison */}
      <section id="plans" className="py-20 lg:py-28 bg-[#FFFFFF] border-b border-[#E5E5E5] text-[#0A0A0A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 max-w-2xl mb-16">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#737373]">Hosting Plans</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0A0A0A]">
              Transparent monthly plans.
            </h2>
            <p className="text-base sm:text-lg text-[#525252] leading-relaxed">
              Choose the level of management your business requires. Clear pricing with confirmed inclusions.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* 1. Essential Plan */}
            <div className="flex flex-col justify-between p-8 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] hover:border-[#737373] transition-colors">
              <div>
                <div className="flex items-center justify-between gap-4 mb-2">
                  <h3 className="text-2xl font-bold text-[#0A0A0A]">Essential</h3>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#737373] px-2.5 py-1 rounded bg-[#FFFFFF] border border-[#E5E5E5]">
                    Hosting
                  </span>
                </div>
                <p className="text-sm text-[#525252] mb-6">
                  For businesses that need managed website hosting and environment maintenance.
                </p>

                <div className="mb-6 pb-6 border-b border-[#E5E5E5]">
                  <span className="text-xs text-[#737373] uppercase tracking-wider font-mono block">Monthly Rate</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-4xl font-extrabold text-[#0A0A0A] tabular-nums">R{essentialPrice}</span>
                    <span className="text-sm text-[#737373]">/month</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">Verified Inclusions:</span>
                  <ul className="space-y-3 text-xs sm:text-sm text-[#404040]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Website environment management & routine maintenance</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>SSL configuration where supported</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Agreed automated backup arrangements</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Basic technical support for hosting-related enquiries</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E5E5E5]">
                <Link
                  href="/contact?service=hosting-essential"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#0A0A0A] hover:bg-[#292929] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors shadow-sm"
                >
                  <span>Choose Essential</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* 2. Plus Plan */}
            <div className="flex flex-col justify-between p-8 rounded-3xl bg-[#F5F5F5] border border-[#0A0A0A] relative shadow-xs">
              <div className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-[#0A0A0A] text-[#FFFFFF] text-[10px] font-bold uppercase tracking-wider">
                Hosting + Content
              </div>
              <div>
                <div className="flex items-center justify-between gap-4 mb-2">
                  <h3 className="text-2xl font-bold text-[#0A0A0A]">Plus</h3>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#0A0A0A] px-2.5 py-1 rounded bg-[#FFFFFF] border border-[#0A0A0A]">
                    Enhanced
                  </span>
                </div>
                <p className="text-sm text-[#525252] mb-6">
                  For businesses that need hosting alongside agreed-scope content and copy support.
                </p>

                <div className="mb-6 pb-6 border-b border-[#E5E5E5]">
                  <span className="text-xs text-[#737373] uppercase tracking-wider font-mono block">Monthly Rate</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-4xl font-extrabold text-[#0A0A0A] tabular-nums">R{plusPrice}</span>
                    <span className="text-sm text-[#737373]">/month</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">All Essential Features, Plus:</span>
                  <ul className="space-y-3 text-xs sm:text-sm text-[#404040]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Website text and content updates (agreed monthly scope)</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Marketing copy and promotional content assistance</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Social media caption drafting assistance</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span className="text-xs text-[#737373]">Scoped content support; not unlimited account management</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E5E5E5]">
                <Link
                  href="/contact?service=hosting-plus"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#0A0A0A] hover:bg-[#292929] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors shadow-sm"
                >
                  <span>Choose Plus</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* 3. Enterprise Plan */}
            <div className="flex flex-col justify-between p-8 rounded-3xl bg-[#F5F5F5] border-2 border-[#0A0A0A] relative shadow-md">
              <div className="absolute -top-3.5 right-6 px-3 py-1 rounded-full bg-[#0A0A0A] text-[#FFFFFF] text-[10px] font-bold uppercase tracking-wider">
                Enterprise Management
              </div>
              <div>
                <div className="flex items-center justify-between gap-4 mb-2">
                  <h3 className="text-2xl font-bold text-[#0A0A0A]">Enterprise</h3>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#0A0A0A] px-2.5 py-1 rounded bg-[#FFFFFF] border border-[#0A0A0A]">
                    High-Touch
                  </span>
                </div>
                <p className="text-sm text-[#525252] mb-6">
                  For businesses with more complex digital management, monitoring, and oversight needs.
                </p>

                <div className="mb-6 pb-6 border-b border-[#E5E5E5]">
                  <span className="text-xs text-[#737373] uppercase tracking-wider font-mono block">Monthly Rate</span>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-4xl font-extrabold text-[#0A0A0A] tabular-nums">R{enterprisePrice}</span>
                    <span className="text-sm text-[#737373]">/month</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0A0A0A]">Enterprise Management Scope:</span>
                  <ul className="space-y-3 text-xs sm:text-sm text-[#404040]">
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Comprehensive website environment management & monitoring</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Priority support coordination under an agreed scope</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Expanded monthly website content and copywriting updates</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Scheduled performance, dependency, and security reviews</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span>Monthly maintenance and operational activity reports</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-[#0A0A0A] shrink-0 mt-0.5" />
                      <span className="text-xs text-[#737373]">Higher-touch service under an agreed scope; does not include unlimited development</span>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E5E5E5]">
                <Link
                  href="/contact?service=hosting-enterprise"
                  className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#0A0A0A] hover:bg-[#292929] text-xs font-bold uppercase tracking-wider text-[#FFFFFF] transition-colors shadow-sm"
                >
                  <span>Discuss Enterprise</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Already Have a Website? — Subtle Off-White Migration Section */}
      <section className="py-20 lg:py-28 bg-[#F5F5F5] border-b border-[#E5E5E5] text-[#0A0A0A]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="p-8 sm:p-12 rounded-3xl bg-[#FFFFFF] border border-[#E5E5E5] flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
            <div className="flex flex-col gap-3 max-w-xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#737373]">Existing Websites</span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0A0A0A]">
                Already have a website?
              </h2>
              <p className="text-sm sm:text-base text-[#525252] leading-relaxed">
                Existing websites may be eligible for hosting with AVIO CLOUD after an initial technical and compatibility assessment. We evaluate your current stack, dependencies, and configuration before confirming transfer feasibility.
              </p>
            </div>

            <div className="shrink-0">
              <Link
                href="/contact?service=website-migration"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#0A0A0A] hover:bg-[#292929] text-[#FFFFFF] font-bold text-xs uppercase tracking-wider transition-colors shadow-sm whitespace-nowrap"
              >
                <span>Discuss Website Migration</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Final CTA — Confident Dark Closing */}
      <section className="py-20 lg:py-28 bg-[#0A0A0A] text-[#FFFFFF]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8E8E]">Next Steps</span>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#FFFFFF] leading-tight text-balance">
            Discuss your hosting requirements.
          </h2>
          <p className="text-base sm:text-lg text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Whether you are launching a new website or considering moving an existing environment, we're here to help evaluate the best setup.
          </p>
          <div className="pt-2">
            <Link
              href="/contact?service=hosting-essential"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md"
            >
              <span>Get in Touch</span>
              <ArrowRight className="w-4 h-4 text-[#0A0A0A]" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
