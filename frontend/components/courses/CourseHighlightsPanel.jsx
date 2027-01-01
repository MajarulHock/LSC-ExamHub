// ============================================================
// LSC ExamHub - Interactive Course Highlights Panel
// Clean emerald highlight design with interactive title emphasis
// and expandable "+1 highlight" / "+N highlights" control.
// ============================================================

'use client';

import React, { useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { parseFeatureList } from '../../lib/courseFeatures';

function HighlightLineText({ text }) {
  const colonIdx = text.indexOf(':');
  if (colonIdx > 1 && colonIdx < 48) {
    const lead = text.slice(0, colonIdx + 1);
    const rest = text.slice(colonIdx + 1);
    return (
      <span>
        <strong className="font-bold text-emerald-950">{lead}</strong>
        <span className="text-gray-700">{rest}</span>
      </span>
    );
  }
  return <span className="text-gray-700 font-medium">{text}</span>;
}

export default function CourseHighlightsPanel({
  features,
  title = 'Course Highlights',
  maxItems = 3,
  allowExpand = true,
  defaultExpanded = false,
  className = '',
}) {
  const items = parseFeatureList(features);
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (items.length === 0) return null;

  const limit = allowExpand ? maxItems : maxItems;
  const hasMore = limit > 0 && items.length > limit;
  const visibleItems = expanded || !hasMore ? items : items.slice(0, limit);
  const remainingCount = Math.max(0, items.length - limit);
  const remainingLabel =
    remainingCount === 1
      ? '+1 highlight'
      : `+${remainingCount} highlights`;

  return (
    <div
      data-testid="course-highlights-panel"
      className={`w-full rounded-xl bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/50 border border-emerald-200/80 p-3.5 text-left space-y-2.5 shadow-2xs ${className}`}
    >
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-emerald-100">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-4 rounded-full bg-emerald-600 flex-shrink-0" aria-hidden="true" />
          <span className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider">
            {title}
          </span>
        </div>
        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-full">
          {items.length} Key Point{items.length === 1 ? '' : 's'}
        </span>
      </div>

      <ul className="space-y-1.5 text-xs">
        {visibleItems.map((item, idx) => (
          <li
            key={idx}
            className="flex items-start gap-2.5 leading-snug rounded-lg px-2 py-1.5 -mx-1 transition-all duration-150 hover:bg-emerald-50/80 hover:translate-x-0.5 border border-transparent hover:border-emerald-200/70"
          >
            <span className="w-4 h-4 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 mt-0.5 shadow-2xs">
              <Check className="w-2.5 h-2.5 stroke-[3]" />
            </span>
            <div className="min-w-0 flex-1 break-words text-justify">
              <HighlightLineText text={item} />
            </div>
          </li>
        ))}
      </ul>

      {hasMore && allowExpand && (
        <button
          type="button"
          data-testid="course-highlights-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="w-full min-h-[34px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold transition-colors cursor-pointer shadow-2xs"
        >
          <span>{expanded ? 'Show fewer highlights' : `${remainingLabel} — Show all`}</span>
          {expanded ? (
            <ChevronUp className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
          )}
        </button>
      )}

      {hasMore && !allowExpand && (
        <p className="text-[11px] font-bold text-emerald-700 pl-1">
          {remainingLabel}
        </p>
      )}
    </div>
  );
}
