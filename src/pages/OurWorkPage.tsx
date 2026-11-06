import React, { useState } from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { ArrowRight, ArrowUpRight, X, CheckCircle2, ExternalLink } from 'lucide-react';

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
        description="Explore AVIO CLOUD's portfolio of website designs, custom applications, and live client projects crafted for South African businesses."
        path="/work"
      />

      {/* Section 1: Introductory Hero: Centralized Clean Modern Hero */}
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#090909] dark:to-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            {/* Eyebrow */}
            <span className="text-xs font-mono font-medium text-[#666666] dark:text-[#A3A3A3] tracking-wider uppercase">
              PORTFOLIO SHOWCASE
            </span>

            {/* Centralized Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-[1.1] text-balance text-center">
              Portfolio
            </h1>

            {/* Centralized Supporting Copy */}
            <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] leading-relaxed max-w-2xl text-center text-balance">
              We build digital experiences with visual restraint, crisp typography, and responsive precision. The work below illustrates our completed live client projects, business websites, and concept explorations.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Portfolio Grid: Clean Responsive Showcase */}
      <section className="py-16 sm:py-20 lg:py-24 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Centralized Segmented Filter Control */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-12 p-1.5 bg-[#FAFAFA] dark:bg-[#141414] rounded-2xl border border-[#E2E2E2] dark:border-[#303030] w-fit mx-auto shadow-xs">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-4 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#F5F5F5] dark:text-[#090909] shadow-xs'
                    : 'text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] hover:bg-[#F1F1F1] dark:hover:bg-[#202020]'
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
                className="group flex flex-col rounded-3xl overflow-hidden bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] hover:border-[#858585] dark:hover:border-[#737373] transition-all duration-200 shadow-xs"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-[#F1F1F1] dark:bg-[#202020]">
                  <img
                    src={project.image}
                    alt={project.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  {project.isConcept ? (
                    <div className="absolute top-4 left-4 bg-[#171717]/85 dark:bg-[#090909]/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-semibold text-white border border-white/[0.15]">
                      Concept Design
                    </div>
                  ) : (
                    <div className="absolute top-4 left-4 bg-emerald-600/90 dark:bg-emerald-500/90 backdrop-blur-md px-3 py-1 rounded-full text-[11px] font-semibold text-white border border-white/[0.15] flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                      <span>Live Client Project</span>
                    </div>
                  )}
                </div>

                <div className="p-8 sm:p-9 flex flex-col justify-between flex-1 gap-6 bg-[#FAFAFA]/50 dark:bg-[#141414] transition-colors duration-200">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                      {project.category}
                    </span>
                    <h3 className="text-2xl font-bold text-[#171717] dark:text-[#F5F5F5] group-hover:text-[#666666] dark:group-hover:text-[#A3A3A3] transition-colors">
                      {project.title}
                    </h3>
                    <p className="text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
                      {project.shortDescription}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#E2E2E2] dark:border-[#303030] flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setActiveProjectModal(project.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] hover:text-[#666666] dark:hover:text-[#A3A3A3] transition-colors cursor-pointer"
                    >
                      <span>View Specifications</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    {project.liveUrl ? (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-all shadow-xs cursor-pointer"
                      >
                        <span>View Live Project</span>
                        <ExternalLink className="w-3 h-3 text-current" />
                      </a>
                    ) : (
                      <Link
                        href="/contact"
                        className="text-xs text-[#858585] dark:text-[#737373] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors"
                      >
                        Enquire Similar
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Project CTA */}
      <section className="py-16 sm:py-20 lg:py-24 bg-[#FAFAFA] dark:bg-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#666666] dark:text-[#A3A3A3]">
            New Projects
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-tight text-balance">
            Ready to bring your digital vision to life?
          </h2>
          <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] max-w-xl leading-relaxed text-balance">
            Whether you need a new website or a bespoke web tool, we're ready to engineer a solution built for your business.
          </p>
          <div className="pt-2">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm"
            >
              <span>Start a Project</span>
              <ArrowRight className="w-4 h-4 text-current" />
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
          className="fixed inset-0 z-50 bg-[#090909]/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <div className="relative w-full max-w-2xl bg-[#FFFFFF] dark:bg-[#141414] border border-[#E2E2E2] dark:border-[#303030] rounded-3xl p-6 sm:p-10 text-[#171717] dark:text-[#F5F5F5] shadow-2xl flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4 border-b border-[#E2E2E2] dark:border-[#303030] pb-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-mono uppercase tracking-wider text-[#858585] dark:text-[#737373]">
                  {selectedModalProject.category}
                </span>
                <h3 id="modal-title" className="text-xl sm:text-2xl font-bold text-[#171717] dark:text-[#F5F5F5]">
                  {selectedModalProject.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveProjectModal(null)}
                className="p-2 rounded-xl bg-[#FAFAFA] dark:bg-[#202020] hover:bg-[#F1F1F1] dark:hover:bg-[#303030] text-[#666666] dark:text-[#A3A3A3] hover:text-[#171717] dark:hover:text-[#F5F5F5] transition-colors border border-[#E2E2E2] dark:border-[#303030] cursor-pointer"
                aria-label="Close project modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-4 text-sm text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
              <p>{selectedModalProject.scopeSummary}</p>

              <div className="pt-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] block mb-3">
                  Key Scope Elements:
                </span>
                <ul className="space-y-2 text-xs">
                  {selectedModalProject.keyHighlights.map((highlight, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-[#666666] dark:text-[#A3A3A3]">
                      <CheckCircle2 className="w-4 h-4 text-[#171717] dark:text-[#F5F5F5] shrink-0 mt-0.5" />
                      <span>{highlight}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {selectedModalProject.liveUrl && (
                <div className="pt-3">
                  <a
                    href={selectedModalProject.liveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#171717] dark:text-[#F5F5F5] hover:underline"
                  >
                    <span>Visit Live Website</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-[#E2E2E2] dark:border-[#303030] flex items-center justify-between gap-4">
              <span className="text-xs text-[#858585] dark:text-[#737373]">
                {selectedModalProject.isConcept ? 'Studio Concept Exploration' : 'Verified Live Deliverable'}
              </span>
              <Link
                href="/contact"
                onClick={() => setActiveProjectModal(null)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] text-xs font-bold uppercase tracking-wider transition-colors shadow-sm"
              >
                <span>Discuss Similar Scope</span>
                <ArrowRight className="w-3.5 h-3.5 text-current" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
