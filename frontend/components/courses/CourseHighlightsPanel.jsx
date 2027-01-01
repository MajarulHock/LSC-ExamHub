// ============================================================
// LSC ExamHub - Compact Course Highlights & Privileges Panel
// Displays why students choose a course across public & student views.
// ============================================================

'use client';

import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { parseFeatureList } from '../../lib/courseFeatures';

export default function CourseHighlightsPanel({
  features,
  title = 'Highlights & Privileges',
  maxItems = 6,
  className = '',
}) {
  const items = parseFeatureList(features);
  if (items.length === 0) return null;

  const visibleItems = maxItems > 0 ? items.slice(0, maxItems) : items;
  const remainingCount = items.length - visibleItems.length;

  return (
    <div
      data-testid="course-highlights-panel"
      className={`w-full rounded-xl bg-emerald-50/50 border border-emerald-100 p-3.5 text-left space-y-2 ${className}`}
    >
      <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-emerald-900 uppercase tracking-wider">
        <Sparkles className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
        <span>{title}</span>
      </div>

      <ul className="space-y-1.5 text-xs text-gray-700">
        {visibleItems.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2 leading-snug">
            <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
            <span className="break-words min-w-0">{item}</span>
          </li>
        ))}
      </ul>

      {remainingCount > 0 && (
        <p className="text-[11px] font-semibold text-emerald-700 pl-5">
          +{remainingCount} more included privilege{remainingCount === 1 ? '' : 's'}
        </p>
      )}
    </div>
  );
}
