// ============================================================
// LSC ExamHub - Branch Institutional Analytics & Reports Engine
// Branch-Scoped & Institute-Wide Student, Faculty, Examination & Financial Reports
// Includes Individual & Consolidated Dossiers, Visual Charts & Excel/PDF Exports
// ============================================================

'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  BarChart3,
  Users,
  UserCheck,
  ClipboardCheck,
  BookOpen,
  CreditCard,
  TrendingUp,
  ScanLine,
  Building2,
  RefreshCw,
  Download,
  Loader2,
  Search,
  CheckCircle2,
  AlertTriangle,
  FileSpreadsheet,
  Printer,
  PieChart,
  MapPin,
  Phone,
  Mail,
  Clock,
  Award,
  Layers,
  GraduationCap,
  ExternalLink,
  ShieldCheck,
  ArrowRight,
  FileDown,
} from 'lucide-react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import { useAuth } from '../../../context/AuthContext';
import { useSiteConfig } from '../../../context/SiteConfigContext';
import { downloadBranchCertificatePdf } from '../../../lib/branchCertificate';

const REPORT_TYPES = [
  { id: 'full', label: 'Full Institutional Report & Charts', icon: TrendingUp },
  { id: 'students', label: 'Student Enrollment Report', icon: Users },
  { id: 'teachers', label: 'Faculty Allocation Report', icon: UserCheck },
  { id: 'exams', label: 'Examination Schedule & Status Report', icon: ClipboardCheck },
  { id: 'courses', label: 'Curriculum & Courses Report', icon: BookOpen },
  { id: 'payments', label: 'Payment Collection Report', icon: CreditCard },
  { id: 'subscriptions', label: 'Subscription Retention Report', icon: Layers },
  { id: 'performance', label: 'Academic Performance & Pass Rate', icon: TrendingUp },
  { id: 'omr', label: 'OMR Evaluation Report', icon: ScanLine },
];

