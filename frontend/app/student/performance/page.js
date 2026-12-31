// ============================================================
// LSC ExamHub - Student Performance Analytics
// Recharts visual dashboards for Score Trend, Subject Averages, and Accuracy
// Strictly reflects real student examination results (0 until exams taken)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import { ChartSkeleton, DashboardKpiSkeleton } from '../../../components/ui/Skeleton';
import { ClipboardList } from 'lucide-react';

const PerformanceCharts = dynamic(
  () => import('../../../components/student/PerformanceCharts'),
  { ssr: false, loading: () => <ChartSkeleton /> }
);

export default function StudentPerformancePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadPerformance() {
      try {
        const res = await api.get('/performance/student');
        if (res.success && res.data) {
          setData(res.data);
        }
      } catch (err) {
        console.error('Failed to load performance analytics:', err);
      } finally {
        setLoading(false);
      }
    }
    loadPerformance();
  }, []);

  const summary = data?.summary || {};
  const totalExams = Number(summary.totalExams || 0);
  const passedExams = Number(summary.passedExams || 0);
  const failedExams = Number(summary.failedExams || 0);
  const averageScore = Number(summary.averageScore || 0);
  const accuracy = Number(summary.accuracy || 0);
  const highestScore = Number(summary.highestScore || 0);
  const passingRatio =
    summary.passingRatio !== undefined
      ? Number(summary.passingRatio)
      : totalExams > 0
      ? Math.round((passedExams / totalExams) * 100)
      : 0;

  const trendData = Array.isArray(data?.trendData) ? data.trendData : [];
  const subjectPerformance = Array.isArray(data?.subjectPerformance) ? data.subjectPerformance : [];
  const accuracyBreakdown = Array.isArray(data?.accuracyBreakdown) && data.accuracyBreakdown.length > 0
    ? data.accuracyBreakdown
    : [
        { name: 'Correct', value: 0, color: '#16A34A' },
        { name: 'Wrong', value: 0, color: '#DC2626' },
        { name: 'Unanswered', value: 0, color: '#9CA3AF' },
      ];
  const totalResponses = accuracyBreakdown.reduce((acc, item) => acc + Number(item.value || 0), 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Student Performance Analytics</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Academic progress tracking, subject mastery, and examination accuracy trends based on your completed exams
          </p>
        </div>
        {totalExams === 0 && !loading && (
          <Link href="/student/exams">
            <Button size="sm">
              <ClipboardList className="w-4 h-4" />
              Browse Examinations
            </Button>
          </Link>
        )}
      </div>

      {/* KPI Summary Cards */}
      {loading ? (
        <DashboardKpiSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5">
        <Card className="bg-white border-gray-200">
          <span className="text-[11px] font-bold text-gray-400 uppercase block">Average Score</span>
          <p className="text-2xl font-extrabold text-emerald-800 mt-1">
            {averageScore}%
          </p>
          <span className="text-[10px] text-emerald-700 font-semibold">
            {totalExams === 0
              ? 'No exams completed yet'
              : averageScore >= 75
              ? 'Strong Overall Performance'
              : 'Based on evaluated exams'}
          </span>
        </Card>

        <Card className="bg-white border-gray-200">
          <span className="text-[11px] font-bold text-gray-400 uppercase block">Total Accuracy</span>
          <p className="text-2xl font-extrabold text-blue-800 mt-1">
            {accuracy}%
          </p>
          <span className="text-[10px] text-blue-700 font-semibold">
            {totalResponses === 0 ? '0 questions answered yet' : `${totalResponses} responses analyzed`}
          </span>
        </Card>

        <Card className="bg-white border-gray-200">
          <span className="text-[11px] font-bold text-gray-400 uppercase block">Highest Score</span>
          <p className="text-2xl font-extrabold text-purple-800 mt-1">
            {highestScore}%
          </p>
          <span className="text-[10px] text-purple-700 font-semibold truncate block">
            {totalExams === 0
              ? 'Attempt an exam to record peak'
              : summary.highestExamTitle || 'Top Examination Score'}
          </span>
        </Card>

        <Card className="bg-white border-gray-200">
          <span className="text-[11px] font-bold text-gray-400 uppercase block">Passing Ratio</span>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">
            {passingRatio}%
          </p>
          <span className="text-[10px] text-emerald-700 font-semibold">
            {totalExams === 0
              ? '0 / 0 exams evaluated'
              : `${passedExams} passed • ${failedExams} failed`}
          </span>
        </Card>
      </div>
      )}

      {/* Lazy-Loaded & Code-Split Charts Section */}
      {loading ? (
        <ChartSkeleton />
      ) : (
        <PerformanceCharts
          trendData={trendData}
          subjectPerformance={subjectPerformance}
          accuracyBreakdown={accuracyBreakdown}
          totalResponses={totalResponses}
        />
      )}
    </div>
  );
}
