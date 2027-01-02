// ============================================================
// LSC ExamHub - Admin Executive Dashboard
// Actionable Pending Queues, Realtime Exam Stats & Audit Timeline
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import { DashboardKpiSkeleton } from '../../../components/ui/Skeleton';
import { useAuth } from '../../../context/AuthContext';

const BulkUploadModal = dynamic(() => import('../../../components/ui/BulkUploadModal'), {
  ssr: false,
});
import {
  Users,
  CreditCard,
  ClipboardCheck,
  RefreshCw,
  Activity,
  ArrowRight,
  Clock,
  ShieldCheck,
  AlertCircle,
  TrendingUp,
  ScanLine,
  FileText,
  HelpCircle,
  BookOpen,
  Video,
  Zap,
  Trash2,
  CheckCircle2,
  Play,
  Loader2,
  Bell,
  Check,
  Building2,
  UploadCloud,
} from 'lucide-react';

export default function AdminDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const isController = user?.role === 'EXAM_CONTROLLER';
  const isTeacher = user?.role === 'TEACHER';
  const isBranchStaff = user?.role === 'BRANCH_STAFF';
  const isAdminRole = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [notifBusy, setNotifBusy] = useState(false);
  const [liveOverview, setLiveOverview] = useState(null);
  const [liveLoading, setLiveLoading] = useState(true);
  const [seedLoading, setSeedLoading] = useState(false);
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [simulationNotice, setSimulationNotice] = useState('');
  const [bulkCenterOpen, setBulkCenterOpen] = useState(false);

  const canViewAdminPerf = ['SUPER_ADMIN', 'ADMIN', 'EXAM_CONTROLLER', 'TEACHER', 'BRANCH_STAFF'].includes(user?.role);
  const canViewLiveMonitor = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER'].includes(user?.role);

  const loadStats = async () => {
    if (!canViewAdminPerf) {
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/performance/admin', {}, { bypassCache: true });
      if (res.success && res.data) {
        setData(res.data);
        if (Array.isArray(res.data.pendingNotifications)) {
          setNotifications(res.data.pendingNotifications);
        }
      }
    } catch (err) {
      console.error('Failed to load admin performance overview:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkNotificationRead = async (notifId) => {
    const prev = notifications;
    try {
      setNotifications((curr) => curr.filter((n) => n.id !== notifId));
      await api.post(`/notifications/${notifId}/read`);
      notify.success('Notification dismissed.');
    } catch (_) {
      setNotifications(prev);
      notify.error('Could not mark notification read.');
    }
  };

  const handleMarkAllNotificationsRead = async () => {
    if (notifications.length === 0) return;
    const prev = notifications;
    setNotifBusy(true);
    setNotifications([]);
    try {
      await api.post('/notifications/read-all');
      notify.success('All admin alerts cleared.');
    } catch (_) {
      setNotifications(prev);
      notify.error('Could not clear alerts.');
    } finally {
      setNotifBusy(false);
    }
  };

  const loadLiveOverview = async (silent = false) => {
    if (!canViewLiveMonitor) {
      setLiveLoading(false);
      return;
    }
    try {
      if (!silent) setLiveLoading(true);
      const res = await api.get('/exams/live/active-overview', {}, { bypassCache: true });
      if (res.success && res.data) {
        setLiveOverview(res.data);
      }
    } catch (err) {
      console.error('Failed to load live overview:', err);
    } finally {
      setLiveLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.role) return;
    if (user.role === 'BRANCH_ADMIN') {
      router.push('/branch-admin/dashboard');
      return;
    }
    loadStats();
    loadLiveOverview(false);

    const refreshAll = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadStats();
      if (canViewLiveMonitor) loadLiveOverview(true);
    };
    const refreshOnAuth = () => {
      loadStats();
      if (canViewLiveMonitor) loadLiveOverview(false);
    };

    const interval = setInterval(refreshAll, 15000);
    window.addEventListener('lsc:auth-changed', refreshOnAuth);
    window.addEventListener('focus', refreshAll);
    document.addEventListener('visibilitychange', refreshAll);

    return () => {
      clearInterval(interval);
      window.removeEventListener('lsc:auth-changed', refreshOnAuth);
      window.removeEventListener('focus', refreshAll);
      document.removeEventListener('visibilitychange', refreshAll);
    };
  }, [user?.id, user?.role]);

  const handleSeedSimulation = async () => {
    try {
      setSeedLoading(true);
      setSimulationNotice('');
      const res = await api.post('/exams/live-test/seed');
      if (res.success) {
        setSimulationNotice('Live test candidate session activated with 3 demo candidates!');
        await Promise.all([loadLiveOverview(true), loadStats()]);
      }
    } catch (err) {
      notify(err.message || 'Failed to start live test simulation.');
    } finally {
      setSeedLoading(false);
    }
  };

  const handleCleanupSimulation = async () => {
    try {
      setCleanupLoading(true);
      setSimulationNotice('');
      const res = await api.post('/exams/live-test/cleanup');
      if (res.success) {
        setSimulationNotice('Live simulation cleared. Reverted to clean slate.');
        await Promise.all([loadLiveOverview(true), loadStats()]);
      }
    } catch (err) {
      notify(err.message || 'Failed to cleanup simulation.');
    } finally {
      setCleanupLoading(false);
    }
  };

  const stats = data?.stats || {
    totalStudents: 0,
    activeStudents: 0,
    pendingStudents: 0,
    totalExams: 0,
    liveExams: 0,
    pendingPayments: 0,
    verifiedPayments: 0,
    totalRevenue: 0,
    pendingRetakes: 0,
    pendingBranchRequests: 0,
    pendingUserRequests: 0,
    pendingDeletionRequests: 0,
    passPercentage: 0,
  };

  const pendingActions = isController
    ? [
        {
          title: 'Examination Retake Requests',
          count: stats.pendingRetakes || 0,
          description: 'Re-attempt requests from your allocated students requiring review',
          href: '/admin/retakes',
          color: 'bg-purple-600',
          badgeVariant: 'purple',
        },
      ]
    : isTeacher || isBranchStaff
    ? []
    : [
        {
          title: 'Student Admission Approvals',
          count: stats.pendingStudents,
          description: 'New applicants awaiting Student ID generation & verification',
          href: '/admin/students',
          color: 'bg-amber-500',
          badgeVariant: 'warning',
        },
        {
          title: 'Payment Verifications',
          count: stats.pendingPayments,
          description: 'Offline UPI and bank receipts pending subscription activation',
          href: '/admin/payments',
          color: 'bg-emerald-600',
          badgeVariant: 'success',
        },
        {
          title: 'Examination Retake Requests',
          count: stats.pendingRetakes,
          description: 'Disruption & re-attempt requests requiring controller review',
          href: '/admin/retakes',
          color: 'bg-purple-600',
          badgeVariant: 'purple',
        },
        ...(isSuperAdmin
          ? [
              {
                title: 'Branch Applications',
                count: stats.pendingBranchRequests || 0,
                description: 'Physical & virtual branch applications submitted from the website',
                href: '/super-admin/branches?tab=requests',
                color: 'bg-blue-600',
                badgeVariant: 'info',
              },
            ]
          : []),
      ];

  return (
    <div className="space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-gray-950 tracking-tight">
            {isController
              ? 'Examination Control Center'
              : isTeacher
              ? 'Faculty & Teaching Desk'
              : isBranchStaff
              ? 'Branch Staff Operations Desk'
              : 'Administrative Control Center'}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {isController
              ? 'Operational overview of your allocated students, assigned examinations, and pass rates'
              : isTeacher
              ? 'Manage assigned students, study materials, question bank items, and online classes'
              : isBranchStaff
              ? 'Branch-level operational overview for courses, students, materials, and class schedules'
              : 'Operational overview of Learn Study Center examinations, enrollments, and academic assets'}
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => setBulkCenterOpen(true)}>
            <UploadCloud className="w-4 h-4 mr-1.5 text-emerald-700" />
            Bulk Upload Center (Excel / CSV)
          </Button>
          {isController ? (
            <>
              <Link href="/admin/exams">
                <Button size="sm">
                  <ClipboardCheck className="w-4 h-4 mr-1.5" />
                  Request Exam Allocation
                </Button>
              </Link>
              <Link href="/admin/materials">
                <Button variant="outline" size="sm">
                  <FileText className="w-4 h-4 mr-1.5" />
                  Study Materials
                </Button>
              </Link>
              <Link href="/admin/questions">
                <Button variant="outline" size="sm">
                  <HelpCircle className="w-4 h-4 mr-1.5" />
                  Question Bank
                </Button>
              </Link>
            </>
          ) : isTeacher ? (
            <>
              <Link href="/admin/materials">
                <Button size="sm">
                  <FileText className="w-4 h-4 mr-1.5" />
                  Study Materials
                </Button>
              </Link>
              <Link href="/admin/questions">
                <Button variant="outline" size="sm">
                  <HelpCircle className="w-4 h-4 mr-1.5" />
                  Question Bank
                </Button>
              </Link>
              <Link href="/admin/online-classes">
                <Button variant="outline" size="sm">
                  <Video className="w-4 h-4 mr-1.5" />
                  Online Classes
                </Button>
              </Link>
            </>
          ) : isBranchStaff ? (
            <>
              <Link href="/admin/students">
                <Button size="sm">
                  <Users className="w-4 h-4 mr-1.5" />
                  Branch Students
                </Button>
              </Link>
              <Link href="/admin/materials">
                <Button variant="outline" size="sm">
                  <FileText className="w-4 h-4 mr-1.5" />
                  Study Materials
                </Button>
              </Link>
              <Link href="/admin/online-classes">
                <Button variant="outline" size="sm">
                  <Video className="w-4 h-4 mr-1.5" />
                  Online Classes
                </Button>
              </Link>
            </>
          ) : (
            <>
              <Link href="/admin/exams">
                <Button size="sm">
                  <ClipboardCheck className="w-4 h-4 mr-1.5" />
                  Create Examination
                </Button>
              </Link>
              <Link href="/admin/omr">
                <Button variant="outline" size="sm">
                  <ScanLine className="w-4 h-4 mr-1.5" />
                  OMR Suite
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Role-Specific KPI Cards */}
      {loading ? (
        <DashboardKpiSkeleton count={isController ? 3 : 4} />
      ) : isTeacher ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <Link href="/admin/students" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-blue-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Assigned Students</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center flex-shrink-0"><Users className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1.5 sm:mt-2">{stats.totalStudents || 0}</p>
              <p className="text-[11px] sm:text-xs text-emerald-700 font-semibold mt-1.5 sm:mt-2 truncate">{stats.activeStudents || 0} Active • View →</p>
            </Card>
          </Link>
          <Link href="/admin/questions" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-purple-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Questions</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center flex-shrink-0"><HelpCircle className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-purple-700 mt-1.5 sm:mt-2">{stats.totalQuestions || 0}</p>
              <p className="text-[11px] sm:text-xs text-purple-700 font-semibold mt-1.5 sm:mt-2 truncate">Question Bank →</p>
            </Card>
          </Link>
          <Link href="/admin/materials" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-teal-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Materials</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center flex-shrink-0"><FileText className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-teal-700 mt-1.5 sm:mt-2">{stats.totalMaterials || 0}</p>
              <p className="text-[11px] sm:text-xs text-teal-700 font-semibold mt-1.5 sm:mt-2 truncate">Notes &amp; PDFs →</p>
            </Card>
          </Link>
          <Link href="/admin/online-classes" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-emerald-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Online Classes</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0"><Video className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-emerald-800 mt-1.5 sm:mt-2">{stats.totalClasses || 0}</p>
              <p className="text-[11px] sm:text-xs text-emerald-700 font-semibold mt-1.5 sm:mt-2 truncate">Sessions →</p>
            </Card>
          </Link>
        </div>
      ) : isBranchStaff ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <Link href="/admin/students" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-blue-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Students</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center flex-shrink-0"><Users className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1.5 sm:mt-2">{stats.totalStudents || 0}</p>
              <p className="text-[11px] sm:text-xs text-emerald-700 font-semibold mt-1.5 sm:mt-2 truncate">{stats.activeStudents || 0} Active • View →</p>
            </Card>
          </Link>
          <Link href="/admin/courses" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-teal-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Courses</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center flex-shrink-0"><BookOpen className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-teal-700 mt-1.5 sm:mt-2">{stats.totalCourses || 0}</p>
              <p className="text-[11px] sm:text-xs text-teal-700 font-semibold mt-1.5 sm:mt-2 truncate">Catalog →</p>
            </Card>
          </Link>
          <Link href="/admin/materials" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-indigo-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Materials</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center flex-shrink-0"><FileText className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-indigo-700 mt-1.5 sm:mt-2">{stats.totalMaterials || 0}</p>
              <p className="text-[11px] sm:text-xs text-indigo-700 font-semibold mt-1.5 sm:mt-2 truncate">Manage →</p>
            </Card>
          </Link>
          <Link href="/admin/online-classes" className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0">
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-emerald-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Online Classes</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0"><Video className="w-4 h-4" /></span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-emerald-800 mt-1.5 sm:mt-2">{stats.totalClasses || 0}</p>
              <p className="text-[11px] sm:text-xs text-emerald-700 font-semibold mt-1.5 sm:mt-2 truncate">Schedule →</p>
            </Card>
          </Link>
        </div>
      ) : (
        <div className={`grid grid-cols-2 ${isController ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-3 sm:gap-5`}>
        <Link
          href="/admin/students"
          className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
        >
          <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-blue-400 transition-all min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">
                {isController ? 'Allocated' : 'Total Students'}
              </span>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center flex-shrink-0">
                <Users className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1.5 sm:mt-2">{stats.totalStudents}</p>
            <div className="flex flex-wrap items-center justify-between gap-1 mt-1.5 sm:mt-2 text-[11px] sm:text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-emerald-700 font-bold">{stats.activeStudents} Active</span>
                {!isController && (
                  <>
                    <span className="text-gray-300">•</span>
                    <span className="text-amber-700 font-semibold">{stats.pendingStudents} Pend.</span>
                  </>
                )}
              </div>
              <span className="text-[11px] font-bold text-blue-700 hidden sm:inline">Open →</span>
            </div>
          </Card>
        </Link>

        <Link
          href="/admin/exams"
          className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
        >
          <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-emerald-400 transition-all min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">
                {isController ? 'Assigned Exams' : 'Examinations'}
              </span>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center flex-shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1.5 sm:mt-2">{stats.totalExams}</p>
            <div className="flex flex-wrap items-center justify-between gap-1 mt-1.5 sm:mt-2 text-[11px] sm:text-xs">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-red-600 font-bold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse"></span>
                  {stats.liveExams} Live
                </span>
                <span className="text-gray-300 hidden sm:inline">•</span>
                <span className="text-gray-500 hidden sm:inline">Allocated</span>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 hidden sm:inline">Open →</span>
            </div>
          </Card>
        </Link>

        {!isController && (
          <Link
            href="/admin/payments"
            className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
          >
            <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-purple-400 transition-all min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Fee Collections</span>
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center flex-shrink-0">
                  <CreditCard className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl sm:text-3xl font-extrabold text-gray-900 mt-1.5 sm:mt-2 truncate">
                ₹{Number(stats.totalRevenue || 0).toLocaleString()}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-1 mt-1.5 sm:mt-2 text-[11px] sm:text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-emerald-700 font-bold">{stats.verifiedPayments} Paid</span>
                  <span className="text-gray-300">•</span>
                  <span className="text-amber-700 font-semibold">{stats.pendingPayments} Pend.</span>
                </div>
                <span className="text-[11px] font-bold text-purple-700 hidden sm:inline">Open →</span>
              </div>
            </Card>
          </Link>
        )}

        <Link
          href="/admin/results"
          className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
        >
          <Card hover className="h-full p-3.5 sm:p-5 bg-white border-gray-200 hover:border-amber-400 transition-all min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[11px] sm:text-xs text-gray-500 font-bold uppercase truncate">Avg Pass Rate</span>
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center flex-shrink-0">
                <TrendingUp className="w-4 h-4" />
              </span>
            </div>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-800 mt-1.5 sm:mt-2">{stats.passPercentage}%</p>
            <div className="flex items-center justify-between gap-1 mt-1.5 sm:mt-2 text-[11px] sm:text-xs text-gray-500">
              <span className="truncate">{isController ? 'Cohort Competence' : 'Academic Competence'}</span>
              <span className="text-[11px] font-bold text-amber-700 hidden sm:inline">Results →</span>
            </div>
          </Card>
        </Link>
        </div>
      )}

      {/* Actionable Pending Queues */}
      {pendingActions.length > 0 && (
      <div>
        <h2 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-amber-600" />
          <span>Actionable Administrative Queues</span>
        </h2>

        <div
          className={`grid grid-cols-1 ${
            pendingActions.length >= 4
              ? 'sm:grid-cols-2 lg:grid-cols-4'
              : pendingActions.length === 1
              ? 'md:grid-cols-1 max-w-md'
              : 'md:grid-cols-3'
          } gap-5`}
        >
          {pendingActions.map((act, idx) => (
            <Card key={idx} hover className="border-gray-200 bg-white flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge variant={act.badgeVariant} size="sm">
                    {act.count} Pending
                  </Badge>
                  <span className="text-gray-400 text-xs font-medium">Review Required</span>
                </div>
                <h3 className="text-sm font-bold text-gray-900 mb-1">{act.title}</h3>
                <p className="text-xs text-gray-500 leading-relaxed mb-4">{act.description}</p>
              </div>

              <Link href={act.href}>
                <Button variant="outline" size="sm" className="w-full justify-between">
                  <span>Open Review Queue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      </div>
      )}

      {/* Pending Notifications Panel (Super Admin & Administrator) */}
      {isAdminRole && (() => {
        const queueAlerts = [
          ...(isSuperAdmin && (stats.pendingBranchRequests || 0) > 0
            ? [
                {
                  key: 'branch-reqs',
                  title: `${stats.pendingBranchRequests} Pending Branch Application${stats.pendingBranchRequests > 1 ? 's' : ''}`,
                  subtitle: 'Public physical or virtual branch requests awaiting review & registration certificate processing.',
                  href: '/super-admin/branches?tab=requests',
                  badge: 'Branch Request',
                },
              ]
            : []),
          ...(isSuperAdmin && (stats.pendingUserRequests || 0) > 0
            ? [
                {
                  key: 'user-reqs',
                  title: `${stats.pendingUserRequests} Pending User Creation Request${stats.pendingUserRequests > 1 ? 's' : ''}`,
                  subtitle: 'Administrative staff/account requests awaiting Super Admin approval.',
                  href: '/admin/users',
                  badge: 'User Request',
                },
              ]
            : []),
          ...((stats.pendingStudents || 0) > 0
            ? [
                {
                  key: 'stu-approvals',
                  title: `${stats.pendingStudents} Student Admission Approval${stats.pendingStudents > 1 ? 's' : ''} Pending`,
                  subtitle: 'Registered students awaiting account activation and ID verification.',
                  href: '/admin/students',
                  badge: 'Admissions',
                },
              ]
            : []),
          ...((stats.pendingPayments || 0) > 0
            ? [
                {
                  key: 'pay-verifications',
                  title: `${stats.pendingPayments} Payment Verification${stats.pendingPayments > 1 ? 's' : ''} Pending`,
                  subtitle: 'Submitted transaction receipts awaiting approval to activate subscriptions.',
                  href: '/admin/payments',
                  badge: 'Payments',
                },
              ]
            : []),
          ...((stats.pendingRetakes || 0) > 0
            ? [
                {
                  key: 'retake-reqs',
                  title: `${stats.pendingRetakes} Exam Retake Request${stats.pendingRetakes > 1 ? 's' : ''} Pending`,
                  subtitle: 'Candidate re-attempt requests awaiting review.',
                  href: '/admin/retakes',
                  badge: 'Retakes',
                },
              ]
            : []),
          ...((stats.pendingDeletionRequests || 0) > 0
            ? [
                {
                  key: 'del-reqs',
                  title: `${stats.pendingDeletionRequests} Content Deletion Request${stats.pendingDeletionRequests > 1 ? 's' : ''} Pending`,
                  subtitle: 'Submitted question/material deletion requests awaiting approval.',
                  href: '/admin/materials',
                  badge: 'Deletions',
                },
              ]
            : []),
        ];
        const totalPendingAlerts = queueAlerts.length + notifications.length;

        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <Bell className="w-5 h-5 text-emerald-700" />
                <span>Pending Notifications</span>
                <Badge variant={totalPendingAlerts > 0 ? 'warning' : 'success'} size="sm">
                  {totalPendingAlerts} {totalPendingAlerts === 1 ? 'Alert' : 'Alerts'}
                </Badge>
              </h2>

              <div className="flex items-center gap-2">
                <Button variant="outline" size="xs" onClick={loadStats} disabled={loading}>
                  <RefreshCw className={`w-3 h-3 mr-1 ${loading ? 'animate-spin' : ''}`} />
                  Refresh
                </Button>
                {notifications.length > 0 && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={handleMarkAllNotificationsRead}
                    disabled={notifBusy}
                    className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                  >
                    <Check className="w-3 h-3 mr-1" />
                    Mark All Read
                  </Button>
                )}
              </div>
            </div>

            <Card className="bg-white border-gray-200 p-4">
              {totalPendingAlerts === 0 ? (
                <div className="py-5 text-center text-xs text-gray-500 flex flex-col items-center gap-1.5">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  <p className="font-semibold text-gray-700">All caught up! No pending notifications right now.</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100 max-h-80 overflow-y-auto">
                  {queueAlerts.map((item) => (
                    <div
                      key={item.key}
                      className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 w-2 h-2 rounded-full bg-amber-500 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-gray-900">{item.title}</span>
                            <Badge variant="warning" size="sm">{item.badge}</Badge>
                          </div>
                          <p className="text-[11px] text-gray-500 mt-0.5">{item.subtitle}</p>
                        </div>
                      </div>
                      <Link href={item.href} className="flex-shrink-0">
                        <Button variant="outline" size="xs" className="text-emerald-700 border-emerald-200 hover:bg-emerald-50">
                          <span>Review</span>
                          <ArrowRight className="w-3 h-3 ml-1" />
                        </Button>
                      </Link>
                    </div>
                  ))}

                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 w-2 h-2 rounded-full bg-emerald-600 flex-shrink-0" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-gray-900">{n.title}</span>
                            <span className="text-[10px] text-gray-400 font-mono">
                              {new Date(n.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-600 mt-0.5">{n.message}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        {n.link && (
                          <Link href={n.link}>
                            <Button variant="outline" size="xs" className="text-emerald-700 border-emerald-200 hover:bg-emerald-50">
                              <span>Open</span>
                              <ArrowRight className="w-3 h-3 ml-1" />
                            </Button>
                          </Link>
                        )}
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => handleMarkNotificationRead(n.id)}
                          className="text-gray-500 hover:text-gray-800"
                          title="Mark as read"
                        >
                          <Check className="w-3.5 h-3.5 mr-1" />
                          Dismiss
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        );
      })()}

      {/* Bottom Section: Live Monitoring Summary & Audit Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Real-Time Exam Monitor Snapshot */}
        {canViewLiveMonitor && (
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Activity className="w-5 h-5 text-red-600 animate-pulse" />
              <span>Live Examination Activity</span>
            </h3>
            <Link href="/admin/live-exams" className="text-xs font-semibold text-emerald-700 hover:underline">
              Live Monitor Board →
            </Link>
          </div>

          <Card className="bg-white border-gray-200 p-5 space-y-4">
            {simulationNotice && (
              <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                  {simulationNotice}
                </span>
                <button
                  onClick={() => setSimulationNotice('')}
                  className="text-gray-400 hover:text-gray-600 font-bold ml-2 text-xs"
                >
                  ✕
                </button>
              </div>
            )}

            {liveOverview?.hasActiveSession ? (
              <>
                <div className="p-4 bg-emerald-950 text-white rounded-xl flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] text-emerald-400 font-bold uppercase tracking-wider block">
                        Active Session
                      </span>
                      {liveOverview.isSimulation && (
                        <span className="px-1.5 py-0.5 bg-amber-400/20 text-amber-300 border border-amber-400/30 text-[9px] font-bold rounded uppercase">
                          Simulation Mode
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-white mt-0.5 break-words">
                      {liveOverview.exam?.title || 'Examination Session'}{' '}
                      <span className="text-emerald-300 font-mono text-xs font-normal inline-block break-all">
                        ({liveOverview.exam?.examCode || 'EXAM-LIVE'})
                      </span>
                    </p>
                  </div>
                  <Badge variant="LIVE" size="sm" className="flex-shrink-0">LIVE NOW</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-center text-xs">
                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">Candidates</span>
                    <span className="text-lg font-bold text-gray-900">{liveOverview.stats?.candidates ?? 0}</span>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">In Progress</span>
                    <span className="text-lg font-bold text-blue-700">{liveOverview.stats?.inProgress ?? 0}</span>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">Completed</span>
                    <span className="text-lg font-bold text-emerald-700">{liveOverview.stats?.completed ?? 0}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1 border-t border-gray-100">
                  <div className="text-[11px] text-gray-500 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-emerald-600 animate-pulse" />
                    <span>Real-time candidate telemetry active</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {liveOverview.isSimulation && (
                      <Button
                        variant="ghost"
                        size="xs"
                        className="text-gray-500 hover:text-red-600"
                        onClick={handleCleanupSimulation}
                        disabled={cleanupLoading}
                      >
                        <Trash2 className="w-3 h-3 mr-1" />
                        {cleanupLoading ? 'Clearing...' : 'Clear Test Candidates'}
                      </Button>
                    )}
                    <Link href="/admin/live-exams">
                      <Button size="xs" variant="outline" className="border-emerald-600 text-emerald-700 hover:bg-emerald-50">
                        Live Monitor Board →
                      </Button>
                    </Link>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="p-4 bg-gray-900 text-white rounded-xl flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[10px] text-gray-400 font-bold uppercase block">Session Status</span>
                    <p className="text-sm font-bold text-white mt-0.5">No Active Examination Sessions</p>
                  </div>
                  <Badge variant="neutral" size="sm">IDLE</Badge>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 text-center text-xs">
                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">Candidates</span>
                    <span className="text-lg font-bold text-gray-400">0</span>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">In Progress</span>
                    <span className="text-lg font-bold text-gray-400">0</span>
                  </div>
                  <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                    <span className="text-gray-400 block text-[10px] uppercase font-bold">Completed</span>
                    <span className="text-lg font-bold text-gray-400">0</span>
                  </div>
                </div>

                <div className="p-3.5 bg-amber-50/80 border border-amber-200 rounded-xl space-y-2">
                  <div className="flex items-start gap-2 text-xs text-amber-900">
                    <Zap className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">No students registered to live-test examinations?</p>
                      <p className="text-[11px] text-amber-800 mt-0.5">
                        Launch a 1-click live test session with demo candidates to test real-time monitoring, question progress, anti-cheat detection, and timer submission without manual student registration.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleSeedSimulation}
                      disabled={seedLoading}
                    >
                      {seedLoading ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                          Activating Test Candidates...
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 mr-1.5" />
                          Start Live Test Session / Seed Candidates
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </Card>
        </div>
        )}

        {/* Right Column: Immutable Audit Trail Snapshot */}
        <div className={`${canViewLiveMonitor ? 'lg:col-span-5' : 'lg:col-span-12'} space-y-4`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <span>Recent Administrative Audit Trail</span>
            </h3>
            {!isController && (
              <Link href="/admin/audit-logs" className="text-xs font-semibold text-emerald-700 hover:underline">
                Full Log →
              </Link>
            )}
          </div>

          <Card className="bg-white border-gray-200 p-4 space-y-3">
            {data?.recentActivity?.length === 0 ? (
              <p className="text-xs text-gray-500 text-center py-6">No recent actions logged.</p>
            ) : (
              <div className="space-y-2.5">
                {(data?.recentActivity || []).slice(0, 5).map((log) => (
                  <div key={log.id} className="p-2.5 bg-gray-50 rounded-lg text-xs flex items-center justify-between border border-gray-100">
                    <div className="truncate">
                      <span className="font-bold text-gray-900 block truncate">{log.action}</span>
                      <span className="text-[10px] text-gray-500">
                        By {log.actorName} ({log.actorRole})
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-400 flex-shrink-0 font-mono">
                      {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      <BulkUploadModal
        isOpen={bulkCenterOpen}
        onClose={() => setBulkCenterOpen(false)}
        entityType="questions"
        allowSectionSwitch
        title="System Bulk Upload Center (All Sections)"
        onSuccess={loadStats}
      />
    </div>
  );
}
