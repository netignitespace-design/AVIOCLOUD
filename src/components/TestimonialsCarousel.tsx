import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TESTIMONIALS } from '../data/testimonials';
import { ChevronLeft, ChevronRight, MessageSquareQuote } from 'lucide-react';

export function TestimonialsCarousel() {
  const originalCount = TESTIMONIALS.length; // 5 items

  // Build a 3-fold repeated array for seamless infinite looping
  const slides = [...TESTIMONIALS, ...TESTIMONIALS, ...TESTIMONIALS];
  const startIndex = originalCount;

  const [currentIndex, setCurrentIndex] = useState(startIndex);
  const [isTransitionEnabled, setIsTransitionEnabled] = useState(true);
  const [isPaused, setIsPaused] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const touchEndXRef = useRef<number | null>(null);
  const autoplayTimerRef = useRef<number | null>(null);

  // Responsive breakpoint check
  useEffect(() => {
    const checkBreakpoint = () => {
      setIsDesktop(window.innerWidth >= 768);
    };
    checkBreakpoint();
    window.addEventListener('resize', checkBreakpoint);
    return () => window.removeEventListener('resize', checkBreakpoint);
  }, []);

  const activeDotIndex = ((currentIndex % originalCount) + originalCount) % originalCount;

  const nextSlide = useCallback(() => {
    setIsTransitionEnabled(true);
    setCurrentIndex((prev) => prev + 1);
  }, []);

  const prevSlide = useCallback(() => {
    setIsTransitionEnabled(true);
    setCurrentIndex((prev) => prev - 1);
  }, []);

  const goToDot = useCallback(
    (dotIndex: number) => {
      setIsTransitionEnabled(true);
      setCurrentIndex(originalCount + dotIndex);
    },
    [originalCount]
  );

  const handleTransitionEnd = () => {
    if (currentIndex >= originalCount * 2) {
      setIsTransitionEnabled(false);
      setCurrentIndex(currentIndex - originalCount);
    } else if (currentIndex < originalCount) {
      setIsTransitionEnabled(false);
      setCurrentIndex(currentIndex + originalCount);
    }
  };

  useEffect(() => {
    if (!isTransitionEnabled) {
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setIsTransitionEnabled(true);
        });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [isTransitionEnabled]);

  const startAutoplay = useCallback(() => {
    if (autoplayTimerRef.current) {
      clearInterval(autoplayTimerRef.current);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || isPaused) {
      return;
    }

    autoplayTimerRef.current = window.setInterval(() => {
      if (typeof document !== 'undefined' && !document.hidden && !isPaused) {
        nextSlide();
      }
    }, 5000);
  }, [isPaused, nextSlide]);

  useEffect(() => {
    startAutoplay();
    return () => {
      if (autoplayTimerRef.current) {
        clearInterval(autoplayTimerRef.current);
      }
    };
  }, [startAutoplay, currentIndex]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (autoplayTimerRef.current) clearInterval(autoplayTimerRef.current);
      } else {
        startAutoplay();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [startAutoplay]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prevSlide();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextSlide();
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsPaused(true);
    touchStartXRef.current = e.touches[0].clientX;
    touchEndXRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
    if (touchStartXRef.current !== null && touchEndXRef.current !== null) {
      const distance = touchStartXRef.current - touchEndXRef.current;
      const minSwipeDistance = 40;

      if (distance > minSwipeDistance) {
        nextSlide();
      } else if (distance < -minSwipeDistance) {
        prevSlide();
      }
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  const transformStyle = isDesktop
    ? `translateX(-${(currentIndex - 1) * (100 / 3)}%)`
    : `translateX(-${currentIndex * 100}%)`;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Client Testimonials"
      className="py-16 sm:py-20 lg:py-24 bg-light-bg dark:bg-[#0C1421] border-b border-light-border dark:border-[#526984]/30 text-light-text dark:text-[#F1F4F8] transition-colors duration-250"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-10 sm:mb-12">
          <div className="flex flex-col gap-2 max-w-xl">
            <span className="text-xs font-mono font-medium uppercase tracking-widest text-light-text-secondary dark:text-[#AAB7C7]">
              CLIENT EXPERIENCES
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-light-text dark:text-[#F1F4F8] leading-tight">
              Built on trust. Backed by results.
            </h2>
            <p className="text-sm sm:text-base text-light-text-secondary dark:text-[#AAB7C7] leading-relaxed">
              Real feedback from business owners and founders who partner with AVIO CLOUD.
            </p>
          </div>

          {/* Navigation Arrows */}
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous testimonial"
              className="w-10 h-10 rounded-full border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#141E30] hover:bg-light-elevated dark:hover:bg-[#1B2A40] active:scale-95 text-light-text dark:text-[#F1F4F8] transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#35577D] focus:ring-offset-2 cursor-pointer shadow-xs"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next testimonial"
              className="w-10 h-10 rounded-full border border-light-border dark:border-[#526984]/40 bg-light-surface dark:bg-[#141E30] hover:bg-light-elevated dark:hover:bg-[#1B2A40] active:scale-95 text-light-text dark:text-[#F1F4F8] transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#35577D] focus:ring-offset-2 cursor-pointer shadow-xs"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Viewport */}
        <div
          className="relative overflow-hidden cursor-grab active:cursor-grabbing select-none py-2"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div
            className={`flex ${
              isTransitionEnabled
                ? 'transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]'
                : 'transition-none'
            }`}
            style={{ transform: transformStyle }}
            onTransitionEnd={handleTransitionEnd}
          >
            {slides.map((item, index) => {
              const isCenter = index === currentIndex;
              const isPrev = index === currentIndex - 1;
              const isNext = index === currentIndex + 1;

              return (
                <div
                  key={`${item.id}-${index}`}
                  className="w-full md:w-1/3 flex-shrink-0 px-2 sm:px-3"
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${((index % originalCount) + 1)} of ${originalCount}`}
                  aria-hidden={!isCenter}
                  onClick={() => {
                    if (isPrev) prevSlide();
                    if (isNext) nextSlide();
                  }}
                >
                  <div
                    className={`h-full min-h-[220px] sm:min-h-[240px] p-6 sm:p-7 rounded-2xl border flex flex-col justify-between gap-5 transition-all duration-300 ${
                      isCenter
                        ? 'bg-light-surface dark:bg-[#1B2A40] border-light-border/80 dark:border-[#35577D] shadow-xl scale-100 opacity-100'
                        : 'bg-light-surface/60 dark:bg-[#141E30]/80 border-light-border/40 dark:border-[#526984]/30 scale-[0.98] opacity-75 hover:opacity-95 cursor-pointer'
                    }`}
                  >
                    {/* Top: Restrained Quote Icon */}
                    <div className="flex items-center justify-between">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                          isCenter
                            ? 'bg-light-elevated dark:bg-[#141E30] text-[#35577D] dark:text-[#AAB7C7]'
                            : 'bg-light-border/30 dark:bg-[#101827] text-light-text-muted dark:text-[#7F91A8]'
                        }`}
                      >
                        <MessageSquareQuote className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                      <span className="text-[10px] font-mono font-medium text-light-text-secondary dark:text-[#AAB7C7] tracking-wider uppercase">
                        VERIFIED CLIENT · {((index % originalCount) + 1)}/{originalCount}
                      </span>
                    </div>

                    {/* Testimonial Quote */}
                    <p
                      className={`text-xs sm:text-[13px] lg:text-sm leading-relaxed text-balance line-clamp-4 ${
                        isCenter
                          ? 'font-medium text-light-text dark:text-[#F1F4F8]'
                          : 'font-normal text-light-text-secondary dark:text-[#AAB7C7]'
                      }`}
                    >
                      &ldquo;{item.quote}&rdquo;
                    </p>

                    {/* Client Identity */}
                    <div className="flex items-center gap-3 pt-4 border-t border-light-border/60 dark:border-[#526984]/30">
                      <div
                        className={`w-8 h-8 rounded-full font-mono font-bold text-xs flex items-center justify-center shrink-0 border transition-colors ${
                          isCenter
                            ? 'bg-gradient-to-br from-[#141E30] to-[#35577D] text-[#F1F4F8] border-[#526984]/50'
                            : 'bg-light-elevated dark:bg-[#172438] text-light-text-secondary dark:text-[#AAB7C7] border-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        {item.initials}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <cite
                          className={`not-italic text-xs font-bold truncate ${
                            isCenter
                              ? 'text-light-text dark:text-[#F1F4F8]'
                              : 'text-light-text-secondary dark:text-[#AAB7C7]'
                          }`}
                        >
                          {item.name}
                        </cite>
                        <span className="text-[11px] text-light-text-secondary dark:text-[#AAB7C7] truncate">
                          {item.role}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Carousel Indicators / Compact Dots */}
        <div className="flex items-center justify-center gap-2 mt-6">
          {TESTIMONIALS.map((item, dotIdx) => {
            const isActive = dotIdx === activeDotIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToDot(dotIdx)}
                aria-label={`Go to slide ${dotIdx + 1}: ${item.name}`}
                className={`transition-all duration-300 rounded-full focus:outline-none focus:ring-2 focus:ring-[#35577D] focus:ring-offset-2 cursor-pointer ${
                  isActive
                    ? 'w-6 h-1.5 bg-[#35577D] dark:bg-[#F1F4F8]'
                    : 'w-1.5 h-1.5 bg-light-border dark:bg-[#526984]/40 hover:bg-[#35577D]/60'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
