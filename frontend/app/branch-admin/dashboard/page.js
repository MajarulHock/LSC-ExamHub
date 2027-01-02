// ============================================================
// LSC ExamHub - Branch Administrator Command Center
// Autonomous Branch Operations, Real-Time KPIs & Local Activity Center
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import {
  Building2,
  Users,
  UserCheck,
  Award,
  UserCog,
  BookOpen,
  ClipboardCheck,
  Activity,
  CheckCircle2,
  Clock,
  CreditCard,
  RefreshCw,
  ScanLine,
  Newspaper,
  TrendingUp,
  AlertCircle,
  Plus,
  ArrowRight,
  ShieldCheck,
  FileText,
  Settings,
  BarChart3,
  Loader2,
  Check,
  Edit2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import AnnouncementRichContent from '../../../components/ui/AnnouncementRichContent';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import useSafePolling from '../../../hooks/useSafePolling';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import PricingFieldsGroup from '../../../components/admin/PricingFieldsGroup';
import BranchGlobalCourseSelectorModal from '../../../components/admin/BranchGlobalCourseSelectorModal';
import { getInitialPricingFields, buildPricingPayload } from '../../../lib/pricing';
import { formatFeatureLinesForInput } from '../../../lib/courseFeatures';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import { useAuth } from '../../../context/AuthContext';

export default function BranchAdminDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [recentPosts, setRecentPosts] = useState([]);
  const [courses, setCourses] = useState([]);
  const [pendingStudents, setPendingStudents] = useState([]);
  const [approvingStudentId, setApprovingStudentId] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modals for branch courses
  const [showCreateCourseModal, setShowCreateCourseModal] = useState(false);
  const [creatingCourse, setCreatingCourse] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [updatingCourse, setUpdatingCourse] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [courseToDelete, setCourseToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [selectedCourseIds, setSelectedCourseIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkCenterOpen, setBulkCenterOpen] = useState(false);
  const [globalCoursesModalOpen, setGlobalCoursesModalOpen] = useState(false);
  const [conductedGlobalCourses, setConductedGlobalCourses] = useState([]);

  const [courseForm, setCourseForm] = useState({
    name: '',
    code: '',
    classLevel: '',
    duration: '6 Months',
    ...getInitialPricingFields(null, '1999'),
    description: '',
    features: '',
    status: 'ACTIVE',
  });

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const [resBranch, resPosts, resCourses, resPending] = await Promise.allSettled([
        api.get('/branches/current', {}, { bypassCache: true }),
        api.get('/posts?limit=5', {}, { bypassCache: true }),
        api.get('/courses', {}, { bypassCache: true }),
        api.get('/students/pending', {}, { bypassCache: true }),
      ]);

      let branchInfo = null;
      if (resBranch.status === 'fulfilled' && resBranch.value?.success) {
        setData(resBranch.value.data);
        branchInfo = resBranch.value.data?.branch || resBranch.value.data;
      }
      if (resPosts.status === 'fulfilled' && resPosts.value?.success) {
        const recent = Array.isArray(resPosts.value.data)
          ? resPosts.value.data
          : Array.isArray(resPosts.value.data?.items)
          ? resPosts.value.data.items
          : [];
        setRecentPosts(recent);
      }
      if (resCourses.status === 'fulfilled' && resCourses.value?.success) {
        const all = resCourses.value.data || [];
        const currentBranchId = user?.branchId || branchInfo?.id;
        setCourses(all.filter((c) => c.scope === 'BRANCH' && c.branchId === currentBranchId));
        setConductedGlobalCourses(all.filter((c) => c.scope === 'GLOBAL'));
      }
      if (resPending.status === 'fulfilled' && resPending.value?.success) {
        setPendingStudents(Array.isArray(resPending.value.data) ? resPending.value.data : []);
      }
    } catch (err) {
      console.error('Failed to load branch admin dashboard:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id, user?.branchId]);

  const handleQuickApproveStudent = async (student) => {
    if (!student?.id) return;
    setApprovingStudentId(student.id);
    try {
      const res = await api.post(`/students/${student.id}/approve`);
      if (res?.success) {
        await loadDashboard();
      } else {
        notify(res?.message || 'Unable to approve student.');
      }
    } catch (err) {
      notify(err.message || 'Failed to approve student.');
    } finally {
      setApprovingStudentId(null);
    }
  };

  useEffect(() => {
    loadDashboard({ silent: false });
    const refreshOnAuth = () => loadDashboard({ silent: false });
    window.addEventListener('lsc:auth-changed', refreshOnAuth);
    return () => {
      window.removeEventListener('lsc:auth-changed', refreshOnAuth);
    };
  }, [loadDashboard]);

  useSafePolling(
    () => loadDashboard({ silent: true }),
    15000,
    { enabled: Boolean(user?.id) }
  );

  const handleOpenCreateCourse = () => {
    setCourseForm({
      name: '',
      code: '',
      classLevel: '',
      duration: '6 Months',
      ...getInitialPricingFields(null, '1999'),
      description: '',
      features: '',
      status: 'ACTIVE',
    });
    setShowCreateCourseModal(true);
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    const pricingCheck = buildPricingPayload(courseForm);
    if (pricingCheck.error) {
      notify(pricingCheck.error);
      return;
    }
    setCreatingCourse(true);
    try {
      const payload = {
        name: courseForm.name.trim(),
        code: courseForm.code.trim().toUpperCase(),
        classLevel: courseForm.classLevel ? courseForm.classLevel.trim() : null,
        duration: courseForm.duration,
        ...pricingCheck.payload,
        description: courseForm.description,
        features: courseForm.features,
        status: courseForm.status,
        scope: 'BRANCH',
        branchId: user?.branchId || data?.branch?.id,
      };
      const res = await api.post('/courses', payload);
      if (res.success) {
        setShowCreateCourseModal(false);
        setCourseForm({
          name: '',
          code: '',
          classLevel: '',
          duration: '6 Months',
          ...getInitialPricingFields(null, '1999'),
          description: '',
          features: '',
          status: 'ACTIVE',
        });
        await loadDashboard({ silent: true });
      }
    } catch (err) {
      notify(err.message || 'Failed to create course for branch.');
    } finally {
      setCreatingCourse(false);
    }
  };

  const handleOpenEditCourse = (course) => {
    setEditingCourse({
      id: course.id,
      name: course.name,
      code: course.code,
      classLevel: course.classLevel || '',
      duration: course.duration || '6 Months',
      ...getInitialPricingFields(course, '0'),
      description: course.description || '',
      features: formatFeatureLinesForInput(course.features),
      status: course.status || 'ACTIVE',
    });
  };

  const handleUpdateCourse = async (e) => {
    e.preventDefault();
    if (!editingCourse) return;
    const pricingCheck = buildPricingPayload(editingCourse);
    if (pricingCheck.error) {
      notify(pricingCheck.error);
      return;
    }
    setUpdatingCourse(true);
    try {
      const payload = {
        name: editingCourse.name.trim(),
        code: editingCourse.code.trim().toUpperCase(),
        classLevel: editingCourse.classLevel ? editingCourse.classLevel.trim() : null,
        duration: editingCourse.duration,
        ...pricingCheck.payload,
        description: editingCourse.description,
        features: editingCourse.features,
        status: editingCourse.status,
      };
      const res = await api.put(`/courses/${editingCourse.id}`, payload);
      if (res.success) {
        setEditingCourse(null);
        await loadDashboard({ silent: true });
      }
    } catch (err) {
      notify(err.message || 'Failed to update course.');
    } finally {
      setUpdatingCourse(false);
    }
  };

  const handleDeleteCourseClick = (course) => {
    setCourseToDelete(course);
    setDeleteModalOpen(true);
  };

  const handleConfirmDeleteCourse = async ({ timeOption, scheduledAt, reason }) => {
    if (!courseToDelete) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete(`/courses/${courseToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res.success) {
        setDeleteModalOpen(false);
        setCourseToDelete(null);
        await loadDashboard();
      } else {
        notify(res.message || 'Failed to delete course.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete course.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleBulkDeleteCourses = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedCourseIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'courses',
        ids: selectedCourseIds,
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        notify(res.message || 'Selected branch courses processed.');
        setBulkDeleteOpen(false);
        setSelectedCourseIds([]);
        await loadDashboard();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Failed to bulk delete branch courses.');
    } finally {
      setBulkDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-gray-500">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-2" />
        <p className="text-xs font-semibold tracking-wide uppercase">
          Initializing Autonomous Branch Command Center...
        </p>
      </div>
    );
  }

  const branch = data?.branch || user?.branch;
  const metrics = data?.metrics || {};

  const students = metrics.students || {
    total: metrics.totalStudents || 0,
    active: metrics.activeStudents || 0,
    pending: metrics.pendingStudents || 0,
  };
  const exams = metrics.exams || {
    total: (metrics.activeExams || 0) + (metrics.upcomingExams || 0) + (metrics.completedExams || 0),
    active: metrics.activeExams || 0,
    upcoming: metrics.upcomingExams || 0,
    completed: metrics.completedExams || 0,
  };
  const payments = metrics.payments || {
    pending: metrics.pendingPayments || 0,
    verified: metrics.verifiedPayments || 0,
  };
  const subscriptions = metrics.subscriptions || {
    active: metrics.activeSubscriptions || 0,
    total: metrics.activeSubscriptions || 0,
  };
  const perf = metrics.performanceSummary || {
    totalAttempts: data?.performance?.evaluatedAttempts || 0,
    avgScore: data?.performance?.averagePercentage || 0,
    passRate: data?.performance?.passRate || 0,
  };
  const pendingItems = data?.pendingItems || metrics?.pendingItems || {
    students: [],
    payments: [],
    retakes: [],
  };

  const pendingAlerts = [
    ...(students.pending > 0
      ? [
          {
            key: 'students',
            count: students.pending,
            title: `${students.pending} Student Admission${students.pending > 1 ? 's' : ''} Pending Approval`,
            detail:
              pendingItems.students?.length > 0
                ? `Waiting review: ${pendingItems.students.map((s) => `${s.fullName} (${s.studentId})`).join(', ')}`
                : 'New registered branch students awaiting approval and Student ID activation.',
            href: '#pending-branch-students',
            ctaLabel: 'Review Admissions',
            isAnchor: true,
          },
        ]
      : []),
    ...(payments.pending > 0
      ? [
          {
            key: 'payments',
            count: payments.pending,
            title: `${payments.pending} Payment Verification${payments.pending > 1 ? 's' : ''} Pending`,
            detail:
              pendingItems.payments?.length > 0
                ? `Pending receipts: ${pendingItems.payments
                    .map((p) => `${p.paymentReference} (₹${Number(p.amount || 0).toLocaleString('en-IN')} • ${p.student?.fullName || p.student?.studentId || 'Student'})`)
                    .join(', ')}`
                : 'Student UPI/bank fee receipts waiting verification to unlock courses or exams.',
            href: '/admin/payments?status=PENDING',
            ctaLabel: 'Verify Payments',
          },
        ]
      : []),
    ...((metrics.pendingRetakes || 0) > 0
      ? [
          {
            key: 'retakes',
            count: metrics.pendingRetakes,
            title: `${metrics.pendingRetakes} Exam Retake Request${metrics.pendingRetakes > 1 ? 's' : ''} Pending`,
            detail:
              pendingItems.retakes?.length > 0
                ? `Requests: ${pendingItems.retakes
                    .map((r) => `${r.student?.fullName || r.student?.studentId || 'Candidate'} (${r.exam?.examCode || r.exam?.title || 'Exam'})`)
                    .join(', ')}`
                : 'Candidate exam re-attempt requests awaiting approval or rejection.',
            href: '/admin/retakes',
            ctaLabel: 'Review Retakes',
          },
        ]
      : []),
    ...((metrics.omrProcessing || 0) > 0
      ? [
          {
            key: 'omr',
            count: metrics.omrProcessing,
            title: `${metrics.omrProcessing} OMR Sheet${metrics.omrProcessing > 1 ? 's' : ''} Pending Review`,
            detail: 'Uploaded OMR scan sheets currently queued or awaiting manual verification.',
            href: '/admin/omr',
            ctaLabel: 'Open OMR Queue',
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* INSTITUTIONAL PROMINENCE BANNER */}
      <div className="bg-gradient-to-r from-gray-950 via-gray-900 to-emerald-950 text-white p-6 rounded-2xl border border-emerald-900/50 shadow-md relative overflow-hidden">
        <div className="absolute right-0 top-0 bottom-0 opacity-10 pointer-events-none flex items-center pr-10">
          <Building2 className="w-64 h-64 text-emerald-400" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-emerald-400 font-bold text-xs tracking-widest uppercase">
                LEARN STUDY CENTER
              </span>
              <span className="text-gray-600">•</span>
              <span className="text-gray-400 text-xs font-mono">{branch?.branchCode || 'BR-HQ'}</span>
            </div>
            <h1 className="text-xl sm:text-3xl font-black tracking-tight text-white uppercase flex flex-wrap items-center gap-2">
              <span>{branch?.name || 'CENTRAL BRANCH'}</span>
              <Badge variant="success" size="sm" className="normal-case font-bold">
                {branch?.status || 'ACTIVE'}
              </Badge>
            </h1>
            <p className="text-xs text-gray-300 mt-1 max-w-xl">
              Branch Administrative Command Center. All student admissions, examinations, faculty allocations, and branch courses belong exclusively to this branch.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-800/70 border border-emerald-600/50 text-[11px] font-semibold text-emerald-100">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Live Data
            </span>
            <Button variant="darkOutline" size="sm" onClick={() => setBulkCenterOpen(true)}>
              <UploadCloud className="w-3.5 h-3.5 mr-1.5 text-emerald-400" />
              Bulk Upload Center
            </Button>
            <Button variant="darkOutline" size="sm" onClick={() => loadDashboard({ silent: false })}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Refresh
            </Button>
            <Link href="/admin/users">
              <Button variant="darkOutline" size="sm">
                <Users className="w-3.5 h-3.5 mr-1.5" />
                Manage Users &amp; Roles
              </Button>
            </Link>
            <Link href="/admin/branch-settings">
              <Button size="sm" className="bg-emerald-600 hover:bg-emerald-500 text-white">
                <Settings className="w-3.5 h-3.5 mr-1.5" />
                Branch Settings
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* QUICK ACTIONS ROW */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <Link
          href="/admin/students"
          className="p-3 bg-white border border-gray-200 hover:border-emerald-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800"
        >
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <span className="truncate">Admit Student</span>
        </Link>

        <button
          onClick={handleOpenCreateCourse}
          className="p-3 bg-white border border-gray-200 hover:border-blue-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800 text-left cursor-pointer"
        >
          <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center flex-shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <span className="truncate">Add Course</span>
        </button>

        <Link
          href="/admin/exams"
          className="p-3 bg-white border border-gray-200 hover:border-purple-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800"
        >
          <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center flex-shrink-0">
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <span className="truncate">Create Exam</span>
        </Link>

        <Link
          href="/admin/posts"
          className="p-3 bg-white border border-gray-200 hover:border-rose-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800"
        >
          <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-700 flex items-center justify-center flex-shrink-0">
            <Newspaper className="w-4 h-4" />
          </div>
          <span className="truncate">Post Notice</span>
        </Link>

        <Link
          href="/admin/payments"
          className="p-3 bg-white border border-gray-200 hover:border-amber-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800"
        >
          <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
            <CreditCard className="w-4 h-4" />
          </div>
          <span className="truncate">Verify Payments</span>
        </Link>

        <Link
          href="/admin/batches"
          className="p-3 bg-white border border-gray-200 hover:border-emerald-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800"
        >
          <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <span className="truncate">Batches &amp; Timings</span>
        </Link>

        <Link
          href="/admin/reports"
          className="p-3 bg-white border border-gray-200 hover:border-teal-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800"
        >
          <div className="w-7 h-7 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center flex-shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <span className="truncate">Branch Reports</span>
        </Link>
      </div>

      {/* PENDING VERIFICATIONS & ACTION MESSAGE CENTER */}
      {pendingAlerts.length > 0 ? (
        <div
          role="status"
          aria-live="polite"
          className="p-4 sm:p-5 bg-amber-50 border border-amber-300 rounded-2xl shadow-xs space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-amber-950">
                  Pending Branch Verifications & Approvals ({pendingAlerts.reduce((sum, a) => sum + Number(a.count || 0), 0)} Item
                  {pendingAlerts.reduce((sum, a) => sum + Number(a.count || 0), 0) === 1 ? '' : 's'})
                </h2>
                <p className="text-xs text-amber-900/90">
                  Action required by branch administrator. Select an item below to review and approve.
                </p>
              </div>
            </div>
            <Badge variant="warning" size="sm">
              Action Required
            </Badge>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingAlerts.map((alertItem) => (
              <div
                key={alertItem.key}
                className="p-3.5 bg-white rounded-xl border border-amber-200 flex flex-col justify-between gap-2.5 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-gray-900">{alertItem.title}</span>
                    <Badge variant="warning" size="sm">{alertItem.count} Pending</Badge>
                  </div>
                  <p className="text-[11px] text-gray-600 mt-1 leading-relaxed">{alertItem.detail}</p>
                </div>
                <div className="flex justify-end">
                  {alertItem.isAnchor ? (
                    <a
                      href={alertItem.href}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-800 hover:text-amber-950 hover:underline"
                    >
                      <span>{alertItem.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <Link
                      href={alertItem.href}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-900 hover:underline"
                    >
                      <span>{alertItem.ctaLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div
          role="status"
          className="px-4 py-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-3 text-xs text-emerald-900"
        >
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            All branch student admissions, payment receipts, exam retakes, and OMR checks are verified.
          </span>
          <Badge variant="success" size="sm">Up to Date</Badge>
        </div>
      )}

      {/* METRICS ROW 1: ENROLLMENT & PERSONNEL */}
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
          Branch Enrollment & Academic Personnel
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/admin/students"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <Card hover className="h-full bg-white border-gray-200 hover:border-blue-400 shadow-xs transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">Branch Students</span>
                <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-gray-900 mt-2">{students.total}</p>
              <div className="flex items-center justify-between gap-2 mt-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-emerald-700 font-bold">{students.active} Active</span>
                  <span className="text-gray-300">•</span>
                  <span className={students.pending > 0 ? 'text-amber-700 font-bold' : 'text-gray-500 font-medium'}>
                    {students.pending} Pending
                  </span>
                </div>
                <span className="text-[11px] font-bold text-blue-700 flex items-center gap-0.5">
                  View <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </Card>
          </Link>

          <Link
            href="/admin/users?role=TEACHER"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <Card hover className="h-full bg-white border-gray-200 hover:border-purple-400 shadow-xs transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">Faculty & Teachers</span>
                <span className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
                  <UserCheck className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-purple-700 mt-2">{metrics.teachers || 0}</p>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="text-gray-500">Branch instructors</span>
                <span className="text-[11px] font-bold text-purple-700 flex items-center gap-0.5">
                  Manage <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </Card>
          </Link>

          <Link
            href="/admin/users?role=EXAM_CONTROLLER"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <Card hover className="h-full bg-white border-gray-200 hover:border-indigo-400 shadow-xs transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">Exam Controllers</span>
                <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Award className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-indigo-700 mt-2">{metrics.examControllers || 0}</p>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="text-gray-500">Branch test supervisors</span>
                <span className="text-[11px] font-bold text-indigo-700 flex items-center gap-0.5">
                  Manage <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </Card>
          </Link>

          <Link
            href="/admin/users?role=BRANCH_STAFF"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <Card hover className="h-full bg-white border-gray-200 hover:border-gray-400 shadow-xs transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">Branch Staff</span>
                <span className="w-8 h-8 rounded-lg bg-gray-100 text-gray-700 flex items-center justify-center">
                  <UserCog className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-gray-800 mt-2">{metrics.staff || 0}</p>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="text-gray-500">Operational support</span>
                <span className="text-[11px] font-bold text-gray-700 flex items-center gap-0.5">
                  Manage <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </Card>
          </Link>
        </div>
      </div>

      {/* METRICS ROW 2: EXAMINATIONS & OMR */}
      <div>
        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
          Branch Examination Operations & OMR
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/admin/exams"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <Card hover className="h-full bg-white border-gray-200 hover:border-emerald-400 shadow-xs transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">Active Exams</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-emerald-700 mt-2">{exams.active}</p>
              <div className="flex items-center justify-between gap-2 mt-2 text-xs text-gray-500">
                <span>{exams.upcoming} upcoming • {exams.completed} completed</span>
                <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-0.5">
                  Open <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </Card>
          </Link>

          <Card hover className="h-full bg-white border-gray-200 hover:border-teal-400 shadow-xs transition-all flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">Branch Courses</span>
                <span className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
                  <BookOpen className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-teal-700 mt-2">
                {metrics.courses ?? (courses.length + conductedGlobalCourses.length)}
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {courses.length} Branch • {conductedGlobalCourses.length} Global
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 mt-2 text-xs">
              <button
                type="button"
                onClick={handleOpenCreateCourse}
                className="text-emerald-700 font-bold hover:underline cursor-pointer"
              >
                Add Course
              </button>
              <Link href="/branch-admin/courses" className="text-[11px] font-bold text-teal-700 hover:underline flex items-center gap-0.5">
                Catalog <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </Card>

          <Link
            href="/admin/retakes"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <Card hover className="h-full bg-white border-gray-200 hover:border-purple-400 shadow-xs transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">Pending Retakes</span>
                <span className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
                  <RefreshCw className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-purple-700 mt-2">{metrics.pendingRetakes || 0}</p>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="text-gray-500">Re-attempt requests</span>
                <span className="text-[11px] font-bold text-purple-700 flex items-center gap-0.5">
                  Review <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </Card>
          </Link>

          <Link
            href="/admin/omr"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <Card hover className="h-full bg-white border-gray-200 hover:border-cyan-400 shadow-xs transition-all">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase">OMR Processing</span>
                <span className="w-8 h-8 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center">
                  <ScanLine className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-cyan-700 mt-2">{metrics.omrProcessing || 0}</p>
              <div className="flex items-center justify-between mt-2 text-xs">
                <span className="text-gray-500">Scanner validation</span>
                <span className="text-[11px] font-bold text-cyan-700 flex items-center gap-0.5">
                  Open <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </Card>
          </Link>
        </div>
      </div>

      {/* PENDING BRANCH STUDENT APPLICATIONS */}
      <Card id="pending-branch-students" className="bg-white border-gray-200 shadow-xs overflow-hidden scroll-mt-6">
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Pending Branch Student Applications
                </h3>
                <Badge variant={pendingStudents.length > 0 ? 'warning' : 'success'} size="sm">
                  {pendingStudents.length} Awaiting Review
                </Badge>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Students who applied to {branch?.name || 'your branch'}. Review and approve admissions directly.
              </p>
            </div>
          </div>
          <Link href="/admin/students">
            <Button variant="outline" size="xs" className="flex items-center gap-1">
              All Branch Students <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </Link>
        </div>

        {pendingStudents.length === 0 ? (
          <div className="p-6 text-center text-xs text-gray-500">
            All branch student applications have been processed.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
              {pendingStudents.map((s) => {
                const latestPayment = s.payments?.[0];
                const courseNames =
                  s.enrollments?.length > 0
                    ? s.enrollments.map((en) => en.course?.name).filter(Boolean).join(', ')
                    : s.course?.name || 'Exam / Portal Access';
                return (
                  <div key={s.id} className="p-3.5 space-y-2.5 bg-amber-50/15">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-gray-900 truncate">{s.fullName}</p>
                        <p className="font-mono text-xs text-emerald-800 font-semibold">{s.studentId}</p>
                      </div>
                      {latestPayment ? (
                        <Badge variant={latestPayment.status === 'VERIFIED' ? 'success' : 'warning'} size="sm">
                          ₹{Number(latestPayment.amount || 0).toLocaleString('en-IN')} • {latestPayment.status}
                        </Badge>
                      ) : (
                        <Badge variant="warning" size="sm">PENDING</Badge>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs bg-white rounded-lg p-2.5 border border-gray-100">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-gray-400 block">Course</span>
                        <span className="font-semibold text-gray-800 line-clamp-1">{courseNames}</span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase text-gray-400 block">Mobile</span>
                        <span className="font-mono text-gray-700">{s.mobile}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        loading={approvingStudentId === s.id}
                        onClick={() => handleQuickApproveStudent(s)}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white justify-center"
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />
                        Approve
                      </Button>
                      <Link href="/admin/students" className="flex-1">
                        <Button size="sm" variant="outline" className="w-full justify-center">
                          Details
                        </Button>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Pending branch student applications"
              className="hidden md:block overflow-x-auto focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <table className="w-full text-left text-xs min-w-[760px]">
              <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-2.5 px-4">Student Name</th>
                  <th className="py-2.5 px-4">Student ID</th>
                  <th className="py-2.5 px-4">Contact</th>
                  <th className="py-2.5 px-4">Course / Batch</th>
                  <th className="py-2.5 px-4">Payment</th>
                  <th className="py-2.5 px-4">Applied</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {pendingStudents.map((s) => {
                  const latestPayment = s.payments?.[0];
                  const courseNames =
                    s.enrollments?.length > 0
                      ? s.enrollments.map((en) => en.course?.name).filter(Boolean).join(', ')
                      : s.course?.name || 'Exam / Portal Access';
                  return (
                    <tr key={s.id} className="hover:bg-amber-50/30 transition-colors">
                      <td className="py-3 px-4 font-bold text-gray-900">
                        <div>{s.fullName}</div>
                        {s.fatherName && (
                          <div className="text-[10px] font-normal text-gray-500">S/O {s.fatherName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-emerald-800 font-semibold">
                        <div>{s.studentId}</div>
                        <div className="text-[10px] text-gray-400">{s.aadhaarNo ? `Aadhaar: ****${String(s.aadhaarNo).slice(-4)}` : ''}</div>
                      </td>
                      <td className="py-3 px-4 text-gray-600">
                        <div>{s.mobile}</div>
                        <div className="text-[10px] text-gray-400 truncate max-w-[160px]">{s.user?.email}</div>
                      </td>
                      <td className="py-3 px-4 text-gray-700">
                        <div className="font-semibold">{courseNames}</div>
                        {s.batch?.name && <div className="text-[10px] text-gray-500">{s.batch.name}</div>}
                      </td>
                      <td className="py-3 px-4">
                        {latestPayment ? (
                          <div>
                            <Badge variant={latestPayment.status === 'VERIFIED' ? 'success' : 'warning'} size="sm">
                              ₹{Number(latestPayment.amount || 0).toLocaleString('en-IN')} • {latestPayment.status}
                            </Badge>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-[11px]">No payment record</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                        {s.createdAt ? new Date(s.createdAt).toLocaleDateString('en-IN') : '-'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="xs"
                            loading={approvingStudentId === s.id}
                            onClick={() => handleQuickApproveStudent(s)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <Check className="w-3 h-3 mr-1" />
                            Approve
                          </Button>
                          <Link href="/admin/students">
                            <Button size="xs" variant="outline">
                              Details
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Card>

      {/* BRANCH COURSES & CURRICULUM SECTION */}
      <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Branch Courses & Curriculum
                </h3>
                <Badge variant="info" size="sm">{courses.length} Branch Courses</Badge>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Curriculum programs provisioned exclusively for {branch?.name || 'this branch'}.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="xs"
              data-testid="branch-dash-global-courses-btn"
              onClick={() => setGlobalCoursesModalOpen(true)}
              className="flex items-center gap-1 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Select Global Courses ({conductedGlobalCourses.length})
            </Button>
            <Button size="xs" onClick={handleOpenCreateCourse} className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white">
              <Plus className="w-3.5 h-3.5" />
              Add Course to Branch
            </Button>
            <Link href="/admin/batches">
              <Button variant="outline" size="xs" className="flex items-center gap-1 border-emerald-200 text-emerald-800 hover:bg-emerald-50">
                <Clock className="w-3.5 h-3.5" />
                Batches &amp; Timings
              </Button>
            </Link>
            <Link href="/branch-admin/courses">
              <Button variant="outline" size="xs" className="flex items-center gap-1">
                Full Course Catalog <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        <div className="overflow-x-auto">
          {courses.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <BookOpen className="w-10 h-10 text-gray-300 mx-auto" />
              <p className="text-xs font-medium text-gray-600">No courses provisioned for this branch yet.</p>
              <p className="text-[11px] text-gray-400 max-w-sm mx-auto">
                Add your branch's first educational or diploma course to start enrolling students and assigning exams.
              </p>
              <Button size="xs" onClick={handleOpenCreateCourse} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                <Plus className="w-3.5 h-3.5 mr-1" />
                Add First Branch Course
              </Button>
            </div>
          ) : (
            <div>
              <div className="p-3 border-b border-gray-100">
                <BulkActionBar
                  totalCount={courses.length}
                  selectedCount={selectedCourseIds.filter((id) => courses.some((c) => c.id === id)).length}
                  allSelected={courses.length > 0 && courses.every((c) => selectedCourseIds.includes(c.id))}
                  onToggleSelectAll={() =>
                    setSelectedCourseIds((prev) => toggleAllInList(prev, courses.map((c) => c.id)))
                  }
                  onClearSelection={() => setSelectedCourseIds([])}
                  onDeleteSelected={() => setBulkDeleteOpen(true)}
                  itemLabel="branch course"
                  loading={bulkDeleting}
                />
              </div>
              <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                <tr>
                  <th className="py-2.5 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={courses.length > 0 && courses.every((c) => selectedCourseIds.includes(c.id))}
                      onChange={() =>
                        setSelectedCourseIds((prev) => toggleAllInList(prev, courses.map((c) => c.id)))
                      }
                      aria-label="Select all branch courses"
                      className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-4">Course Name</th>
                  <th className="py-2.5 px-4">Code</th>
                  <th className="py-2.5 px-4">Duration</th>
                  <th className="py-2.5 px-4">Course Fee</th>
                  <th className="py-2.5 px-4">Enrolled</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {courses.map((c) => (
                  <tr
                    key={c.id}
                    className={`hover:bg-gray-50/80 transition-colors ${
                      selectedCourseIds.includes(c.id) ? 'bg-red-50/40' : ''
                    }`}
                  >
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedCourseIds.includes(c.id)}
                        onChange={() => setSelectedCourseIds((prev) => toggleIdInList(prev, c.id))}
                        aria-label={`Select course ${c.name}`}
                        className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-4 font-bold text-gray-900">{c.name}</td>
                    <td className="py-3 px-4 font-mono font-bold text-emerald-800">
                      <span className="bg-emerald-50 px-2 py-0.5 rounded text-[11px]">{c.code}</span>
                    </td>
                    <td className="py-3 px-4 text-gray-600">{c.duration || '6 Months'}</td>
                    <td className="py-3 px-4 font-semibold text-emerald-900">
                      <PriceDisplay item={c} size="xs" priceClassName="text-emerald-900" />
                    </td>
                    <td className="py-3 px-4 text-gray-600">{c._count?.students || 0} students</td>
                    <td className="py-3 px-4">
                      <Badge variant={c.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm">
                        {c.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleOpenEditCourse(c)}
                          className="p-1.5 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                          title="Edit Course"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteCourseClick(c)}
                          className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                          title="Delete Course"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* METRICS ROW 3: FINANCIAL & PERFORMANCE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Financial Overview */}
        <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600" />
              Branch Financial Control
            </h3>
            <Link href="/admin/payments" className="text-xs text-emerald-700 font-bold hover:underline flex items-center gap-1">
              Verify Payments <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-center">
            <Link
              href="/admin/payments?status=PENDING"
              className="p-3 bg-amber-50 hover:bg-amber-100/80 rounded-xl border border-amber-200 transition-colors block focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <p className="text-[10px] font-bold text-amber-800 uppercase">Pending Payments</p>
              <p className="text-2xl font-black text-amber-950 mt-1">{payments.pending}</p>
              <p className="text-[11px] font-semibold text-amber-700 mt-0.5">Verify Queue →</p>
            </Link>
            <Link
              href="/admin/payments?status=VERIFIED"
              className="p-3 bg-emerald-50 hover:bg-emerald-100/80 rounded-xl border border-emerald-200 transition-colors block focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <p className="text-[10px] font-bold text-emerald-800 uppercase">Verified Payments</p>
              <p className="text-2xl font-black text-emerald-950 mt-1">{payments.verified}</p>
              <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">View Receipts →</p>
            </Link>
            <Link
              href="/admin/students?status=ACTIVE"
              className="p-3 bg-purple-50 hover:bg-purple-100/80 rounded-xl border border-purple-200 transition-colors block focus:outline-none focus:ring-2 focus:ring-purple-500"
            >
              <p className="text-[10px] font-bold text-purple-800 uppercase">Active Subscriptions</p>
              <p className="text-2xl font-black text-purple-950 mt-1">{subscriptions.active}</p>
              <p className="text-[11px] font-semibold text-purple-700 mt-0.5">Active Students →</p>
            </Link>
          </div>
        </Card>

        {/* Academic Performance Summary */}
        <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              Branch Academic Performance Summary
            </h3>
            <Link href="/admin/reports" className="text-xs text-blue-700 font-bold hover:underline flex items-center gap-1">
              Full Analytics <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-center">
            <Link
              href="/admin/results"
              className="p-3 bg-blue-50 hover:bg-blue-100/80 rounded-xl border border-blue-200 transition-colors block focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <p className="text-[10px] font-bold text-blue-800 uppercase">Total Attempts</p>
              <p className="text-2xl font-black text-blue-950 mt-1">{perf.totalAttempts}</p>
              <p className="text-[11px] font-semibold text-blue-700 mt-0.5">View Results →</p>
            </Link>
            <Link
              href="/admin/reports"
              className="p-3 bg-indigo-50 hover:bg-indigo-100/80 rounded-xl border border-indigo-200 transition-colors block focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <p className="text-[10px] font-bold text-indigo-800 uppercase">Average Score</p>
              <p className="text-2xl font-black text-indigo-950 mt-1">{perf.avgScore}%</p>
              <p className="text-[11px] font-semibold text-indigo-700 mt-0.5">Analytics →</p>
            </Link>
            <Link
              href="/admin/reports"
              className="p-3 bg-teal-50 hover:bg-teal-100/80 rounded-xl border border-teal-200 transition-colors block focus:outline-none focus:ring-2 focus:ring-teal-500"
            >
              <p className="text-[10px] font-bold text-teal-800 uppercase">Pass Rate</p>
              <p className="text-2xl font-black text-teal-950 mt-1">{perf.passRate}%</p>
              <p className="text-[11px] font-semibold text-teal-700 mt-0.5">Report Card →</p>
            </Link>
          </div>
        </Card>
      </div>

      {/* LIVE BRANCH PAYMENTS, UPI & REVENUE LEDGER */}
      {(() => {
        const branchPayments = Array.isArray(data?.branchPayments) ? data.branchPayments : [];
        const resolvedPay = data?.resolvedPayment || branch?.resolvedPayment || {};
        const verifiedRevenue = Number(metrics?.verifiedRevenue || metrics?.payments?.verifiedRevenue || 0);
        const pendingRevenue = Number(metrics?.pendingRevenue || metrics?.payments?.pendingRevenue || 0);
        const verifiedCount = Number(metrics?.verifiedPayments || metrics?.payments?.verified || 0);
        const pendingPayCount = Number(metrics?.pendingPayments || metrics?.payments?.pending || 0);

        return (
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                      Branch Payments &amp; Settlement UPI Ledger
                    </h3>
                    <Badge variant={resolvedPay?.isBranchPaymentAccount ? 'success' : 'warning'} size="sm">
                      {resolvedPay?.isBranchPaymentAccount
                        ? `Branch UPI: ${resolvedPay.payment_upi_id}`
                        : `Global UPI Fallback: ${resolvedPay?.payment_upi_id || 'Default'}`}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Every branch-specific fee submission • Verified: <strong>₹{verifiedRevenue.toLocaleString('en-IN')}</strong> ({verifiedCount}) • Pending: <strong>₹{pendingRevenue.toLocaleString('en-IN')}</strong> ({pendingPayCount}) • Bundle Discount: <strong>{Number(branch?.bundleDiscountPercent ?? 10)}%</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Link href="/admin/branch-settings">
                  <Button variant="outline" size="xs">
                    Configure UPI &amp; Discount
                  </Button>
                </Link>
                <Link href="/admin/payments">
                  <Button size="xs" className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1">
                    Verify Payments <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            </div>

            {branchPayments.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No branch-specific payments recorded yet. All student course and subscription fee submissions for {branch?.name || 'your branch'} will appear here live.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-gray-100">
                  {branchPayments.map((pm) => (
                    <div key={pm.id} className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-xs text-emerald-800 block">{pm.paymentReference}</span>
                          <span className="font-bold text-sm text-gray-900 block truncate">{pm.student?.fullName || 'Student'}</span>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className="font-black text-sm text-gray-900 block">₹{Number(pm.amount || 0).toLocaleString('en-IN')}</span>
                          <Badge
                            variant={pm.status === 'VERIFIED' ? 'success' : pm.status === 'PENDING' ? 'warning' : 'danger'}
                            size="sm"
                          >
                            {pm.status}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 bg-gray-50 rounded-lg p-2 border border-gray-100">
                        <span className="font-medium truncate max-w-[60%]">{pm.course?.name || pm.plan?.name || 'Admission Fee'}</span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                            pm.recipientScope === 'BRANCH'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                          }`}
                        >
                          {pm.recipientScope === 'BRANCH' ? 'BRANCH UPI' : 'GLOBAL UPI'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs min-w-[740px]">
                  <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Reference &amp; Date</th>
                      <th className="py-2.5 px-4">Student</th>
                      <th className="py-2.5 px-4">Course / Plan</th>
                      <th className="py-2.5 px-4">Amount</th>
                      <th className="py-2.5 px-4">Recipient UPI &amp; Method</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {branchPayments.map((pm) => (
                      <tr key={pm.id} className="hover:bg-gray-50/80 transition-colors">
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-emerald-800 block">{pm.paymentReference}</span>
                          <span className="text-[10px] text-gray-400">{new Date(pm.createdAt).toLocaleDateString()}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-bold text-gray-900 block">{pm.student?.fullName || 'Student'}</span>
                          <span className="text-[10px] font-mono text-gray-500">{pm.student?.studentId || ''}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-semibold text-gray-800 block">
                            {pm.course?.name || pm.plan?.name || 'Admission Fee'}
                          </span>
                          {pm.course && pm.plan && (
                            <span className="text-[10px] text-emerald-700">+ {pm.plan.name}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-black text-gray-900 whitespace-nowrap">
                          ₹{Number(pm.amount || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                pm.recipientScope === 'BRANCH'
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-blue-50 text-blue-800 border-blue-200'
                              }`}
                            >
                              {pm.recipientScope === 'BRANCH' ? 'BRANCH UPI' : 'GLOBAL UPI'}
                            </span>
                            {pm.recipientUpiId && (
                              <span className="font-mono text-[10px] text-gray-600">{pm.recipientUpiId}</span>
                            )}
                          </div>
                          <span className="text-[10px] text-gray-400 block mt-0.5">
                            {pm.paymentMethod}{pm.transactionId ? ` • UTR: ${pm.transactionId}` : ''}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <Badge
                            variant={pm.status === 'VERIFIED' ? 'success' : pm.status === 'PENDING' ? 'warning' : 'danger'}
                            size="sm"
                          >
                            {pm.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </Card>
        );
      })()}

      {/* LIVE BRANCH PERSONNEL & ROLE RECORDS */}
      {(() => {
        const personnelRecords = [
          ...(Array.isArray(data?.teachers)
            ? data.teachers.map((t) => ({
                key: `t-${t.id}`,
                name: t.name || t.fullName || t.email,
                email: t.email || t.user?.email || '',
                role: 'TEACHER',
                subtitle: t.role || t.designation || 'Faculty',
                href: '/admin/users?role=TEACHER',
              }))
            : []),
          ...(Array.isArray(data?.examControllers)
            ? data.examControllers.map((c) => ({
                key: `ec-${c.id}`,
                name: c.name || c.adminProfile?.fullName || c.email,
                email: c.email || '',
                role: 'EXAM_CONTROLLER',
                subtitle: c.roleTitle || 'Exam Controller',
                href: '/admin/users?role=EXAM_CONTROLLER',
              }))
            : []),
          ...(Array.isArray(data?.staff)
            ? data.staff.map((st) => ({
                key: `st-${st.id}`,
                name: st.name || st.fullName || st.email,
                email: st.email || st.user?.email || '',
                role: 'BRANCH_STAFF',
                subtitle: st.designation || 'Branch Staff',
                href: '/admin/users?role=BRANCH_STAFF',
              }))
            : []),
        ];

        return (
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center flex-shrink-0">
                  <UserCog className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                      Branch Personnel &amp; Added Roles
                    </h3>
                    <Badge variant="info" size="sm">{personnelRecords.length} Records</Badge>
                  </div>
                  <p className="text-[11px] text-gray-400 mt-0.5">
                    Live directory of Teachers, Exam Controllers, and Branch Staff assigned to {branch?.name || 'your branch'}.
                  </p>
                </div>
              </div>
              <Link href="/admin/users">
                <Button size="xs" className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5" />
                  Add / Manage Roles
                </Button>
              </Link>
            </div>

            {personnelRecords.length === 0 ? (
              <div className="p-6 text-center text-xs text-gray-500">
                No Teachers, Exam Controllers, or Branch Staff added yet. Use{' '}
                <Link href="/admin/users" className="text-emerald-700 font-bold underline">Manage Users &amp; Roles</Link>{' '}
                to create branch personnel.
              </div>
            ) : (
              <>
                <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
                  {personnelRecords.map((p) => (
                    <div key={p.key} className="p-3.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-sm text-gray-900 block truncate">{p.name}</span>
                        <span className="text-[11px] text-gray-500 block truncate">{p.email}</span>
                        <div className="flex items-center gap-1.5 mt-1">
                          <Badge variant={p.role === 'TEACHER' ? 'info' : p.role === 'EXAM_CONTROLLER' ? 'purple' : 'secondary'} size="sm">
                            {p.role.replace('_', ' ')}
                          </Badge>
                          <span className="text-[11px] text-gray-600">{p.subtitle}</span>
                        </div>
                      </div>
                      <Link href={p.href} className="text-emerald-700 text-xs font-bold px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 flex-shrink-0">
                        View
                      </Link>
                    </div>
                  ))}
                </div>
                <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Name &amp; Email</th>
                      <th className="py-2.5 px-4">Role</th>
                      <th className="py-2.5 px-4">Designation / Title</th>
                      <th className="py-2.5 px-4 text-right">Directory</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {personnelRecords.map((p) => (
                      <tr key={p.key} className="hover:bg-gray-50/80 transition-colors">
                        <td className="py-2.5 px-4">
                          <span className="font-bold text-gray-900 block">{p.name}</span>
                          <span className="text-[11px] text-gray-500 block">{p.email}</span>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <Badge variant={p.role === 'TEACHER' ? 'info' : p.role === 'EXAM_CONTROLLER' ? 'purple' : 'secondary'} size="sm">
                            {p.role.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4 text-gray-700">{p.subtitle}</td>
                        <td className="py-2.5 px-4 text-right">
                          <Link href={p.href} className="text-emerald-700 font-bold hover:underline inline-flex items-center gap-1">
                            View <ArrowRight className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </Card>
        );
      })()}

      {/* RECENT POSTS & NOTICES SECTION */}
      <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Newspaper className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
              Recent Announcements & Notices
            </h3>
          </div>
          <Link href="/admin/posts" className="text-xs text-emerald-700 font-bold hover:underline flex items-center gap-1">
            Manage All Posts <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="divide-y divide-gray-100">
          {recentPosts.length === 0 ? (
            <p className="text-xs text-gray-400 text-center py-8">
              No recent announcements posted. Keep branch students and faculty informed.
            </p>
          ) : (
            recentPosts.map((post) => (
              <div key={post.id} className="p-4 hover:bg-gray-50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <h4 className="text-xs font-bold text-gray-900 break-words">{post.title}</h4>
                    <Badge variant={post.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                      {post.scope}
                    </Badge>
                    <Badge variant="default" size="sm">{post.category || 'NOTICE'}</Badge>
                  </div>
                  <div className="text-[11px] text-gray-500 mt-0.5 line-clamp-1 break-words">
                    {post.content ? <AnnouncementRichContent html={post.content} compact /> : 'Image Announcement'}
                  </div>
                </div>
                <span className="text-[10px] text-gray-400 whitespace-nowrap sm:ml-4 self-start sm:self-center flex-shrink-0">
                  {new Date(post.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* CREATE COURSE MODAL FOR BRANCH */}
      {showCreateCourseModal && (
        <Modal
          isOpen={showCreateCourseModal}
          onClose={() => setShowCreateCourseModal(false)}
          title={`Add Course for Branch: ${branch?.name || 'Branch'}`}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleCreateCourse} className="space-y-4 text-xs">
            <Input
              label="Course / Program Name"
              required
              placeholder="e.g. Diploma in Web Design"
              value={courseForm.name}
              onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course Code"
                required
                placeholder="e.g. DWD-2026"
                value={courseForm.code}
                onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
              />
              <Input
                label="Duration"
                placeholder="e.g. 6 Months"
                value={courseForm.duration}
                onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Target Class / Level (Optional)"
                placeholder="e.g. Class 12 or ALL"
                value={courseForm.classLevel || ''}
                onChange={(e) => setCourseForm({ ...courseForm, classLevel: e.target.value })}
              />
              <div>
                <label className="block text-gray-700 font-bold mb-1">Status</label>
                <select
                  value={courseForm.status}
                  onChange={(e) => setCourseForm({ ...courseForm, status: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ACTIVE">ACTIVE (Published)</option>
                  <option value="INACTIVE">INACTIVE (Hidden)</option>
                </select>
              </div>
            </div>

            <PricingFieldsGroup
              values={courseForm}
              onChange={setCourseForm}
              priceLabel="Course Fee (₹ INR)"
            />

            <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-2">
              <Building2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>Assigned Branch: <strong>{branch?.name || 'Your Branch'}</strong> (Branch-Scoped)</span>
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">Course Description:</label>
              <textarea
                rows={3}
                placeholder="Brief summary of learning objectives, curriculum, and targets..."
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Course Highlights (One per line)
              </label>
              <textarea
                rows={4}
                data-testid="branch-course-highlights-input"
                placeholder={'Class 11 & 12 Focus: Complete syllabus coverage.\nFundamentals First: Strong basics for faster understanding.\nLive Classes: Interactive, real-time learning with doubt clearing.'}
                value={courseForm.features || ''}
                onChange={(e) => setCourseForm({ ...courseForm, features: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono focus:ring-1 focus:ring-emerald-600"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Each line appears inside the Course Highlights panel on the public catalog and enrollment cards.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setShowCreateCourseModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={creatingCourse}>
                Create Course
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* EDIT COURSE MODAL */}
      {editingCourse && (
        <Modal
          isOpen={Boolean(editingCourse)}
          onClose={() => setEditingCourse(null)}
          title={`Edit Course: ${editingCourse.name}`}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleUpdateCourse} className="space-y-4 text-xs">
            <Input
              label="Course / Program Name"
              required
              value={editingCourse.name}
              onChange={(e) => setEditingCourse({ ...editingCourse, name: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course Code"
                required
                value={editingCourse.code}
                onChange={(e) => setEditingCourse({ ...editingCourse, code: e.target.value })}
              />
              <Input
                label="Duration"
                value={editingCourse.duration}
                onChange={(e) => setEditingCourse({ ...editingCourse, duration: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Target Class / Level (Optional)"
                placeholder="e.g. Class 12 or ALL"
                value={editingCourse.classLevel || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, classLevel: e.target.value })}
              />
              <div>
                <label className="block text-gray-700 font-bold mb-1">Status</label>
                <select
                  value={editingCourse.status}
                  onChange={(e) => setEditingCourse({ ...editingCourse, status: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ACTIVE">ACTIVE (Published)</option>
                  <option value="INACTIVE">INACTIVE (Hidden)</option>
                </select>
              </div>
            </div>

            <PricingFieldsGroup
              values={editingCourse}
              onChange={setEditingCourse}
              priceLabel="Course Fee (₹ INR)"
            />

            <div>
              <label className="block text-gray-700 font-bold mb-1">Course Description:</label>
              <textarea
                rows={3}
                value={editingCourse.description}
                onChange={(e) => setEditingCourse({ ...editingCourse, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Course Highlights (One per line)
              </label>
              <textarea
                rows={4}
                data-testid="branch-edit-course-highlights-input"
                placeholder={'Class 11 & 12 Focus: Complete syllabus coverage.\nFundamentals First: Strong basics for faster understanding.'}
                value={editingCourse.features || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, features: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono focus:ring-1 focus:ring-emerald-600"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Each line appears inside the Course Highlights panel on the frontend.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setEditingCourse(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={updatingCourse}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* BULK DELETE COURSES MODAL */}
      {bulkDeleteOpen && (
        <DeleteConfirmModal
          isOpen={bulkDeleteOpen}
          onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
          onConfirm={handleBulkDeleteCourses}
          title={`Bulk Delete ${selectedCourseIds.length} Branch Course${selectedCourseIds.length === 1 ? '' : 's'}`}
          itemName={`${selectedCourseIds.length} selected branch course(s)`}
          itemType="courses"
          warningText={`Deleting ${selectedCourseIds.length} branch course(s) will unbind enrolled branch students and curriculum modules.`}
          loading={bulkDeleting}
        />
      )}

      {/* DELETE COURSE MODAL */}
      {deleteModalOpen && courseToDelete && (
        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          onClose={() => {
            setDeleteModalOpen(false);
            setCourseToDelete(null);
          }}
          onConfirm={handleConfirmDeleteCourse}
          title="Delete Branch Course"
          itemName={`${courseToDelete.name} (${courseToDelete.code})`}
          itemType="course"
          warningText="Deleting this branch course unbinds enrolled branch students and curriculum modules."
          loading={deleteLoading}
        />
      )}

      <BulkUploadModal
        isOpen={bulkCenterOpen}
        onClose={() => setBulkCenterOpen(false)}
        entityType="questions"
        allowSectionSwitch
        title="Branch Bulk Upload Center (Excel / CSV)"
        contextOptions={{ courses }}
        onSuccess={loadDashboard}
      />

      <BranchGlobalCourseSelectorModal
        isOpen={globalCoursesModalOpen}
        onClose={() => setGlobalCoursesModalOpen(false)}
        branchId="current"
        isSuperAdmin={false}
        onSaved={loadDashboard}
      />
    </div>
  );
}
