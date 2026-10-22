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
      className="py-14 sm:py-16 lg:py-20 bg-[#FFFFFF] dark:bg-[#0D0D0E] border-b border-[#E5E5E5] dark:border-[#222225] text-[#0A0A0A] dark:text-[#F4F4F5] transition-colors"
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
            <span className="text-xs font-semibold uppercase tracking-wider text-[#737373] dark:text-[#8E8E93]">
              Testimonials
            </span>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#0A0A0A] dark:text-[#FFFFFF] leading-tight">
              Good work. Real experiences.
            </h2>
            <p className="text-sm sm:text-base text-[#525252] dark:text-[#A1A1AA] leading-relaxed">
              A few words from the people we&apos;ve worked with.
            </p>
          </div>

          {/* Navigation Arrows */}
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={prevSlide}
              aria-label="Previous testimonial"
              className="w-10 h-10 rounded-full border border-[#E5E5E5] dark:border-[#2E2E33] bg-[#FFFFFF] dark:bg-[#18181B] hover:bg-[#F5F5F5] dark:hover:bg-[#27272A] active:scale-95 text-[#0A0A0A] dark:text-[#F4F4F5] transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#0A0A0A] dark:focus:ring-[#FFFFFF] focus:ring-offset-2"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              aria-label="Next testimonial"
              className="w-10 h-10 rounded-full border border-[#E5E5E5] dark:border-[#2E2E33] bg-[#FFFFFF] dark:bg-[#18181B] hover:bg-[#F5F5F5] dark:hover:bg-[#27272A] active:scale-95 text-[#0A0A0A] dark:text-[#F4F4F5] transition-all flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-[#0A0A0A] dark:focus:ring-[#FFFFFF] focus:ring-offset-2"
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
                        ? 'bg-[#FFFFFF] dark:bg-[#18181B] border-[#D4D4D8] dark:border-[#38383D] shadow-sm scale-100 opacity-100 ring-1 ring-[#0A0A0A]/5 dark:ring-[#FFFFFF]/5'
                        : 'bg-[#F9FAFB] dark:bg-[#121214] border-[#E5E7EB] dark:border-[#222225] scale-[0.98] opacity-75 hover:opacity-90 cursor-pointer'
                    }`}
                  >
                    {/* Top: Restrained Quote Icon */}
                    <div className="flex items-center justify-between">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
                          isCenter
                            ? 'bg-[#F4F4F5] dark:bg-[#27272A] text-[#18181B] dark:text-[#FAFAFA]'
                            : 'bg-[#EAEAEA] dark:bg-[#1E1E22] text-[#71717A] dark:text-[#A1A1AA]'
                        }`}
                      >
                        <MessageSquareQuote className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                      <span className="text-[10px] font-mono font-medium text-[#737373] dark:text-[#71717A] tracking-wider uppercase">
                        AVIO · {((index % originalCount) + 1)}/{originalCount}
                      </span>
                    </div>

                    {/* Testimonial Quote */}
                    <p
                      className={`text-xs sm:text-[13px] lg:text-sm leading-relaxed text-balance line-clamp-4 ${
                        isCenter
                          ? 'font-medium text-[#0A0A0A] dark:text-[#FAFAFA]'
                          : 'font-normal text-[#374151] dark:text-[#D1D5DB]'
                      }`}
                    >
                      &ldquo;{item.quote}&rdquo;
                    </p>

                    {/* Client Identity — Initials Avatar, Name & Role */}
                    <div className="flex items-center gap-3 pt-4 border-t border-[#E5E7EB] dark:border-[#222225]">
                      <div
                        className={`w-8 h-8 rounded-full font-mono font-bold text-xs flex items-center justify-center shrink-0 border transition-colors ${
                          isCenter
                            ? 'bg-[#18181B] dark:bg-[#27272A] text-[#FFFFFF] border-[#27272A] dark:border-[#3F3F46]'
                            : 'bg-[#E5E7EB] dark:bg-[#1E1E22] text-[#374151] dark:text-[#A1A1AA] border-transparent'
                        }`}
                        aria-hidden="true"
                      >
                        {item.initials}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <cite
                          className={`not-italic text-xs font-bold truncate ${
                            isCenter
                              ? 'text-[#0A0A0A] dark:text-[#FAFAFA]'
                              : 'text-[#374151] dark:text-[#E5E7EB]'
                          }`}
                        >
                          {item.name}
                        </cite>
                        <span className="text-[11px] text-[#71717A] dark:text-[#9CA3AF] truncate">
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
                className={`transition-all duration-300 rounded-full focus:outline-none focus:ring-2 focus:ring-[#0A0A0A] dark:focus:ring-[#FFFFFF] focus:ring-offset-2 ${
                  isActive
                    ? 'w-6 h-1.5 bg-[#0A0A0A] dark:bg-[#FFFFFF]'
                    : 'w-1.5 h-1.5 bg-[#D1D5DB] dark:bg-[#3F3F46] hover:bg-[#9CA3AF]'
                }`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
