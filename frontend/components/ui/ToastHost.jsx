// ============================================================
// LSC ExamHub - Accessible Top-Layer Toast Notification Host
// Follows Modern Web Guidance: native popover="manual" with
// progressive enhancement fallback, assertive screen-reader
// live region, keyboard focus management, & 320px reflow.
// ============================================================

'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import { subscribeNotifications } from '../../lib/notify';

const TONE_MAP = {
  success: {
    wrap: 'bg-emerald-950 text-white border-emerald-700',
    iconClass: 'text-emerald-400',
    label: 'Success',
    Icon: CheckCircle2,
  },
  error: {
    wrap: 'bg-red-950 text-white border-red-700',
    iconClass: 'text-red-300',
    label: 'Error',
    Icon: XCircle,
  },
  warning: {
    wrap: 'bg-amber-950 text-amber-50 border-amber-700',
    iconClass: 'text-amber-300',
    label: 'Notice',
    Icon: AlertTriangle,
  },
  info: {
    wrap: 'bg-slate-900 text-white border-slate-700',
    iconClass: 'text-sky-300',
    label: 'Update',
    Icon: Info,
  },
};

export default function ToastHost() {
  const [toasts, setToasts] = useState([]);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');
  const pausedRef = useRef(false);
  const stackRef = useRef(null);
  const priorFocusRef = useRef(null);

  useEffect(() => {
    const timers = new Map();

    const scheduleRemoval = (item) => {
      if (!item.durationMs || item.durationMs <= 0) return;
      const timer = setTimeout(() => {
        if (pausedRef.current) {
          scheduleRemoval({ ...item, durationMs: 2000 });
          return;
        }
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
        timers.delete(item.id);
      }, item.durationMs);
      timers.set(item.id, timer);
    };

    const unsubscribe = subscribeNotifications((event) => {
      if (event.type === 'ADD' && event.item) {
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
          if (!stackRef.current?.contains(document.activeElement)) {
            priorFocusRef.current = document.activeElement;
          }
        }
        setToasts((prev) => [...prev.slice(-4), event.item]);
        setLiveAnnouncement(event.item.message);
        if (typeof document !== 'undefined' && typeof document.ariaNotify === 'function') {
          try {
            document.ariaNotify(event.item.message);
          } catch (_) {
            // Fallback assertive live region handles announcement cleanly
          }
        }
        scheduleRemoval(event.item);
      } else if (event.type === 'REMOVE') {
        const timer = timers.get(event.id);
        if (timer) clearTimeout(timer);
        timers.delete(event.id);
        setToasts((prev) => prev.filter((t) => t.id !== event.id));
      }
    });

    return () => {
      unsubscribe();
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  // Promote toast stack into native browser Top Layer when Popover API is available
  useEffect(() => {
    const el = stackRef.current;
    if (!el || typeof HTMLElement === 'undefined') return;
    const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
    if (!supportsPopover) return;

    if (!el.hasAttribute('popover')) {
      el.setAttribute('popover', 'manual');
    }

    try {
      if (toasts.length > 0 && !el.matches(':popover-open')) {
        el.showPopover();
      } else if (toasts.length === 0 && el.matches(':popover-open')) {
        el.hidePopover();
      }
    } catch (_) {
      // Non-popover fallback stays positioned via fixed layout
    }
  }, [toasts.length]);

  const handleDismiss = (id, index) => {
    const wasFocusedInside =
      typeof document !== 'undefined' &&
      stackRef.current?.contains(document.activeElement);

    const remaining = toasts.filter((t) => t.id !== id);
    setToasts(remaining);

    if (wasFocusedInside && typeof document !== 'undefined') {
      requestAnimationFrame(() => {
        if (remaining.length > 0) {
          const nextBtn = stackRef.current?.querySelector('button[data-toast-close]');
          if (nextBtn instanceof HTMLElement) {
            nextBtn.focus();
            return;
          }
        }
        if (priorFocusRef.current instanceof HTMLElement && document.contains(priorFocusRef.current)) {
          priorFocusRef.current.focus();
        }
      });
    }
  };

  return (
    <>
      <p className="sr-only">Screen reader notifications</p>
      <div id="lsc-toast-live" aria-live="assertive" aria-atomic="true" className="sr-only">
        {liveAnnouncement}
      </div>

      <div
        ref={stackRef}
        role="region"
        aria-label="Notifications"
        onMouseEnter={() => {
          pausedRef.current = true;
        }}
        onMouseLeave={() => {
          pausedRef.current = false;
        }}
        onFocusCapture={() => {
          pausedRef.current = true;
        }}
        onBlurCapture={(e) => {
          if (!stackRef.current?.contains(e.relatedTarget)) {
            pausedRef.current = false;
          }
        }}
        className={`lsc-toast-region fixed top-4 right-4 z-[9999] m-0 border-0 bg-transparent p-0 flex flex-col gap-2.5 w-[min(24rem,calc(100vw-2rem))] pointer-events-none ${
          toasts.length === 0 ? 'hidden' : ''
        }`}
      >
        {toasts.map((toast, idx) => {
          const style = TONE_MAP[toast.tone] || TONE_MAP.info;
          const Icon = style.Icon;
          return (
            <div
              key={toast.id}
              className={`lsc-toast-card pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-xl text-xs leading-relaxed ${style.wrap}`}
            >
              <Icon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${style.iconClass}`} aria-hidden="true" />
              <div className="flex-1 min-w-0 break-words">
                <span className="font-extrabold uppercase tracking-wider text-[10px] opacity-80 block mb-0.5">
                  {toast.title || style.label}
                </span>
                <p className="font-medium text-xs leading-snug">{toast.message}</p>
              </div>
              <button
                type="button"
                data-toast-close="true"
                onClick={() => handleDismiss(toast.id, idx)}
                aria-label="Close notification"
                className="flex-shrink-0 rounded-lg p-1 text-white/75 hover:text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
