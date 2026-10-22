import React, { useState } from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { ArrowRight, ArrowUpRight, X, CheckCircle2 } from 'lucide-react';

export function OurWorkPage() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [activeProjectModal, setActiveProjectModal] = useState<string | null>(null);

  const categories = [
    'All',
    'Business Websites',
    'Custom Development',
    'Landing Pages',
    'Redesign Concepts'
  ];

  const filteredProjects = selectedCategory === 'All'
    ? PORTFOLIO_PROJECTS
    : PORTFOLIO_PROJECTS.filter(p => p.category === selectedCategory);

  const selectedModalProject = PORTFOLIO_PROJECTS.find(p => p.id === activeProjectModal);

  return (
    <>
      <SEOHead
        title="Portfolio | AVIO CLOUD"
        description="Explore AVIO CLOUD's portfolio of website designs, custom applications, and concept demonstrations crafted for South African businesses."
        path="/work"
      />

      {/* Section 1: Introductory Hero — Centralized Clean Modern Hero */}
      <section className="pt-16 pb-20 lg:pt-24 lg:pb-32 bg-[#F8F9FA] dark:bg-[#0A0A0A] border-b border-[#E5E5E5] dark:border-[#262626] text-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-6 max-w-3xl mx-auto">
            {/* Tag Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFFFF] dark:bg-[#141414] border border-[#E5E5E5] dark:border-[#262626] text-xs font-semibold text-[#525252] dark:text-[#8E8E8E] w-fit mx-auto shadow-xs">
              <span className="text-[#0A0A0A] dark:text-[#FFFFFF] font-bold">AVIOCLOUD</span>
              <span aria-hidden="true" className="text-[#A3A3A3] dark:text-[#404040]">·</span>
              <span>Portfolio</span>
            </div>

            {/* Centralized Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-[1.1] text-balance text-center">
              Portfolio
            </h1>

            {/* Centralized Supporting Copy */}
            <p className="text-lg sm:text-xl text-[#525252] dark:text-[#A3A3A3] leading-relaxed max-w-2xl text-center text-balance">
              We build digital experiences with visual restraint, crisp typography, and responsive precision. The work below illustrates our capabilities across business websites, bespoke interfaces, and performance redesigns.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Portfolio Grid — Clean Responsive Showcase */}
      <section className="py-20 lg:py-28 bg-gradient-to-b from-transparent via-[#F8FAFC]/50 to-transparent dark:via-[#0D0D12]/40 border-b border-[#E2E8F0] dark:border-white/[0.08] text-[#0F172A] dark:text-[#FFFFFF] transition-colors duration-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Centralized Segmented Filter Control */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-14 p-1.5 bg-white/80 dark:bg-[#16161C]/80 backdrop-blur-md rounded-2xl border border-[#E2E8F0] dark:border-white/[0.08] w-fit mx-auto shadow-xs">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-[#0F172A] dark:bg-[#FFFFFF] text-[#FFFFFF] dark:text-[#0F172A] shadow-xs'
                    : 'text-[#64748B] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FFFFFF] hover:bg-[#F1F5F9] dark:hover:bg-[#1E1E26]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Projects Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10 max-w-6xl mx-auto">
            {filteredProjects.map((project) => (
              <div
                key={project.id}
                className="group flex flex-col rounded-3xl overflow-hidden bg-white/90 dark:bg-[#15151B] border border-[#E2E8F0] dark:border-white/[0.08] hover:border-[#94A3B8] dark:hover:border-white/[0.2] transition-all duration-300 shadow-sm hover:shadow-lg"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-[#E2E8F0] dark:bg-[#1E1E26]">
                  <img
                    src={project.image}
                    alt={project.title}
                    className="w-full h-full object-cover monochrome-media group-hover:scale-105 transition-transform duration-500"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  {project.isConcept && (
                    <div className="absolute top-4 left-4 bg-black/80 dark:bg-[#0A0A0F]/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-semibold text-white border border-white/[0.1]">
                      Concept Design
                    </div>
                  )}
                </div>

                <div className="p-8 sm:p-9 flex flex-col justify-between flex-1 gap-6 bg-gradient-to-b from-transparent to-[#F8FAFC]/50 dark:to-[#0F0F14]/50 transition-colors duration-200">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#64748B] dark:text-[#A1A1AA]">
                      {project.category}
                    </span>
                    <h3 className="text-2xl font-bold text-[#0F172A] dark:text-[#FFFFFF] group-hover:text-[#475569] dark:group-hover:text-[#E2E8F0] transition-colors">
                      {project.title}
                    </h3>
                    <p className="text-sm text-[#475569] dark:text-[#A1A1AA] leading-relaxed">
                      {project.shortDescription}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#E2E8F0] dark:border-white/[0.08] flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setActiveProjectModal(project.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#0F172A] dark:text-[#FFFFFF] hover:text-[#475569] dark:hover:text-[#D4D4D8] transition-colors cursor-pointer"
                    >
                      <span>View Specifications</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                    <Link
                      href="/contact"
                      className="text-xs text-[#64748B] dark:text-[#A1A1AA] hover:text-[#0F172A] dark:hover:text-[#FFFFFF] transition-colors"
                    >
                      Enquire Similar
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Project CTA */}
      <section className="py-20 lg:py-28 bg-[#F5F5F5] dark:bg-[#000000] text-[#0A0A0A] dark:text-[#FFFFFF] transition-colors duration-200">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-6">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">New Projects</span>
          <h2 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight text-balance">
            Ready to bring your digital vision to life?
          </h2>
          <p className="text-base sm:text-lg text-[#525252] dark:text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Whether you need a new website or a bespoke web tool, we're ready to engineer a solution built for your business.
          </p>
          <div className="pt-2">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md"
            >
              <span>Start a Project</span>
              <ArrowRight className="w-4 h-4 text-[#FFFFFF] dark:text-[#0A0A0A]" />
            </Link>
          </div>
        </div>
      </section>

      {/* Project Specification Modal (Accessible dialog with dark/light styling) */}
      {selectedModalProject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          className="fixed inset-0 z-50 bg-[#000000]/70 dark:bg-[#000000]/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <div className="relative w-full max-w-2xl bg-[#FFFFFF] dark:bg-[#0A0A0A] border border-[#E5E5E5] dark:border-[#262626] rounded-3xl p-6 sm:p-10 text-[#0A0A0A] dark:text-[#FFFFFF] shadow-2xl flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4 border-b border-[#E5E5E5] dark:border-[#262626] pb-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-mono uppercase tracking-wider text-[#737373] dark:text-[#8E8E8E]">
                  {selectedModalProject.category}
                </span>
                <h3 id="modal-title" className="text-xl sm:text-2xl font-bold text-[#0A0A0A] dark:text-[#FFFFFF]">
                  {selectedModalProject.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveProjectModal(null)}
                className="p-2 rounded-xl bg-[#F5F5F5] dark:bg-[#141414] hover:bg-[#E5E5E5] dark:hover:bg-[#212121] text-[#737373] dark:text-[#8E8E8E] hover:text-[#0A0A0A] dark:hover:text-[#FFFFFF] transition-colors border border-[#E5E5E5] dark:border-[#262626] cursor-pointer"
                aria-label="Close project modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-4 text-sm text-[#525252] dark:text-[#A3A3A3] leading-relaxed">
              <p>{selectedModalProject.scopeSummary}</p>

              <div className="pt-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#0A0A0A] dark:text-[#FFFFFF] block mb-3">
                  Key Scope Elements:
                </span>
                <ul className="space-y-2 text-xs">
                  {selectedModalProject.keyHighlights.map((highlight, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-[#404040] dark:text-[#D4D4D4]">
                      <CheckCircle2 className="w-4 h-4 text-[#0A0A0A] dark:text-[#FFFFFF] shrink-0 mt-0.5" />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-6 border-t border-[#E5E5E5] dark:border-[#262626] flex items-center justify-between gap-4">
              <span className="text-xs text-[#737373] dark:text-[#737373]">
                {selectedModalProject.isConcept ? 'Studio Concept Exploration' : 'Verified Deliverable'}
              </span>
              <Link
                href="/contact"
                onClick={() => setActiveProjectModal(null)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#0A0A0A] dark:bg-[#FFFFFF] hover:bg-[#262626] dark:hover:bg-[#E5E5E5] text-[#FFFFFF] dark:text-[#0A0A0A] text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
              >
                <span>Discuss Similar Scope</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FFFFFF] dark:text-[#0A0A0A]" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
