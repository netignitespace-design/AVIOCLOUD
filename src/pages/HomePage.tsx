import React, { useState, useEffect } from 'react';
import { Link } from '../router/RouterContext';
import { SEOHead } from '../components/SEOHead';
import { PORTFOLIO_PROJECTS } from '../data/portfolio';
import { ArrowUpRight, ArrowRight, Monitor, Server } from 'lucide-react';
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
          timerId = setTimeout(tick, 800);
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
      <span className="inline-block text-[#171717] dark:text-[#F5F5F5]">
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
        <span>{displayedText}</span>
        <span
          aria-hidden="true"
          className="inline-block w-[2.5px] sm:w-[3px] lg:w-[3.5px] h-[0.84em] bg-[#171717] dark:bg-[#F5F5F5] ml-1 sm:ml-1.5 align-baseline animate-cursor-blink"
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

      {/* Section 1: Hero */}
      <section className="relative pt-24 pb-12 sm:pt-28 sm:pb-16 lg:pt-32 lg:pb-20 overflow-hidden bg-gradient-to-b from-[#FAFAFA] to-[#FFFFFF] dark:from-[#090909] dark:to-[#141414] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div 
          aria-hidden="true" 
          className="absolute inset-0 pointer-events-none -z-10 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(241,241,241,0.8),rgba(255,255,255,0)_70%)] dark:bg-[radial-gradient(ellipse_80%_60%_at_50%_-15%,rgba(32,32,32,0.45),rgba(9,9,9,0)_70%)]" 
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div 
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center max-w-4xl mx-auto"
          >
            <span className="text-xs font-mono font-medium text-[#666666] dark:text-[#A3A3A3] tracking-wider uppercase mb-3 sm:mb-4">
              DIGITAL SOLUTIONS FOR BUSINESS
            </span>

            <h1 className="text-[2.45rem] sm:text-[3.35rem] lg:text-[4.15rem] font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-[1.08] mb-4 sm:mb-5 text-center">
              <span className="sr-only">Better websites. Built to help you grow.</span>
              <span aria-hidden="true" className="block">
                <span className="inline-flex items-baseline justify-center sm:whitespace-nowrap">
                  <span>Better&nbsp;</span>
                  <HeroTypewriter />
                </span>
                <span className="block mt-1 sm:mt-1.5 text-[#171717] dark:text-[#F5F5F5]">
                  Built to help you grow.
                </span>
              </span>
            </h1>

            <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] max-w-2xl leading-relaxed text-balance mb-6 sm:mb-7 text-center">
              We design websites, build custom business platforms, and manage the solutions we create, giving you the tools and support to move your business forward.
            </p>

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

      {/* Section 2: Redesigned Two-Column "Find the right solution" Section with Verified Local Preview Image */}
      <section className="py-16 sm:py-24 lg:py-28 bg-[#FFFFFF] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors duration-250">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            {/* Column 1: Verified Local Portfolio Preview Image */}
            <div className="lg:col-span-6 relative">
              <div className="relative aspect-[16/10] rounded-3xl overflow-hidden bg-[#F1F1F1] dark:bg-[#1A1A1A] border border-[#E2E2E2]/60 dark:border-[#303030]/60 shadow-xl">
                <img
                  src="/portfolio-previews/MC Projects.png"
                  alt="AVIO CLOUD client project preview"
                  className="w-full h-full object-cover scale-100 hover:scale-105 transition-transform duration-700"
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.src = 'https://images.unsplash.com/photo-1541888946425-d0fbb18fcd0e?q=80&w=1200&auto=format&fit=crop';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent pointer-events-none" />
              </div>
            </div>

            {/* Column 2: Editorial Content Composition */}
            <div className="lg:col-span-6 flex flex-col items-start gap-5 sm:gap-6">
              <span className="text-xs font-mono font-medium uppercase tracking-widest text-[#666666] dark:text-[#A3A3A3]">
                DIGITAL SOLUTIONS
              </span>

              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-[1.12] text-balance">
                The right solution starts with understanding what you need.
              </h2>

              <p className="text-base sm:text-lg text-[#666666] dark:text-[#A3A3A3] leading-relaxed text-balance">
                Whether you need a professional website, a custom platform or ongoing digital support, we help you find the right solution and build it around your business.
              </p>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full sm:w-auto">
                <Link
                  href="/website-design"
                  className="group inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-xl bg-[#171717] dark:bg-[#F5F5F5] hover:bg-[#303030] dark:hover:bg-[#E2E2E2] text-[#F5F5F5] dark:text-[#090909] font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm cursor-pointer"
                >
                  <span>Explore our services</span>
                  <ArrowRight className="w-4 h-4 text-current transition-transform duration-200 group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/managed-hosting"
                  className="inline-flex items-center justify-center px-6 py-4 rounded-xl border border-[#E2E2E2] dark:border-[#303030] bg-[#FAFAFA] dark:bg-[#141414] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] text-[#171717] dark:text-[#F5F5F5] font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
                >
                  <span>View management plans</span>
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
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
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

      {/* Section 4: Final Call to Action */}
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
