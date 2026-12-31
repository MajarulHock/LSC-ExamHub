// ============================================================
// LSC ExamHub - Student Performance Analytics
// Recharts visual dashboards for Score Trend, Subject Averages, and Accuracy
// Strictly reflects real student examination results (0 until exams taken)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp, Target, BarChart3, ClipboardList } from 'lucide-react';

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
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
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

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Line Chart: Performance Over Time */}
        <div className="lg:col-span-8">
          <Card className="bg-white border-gray-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-emerald-700" />
                  <span>Performance Trend Over Time</span>
                </h2>
                <p className="text-xs text-gray-500">Historical score percentages across examination attempts</p>
              </div>
              <Badge variant={trendData.length > 0 ? 'success' : 'default'} size="sm">
                {trendData.length > 0 ? 'Score Curve' : 'No Data Yet'}
              </Badge>
            </div>

            {trendData.length === 0 ? (
              <div className="h-72 w-full flex flex-col items-center justify-center text-center bg-gray-50/70 rounded-xl border border-dashed border-gray-200 p-6">
                <TrendingUp className="w-10 h-10 text-gray-300 mb-2" />
                <p className="text-sm font-bold text-gray-700">No Score History Recorded Yet</p>
                <p className="text-xs text-gray-500 mt-1 max-w-md">
                  Your performance trend curve starts at 0% and builds automatically as soon as you complete and submit examinations.
                </p>
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="percentage"
                      name="Score Percentage"
                      stroke="#059669"
                      strokeWidth={3}
                      dot={{ r: 5, fill: '#059669', strokeWidth: 2, stroke: '#ffffff' }}
                      activeDot={{ r: 7 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>

        {/* Doughnut Chart: Accuracy Breakdown */}
        <div className="lg:col-span-4">
          <Card className="bg-white border-gray-200 p-6 flex flex-col justify-between h-full">
            <div>
              <h2 className="text-base font-bold text-gray-900 mb-1 flex items-center gap-2">
                <Target className="w-5 h-5 text-blue-700" />
                <span>Question Accuracy</span>
              </h2>
              <p className="text-xs text-gray-500 mb-4">Correct vs. incorrect response distribution</p>

              {totalResponses === 0 ? (
                <div className="h-56 w-full flex flex-col items-center justify-center text-center bg-gray-50/70 rounded-xl border border-dashed border-gray-200 p-5">
                  <Target className="w-9 h-9 text-gray-300 mb-2" />
                  <p className="text-xs font-bold text-gray-700">0 Questions Answered</p>
                  <p className="text-[11px] text-gray-500 mt-1">
                    Accuracy distribution appears once you submit your first examination.
                  </p>
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={accuracyBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={80}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {accuracyBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs border-t border-gray-100 pt-4 mt-4">
              {accuracyBreakdown.map((item) => (
                <div key={item.name}>
                  <div className="flex items-center justify-center gap-1.5 text-gray-500 text-[10px]">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }}></span>
                    <span>{item.name}</span>
                  </div>
                  <span className="font-extrabold text-sm text-gray-900 mt-0.5 block">{item.value}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Bar Chart: Subject-wise Performance */}
        <div className="lg:col-span-12">
          <Card className="bg-white border-gray-200 p-6">
            <h2 className="text-base font-bold text-gray-900 mb-1 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-purple-700" />
              <span>Subject-Wise Performance Averages</span>
            </h2>
            <p className="text-xs text-gray-500 mb-6">Comparative mastery across your attempted academic subjects</p>

            {subjectPerformance.length === 0 ? (
              <div className="h-64 w-full flex flex-col items-center justify-center text-center bg-gray-50/70 rounded-xl border border-dashed border-gray-200 p-6">
                <BarChart3 className="w-10 h-10 text-gray-300 mb-2" />
                <p className="text-sm font-bold text-gray-700">No Subject Analytics Available Yet</p>
                <p className="text-xs text-gray-500 mt-1 max-w-md">
                  Subject mastery bars begin at 0% and update automatically as you attempt examinations across subjects.
                </p>
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectPerformance} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis dataKey="subject" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="average" name="Average Marks %" fill="#4F7DBB" radius={[6, 6, 0, 0]} maxBarSize={60} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
