// ============================================================
// LSC ExamHub - Cross-Device UPI Deep Link Pay Button
// Triggers mobile UPI app chooser directly, copies UPI ID cleanly,
// and shows helpful fallback instructions on desktop browsers.
// ============================================================

'use client';

import React, { useState } from 'react';
import { QrCode, Copy, Check, ExternalLink } from 'lucide-react';
import { buildUpiPaymentUri, sanitizeUpiId } from '../../lib/upiQr';

export default function UpiPayButton({
  upiId,
  payeeName,
  amount,
  note,
  className = '',
  label,
  fullWidth = false,
}) {
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState(false);

  const upiUri = buildUpiPaymentUri({ upiId, payeeName, amount, note });
  const cleanUpi = sanitizeUpiId(upiId);
  const numericAmount = Number(amount) || 0;

  if (!upiUri || numericAmount <= 0) return null;

  const isMobileDevice = () => {
    if (typeof navigator === 'undefined') return false;
    return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || '');
  };

  const copyUpi = () => {
    if (!cleanUpi || !navigator?.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(cleanUpi)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      })
      .catch(() => {});
  };

  const handlePayClick = () => {
    setFeedback('');
    copyUpi();

    if (isMobileDevice()) {
      try {
        window.location.assign(upiUri);
      } catch {
        // Fallback below handles unsupported handlers
      }
      setTimeout(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          setFeedback(
            `No UPI app opened automatically. UPI ID (${cleanUpi}) has been copied — scan the Dynamic QR code above or open Google Pay / PhonePe / Paytm to pay ₹${numericAmount.toFixed(2)}.`
          );
        }
      }, 1500);
    } else {
      setFeedback(
        `Desktop browsers cannot launch mobile UPI apps directly. UPI ID (${cleanUpi}) copied! Scan the Dynamic QR code above from Google Pay, PhonePe, or Paytm on your phone to auto-fill ₹${numericAmount.toFixed(2)}.`
      );
    }
  };

  return (
    <div className="space-y-2">
      <div className={`flex flex-wrap items-center gap-2 ${fullWidth ? 'w-full' : ''}`}>
        <button
          type="button"
          onClick={handlePayClick}
          className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-colors ${
            fullWidth ? 'w-full' : ''
          } ${className}`}
        >
          <QrCode className="w-3.5 h-3.5" />
          <span>{label || `Pay ₹${numericAmount} in UPI App`}</span>
        </button>

        {copied && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-1 rounded">
            <Check className="w-3 h-3" />
            UPI ID Copied
          </span>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="p-2.5 rounded-lg bg-white border border-emerald-200 text-[11px] text-emerald-950 font-medium space-y-1.5 text-left shadow-2xs"
        >
          <p>{feedback}</p>
          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            <button
              type="button"
              onClick={copyUpi}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
            >
              <Copy className="w-3 h-3" />
              Copy UPI ID ({cleanUpi})
            </button>
            <a
              href={upiUri}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
            >
              <ExternalLink className="w-3 h-3" />
              Launch UPI App Link
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
