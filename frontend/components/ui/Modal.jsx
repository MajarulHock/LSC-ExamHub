// ============================================================
// LSC ExamHub - Reusable Modal Component
// ============================================================

'use client';

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

const SIZE_CLASS_MAP = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
  '2xl': 'max-w-6xl',
  full: 'max-w-7xl',
};

export default function Modal({
  isOpen,
  open,
  onClose,
  title,
  subtitle,
  footer,
  children,
  size,
  maxWidth,
  closeOnBackdropClick = true,
}) {
  const isModalOpen = Boolean(isOpen !== undefined ? isOpen : open);
  const resolvedMaxWidth = maxWidth || (size && SIZE_CLASS_MAP[size]) || 'max-w-xl';
  const titleId = useId();
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !isModalOpen) return undefined;

    dialog.setAttribute('closedby', closeOnBackdropClick ? 'any' : 'closerequest');

    if (!dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Fallback guard if element detaches mid-frame
      }
    }

    const supportsClosedBy =
      typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;

    let pressedOutside = false;
    const isPointOutsideDialog = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const handlePointerDown = (e) => {
      if (!closeOnBackdropClick) return;
      pressedOutside = e.target === dialog && isPointOutsideDialog(e);
    };

    const handlePointerUp = (e) => {
      if (!closeOnBackdropClick) return;
      if (pressedOutside && e.target === dialog && isPointOutsideDialog(e)) {
        onCloseRef.current?.();
      }
      pressedOutside = false;
    };

    if (!supportsClosedBy) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      if (!supportsClosedBy) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
      if (dialog.open) {
        try {
          dialog.close();
        } catch {
          // Ignore unmount close errors
        }
      }
    };
  }, [isModalOpen, closeOnBackdropClick]);

  if (!isModalOpen) return null;

  const handleCancel = (e) => {
    e.preventDefault();
    onCloseRef.current?.();
  };

  const handleNativeClose = () => {
    if (isModalOpen) {
      onCloseRef.current?.();
      const dialog = dialogRef.current;
      // Keep top-layer dialog in sync if controlled caller intentionally blocked closing
      requestAnimationFrame(() => {
        if (dialog && dialog.isConnected && isModalOpen && !dialog.open) {
          try {
            dialog.showModal();
          } catch {
            // Unmounted or blocked
          }
        }
      });
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      onClose={handleNativeClose}
      className={`examhub-modal m-auto p-0 bg-white rounded-2xl shadow-2xl border border-gray-200/90 w-[calc(100%-1.25rem)] sm:w-[calc(100%-2rem)] ${resolvedMaxWidth} max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] overflow-hidden`}
    >
      {/* Clean Modal Header */}
      <div className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-slate-50 via-white to-emerald-50/30 border-b border-gray-200/80 flex-shrink-0">
        <div className="min-w-0 flex-1">
          <h3
            id={titleId}
            className="text-base sm:text-lg font-bold text-gray-900 leading-snug line-clamp-2 break-words"
          >
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-gray-500 mt-0.5 leading-snug">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 flex-shrink-0 pt-0.5">
          <span className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-gray-400 bg-gray-100/80 border border-gray-200 rounded">
            ESC
          </span>
          <button
            type="button"
            onClick={() => onCloseRef.current?.()}
            className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-white border border-gray-200 text-gray-500 hover:text-red-600 hover:bg-red-50 hover:border-red-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 transition-colors cursor-pointer"
            aria-label="Close modal"
            title="Close (Esc)"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>
      </div>

      {/* Scrollable Modal Content */}
      <div
        data-modal-body="true"
        className="p-4 sm:p-6 flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white"
      >
        {children}
      </div>

      {/* Optional Sticky Footer */}
      {footer && (
        <div className="px-4 py-3 sm:px-6 sm:py-3.5 bg-gray-50/90 border-t border-gray-200/80 flex-shrink-0">
          {footer}
        </div>
      )}
    </dialog>
  );
}
