import React, { useState, useEffect } from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { HeroVisualComposition } from '../components/public/HeroVisualComposition';
import { ServiceVisualWebsites } from '../components/public/ServiceVisualWebsites';
import { ServiceVisualPlatforms } from '../components/public/ServiceVisualPlatforms';
import { ServiceVisualManagement } from '../components/public/ServiceVisualManagement';
import { TestimonialsCarousel } from '../components/TestimonialsCarousel';
import { ArrowUpRight, ArrowRight, ShieldCheck, Check, Sparkles, Layers, Server, Globe } from 'lucide-react';
import { motion } from 'motion/react';

const TYPEWRITER_WORDS = ['websites', 'systems', 'platforms'] as const;

function HeroTypewriter() {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  const [displayedText, setDisplayedText] = useState(() =>
    prefersReducedMotion ? 'websites' : ''
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
      if (e.matches) {
        setDisplayedText('websites');
      }
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayedText('websites');
      return;
    }

    let wordIdx = 0;
    let charIdx = 0;
    let isDeleting = false;
    let timerId: ReturnType<typeof setTimeout>;

    const tick = () => {
      const currentWord = TYPEWRITER_WORDS[wordIdx];

      if (!isDeleting) {
        charIdx++;
        setDisplayedText(currentWord.slice(0, charIdx));

        if (charIdx === currentWord.length) {
          isDeleting = true;
          timerId = setTimeout(tick, 900);
        } else {
          timerId = setTimeout(tick, 75);
        }
      } else {
        charIdx--;
        setDisplayedText(currentWord.slice(0, charIdx));

        if (charIdx === 0) {
          isDeleting = false;
          wordIdx = (wordIdx + 1) % TYPEWRITER_WORDS.length;
          timerId = setTimeout(tick, 220);
        } else {
          timerId = setTimeout(tick, 40);
        }
      }
    };

    timerId = setTimeout(tick, 250);

    return () => {
      clearTimeout(timerId);
    };
  }, [prefersReducedMotion]);

  if (prefersReducedMotion) {
    return (
      <span className="inline-block text-light-text dark:text-[#F1F4F8]">
        websites
      </span>
    );
  }

  return (
    <span className="inline-grid text-left align-baseline">
      <span
        aria-hidden="true"
        className="invisible opacity-0 select-none pointer-events-none row-start-1 col-start-1"
      >
        platforms
        <span className="inline-block w-[2.5px] sm:w-[3px] lg:w-[3.5px] ml-1 sm:ml-1.5">&nbsp;</span>
      </span>

      <span className="row-start-1 col-start-1 inline-flex items-baseline">
        <span className="text-[#35577D] dark:text-[#AAB7C7]">{displayedText}</span>
        <span
          aria-hidden="true"
          className="inline-block w-[2.5px] sm:w-[3px] lg:w-[3.5px] h-[0.84em] bg-light-text dark:bg-[#F1F4F8] ml-1 sm:ml-1.5 align-baseline animate-cursor-blink"
        />
      </span>
    </span>
  );
}

