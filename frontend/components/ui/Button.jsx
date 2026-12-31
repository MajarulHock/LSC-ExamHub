// ============================================================
// LSC ExamHub - Reusable Button Component
// ============================================================

import React from 'react';

export default function Button({
  children,
  type = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  className = '',
  onClick,
  ...props
}) {
  const baseStyles = 'inline-flex items-center justify-center font-medium transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 rounded-lg cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none';
  const hasCustomBg = /(?:^|\s)bg-/.test(className || '');

  const variants = {
    primary: hasCustomBg
      ? 'shadow-sm focus:ring-2 focus:ring-offset-2 focus:ring-emerald-600'
      : 'dynamic-btn-primary shadow-sm focus:ring-2 focus:ring-offset-2',
    secondary: 'bg-blue-600 hover:bg-blue-700 text-white shadow-sm focus:ring-blue-500',
    outline: hasCustomBg
      ? 'border border-gray-300 shadow-xs focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500'
      : 'border border-gray-300 dynamic-btn-secondary text-gray-700 focus:ring-2 focus:ring-offset-2',
    light: 'bg-white hover:bg-gray-50 text-slate-900 border border-gray-200 shadow-sm focus:ring-emerald-500',
    darkOutline: 'bg-white/10 hover:bg-white/20 text-white border border-white/25 focus:ring-white',
    danger: 'bg-red-600 hover:bg-red-700 text-white shadow-sm focus:ring-red-500',
    ghost: 'text-gray-600 hover:bg-gray-100 focus:ring-gray-400',
    success: 'bg-green-600 hover:bg-green-700 text-white shadow-sm focus:ring-green-500',
  };

  const sizes = {
    xs: 'text-xs px-3 py-1.5 min-h-[36px] sm:min-h-[30px] gap-1.5 leading-snug',
    sm: 'text-sm sm:text-xs px-3.5 py-2 min-h-[42px] sm:min-h-[36px] gap-2 leading-snug',
    md: 'text-sm px-4 py-2.5 min-h-[44px] sm:min-h-[40px] gap-2 leading-snug',
    lg: 'text-base px-6 py-3 min-h-[48px] gap-2.5 leading-snug',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`${baseStyles} ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading && (
        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
        </svg>
      )}
      {children}
    </button>
  );
}
