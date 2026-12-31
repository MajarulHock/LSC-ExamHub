'use client';

import React from 'react';

/**
 * Semantic Skeleton Placeholders (Modern Web Guidance)
 * Uses surface-aware tones, aria-busy="true", inert placeholders,
 * reduced-motion safe CSS shimmer, and forced-colors safe blocks.
 */
export function SkeletonBlock({ className = '' }) {
  return <div aria-hidden="true" className={`skeleton-block ${className}`} />;
}

export function DashboardKpiSkeleton({ count = 4 }) {
  return (
    <div
      className="skeleton-region grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5"
      aria-busy="true"
      aria-label="Loading overview metrics"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white rounded-card border border-gray-200 p-3.5 sm:p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-8 w-8 rounded-lg" />
          </div>
          <SkeletonBlock className="h-8 w-16" />
          <div className="flex items-center justify-between gap-2 pt-1">
            <SkeletonBlock className="h-3 w-24" />
            <SkeletonBlock className="h-3 w-10" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CourseGridSkeleton({ count = 3 }) {
  return (
    <div
      className="skeleton-region flex flex-wrap justify-center gap-6 sm:gap-8"
      aria-busy="true"
      aria-label="Loading programs"
    >
      {Array.from({ length: count }).map((_, n) => (
        <div
          key={n}
          className="w-full sm:w-[340px] md:w-[380px] bg-white rounded-2xl p-6 shadow-xs border border-gray-200 space-y-4"
        >
          <SkeletonBlock className="h-5 w-24 mx-auto" />
          <SkeletonBlock className="h-7 w-4/5 mx-auto" />
          <SkeletonBlock className="h-14 w-full" />
          <div className="flex items-center justify-between pt-3 border-t border-gray-100">
            <SkeletonBlock className="h-8 w-24" />
            <SkeletonBlock className="h-9 w-28 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ResultListSkeleton({ count = 3 }) {
  return (
    <div
      className="skeleton-region space-y-3"
      aria-busy="true"
      aria-label="Loading items"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="bg-white rounded-card border border-gray-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <SkeletonBlock className="h-5 w-20 rounded-full" />
              <SkeletonBlock className="h-4 w-28" />
            </div>
            <SkeletonBlock className="h-5 w-2/3" />
            <SkeletonBlock className="h-3.5 w-1/2" />
          </div>
          <SkeletonBlock className="h-9 w-28 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }) {
  return (
    <div
      className="skeleton-region bg-white rounded-card border border-gray-200 overflow-hidden"
      aria-busy="true"
      aria-label="Loading table records"
    >
      <div className="p-4 border-b border-gray-100 flex items-center justify-between gap-3">
        <SkeletonBlock className="h-5 w-40" />
        <SkeletonBlock className="h-8 w-36 rounded-lg" />
      </div>
      <div className="divide-y divide-gray-100 p-4 space-y-3">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 first:pt-0">
            {Array.from({ length: cols }).map((__, c) => (
              <SkeletonBlock key={c} className={`h-4 ${c === 0 ? 'w-3/4' : 'w-full'}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div
      className="skeleton-region grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8"
      aria-busy="true"
      aria-label="Loading analytics charts"
    >
      <div className="lg:col-span-8 bg-white rounded-card border border-gray-200 p-6 space-y-4">
        <SkeletonBlock className="h-5 w-52" />
        <SkeletonBlock className="h-64 w-full rounded-xl" />
      </div>
      <div className="lg:col-span-4 bg-white rounded-card border border-gray-200 p-6 space-y-4">
        <SkeletonBlock className="h-5 w-40" />
        <SkeletonBlock className="h-52 w-52 mx-auto rounded-full" />
      </div>
    </div>
  );
}
