'use client';

import React, { useMemo } from 'react';
import { resolveBackendAssetUrl } from '../../lib/api';
import { extractUrlsFromText, isSafeUrlForUse } from '../../lib/linkSafety';

export function resolveAnnouncementImageUrl(url) {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed.startsWith('/uploads/') && !isSafeUrlForUse(trimmed)) {
    return '';
  }
  return resolveBackendAssetUrl(trimmed);
}

export function sanitizeAnnouncementHtml(rawHtml) {
  if (!rawHtml) return '';
  let str = String(rawHtml);

  // Strip dangerous tags and event handlers
  str = str.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
  str = str.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');
  str = str.replace(/<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi, '');
  str = str.replace(/<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi, '');
  str = str.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');
  str = str.replace(/\son\w+\s*=\s*(?:'[^']*'|"[^"]*"|[^\s>]+)/gi, '');
  str = str.replace(/(href|src)\s*=\s*['"]\s*javascript:[^'"]*['"]/gi, '');
  str = str.replace(/expression\s*\([^)]*\)/gi, '');
  str = str.replace(/url\s*\([^)]*\)/gi, '');
  str = str.replace(/\u200B/g, '');

  // Neutralize any vulgar or unsafe links embedded in HTML content before rendering
  for (const candidateUrl of extractUrlsFromText(str)) {
    if (!isSafeUrlForUse(candidateUrl)) {
      str = str.split(candidateUrl).join('#blocked-unsafe-link');
    }
  }

  // If plain text without HTML tags was stored, convert newlines to <br />
  const hasHtmlTags = /<\/?[a-z][\s\S]*>/i.test(str);
  if (!hasHtmlTags) {
    str = str.replace(/\r?\n/g, '<br />');
  }

  return str;
}

export function stripAnnouncementHtml(rawHtml) {
  if (!rawHtml) return '';
  return String(rawHtml)
    .replace(/\u200B/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[^>]+(>|$)/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function AnnouncementRichContent({
  html = '',
  className = '',
  compact = false,
  clamp = false,
}) {
  const cleanHtml = useMemo(() => sanitizeAnnouncementHtml(html), [html]);

  if (!html) return null;

  if (compact) {
    return <span className={className}>{stripAnnouncementHtml(html)}</span>;
  }

  return (
    <div
      className={`announcement-rich-content break-words leading-relaxed ${clamp ? 'line-clamp-2' : ''} ${className}`}
      dangerouslySetInnerHTML={{ __html: cleanHtml }}
    />
  );
}
