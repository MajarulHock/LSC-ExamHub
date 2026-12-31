import { resolveBackendAssetUrl } from './api';

export function resolveAbsoluteCertificateUrl(certUrl) {
  if (!certUrl) return '';
  const resolved = resolveBackendAssetUrl(certUrl);
  if (/^https?:\/\//i.test(resolved)) return resolved;
  if (typeof window !== 'undefined' && resolved.startsWith('/')) {
    return `${window.location.origin}${resolved}`;
  }
  return resolved;
}

export function buildCertificateShareContent({ cert, student }) {
  const studentName = student?.fullName || cert?.student?.fullName || 'Student';
  const studentCode = student?.studentId || cert?.student?.studentId || '';
  const recipientEmail = student?.user?.email || cert?.student?.user?.email || cert?.shareMeta?.recipientEmail || '';
  const recipientMobile = student?.mobile || cert?.student?.mobile || cert?.shareMeta?.recipientMobile || '';

  const courseName =
    cert?.course?.name ||
    cert?.shareMeta?.courseName ||
    student?.course?.name ||
    'Enrolled Course';
  const courseCode = cert?.course?.code || student?.course?.code || '';

  const branchName =
    cert?.branch?.name ||
    cert?.shareMeta?.branchName ||
    student?.branch?.name ||
    'Main Study Center';
  const branchCode = cert?.branch?.branchCode || student?.branch?.branchCode || '';
  const branchLabel = branchCode ? `${branchName} (${branchCode})` : branchName;

  const certTitle = cert?.title || 'Course Completion Certificate';
  const certCode = cert?.certificateCode || '';
  const issuedDate = cert?.issuedAt ? new Date(cert.issuedAt).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  const certLink = resolveAbsoluteCertificateUrl(cert?.certificateUrl);

  const subject = `Course Completion Certificate - ${courseName} (${branchName})${certCode ? ` [${certCode}]` : ''}`;

  const bodyLines = [
    `Dear ${studentName},`,
    '',
    `Congratulations on successfully completing the course "${courseName}"${courseCode ? ` (${courseCode})` : ''} at ${branchLabel}!`,
    '',
    `Your official ${certTitle} has been issued and is now ready.`,
    '',
    'Certificate Details:',
    studentCode ? `- Student ID: ${studentCode}` : null,
    `- Completed Course: ${courseName}${courseCode ? ` (${courseCode})` : ''}`,
    `- Completed Branch: ${branchLabel}`,
    certCode ? `- Certificate Code: ${certCode}` : null,
    `- Issue Date: ${issuedDate}`,
    cert?.remarks ? `- Remarks: ${cert.remarks}` : null,
    certLink ? `- View / Download Certificate: ${certLink}` : null,
    '',
    'Wishing you continued academic and career success!',
    '',
    'Warm regards,',
    `Learn Study Center (LSC ExamHub) — ${branchName}`,
  ].filter((line) => line !== null);

  const body = bodyLines.join('\n');

  const whatsappMessage = [
    `🎓 *Congratulations ${studentName}!*`,
    `You have successfully completed *${courseName}*${courseCode ? ` (${courseCode})` : ''} from *${branchLabel}*.`,
    '',
    `📜 *${certTitle}*${certCode ? ` (${certCode})` : ''}`,
    studentCode ? `🆔 Student ID: ${studentCode}` : null,
    cert?.remarks ? `📝 Remarks: ${cert.remarks}` : null,
    certLink ? `🔗 View / Download Certificate: ${certLink}` : null,
    '',
    `— Learn Study Center (${branchName})`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  return {
    recipientEmail,
    recipientMobile,
    courseName,
    branchName: branchLabel,
    certLink,
    subject,
    body,
    whatsappMessage,
  };
}

export function buildMailtoHref({ to = '', subject = '', body = '' }) {
  const cleanTo = String(to || '').trim();
  return `mailto:${cleanTo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildGmailComposeUrl({ to = '', subject = '', body = '' }) {
  const cleanTo = String(to || '').trim();
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(cleanTo)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildWhatsAppHref({ mobile = '', message = '' }) {
  const digits = String(mobile || '').replace(/\D/g, '');
  let target = '';
  if (digits.length === 10) {
    target = `91${digits}`;
  } else if (digits.length >= 11) {
    target = digits;
  }
  const base = target ? `https://wa.me/${target}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}
