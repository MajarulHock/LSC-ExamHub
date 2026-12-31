// ============================================================
// LSC ExamHub - Accessible User-Friendly Confirmation Modal
// Replaces harsh browser window.confirm() dialogs across admin pages
// ============================================================

'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Trash2 } from 'lucide-react';
import Modal from './Modal';
import Button from './Button';

const TONE_STYLES = {
  danger: {
    box: 'bg-red-50 border-red-200 text-red-900',
    iconWrap: 'bg-red-100 text-red-700',
    btn: 'bg-red-600 hover:bg-red-700 text-white border-red-600',
    Icon: Trash2,
  },
  warning: {
    box: 'bg-amber-50 border-amber-200 text-amber-950',
    iconWrap: 'bg-amber-100 text-amber-700',
    btn: 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600',
    Icon: AlertTriangle,
  },
  primary: {
    box: 'bg-emerald-50 border-emerald-200 text-emerald-950',
    iconWrap: 'bg-emerald-100 text-emerald-700',
    btn: 'bg-emerald-700 hover:bg-emerald-800 text-white border-emerald-700',
    Icon: CheckCircle2,
  },
  info: {
    box: 'bg-blue-50 border-blue-200 text-blue-950',
    iconWrap: 'bg-blue-100 text-blue-700',
    btn: 'bg-blue-700 hover:bg-blue-800 text-white border-blue-700',
    Icon: Info,
  },
};

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Confirm Action',
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
}) {
  const palette = TONE_STYLES[tone] || TONE_STYLES.danger;
  const Icon = palette.Icon;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !loading && onClose?.()}
      title={title}
      size="sm"
      closeOnBackdropClick={!loading}
    >
      <div className="space-y-4 text-xs sm:text-sm">
        <div className={`p-3.5 rounded-xl border flex items-start gap-3 ${palette.box}`}>
          <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${palette.iconWrap}`}>
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="space-y-1 min-w-0 flex-1">
            <p className="font-medium leading-relaxed whitespace-pre-line">{message}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <Button
            type="button"
            variant="outline"
            size="sm"
            autoFocus
            disabled={loading}
            onClick={onClose}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            size="sm"
            loading={loading}
            disabled={loading}
            onClick={onConfirm}
            className={palette.btn}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
