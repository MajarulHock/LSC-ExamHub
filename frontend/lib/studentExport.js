import { resolveBackendAssetUrl } from './api';

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function resolveFullUrl(url) {
  return resolveBackendAssetUrl(url);
}

/**
 * Opens the browser Print/Save-as-PDF dialog for a single student's complete admission dossier
 * using a hidden isolated iframe (zero popup blockers).
 */
export function downloadStudentProfilePdf(student, instituteName = 'Learn Study Center') {
  if (!student || typeof document === 'undefined') return;

  const enrolledCourses = Array.isArray(student.enrollments) && student.enrollments.length > 0
    ? student.enrollments.map((e) => `${e.course?.name || 'Course'}${e.batch?.name ? ` (${e.batch.name})` : ''}`).join(', ')
    : (student.course?.name || '—');

  const subscriptionsHtml = (student.subscriptions || []).length > 0
    ? student.subscriptions
        .map(
          (sub) => `
          <tr>
            <td>${escapeHtml(sub.plan?.name || `Plan #${sub.planId}`)}</td>
            <td><span class="badge badge-${escapeHtml(sub.status)}">${escapeHtml(sub.status)}</span></td>
            <td>${fmtDate(sub.startDate)}</td>
            <td>${fmtDate(sub.endDate)}</td>
          </tr>`
        )
        .join('')
    : `<tr><td colspan="4" class="muted">No subscriptions recorded</td></tr>`;

  const paymentsHtml = (student.payments || []).length > 0
    ? student.payments
        .map(
          (p) => `
          <tr>
            <td>${escapeHtml(p.paymentReference)}</td>
            <td>₹${Number(p.amount || 0).toLocaleString()}</td>
            <td>${escapeHtml(p.paymentMethod)}</td>
            <td>${escapeHtml(p.transactionId || '—')}</td>
            <td><span class="badge badge-${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></td>
            <td>${fmtDate(p.paymentDate || p.createdAt)}</td>
          </tr>`
        )
        .join('')
    : `<tr><td colspan="6" class="muted">No payment records</td></tr>`;

  const docUrl = resolveFullUrl(student.documentFile);
  const photoUrl = resolveFullUrl(student.profileImage);

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Student_Profile_${escapeHtml(student.studentId || student.fullName)}</title>
  <style>
    * { box-sizing: border-box; font-family: Arial, Helvetica, sans-serif; }
    body { margin: 24px; color: #111827; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #065f46; padding-bottom: 12px; margin-bottom: 16px; }
    .header h1 { margin: 0; font-size: 18px; color: #065f46; }
    .header p { margin: 3px 0 0; font-size: 11px; color: #4b5563; }
    .photo { width: 72px; height: 72px; object-fit: cover; border-radius: 8px; border: 1px solid #d1d5db; }
    .section-title { font-size: 12px; font-weight: bold; color: #065f46; text-transform: uppercase; letter-spacing: 0.4px; margin: 16px 0 8px; border-bottom: 1px solid #e5e7eb; padding-bottom: 4px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 16px; }
    .field { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px; padding: 7px 10px; }
    .field label { display: block; font-size: 10px; color: #6b7280; text-transform: uppercase; font-weight: bold; margin-bottom: 2px; }
    .field div { font-weight: 600; color: #111827; word-break: break-word; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; }
    th, td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: bold; color: #374151; }
    .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: bold; background: #e5e7eb; color: #1f2937; }
    .badge-ACTIVE, .badge-VERIFIED { background: #d1fae5; color: #065f46; }
    .badge-QUEUED, .badge-PENDING { background: #fef3c7; color: #92400e; }
    .badge-EXPIRED, .badge-SUSPENDED, .badge-REJECTED { background: #fee2e2; color: #991b1b; }
    .muted { color: #6b7280; font-style: italic; text-align: center; }
    .doc-preview { margin-top: 8px; }
    .doc-preview img { max-width: 280px; max-height: 180px; border: 1px solid #d1d5db; border-radius: 6px; object-fit: contain; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${escapeHtml(instituteName)} — Student Admission Record</h1>
      <p>Student ID: <strong>${escapeHtml(student.studentId)}</strong> &bull; Status: <strong>${escapeHtml(student.approvalStatus)}</strong> &bull; Generated: ${fmtDate(new Date())}</p>
    </div>
    ${photoUrl ? `<img class="photo" src="${escapeHtml(photoUrl)}" alt="Photo" />` : ''}
  </div>

  <div class="section-title">1. Personal & Family Details</div>
  <div class="grid">
    <div class="field"><label>Full Name</label><div>${escapeHtml(student.fullName)}</div></div>
    <div class="field"><label>Student ID</label><div>${escapeHtml(student.studentId)}</div></div>
    <div class="field"><label>Father's Name</label><div>${escapeHtml(student.fatherName || '—')}</div></div>
    <div class="field"><label>Mother's Name</label><div>${escapeHtml(student.motherName || '—')}</div></div>
    <div class="field"><label>Email Address</label><div>${escapeHtml(student.user?.email || '—')}</div></div>
    <div class="field"><label>Mobile Number</label><div>${escapeHtml(student.mobile || '—')}</div></div>
    <div class="field"><label>Aadhaar Number</label><div>${escapeHtml(student.aadhaarNo || '—')}</div></div>
    <div class="field"><label>Date of Birth / Gender</label><div>${fmtDate(student.dateOfBirth)} / ${escapeHtml(student.gender || '—')}</div></div>
    <div class="field" style="grid-column: span 2;"><label>Residential Address</label><div>${escapeHtml(student.address || '—')}</div></div>
  </div>

  <div class="section-title">2. Academic & Branch Enrollment</div>
  <div class="grid">
    <div class="field"><label>Assigned Branch</label><div>${escapeHtml(student.branch ? `${student.branch.name} (${student.branch.branchCode})` : '—')}</div></div>
    <div class="field"><label>Enrolled Class</label><div>${escapeHtml(student.classLevel || '—')}</div></div>
    <div class="field"><label>Enrolled Course(s)</label><div>${escapeHtml(enrolledCourses)}</div></div>
    <div class="field"><label>Batch</label><div>${escapeHtml(student.batch?.name || '—')}</div></div>
    <div class="field"><label>Registration Date</label><div>${fmtDate(student.createdAt)}</div></div>
    <div class="field"><label>Approval Status</label><div>${escapeHtml(student.approvalStatus)}</div></div>
  </div>

  <div class="section-title">3. Examination Subscriptions Timeline</div>
  <table>
    <thead><tr><th>Plan Name</th><th>Status</th><th>Start Date</th><th>End Date</th></tr></thead>
    <tbody>${subscriptionsHtml}</tbody>
  </table>

  <div class="section-title">4. Payment & Fee History</div>
  <table>
    <thead><tr><th>Reference</th><th>Amount</th><th>Method</th><th>Transaction ID</th><th>Status</th><th>Date</th></tr></thead>
    <tbody>${paymentsHtml}</tbody>
  </table>

  ${docUrl ? `
  <div class="section-title">5. Uploaded Identity / Admission Document</div>
  <div class="doc-preview">
    <p style="margin:0 0 6px;">File: ${escapeHtml(student.documentFile)}</p>
    ${/\.(png|jpe?g|webp|gif|bmp)$/i.test(docUrl) ? `<img src="${escapeHtml(docUrl)}" alt="Uploaded Document" />` : ''}
  </div>` : ''}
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

/**
 * Exports student roster (Full Institute or Branch-Scoped) to SpreadsheetML Excel (.xls)
 */
export function exportStudentsToExcel(students, { scopeLabel = 'All Branches', filePrefix = 'Students_Report' } = {}) {
  const rows = Array.isArray(students) ? students : [];
  const generatedOn = new Date().toLocaleString('en-GB');

  const tableRows = rows
    .map((s) => {
      const activeSub = (s.subscriptions || []).find((sub) => sub.status === 'ACTIVE');
      const queuedSubs = (s.subscriptions || []).filter((sub) => sub.status === 'QUEUED');
      const enrolledCourses = (s.enrollments || []).length > 0
        ? s.enrollments.map((e) => e.course?.name).filter(Boolean).join(', ')
        : (s.course?.name || '—');
      const totalVerifiedPaid = (s.payments || [])
        .filter((p) => p.status === 'VERIFIED')
        .reduce((sum, p) => sum + (parseFloat(p.amount) || 0), 0);

      const cells = [
        s.studentId || '—',
        s.fullName || '—',
        s.fatherName || '—',
        s.motherName || '—',
        s.user?.email || '—',
        s.mobile || '—',
        s.aadhaarNo || '—',
        fmtDate(s.dateOfBirth),
        s.gender || '—',
        s.address || '—',
        s.branch ? `${s.branch.name} (${s.branch.branchCode})` : '—',
        s.classLevel || '—',
        enrolledCourses,
        s.batch?.name || '—',
        s.approvalStatus || '—',
        activeSub ? `${activeSub.plan?.name || 'Plan'} (ends ${fmtDate(activeSub.endDate)})` : 'None',
        queuedSubs.length > 0
          ? queuedSubs.map((q) => `${q.plan?.name || 'Plan'} (starts ${fmtDate(q.startDate)})`).join('; ')
          : 'None',
        totalVerifiedPaid,
        fmtDate(s.createdAt),
      ];

      return `<tr>${cells
        .map((c, idx) =>
          idx === 17
            ? `<td ss:Type="Number">${Number(c) || 0}</td>`
            : `<td>${escapeHtml(c)}</td>`
        )
        .join('')}</tr>`;
    })
    .join('');

  const html = `
  <html xmlns:o="urn:schemas-microsoft-com:office:office"
        xmlns:x="urn:schemas-microsoft-com:office:excel"
        xmlns="http://www.w3.org/TR/REC-html40">
  <head>
    <meta charset="utf-8" />
    <style>
      table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
      th { background-color: #065f46; color: #ffffff; font-weight: bold; border: 1px solid #047857; padding: 6px 8px; }
      td { border: 1px solid #d1d5db; padding: 5px 8px; vertical-align: top; }
      .title { font-size: 14pt; font-weight: bold; color: #065f46; }
    </style>
  </head>
  <body>
    <table>
      <tr><td colspan="19" class="title">LSC ExamHub — Student Directory Export (${escapeHtml(scopeLabel)}) — Generated ${escapeHtml(generatedOn)}</td></tr>
      <tr><td colspan="19">Total Students Exported: ${rows.length}</td></tr>
      <tr>
        <th>Student ID</th>
        <th>Full Name</th>
        <th>Father Name</th>
        <th>Mother Name</th>
        <th>Email</th>
        <th>Mobile</th>
        <th>Aadhaar No</th>
        <th>Date of Birth</th>
        <th>Gender</th>
        <th>Address</th>
        <th>Branch</th>
        <th>Class Level</th>
        <th>Enrolled Course(s)</th>
        <th>Batch</th>
        <th>Status</th>
        <th>Active Subscription</th>
        <th>Queued Subscription(s)</th>
        <th>Total Verified Fees Paid (₹)</th>
        <th>Registered Date</th>
      </tr>
      ${tableRows}
    </table>
  </body>
  </html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filePrefix}_${stamp}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
