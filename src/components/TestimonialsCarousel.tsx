import React, { useState, useEffect, useRef, useCallback } from 'react';
import { TESTIMONIALS } from '../data/testimonials';
import { ChevronLeft, ChevronRight, MessageSquareQuote } from 'lucide-react';

export function TestimonialsCarousel() {
  const originalCount = TESTIMONIALS.length; // 5 items

  // Build a 3-fold repeated array for seamless infinite looping
  // [0..4] (clone prev), [5..9] (middle active set), [10..14] (clone next)
  const slides = [...TESTIMONIALS, ...TESTIMONIALS, ...TESTIMONIALS];
  const startIndex = originalCount; // Index 5 (first item of middle set)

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

  // Normal original index (0 to originalCount - 1) for pagination dots
  const activeDotIndex = ((currentIndex % originalCount) + originalCount) % originalCount;

  // Slide navigation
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

  // Handle transition end for seamless infinite loop wrapping
  const handleTransitionEnd = () => {
    // If we've advanced past the middle set (into the right clone)
    if (currentIndex >= originalCount * 2) {
      setIsTransitionEnabled(false);
      setCurrentIndex(currentIndex - originalCount);
    }
    // If we've reversed before the middle set (into the left clone)
    else if (currentIndex < originalCount) {
      setIsTransitionEnabled(false);
      setCurrentIndex(currentIndex + originalCount);
    }
  };

  // Re-enable transitions after an instant jump on the next frame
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

  // Autoplay management (4.5s advance, pauses on hover, focus, tab hidden, and reduced motion)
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
    }, 4500);
  }, [isPaused, nextSlide]);

  useEffect(() => {
    startAutoplay();
    return () => {
      if (autoplayTimerRef.current) {
        clearInterval(autoplayTimerRef.current);
      }
    };
  }, [startAutoplay, currentIndex]);

  // Tab visibility listener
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

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prevSlide();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      nextSlide();
    }
  };

  // Mobile Touch Gestures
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
      const minSwipeDistance = 40; // px threshold

      if (distance > minSwipeDistance) {
        nextSlide();
      } else if (distance < -minSwipeDistance) {
        prevSlide();
      }
    }
    touchStartXRef.current = null;
    touchEndXRef.current = null;
  };

  // Calculate carousel track translation
  // Desktop: 3 visible cards, center card is currentIndex, offset is (currentIndex - 1) * 33.333333%
  // Mobile: 1 visible card, offset is currentIndex * 100%
  const transformStyle = isDesktop
    ? `translateX(-${(currentIndex - 1) * (100 / 3)}%)`
    : `translateX(-${currentIndex * 100}%)`;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Client Testimonials"
      className="py-12 sm:py-16 lg:py-20 bg-[#FAFAFA] dark:bg-[#090909] border-b border-[#E2E2E2] dark:border-[#303030] text-[#171717] dark:text-[#F5F5F5] transition-colors"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onKeyDown={handleKeyDown}
      tabIndex={0}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header: Compact & Restrained */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-8 sm:mb-12">
          <div className="flex flex-col gap-2 max-w-xl">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#858585] dark:text-[#737373]">
              Testimonials
            </span>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#171717] dark:text-[#F5F5F5] leading-tight">
              Good work. Real experiences.
            </h2>
            <p className="text-sm sm:text-base text-[#666666] dark:text-[#A3A3A3] leading-relaxed">
              A few words from the people we&apos;ve worked with.
            </p>
          </div>

          {/* Navigation Arrows */}
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous testimonial"
              className="w-10 h-10 rounded-full border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#141414] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] active:scale-95 text-[#171717] dark:text-[#F5F5F5] transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] focus:ring-offset-2 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next testimonial"
              className="w-10 h-10 rounded-full border border-[#E2E2E2] dark:border-[#303030] bg-[#FFFFFF] dark:bg-[#141414] hover:bg-[#F1F1F1] dark:hover:bg-[#202020] active:scale-95 text-[#171717] dark:text-[#F5F5F5] transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] focus:ring-offset-2 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Viewport with 3 cards visible on desktop, 1 on mobile */}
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
              // On desktop, the active card is index === currentIndex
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
                    className={`h-full min-h-[200px] sm:min-h-[220px] p-6 sm:p-7 rounded-2xl border flex flex-col justify-between gap-5 transition-all duration-300 ${
                      isCenter
                        ? 'bg-[#FFFFFF] dark:bg-[#141414] border-[#E2E2E2] dark:border-[#303030] shadow-sm scale-100 opacity-100'
                        : 'bg-[#FAFAFA] dark:bg-[#202020] border-[#E2E2E2] dark:border-[#303030] scale-[0.98] opacity-75 hover:opacity-90 cursor-pointer'
                    }`}
                  >
                    {/* Top: Restrained Quote Icon */}
                    <div className="flex items-center justify-between">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                          isCenter
                            ? 'bg-[#F1F1F1] dark:bg-[#202020] text-[#171717] dark:text-[#F5F5F5]'
                            : 'bg-[#E2E2E2] dark:bg-[#141414] text-[#666666] dark:text-[#A3A3A3]'
                        }`}
                      >
                        <MessageSquareQuote className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                      <span className="text-[10px] font-mono font-medium text-[#858585] dark:text-[#737373] tracking-wider uppercase">
                        AVIO · {((index % originalCount) + 1)}/{originalCount}
                      </span>
                    </div>

                    {/* Testimonial Quote */}
                    <p
                      className={`text-xs sm:text-[13px] lg:text-sm leading-relaxed text-balance line-clamp-4 ${
                        isCenter
                          ? 'font-medium text-[#171717] dark:text-[#F5F5F5]'
                          : 'font-normal text-[#666666] dark:text-[#A3A3A3]'
                      }`}
                    >
                      &ldquo;{item.quote}&rdquo;
                    </p>

                    {/* Client Identity: Initials Avatar, Name & Role */}
                    <div className="flex items-center gap-3 pt-4 border-t border-[#E2E2E2] dark:border-[#303030]">
                      <div
                        className={`w-8 h-8 rounded-full font-mono font-bold text-xs flex items-center justify-center shrink-0 border transition-colors ${
                          isCenter
                            ? 'bg-[#171717] dark:bg-[#F5F5F5] text-[#FFFFFF] dark:text-[#171717] border-[#171717] dark:border-[#F5F5F5]'
                            : 'bg-[#E2E2E2] dark:bg-[#202020] text-[#666666] dark:text-[#A3A3A3] border-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        {item.initials}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <cite
                          className={`not-italic text-xs font-bold truncate ${
                            isCenter
                              ? 'text-[#171717] dark:text-[#F5F5F5]'
                              : 'text-[#666666] dark:text-[#A3A3A3]'
                          }`}
                        >
                          {item.name}
                        </cite>
                        <span className="text-[11px] text-[#858585] dark:text-[#737373] truncate">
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
                className={`transition-all duration-300 rounded-full focus:outline-none focus:ring-2 focus:ring-[#171717] dark:focus:ring-[#F5F5F5] focus:ring-offset-2 cursor-pointer ${
                  isActive
                    ? 'w-6 h-1.5 bg-[#171717] dark:bg-[#F5F5F5]'
                    : 'w-1.5 h-1.5 bg-[#E2E2E2] dark:bg-[#303030] hover:bg-[#858585]'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
