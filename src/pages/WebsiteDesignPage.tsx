import React from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { ArrowUpRight, ArrowRight, Layout, Smartphone, Search, Compass, ShieldCheck, Code, Database, Cpu } from 'lucide-react';

export function WebsiteDesignPage() {
  const websiteProjects = PORTFOLIO_PROJECTS.filter(p => p.category === 'Business Websites' || p.category === 'Redesign Concepts');

  return (
    <>
      <SEOHead
        title="Website Design & Custom Development | AVIO CLOUD"
        description="Professional website design from R9,000 once-off and custom development from R15,000 once-off. Clean, responsive digital solutions for South African businesses."
        path="/website-design"
      />

      {/* Section 1: Hero and Starting Price — Centralized Clean Modern Hero */}
      <section className="pt-16 pb-20 lg:pt-24 lg:pb-32 bg-[#F8F9FA] dark:bg-[#0A0A0A] border-b border-[#E5E5E5] dark:border-[#262626] text-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-6 max-w-3xl mx-auto">
            {/* Tag Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFFFF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs font-semibold text-[#525252] dark:text-[#8E8E8E] w-fit mx-auto shadow-xs">
              <span className="text-[#0A0A0A] dark:text-[#FFFFFF] font-bold">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#A3A3A3] dark:text-[#404040]">·</span>
              <span>Design</span>
            </div>

            {/* Centralized Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-[1.1] text-balance text-center">
              Websites designed around your business.
            </h1>

            {/* Centralized Supporting Copy */}
            <p className="text-lg sm:text-xl text-[#525252] dark:text-[#A3A3A3] leading-relaxed max-w-2xl text-center text-balance">
              From new business websites to complete redesigns, AVIO CLOUD creates considered digital experiences that help businesses communicate clearly and present themselves professionally online.
            </p>

            {/* Centralized Starting Price Box */}
            <div className="p-5 rounded-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] w-fit mx-auto flex flex-col items-center text-center gap-1 shadow-xs">
              <span className="text-xs uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E] font-medium font-mono">Starting Price</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] tabular-nums">From R9,000</span>
                <span className="text-xs text-[#737373] dark:text-[#8E8E8E]">once-off</span>
              </div>
              <span className="text-xs text-[#737373] dark:text-[#737373] mt-1 max-w-xs">Final project investment depends on page count, scope, and specific requirements.</span>
            </div>

            {/* Centralized CTA Buttons */}
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <Link
                href="/contact?service=website-design"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-xs tracking-wider uppercase transition-all shadow-sm"
              >
                <span>Get a Quote</span>
                <ArrowRight className="w-4 h-4 text-[#FFFFFF] dark:text-[#0A0A0A]" />
              </Link>
              <Link
                href="/work"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#FFFFFF] dark:bg-[#141414] hover:bg-[#F5F5F5] dark:hover:bg-[#212121] text-[#0A0A0A] dark:text-[#FFFFFF] font-semibold text-xs tracking-wider uppercase border border-[#E5E5E5] dark:border-[#262626] transition-colors shadow-xs"
              >
                <span>Explore Portfolio</span>
                <ArrowUpRight className="w-4 h-4 text-[#525252] dark:text-[#A3A3A3]" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: What We Deliver — Centered Header & Elevated Cards */}
      <section className="py-20 lg:py-28 bg-gradient-to-b from-transparent via-[#F8FAFC]/50 to-transparent dark:via-[#0D0D12]/40 border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-16">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">What We Deliver</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#FFFFFF]">
              Thoughtful design, solid engineering.
            </h2>
            <p className="text-base sm:text-lg text-[#475569] dark:text-[#A1A1AA] leading-relaxed text-balance">
              We focus on confirmed deliverables that establish a clean, durable online presence for your business.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {/* Deliverable 1 */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-md flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                <Layout className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-[#FFFFFF]">Responsive Layouts</h3>
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Clean, intentional page structures tailored to look sharp and function effortlessly across desktops, laptops, tablets, and phones.
              </p>
            </div>

            {/* Deliverable 2 */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-md flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-[#FFFFFF]">Brand-Aligned Visual Design</h3>
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Carefully considered typography, spacing, and layout harmony that reflects your company's personality and builds credibility.
              </p>
            </div>

            {/* Deliverable 3 */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-md flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-[#FFFFFF]">Clear User Journeys</h3>
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Intuitive navigation structures designed so visitors can quickly understand what you do and find what they need without confusion.
              </p>
            </div>

            {/* Deliverable 4 */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-md flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-[#FFFFFF]">Mobile-Friendly Experiences</h3>
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Touch-first interactions, comfortable text sizing, and properly proportioned tap targets optimized for on-the-go browsing.
              </p>
            </div>

            {/* Deliverable 5 */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-md flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-[#FFFFFF]">Enquiry Functionality</h3>
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Working contact forms with validation, clear user prompts, and seamless lead routing to your primary communication channels.
              </p>
            </div>

            {/* Deliverable 6 */}
            <div className="p-8 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-md flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                <Search className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0F172A] dark:text-[#FFFFFF]">On-Page SEO Foundations</h3>
              <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                Semantic HTML headings, structured metadata, and clean URL routing so search engines can index your site effectively.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Selected Work — Centered Header & Grid */}
      <section className="py-20 lg:py-28 border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-14">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">Work Examples</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#FFFFFF]">
              Selected website projects.
            </h2>
            <p className="text-base text-[#475569] dark:text-[#A1A1AA] leading-relaxed text-balance">
              Examples showing our approach to visual hierarchy, typography, and responsive composition.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            {websiteProjects.map((project) => (
              <div
                key={project.id}
                className="group flex flex-col rounded-3xl overflow-hidden bg-white/90 dark:bg-[#15151B] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-lg"
              >
                <div className="aspect-[16/10] overflow-hidden bg-[#E2E8F0] dark:bg-[#1E1E26] relative">
                  <img
                    src={project.image}
                    alt={project.title}
                    className="w-full h-full object-cover monochrome-media group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  {project.isConcept && (
                    <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-black/80 dark:bg-[#0A0A0F]/90 backdrop-blur-md text-[11px] font-semibold tracking-wider uppercase text-white border border-white/[0.1]">
                      Concept Design
                    </div>
                  )}
                </div>

                <div className="p-8 flex flex-col justify-between flex-1 gap-4 bg-gradient-to-b from-transparent to-[#F8FAFC]/50 dark:to-[#0F0F14]/50">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">{project.category}</span>
                    <h3 className="text-xl font-bold text-[#0F172A] dark:text-[#FFFFFF] group-hover:text-[#475569] dark:group-hover:text-[#E2E8F0] transition-colors">
                      {project.title}
                    </h3>
                    <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                      {project.shortDescription}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                    <Link
                      href="/work"
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF] hover:text-[#475569] dark:hover:text-[#D4D4D8] transition-colors"
                    >
                      <span>Explore Project</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-12 flex justify-center">
            <Link
              href="/work"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white dark:bg-[#16161C] hover:bg-[#F1F5F9] dark:hover:bg-[#1E1E26] text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF] border border-[#E2E8F0] dark:border-white/[0.08] transition-colors shadow-2xs"
            >
              <span>View full portfolio</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Section 4: Custom Development */}
      <section id="custom-development" className="py-20 lg:py-28 bg-[#FFFFFF] dark:bg-[#0A0A0A] border-b border-[#E5E5E5] dark:border-[#262626] text-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 flex flex-col gap-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F5F5F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs font-semibold text-[#525252] dark:text-[#8E8E8E] w-fit shadow-xs">
                <span className="w-1.5 h-1.5 rounded-full bg-[#0A0A0A] dark:bg-[#FFFFFF]"></span>
                <span>Tailored Engineering</span>
              </div>

              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight">
                Custom Development
              </h2>

              <p className="text-base sm:text-lg text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
                When an off-the-shelf website isn't enough, AVIO CLOUD builds custom digital solutions tailored to specific business workflows, portals, and data requirements.
              </p>

              <div className="p-5 rounded-2xl bg-[#F5F5F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] flex flex-col gap-1 w-fit shadow-xs">
                <span className="text-xs uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E] font-medium font-mono">Starting Investment</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#0A0A0A] dark:text-[#FFFFFF] tabular-nums">From R15,000</span>
                  <span className="text-xs text-[#737373] dark:text-[#8E8E8E]">once-off</span>
                </div>
                <span className="text-xs text-[#737373] dark:text-[#737373] mt-1 max-w-xs">Final pricing depends on complexity, API integrations, scope, and technical requirements.</span>
              </div>

              <div className="pt-2">
                <Link
                  href="/contact?service=custom-development"
                  className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all shadow-sm"
                >
                  <span>Discuss a Custom Project</span>
                  <ArrowRight className="w-4 h-4 text-[#FFFFFF] dark:text-[#0A0A0A]" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-6 rounded-2xl bg-[#F5F5F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] flex flex-col gap-3">
                <Layout className="w-5 h-5 text-[#0A0A0A] dark:text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">Custom Dashboards & Portals</h3>
                <p className="text-xs text-[#525252] dark:text-[#8E8E8E] leading-relaxed">
                  Tailored web interfaces for client reporting, team task management, and private internal views.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#F5F5F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] flex flex-col gap-3">
                <Cpu className="w-5 h-5 text-[#0A0A0A] dark:text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">Process Automation</h3>
                <p className="text-xs text-[#525252] dark:text-[#8E8E8E] leading-relaxed">
                  Streamlining recurring business operations, data intake flows, and automated notification triggers.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#F5F5F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] flex flex-col gap-3">
                <Code className="w-5 h-5 text-[#0A0A0A] dark:text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">API & 3rd-Party Integrations</h3>
                <p className="text-xs text-[#525252] dark:text-[#8E8E8E] leading-relaxed">
                  Connecting your website securely with CRM platforms, accounting software, payment endpoints, and webhooks.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#F5F5F5] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] flex flex-col gap-3">
                <Database className="w-5 h-5 text-[#0A0A0A] dark:text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">Bespoke Web Functionality</h3>
                <p className="text-xs text-[#525252] dark:text-[#8E8E8E] leading-relaxed">
                  Specialized calculators, multi-step configurators, inventory views, and interactive business tools.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Final CTA */}
      <section className="py-20 lg:py-28 bg-[#F5F5F5] dark:bg-[#000000] text-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">Start Planning</span>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight text-balance">
            Ready to discuss your website?
          </h2>
          <p className="text-base sm:text-lg text-[#525252] dark:text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Share your requirements with AVIO CLOUD. We'll review your project details and respond with a clear proposal.
          </p>
          <div className="pt-2">
            <Link
              href="/contact?service=website-design"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md"
            >
              <span>Get a Quote</span>
              <ArrowRight className="w-4 h-4 text-[#FFFFFF] dark:text-[#0A0A0A]" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
