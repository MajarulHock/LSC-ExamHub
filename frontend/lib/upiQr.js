/**
 * Utilities for generating NPCI-compliant UPI Deep Links & Dynamic Payment QR payloads.
 */

export function sanitizeUpiId(rawUpi) {
  return String(rawUpi || '').trim().replace(/\s+/g, '');
}

export function isValidUpiId(rawUpi) {
  const clean = sanitizeUpiId(rawUpi);
  return /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(clean);
}

/**
 * Builds an NPCI-compliant UPI payment URI (`upi://pay?...`) with pre-filled locked amount.
 * Preserves literal `@` inside `pa=` for broad compatibility across GPay, PhonePe, Paytm, and BHIM.
 */
export function buildUpiPaymentUri({ upiId, payeeName, amount, note }) {
  const cleanUpi = sanitizeUpiId(upiId);
  if (!cleanUpi) return '';

  const cleanPayee = String(payeeName || 'Learn Study Center')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim()
    .slice(0, 50) || 'Learn Study Center';

  const numericAmount = Number(amount);
  const hasPositiveAmount = Number.isFinite(numericAmount) && numericAmount > 0;

  const cleanNote = String(note || 'Course & Subscription Fee')
    .replace(/[^\x20-\x7E]/g, ' ')
    .trim()
    .slice(0, 50) || 'Course & Subscription Fee';

  const parts = [
    `pa=${cleanUpi}`,
    `pn=${encodeURIComponent(cleanPayee)}`,
  ];

  if (hasPositiveAmount) {
    parts.push(`am=${numericAmount.toFixed(2)}`);
  }

  parts.push('cu=INR');
  parts.push(`tn=${encodeURIComponent(cleanNote)}`);

  return `upi://pay?${parts.join('&')}`;
}
