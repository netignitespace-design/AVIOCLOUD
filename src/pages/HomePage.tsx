import React from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { TestimonialsCarousel } from '../components/TestimonialsCarousel';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { ArrowUpRight, ArrowRight, Layout, Server } from 'lucide-react';

export function HomePage() {
  const selectedProjects = PORTFOLIO_PROJECTS.slice(0, 2);

  return (
    <>
      <SEOHead
        title="Digital Experiences, Built with Purpose"
        description="AVIO CLOUD designs websites, develops custom digital solutions, and manages hosting to help South African businesses establish and maintain a stronger online presence."
        path="/"
      />

      {/* Section 1: Hero — Clean Typography-Led Monochrome Composition */}
      <section className="relative pt-14 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24 bg-[#0A0A0A] border-b border-[#262626] overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center max-w-3xl mx-auto">
            {/* Tag */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#141414] border border-[#262626] text-xs font-semibold text-[#8E8E8E] mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FFFFFF]"></span>
              <span className="text-[#FFFFFF]">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#404040]">·</span>
              <span>South Africa</span>
            </div>

            {/* Headline */}
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-[#FFFFFF] leading-[1.08] text-balance mb-5">
              We take care of your website. You take care of business.
            </h1>

            {/* Supporting Copy */}
            <p className="text-lg sm:text-xl text-[#A3A3A3] max-w-2xl leading-relaxed text-balance mb-7">
              We build, host, and maintain your website, keeping everything running smoothly so you can focus on what matters most — growing your business.
            </p>

            {/* Single Call to Action */}
            <div>
              <Link
                href="/contact#contact-form"
                className="inline-flex items-center gap-2.5 px-8 py-4 rounded-xl bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md focus:outline-none focus:ring-2 focus:ring-[#FFFFFF] focus:ring-offset-2 focus:ring-offset-[#0A0A0A]"
              >
                <span>Start a project</span>
                <ArrowRight className="w-4 h-4 text-[#0A0A0A]" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Services — Crisp High-Contrast Light Section */}
      <section className="py-20 lg:py-28 bg-[#FFFFFF] border-b border-[#E5E5E5] text-[#0A0A0A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 max-w-2xl mb-16">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#737373]">Services</span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0A0A0A] leading-tight">
              Two focused offerings. Built for clarity.
            </h2>
            <p className="text-base sm:text-lg text-[#525252] leading-relaxed">
              We focus on what matters most for business websites: thoughtful design, dependable engineering, and ongoing peace of mind.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Service 1: Design */}
            <div className="flex flex-col justify-between p-8 sm:p-10 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] hover:border-[#737373] transition-colors group">
              <div className="flex flex-col gap-6">
                <div className="w-12 h-12 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                  <Layout className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-[#0A0A0A] mb-3">Design</h3>
                  <p className="text-sm sm:text-base text-[#525252] leading-relaxed">
                    AVIO CLOUD designs and develops modern websites and tailored digital experiences for businesses. From new company websites to bespoke custom functionality, we engineer clean layouts structured around clear user journeys.
                  </p>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E5E5E5]">
                <Link
                  href="/website-design"
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#0A0A0A] group-hover:text-[#404040] transition-colors"
                >
                  <span>Explore Design & Development</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>

            {/* Service 2: Management */}
            <div className="flex flex-col justify-between p-8 sm:p-10 rounded-3xl bg-[#F5F5F5] border border-[#E5E5E5] hover:border-[#737373] transition-colors group">
              <div className="flex flex-col gap-6">
                <div className="w-12 h-12 rounded-xl bg-[#FFFFFF] border border-[#E5E5E5] flex items-center justify-center text-[#0A0A0A]">
                  <Server className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-2xl font-bold text-[#0A0A0A] mb-3">Management</h3>
                  <p className="text-sm sm:text-base text-[#525252] leading-relaxed">
                    AVIO CLOUD provides managed hosting plans for suitable websites. We take care of technical environment management, routine maintenance, and optional content support so you can focus on running your business.
                  </p>
                </div>
              </div>

              <div className="pt-8 mt-8 border-t border-[#E5E5E5]">
                <Link
                  href="/managed-hosting"
                  className="inline-flex items-center gap-2 text-sm font-bold text-[#0A0A0A] group-hover:text-[#404040] transition-colors"
                >
                  <span>Explore Management</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 3: Selected Work — Off-White Curated Showcase */}
      <section className="py-20 lg:py-28 bg-[#F5F5F5] border-b border-[#E5E5E5] text-[#0A0A0A]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-16">
            <div className="flex flex-col gap-3 max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#737373]">Portfolio</span>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#0A0A0A]">
                Portfolio preview.
              </h2>
              <p className="text-base text-[#525252] leading-relaxed">
                A selection of digital experiences and concept systems engineered with visual restraint and technical precision.
              </p>
            </div>
            <Link
              href="/work"
              className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0A0A0A] hover:text-[#525252] transition-colors shrink-0"
            >
              <span>View Portfolio</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {selectedProjects.map((project) => (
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
                      <span>View Project Details</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 4: Testimonials — Social Proof Carousel */}
      <TestimonialsCarousel />

      {/* Section 5: Final CTA — Confident Dark Closing */}
      <section className="py-20 lg:py-28 bg-[#0A0A0A] text-[#FFFFFF]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#8E8E8E]">Get Started</span>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#FFFFFF] leading-tight text-balance">
            Have a project in mind?
          </h2>
          <p className="text-base sm:text-lg text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Tell us about your requirements, and we'll prepare a straightforward proposal tailored to your business goals.
          </p>
          <div className="pt-2">
            <Link
              href="/contact"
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
