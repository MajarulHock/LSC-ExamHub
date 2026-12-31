function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(d) {
  if (!d) return '-';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' });
}

function normalizeCertificateData(branchOrRequest, siteConfig = {}) {
  const isRequestShape = Boolean(
    branchOrRequest &&
      (branchOrRequest.branch || branchOrRequest.trackingId || branchOrRequest.applicantName)
  );
  const requestObj = isRequestShape
    ? branchOrRequest
    : branchOrRequest?.branchRequest ||
      (Array.isArray(branchOrRequest?.branchRequests) ? branchOrRequest.branchRequests[0] : null) ||
      {};
  const branch = isRequestShape ? branchOrRequest.branch || {} : branchOrRequest || {};

  const orgName = siteConfig.organization_name || 'LEARN STUDY CENTER';
  const sysName = siteConfig.system_name || 'LSC ExamHub';
  const registrationId =
    branch.registrationId || requestObj.registrationId || `LSC-BR-${branch.id || 'CERT'}`;
  const branchCode = branch.branchCode || '-';
  const trackingId = requestObj.trackingId || 'DIRECT PROVISIONING';
  const rawType = String(branch.branchType || requestObj.branchOption || 'PHYSICAL').toUpperCase();
  const branchTypeLabel = rawType === 'VIRTUAL' ? 'Virtual Branch' : 'Physical Branch';

  const adminUser =
    branch.adminUser ||
    branch.branchAdmin ||
    (Array.isArray(branch.users) && branch.users[0]
      ? {
          name:
            branch.users[0].adminProfile?.fullName ||
            branch.users[0].name ||
            branch.users[0].email?.split('@')[0],
          email: branch.users[0].email,
        }
      : null);

  const creatorName =
    requestObj.processedByName ||
    requestObj.processedBy?.adminProfile?.fullName ||
    branch.creator?.adminProfile?.fullName ||
    'Super Administrator';
  const creatorEmail =
    requestObj.processedByEmail ||
    requestObj.processedBy?.email ||
    branch.creator?.email ||
    'SUPER_ADMIN';

  const issuedOn = fmtDate(requestObj.processedAt || branch.createdAt || new Date());
  const fullLocation = [
    branch.address,
    branch.city,
    branch.district,
    branch.state,
    branch.postalCode,
    branch.country,
  ]
    .filter(Boolean)
    .join(', ');

  return {
    orgName,
    sysName,
    branch,
    requestObj,
    registrationId,
    branchCode,
    trackingId,
    branchTypeLabel,
    adminName: adminUser?.name || requestObj.applicantName || 'Unassigned',
    adminEmail: adminUser?.email || requestObj.email || '-',
    applicantName: requestObj.applicantName || adminUser?.name || branch.name || '-',
    applicantContact: [requestObj.email || branch.email, requestObj.mobile || branch.phone]
      .filter(Boolean)
      .join(' | ') || '-',
    creatorName,
    creatorEmail,
    issuedOn,
    fullLocation: fullLocation || 'Address Not Specified',
  };
}

/**
 * Sanitize strings to WinAnsi-safe ASCII for PDF Type1 Helvetica / Times-Roman fonts.
 */
