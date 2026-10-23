import React from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { ArrowUpRight, ArrowRight, Monitor, Server } from 'lucide-react';
import { motion } from 'motion/react';

export function HomePage() {
  const selectedProjects = PORTFOLIO_PROJECTS.slice(0, 3);

  return (
    <>
      <SEOHead
        title="Better websites. Smarter systems. More room to grow. | AVIO CLOUD"
        description="We design websites, build custom business platforms, and manage the solutions we create, giving you the tools and support to move your business forward."
        path="/"
      />

      {/* Section 1: Hero: Preserved Approved Version with Refined Dark-and-Light System */}
      <section className="relative pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20 overflow-hidden bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#090909] dark:to-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        {/* Subtle ambient lighting backdrop */}
        <div 
          aria-hidden="true" 
          className="absolute inset-0 pointer-events-none -z-10 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(241,241,241,0.8),rgba(255,255,255,0)_70%)] dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_-15%,rgba(32,32,32,0.45),rgba(9,9,9,0)_70%)]" 
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div 
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-3xl mx-auto"
          >
            {/* Eyebrow */}
            <span className="text-xs font-mono font-medium text-[#666666] dark:text-[#A3A3A3] tracking-wider uppercase mb-3 sm:mb-4">
              DIGITAL SOLUTIONS FOR BUSINESS
            </span>

            {/* Centralized Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-[1.08] text-balance mb-4 sm:mb-5 text-center">
              Better websites. Smarter systems. More room to grow.
            </h1>

            {/* Centralized Supporting Copy */}
            <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] max-w-2xl leading-relaxed text-balance mb-6 sm:mb-7 text-center">
              We design websites, build custom business platforms, and manage the solutions we create, giving you the tools and support to move your business forward.
            </p>

            {/* Primary CTA: Navigate directly to Design page */}
            <div className="flex justify-center">
              <Link
                href="/website-design"
                className="group inline-flex items-center gap-2.5 px-8 py-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] focus:ring-offset-2"
              >
                <span>Explore our solutions</span>
                <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Services Overview */}
      <section className="py-12 sm:py-16 lg:py-20 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
              Find the right solution.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
            {/* Service 1: Design & Development */}
            <div className="flex flex-col justify-between p-7 sm:p-8 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200">
              <div className="flex flex-col gap-4">
                <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] shadow-2xs">
                  <Monitor className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                    Design & Development
                  </h3>
                  <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                    Websites, dashboards and custom systems built around your business needs.
                  </p>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-[#E2E2E2] dark:border-[#303030]">
                <Link
                  href="/website-design"
                  className="group inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors"
                >
                  <span>Explore services</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>

            {/* Service 2: Management & Support */}
            <div className="flex flex-col justify-between p-7 sm:p-8 rounded-2xl bg-[#FAFAFA] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200">
              <div className="flex flex-col gap-4">
                <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] dark:bg-[#202020] border border-[#E2E2E2] dark:border-[#303030] flex items-center justify-center text-[#171717] dark:text-[#F5F5F5] shadow-2xs">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[#171717] dark:text-[#F5F5F5] mb-2">
                    Management & Support
                  </h3>
                  <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                    Ongoing care for your websites, dashboards and custom systems.
                  </p>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-[#E2E2E2] dark:border-[#303030]">
                <Link
                  href="/managed-hosting"
                  className="group inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors"
                >
                  <span>Explore management</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Selected Work */}
      <section className="py-14 sm:py-16 lg:py-20 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
            <div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5]">
                Built with purpose.
              </h2>
            </div>
            <Link
              href="/work"
              className="group inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors self-start sm:self-auto"
            >
              <span>View our portfolio</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {selectedProjects.map((project) => (
              <div
                key={project.id}
                className="group flex flex-col rounded-2xl overflow-hidden bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200 shadow-2xs hover:shadow-sm"
              >
                <div className="aspect-[16/10] overflow-hidden bg-[#F1F1F1] dark:bg-[#202020] relative">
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
                    <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-[#171717]/85 dark:bg-[#090909]/90 backdrop-blur-md text-[10px] font-semibold tracking-wider uppercase text-white border border-white/[0.15]">
                      Concept
                    </div>
                  )}
                </div>

                <div className="p-6 flex flex-col justify-between flex-1 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                      {project.category}
                    </span>
                    <h3 className="text-base font-bold text-[#171717] dark:text-[#F5F5F5] group-hover:text-[#666666] dark:group-hover:text-[#A3A3A3] transition-colors leading-snug">
                      {project.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed line-clamp-2">
                      {project.shortDescription}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#E2E2E2] dark:border-[#303030]">
                    <Link
                      href="/work"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#171717] dark:text-[#F5F5F5] hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors"
                    >
                      <span>View project</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Final Call to Action (High Focus Dark/Elevated Contrast) */}
      <section className="py-16 sm:py-20 lg:py-24 bg-[#FAFAFA] dark:bg-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-4 sm:gap-5">
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-tight text-balance">
            Have a project in mind?
          </h2>
          <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Tell us what you're building. We'll help you identify the right solution for your business.
          </p>
          <div className="pt-3">
            <Link
              href="/contact"
              className="group inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] focus:ring-offset-2"
            >
              <span>Start a project</span>
              <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
