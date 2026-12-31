// ============================================================
// LSC ExamHub - Universal Top Navigation Progress Bar
// Provides instantaneous 0ms feedback on all page transitions
// ============================================================

'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

export default function NavigationProgressBar() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  // Complete progress on route change completion
  useEffect(() => {
    if (visible) {
      setProgress(100);
      const timer = setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [pathname, searchParams]);

  // Global click listener to start progress instantaneously on link clicks
  useEffect(() => {
    let advanceTimer = null;
    const handleDocumentClick = (e) => {
      // Find nearest anchor tag
      const anchor = e.target.closest('a');
      if (!anchor) return;

      const href = anchor.getAttribute('href');
      const target = anchor.getAttribute('target');

      // Only trigger for internal, same-origin relative links
      if (
        href &&
        href.startsWith('/') &&
        !href.startsWith('//') &&
        !href.startsWith('#') &&
        target !== '_blank'
      ) {
        const currentFullPath = `${window.location.pathname}${window.location.search}`;
        if (href === currentFullPath) return;

        // Instant 0ms response
        setVisible(true);
        setProgress(28);

        if (advanceTimer) clearTimeout(advanceTimer);
        advanceTimer = setTimeout(() => {
          setProgress((prev) => (prev > 0 && prev < 80 ? 72 : prev));
        }, 120);
      }
    };

    document.addEventListener('click', handleDocumentClick, { capture: true });
    return () => {
      if (advanceTimer) clearTimeout(advanceTimer);
      document.removeEventListener('click', handleDocumentClick, { capture: true });
    };
  }, []);

  if (!visible && progress === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 left-0 right-0 h-[2.5px] z-[9999999] pointer-events-none overflow-hidden bg-transparent"
    >
      <div
        className="h-full bg-gradient-to-r from-emerald-600 via-teal-400 to-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.8)] transition-all duration-200 ease-out"
        style={{
          width: `${progress}%`,
          opacity: progress === 100 ? 0 : 1,
          transition: progress === 100 ? 'width 150ms ease-out, opacity 200ms ease-in' : 'width 200ms ease-out',
        }}
      />
    </div>
  );
}
