// ============================================================
// LSC ExamHub - Interactive Public Course Card
// Features top highlight accent, expandable "Read more" description,
// interactive Course Highlights panel, and direct course pre-selection.
// ============================================================

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Card from '../ui/Card';
import Button from '../ui/Button';
import PriceDisplay from '../ui/PriceDisplay';
import CourseHighlightsPanel from './CourseHighlightsPanel';
import { Clock, ArrowRight, ChevronDown, ChevronUp, GraduationCap } from 'lucide-react';

export default function CourseCatalogCard({
  course,
  ctaText = 'Enroll Now',
  maxInitialHighlights = 3,
  priceSize = 'md',
  className = '',
}) {
  const [descExpanded, setDescExpanded] = useState(false);

  const descriptionText = String(course?.description || '').trim();
  const isLongDescription = descriptionText.length > 125;
  const enrollHref = course?.id ? `/register?courseId=${encodeURIComponent(course.id)}` : '/register';

  return (
    <Card
      hover
      className={`!p-0 overflow-hidden flex flex-col justify-between border border-emerald-100/90 bg-white rounded-2xl shadow-subtle hover:shadow-card transition-all duration-200 ${className}`}
    >
      {/* Top Emerald Accent Strip */}
      <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-700" />

      <div className="p-5 sm:p-6 flex-1 flex flex-col">
        {/* Top Metadata Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-bold text-emerald-800">
            <Clock className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
            <span>{course.duration || 'Flexible Duration'}</span>
          </span>
          {course.classLevel && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
              <GraduationCap className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
              <span>{course.classLevel}</span>
            </span>
          )}
        </div>

        {/* Course Title */}
        <h3 className="text-lg font-extrabold text-gray-900 leading-snug text-center tracking-tight mb-2.5">
          {course.name}
        </h3>

        {/* Expandable Course Description with Read More */}
        {descriptionText && (
          <div className="mb-4 text-center">
            <p
              className={`text-xs sm:text-[13px] text-gray-600 leading-relaxed transition-all ${
                descExpanded ? '' : 'line-clamp-3'
              }`}
            >
              {descriptionText}
            </p>
            {isLongDescription && (
              <button
                type="button"
                data-testid="course-read-more-btn"
                aria-expanded={descExpanded}
                onClick={() => setDescExpanded((prev) => !prev)}
                className="mt-1.5 inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg text-[11px] font-bold text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 transition-colors cursor-pointer"
              >
                <span>{descExpanded ? 'Show less' : 'Read more'}</span>
                {descExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        )}

        {/* Interactive Course Highlights Panel */}
        {course.features && (
          <div className="mt-auto pt-1">
            <CourseHighlightsPanel
              features={course.features}
              title="Course Highlights"
              maxItems={maxInitialHighlights}
              allowExpand
            />
          </div>
        )}
      </div>

      {/* Pricing & Direct Course Enrollment Footer */}
      <div className="px-5 sm:px-6 py-4 bg-gray-50/80 border-t border-gray-100 flex items-center justify-between gap-3">
        <div className="text-left min-w-0">
          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">
            Course Fee
          </span>
          <PriceDisplay item={course} size={priceSize} priceClassName="text-gray-900" />
        </div>
        <Link href={enrollHref} className="flex-shrink-0">
          <Button size="sm" data-testid={`enroll-course-${course.id}`}>
            {ctaText}
            <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
          </Button>
        </Link>
      </div>
    </Card>
  );
}
