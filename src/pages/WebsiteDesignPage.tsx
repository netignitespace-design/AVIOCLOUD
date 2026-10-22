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

      {/* Section 1: Hero and Starting Price — Confident Dark Hero */}
      <section className="pt-16 pb-20 lg:pt-24 lg:pb-32 bg-[#0A0A0A] border-b border-[#262626] text-[#FFFFFF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141414] border border-[#262626] text-xs font-semibold text-[#8E8E8E] w-fit">
              <span className="text-[#FFFFFF] font-bold">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#404040]">·</span>
              <span>Design</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#FFFFFF] leading-[1.1] text-balance">
              Websites designed around your business.
            </h1>

            <p className="text-lg sm:text-xl text-[#A3A3A3] leading-relaxed">
              From new business websites to complete redesigns, AVIO CLOUD creates considered digital experiences that help businesses communicate clearly and present themselves professionally online.
            </p>

            {/* Starting Price Box */}
            <div className="p-5 rounded-2xl bg-[#141414] border border-[#262626] w-fit flex flex-col gap-1">
              <span className="text-xs uppercase tracking-wider text-[#8E8E8E] font-medium">Starting Price</span>
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tabular-nums">From R9,000</span>
                <span className="text-xs text-[#8E8E8E]">once-off</span>
              </div>
              <span className="text-xs text-[#737373] mt-1">Final project investment depends on page count, scope, and specific requirements.</span>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/contact?service=website-design"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] font-bold text-xs tracking-wider uppercase transition-all shadow-sm"
              >
                <span>Get a Quote</span>
                <ArrowRight className="w-4 h-4 text-[#0A0A0A]" />
              </Link>
              <Link
                href="/work"
                className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#141414] hover:bg-[#212121] text-[#FFFFFF] font-semibold text-xs tracking-wider uppercase border border-[#262626] transition-colors"
              >
                <span>Explore Portfolio</span>
                <ArrowUpRight className="w-4 h-4 text-[#A3A3A3]" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: What We Deliver — Crisp High-Contrast Light Section */}
      <section className="py-20 lg:py-28 bg-[#FFFFFF] border-b border-[#E5E5E5] text-[#0A0A0A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 max-w-2xl mb-16">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#737373]">What We Deliver</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0A0A0A]">
              Thoughtful design, solid engineering.
            </h2>
            <p className="text-base sm:text-lg text-[#525252] leading-relaxed">
              We focus on confirmed deliverables that establish a clean, durable online presence for your business.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {/* Deliverable 1 */}
            <div className="p-8 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                <Layout className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0A0A0A]">Responsive Layouts</h3>
              <p className="text-sm text-[#525252] leading-relaxed">
                Clean, intentional page structures tailored to look sharp and function effortlessly across desktops, laptops, tablets, and phones.
              </p>
            </div>

            {/* Deliverable 2 */}
            <div className="p-8 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                <Compass className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0A0A0A]">Brand-Aligned Visual Design</h3>
              <p className="text-sm text-[#525252] leading-relaxed">
                Carefully considered typography, spacing, and layout harmony that reflects your company's personality and builds credibility.
              </p>
            </div>

            {/* Deliverable 3 */}
            <div className="p-8 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0A0A0A]">Clear User Journeys</h3>
              <p className="text-sm text-[#525252] leading-relaxed">
                Intuitive navigation structures designed so visitors can quickly understand what you do and find what they need without confusion.
              </p>
            </div>

            {/* Deliverable 4 */}
            <div className="p-8 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0A0A0A]">Mobile-Friendly Experiences</h3>
              <p className="text-sm text-[#525252] leading-relaxed">
                Touch-first interactions, comfortable text sizing, and properly proportioned tap targets optimized for on-the-go browsing.
              </p>
            </div>

            {/* Deliverable 5 */}
            <div className="p-8 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0A0A0A]">Enquiry Functionality</h3>
              <p className="text-sm text-[#525252] leading-relaxed">
                Working contact forms with validation, clear user prompts, and seamless lead routing to your primary communication channels.
              </p>
            </div>

            {/* Deliverable 6 */}
            <div className="p-8 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] flex flex-col gap-4">
              <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                <Search className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-[#0A0A0A]">On-Page SEO Foundations</h3>
              <p className="text-sm text-[#525252] leading-relaxed">
                Semantic HTML headings, structured metadata, and clean URL routing so search engines can index your site effectively.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Selected Work — Curated Project Showcase */}
      <section className="py-20 lg:py-28 bg-[#F5F5F5] border-b border-[#E5E5E5] text-[#0A0A0A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-16">
            <div className="flex flex-col gap-3 max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#737373]">Work Examples</span>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0A0A0A]">
                Selected website projects.
              </h2>
              <p className="text-base text-[#525252] leading-relaxed">
                Examples showing our approach to visual hierarchy, typography, and responsive composition.
              </p>
            </div>
            <Link
              href="/work"
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#525252] transition-colors shrink-0"
            >
              <span>View Full Portfolio</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {websiteProjects.map((project) => (
              <div
                key={project.id}
                className="group flex flex-col rounded-3xl overflow-hidden bg-[#FFFFFF] border border-[#E5E5E5] hover:border-[#737373] transition-all duration-300"
              >
                <div className="aspect-[16/10] overflow-hidden bg-[#E5E5E5] relative">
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
                    <div className="absolute top-4 left-4 px-3 py-1 rounded-full bg-[#0A0A0A]/85 backdrop-blur-md text-[11px] font-semibold tracking-wider uppercase text-[#FFFFFF] border border-[#262626]">
                      Concept Design
                    </div>
                  )}
                </div>

                <div className="p-8 flex flex-col justify-between flex-1 gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#737373]">{project.category}</span>
                    <h3 className="text-xl font-bold text-[#0A0A0A] group-hover:text-[#404040] transition-colors">
                      {project.title}
                    </h3>
                    <p className="text-sm text-[#525252] leading-relaxed">
                      {project.shortDescription}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#E5E5E5]">
                    <Link
                      href="/work"
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#525252] transition-colors"
                    >
                      <span>Explore Project</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Custom Development — High-Impact Dark Anchor Section */}
      <section id="custom-development" className="py-20 lg:py-28 bg-[#0A0A0A] border-b border-[#262626] text-[#FFFFFF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 flex flex-col gap-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141414] border border-[#262626] text-xs font-semibold text-[#8E8E8E] w-fit">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FFFFFF]"></span>
                <span>Tailored Engineering</span>
              </div>

              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#FFFFFF] leading-tight">
                Custom Development
              </h2>

              <p className="text-base sm:text-lg text-[#A3A3A3] leading-relaxed">
                When an off-the-shelf website isn't enough, AVIO CLOUD builds custom digital solutions tailored to specific business workflows, portals, and data requirements.
              </p>

              <div className="p-5 rounded-2xl bg-[#141414] border border-[#262626] flex flex-col gap-1 w-fit">
                <span className="text-xs uppercase tracking-wider text-[#737373] font-medium font-mono">Starting Investment</span>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#FFFFFF] tabular-nums">From R15,000</span>
                  <span className="text-xs text-[#8E8E8E]">once-off</span>
                </div>
                <span className="text-xs text-[#737373] mt-1">Final pricing depends on complexity, API integrations, scope, and technical requirements.</span>
              </div>

              <div className="pt-2">
                <Link
                  href="/contact?service=custom-development"
                  className="inline-flex items-center gap-2 px-7 py-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all shadow-sm"
                >
                  <span>Discuss a Custom Project</span>
                  <ArrowRight className="w-4 h-4 text-[#0A0A0A]" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-6 rounded-2xl bg-[#141414] border border-[#262626] flex flex-col gap-3">
                <Layout className="w-5 h-5 text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#FFFFFF]">Custom Dashboards & Portals</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Tailored web interfaces for client reporting, team task management, and private internal views.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#141414] border border-[#262626] flex flex-col gap-3">
                <Cpu className="w-5 h-5 text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#FFFFFF]">Process Automation</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Streamlining recurring business operations, data intake flows, and automated notification triggers.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#141414] border border-[#262626] flex flex-col gap-3">
                <Code className="w-5 h-5 text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#FFFFFF]">API & 3rd-Party Integrations</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Connecting your website securely with CRM platforms, accounting software, payment endpoints, and webhooks.
                </p>
              </div>

              <div className="p-6 rounded-2xl bg-[#141414] border border-[#262626] flex flex-col gap-3">
                <Database className="w-5 h-5 text-[#FFFFFF]" />
                <h3 className="text-base font-bold text-[#FFFFFF]">Bespoke Web Functionality</h3>
                <p className="text-xs text-[#8E8E8E] leading-relaxed">
                  Specialized calculators, multi-step configurators, inventory views, and interactive business tools.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Final CTA */}
      <section className="py-20 lg:py-28 bg-[#000000] text-[#FFFFFF]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8E8E]">Start Planning</span>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#FFFFFF] leading-tight text-balance">
            Ready to discuss your website?
          </h2>
          <p className="text-base sm:text-lg text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Share your requirements with AVIO CLOUD. We'll review your project details and respond with a clear proposal.
          </p>
          <div className="pt-2">
            <Link
              href="/contact?service=website-design"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md"
            >
              <span>Get a Quote</span>
              <ArrowRight className="w-4 h-4 text-[#0A0A0A]" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
