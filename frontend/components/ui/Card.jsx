// ============================================================
// LSC ExamHub - Reusable Card Component
// ============================================================

import React from 'react';

export default function Card({
  children,
  className = '',
  hover = false,
  onClick,
  ...props
}) {
  return (
    <div
      onClick={onClick}
      className={`bg-white rounded-xl border border-gray-200/80 shadow-subtle p-5 ${
        hover ? 'transition-all duration-200 hover:shadow-card hover:border-gray-300' : ''
      } ${onClick ? 'cursor-pointer' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
