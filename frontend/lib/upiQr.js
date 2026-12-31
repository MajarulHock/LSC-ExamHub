/**
 * Utilities for generating NPCI-compliant UPI Deep Links, app-targeted Intents,
 * and Dynamic Payment QR payloads.
 */

export function sanitizeUpiId(rawUpi) {
  return String(rawUpi || '').trim().replace(/\s+/g, '');
}

export function isValidUpiId(rawUpi) {
  const clean = sanitizeUpiId(rawUpi);
  return /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/.test(clean);
}

/**
 * Supported UPI apps with Android Intent packages (prevents OS default hijacking to WhatsApp)
 * and iOS deep-link schemes.
 */
export const UPI_PAYMENT_APPS = [
  {
    id: 'gpay',
    name: 'Google Pay',
    shortName: 'GPay',
    androidPackage: 'com.google.android.apps.nbu.paisa.user',
    iosScheme: 'tez://upi/pay',
    paymentMethodUrl: 'https://tez.google.com/pay',
    accent: 'bg-blue-50 text-blue-800 border-blue-200 hover:border-blue-400',
  },
  {
    id: 'phonepe',
    name: 'PhonePe',
    shortName: 'PhonePe',
    androidPackage: 'com.phonepe.app',
    iosScheme: 'phonepe://pay',
    paymentMethodUrl: 'https://phonepe.com',
    accent: 'bg-purple-50 text-purple-800 border-purple-200 hover:border-purple-400',
  },
  {
    id: 'paytm',
    name: 'Paytm',
    shortName: 'Paytm',
    androidPackage: 'net.one97.paytm',
    iosScheme: 'paytmmp://pay',
    paymentMethodUrl: 'https://paytm.com',
    accent: 'bg-sky-50 text-sky-800 border-sky-200 hover:border-sky-400',
  },
  {
    id: 'bhim',
    name: 'BHIM UPI',
    shortName: 'BHIM',
    androidPackage: 'in.org.npci.upiapp',
    iosScheme: 'bhim://upi/pay',
    paymentMethodUrl: '',
    accent: 'bg-orange-50 text-orange-800 border-orange-200 hover:border-orange-400',
  },
  {
    id: 'amazonpay',
    name: 'Amazon Pay',
    shortName: 'Amazon',
    androidPackage: 'in.amazon.mShop.android.shopping',
    iosScheme: 'amazonpay://pay',
    paymentMethodUrl: '',
    accent: 'bg-amber-50 text-amber-900 border-amber-200 hover:border-amber-400',
  },
  {
    id: 'cred',
    name: 'CRED UPI',
    shortName: 'CRED',
    androidPackage: 'com.dreamplug.androidapp',
    iosScheme: 'credpay://upi/pay',
    paymentMethodUrl: '',
    accent: 'bg-slate-100 text-slate-900 border-slate-300 hover:border-slate-500',
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Pay',
    shortName: 'WhatsApp',
    androidPackage: 'com.whatsapp',
    iosScheme: 'whatsapp://pay',
    paymentMethodUrl: '',
    accent: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:border-emerald-400',
  },
  {
    id: 'other',
    name: 'Other UPI App',
    shortName: 'Chooser',
    androidPackage: '',
    iosScheme: 'upi://pay',
    paymentMethodUrl: '',
    accent: 'bg-gray-50 text-gray-800 border-gray-300 hover:border-gray-500',
  },
];

export function buildUpiPaymentQuery({ upiId, payeeName, amount, note }) {
  const cleanUpi = sanitizeUpiId(upiId);
  if (!cleanUpi) return '';

  const cleanPayee =
    String(payeeName || 'Learn Study Center')
      .replace(/[^\x20-\x7E]/g, ' ')
      .trim()
      .slice(0, 50) || 'Learn Study Center';

  const numericAmount = Number(amount);
  const hasPositiveAmount = Number.isFinite(numericAmount) && numericAmount > 0;

  const cleanNote =
    String(note || 'Course & Subscription Fee')
      .replace(/[^\x20-\x7E]/g, ' ')
      .trim()
      .slice(0, 50) || 'Course & Subscription Fee';

  const parts = [`pa=${cleanUpi}`, `pn=${encodeURIComponent(cleanPayee)}`];

  if (hasPositiveAmount) {
    parts.push(`am=${numericAmount.toFixed(2)}`);
  }

  parts.push('cu=INR');
  parts.push(`tn=${encodeURIComponent(cleanNote)}`);

  return parts.join('&');
}

/**
 * Builds an NPCI-compliant UPI payment URI (`upi://pay?...`) with pre-filled locked amount.
 * Preserves literal `@` inside `pa=` for broad compatibility across GPay, PhonePe, Paytm, and BHIM.
 */
export function buildUpiPaymentUri(params) {
  const query = buildUpiPaymentQuery(params);
  return query ? `upi://pay?${query}` : '';
}

/**
 * Builds a platform-aware UPI URI targeted directly to the user's chosen payment app.
 * On Android, targets `#Intent;scheme=upi;package=...;end` so the OS launches that app directly
 * instead of hijacking every generic `upi://pay` link to WhatsApp Pay.
 */
export function buildUpiAppPaymentUri({
  upiId,
  payeeName,
  amount,
  note,
  appId = 'other',
  platform = 'android',
}) {
  const query = buildUpiPaymentQuery({ upiId, payeeName, amount, note });
  if (!query) return '';

  const app = UPI_PAYMENT_APPS.find((item) => item.id === appId) || UPI_PAYMENT_APPS[UPI_PAYMENT_APPS.length - 1];

  if (platform === 'android') {
    if (app.androidPackage) {
      return `intent://pay?${query}#Intent;scheme=upi;package=${app.androidPackage};end`;
    }
    return `upi://pay?${query}`;
  }

  if (platform === 'ios') {
    const schemeBase = app.iosScheme || 'upi://pay';
    return `${schemeBase}?${query}`;
  }

  return `upi://pay?${query}`;
}