function pdfSafeText(val) {
  return String(val ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/₹/g, 'Rs. ')
    .replace(/[•|]/g, ' | ')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pdfEscape(str) {
  return pdfSafeText(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(str, maxChars = 60, maxLines = 2) {
  const words = pdfSafeText(str).split(' ').filter(Boolean);
  if (words.length === 0) return ['-'];
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  const consumedWords = lines.join(' ').split(' ').filter(Boolean).length;
  const remaining = current
    ? [current, ...words.slice(consumedWords + current.split(' ').filter(Boolean).length)].join(' ')
    : '';
  if (lines.length < maxLines && (remaining || current)) {
    let last = lines.length === maxLines - 1 ? remaining || current : current;
    if (last.length > maxChars) last = last.slice(0, maxChars - 3) + '...';
    lines.push(last);
  }
  return lines.slice(0, maxLines);
}

/**
 * Builds an authentic single-page Landscape A4 PDF (842 x 595 pt) binary Uint8Array
 * with vector borders, institutional seal, and structured branch registration particulars.
 */
function buildBranchCertificatePdfBytes(info) {
  const ops = [];
  const {
    orgName,
    sysName,
    branch,
    registrationId,
    branchCode,
    trackingId,
    branchTypeLabel,
    adminName,
    adminEmail,
    applicantName,
    applicantContact,
    creatorName,
    creatorEmail,
    issuedOn,
    fullLocation,
  } = info;

/**
 * Standard-14 PDF Type1 AFM width tables (in 1/1000 pt units) for exact text centering.
 */
const AFM_WIDTHS = {
  // F1: Helvetica-Bold
  F1: {
    ' ': 278, '!': 333, '"': 474, '#': 556, '$': 556, '%': 889, '&': 722, "'": 238,
    '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
    '0': 556, '1': 556, '2': 556, '3': 556, '4': 556, '5': 556, '6': 556, '7': 556, '8': 556, '9': 556,
    ':': 333, ';': 333, '<': 584, '=': 584, '>': 584, '?': 611, '@': 975,
    A: 722, B: 722, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 556, K: 722, L: 611, M: 833,
    N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
    '[': 333, '\\': 278, ']': 333, '^': 584, _: 556, '`': 333,
    a: 556, b: 611, c: 556, d: 611, e: 556, f: 333, g: 611, h: 611, i: 278, j: 278, k: 556, l: 278, m: 889,
    n: 611, o: 611, p: 611, q: 611, r: 389, s: 556, t: 333, u: 611, v: 556, w: 778, x: 556, y: 556, z: 500,
    '{': 389, '|': 280, '}': 389, '~': 584,
  },
  // F2: Helvetica
  F2: {
    ' ': 278, '!': 278, '"': 355, '#': 556, '$': 556, '%': 889, '&': 667, "'": 191,
    '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278,
    '0': 556, '1': 556, '2': 556, '3': 556, '4': 556, '5': 556, '6': 556, '7': 556, '8': 556, '9': 556,
    ':': 278, ';': 278, '<': 584, '=': 584, '>': 584, '?': 556, '@': 1015,
    A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833,
    N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
    '[': 278, '\\': 278, ']': 278, '^': 469, _: 556, '`': 333,
    a: 556, b: 556, c: 500, d: 556, e: 556, f: 278, g: 556, h: 556, i: 222, j: 222, k: 500, l: 222, m: 833,
    n: 556, o: 556, p: 556, q: 556, r: 333, s: 500, t: 278, u: 556, v: 500, w: 722, x: 500, y: 500, z: 500,
    '{': 334, '|': 260, '}': 334, '~': 584,
  },
  // F3: Times-Bold
  F3: {
    ' ': 250, '!': 333, '"': 555, '#': 500, '$': 500, '%': 1000, '&': 833, "'": 333,
    '(': 333, ')': 333, '*': 500, '+': 570, ',': 250, '-': 333, '.': 250, '/': 278,
    '0': 500, '1': 500, '2': 500, '3': 500, '4': 500, '5': 500, '6': 500, '7': 500, '8': 500, '9': 500,
    ':': 333, ';': 333, '<': 570, '=': 570, '>': 570, '?': 500, '@': 930,
    A: 722, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 778, I: 389, J: 500, K: 778, L: 667, M: 944,
    N: 722, O: 778, P: 611, Q: 778, R: 722, S: 556, T: 667, U: 722, V: 722, W: 1000, X: 722, Y: 722, Z: 667,
    '[': 333, '\\': 278, ']': 333, '^': 581, _: 500, '`': 333,
    a: 500, b: 556, c: 444, d: 556, e: 444, f: 333, g: 500, h: 556, i: 278, j: 333, k: 556, l: 278, m: 833,
    n: 556, o: 500, p: 556, q: 556, r: 444, s: 389, t: 333, u: 556, v: 500, w: 722, x: 500, y: 500, z: 444,
    '{': 394, '|': 220, '}': 394, '~': 520,
  },
  // F4: Times-Roman
  F4: {
    ' ': 250, '!': 333, '"': 408, '#': 500, '$': 500, '%': 833, '&': 778, "'": 333,
    '(': 333, ')': 333, '*': 500, '+': 564, ',': 250, '-': 333, '.': 250, '/': 278,
    '0': 500, '1': 500, '2': 500, '3': 500, '4': 500, '5': 500, '6': 500, '7': 500, '8': 500, '9': 500,
    ':': 278, ';': 278, '<': 564, '=': 564, '>': 564, '?': 444, '@': 921,
    A: 722, B: 667, C: 667, D: 722, E: 611, F: 556, G: 722, H: 722, I: 333, J: 389, K: 722, L: 611, M: 889,
    N: 722, O: 722, P: 556, Q: 722, R: 667, S: 556, T: 611, U: 722, V: 722, W: 944, X: 722, Y: 722, Z: 611,
    '[': 333, '\\': 278, ']': 333, '^': 469, _: 500, '`': 333,
    a: 444, b: 500, c: 444, d: 500, e: 444, f: 333, g: 500, h: 500, i: 278, j: 278, k: 500, l: 278, m: 778,
    n: 500, o: 500, p: 500, q: 500, r: 333, s: 389, t: 278, u: 500, v: 500, w: 722, x: 500, y: 500, z: 444,
    '{': 480, '|': 200, '}': 480, '~': 541,
  },
};

function measurePdfTextWidth(font, size, text) {
  if (font === 'F5') {
    return text.length * size * 0.6;
  }
  const table = AFM_WIDTHS[font] || AFM_WIDTHS.F2;
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    units += table[ch] ?? (ch >= 'A' && ch <= 'Z' ? 680 : 500);
  }
  return (units / 1000) * size;
}

  const drawText = (font, size, x, y, text, rgb = '0.07 0.09 0.15') => {
    ops.push(`BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${pdfEscape(text)}) Tj ET`);
  };

  const drawCenteredText = (font, size, centerX, y, text, rgb = '0.07 0.09 0.15', maxWidth = 740) => {
    const clean = pdfSafeText(text);
    let effectiveSize = size;
    let width = measurePdfTextWidth(font, effectiveSize, clean);
    if (maxWidth > 0 && width > maxWidth) {
      effectiveSize = Math.max(6.5, Number(((effectiveSize * maxWidth) / width).toFixed(2)));
      width = measurePdfTextWidth(font, effectiveSize, clean);
    }
    const x = centerX - width / 2;
    drawText(font, effectiveSize, x, y, clean, rgb);
  };

  const fillRect = (x, y, w, h, rgb) => {
    ops.push(`q ${rgb} rg ${x} ${y} ${w} ${h} re f Q`);
  };

  const strokeRect = (x, y, w, h, rgb, lineWidth = 1) => {
    ops.push(`q ${lineWidth} w ${rgb} RG ${x} ${y} ${w} ${h} re S Q`);
  };

  const drawCell = (x, y, w, h, label, value, maxChars = 42) => {
    fillRect(x, y, w, h, '0.99 0.99 1.00');
    strokeRect(x, y, w, h, '0.85 0.88 0.91', 0.75);
    drawText('F1', 7.5, x + 8, y + h - 12, label.toUpperCase(), '0.42 0.45 0.50');
    const lines = wrapText(value || '-', maxChars, 2);
    lines.forEach((ln, idx) => {
      drawText('F2', 9.5, x + 8, y + h - 24 - idx * 11, ln, '0.07 0.09 0.15');
    });
  };

  // White page & ornamental outer double borders (A4 Landscape: 842 x 595 pt)
  fillRect(0, 0, 842, 595, '1 1 1');
  strokeRect(20, 20, 802, 555, '0.024 0.373 0.275', 3);
  strokeRect(27, 27, 788, 541, '0.706 0.525 0.043', 1);

  // Header Banner
  fillRect(36, 488, 770, 70, '0.024 0.373 0.275');
  drawCenteredText('F3', 20, 421, 531, orgName.toUpperCase(), '1 1 1', 740);
  drawCenteredText('F1', 10.5, 421, 513, 'OFFICIAL CERTIFICATE OF AUTHORIZED BRANCH REGISTRATION', '0.99 0.83 0.30', 740);
  drawCenteredText('F2', 8.5, 421, 497, `Authorized Academic & Examination Center Charter | Issued under ${sysName}`, '0.82 0.98 0.90', 740);

  // Key Registry Band
  fillRect(36, 434, 770, 46, '0.925 0.992 0.961');
  strokeRect(36, 434, 770, 46, '0.655 0.953 0.816', 1);

  const metaCols = [
    { label: 'UNIQUE REGISTRATION ID', val: registrationId, font: 'F5', x: 46 },
    { label: 'BRANCH CODE', val: branchCode, font: 'F5', x: 255 },
    { label: 'BRANCH TYPE', val: branchTypeLabel, font: 'F1', x: 440 },
    { label: 'STATUS / TRACKING ID', val: `${branch.status || 'ACTIVE'} (${trackingId})`, font: 'F1', x: 590 },
  ];
  metaCols.forEach((m) => {
    drawText('F1', 7.5, m.x, 466, m.label, '0.30 0.35 0.42');
    drawText(m.font, 10.5, m.x, 447, wrapText(m.val, 28, 1)[0], '0.024 0.373 0.275');
  });

  // Particulars Section Header
  fillRect(36, 408, 770, 18, '0.945 0.961 0.976');
  strokeRect(36, 408, 770, 18, '0.82 0.85 0.89', 0.75);
  drawText('F1', 8.5, 44, 414, 'BRANCH REGISTRATION PARTICULARS & LOCATION RECORD', '0.024 0.373 0.275');

  // Particulars 2-Column Table (y from 232 to 408)
  const colW = 385;
  drawCell(36, 366, colW, 42, 'Authorized Branch Name', branch.name || '-', 48);
  drawCell(421, 366, colW, 42, 'Official Contact Email ID', branch.email || info.requestObj.email || '-', 48);

  const phones = [branch.phone || info.requestObj.mobile, branch.alternatePhone].filter(Boolean).join(' / ') || '-';
  drawCell(36, 324, colW, 42, 'Primary / Alternate Phone', phones, 48);
  drawCell(421, 324, colW, 42, 'Working Hours & Opening Date', `${branch.workingHours || 'Mon - Sat'} | Opened: ${fmtDate(branch.openingDate)}`, 48);

  const locShort = [branch.city, branch.district, branch.state].filter(Boolean).join(', ') || '-';
  const pinCountry = [branch.postalCode, branch.country || 'India'].filter(Boolean).join(' - ');
  drawCell(36, 282, colW, 42, 'City / District / State', locShort, 48);
  drawCell(421, 282, colW, 42, 'Postal Code & Country', pinCountry, 48);

  drawCell(36, 240, colW, 42, 'Assigned Branch Administrator', `${adminName} (${adminEmail})`, 48);
  drawCell(421, 240, colW, 42, 'Branch Description / Scope', branch.description || 'Authorized Examination & Learning Center', 48);

  // Full Address Row
  drawCell(36, 196, 770, 44, 'Complete Registered Address', fullLocation, 110);

  // Bottom Authorization & Signatory Row (y from 42 to 184)
  fillRect(36, 42, 376, 142, '0.980 0.985 0.992');
  strokeRect(36, 42, 376, 142, '0.82 0.85 0.89', 1);
  drawText('F1', 8.5, 48, 166, 'APPLICANT & RECORD VERIFICATION', '0.024 0.373 0.275');
  drawText('F1', 7.5, 48, 146, 'APPLICANT / PRINCIPAL CONTACT', '0.45 0.48 0.52');
  drawText('F2', 9.5, 48, 132, wrapText(applicantName, 44, 1)[0], '0.07 0.09 0.15');
  drawText('F1', 7.5, 48, 112, 'CONTACT CHANNELS', '0.45 0.48 0.52');
  drawText('F2', 9, 48, 98, wrapText(applicantContact, 46, 1)[0], '0.07 0.09 0.15');
  drawText('F1', 7.5, 48, 78, 'RECORD SOURCE', '0.45 0.48 0.52');
  drawText('F2', 9, 48, 64, `${branchTypeLabel} | Tracking: ${trackingId}`, '0.20 0.24 0.30');

  fillRect(424, 42, 382, 142, '0.980 0.996 0.988');
  strokeRect(424, 42, 382, 142, '0.655 0.953 0.816', 1);
  drawText('F1', 8.5, 436, 166, 'CREATED & AUTHORIZED BY (ISSUING AUTHORITY)', '0.024 0.373 0.275');
  drawText('F3', 13.5, 436, 138, wrapText(creatorName, 36, 1)[0], '0.024 0.373 0.275');
  drawText('F2', 9.5, 436, 122, `Super Administrator (${pdfSafeText(creatorEmail)})`, '0.20 0.24 0.30');
  drawText('F2', 8.5, 436, 106, 'Role: SUPER_ADMIN  |  Digitally Certified Institutional Record', '0.35 0.40 0.45');

  // Official Stamp Pill
  fillRect(436, 56, 200, 32, '0.925 0.992 0.961');
  strokeRect(436, 56, 200, 32, '0.024 0.373 0.275', 1.25);
  drawCenteredText('F5', 8.5, 536, 69, `VERIFIED | ${pdfSafeText(registrationId)}`, '0.024 0.373 0.275', 186);
  drawText('F1', 8, 650, 68, `Issued: ${issuedOn}`, '0.20 0.24 0.30');

  const streamContent = ops.join('\n') + '\n';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 4 0 R /F2 5 0 R /F3 6 0 R /F4 7 0 R /F5 8 0 R >> >> /Contents 9 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '6 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold >>\nendobj\n',
    '7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Roman >>\nendobj\n',
    '8 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n',
    `9 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}endstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) {
    bytes[i] = pdf.charCodeAt(i) & 0xff;
  }
  return bytes;
}

/**
 * Downloads the official Branch Registration Certificate directly as a real `.pdf` file
 * at any time, working for both standalone Branches and approved BranchRequests.
 */
export function downloadBranchCertificatePdf(branchOrRequest, siteConfig = {}) {
  if (!branchOrRequest || typeof document === 'undefined') return;
  const info = normalizeCertificateData(branchOrRequest, siteConfig);
  const bytes = buildBranchCertificatePdfBytes(info);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const safeCode = String(info.branchCode || 'BRANCH').replace(/[^A-Za-z0-9_-]/g, '_');
  const safeReg = String(info.registrationId || 'CERT').replace(/[^A-Za-z0-9_-]/g, '_');
  const filename = `Branch_Certificate_${safeCode}_${safeReg}.pdf`;

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Optional print preview helper (HTML print dialog) for browser hard-copy printing.
 */
export function printBranchCertificateHtml(branchOrRequest, siteConfig = {}) {
  if (!branchOrRequest || typeof document === 'undefined') return;
  const info = normalizeCertificateData(branchOrRequest, siteConfig);
  const {
    orgName,
    sysName,
    branch,
    registrationId,
    branchCode,
    trackingId,
    branchTypeLabel,
    adminName,
    adminEmail,
    applicantName,
    applicantContact,
    creatorName,
    creatorEmail,
    issuedOn,
    fullLocation,
  } = info;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Branch_Certificate_${escapeHtml(registrationId)}</title>
  <style>
    * { box-sizing: border-box; font-family: Georgia, 'Times New Roman', serif; }
    body { margin: 20px; background: #ffffff; color: #111827; }
    .sans { font-family: Arial, Helvetica, sans-serif; }
    .mono { font-family: 'Courier New', monospace; }
    .certificate {
      border: 6px double #065f46;
      padding: 28px 34px;
      border-radius: 10px;
      background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
    }
    .header { text-align: center; border-bottom: 2px solid #065f46; padding-bottom: 14px; margin-bottom: 18px; }
    .header h1 { margin: 0; font-size: 24px; color: #065f46; letter-spacing: 1px; }
    .header h2 { margin: 6px 0 0; font-size: 13px; letter-spacing: 2px; text-transform: uppercase; color: #b45309; font-weight: bold; }
    .reg-banner { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 10px 14px; border-radius: 6px; margin-bottom: 16px; }
    .reg-banner div { font-size: 11px; }
    .reg-banner strong { display: block; font-size: 13px; color: #065f46; }
    .section-head { font-size: 11px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; color: #065f46; margin: 14px 0 8px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 14px; font-size: 11px; }
    .field { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 5px; padding: 7px 10px; }
    .field label { display: block; font-size: 9px; text-transform: uppercase; color: #6b7280; font-weight: bold; margin-bottom: 2px; }
    .field span { font-weight: 600; color: #111827; }
    .footer-sign { margin-top: 26px; display: flex; justify-content: space-between; align-items: flex-end; border-top: 1px dashed #d1d5db; padding-top: 16px; font-size: 11px; }
    .seal { border: 2px solid #065f46; color: #065f46; border-radius: 9999px; padding: 8px 16px; font-size: 10px; font-weight: bold; text-transform: uppercase; letter-spacing: 1px; display: inline-block; }
    .sign-box { text-align: right; }
    .sign-name { font-size: 14px; font-weight: bold; color: #065f46; }
    @media print { body { margin: 8mm; } }
  </style>
</head>
<body>
  <div class="certificate">
    <div class="header">
      <h1>${escapeHtml(orgName.toUpperCase())}</h1>
      <h2 class="sans">Certificate of Authorized Branch Registration</h2>
      <p class="sans" style="font-size:11px;color:#4b5563;margin:6px 0 0;">Issued & Verified under ${escapeHtml(sysName)}</p>
    </div>
    <div class="reg-banner sans">
      <div>Unique Registration ID <strong class="mono">${escapeHtml(registrationId)}</strong></div>
      <div>Branch Code <strong class="mono">${escapeHtml(branchCode)}</strong></div>
      <div>Branch Type <strong>${escapeHtml(branchTypeLabel)}</strong></div>
      <div>Tracking ID <strong class="mono">${escapeHtml(trackingId)}</strong></div>
    </div>
    <div class="section-head sans">Branch Registration Particulars</div>
    <div class="grid sans">
      <div class="field"><label>Branch Name</label><span>${escapeHtml(branch.name || '-')}</span></div>
      <div class="field"><label>Assigned Branch Administrator</label><span>${escapeHtml(adminName)} (${escapeHtml(adminEmail)})</span></div>
      <div class="field"><label>Official Email ID</label><span>${escapeHtml(branch.email || '-')}</span></div>
      <div class="field"><label>Primary / Alternate Contact</label><span>${escapeHtml(branch.phone || '-')}${branch.alternatePhone ? ` / ${escapeHtml(branch.alternatePhone)}` : ''}</span></div>
      <div class="field" style="grid-column: span 2;"><label>Registered Address</label><span>${escapeHtml(fullLocation)}</span></div>
      <div class="field"><label>Working Hours & Opening Date</label><span>${escapeHtml(branch.workingHours || 'Mon - Sat')} | ${fmtDate(branch.openingDate)}</span></div>
      <div class="field"><label>Branch Status</label><span>${escapeHtml(branch.status || 'ACTIVE')}</span></div>
      <div class="field"><label>Applicant / Principal Name</label><span>${escapeHtml(applicantName)}</span></div>
      <div class="field"><label>Applicant Contact</label><span>${escapeHtml(applicantContact)}</span></div>
    </div>
    <div class="footer-sign sans">
      <div>
        <div class="seal">Verified | ${escapeHtml(registrationId)}</div>
        <div style="margin-top:8px;color:#4b5563;">Issued On: <strong>${escapeHtml(issuedOn)}</strong></div>
      </div>
      <div class="sign-box">
        <div style="font-size:10px;text-transform:uppercase;color:#6b7280;font-weight:bold;">Created & Authorized By</div>
        <div class="sign-name">${escapeHtml(creatorName)}</div>
        <div style="color:#374151;">Super Administrator (${escapeHtml(creatorEmail)})</div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentWindow.document;
  frameDoc.open();
  frameDoc.write(html);
  frameDoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) document.body.removeChild(iframe);
      }, 1500);
    }
  }, 400);
}
