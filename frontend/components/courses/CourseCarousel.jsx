// ============================================================
// LSC ExamHub - Responsive Course Showcase Carousel
// Mobile: Native scroll-snap sliding card deck with controls & markers.
// Desktop (md+): Centered responsive multi-column card layout.
// ============================================================

'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import CourseCatalogCard from './CourseCatalogCard';

export default function CourseCarousel({
  courses = [],
  ariaLabel = 'Available Courses',
  ctaText = 'Enroll Now',
  maxInitialHighlights = 3,
  priceSize = 'md',
}) {
  const trackRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [statusMessage, setStatusMessage] = useState('');
  const pendingTargetRef = useRef(null);
  const scrollDebounceRef = useRef(null);

  const count = courses.length;

  const getNearestSlideIndex = useCallback(() => {
    const track = trackRef.current;
    if (!track || count === 0) return 0;
    const slides = Array.from(track.children);
    if (slides.length === 0) return 0;

    const trackCenter = track.scrollLeft + track.clientWidth / 2;
    let bestIdx = 0;
    let bestDist = Infinity;
    slides.forEach((slide, idx) => {
      const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
      const dist = Math.abs(slideCenter - trackCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }, [count]);

  const scrollToSlide = useCallback(
    (targetIdx) => {
      const track = trackRef.current;
      if (!track || count === 0) return;
      const wrappedIdx = ((targetIdx % count) + count) % count;
      const slide = track.children[wrappedIdx];
      if (!slide) return;

      pendingTargetRef.current = wrappedIdx;
      setActiveIndex(wrappedIdx);

      const targetLeft = slide.offsetLeft - (track.clientWidth - slide.offsetWidth) / 2;
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

      track.scrollTo({
        left: Math.max(0, targetLeft),
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    },
    [count]
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track || count <= 1) return undefined;

    let rafId = null;

    const handleScroll = () => {
      if (pendingTargetRef.current !== null) {
        if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
        scrollDebounceRef.current = setTimeout(() => {
          const settled = getNearestSlideIndex();
          pendingTargetRef.current = null;
          setActiveIndex((prev) => {
            if (prev !== settled) {
              setStatusMessage(`Slide ${settled + 1} of ${count}`);
            }
            return settled;
          });
        }, 140);
        return;
      }

      if (rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          const nearest = getNearestSlideIndex();
          setActiveIndex((prev) => (prev !== nearest ? nearest : prev));
        });
      }

      if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
      scrollDebounceRef.current = setTimeout(() => {
        const settled = getNearestSlideIndex();
        setActiveIndex((prev) => {
          if (prev !== settled) {
            setStatusMessage(`Slide ${settled + 1} of ${count}`);
          }
          return settled;
        });
      }, 140);
    };

    const handleScrollEnd = () => {
      if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
      const settled = getNearestSlideIndex();
      pendingTargetRef.current = null;
      setActiveIndex((prev) => {
        if (prev !== settled) {
          setStatusMessage(`Slide ${settled + 1} of ${count}`);
        }
        return settled;
      });
    };

    track.addEventListener('scroll', handleScroll, { passive: true });
    if ('onscrollend' in window) {
      track.addEventListener('scrollend', handleScrollEnd, { passive: true });
    }

    return () => {
      track.removeEventListener('scroll', handleScroll);
      if ('onscrollend' in window) {
        track.removeEventListener('scrollend', handleScrollEnd);
      }
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (scrollDebounceRef.current) clearTimeout(scrollDebounceRef.current);
    };
  }, [count, getNearestSlideIndex]);

  if (count === 0) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label={ariaLabel}
      className="relative w-full min-w-0"
    >
      {/* Mobile Slide Controls Bar (Hidden on md+ desktop where full grid is shown) */}
      {count > 1 && (
        <div className="flex md:hidden items-center justify-between gap-2 mb-3 px-1">
          <span className="text-[11px] font-bold text-gray-500">
            Slide {activeIndex + 1} of {count} • Swipe cards
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="course-carousel-prev"
              aria-label="Previous course slide"
              onClick={() => scrollToSlide(activeIndex - 1)}
              className="min-w-[36px] min-h-[36px] rounded-full bg-white border border-gray-200 text-gray-700 hover:bg-emerald-50 hover:text-emerald-800 inline-flex items-center justify-center shadow-2xs transition-colors cursor-pointer touch-manipulation"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              data-testid="course-carousel-next"
              aria-label="Next course slide"
              onClick={() => scrollToSlide(activeIndex + 1)}
              className="min-w-[36px] min-h-[36px] rounded-full bg-white border border-gray-200 text-gray-700 hover:bg-emerald-50 hover:text-emerald-800 inline-flex items-center justify-center shadow-2xs transition-colors cursor-pointer touch-manipulation"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Sliding Snap Track on Mobile -> Equal-Height Responsive Grid on Desktop */}
      <div
        ref={trackRef}
        tabIndex={0}
        role="group"
        aria-label="Course slides"
        data-testid="course-carousel-track"
        className={`flex items-stretch gap-4 overflow-x-auto snap-x snap-mandatory overscroll-x-contain pb-3 md:pb-0 md:overflow-visible md:snap-none md:grid md:auto-rows-fr md:gap-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden focus:outline-none touch-manipulation ${
          count === 1
            ? 'md:grid-cols-1 md:max-w-[390px] md:mx-auto'
            : count === 2
              ? 'md:grid-cols-2 md:max-w-[820px] md:mx-auto'
              : 'md:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {courses.map((course, idx) => (
          <div
            key={course.id || idx}
            role="group"
            aria-roledescription="slide"
            aria-label={`${idx + 1} of ${count}`}
            className="snap-center flex-shrink-0 w-[85vw] max-w-[340px] sm:w-[340px] md:w-full md:max-w-none flex"
          >
            <CourseCatalogCard
              course={course}
              ctaText={ctaText}
              maxInitialHighlights={maxInitialHighlights}
              priceSize={priceSize}
            />
          </div>
        ))}
      </div>

      {/* Mobile Marker Dots (WCAG-compliant touch spacing + non-color active width indicator) */}
      {count > 1 && (
        <nav
          aria-label="Choose a course slide"
          className="flex md:hidden items-center justify-center gap-1.5 mt-2"
        >
          {courses.map((course, idx) => {
            const isActive = activeIndex === idx;
            return (
              <button
                key={course.id || idx}
                type="button"
                aria-label={`Go to course ${idx + 1}: ${course.name}`}
                aria-current={isActive ? 'true' : undefined}
                onClick={() => scrollToSlide(idx)}
                className="p-1.5 flex items-center justify-center cursor-pointer touch-manipulation"
              >
                <span
                  className={`block h-2.5 rounded-full transition-all duration-200 ${
                    isActive
                      ? 'w-6 bg-emerald-700 ring-2 ring-emerald-200'
                      : 'w-2.5 bg-gray-300 hover:bg-gray-400'
                  }`}
                />
              </button>
            );
          })}
        </nav>
      )}

      {/* Polite Screen Reader Announcement for Settled Slide Changes */}
      <p className="sr-only" role="status" aria-live="polite">
        {statusMessage}
      </p>
    </section>
  );
}
