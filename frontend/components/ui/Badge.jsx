// ============================================================
// LSC ExamHub - Reusable Badge Component
// ============================================================

import React from 'react';

export default function Badge({
  children,
  variant = 'default',
  size = 'md',
  className = '',
}) {
  const variants = {
    default: 'bg-gray-100 text-gray-800 border-gray-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-200',
    danger: 'bg-red-50 text-red-800 border-red-200',
    info: 'bg-blue-50 text-blue-800 border-blue-200',
    purple: 'bg-purple-50 text-purple-800 border-purple-200',
    glassDefault: 'bg-white/15 text-white border-white/25 font-semibold tracking-wide',
    glassSuccess: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/40 font-semibold tracking-wide',
    glassInfo: 'bg-sky-400/20 text-sky-100 border-sky-300/40 font-semibold tracking-wide',
    glassWarning: 'bg-amber-400/20 text-amber-100 border-amber-300/40 font-semibold tracking-wide',
    glassDanger: 'bg-red-400/20 text-red-100 border-red-300/40 font-semibold tracking-wide',
    ACTIVE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
    QUEUED: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    VERIFIED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    REJECTED: 'bg-red-50 text-red-800 border-red-200',
    SUSPENDED: 'bg-red-50 text-red-800 border-red-200',
    PASSED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    FAILED: 'bg-red-50 text-red-800 border-red-200',
    ENDED: 'bg-slate-100 text-slate-700 border-slate-300',
    PUBLISHED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    LIVE: 'bg-red-100 text-red-700 border-red-300 font-bold',
    SCHEDULED: 'bg-blue-50 text-blue-800 border-blue-200',
  };

  const sizes = {
    sm: 'text-[11px] px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1.5',
  };

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full border ${
        variants[variant] || variants.default
      } ${sizes[size] || sizes.md} ${className}`}
    >
      {variant === 'LIVE' && (
        <span className="w-1.5 h-1.5 rounded-full bg-red-600 mr-1.5 animate-ping"></span>
      )}
      {children}
    </span>
  );
}
