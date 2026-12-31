// ============================================================
// LSC ExamHub - Student Examinations Hub
// Server-Timed Evaluations with Anti-Cheat, Automated Scoring,
// and Subscription Gating (Course-Only / Expired / Pending Protection)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import {
  ClipboardList,
  Clock,
  Award,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  CheckCircle,
  Lock,
  AlertCircle,
  RefreshCw,
  Copy,
  Check,
} from 'lucide-react';

export default function StudentExamsPage() {
  const [exams, setExams] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [activeTab, setActiveTab] = useState('ALL'); // ALL, LIVE, SCHEDULED, COMPLETED
  const [loading, setLoading] = useState(true);
  const [copiedTempId, setCopiedTempId] = useState(false);

  useEffect(() => {
    async function loadData() {
      try {
        const [examsRes, subRes] = await Promise.all([
          api.get('/exams').catch(() => ({ data: [] })),
          api.get('/subscriptions/my-subscription').catch(() => ({ data: {} })),
        ]);

        if (examsRes.success && examsRes.data) {
          setExams(examsRes.data);
        }
        if (subRes.data) {
          setSubscription(subRes.data);
        }
      } catch (err) {
        console.error('Failed to load examinations and subscription info:', err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const copyTempId = () => {
    if (subscription?.tempSubscriptionId) {
      navigator.clipboard.writeText(subscription.tempSubscriptionId);
      setCopiedTempId(true);
      setTimeout(() => setCopiedTempId(false), 3000);
    }
  };

  const filteredExams = exams.filter((e) => {
    if (activeTab === 'ALL') return true;
    return e.status === activeTab;
  });

  const canAccessExams = subscription?.canAccessExams;
  const isPending = subscription?.isPending;
  const isExpired = subscription?.isExpired;
  const isCourseOnly = subscription?.isCourseOnly;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Examinations & Assessments</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Participate in server-timed evaluations with automated scoring and anti-cheat monitoring
          </p>
        </div>

        {/* Tab Filters */}
        <div className="flex flex-wrap items-center gap-2 bg-gray-100 p-1.5 rounded-xl border border-gray-200 w-full sm:w-auto">
          {['ALL', 'LIVE', 'SCHEDULED', 'ENDED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-lg tab-btn-smooth transition-all whitespace-nowrap ${
                activeTab === tab
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              {tab === 'ALL' ? 'All Exams' : tab === 'ENDED' ? 'Completed' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Subscription Gating Warning Banners */}
      {!canAccessExams && (
        <div className="animate-fade-in">
          {isPending ? (
            <div className="p-4 bg-amber-50 rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-amber-900 shadow-xs">
              <div className="flex items-start gap-3">
                <Clock className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-amber-950 text-sm">
                    Online Examination Access Pending Verification
                  </h4>
                  <p className="text-amber-800 mt-0.5">
                    Your fee payment is awaiting administrator verification. Your Temporary Subscription ID is{' '}
                    <strong className="font-mono text-gray-900 bg-amber-100 px-1 py-0.5 rounded">
                      {subscription?.tempSubscriptionId}
                    </strong>
                    . Examination attempts will unlock automatically as soon as your payment is approved.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <button
                  onClick={copyTempId}
                  className="px-3 py-1.5 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 font-semibold hover:bg-amber-200 transition-colors flex items-center gap-1"
                >
                  {copiedTempId ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedTempId ? 'Copied' : 'Copy Temp ID'}</span>
                </button>
                <Link href="/student/subscription">
                  <Button size="sm" variant="outline" className="border-amber-300 text-amber-900 hover:bg-amber-100">
                    Payment Details
                  </Button>
                </Link>
              </div>
            </div>
          ) : isExpired ? (
            <div className="p-4 bg-red-50 rounded-xl border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-red-900 shadow-xs">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-700 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-red-950 text-sm">
                    Online Examination Subscription Expired
                  </h4>
                  <p className="text-red-800 mt-0.5">
                    Your previous examination subscription has expired. You cannot start or submit online examinations. You retain full access to all your course notes and study materials. Renew your subscription to restore immediate exam access.
                  </p>
                </div>
              </div>
              <Link href="/student/subscription" className="flex-shrink-0">
                <Button size="sm" className="bg-red-700 hover:bg-red-800 text-white shadow-xs">
                  Renew Subscription Now
                  <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Button>
              </Link>
            </div>
          ) : (
            <div className="p-4 bg-blue-50 rounded-xl border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-blue-900 shadow-xs">
              <div className="flex items-start gap-3">
                <Lock className="w-5 h-5 text-blue-700 flex-shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-blue-950 text-sm">
                    Examination Subscription Required (Course Materials Only)
                  </h4>
                  <p className="text-blue-800 mt-0.5">
                    You are registered for course study materials only. To participate in live timed examinations, receive instantaneous evaluation scores, and download OMR sheets, please purchase an examination subscription.
                  </p>
                </div>
              </div>
              <Link href="/student/subscription" className="flex-shrink-0">
                <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs">
                  Upgrade to Online Exams
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}

      {/* Notice Banner */}
      <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-100 flex items-start gap-3 text-xs text-emerald-900">
        <ShieldCheck className="w-5 h-5 text-emerald-700 flex-shrink-0 mt-0.5" />
        <div>
          <span className="font-bold block">Academic Examination Code of Conduct:</span>
          <span className="text-emerald-800">
            Examinations are server-authoritative. Once started, a secure fullscreen countdown begins. Leaving the exam window, switching tabs, or exiting fullscreen records an anti-cheat event.
          </span>
        </div>
      </div>

      {/* Empty State */}
      {!loading && filteredExams.length === 0 && (
        <Card className="p-10 text-center bg-white border border-dashed border-gray-300">
          <ClipboardList className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-bold text-gray-800">No examinations in this category</p>
          <p className="text-xs text-gray-500 mt-1">
            Examinations assigned to your course, batch, or subscription plan appear here once scheduled or live.
          </p>
        </Card>
      )}

      {/* Exams Grid */}
      <div key={activeTab} className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-tab-fade">
        {filteredExams.map((exam) => (
          <Card key={exam.id} hover className="border-gray-200 bg-white flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Badge variant={exam.status} size="sm">
                    {exam.status}
                  </Badge>
                  <span className="font-mono text-xs text-gray-400">{exam.examCode}</span>
                  {!canAccessExams && (
                    <span className="flex items-center gap-1 text-[10px] bg-gray-100 text-gray-600 px-2 py-0.5 rounded font-semibold">
                      <Lock className="w-3 h-3" />
                      Locked
                    </span>
                  )}
                </div>
                <span className="text-xs font-bold text-emerald-800">
                  {exam.totalMarks} Total Marks
                </span>
              </div>

              <h3 className="text-base font-bold text-gray-900 mb-2 leading-snug">{exam.title}</h3>
              <p className="text-xs text-gray-500 mb-4 line-clamp-2">{exam.description}</p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 bg-gray-50 rounded-lg text-xs text-gray-600 mb-4 border border-gray-100">
                <div>
                  <span className="text-gray-400 text-[10px] block uppercase font-bold">Duration</span>
                  <span className="font-bold text-gray-800">{exam.durationMinutes} Min</span>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] block uppercase font-bold">Pass Marks</span>
                  <span className="font-bold text-gray-800">{exam.passMarks}</span>
                </div>
                <div>
                  <span className="text-gray-400 text-[10px] block uppercase font-bold">Negative Marking</span>
                  <span className={`font-bold ${exam.negativeMarking ? 'text-red-600' : 'text-gray-700'}`}>
                    {exam.negativeMarking ? 'Yes (-0.25)' : 'None'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
              <span className="text-xs text-gray-500">
                Attempts Allowed: <strong className="text-gray-800">{exam.allowedAttempts}</strong>
              </span>

              {canAccessExams ? (
                exam.status === 'LIVE' ? (
                  <Link href={`/exam/${exam.id}/instructions`}>
                    <Button size="sm" className="shadow-sm">
                      Enter Examination
                      <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                    </Button>
                  </Link>
                ) : exam.status === 'ENDED' ? (
                  <div className="flex items-center gap-2">
                    <Link href="/student/results">
                      <Button variant="outline" size="sm">
                        View Results
                      </Button>
                    </Link>
                    <Link href="/student/questions">
                      <Button size="sm" variant="secondary">
                        Practice Qs
                      </Button>
                    </Link>
                  </div>
                ) : (
                  <Button variant="outline" size="sm" disabled>
                    {exam.startAt
                      ? `Starts ${new Date(exam.startAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}`
                      : 'Scheduled'}
                  </Button>
                )
              ) : (
                /* Locked actions when no active subscription */
                isPending ? (
                  <Button size="sm" variant="outline" disabled className="opacity-70">
                    <Clock className="w-3.5 h-3.5 mr-1" />
                    Pending Verification
                  </Button>
                ) : isExpired ? (
                  <Link href="/student/subscription">
                    <Button size="sm" className="bg-red-700 hover:bg-red-800 text-white">
                      <Lock className="w-3.5 h-3.5 mr-1" />
                      Renew to Attempt
                    </Button>
                  </Link>
                ) : (
                  <Link href="/student/subscription">
                    <Button size="sm" className="bg-emerald-700 hover:bg-emerald-800 text-white">
                      <Lock className="w-3.5 h-3.5 mr-1" />
                      Upgrade to Attempt
                    </Button>
                  </Link>
                )
              )}
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
