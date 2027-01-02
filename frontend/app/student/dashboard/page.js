// ============================================================
// LSC ExamHub - Student Dashboard
// Comprehensive Student Hub supporting Subscription, Real Study
// Materials, Performance Analytics & Direct Portal Shortcuts
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import { DashboardKpiSkeleton, ResultListSkeleton } from '../../../components/ui/Skeleton';
import {
  ClipboardList,
  CheckCircle,
  TrendingUp,
  Clock,
  BookOpen,
  ArrowRight,
  AlertCircle,
  Shield,
  FileText,
  Lock,
  CreditCard,
  Copy,
  Check,
  Video,
  HelpCircle,
  Award,
  Building2,
} from 'lucide-react';

export default function StudentDashboard() {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [exams, setExams] = useState([]);
  const [materials, setMaterials] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [performance, setPerformance] = useState(null);
  const [copiedTempId, setCopiedTempId] = useState(false);

  useEffect(() => {
    const prefetchTimer = setTimeout(() => {
      router.prefetch('/student/exams');
      router.prefetch('/student/results');
      router.prefetch('/student/courses');
    }, 1200);
    let active = true;
    async function loadDashboardData({ silent = false } = {}) {
      try {
        const [examsRes, subRes, perfRes, matRes] = await Promise.all([
          api.get('/exams', {}, { bypassCache: true }).catch(() => ({ data: [] })),
          api.get('/subscriptions/my-subscription', {}, { bypassCache: true }).catch(() => ({ data: {} })),
          api.get('/performance/student', {}, { bypassCache: true }).catch(() => ({ data: {} })),
          api.get('/materials?limit=4', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        ]);
        if (!active) return;
        if (Array.isArray(examsRes?.data)) setExams(examsRes.data);
        if (subRes?.data) setSubscription(subRes.data);
        if (perfRes?.data) setPerformance(perfRes.data);
        if (Array.isArray(matRes?.data)) setMaterials(matRes.data);
      } catch (err) {
        console.error('Error loading student dashboard:', err);
      } finally {
        if (active && !silent) setLoading(false);
      }
    }

    loadDashboardData({ silent: false });
    const refreshSilent = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      loadDashboardData({ silent: true });
    };
    const refreshOnAuth = () => loadDashboardData({ silent: false });

    const interval = setInterval(refreshSilent, 20000);
    window.addEventListener('lsc:auth-changed', refreshOnAuth);
    window.addEventListener('focus', refreshSilent);
    document.addEventListener('visibilitychange', refreshSilent);

    return () => {
      active = false;
      clearTimeout(prefetchTimer);
      clearInterval(interval);
      window.removeEventListener('lsc:auth-changed', refreshOnAuth);
      window.removeEventListener('focus', refreshSilent);
      document.removeEventListener('visibilitychange', refreshSilent);
    };
  }, [user?.id]);

  const copyTempId = () => {
    if (subscription?.tempSubscriptionId) {
      navigator.clipboard.writeText(subscription.tempSubscriptionId);
      setCopiedTempId(true);
      setTimeout(() => setCopiedTempId(false), 3000);
    }
  };

  const studentDisplayName =
    user?.studentProfile?.fullName || user?.fullName || user?.name || 'Student';
  const studentCode =
    user?.studentProfile?.studentId || user?.studentId || '—';
  const branchName =
    user?.studentProfile?.branch?.name || user?.branch?.name || '';
  const enrolledCourseName =
    subscription?.enrolledCourse?.name || user?.studentProfile?.course?.name || '';

  const perfSummary = performance?.summary || {};
  const liveTestsCount = exams.filter((e) => e.status === 'LIVE').length;
  const totalExamResults = Number(perfSummary.totalExams || 0);
  const passedExams = Number(perfSummary.passedExams || 0);
  const averageScore = Number(perfSummary.averageScore || 0);
  const accuracyScore = Number(perfSummary.accuracy || 0);
  const highestScore = Number(perfSummary.highestScore || 0);
  const passRatePct =
    totalExamResults > 0 ? Math.round((passedExams / totalExamResults) * 100) : 0;

  const stats = [
    {
      title: 'Assigned Examinations',
      value: exams.length,
      sub: `${liveTestsCount} Live right now`,
      icon: ClipboardList,
      color: 'bg-blue-50 text-blue-700',
      href: '/student/exams',
    },
    {
      title: 'Completed & Passed',
      value: passedExams,
      sub: `Out of ${totalExamResults} evaluated`,
      icon: CheckCircle,
      color: 'bg-emerald-50 text-emerald-700',
      href: '/student/results',
    },
    {
      title: 'Average Score',
      value: `${averageScore}%`,
      sub: totalExamResults > 0 ? `Accuracy: ${accuracyScore}%` : 'No evaluated exams yet',
      icon: TrendingUp,
      color: 'bg-purple-50 text-purple-700',
      href: '/student/performance',
    },
    {
      title: 'Available Live Tests',
      value: liveTestsCount,
      sub: liveTestsCount > 0 ? 'Ready to attempt' : 'Check upcoming schedule',
      icon: Clock,
      color: 'bg-amber-50 text-amber-700',
      href: '/student/exams',
    },
  ];

  const portalShortcuts = [
    { label: 'My Courses', href: '/student/courses', icon: BookOpen, color: 'bg-teal-50 text-teal-700' },
    { label: 'Study Materials', href: '/student/materials', icon: FileText, color: 'bg-blue-50 text-blue-700' },
    { label: 'Question Bank', href: '/student/questions', icon: HelpCircle, color: 'bg-indigo-50 text-indigo-700' },
    { label: 'Online Classes', href: '/student/online-classes', icon: Video, color: 'bg-purple-50 text-purple-700' },
    { label: 'Results & Ranks', href: '/student/results', icon: Award, color: 'bg-emerald-50 text-emerald-700' },
    { label: 'Subscription', href: '/student/subscription', icon: CreditCard, color: 'bg-amber-50 text-amber-700' },
  ];

  const canAccessExams = subscription?.canAccessExams;
  const isPending = subscription?.isPending;
  const isExpired = subscription?.isExpired;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-md border border-emerald-700/40 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2.5">
          <Badge variant="glassSuccess" size="sm">
            STUDENT ACADEMIC PORTAL
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
            Good day, {studentDisplayName}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-emerald-100 text-xs sm:text-sm">
            <span>
              Student ID: <strong className="font-mono text-white">{studentCode}</strong>
            </span>
            {enrolledCourseName && (
              <>
                <span className="text-emerald-400/70">•</span>
                <span>Enrolled in <strong className="text-white">{enrolledCourseName}</strong></span>
              </>
            )}
            {branchName && (
              <>
                <span className="text-emerald-400/70">•</span>
                <span className="inline-flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-emerald-300" />
                  <strong className="text-white">{branchName}</strong>
                </span>
              </>
            )}
          </div>
        </div>

        {/* Dynamic Subscription Indicator Card */}
        <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 sm:p-5 border border-white/25 text-xs space-y-3 w-full md:w-auto md:min-w-[260px]">
          <span className="text-emerald-200 font-bold uppercase tracking-wider block text-[11px]">
            Subscription Status
          </span>

          {canAccessExams ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse flex-shrink-0" />
                <span className="font-bold text-sm text-white">
                  {subscription?.subscription?.plan?.name || 'Active Plan'}
                </span>
              </div>
              <p className="text-emerald-100 text-xs">
                {subscription?.daysRemaining ?? 0} days remaining • Online Exams Active
              </p>
              <Link href="/student/subscription" className="block pt-1">
                <Button size="sm" className="w-full bg-white text-emerald-950 hover:bg-emerald-50 font-bold">
                  Manage Subscription
                </Button>
              </Link>
            </div>
          ) : isPending ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse flex-shrink-0" />
                <span className="font-bold text-sm text-amber-100">
                  Verification Pending
                </span>
              </div>
              {subscription?.tempSubscriptionId && (
                <div className="flex items-center justify-between gap-2 bg-black/30 px-2.5 py-1.5 rounded-lg border border-amber-300/40">
                  <span className="font-mono text-[11px] text-amber-100 font-bold truncate">
                    {subscription.tempSubscriptionId}
                  </span>
                  <button
                    type="button"
                    onClick={copyTempId}
                    className="p-1 text-amber-200 hover:text-white cursor-pointer"
                    aria-label="Copy Temporary Subscription ID"
                    title="Copy Temporary Subscription ID"
                  >
                    {copiedTempId ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
              <Link href="/student/subscription" className="block">
                <Button size="sm" className="w-full bg-amber-300 hover:bg-amber-200 text-slate-950 font-bold">
                  View Payment Status
                </Button>
              </Link>
            </div>
          ) : isExpired ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-400 flex-shrink-0" />
                <span className="font-bold text-sm text-red-100">
                  Subscription Expired
                </span>
              </div>
              <Link href="/student/subscription" className="block">
                <Button size="sm" className="w-full bg-white text-red-900 hover:bg-red-50 font-bold">
                  Renew Subscription
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-300 flex-shrink-0" />
                <span className="font-bold text-sm text-white">
                  Course Materials Only
                </span>
              </div>
              <Link href="/student/subscription" className="block">
                <Button size="sm" className="w-full bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold shadow-sm">
                  Upgrade for Exams
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Prominent Action Banner for Non-Active Subscriptions */}
      {!canAccessExams && (
        <div>
          {isPending ? (
            <div className="p-4 sm:p-5 bg-amber-50 rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-amber-950 shadow-xs">
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-amber-950 text-sm">
                    Fee Payment Pending Administrative Verification
                  </h2>
                  <p className="text-amber-900 mt-0.5 leading-relaxed">
                    Your Temporary Subscription ID is{' '}
                    <strong className="font-mono bg-amber-100 px-1.5 py-0.5 rounded text-gray-900">
                      {subscription?.tempSubscriptionId}
                    </strong>
                    . Course study materials are active. Online examination privileges unlock immediately once verified.
                  </p>
                </div>
              </div>
              <Link href="/student/subscription" className="flex-shrink-0">
                <Button size="sm" variant="outline" className="border-amber-400 text-amber-950 hover:bg-amber-100 font-semibold">
                  View Payment Status
                </Button>
              </Link>
            </div>
          ) : isExpired ? (
            <div className="p-4 sm:p-5 bg-red-50 rounded-xl border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-red-950 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-700 flex-shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-red-950 text-sm">
                    Online Examination Subscription Expired
                  </h2>
                  <p className="text-red-900 mt-0.5 leading-relaxed">
                    You retain full access to course notes and materials, while timed online exams are paused. Renew below to restore immediate exam access.
                  </p>
                </div>
              </div>
              <Link href="/student/subscription" className="flex-shrink-0">
                <Button size="sm" variant="danger" className="font-bold">
                  Renew Subscription Now
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          ) : (
            <div className="p-4 sm:p-5 bg-blue-50 rounded-xl border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-blue-950 shadow-xs">
              <div className="flex items-start gap-3">
                <BookOpen className="w-5 h-5 text-blue-700 flex-shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-bold text-blue-950 text-sm">
                    Enrolled in Course Materials Only
                  </h2>
                  <p className="text-blue-900 mt-0.5 leading-relaxed">
                    You have full access to lecture notes, PDF guides, and study resources. Upgrade to an examination subscription plan to attempt online timed exams and OMR sheets.
                  </p>
                </div>
              </div>
              <Link href="/student/subscription" className="flex-shrink-0">
                <Button size="sm" className="font-bold">
                  Upgrade to Online Exams
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Quick Portal Shortcuts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {portalShortcuts.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="p-3 bg-white border border-gray-200 hover:border-emerald-500 hover:shadow-xs rounded-xl flex items-center gap-2.5 transition-all text-xs font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <span className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${item.color}`}>
                <Icon className="w-4 h-4" />
              </span>
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* 4 Interactive Stat Cards */}
      {loading ? (
        <DashboardKpiSkeleton count={4} />
      ) : (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <Link
              key={s.title}
              href={s.href}
              className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 min-w-0"
            >
              <Card hover className="h-full p-3.5 sm:p-5 flex items-center gap-3 sm:gap-4 bg-white border-gray-200 hover:border-emerald-400 transition-all min-w-0">
                <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}>
                  <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] sm:text-xs text-gray-500 font-semibold truncate">{s.title}</p>
                  <p className="text-xl sm:text-2xl font-extrabold text-gray-900 mt-0.5">{s.value}</p>
                  <p className="text-[10px] sm:text-[11px] text-gray-500 mt-0.5 truncate">{s.sub}</p>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>
      )}

      {/* Main Grid: Available Exams, Study Materials & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Live & Upcoming Exams + Real Study Materials */}
        <div className="lg:col-span-8 space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-emerald-700" />
                <span>Available & Scheduled Examinations</span>
              </h2>
              <Link href="/student/exams" className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1">
                <span>View All Exams</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <ResultListSkeleton count={2} />
            ) : exams.length === 0 ? (
              <Card className="text-center py-10 bg-white border-dashed border-gray-300">
                <ClipboardList className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-sm font-bold text-gray-700">No exams currently scheduled for your course</p>
                <p className="text-xs text-gray-500 mt-1">
                  New live and scheduled tests assigned by your branch appear here automatically.
                </p>
              </Card>
            ) : (
              <div className="space-y-4">
                {exams.slice(0, 3).map((exam) => (
                  <Card key={exam.id} hover className="border-gray-200 bg-white">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={exam.status} size="sm">
                            {exam.status}
                          </Badge>
                          <span className="font-mono text-xs text-gray-500">{exam.examCode}</span>
                          {!canAccessExams && (
                            <span className="inline-flex items-center gap-1 text-[11px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-semibold border border-gray-200">
                              <Lock className="w-3 h-3" />
                              Exams Locked
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-gray-900">{exam.title}</h3>
                        <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 pt-0.5">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-gray-400" />
                            {exam.durationMinutes} Minutes
                          </span>
                          <span>Total Marks: <strong>{exam.totalMarks}</strong></span>
                          <span>Pass Marks: <strong>{exam.passMarks}</strong></span>
                        </div>
                      </div>

                      <div className="flex-shrink-0">
                        {canAccessExams ? (
                          exam.status === 'LIVE' ? (
                            <Link href={`/exam/${exam.id}/instructions`}>
                              <Button size="sm" className="w-full sm:w-auto font-bold shadow-sm">
                                Take Exam Now
                                <ArrowRight className="w-3.5 h-3.5" />
                              </Button>
                            </Link>
                          ) : exam.status === 'ENDED' ? (
                            <Link href="/student/results">
                              <Button variant="outline" size="sm" className="w-full sm:w-auto font-semibold">
                                View Results
                              </Button>
                            </Link>
                          ) : (
                            <Link href="/student/exams">
                              <Button variant="outline" size="sm" className="w-full sm:w-auto font-semibold">
                                View Schedule
                              </Button>
                            </Link>
                          )
                        ) : isPending ? (
                          <Button size="sm" variant="outline" disabled className="w-full sm:w-auto">
                            <Clock className="w-3.5 h-3.5" />
                            Verification Pending
                          </Button>
                        ) : isExpired ? (
                          <Link href="/student/subscription">
                            <Button size="sm" variant="danger" className="w-full sm:w-auto font-bold">
                              <Lock className="w-3.5 h-3.5" />
                              Renew to Attempt
                            </Button>
                          </Link>
                        ) : (
                          <Link href="/student/subscription">
                            <Button size="sm" className="w-full sm:w-auto font-bold">
                              <Lock className="w-3.5 h-3.5" />
                              Upgrade to Attempt
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>

          {/* Real Study Materials Section */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-emerald-700" />
                <span>Course Study Materials & Notes</span>
              </h2>
              <Link href="/student/materials" className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1">
                <span>Open LMS Library</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {materials.length === 0 ? (
              <Card className="p-6 text-center bg-white border border-dashed border-gray-300">
                <FileText className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-xs font-semibold text-gray-700">No study materials uploaded for your course yet.</p>
                <p className="text-[11px] text-gray-500 mt-1">
                  Visit the LMS Library once your instructors publish notes or PDFs.
                </p>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {materials.slice(0, 4).map((m) => (
                  <Card key={m.id} hover className="bg-white border-gray-200 flex flex-col justify-between">
                    <div>
                      <Badge variant="info" size="sm" className="mb-2">
                        {m.type || 'STUDY MATERIAL'}
                      </Badge>
                      <h3 className="text-sm font-bold text-gray-900 leading-snug line-clamp-2">
                        {m.title}
                      </h3>
                      <p className="text-xs text-gray-500 mt-1">
                        {m.course?.name || m.topic || 'Course Resource'}
                        {m.fileSize ? ` • ${(m.fileSize / 1024).toFixed(0)} KB` : ''}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-gray-100 flex justify-between items-center text-xs">
                      <span className="text-emerald-700 font-semibold">Available Now</span>
                      <Link href="/student/materials" className="text-emerald-800 hover:underline font-bold flex items-center gap-1">
                        <span>Open</span>
                        <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Real Performance Summary & Support */}
        <div className="lg:col-span-4 space-y-6">
          {/* Performance Card */}
          <Card className="bg-white border-gray-200 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-gray-900">Overall Performance</h2>
              <Badge variant={passRatePct >= 50 && totalExamResults > 0 ? 'success' : 'default'} size="sm">
                {totalExamResults > 0 ? `${passRatePct}% Pass Rate` : 'No Results'}
              </Badge>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-semibold text-gray-700 mb-1.5">
                  <span>Average Score</span>
                  <span className="text-emerald-700 font-bold">{averageScore}%</span>
                </div>
                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, averageScore))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-semibold text-gray-700 mb-1.5">
                  <span>Answer Accuracy</span>
                  <span className="text-blue-700 font-bold">{accuracyScore}%</span>
                </div>
                <div className="w-full bg-gray-100 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-blue-600 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(0, accuracyScore))}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100 flex justify-between items-center text-xs">
                <span className="text-gray-500">Highest Score:</span>
                <span className="font-bold text-emerald-800">
                  {totalExamResults > 0 ? `${highestScore}%` : '—'}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-500">Exams Passed:</span>
                <span className="font-semibold text-gray-800">
                  {passedExams} / {totalExamResults}
                </span>
              </div>

              <div className="pt-1">
                <Link href="/student/performance">
                  <Button variant="outline" size="sm" className="w-full font-semibold">
                    <span>View Full Analytics</span>
                    <TrendingUp className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            </div>
          </Card>

          {/* Subscription Action Card */}
          <Card className="bg-gradient-to-br from-emerald-950 to-slate-900 text-white border-emerald-900 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-bold uppercase">
              <CreditCard className="w-4 h-4" />
              <span>Subscription & Exam Access</span>
            </div>
            <p className="text-xs text-emerald-50/90 leading-relaxed">
              {canAccessExams
                ? `Your online exam plan is active until ${subscription?.subscription?.endDate ? new Date(subscription.subscription.endDate).toLocaleDateString('en-IN') : 'Active'}.`
                : isPending
                ? `Your payment is under review (Temp ID: ${subscription?.tempSubscriptionId}). View payment details anytime.`
                : isExpired
                ? 'Your exam subscription expired. Renew to restore timed online exams and OMR evaluations.'
                : 'Currently enrolled for course study materials only. Purchase an exam plan to unlock online assessments.'}
            </p>
            <Link href="/student/subscription" className="block pt-1">
              <Button size="sm" className="w-full bg-white text-slate-950 hover:bg-emerald-50 font-bold">
                {canAccessExams ? 'Manage Subscription' : isExpired ? 'Renew Subscription' : 'Upgrade Plan'}
              </Button>
            </Link>
          </Card>

          {/* Quick Support & Help Card */}
          <Card className="bg-white border-gray-200 space-y-3">
            <div className="flex items-center gap-2 text-gray-900 text-xs font-bold uppercase">
              <Shield className="w-4 h-4 text-emerald-700" />
              <span>Need Help or Retake?</span>
            </div>
            <p className="text-xs text-gray-600 leading-relaxed">
              Experienced a connection drop or technical issue during an exam? Submit a retake request to your exam controller.
            </p>
            <Link href="/student/support" className="block pt-1">
              <Button variant="outline" size="sm" className="w-full font-semibold">
                Submit Retake Request
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
