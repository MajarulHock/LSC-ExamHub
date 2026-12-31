'use client';

import React, { useMemo } from 'react';
import {
  renderMathSegment,
  formatQuestionHtml,
  stripToPlainText,
} from '../../lib/questionFormatter';

export { renderMathSegment, formatQuestionHtml, stripToPlainText };

/**
 * FormattedQuestionText Component
 * Renders bold, underline, italic, nested math/LaTeX equations, and tables safely.
 */
export default function FormattedQuestionText({
  text = '',
  className = '',
  compact = false,
  clamp = false,
}) {
  const formattedHtml = useMemo(() => formatQuestionHtml(text), [text]);

  if (!text) return null;

  if (compact) {
    const plain = stripToPlainText(text);
    return <span className={className}>{plain}</span>;
  }

  return (
    <div
      className={`question-formatted-content ${className} ${clamp ? 'line-clamp-2' : ''}`}
      dangerouslySetInnerHTML={{ __html: formattedHtml }}
    />
  );
}
