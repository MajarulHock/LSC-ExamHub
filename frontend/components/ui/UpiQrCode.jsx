'use client';

import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';
import { buildUpiPaymentUri } from '../../lib/upiQr';

export default function UpiQrCode({
  upiId,
  payeeName,
  amount,
  note,
  size = 192,
  className = '',
  alt = 'Dynamic UPI Payment QR Code',
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState(false);

  const upiUri = useMemo(
    () => buildUpiPaymentUri({ upiId, payeeName, amount, note }),
    [upiId, payeeName, amount, note]
  );

  useEffect(() => {
    let cancelled = false;
    if (!upiUri) {
      setQrDataUrl('');
      setQrError(false);
      return;
    }

    QRCode.toDataURL(upiUri, {
      width: Math.max(256, size * 2),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl('');
          setQrError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [upiUri, size]);

  if (!upiUri || qrError) {
    return (
      <div className={`flex flex-col items-center justify-center text-gray-400 p-3 text-center ${className}`}>
        <QrCode className="w-10 h-10 mx-auto mb-1 opacity-40" />
        <p className="text-[11px]">Enter a valid UPI ID to generate dynamic QR</p>
      </div>
    );
  }

  if (!qrDataUrl) {
    return (
      <div className={`flex items-center justify-center text-gray-400 text-[11px] animate-pulse ${className}`}>
        Generating QR...
      </div>
    );
  }

  return (
    <img
      src={qrDataUrl}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={`w-full h-full object-contain ${className}`}
    />
  );
}
