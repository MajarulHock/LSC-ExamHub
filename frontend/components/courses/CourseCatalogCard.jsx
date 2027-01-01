// ============================================================
// LSC ExamHub - Interactive Public Course Card
// Equal-height top-aligned layout, justified description preview,
// interactive Course Highlights panel, accessible small Course Details
// modal pop-up, and direct enrollment pre-selection.
// ============================================================

'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import Card from '../ui/Card';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import PriceDisplay from '../ui/PriceDisplay';
import CourseHighlightsPanel from './CourseHighlightsPanel';
import { Clock, ArrowRight, GraduationCap, FileText, BookOpen } from 'lucide-react';
import { parseFeatureList } from '../../lib/courseFeatures';

export default function CourseCatalogCard({
  course,
  ctaText = 'Enroll Now',
  maxInitialHighlights = 3,
  priceSize = 'md',
  className = '',
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  const descriptionText = String(course?.description || '').trim();
  const parsedHighlights = parseFeatureList(course?.features);
  const hasDetailsContent =
    Boolean(descriptionText) ||
    parsedHighlights.length > 0 ||
    Boolean(course?.duration) ||
    Boolean(course?.classLevel);
  const enrollHref = course?.id ? `/register?courseId=${encodeURIComponent(course.id)}` : '/register';

  return (
    <>
      <Card
        hover
        className={`w-full !p-0 overflow-hidden flex flex-col border border-emerald-100/90 bg-white rounded-2xl shadow-subtle hover:shadow-card transition-all duration-200 ${className}`}
      >
        {/* Top Emerald Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-600 via-teal-500 to-emerald-700 flex-shrink-0" />

        {/* Card Body - Top Aligned so Highlights align across cards; extra space rests at bottom */}
        <div className="p-5 sm:p-6 flex-1 flex flex-col justify-start">
          {/* Top Metadata Pills */}
          <div className="min-h-[30px] flex flex-wrap items-center justify-center gap-2 mb-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-[11px] font-bold text-emerald-800 whitespace-nowrap">
              <Clock className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
              <span>{course.duration || 'Flexible Duration'}</span>
            </span>
            {course.classLevel && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                <GraduationCap className="w-3.5 h-3.5 text-slate-600 flex-shrink-0" />
                <span>{course.classLevel}</span>
              </span>
            )}
          </div>

          {/* Course Title */}
          <h3 className="text-lg font-extrabold text-gray-900 leading-snug text-center tracking-tight mb-3 min-h-[28px]">
            {course.name}
          </h3>

          {/* Justified Description Preview + Simple Show Details Modal Trigger */}
          <div className="mb-4 flex flex-col">
            <p className="text-[13px] text-gray-600 leading-[21px] text-justify line-clamp-3 min-h-[63px]">
              {descriptionText ||
                'Comprehensive academic coaching program structured with interactive live sessions, curated notes, and evaluation assessments.'}
            </p>
            {hasDetailsContent && (
              <div className="mt-2.5 flex items-center justify-start">
                <button
                  type="button"
                  data-testid="course-show-details-btn"
                  aria-haspopup="dialog"
                  onClick={() => setDetailsOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[32px] rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/90 text-[11px] font-bold text-emerald-800 hover:text-emerald-950 transition-colors cursor-pointer shadow-2xs"
                >
                  <FileText className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                  <span>Show Details</span>
                </button>
              </div>
            )}
          </div>

          {/* Interactive Course Highlights Panel (Top-Aligned directly under overview) */}
          {parsedHighlights.length > 0 && (
            <div className="pt-0.5">
              <CourseHighlightsPanel
                features={course.features}
                title="Course Highlights"
                maxItems={maxInitialHighlights}
                allowExpand
              />
            </div>
          )}

          {/* Flex spacer pushes any remaining blank space strictly below highlights to the bottom */}
          <div className="flex-1" />
        </div>

        {/* Pricing & Direct Course Enrollment Footer */}
        <div className="px-5 sm:px-6 py-4 bg-gray-50/80 border-t border-gray-100 flex items-center justify-between gap-3 flex-shrink-0">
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

      {/* Small Pop-up Screen showing Full Justified Course Details & What We Offer */}
      <Modal
        isOpen={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        title={course.name}
        subtitle="Full Course Details & What We Offer"
        size="sm"
        footer={
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">
                Course Fee
              </span>
              <PriceDisplay item={course} size="sm" priceClassName="text-gray-900" />
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setDetailsOpen(false)}
              >
                Close
              </Button>
              <Link href={enrollHref} onClick={() => setDetailsOpen(false)}>
                <Button size="sm" data-testid={`modal-enroll-course-${course.id}`}>
                  {ctaText}
                  <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </Link>
            </div>
          </div>
        }
      >
        <div data-testid="course-details-modal-body" className="space-y-4">
          {/* Course Metadata Badges */}
          <div className="flex flex-wrap items-center gap-2">
            {course.code && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-gray-100 border border-gray-200 text-[11px] font-mono font-semibold text-gray-700">
                {course.code}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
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

          {/* Full Justified Course Description */}
          <div className="rounded-xl bg-slate-50/80 border border-slate-200/80 p-3.5 space-y-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                Course Description
              </h4>
            </div>
            <p className="text-[13px] text-gray-700 leading-relaxed whitespace-pre-line text-justify">
              {descriptionText ||
                'This structured learning program combines foundational concept clarity, guided practice sessions, curated notes, and regular test evaluations so students achieve exam mastery with confidence.'}
            </p>
          </div>

          {/* Complete Course Highlights / Offerings */}
          {parsedHighlights.length > 0 && (
            <CourseHighlightsPanel
              features={course.features}
              title="What This Course Offers"
              maxItems={0}
              allowExpand={false}
            />
          )}
        </div>
      </Modal>
    </>
  );
}