export function HomePage() {
  const selectedProjects = PORTFOLIO_PROJECTS.slice(0, 3);

  return (
    <>
      <SEOHead
        title="Better websites. Smarter systems. More room to grow. | AVIO CLOUD"
        description="We design websites, build custom business platforms, and manage the solutions we create, giving you the tools and support to move your business forward."
        path="/"
      />

      {/* ========================================================
          01. HERO SECTION (Functional 3D Minimalist Composition)
         ======================================================== */}
      <section className="relative pt-24 pb-14 sm:pt-28 sm:pb-18 lg:pt-32 lg:pb-24 overflow-hidden bg-light-bg dark:bg-gradient-to-b dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        {/* Subtle radial backdrop illumination */}
        <div 
          aria-hidden="true" 
          className="absolute inset-0 pointer-events-none -z-10 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(243,242,242,0.8),rgba(255,255,255,0)_70%)] dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_-15%,rgba(53,87,125,0.28),rgba(12,20,33,0)_70%)]" 
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div 
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-4xl mx-auto mb-10 sm:mb-12"
          >
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-light-surface dark:bg-[#1B2A40]/90 border border-light-border dark:border-[#526984]/40 text-xs font-mono font-medium text-light-text-secondary dark:text-[#AAB7C7] tracking-wider uppercase mb-5 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-[#81C784]" />
              <span>DIGITAL SOLUTIONS FOR BUSINESS</span>
            </div>

            <h1 className="text-[2.6rem] sm:text-[3.6rem] lg:text-[4.3rem] font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-[1.06] mb-5 text-center">
              <span className="sr-only">Better websites. Built to help you grow.</span>
              <span aria-hidden="true" className="block">
                <span className="inline-flex items-baseline justify-center sm:whitespace-nowrap">
                  <span>Better&nbsp;</span>
                  <HeroTypewriter />
                </span>
                <span className="block mt-1 sm:mt-2 text-light-text dark:text-[#F1F4F8]">
                  Built to help you grow.
                </span>
              </span>
            </h1>

            <p className="text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] max-w-2xl leading-relaxed text-balance mb-8 text-center">
              We design websites, build custom business platforms, and manage the solutions we create, giving you the tools and support to move your business forward.
            </p>

            <div className="flex flex-col sm:flex-row items-center gap-3.5 w-full sm:w-auto justify-center">
              <Link
                href="/website-design"
                className="btn-mirage-primary group inline-flex items-center justify-center gap-2.5 px-8 py-3.5 rounded-full font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md hover:shadow-xl cursor-pointer w-full sm:w-auto"
              >
                <span>Explore our solutions</span>
                <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link
                href="/managed-hosting"
                className="btn-mirage-outline inline-flex items-center justify-center px-6 py-3.5 rounded-full font-bold text-xs uppercase tracking-wider transition-all cursor-pointer w-full sm:w-auto"
              >
                <span>Management Plans</span>
              </Link>
            </div>
          </motion.div>

          {/* Dimensional Hero Mockup Composition */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          >
            <HeroVisualComposition />
          </motion.div>
        </div>
      </section>

      {/* ========================================================
          02. INTRODUCTION / BRAND PHILOSOPHY
         ======================================================== */}
      <section className="py-14 sm:py-18 lg:py-20 bg-light-surface dark:bg-[#101827] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-5 space-y-2">
              <span className="text-xs font-mono font-medium uppercase tracking-widest text-light-text-secondary dark:text-[#AAB7C7]">
                OUR CORE PHILOSOPHY
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-snug">
                Engineered for clarity, reliability, and business impact.
              </h2>
            </div>

            <div className="md:col-span-7 space-y-4 text-sm sm:text-base text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
              <p>
                Every project at AVIO CLOUD is built around one clear truth: technology should simplify your operations, not complicate them. We replace disjointed tools and generic templates with purpose-engineered digital platforms designed specifically for your workflow.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-[#35577D]/20 dark:bg-[#35577D]/40 flex items-center justify-center text-[#35577D] dark:text-[#81C784]">
                    <Check className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-medium text-light-text dark:text-[#F1F4F8]">No template shortcuts</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-[#35577D]/20 dark:bg-[#35577D]/40 flex items-center justify-center text-[#35577D] dark:text-[#81C784]">
                    <Check className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-medium text-light-text dark:text-[#F1F4F8]">Direct founder communication</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-[#35577D]/20 dark:bg-[#35577D]/40 flex items-center justify-center text-[#35577D] dark:text-[#81C784]">
                    <Check className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-medium text-light-text dark:text-[#F1F4F8]">Fast, dependable hosting</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div className="w-5 h-5 rounded-full bg-[#35577D]/20 dark:bg-[#35577D]/40 flex items-center justify-center text-[#35577D] dark:text-[#81C784]">
                    <Check className="w-3 h-3" />
                  </div>
                  <span className="text-xs font-medium text-light-text dark:text-[#F1F4F8]">Continuous ongoing support</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================
          03. FIND THE RIGHT SOLUTION (3 Category Dimensional Showcases)
         ======================================================== */}
      <section className="py-20 sm:py-24 lg:py-28 bg-light-bg dark:bg-[#0C1421] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-24 sm:space-y-32">
          
          {/* Section Header */}
          <div className="max-w-3xl mx-auto text-center space-y-3">
            <span className="text-xs font-mono font-medium uppercase tracking-widest text-light-text-secondary dark:text-[#AAB7C7]">
              OUR SOLUTIONS
            </span>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight">
              The right solution starts with understanding what you need.
            </h2>
            <p className="text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
              Whether you need a high-converting website, a tailored internal system, or worry-free management, our specialized service tiers provide full coverage.
            </p>
          </div>

          {/* Solution 1: Website Design & Development */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            {/* Visual Composition */}
            <div className="lg:col-span-6 order-2 lg:order-1">
              <ServiceVisualWebsites />
            </div>

            {/* Content Column */}
            <div className="lg:col-span-6 flex flex-col items-start gap-4 sm:gap-5 order-1 lg:order-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 text-xs font-mono text-[#35577D] dark:text-[#AAB7C7]">
                <Globe className="w-3.5 h-3.5" />
                <span>01 · WEB DESIGN & DEVELOPMENT</span>
              </div>

              <h3 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight">
                Modern websites engineered to convert and build credibility.
              </h3>

              <p className="text-sm sm:text-base text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                From high-converting landing pages to comprehensive multi-page corporate websites, we design responsive web experiences that reflect your brand identity, communicate value instantly, and guide visitors toward meaningful action.
              </p>

              <ul className="space-y-2.5 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] pt-1">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>Custom responsive layouts optimized across all modern viewports</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>High-speed performance scores with sub-second asset delivery</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>Integrated client inquiry routing & frictionless conversion funnels</span>
                </li>
              </ul>

              <div className="pt-2">
                <Link
                  href="/website-design"
                  className="btn-mirage-primary inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md cursor-pointer"
                >
                  <span>Explore website packages</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </Link>
              </div>
            </div>
          </div>

          {/* Solution 2: Custom Software & Platforms */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            {/* Content Column */}
            <div className="lg:col-span-6 flex flex-col items-start gap-4 sm:gap-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 text-xs font-mono text-[#35577D] dark:text-[#AAB7C7]">
                <Layers className="w-3.5 h-3.5" />
                <span>02 · CUSTOM SOFTWARE & PLATFORMS</span>
              </div>

              <h3 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight">
                Tailored business portals, workflows, and internal tooling.
              </h3>

              <p className="text-sm sm:text-base text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                When off-the-shelf software doesn't fit your operational needs, we design and build bespoke cloud platforms, customer portals, billing pipelines, and database systems that streamline internal friction.
              </p>

              <ul className="space-y-2.5 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] pt-1">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>Role-based access control (Admin, Client, Team portals)</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>Custom API integrations, payment processing, and accounting bridges</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>PostgreSQL database architectures built for security & scale</span>
                </li>
              </ul>

              <div className="pt-2">
                <Link
                  href="/contact"
                  className="btn-mirage-primary inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md cursor-pointer"
                >
                  <span>Discuss custom software</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </Link>
              </div>
            </div>

            {/* Visual Composition */}
            <div className="lg:col-span-6">
              <ServiceVisualPlatforms />
            </div>
          </div>

          {/* Solution 3: Website & System Management */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-center">
            {/* Visual Composition */}
            <div className="lg:col-span-6 order-2 lg:order-1">
              <ServiceVisualManagement />
            </div>

            {/* Content Column */}
            <div className="lg:col-span-6 flex flex-col items-start gap-4 sm:gap-5 order-1 lg:order-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-light-surface dark:bg-[#172438] border border-light-border dark:border-[#526984]/40 text-xs font-mono text-[#35577D] dark:text-[#AAB7C7]">
                <Server className="w-3.5 h-3.5" />
                <span>03 · MANAGED HOSTING & SUPPORT</span>
              </div>

              <h3 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight">
                Hands-off management so you never worry about maintenance.
              </h3>

              <p className="text-sm sm:text-base text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
                Hosting your site is only step one. Our ongoing management services ensure your digital presence remains fast, protected with automated SSL renewals, regularly backed up, and updated whenever your offerings change.
              </p>

              <ul className="space-y-2.5 text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] pt-1">
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>99.98% uptime guarantee on premium global cloud infrastructure</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>Continuous 60-second automated health & firewall monitoring</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#81C784] shrink-0" />
                  <span>Direct developer support for content updates and technical requests</span>
                </li>
              </ul>

              <div className="pt-2">
                <Link
                  href="/managed-hosting"
                  className="btn-mirage-primary inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md cursor-pointer"
                >
                  <span>View management plans</span>
                  <ArrowRight className="w-4 h-4 text-current" />
                </Link>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* ========================================================
          04. SELECTED WORK / PORTFOLIO
         ======================================================== */}
      <section className="py-16 sm:py-20 lg:py-24 bg-light-surface dark:bg-[#101827] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10 sm:mb-12">
            <div>
              <span className="text-xs font-mono font-medium uppercase tracking-widest text-light-text-secondary dark:text-[#AAB7C7]">
                RECENT WORK
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] mt-1">
                Built with purpose.
              </h2>
            </div>
            <Link
              href="/work"
              className="group inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-light-text dark:text-[#F1F4F8] hover:text-[#35577D] dark:hover:text-[#AAB7C7] transition-colors self-start sm:self-auto"
            >
              <span>View full portfolio</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8 items-stretch">
            {selectedProjects.map((project) => (
              <div
                key={project.id}
                className="group flex flex-col rounded-2xl overflow-hidden bg-light-bg dark:bg-[#1B2A40] border border-light-border dark:border-[#526984]/35 hover:border-[#35577D] dark:hover:border-[#35577D] transition-all duration-300 shadow-md hover:shadow-2xl hover:-translate-y-1"
              >
                <div className="aspect-[16/10] overflow-hidden bg-light-elevated dark:bg-[#141E30] relative">
                  <img
                    src={project.image}
                    alt={project.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  {project.isConcept && (
                    <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full bg-light-text/85 dark:bg-[#101827]/90 backdrop-blur-md text-[10px] font-semibold tracking-wider uppercase text-white border border-white/[0.15] dark:border-[#526984]/40">
                      Concept
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                </div>

                <div className="p-6 flex flex-col justify-between flex-1 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-mono uppercase tracking-wider text-light-text-secondary dark:text-[#7F91A8]">
                      {project.category}
                    </span>
                    <h3 className="text-base font-bold text-light-text dark:text-[#F1F4F8] group-hover:text-[#35577D] dark:group-hover:text-[#AAB7C7] transition-colors leading-snug">
                      {project.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed line-clamp-2">
                      {project.shortDescription}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-light-border dark:border-[#526984]/30 flex items-center justify-between">
                    <Link
                      href="/work"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-light-text dark:text-[#F1F4F8] hover:text-[#35577D] dark:hover:text-[#35577D] transition-colors"
                    >
                      <span>View case study</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>

                    {project.liveUrl && (
                      <a
                        href={project.liveUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-mono text-[#35577D] dark:text-[#AAB7C7] hover:underline"
                      >
                        Live preview ↗
                      </a>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ========================================================
          05. TESTIMONIALS (Verified Client Experiences)
         ======================================================== */}
      <TestimonialsCarousel />

      {/* ========================================================
          06. FINAL CALL TO ACTION
         ======================================================== */}
      <section className="relative py-20 sm:py-24 lg:py-28 bg-light-bg dark:bg-gradient-to-b dark:from-[#101827] dark:via-[#141E30] dark:to-[#0C1421] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250 overflow-hidden">
        {/* Subtle radial center glow */}
        <div 
          aria-hidden="true"
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[300px] bg-[radial-gradient(ellipse_at_center,rgba(53,87,125,0.22),transparent_70%)] pointer-events-none -z-10"
        />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center gap-5 sm:gap-6">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-light-surface dark:bg-[#1B2A40] border border-light-border dark:border-[#526984]/40 text-xs font-mono font-medium text-light-text-secondary dark:text-[#AAB7C7] tracking-wider uppercase shadow-xs">
            <span>GET IN TOUCH</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight text-balance">
            Have a project in mind? Let's build it right.
          </h2>

          <p className="text-base sm:text-lg text-light-text-secondary dark:text-[#AAB7C7] max-w-xl leading-relaxed text-balance">
            Tell us about your business goals and what you need. We'll identify the right technical approach and provide a clear, transparent proposal.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto justify-center">
            <Link
              href="/contact"
              className="btn-mirage-primary group inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-md hover:shadow-xl cursor-pointer w-full sm:w-auto"
            >
              <span>Start a project inquiry</span>
              <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>

            <Link
              href="/website-design"
              className="btn-mirage-outline inline-flex items-center justify-center px-6 py-4 rounded-full font-bold text-xs uppercase tracking-wider transition-all cursor-pointer w-full sm:w-auto"
            >
              <span>Explore packages</span>
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
