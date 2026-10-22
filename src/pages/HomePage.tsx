import React from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { TestimonialsCarousel } from '../components/TestimonialsCarousel';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { ArrowUpRight, ArrowRight, Layout, Server, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

export function HomePage() {
  const selectedProjects = PORTFOLIO_PROJECTS.slice(0, 2);

  return (
    <>
      <SEOHead
        title="Digital Experiences, Built with Purpose"
        description="AVIO CLOUD designs websites, develops custom digital solutions, and manages hosting to help South African businesses establish and maintain a stronger online presence."
        path="/"
      />

      {/* Section 1: Hero — Clean Typography-Led Centralized Hero with Blended Ambient Atmosphere */}
      <section className="relative pt-16 pb-20 sm:pt-20 sm:pb-24 lg:pt-24 lg:pb-32 overflow-hidden border-b border-[#E2E8F0] dark:border-white/[0.08] transition-colors duration-300">
        {/* Ambient Gradient Glow Backdrop */}
        <div 
          aria-hidden="true" 
          className="absolute inset-0 pointer-events-none -z-10 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(241,245,249,0.9),rgba(255,255,255,0)_70%)] dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_-15%,rgba(38,38,50,0.4),rgba(9,9,11,0)_70%)]" 
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div 
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-3xl mx-auto"
          >
            {/* Tag Badge */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/90 dark:bg-[#16161C]/90 border border-[#E2E8F0] dark:border-white/[0.08] text-xs font-semibold text-[#475569] dark:text-[#A1A1AA] mb-8 shadow-xs backdrop-blur-md">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0F172A] dark:bg-[#FFFFFF]"></span>
              <span className="text-[#0F172A] dark:text-[#FFFFFF] tracking-wide">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#CBD5E1] dark:text-[#3F3F46]">·</span>
              <span>South Africa</span>
            </div>

            {/* Centralized Headline */}
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-[#0A0A0C] dark:text-[#FFFFFF] leading-[1.08] text-balance mb-6 text-center">
              We take care of your website. You take care of business.
            </h1>

            {/* Centralized Supporting Copy */}
            <p className="text-lg sm:text-xl text-[#475569] dark:text-[#A1A1AA] max-w-2xl leading-relaxed text-balance mb-9 text-center">
              We build, host, and maintain your website, keeping everything running smoothly so you can focus on what matters most — growing your business.
            </p>

            {/* Centralized Call to Action */}
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <Link
                href="/contact#contact-form"
                className="inline-flex items-center gap-2.5 px-8 py-4 rounded-xl bg-[#0F172A] dark:bg-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] text-[#FFFFFF] dark:text-[#0F172A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-[#0F172A] dark:focus:ring-[#FFFFFF] focus:ring-offset-2"
              >
                <span>Start a project</span>
                <ArrowRight className="w-4 h-4 text-current" aria-hidden="true" />
              </Link>
              <Link
                href="/work"
                className="inline-flex items-center gap-2 px-6 py-4 rounded-xl bg-white/80 dark:bg-[#16161C]/80 hover:bg-[#F1F5F9] dark:hover:bg-[#1E1E26] text-[#0F172A] dark:text-[#FFFFFF] font-bold text-xs uppercase tracking-wider border border-[#E2E8F0] dark:border-white/[0.08] transition-all duration-200 backdrop-blur-md"
              >
                <span>View our work</span>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Section 2: Services — Clean Centered Section */}
      <section className="py-20 lg:py-28 bg-gradient-to-b from-transparent via-[#F8FAFC]/50 to-transparent dark:via-[#0D0D12]/40 border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Centered Section Header */}
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-16">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">Services</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#FFFFFF] leading-tight text-balance">
              Two focused offerings. Built for clarity.
            </h2>
            <p className="text-base sm:text-lg text-[#475569] dark:text-[#A1A1AA] leading-relaxed text-balance">
              We focus on what matters most for business websites: thoughtful design, dependable engineering, and ongoing peace of mind.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            {/* Service 1: Design */}
            <div className="flex flex-col justify-between p-8 sm:p-10 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 group shadow-sm hover:shadow-md">
              <div className="flex flex-col gap-6">
                <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                  <Layout className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF] mb-3">Design</h3>
                  <p className="text-sm sm:text-base text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                    AVIO CLOUD designs and develops modern websites and tailored digital experiences for businesses. From new company websites to bespoke custom functionality, we engineer clean layouts structured around clear user journeys.
                  </p>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <Link
                  href="/website-design"
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] group-hover:text-[#475569] dark:group-hover:text-[#D4D4D8] transition-colors"
                >
                  <span>Explore Design & Development</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>

            {/* Service 2: Management */}
            <div className="flex flex-col justify-between p-8 sm:p-10 rounded-3xl bg-gradient-to-b from-white via-[#FAFAFC] to-[#F1F5F9] dark:from-[#17171D] dark:via-[#131317] dark:to-[#0F0F13] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 group shadow-sm hover:shadow-md">
              <div className="flex flex-col gap-6">
                <div className="w-12 h-12 rounded-xl bg-white dark:bg-[#1E1E26] border border-[#E2E8F0] dark:border-white/[0.1] flex items-center justify-center text-[#0F172A] dark:text-[#FFFFFF] shadow-2xs">
                  <Server className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF] mb-3">Management</h3>
                  <p className="text-sm sm:text-base text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                    AVIO CLOUD provides managed hosting plans for suitable websites. We take care of technical environment management, routine maintenance, and optional content support so you can focus on running your business.
                  </p>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E2E8F0] dark:border-white/[0.08]">
                <Link
                  href="/managed-hosting"
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#FFFFFF] group-hover:text-[#475569] dark:group-hover:text-[#D4D4D8] transition-colors"
                >
                  <span>Explore Management</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Selected Work — Centered Header & Elevated Showcase */}
      <section className="py-20 lg:py-28 border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Centered Section Header */}
          <div className="flex flex-col items-center text-center gap-3 max-w-2xl mx-auto mb-14">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">Portfolio</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#FFFFFF]">
              Portfolio preview.
            </h2>
            <p className="text-base text-[#475569] dark:text-[#A1A1AA] leading-relaxed text-balance">
              A selection of digital experiences and concept systems engineered with visual restraint and technical precision.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            {selectedProjects.map((project) => (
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
                      <span>View Project Details</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Centered Portfolio CTA */}
          <div className="mt-12 flex justify-center">
            <Link
              href="/work"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white dark:bg-[#16161C] hover:bg-[#F1F5F9] dark:hover:bg-[#1E1E26] text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF] border border-[#E2E8F0] dark:border-white/[0.08] transition-colors shadow-2xs"
            >
              <span>View all projects</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Section 4: Testimonials — Social Proof Carousel */}
      <TestimonialsCarousel />

      {/* Section 5: Final CTA — Centralized High-Impact Banner */}
      <section className="py-20 lg:py-28 bg-gradient-to-b from-transparent via-[#F1F5F9]/60 to-transparent dark:via-[#0F0F14]/60 text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">Get Started</span>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A] dark:text-[#FFFFFF] leading-tight text-balance">
            Have a project in mind?
          </h2>
          <p className="text-base sm:text-lg text-[#475569] dark:text-[#A1A1AA] max-w-xl leading-relaxed text-balance">
            Tell us about your requirements, and we'll prepare a straightforward proposal tailored to your business goals.
          </p>
          <div className="pt-2">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#0F172A] dark:bg-[#FFFFFF] hover:bg-[#1E293B] dark:hover:bg-[#E2E8F0] text-[#FFFFFF] dark:text-[#0F172A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md hover:shadow-lg"
            >
              <span>Get a Quote</span>
              <ArrowRight className="w-4 h-4 text-current" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
