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
      <section className="pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 bg-light-bg dark:bg-gradient-to-b dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250 relative overflow-hidden">
        {/* Subtle radial ambient glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[300px] bg-[#35577D]/15 rounded-full blur-[100px] pointer-events-none -z-0" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="flex flex-col items-center text-center gap-4 sm:gap-5 max-w-3xl mx-auto">
            {/* Eyebrow */}
            <span className="text-xs font-mono font-medium text-light-text-muted dark:text-[#7F91A8] tracking-wider uppercase">
              PORTFOLIO SHOWCASE
            </span>

            {/* Centralized Headline */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-[1.1] text-balance text-center">
              Portfolio
            </h1>

            {/* Centralized Supporting Copy */}
            <p className="text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed max-w-2xl text-center text-balance">
              We build digital experiences with visual restraint, crisp typography, and responsive precision. The work below illustrates our completed live client projects, business websites, and concept explorations.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Portfolio Grid: Clean Responsive Showcase */}
      <section className="py-16 sm:py-20 lg:py-24 bg-light-surface dark:bg-[#101827] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Centralized Segmented Filter Control */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-12 p-1.5 bg-light-bg dark:bg-[#0C1421] rounded-full border border-light-border dark:border-[#526984]/40 w-fit mx-auto shadow-xs">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`px-5 py-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCategory === category
                    ? 'bg-light-text text-light-bg dark:bg-gradient-to-r dark:from-[#141E30] dark:to-[#35577D] dark:text-[#F1F4F8] dark:border dark:border-[#526984]/40 dark:shadow-sm'
                    : 'text-light-text-secondary dark:text-[#7F91A8] hover:text-light-text dark:hover:text-[#F1F4F8] hover:bg-light-surface dark:hover:bg-[#172438]'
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
                className="group flex flex-col rounded-3xl overflow-hidden bg-light-surface dark:bg-[#172438]/80 border border-light-border dark:border-[#526984]/30 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-200 shadow-xs"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-[#E8EDF3] dark:bg-[#0C1421]">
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
                    <div className="absolute top-4 left-4 bg-[#141E30]/85 dark:bg-[#0C1421]/90 backdrop-blur-md px-3.5 py-1 rounded-full text-[11px] font-semibold text-[#F1F4F8] border border-[#526984]/40">
                      Concept Design
                    </div>
                  ) : (
                    <div className="absolute top-4 left-4 bg-emerald-600/90 dark:bg-emerald-600/90 backdrop-blur-md px-3.5 py-1 rounded-full text-[11px] font-semibold text-white border border-white/[0.15] flex items-center gap-1.5 shadow-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                      <span>Live Client Project</span>
                    </div>
                  )}
                </div>

                <div className="p-8 sm:p-9 flex flex-col justify-between flex-1 gap-6 bg-light-bg/50 dark:bg-[#172438]/50 transition-colors duration-200">
                  <div className="flex flex-col gap-2">
                    <span className="text-xs font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">
                      {project.category}
                    </span>
                    <h3 className="text-2xl font-bold text-light-text dark:text-[#F1F4F8] group-hover:text-[#35577D] dark:group-hover:text-white transition-colors">
                      {project.title}
                    </h3>
                    <p className="text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                      {project.shortDescription}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-light-border dark:border-[#526984]/30 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setActiveProjectModal(project.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] hover:text-[#35577D] dark:hover:text-[#AAB7C7] transition-colors cursor-pointer"
                    >
                      <span>View Specifications</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    {project.liveUrl ? (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-mirage-primary text-xs gap-1.5 px-4 py-2"
                      >
                        <span>View Live Project</span>
                        <ExternalLink className="w-3 h-3 text-current" />
                      </a>
                    ) : (
                      <Link
                        href="/contact"
                        className="text-xs text-light-text-muted dark:text-[#7F91A8] hover:text-light-text dark:hover:text-[#F1F4F8] transition-colors font-medium"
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
      <section className="py-16 sm:py-20 lg:py-24 bg-light-bg dark:bg-gradient-to-b dark:from-[#101827] dark:to-[#0C1421] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-light-text-secondary dark:text-[#7F91A8]">
            New Projects
          </span>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight text-balance">
            Ready to bring your digital vision to life?
          </h2>
          <p className="text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] max-w-xl leading-relaxed text-balance">
            Whether you need a new website or a bespoke web tool, we're ready to engineer a solution built for your business.
          </p>
          <div className="pt-2">
            <Link
              href="/contact"
              className="btn-mirage-primary text-xs uppercase tracking-wider gap-2 px-8 py-3.5"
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
          className="fixed inset-0 z-50 bg-[#0C1421]/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
        >
          <div className="relative w-full max-w-2xl bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 rounded-3xl p-6 sm:p-10 text-light-text dark:text-[#F1F4F8] shadow-2xl flex flex-col gap-6">
            <div className="flex items-center justify-between gap-4 border-b border-light-border dark:border-[#526984]/30 pb-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs font-mono uppercase tracking-wider text-light-text-muted dark:text-[#7F91A8]">
                  {selectedModalProject.category}
                </span>
                <h3 id="modal-title" className="text-xl sm:text-2xl font-bold text-light-text dark:text-[#F1F4F8]">
                  {selectedModalProject.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveProjectModal(null)}
                className="p-2 rounded-full bg-light-bg dark:bg-[#1B2A40] hover:bg-light-surface dark:hover:bg-[#223650] text-light-text-secondary dark:text-[#AAB7C7] hover:text-light-text dark:hover:text-[#F1F4F8] transition-colors border border-light-border dark:border-[#526984]/40 cursor-pointer"
                aria-label="Close project modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col gap-4 text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
              <p>{selectedModalProject.scopeSummary}</p>

              <div className="pt-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] block mb-3">
                  Key Scope Elements:
                </span>
                <ul className="space-y-2 text-xs">
                  {selectedModalProject.keyHighlights.map((highlight, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-light-text-secondary dark:text-[#AAB7C7]">
                      <CheckCircle2 className="w-4 h-4 text-[#35577D] dark:text-[#7F91A8] shrink-0 mt-0.5" />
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
                    className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] hover:text-[#35577D]"
                  >
                    <span>Visit Live Website</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>

            <div className="pt-6 border-t border-light-border dark:border-[#526984]/30 flex items-center justify-between gap-4">
              <span className="text-xs text-light-text-muted dark:text-[#7F91A8]">
                {selectedModalProject.isConcept ? 'Studio Concept Exploration' : 'Verified Live Deliverable'}
              </span>
              <Link
                href="/contact"
                onClick={() => setActiveProjectModal(null)}
                className="btn-mirage-primary text-xs gap-1.5 px-6 py-2.5"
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
