'use client';

import React from 'react';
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
import Card from '../ui/Card';
import Badge from '../ui/Badge';
import { TrendingUp, Target, BarChart3 } from 'lucide-react';

export default function PerformanceCharts({
  trendData = [],
  subjectPerformance = [],
  accuracyBreakdown = [],
  totalResponses = 0,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
      {/* Line Chart: Performance Over Time */}
      <div className="lg:col-span-8">
        <Card className="bg-white border-gray-200 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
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
        <Card className="bg-white border-gray-200 p-5 sm:p-6 flex flex-col justify-between h-full">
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
        <Card className="bg-white border-gray-200 p-5 sm:p-6">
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
  );
}
