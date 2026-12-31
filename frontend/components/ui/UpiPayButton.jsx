// ============================================================
// LSC ExamHub - Cross-Device UPI Deep Link App Chooser & Pay Button
// Prevents Android from hijacking all `upi://` links to WhatsApp by
// letting students choose their preferred UPI app (GPay, PhonePe, Paytm,
// BHIM, Amazon Pay, CRED, WhatsApp, or OS Chooser) via direct package Intents.
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import { QrCode, Copy, Check, ExternalLink, Smartphone, ChevronDown, ChevronUp } from 'lucide-react';
import {
  UPI_PAYMENT_APPS,
  buildUpiPaymentUri,
  buildUpiAppPaymentUri,
  sanitizeUpiId,
} from '../../lib/upiQr';

function detectMobilePlatform() {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) return 'android';
  return 'desktop';
}

export default function UpiPayButton({
  upiId,
  payeeName,
  amount,
  note,
  className = '',
  label,
  fullWidth = false,
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [selectedAppId, setSelectedAppId] = useState('gpay');
  const [detectedApps, setDetectedApps] = useState({});
  const [feedback, setFeedback] = useState('');
  const [copied, setCopied] = useState(false);
  const [platform, setPlatform] = useState('desktop');

  const upiUri = buildUpiPaymentUri({ upiId, payeeName, amount, note });
  const cleanUpi = sanitizeUpiId(upiId);
  const numericAmount = Number(amount) || 0;

  useEffect(() => {
    setPlatform(detectMobilePlatform());
  }, []);

  // Probe Web PaymentRequest safely when opening picker to badge detected apps if browser exposes it
  useEffect(() => {
    if (!pickerOpen || typeof window === 'undefined' || typeof window.PaymentRequest === 'undefined') {
      return;
    }
    let cancelled = false;
    (async () => {
      const probes = UPI_PAYMENT_APPS.filter((a) => a.paymentMethodUrl);
      const found = {};
      for (const app of probes) {
        try {
          const pr = new window.PaymentRequest(
            [{ supportedMethods: app.paymentMethodUrl }],
            { total: { label: 'Fee', amount: { currency: 'INR', value: numericAmount.toFixed(2) } } }
          );
          const ok = await pr.canMakePayment();
          if (ok) found[app.id] = true;
        } catch {
          // Ignore unsupported browser probe errors cleanly
        }
      }
      if (!cancelled && Object.keys(found).length > 0) {
        setDetectedApps(found);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pickerOpen, numericAmount]);

  if (!upiUri || numericAmount <= 0) return null;

  const isMobile = platform === 'android' || platform === 'ios';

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

  const launchUpiApp = (appId) => {
    const chosenApp = UPI_PAYMENT_APPS.find((a) => a.id === appId) || UPI_PAYMENT_APPS[0];
    setSelectedAppId(chosenApp.id);
    setFeedback('');
    copyUpi();

    const targetUri = buildUpiAppPaymentUri({
      upiId,
      payeeName,
      amount: numericAmount,
      note,
      appId: chosenApp.id,
      platform: isMobile ? platform : 'android',
    });

    if (isMobile) {
      try {
        window.location.assign(targetUri);
      } catch {
        // Fallback status message shown below
      }
      setTimeout(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          setFeedback(
            `${chosenApp.name} did not open automatically (it may not be installed on this device). Pick another UPI app above, or scan the QR / use copied UPI ID (${cleanUpi}) to pay ₹${numericAmount.toFixed(2)}.`
          );
        }
      }, 1500);
    } else {
      setFeedback(
        `Desktop browsers cannot launch mobile UPI apps directly. UPI ID (${cleanUpi}) copied! Scan the Dynamic QR code above with ${chosenApp.name} or any UPI app on your phone to pay ₹${numericAmount.toFixed(2)}.`
      );
    }
  };

  const selectedApp = UPI_PAYMENT_APPS.find((a) => a.id === selectedAppId) || UPI_PAYMENT_APPS[0];
  const fallbackAppUri = buildUpiAppPaymentUri({
    upiId,
    payeeName,
    amount: numericAmount,
    note,
    appId: selectedApp.id,
    platform: isMobile ? platform : 'android',
  });

  return (
    <div className="space-y-2.5 w-full min-w-0">
      <div className={`flex flex-wrap items-center gap-2 ${fullWidth ? 'w-full' : ''}`}>
        <button
          type="button"
          data-testid="upi-choose-app-btn"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((prev) => !prev)}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer ${
            fullWidth ? 'w-full' : 'w-full sm:w-auto'
          } ${className}`}
        >
          <Smartphone className="w-4 h-4 flex-shrink-0" />
          <span>{label || `Pay ₹${numericAmount} via UPI App`}</span>
          {pickerOpen ? <ChevronUp className="w-4 h-4 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 flex-shrink-0" />}
        </button>

        {copied && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-lg">
            <Check className="w-3.5 h-3.5" />
            UPI ID Copied
          </span>
        )}
      </div>

      {/* Interactive UPI Payment App Selector */}
      {pickerOpen && (
        <div
          data-testid="upi-app-picker"
          className="p-3 sm:p-3.5 rounded-xl bg-white border border-emerald-200 shadow-xs space-y-3 text-left w-full min-w-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-gray-900 flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <span>Select UPI Payment App (₹{numericAmount.toFixed(2)})</span>
            </span>
            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex-shrink-0">
              Direct App Launch
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {UPI_PAYMENT_APPS.map((app) => {
              const isSelected = selectedAppId === app.id;
              const isDetected = Boolean(detectedApps[app.id]);
              return (
                <button
                  key={app.id}
                  type="button"
                  data-testid={`upi-app-option-${app.id}`}
                  onClick={() => launchUpiApp(app.id)}
                  className={`p-2.5 min-h-[48px] rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1 ${
                    app.accent
                  } ${isSelected ? 'ring-2 ring-emerald-600 shadow-2xs' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/80 border border-black/10">
                      {app.shortName}
                    </span>
                    {isDetected && (
                      <span className="text-[9px] font-bold text-emerald-700 bg-white px-1.5 py-0.5 rounded-full border border-emerald-200">
                        Detected
                      </span>
                    )}
                  </div>
                  <span className="text-xs font-bold leading-tight block truncate">{app.name}</span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-gray-500 leading-relaxed">
            Tap your installed UPI app above to launch it directly with ₹{numericAmount.toFixed(2)} filled in (prevents automatic redirection to WhatsApp).
          </p>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 rounded-xl bg-white border border-emerald-200 text-xs text-emerald-950 font-medium space-y-2 text-left shadow-2xs"
        >
          <p className="leading-relaxed">{feedback}</p>
          <div className="flex flex-wrap items-center gap-3 pt-0.5">
            <button
              type="button"
              onClick={copyUpi}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:underline py-1"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy UPI ID ({cleanUpi})
            </button>
            <a
              href={fallbackAppUri || upiUri}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline py-1"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Retry {selectedApp.shortName} Link
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