function AdminReportsContent() {
  const { user } = useAuth();
  const { config: siteConfig } = useSiteConfig();
  const searchParams = useSearchParams();
  const initialBranchId = searchParams.get('branchId') || 'ALL';

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';

  const [reportType, setReportType] = useState('full');
  const [selectedBranchId, setSelectedBranchId] = useState(initialBranchId);
  const [branches, setBranches] = useState([]);
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Super Admin: Load active non-archived branches
  useEffect(() => {
    if (isSuperAdmin) {
      api.get('/branches?limit=500').then((res) => {
        if (res?.success) {
          const raw = res.data?.items || res.data?.branches || (Array.isArray(res.data) ? res.data : []);
          const activeOnly = raw.filter((b) => b.status !== 'ARCHIVED');
          setBranches(activeOnly);

          // If a deleted branch ID was currently selected, auto-reset to ALL
          if (selectedBranchId && selectedBranchId !== 'ALL') {
            const exists = activeOnly.some((b) => String(b.id) === String(selectedBranchId));
            if (!exists) {
              setSelectedBranchId('ALL');
            }
          }
        }
      });
    }
  }, [isSuperAdmin]);

  const loadReport = useCallback(async () => {
    try {
      setLoading(true);
      let endpoint = '';
      if (isBranchAdmin) {
        endpoint = `/branches/current/reports?type=${reportType}`;
      } else if (!selectedBranchId || selectedBranchId === 'ALL') {
        endpoint = `/branches/ALL/reports?type=${reportType}`;
      } else {
        endpoint = `/branches/${selectedBranchId}/reports?type=${reportType}`;
      }

      const res = await api.get(endpoint);
      if (res?.success && res?.data) {
        // If the specific branch was not found/deleted, auto fall back to ALL
        if (res.data.notFound && selectedBranchId !== 'ALL') {
          setSelectedBranchId('ALL');
          return;
        }
        setReportData(res.data);
      }
    } catch (err) {
      console.error('Failed to load branch reports:', err);
    } finally {
      setLoading(false);
    }
  }, [isBranchAdmin, selectedBranchId, reportType]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const isAllBranches = selectedBranchId === 'ALL' || reportData?.isAllBranches;
  const branchInfo = reportData?.branch || user?.branch;
  const isFullReport = reportType === 'full';

  // Helper to generate visual ASCII/Unicode bar for Excel
  const makeUnicodeBar = (pct) => {
    const safePct = Math.max(0, Math.min(100, Math.round(pct)));
    const filled = Math.round(safePct / 5);
    const empty = 20 - filled;
    return '█'.repeat(filled) + '░'.repeat(empty);
  };

  // Comprehensive Excel Workbook Export with Embedded Visual Graphs & Charts
  const handleExportExcel = async () => {
    if (!reportData) return;

    let activeData = reportData;
    if (reportType !== 'full') {
      try {
        const endpoint = isBranchAdmin
          ? '/branches/current/reports?type=full'
          : !selectedBranchId || selectedBranchId === 'ALL'
          ? '/branches/ALL/reports?type=full'
          : `/branches/${selectedBranchId}/reports?type=full`;
        const fullRes = await api.get(endpoint);
        if (fullRes?.success && fullRes.data) {
          activeData = fullRes.data;
        }
      } catch (e) {
        // Fallback to currently loaded reportData if fetch fails
      }
    }

    const b = activeData.branch || user?.branch || {};
    const summary = activeData.summary || {};
    const students = activeData.students || (Array.isArray(activeData.data) && reportType === 'students' ? activeData.data : []);
    const studentAllCourses = activeData.studentAllCourses || [];
    const offeredCourses = activeData.offeredCourses || (Array.isArray(activeData.data) && reportType === 'courses' ? activeData.data : []);
    const exams = activeData.exams || (Array.isArray(activeData.data) && reportType === 'exams' ? activeData.data : []);
    const teachers = activeData.teachers || (Array.isArray(activeData.data) && reportType === 'teachers' ? activeData.data : []);
    const branchComparison = activeData.branches || [];

    const totalStudentsCount = summary.totalStudents ?? students.length;

    // Build rich HTML SpreadsheetML workbook recognized natively by Microsoft Excel
    let html = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
      <style>
        body { font-family: 'Segoe UI', Calibri, Arial, sans-serif; font-size: 11pt; color: #0f172a; margin: 20px; }
        table { border-collapse: collapse; width: 100%; margin-bottom: 24px; }
        .header-table th { background-color: #064e3b; color: #ffffff; font-size: 14pt; padding: 14px; text-align: left; }
        .section-header th { background-color: #0f172a; color: #ffffff; font-size: 11pt; font-weight: bold; padding: 10px; text-align: left; }
        .sub-header th { background-color: #1e293b; color: #f8fafc; font-size: 10pt; padding: 8px; text-align: left; }
        th { background-color: #f1f5f9; color: #334155; font-weight: bold; padding: 8px 10px; border: 1px solid #cbd5e1; text-align: left; font-size: 10pt; }
        td { padding: 7px 10px; border: 1px solid #e2e8f0; font-size: 10pt; vertical-align: middle; }
        .kpi-title { font-weight: bold; color: #64748b; font-size: 9pt; text-transform: uppercase; }
        .kpi-value { font-weight: 800; font-size: 16pt; color: #064e3b; }
        .bar-container { background-color: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 4px; height: 18px; width: 100%; overflow: hidden; display: block; }
        .bar-fill { background-color: #059669; height: 18px; color: #ffffff; font-size: 9pt; font-weight: bold; text-align: center; line-height: 18px; }
        .bar-blue { background-color: #2563eb; height: 18px; color: #ffffff; font-size: 9pt; font-weight: bold; text-align: center; line-height: 18px; }
        .bar-purple { background-color: #7c3aed; height: 18px; color: #ffffff; font-size: 9pt; font-weight: bold; text-align: center; line-height: 18px; }
        .mono { font-family: 'Consolas', 'Courier New', monospace; }
        .highlight { background-color: #f0fdf4; font-weight: bold; color: #166534; }
      </style>
    </head>
    <body>

      <!-- TITLE HEADER -->
      <table class="header-table">
        <tr>
          <th colspan="7">
            LEARN STUDY CENTER — INSTITUTIONAL ANALYTICAL REPORT
          </th>
        </tr>
      </table>

      <!-- METADATA & SCOPE -->
      <table>
        <tr>
          <td colspan="2"><b>Scope:</b></td>
          <td colspan="5"><b>${isAllBranches ? 'CONSOLIDATED INSTITUTE-WIDE (ALL OPERATING BRANCHES)' : (b.name || 'Branch Report')}</b></td>
        </tr>
        <tr>
          <td colspan="2"><b>Branch Code / ID:</b></td>
          <td colspan="5" class="mono"><b>${b.branchCode || 'INSTITUTE-WIDE'}</b></td>
        </tr>
        <tr>
          <td colspan="2"><b>Export Timestamp:</b></td>
          <td colspan="5">${new Date().toLocaleString()}</td>
        </tr>
        <tr>
          <td colspan="2"><b>Status:</b></td>
          <td colspan="5">${b.status || 'ACTIVE'}</td>
        </tr>
      </table>

      <!-- EXECUTIVE SUMMARY METRICS GRID -->
      <table>
        <tr class="section-header">
          <th colspan="7">1. EXECUTIVE SUMMARY & KEY PERFORMANCE INDICATORS</th>
        </tr>
        <tr style="background-color: #f8fafc;">
          <td class="kpi-title">${isAllBranches ? 'Total Branches' : 'Branch Scope'}</td>
          <td class="kpi-title">Total Students</td>
          <td class="kpi-title">Active Students</td>
          <td class="kpi-title">Student Courses</td>
          <td class="kpi-title">Offered Courses</td>
          <td class="kpi-title">Average Pass Rate</td>
          <td class="kpi-title">Total Collections</td>
        </tr>
        <tr>
          <td class="kpi-value">${isAllBranches ? (summary.totalBranches || branchComparison.length) : 'Single Branch'}</td>
          <td class="kpi-value">${summary.totalStudents ?? students.length}</td>
          <td class="kpi-value" style="color: #059669;">${summary.activeStudents ?? 0}</td>
          <td class="kpi-value" style="color: #2563eb;">${summary.studentAllCoursesCount ?? studentAllCourses.length}</td>
          <td class="kpi-value" style="color: #7c3aed;">${summary.offeredCoursesCount ?? offeredCourses.length}</td>
          <td class="kpi-value" style="color: #047857;">${summary.passPercentage ?? 0}%</td>
          <td class="kpi-value" style="color: #0f766e;">₹${Number(summary.totalRevenue || 0).toLocaleString()}</td>
        </tr>
      </table>

      <!-- VISUAL CHARTS & GRAPHICAL BREAKDOWN SECTION -->
      <table>
        <tr class="section-header">
          <th colspan="7">2. VISUAL CHARTS & GRAPHICAL BREAKDOWN</th>
        </tr>
      </table>

      <!-- CHART 1: STUDENT ENROLLED COURSES GRAPHICAL DISTRIBUTION -->
      <table>
        <tr class="sub-header">
          <th colspan="7">CHART A: STUDENT ENROLLED COURSES DISTRIBUTION (STUDENTS PER COURSE)</th>
        </tr>
        <tr style="background-color: #f8fafc;">
          <th>Course Name</th>
          <th>Code</th>
          <th>Enrolled Students</th>
          <th>Cohort Share</th>
          <th colspan="3">Visual Graphical Bar & Progress Chart</th>
        </tr>
        ${studentAllCourses.length === 0 ? `
          <tr><td colspan="7" style="text-align: center; color: #94a3b8; padding: 16px;">No student course enrollments recorded.</td></tr>
        ` : studentAllCourses.map((c) => {
          const pct = totalStudentsCount > 0 ? Math.round(((c.enrolledCount || 0) / totalStudentsCount) * 100) : 0;
          const uBar = makeUnicodeBar(pct);
          return `
          <tr>
            <td><b>${c.name}</b></td>
            <td class="mono">${c.code}</td>
            <td><b>${c.enrolledCount}</b> Students</td>
            <td><b>${pct}%</b></td>
            <td class="mono" style="color: #059669; font-size: 11pt; letter-spacing: 1px;" colspan="2">
              ${uBar} (${pct}%)
            </td>
            <td>
              <div class="bar-container">
                <div class="bar-fill" style="width: ${Math.max(5, pct)}%;">${pct}%</div>
              </div>
            </td>
          </tr>`;
        }).join('')}
      </table>
    `;

    // If Institute-Wide: CHART 2: BRANCH-BY-BRANCH DISTRIBUTION GRAPH
    if (isAllBranches && branchComparison.length > 0) {
      html += `
      <table>
        <tr class="sub-header">
          <th colspan="7">CHART B: BRANCH-BY-BRANCH STUDENT DISTRIBUTION COMPARISON</th>
        </tr>
        <tr style="background-color: #f8fafc;">
          <th>Branch Name</th>
          <th>Branch Code</th>
          <th>Location</th>
          <th>Students Count</th>
          <th>Institute Share</th>
          <th colspan="2">Visual Graphical Comparison Bar</th>
        </tr>
        ${branchComparison.map((bItem) => {
          const bPct = totalStudentsCount > 0 ? Math.round((bItem.studentsCount / totalStudentsCount) * 100) : 0;
          const uBar = makeUnicodeBar(bPct);
          return `
          <tr>
            <td><b>${bItem.name}</b></td>
            <td class="mono">${bItem.branchCode}</td>
            <td>${bItem.city || 'N/A'}, ${bItem.state || ''}</td>
            <td><b>${bItem.studentsCount}</b> Students</td>
            <td><b>${bPct}%</b></td>
            <td class="mono" style="color: #2563eb; font-size: 11pt; letter-spacing: 1px;">
              ${uBar} (${bPct}%)
            </td>
            <td>
              <div class="bar-container">
                <div class="bar-blue" style="width: ${Math.max(5, bPct)}%;">${bPct}%</div>
              </div>
            </td>
          </tr>`;
        }).join('')}
      </table>
      `;
    }

    // SECTION 3: BRANCH CAPACITY & PERFORMANCE LEDGER (When all branches)
    if (isAllBranches && branchComparison.length > 0) {
      html += `
      <table>
        <tr class="section-header">
          <th colspan="7">3. INSTITUTIONAL BRANCH CAPACITY & PERFORMANCE LEDGER</th>
        </tr>
        <tr>
          <th>Branch Name</th>
          <th>Code</th>
          <th>City / State</th>
          <th>Students (Active)</th>
          <th>Offered Courses</th>
          <th>Exams</th>
          <th>Average Pass Rate</th>
        </tr>
        ${branchComparison.map((bItem) => `
          <tr>
            <td><b>${bItem.name}</b></td>
            <td class="mono">${bItem.branchCode}</td>
            <td>${bItem.city || 'N/A'}, ${bItem.state || ''}</td>
            <td><b>${bItem.studentsCount}</b> (${bItem.activeStudents} Active)</td>
            <td>${bItem.coursesCount} Courses</td>
            <td>${bItem.examsCount} Exams</td>
            <td class="highlight">${bItem.passPercentage}%</td>
          </tr>
        `).join('')}
      </table>
      `;
    }

    // SECTION 4: STUDENT ENROLLED COURSES BREAKDOWN (COURSES PURSUED BY STUDENTS)
    html += `
    <table>
      <tr class="section-header">
        <th colspan="7">${isAllBranches ? '4' : '3'}. STUDENT ENROLLED COURSES (PURSUED BY REGISTERED STUDENTS)</th>
      </tr>
      <tr>
        <th>Course Name</th>
        <th>Course Code</th>
        <th>Enrolled Students</th>
        <th>Active Students</th>
        <th>Pending Students</th>
        <th>Duration</th>
        <th>Price</th>
      </tr>
      ${studentAllCourses.length === 0 ? `
        <tr><td colspan="7" style="text-align: center; color: #94a3b8; padding: 12px;">No student course enrollments currently recorded.</td></tr>
      ` : studentAllCourses.map((c) => `
        <tr>
          <td><b>${c.name}</b></td>
          <td class="mono font-bold">${c.code}</td>
          <td><b>${c.enrolledCount}</b> Students</td>
          <td style="color: #059669;">${c.activeCount} Active</td>
          <td style="color: #d97706;">${c.pendingCount} Pending</td>
          <td>${c.duration || 'N/A'}</td>
          <td>₹${c.price || 0}</td>
        </tr>
      `).join('')}
    </table>
    `;

    // SECTION 5: BRANCH OFFERED COURSES CATALOG
    html += `
    <table>
      <tr class="section-header">
        <th colspan="7">${isAllBranches ? '5' : '4'}. BRANCH OFFERED COURSES CATALOG</th>
      </tr>
      <tr>
        <th>Course Name</th>
        <th>Course Code</th>
        <th>Scope</th>
        <th>Duration</th>
        <th>Price</th>
        <th>Modules</th>
        <th>Status</th>
      </tr>
      ${offeredCourses.length === 0 ? `
        <tr><td colspan="7" style="text-align: center; color: #94a3b8; padding: 12px;">No courses currently offered in this catalog.</td></tr>
      ` : offeredCourses.map((c) => `
        <tr>
          <td><b>${c.name || c.title}</b></td>
          <td class="mono font-bold">${c.code}</td>
          <td>${c.scope || 'GLOBAL'}</td>
          <td>${c.duration || 'N/A'}</td>
          <td>₹${c.price || 0}</td>
          <td>${c._count?.modules || 0} Modules</td>
          <td>${c.status || 'ACTIVE'}</td>
        </tr>
      `).join('')}
    </table>
    `;

    // SECTION 6: COMPLETE STUDENTS ROSTER (UNTRUNCATED)
    html += `
    <table>
      <tr class="section-header">
        <th colspan="7">${isAllBranches ? '6' : '5'}. INDIVIDUAL BRANCH STUDENTS ROSTER (${students.length} REGISTERED STUDENTS)</th>
      </tr>
      <tr>
        <th>Student ID</th>
        <th>Student Full Name</th>
        <th>Branch</th>
        <th>Enrolled Course</th>
        <th>Email / Mobile</th>
        <th>Admission Date</th>
        <th>Verification Status</th>
      </tr>
      ${students.length === 0 ? `
        <tr><td colspan="7" style="text-align: center; color: #94a3b8; padding: 16px;">No students enrolled in this scope.</td></tr>
      ` : students.map((st) => {
        const email = st.user?.email || st.email || 'N/A';
        const name = st.fullName || st.user?.name || st.name || 'N/A';
        const courseName = st.course?.name || st.courseName || 'Unassigned';
        const admDate = st.createdAt ? new Date(st.createdAt).toLocaleDateString() : 'N/A';
        const stStatus = st.approvalStatus || st.status || 'ACTIVE';
        const branchLabel = st.branch?.name || b.name || 'Main Branch';
        return `
        <tr>
          <td class="mono font-bold" style="color: #064e3b;">${st.studentId || st.rollNumber || 'PENDING'}</td>
          <td><b>${name}</b></td>
          <td>${branchLabel}</td>
          <td>${courseName}</td>
          <td>${email} / ${st.mobile || 'N/A'}</td>
          <td>${admDate}</td>
          <td class="${stStatus === 'ACTIVE' ? 'highlight' : ''}">${stStatus}</td>
        </tr>`;
      }).join('')}
    </table>
    `;

    // SECTION 7: EXAMINATIONS & ASSESSMENTS
    if (exams.length > 0) {
      html += `
      <table>
        <tr class="section-header">
          <th colspan="7">${isAllBranches ? '7' : '6'}. BRANCH EXAMINATIONS & ASSESSMENTS</th>
        </tr>
        <tr>
          <th>Exam Title</th>
          <th>Code</th>
          <th>Branch</th>
          <th>Duration</th>
          <th>Total Marks</th>
          <th>Attempts Recorded</th>
          <th>Status</th>
        </tr>
        ${exams.map((ex) => `
          <tr>
            <td><b>${ex.title}</b></td>
            <td class="mono">${ex.examCode}</td>
            <td>${ex.branch?.name || b.name || 'Global'}</td>
            <td>${ex.durationMinutes} mins</td>
            <td>${ex.totalMarks}</td>
            <td>${ex._count?.attempts || 0}</td>
            <td>${ex.status}</td>
          </tr>
        `).join('')}
      </table>
      `;
    }

    // SECTION 8: FACULTY & ACADEMIC PERSONNEL
    if (teachers.length > 0) {
      html += `
      <table>
        <tr class="section-header">
          <th colspan="7">${isAllBranches ? '8' : '7'}. FACULTY & ACADEMIC PERSONNEL</th>
        </tr>
        <tr>
          <th colspan="2">Faculty Member</th>
          <th>Branch</th>
          <th colspan="2">Email</th>
          <th>Designation</th>
          <th>Role</th>
        </tr>
        ${teachers.map((t) => `
          <tr>
            <td colspan="2"><b>${t.fullName || t.teacher?.user?.name || 'Faculty'}</b></td>
            <td>${t.branch?.name || b.name || 'Central'}</td>
            <td colspan="2">${t.user?.email || t.email || 'N/A'}</td>
            <td>${t.designation || 'Instructor'}</td>
            <td>${t.role || 'TEACHER'}</td>
          </tr>
        `).join('')}
      </table>
      `;
    }

    html += `
    </body>
    </html>
    `;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const scopeClean = isAllBranches ? 'INSTITUTE_WIDE_ALL_BRANCHES' : (b.branchCode || 'BRANCH').replace(/[^a-zA-Z0-9_-]/g, '_');
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute('href', url);
    link.setAttribute('download', `Institutional_Report_${scopeClean}_${dateStr}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // PDF Export via Browser Print Dialog
  const handleExportPDF = () => {
    window.print();
  };

  // Filter list for non-full reports
  const rawList = reportData?.data || [];
  const filteredList = Array.isArray(rawList)
    ? rawList.filter((item) => {
        const itemStr = JSON.stringify(item).toLowerCase();
        return itemStr.includes(searchQuery.toLowerCase());
      })
    : [];

  // Filtered lists for full report
  const fullStudents = reportData?.students || [];
  const filteredFullStudents = fullStudents.filter((st) => {
    const q = searchQuery.toLowerCase();
    return (
      (st.fullName || '').toLowerCase().includes(q) ||
      (st.studentId || '').toLowerCase().includes(q) ||
      (st.user?.email || '').toLowerCase().includes(q) ||
      (st.course?.name || '').toLowerCase().includes(q) ||
      (st.branch?.name || '').toLowerCase().includes(q)
    );
  });

  const studentAllCourses = reportData?.studentAllCourses || [];
  const offeredCourses = reportData?.offeredCourses || [];
  const branchComparison = reportData?.branches || [];
  const summary = reportData?.summary || {
    totalBranches: 0,
    totalStudents: 0,
    activeStudents: 0,
    pendingStudents: 0,
    studentAllCoursesCount: 0,
    offeredCoursesCount: 0,
    facultyCount: 0,
    examsCount: 0,
    passPercentage: 0,
    totalRevenue: 0,
  };

  return (
    <div id="branch-printable-report" className="space-y-6 printable-report">
      {/* Global Print-Only Header */}
      <div className="hidden print:block mb-6 border-b pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-black text-gray-900">LEARN STUDY CENTER</h1>
            <p className="text-xs text-gray-600 font-bold uppercase tracking-wider mt-0.5">
              Official Institutional Branch Audit & Analytical Report
            </p>
          </div>
          <div className="text-right">
            <span className="font-mono text-sm font-black text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded border border-emerald-200">
              {isAllBranches ? 'INSTITUTE-WIDE' : (branchInfo?.branchCode || 'BRANCH-CODE')}
            </span>
            <p className="text-[10px] text-gray-500 mt-1">
              Printed on {new Date().toLocaleString()}
            </p>
          </div>
        </div>
      </div>

      {/* Screen Header Toolbar (Hidden in Print) */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 print:hidden">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-gray-950 tracking-tight">Institutional Branch Reports</h1>
            <Badge variant={isAllBranches ? 'purple' : 'success'} size="sm">
              {isAllBranches
                ? 'INSTITUTE-WIDE (ALL BRANCHES)'
                : branchInfo
                ? `${branchInfo.name.toUpperCase()} SCOPE`
                : 'BRANCH SCOPED'}
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Authoritative institutional analytics covering individual branch reports, consolidated institute-wide reports, student courses, and complete performance.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap w-full xl:w-auto min-w-0">
          {/* Branch Selector for Super Admin / Admin */}
          {isSuperAdmin && (
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-200 shadow-2xs w-full sm:w-auto max-w-full min-w-0">
              <Building2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <select
                value={selectedBranchId || 'ALL'}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="text-xs font-semibold text-gray-800 bg-transparent focus:outline-none w-full sm:w-auto max-w-full sm:max-w-[230px] min-w-0 truncate"
              >
                <option value="ALL">🏢 All Branches (Consolidated Institute-Wide)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.branchCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <Button variant="outline" size="sm" onClick={loadReport} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={loading || !reportData}
            className="border-emerald-600 text-emerald-800 hover:bg-emerald-50 font-bold"
            title="Download full report into Excel with embedded graphs and charts"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-emerald-700" />
            Download Excel Report (With Charts)
          </Button>

          <Button
            size="sm"
            onClick={handleExportPDF}
            disabled={loading || !reportData}
            className="bg-emerald-900 hover:bg-emerald-950 text-white font-bold"
            title="Download full publication-grade report in PDF format"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            Download PDF Report
          </Button>
        </div>
      </div>

      {/* Report Types Tabs Bar (Hidden in Print) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2 print:hidden">
        {REPORT_TYPES.map((rt) => {
          const Icon = rt.icon;
          const isSelected = reportType === rt.id;
          return (
            <button
              key={rt.id}
              onClick={() => setReportType(rt.id)}
              className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                isSelected
                  ? 'bg-gray-950 text-white border-gray-950 shadow-sm'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              <Icon className={`w-4 h-4 mb-1.5 ${isSelected ? 'text-emerald-400' : 'text-gray-500'}`} />
              <span className="text-[11px] font-bold leading-tight line-clamp-2">{rt.label}</span>
            </button>
          );
        })}
      </div>

      {/* FULL INSTITUTIONAL DOSSIER & ANALYTICS VIEW */}
      {isFullReport ? (
        <div className="space-y-6">
          {/* 1. Branch Identity & Information Dossier Banner */}
          <Card className="bg-white border-gray-200 shadow-xs p-5 print:shadow-none print:border-gray-300">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center flex-shrink-0">
                  <Building2 className="w-7 h-7" />
                </div>
                <div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <h2 className="text-2xl font-black text-gray-950 tracking-tight">
                      {isAllBranches
                        ? 'All Institutional Branches (Consolidated Institute-Wide)'
                        : branchInfo?.name || 'Institutional Branch'}
                    </h2>
                    <span className="font-mono text-xs font-bold bg-gray-100 text-gray-800 px-2 py-0.5 rounded border border-gray-200">
                      {isAllBranches ? 'INSTITUTE-WIDE' : branchInfo?.branchCode || 'CODE-PENDING'}
                    </span>
                    {!isAllBranches && branchInfo?.registrationId && (
                      <span className="font-mono text-[11px] font-bold bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200">
                        Reg: {branchInfo.registrationId}
                      </span>
                    )}
                    <Badge variant={isAllBranches ? 'purple' : branchInfo?.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                      {isAllBranches ? 'CONSOLIDATED SCOPE' : branchInfo?.status || 'ACTIVE'}
                    </Badge>
                  </div>
                  <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                    {isAllBranches
                      ? 'Consolidated operational overview aggregated across all active institutional branch locations, cohorts, and academic assets.'
                      : branchInfo?.description || 'Authoritative educational branch center for competitive examination preparation and curriculum learning.'}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-gray-500 mt-2 flex-wrap">
                    {isAllBranches ? (
                      <span className="flex items-center gap-1 font-semibold text-emerald-800">
                        <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                        {summary.totalBranches || branches.length} Operating Institutional Centers
                      </span>
                    ) : (
                      <>
                        {branchInfo?.address && (
                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                            {branchInfo.address}, {branchInfo.city}, {branchInfo.state}
                          </span>
                        )}
                        {branchInfo?.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-emerald-700" />
                            {branchInfo.phone}
                          </span>
                        )}
                        {branchInfo?.email && (
                          <span className="flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-emerald-700" />
                            {branchInfo.email}
                          </span>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-2 flex-shrink-0">
                <div className="text-left md:text-right text-xs text-gray-400 bg-gray-50 p-3 rounded-xl border border-gray-100">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Scope Mode</span>
                  <span className="font-bold text-gray-900 block mt-0.5">
                    {isAllBranches ? 'Institute-Wide Aggregation' : 'Isolated Branch Boundary'}
                  </span>
                  <span className="text-[10px] text-emerald-700 font-semibold block mt-0.5">Immutable Audit Ledger</span>
                </div>
                {!isAllBranches && branchInfo?.id && branchInfo.id !== 'ALL' && (
                  <div className="flex items-center gap-2 print:hidden">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => downloadBranchCertificatePdf(branchInfo, siteConfig)}
                      className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                    >
                      <FileDown className="w-3.5 h-3.5 mr-1" />
                      Certificate (PDF)
                    </Button>
                    {isSuperAdmin && (
                      <Link href={`/super-admin/branches/${branchInfo.id}`}>
                        <Button variant="outline" size="sm" className="border-blue-300 text-blue-800 hover:bg-blue-50">
                          <ExternalLink className="w-3.5 h-3.5 mr-1" />
                          Branch Full Record
                        </Button>
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* 2. Executive Metric Overview Cards (8 Key Metrics) */}
          <div className={`grid grid-cols-2 sm:grid-cols-4 ${isAllBranches ? 'xl:grid-cols-8' : 'xl:grid-cols-7'} gap-3`}>
            {/* Metric 1 (if all branches): Total Branches */}
            {isAllBranches && (
              <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Total Branches</span>
                <p className="text-2xl font-black text-purple-700 mt-1">{summary.totalBranches || branches.length}</p>
                <span className="text-[10px] text-purple-600 block mt-1">Operating Centers</span>
              </Card>
            )}

            {/* Metric 2: Students in Scope */}
            <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                {isAllBranches ? 'Total Students' : 'Branch Students'}
              </span>
              <p className="text-2xl font-black text-gray-900 mt-1">{summary.totalStudents}</p>
              <div className="flex items-center justify-center gap-1 mt-1 text-[10px]">
                <span className="text-emerald-700 font-bold">{summary.activeStudents} Active</span>
                <span className="text-gray-300">•</span>
                <span className="text-amber-600 font-semibold">{summary.pendingStudents} Pending</span>
              </div>
            </Card>

            {/* Metric 3: Student Enrolled Courses */}
            <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Student Courses</span>
              <p className="text-2xl font-black text-emerald-800 mt-1">{summary.studentAllCoursesCount}</p>
              <span className="text-[10px] text-gray-500 block mt-1">Pursued by Cohort</span>
            </Card>

            {/* Metric 4: Offered Courses */}
            <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Offered Courses</span>
              <p className="text-2xl font-black text-blue-700 mt-1">{summary.offeredCoursesCount}</p>
              <span className="text-[10px] text-blue-600 block mt-1">Academic Catalog</span>
            </Card>

            {/* Metric 5: Faculty & Staff */}
            <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Faculty & Staff</span>
              <p className="text-2xl font-black text-indigo-700 mt-1">{summary.facultyCount}</p>
              <span className="text-[10px] text-gray-500 block mt-1">Teachers & Staff</span>
            </Card>

            {/* Metric 6: Exams Conducted */}
            <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Exams Conducted</span>
              <p className="text-2xl font-black text-amber-700 mt-1">{summary.examsCount}</p>
              <span className="text-[10px] text-gray-500 block mt-1">Evaluated Tests</span>
            </Card>

            {/* Metric 7: Average Pass Rate */}
            <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Pass Rate</span>
              <p className="text-2xl font-black text-emerald-700 mt-1">{summary.passPercentage}%</p>
              <span className="text-[10px] text-emerald-600 block mt-1">Competence Score</span>
            </Card>

            {/* Metric 8: Total Collections */}
            <Card className="bg-white border-gray-200 p-3.5 text-center shadow-2xs">
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">Collections</span>
              <p className="text-2xl font-black text-teal-800 mt-1">₹{Number(summary.totalRevenue || 0).toLocaleString()}</p>
              <span className="text-[10px] text-gray-500 block mt-1">Verified Receipts</span>
            </Card>
          </div>

          {/* 3. Relative Charts & Graphs Section */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 print:break-inside-avoid">
            {/* If All Branches: Chart A - Branch-by-Branch Distribution */}
            {isAllBranches && (
              <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="w-4 h-4 text-purple-700 flex-shrink-0" />
                    <h3 className="text-sm font-bold text-gray-900">Branch-by-Branch Student Distribution</h3>
                  </div>
                  <span className="text-[11px] text-gray-400 font-medium">Students per Center</span>
                </div>

                {branchComparison.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-400">
                    No operating branches currently provisioned.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {branchComparison.map((bItem, idx) => {
                      const totalSt = summary.totalStudents || 1;
                      const pct = Math.min(100, Math.round(((bItem.studentsCount || 0) / totalSt) * 100));
                      return (
                        <div key={idx} className="space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs min-w-0">
                            <span className="font-bold text-gray-900 break-words min-w-0 max-w-full sm:max-w-[65%]">
                              {bItem.name}{' '}
                              <span className="font-mono text-[10px] text-gray-500 inline-block break-all">({bItem.branchCode})</span>
                            </span>
                            <span className="font-bold text-purple-700 whitespace-nowrap">
                              {bItem.studentsCount} Students ({pct}%)
                            </span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                            <div
                              className="bg-gradient-to-r from-purple-600 to-indigo-500 h-2.5 rounded-full transition-all duration-500"
                              style={{ width: `${Math.max(5, pct)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-gray-400">
                            <span>{bItem.city || 'N/A'}, {bItem.state || ''}</span>
                            <span>{bItem.activeStudents} Active • Pass Rate: {bItem.passPercentage}%</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            )}

            {/* Chart: Student Enrolled Courses Distribution */}
            <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BarChart3 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                  <h3 className="text-sm font-bold text-gray-900">
                    {isAllBranches ? 'Institute-Wide' : 'Branch'} Student Enrolled Courses Distribution
                  </h3>
                </div>
                <span className="text-[11px] text-gray-400 font-medium">Students per Course</span>
              </div>

              {studentAllCourses.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400 space-y-1">
                  <GraduationCap className="w-8 h-8 text-gray-300 mx-auto mb-1" />
                  <p className="font-semibold text-gray-600">No active student course enrollments yet.</p>
                  <p className="text-[11px] text-gray-400">Enrolled candidates will automatically render in this distribution chart.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {studentAllCourses.map((c, idx) => {
                    const totalSt = summary.totalStudents || 1;
                    const percent = Math.min(100, Math.round(((c.enrolledCount || 0) / totalSt) * 100));
                    return (
                      <div key={idx} className="space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs min-w-0">
                          <span className="font-bold text-gray-900 break-words min-w-0 max-w-full sm:max-w-[65%]">
                            {c.name}{' '}
                            <span className="font-mono text-[10px] text-gray-500 inline-block break-all">({c.code})</span>
                          </span>
                          <span className="font-bold text-emerald-800 whitespace-nowrap">
                            {c.enrolledCount} Students ({percent}%)
                          </span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2.5 overflow-hidden">
                          <div
                            className="bg-gradient-to-r from-emerald-600 to-teal-500 h-2.5 rounded-full transition-all duration-500"
                            style={{ width: `${Math.max(5, percent)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-gray-400">
                          <span>{c.activeCount || 0} Active • {c.pendingCount || 0} Pending</span>
                          <span>Duration: {c.duration || 'N/A'} • ₹{c.price || 0}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            {/* Chart: Academic Capacity & Pass Rate */}
            <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-700" />
                  <h3 className="text-sm font-bold text-gray-900">Academic Curriculum Coverage & Capacity</h3>
                </div>
                <span className="text-[11px] text-gray-400 font-medium">Curriculum Reach</span>
              </div>

              <div className="space-y-4 pt-1">
                {/* Offered Courses Bar */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-700">Total Offered Courses</span>
                    <span className="font-bold text-blue-700">{summary.offeredCoursesCount} Available</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
                    <div className="bg-blue-600 h-3 rounded-full w-full" />
                  </div>
                </div>

                {/* Courses with Active Students */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-700">Active Student Enrolled Courses</span>
                    <span className="font-bold text-emerald-700">
                      {summary.studentAllCoursesCount} of {summary.offeredCoursesCount} Active
                    </span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
                    <div
                      className="bg-emerald-600 h-3 rounded-full transition-all duration-500"
                      style={{
                        width: `${
                          summary.offeredCoursesCount > 0
                            ? Math.min(100, Math.round((summary.studentAllCoursesCount / summary.offeredCoursesCount) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>

                {/* Student Verification Split */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-gray-700">Student Verification Split</span>
                    <span className="font-bold text-gray-900">
                      {summary.activeStudents} Active / {summary.pendingStudents} Pending
                    </span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden flex">
                    <div
                      className="bg-emerald-500 h-3"
                      style={{
                        width: `${
                          summary.totalStudents > 0
                            ? (summary.activeStudents / summary.totalStudents) * 100
                            : 0
                        }%`,
                      }}
                      title="Active"
                    />
                    <div
                      className="bg-amber-400 h-3"
                      style={{
                        width: `${
                          summary.totalStudents > 0
                            ? (summary.pendingStudents / summary.totalStudents) * 100
                            : 0
                        }%`,
                      }}
                      title="Pending"
                    />
                  </div>
                </div>

                {/* Performance Summary Pill */}
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[10px] text-gray-400 uppercase font-bold block">Academic Competence</span>
                    <span className="font-bold text-gray-900">Overall Average: {summary.passPercentage}%</span>
                  </div>
                  <Badge variant={summary.passPercentage >= 75 ? 'success' : 'info'} size="sm">
                    {summary.passPercentage >= 75 ? 'EXEMPLARY' : 'STABLE'}
                  </Badge>
                </div>
              </div>
            </Card>
          </div>

          {/* 4. If Institute-Wide: Institutional Branches Ledger */}
          {isAllBranches && branchComparison.length > 0 && (
            <Card className="bg-white border-gray-200 shadow-xs overflow-hidden print:break-inside-avoid">
              <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-purple-700" />
                  <h3 className="text-sm font-bold text-gray-900">
                    Institutional Branches Capacity & Performance Ledger ({branchComparison.length} Centers)
                  </h3>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Branch Name</th>
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-4">Location</th>
                      <th className="py-2.5 px-4">Enrolled Students</th>
                      <th className="py-2.5 px-4">Offered Courses</th>
                      <th className="py-2.5 px-4">Pass Rate</th>
                      <th className="py-2.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {branchComparison.map((bItem) => (
                      <tr key={bItem.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-bold text-gray-900">{bItem.name}</td>
                        <td className="py-2.5 px-4 font-mono text-gray-700">{bItem.branchCode}</td>
                        <td className="py-2.5 px-4 text-gray-600">{bItem.city || 'N/A'}, {bItem.state || ''}</td>
                        <td className="py-2.5 px-4">
                          <span className="font-extrabold text-emerald-800">{bItem.studentsCount}</span>{' '}
                          <span className="text-[10px] text-gray-400">({bItem.activeStudents} Active)</span>
                        </td>
                        <td className="py-2.5 px-4 text-gray-600">{bItem.coursesCount} Courses</td>
                        <td className="py-2.5 px-4 font-bold text-emerald-700">{bItem.passPercentage}%</td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex items-center gap-3">
                            <button
                              onClick={() => setSelectedBranchId(bItem.id)}
                              className="text-emerald-700 hover:text-emerald-900 font-bold inline-flex items-center gap-1 text-[11px]"
                            >
                              <span>Inspect Report</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                            {isSuperAdmin && (
                              <Link
                                href={`/super-admin/branches/${bItem.id}`}
                                className="text-blue-700 hover:text-blue-900 font-bold inline-flex items-center gap-1 text-[11px]"
                              >
                                <span>Full Record</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* 5. Detailed Section: Student Enrolled Courses (All Courses Pursued by Students) */}
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden print:break-inside-avoid">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-700" />
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Student Enrolled Courses ({studentAllCourses.length} Courses Pursued by Candidates)
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    All academic programs actively pursued by students in this scope.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              {studentAllCourses.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400">
                  No courses currently have active student enrollments.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Course Name</th>
                      <th className="py-2.5 px-4">Course Code</th>
                      <th className="py-2.5 px-4">Enrolled Students</th>
                      <th className="py-2.5 px-4">Active / Verified</th>
                      <th className="py-2.5 px-4">Duration</th>
                      <th className="py-2.5 px-4">Price</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {studentAllCourses.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-bold text-gray-900">{c.name}</td>
                        <td className="py-2.5 px-4 font-mono text-gray-700 font-semibold">{c.code}</td>
                        <td className="py-2.5 px-4">
                          <span className="font-extrabold text-emerald-800 text-sm">{c.enrolledCount}</span> Students
                        </td>
                        <td className="py-2.5 px-4 text-gray-600">
                          {c.activeCount} Active • {c.pendingCount} Pending
                        </td>
                        <td className="py-2.5 px-4 text-gray-600">{c.duration || 'N/A'}</td>
                        <td className="py-2.5 px-4 font-bold text-gray-900">₹{c.price || 0}</td>
                        <td className="py-2.5 px-4">
                          <Badge variant="success" size="sm">ACTIVE</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          {/* 6. Detailed Section: Branch Offered Courses Catalog */}
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden print:break-inside-avoid">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-700" />
                <div>
                  <h3 className="text-sm font-bold text-gray-900">
                    Branch Offered Courses Catalog ({offeredCourses.length} Courses Offered)
                  </h3>
                  <p className="text-[11px] text-gray-500">
                    Complete catalog of academic courses offered or available in this scope.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              {offeredCourses.length === 0 ? (
                <div className="py-8 text-center text-xs text-gray-400">
                  No courses currently offered in this catalog.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Offered Course Title</th>
                      <th className="py-2.5 px-4">Course Code</th>
                      <th className="py-2.5 px-4">Scope</th>
                      <th className="py-2.5 px-4">Duration</th>
                      <th className="py-2.5 px-4">Price</th>
                      <th className="py-2.5 px-4">Modules Count</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {offeredCourses.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-bold text-gray-900">{c.name || c.title}</td>
                        <td className="py-2.5 px-4 font-mono text-gray-700 font-semibold">{c.code}</td>
                        <td className="py-2.5 px-4">
                          <Badge variant={c.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                            {c.scope || 'GLOBAL'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4 text-gray-600">{c.duration || 'N/A'}</td>
                        <td className="py-2.5 px-4 font-bold text-emerald-800">₹{c.price || 0}</td>
                        <td className="py-2.5 px-4 text-gray-600">{c._count?.modules || 0} Modules</td>
                        <td className="py-2.5 px-4">
                          <Badge variant={c.status === 'ACTIVE' ? 'success' : 'default'} size="sm">
                            {c.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          {/* 7. Detailed Section: Students Roster */}
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden print:break-inside-avoid">
            <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gray-50/50">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-gray-900">
                  {isAllBranches ? 'Institute-Wide' : 'Individual Branch'} Students Roster ({filteredFullStudents.length} Students)
                </h3>
              </div>

              <div className="relative w-full sm:w-64 print:hidden">
                <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search students, roll no, course..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-500 bg-white"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              {filteredFullStudents.length === 0 ? (
                <div className="py-12 text-center text-xs text-gray-400">
                  <Users className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  No students currently enrolled matching this query.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Student ID</th>
                      <th className="py-2.5 px-4">Student Name</th>
                      {isAllBranches && <th className="py-2.5 px-4">Branch</th>}
                      <th className="py-2.5 px-4">Enrolled Course</th>
                      <th className="py-2.5 px-4">Email / Mobile</th>
                      <th className="py-2.5 px-4">Admission Date</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredFullStudents.map((st) => (
                      <tr key={st.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-mono font-bold text-emerald-800">
                          {st.studentId || 'PENDING'}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-gray-900">
                          {st.fullName || st.user?.name || 'N/A'}
                        </td>
                        {isAllBranches && (
                          <td className="py-2.5 px-4 font-semibold text-purple-700">
                            {st.branch?.name || 'Central'}
                          </td>
                        )}
                        <td className="py-2.5 px-4">
                          {st.course ? (
                            <div>
                              <span className="font-semibold text-gray-800 block truncate max-w-[200px]">
                                {st.course.name}
                              </span>
                              <span className="font-mono text-[10px] text-gray-400">{st.course.code}</span>
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">No Course Assigned</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 text-gray-600">
                          <p className="truncate max-w-[160px]">{st.user?.email || 'N/A'}</p>
                          <p className="text-[11px] text-gray-400">{st.mobile || 'N/A'}</p>
                        </td>
                        <td className="py-2.5 px-4 text-gray-500 whitespace-nowrap">
                          {st.createdAt ? new Date(st.createdAt).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge
                            variant={
                              st.approvalStatus === 'ACTIVE'
                                ? 'success'
                                : st.approvalStatus === 'PENDING'
                                ? 'warning'
                                : 'default'
                            }
                            size="sm"
                          >
                            {st.approvalStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>

          {/* 8. Detailed Section: Examinations */}
          {reportData?.exams?.length > 0 && (
            <Card className="bg-white border-gray-200 shadow-xs overflow-hidden print:break-inside-avoid">
              <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-amber-600" />
                  <h3 className="text-sm font-bold text-gray-900">
                    Examinations & Assessment Records ({reportData.exams.length} Exams)
                  </h3>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Exam Title</th>
                      <th className="py-2.5 px-4">Exam Code</th>
                      {isAllBranches && <th className="py-2.5 px-4">Branch</th>}
                      <th className="py-2.5 px-4">Duration</th>
                      <th className="py-2.5 px-4">Total Marks</th>
                      <th className="py-2.5 px-4">Attempts Recorded</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {reportData.exams.map((ex) => (
                      <tr key={ex.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-bold text-gray-900">{ex.title}</td>
                        <td className="py-2.5 px-4 font-mono text-gray-700">{ex.examCode}</td>
                        {isAllBranches && (
                          <td className="py-2.5 px-4 text-gray-600">{ex.branch?.name || 'Global'}</td>
                        )}
                        <td className="py-2.5 px-4 text-gray-600">{ex.durationMinutes} mins</td>
                        <td className="py-2.5 px-4 font-bold text-gray-800">{ex.totalMarks}</td>
                        <td className="py-2.5 px-4 font-semibold text-emerald-800">{ex._count?.attempts || 0} Attempts</td>
                        <td className="py-2.5 px-4">
                          <Badge variant={ex.status === 'LIVE' ? 'LIVE' : ex.status === 'PUBLISHED' ? 'success' : 'default'} size="sm">
                            {ex.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* 9. Detailed Section: Faculty & Personnel */}
          {reportData?.teachers?.length > 0 && (
            <Card className="bg-white border-gray-200 shadow-xs overflow-hidden print:break-inside-avoid">
              <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-purple-700" />
                  <h3 className="text-sm font-bold text-gray-900">
                    Faculty & Academic Personnel ({reportData.teachers.length} Instructors)
                  </h3>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Faculty Member</th>
                      <th className="py-2.5 px-4">Email</th>
                      {isAllBranches && <th className="py-2.5 px-4">Branch</th>}
                      <th className="py-2.5 px-4">Designation</th>
                      <th className="py-2.5 px-4">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {reportData.teachers.map((t) => (
                      <tr key={t.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="py-2.5 px-4 font-bold text-gray-900">{t.fullName || 'Faculty Member'}</td>
                        <td className="py-2.5 px-4 text-gray-600">{t.user?.email || 'N/A'}</td>
                        {isAllBranches && (
                          <td className="py-2.5 px-4 text-gray-600">{t.branch?.name || 'Central'}</td>
                        )}
                        <td className="py-2.5 px-4 text-gray-800 font-semibold">{t.designation || 'Instructor'}</td>
                        <td className="py-2.5 px-4 text-gray-600">{t.role || 'TEACHER'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      ) : (
        /* GRANULAR CATEGORY TAB TABLES (Existing Behavior Preserved) */
        <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
          {/* Table Toolbar */}
          <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                {REPORT_TYPES.find((r) => r.id === reportType)?.label}
              </span>
              <Badge variant="purple" size="sm">
                Total Records: {reportData?.count || filteredList.length}
              </Badge>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Filter report records..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Content Table by Report Type */}
          <div className="overflow-x-auto">
            {loading ? (
              <div className="py-16 text-center text-gray-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                Generating authoritative branch report...
              </div>
            ) : filteredList.length === 0 ? (
              <div className="py-16 text-center text-gray-400">
                <BarChart3 className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                No records found for this branch report category.
              </div>
            ) : (
              <table className="w-full text-left text-xs border-collapse">
                {/* STUDENTS REPORT */}
                {reportType === 'students' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Student Name</th>
                        <th className="py-2.5 px-4">Roll Number</th>
                        <th className="py-2.5 px-4">Email</th>
                        <th className="py-2.5 px-4">Admission Date</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((st) => (
                        <tr key={st.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{st.fullName || st.user?.name}</td>
                          <td className="py-2.5 px-4 font-mono text-gray-700">{st.studentId || st.rollNumber || 'PENDING'}</td>
                          <td className="py-2.5 px-4 text-gray-500">{st.user?.email}</td>
                          <td className="py-2.5 px-4 text-gray-500">
                            {st.createdAt ? new Date(st.createdAt).toLocaleDateString() : 'N/A'}
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant={st.approvalStatus === 'ACTIVE' || st.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                              {st.approvalStatus || st.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* TEACHERS REPORT */}
                {reportType === 'teachers' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Teacher Name</th>
                        <th className="py-2.5 px-4">Email</th>
                        <th className="py-2.5 px-4">Designation</th>
                        <th className="py-2.5 px-4">Primary Branch</th>
                        <th className="py-2.5 px-4">Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((t) => (
                        <tr key={t.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{t.fullName || t.teacherProfile?.fullName || t.teacher?.user?.name || t.email || 'Faculty Member'}</td>
                          <td className="py-2.5 px-4 text-gray-500">{t.user?.email || t.email || t.teacher?.user?.email || '—'}</td>
                          <td className="py-2.5 px-4 text-gray-700">{t.designation || t.teacherProfile?.designation || 'Instructor'}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={t.isPrimary !== false ? 'success' : 'default'} size="sm">
                              {t.isPrimary !== false ? 'PRIMARY' : 'SECONDARY'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 text-gray-600">{t.role || 'TEACHER'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* EXAMS REPORT */}
                {reportType === 'exams' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Exam Title</th>
                        <th className="py-2.5 px-4">Code</th>
                        <th className="py-2.5 px-4">Scope</th>
                        <th className="py-2.5 px-4">Duration</th>
                        <th className="py-2.5 px-4">Marks</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((ex) => (
                        <tr key={ex.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{ex.title}</td>
                          <td className="py-2.5 px-4 font-mono text-gray-600">{ex.examCode}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={ex.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                              {ex.scope}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4 text-gray-600">{ex.durationMinutes} mins</td>
                          <td className="py-2.5 px-4 text-gray-600">{ex.totalMarks}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={ex.status === 'PUBLISHED' || ex.status === 'ACTIVE' || ex.status === 'LIVE' ? 'success' : 'default'} size="sm">
                              {ex.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* COURSES REPORT */}
                {reportType === 'courses' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Course Name</th>
                        <th className="py-2.5 px-4">Code</th>
                        <th className="py-2.5 px-4">Scope</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((c) => (
                        <tr key={c.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{c.name || c.title}</td>
                          <td className="py-2.5 px-4 font-mono text-gray-600">{c.code}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={c.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                              {c.scope}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant={c.status === 'ACTIVE' ? 'success' : 'default'} size="sm">
                              {c.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* PAYMENTS REPORT */}
                {reportType === 'payments' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Student</th>
                        <th className="py-2.5 px-4">Amount</th>
                        <th className="py-2.5 px-4">Txn ID</th>
                        <th className="py-2.5 px-4">Method</th>
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((p) => (
                        <tr key={p.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{p.student?.fullName || p.student?.user?.name || 'Student'}</td>
                          <td className="py-2.5 px-4 font-black text-emerald-700">₹{p.amount}</td>
                          <td className="py-2.5 px-4 font-mono text-gray-600">{p.transactionId || 'OFFLINE'}</td>
                          <td className="py-2.5 px-4 text-gray-500">{p.paymentMethod}</td>
                          <td className="py-2.5 px-4 text-gray-500">{new Date(p.createdAt).toLocaleDateString()}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={p.status === 'VERIFIED' ? 'success' : p.status === 'PENDING' ? 'warning' : 'danger'} size="sm">
                              {p.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* SUBSCRIPTIONS REPORT */}
                {reportType === 'subscriptions' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Student</th>
                        <th className="py-2.5 px-4">Plan Name</th>
                        <th className="py-2.5 px-4">Start Date</th>
                        <th className="py-2.5 px-4">End Date</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((s) => (
                        <tr key={s.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{s.student?.fullName || s.student?.user?.name || 'Student'}</td>
                          <td className="py-2.5 px-4 font-semibold text-purple-700">{s.plan?.name}</td>
                          <td className="py-2.5 px-4 text-gray-500">{new Date(s.startDate).toLocaleDateString()}</td>
                          <td className="py-2.5 px-4 text-gray-500">{new Date(s.endDate).toLocaleDateString()}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={s.status === 'ACTIVE' ? 'success' : 'default'} size="sm">
                              {s.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* PERFORMANCE & RESULTS REPORT */}
                {reportType === 'performance' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Student</th>
                        <th className="py-2.5 px-4">Exam</th>
                        <th className="py-2.5 px-4">Score</th>
                        <th className="py-2.5 px-4">Percentage</th>
                        <th className="py-2.5 px-4">Grade / Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((res) => (
                        <tr key={res.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{res.student?.fullName || res.student?.user?.name || 'Student'}</td>
                          <td className="py-2.5 px-4 text-gray-700">{res.exam?.title}</td>
                          <td className="py-2.5 px-4 font-bold text-emerald-700">{res.score} / {res.exam?.totalMarks}</td>
                          <td className="py-2.5 px-4 font-semibold text-gray-800">{res.percentage}%</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={res.isPassed || res.resultStatus === 'PASSED' ? 'success' : 'danger'} size="sm">
                              {res.isPassed || res.resultStatus === 'PASSED' ? 'PASSED' : 'FAILED'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}

                {/* OMR REPORT */}
                {reportType === 'omr' && (
                  <>
                    <thead className="bg-gray-50 text-gray-600 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-4">Template Name</th>
                        <th className="py-2.5 px-4">Sheet Type</th>
                        <th className="py-2.5 px-4">Questions</th>
                        <th className="py-2.5 px-4">Associated Exam</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {filteredList.map((o) => (
                        <tr key={o.id} className="hover:bg-gray-50">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{o.name || o.omrSheet?.template?.name || o.omrSheet?.sheetCode || 'OMR Record'}</td>
                          <td className="py-2.5 px-4 font-mono text-gray-600">{o.sheetType || o.pageSize || o.processingStatus || 'A4'}</td>
                          <td className="py-2.5 px-4 text-gray-700">{o.totalQuestions ?? o.questionsCount ?? 50} Questions</td>
                          <td className="py-2.5 px-4 text-gray-500">{o.exam?.title || o.omrSheet?.exam?.title || 'General Template'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </>
                )}
              </table>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-gray-500">Loading reports dashboard...</div>}>
      <AdminReportsContent />
    </Suspense>
  );
}
