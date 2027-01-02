// ============================================================
// LSC ExamHub - Safe Non-Overlapping Background Polling Hook
// Prevents mobile UI freezes by enforcing an in-flight mutex,
// visibility gating, and burst-debounce across focus events.
// ============================================================

'use client';

import { useEffect, useRef } from 'react';

export function useSafePolling(
  callback,
  intervalMs = 30000,
  {
    enabled = true,
    pauseWhenHidden = true,
    refreshOnFocus = true,
    minGapMs = 6000,
  } = {}
) {
  const callbackRef = useRef(callback);
  const inFlightRef = useRef(false);
  const lastCompletedRef = useRef(0);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!enabled) return undefined;

    const runSafe = async (force = false) => {
      if (typeof document !== 'undefined' && pauseWhenHidden && document.visibilityState === 'hidden') {
        return;
      }
      if (inFlightRef.current) return;

      const now = Date.now();
      if (!force && lastCompletedRef.current > 0 && now - lastCompletedRef.current < minGapMs) {
        return;
      }

      inFlightRef.current = true;
      try {
        await callbackRef.current?.();
      } catch {
        // Callers handle/log their own errors safely
      } finally {
        inFlightRef.current = false;
        lastCompletedRef.current = Date.now();
      }
    };

    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;

    const effectiveInterval = isCoarsePointer
      ? Math.max(intervalMs, 25000)
      : Math.max(intervalMs, 10000);

    const timer = setInterval(() => {
      runSafe(false);
    }, effectiveInterval);

    const handleVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      runSafe(false);
    };

    if (refreshOnFocus && typeof window !== 'undefined') {
      window.addEventListener('focus', handleVisibilityOrFocus, { passive: true });
    }
    if (pauseWhenHidden && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityOrFocus, { passive: true });
    }

    return () => {
      clearInterval(timer);
      if (refreshOnFocus && typeof window !== 'undefined') {
        window.removeEventListener('focus', handleVisibilityOrFocus);
      }
      if (pauseWhenHidden && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      }
    };
  }, [enabled, intervalMs, pauseWhenHidden, refreshOnFocus, minGapMs]);
}

export default useSafePolling;
