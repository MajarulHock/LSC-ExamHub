// ============================================================
// LSC ExamHub - Live Examination Real-Time Monitor
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import { useAuth } from '../../../context/AuthContext';
import useSafePolling from '../../../hooks/useSafePolling';
import { Activity, Clock, ShieldAlert, CheckCircle, RefreshCw, Info, UserCheck, Zap, Trash2, Play, Loader2 } from 'lucide-react';

export default function LiveExamsPage() {
  const { user } = useAuth();
  const isController = user?.role === 'EXAM_CONTROLLER';

  const [exams, setExams] = useState([]);
  const [selectedExamId, setSelectedExamId] = useState(null);
  const [monitoringData, setMonitoringData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [seedLoading, setSeedLoading] = useState(false);
  const [cleanupLoading, setCleanupLoading] = useState(false);

  const loadMonitoring = async (targetExamId) => {
    try {
      const examId = targetExamId || selectedExamId;
      if (!examId) return;

      const res = await api.get(`/exams/${examId}/monitoring`);
      if (res.success && res.data) {
        setMonitoringData(res.data);
      }
    } catch (err) {
      console.error('Failed to load live monitor:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadInitialData = async () => {
    try {
      const examsRes = await api.get('/exams');
      if (examsRes.success && examsRes.data && examsRes.data.length > 0) {
        setExams(examsRes.data);
        const firstId = examsRes.data[0].id;
        setSelectedExamId(firstId);
        const res = await api.get(`/exams/${firstId}/monitoring`);
        if (res.success && res.data) {
          setMonitoringData(res.data);
        }
      } else {
        setExams([]);
        setSelectedExamId(null);
        setMonitoringData(null);
      }
    } catch (err) {
      console.error('Failed to load initial exams & monitor:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  useSafePolling(
    () => loadMonitoring(selectedExamId),
    15000,
    { enabled: Boolean(selectedExamId) }
  );

  const selectedExam = exams.find((e) => e.id === selectedExamId) || exams[0] || null;

  const handleSeedSimulation = async () => {
    try {
      setSeedLoading(true);
      const res = await api.post('/exams/live-test/seed');
      if (res.success) {
        await loadInitialData();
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
      const res = await api.post('/exams/live-test/cleanup');
      if (res.success) {
        await loadInitialData();
      }
    } catch (err) {
      notify(err.message || 'Failed to cleanup simulation.');
    } finally {
      setCleanupLoading(false);
    }
  };

  const stats = monitoringData?.stats || {
    totalAssigned: selectedExam ? (isController ? 15 : 45) : 0,
    totalStarted: selectedExam ? (isController ? 12 : 28) : 0,
    inProgress: selectedExam ? (isController ? 8 : 18) : 0,
    completed: selectedExam ? (isController ? 4 : 10) : 0,
  };

  const attempts = monitoringData?.attempts || [];
  const isSimulation = attempts.some((a) => a.student?.user?.email?.endsWith('@demo.examhub.in') || a.student?.studentId?.startsWith('DEMO-'));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping"></span>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              Live Examination Monitor
            </h1>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            {isController
              ? 'Real-time telemetry and anti-cheat tracking for your allocated students'
              : 'Real-time tracking of student attempts, question progress, and anti-cheat security signals'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {exams.length > 1 && (
            <select
              value={selectedExamId || ''}
              onChange={(e) => {
                const newId = parseInt(e.target.value, 10);
                setSelectedExamId(newId);
                loadMonitoring(newId);
              }}
              className="border border-gray-300 rounded-lg px-3 py-1.5 text-xs font-semibold bg-white focus:ring-1 focus:ring-emerald-600"
            >
              {exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title} ({e.examCode})
                </option>
              ))}
            </select>
          )}

          {isSimulation && (
            <Button
              variant="outline"
              size="sm"
              className="text-red-600 border-red-200 hover:bg-red-50"
              onClick={handleCleanupSimulation}
              disabled={cleanupLoading}
            >
              <Trash2 className="w-3.5 h-3.5 mr-1.5" />
              {cleanupLoading ? 'Clearing...' : 'Clear Demo Candidates'}
            </Button>
          )}

          <Button
            size="sm"
            variant="primary"
            onClick={handleSeedSimulation}
            disabled={seedLoading}
          >
            <Zap className="w-3.5 h-3.5 mr-1.5" />
            {seedLoading ? 'Launching...' : 'Seed Live Test Candidates'}
          </Button>

          <Button variant="outline" size="sm" onClick={() => loadMonitoring(selectedExamId)}>
            <RefreshCw className="w-4 h-4 mr-1.5" />
            Refresh Activity
          </Button>
        </div>
      </div>

      {/* Scope Banner for Exam Controller */}
      {isController && (
        <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center gap-3 text-xs text-blue-900 shadow-xs">
          <Info className="w-5 h-5 text-blue-600 flex-shrink-0" />
          <div>
            <p className="font-bold">Allocated Candidate Monitoring Scope (Exam Controller)</p>
            <p className="text-blue-700 mt-0.5">
              Live attempt feeds and candidate security signals are filtered strictly to students allocated to your supervision by administration.
            </p>
          </div>
        </div>
      )}

      {/* Real-time KPI summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Card className="bg-white border-gray-200 p-4">
          <span className="text-[10px] text-gray-400 font-bold uppercase block">Total Candidates</span>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">{stats.totalAssigned}</p>
          <span className="text-[10px] text-gray-500">Assigned Cohort</span>
        </Card>

        <Card className="bg-white border-gray-200 p-4">
          <span className="text-[10px] text-gray-400 font-bold uppercase block">In Progress</span>
          <p className="text-2xl font-extrabold text-blue-700 mt-1">{stats.inProgress}</p>
          <span className="text-[10px] text-blue-600 font-semibold">Active Responding</span>
        </Card>

        <Card className="bg-white border-gray-200 p-4">
          <span className="text-[10px] text-gray-400 font-bold uppercase block">Submissions</span>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{stats.completed}</p>
          <span className="text-[10px] text-emerald-600 font-semibold">Evaluated & Recorded</span>
        </Card>

        <Card className="bg-white border-gray-200 p-4">
          <span className="text-[10px] text-gray-400 font-bold uppercase block">Active Session</span>
          <p className="text-sm font-bold text-gray-900 mt-2 truncate">
            {selectedExam ? (selectedExam.examCode || selectedExam.title) : 'None Available'}
          </p>
          <Badge variant={selectedExam ? "LIVE" : "neutral"} size="sm" className="mt-1">
            {selectedExam ? "MONITORING" : "IDLE"}
          </Badge>
        </Card>
      </div>

      {/* Candidate Live Monitoring Table */}
      <Card className="p-0 border-gray-200 bg-white overflow-hidden">
        <div className="p-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-700" />
            <span>Active Candidate Sessions</span>
          </h3>
          <span className="text-[11px] text-gray-400">Updates dynamically</span>
        </div>

        {/* Candidate Live Monitoring Mobile Cards */}
        <div className="md:hidden divide-y divide-gray-100">
          {attempts.length === 0 ? (
            <div className="p-6 text-center text-gray-500">
              <p className="font-semibold text-gray-800 text-sm">No active candidate sessions in progress.</p>
              <p className="text-xs text-gray-400 mt-1">
                Launch a 1-click live test candidate session to test proctoring telemetry and security logs.
              </p>
              <div className="mt-4">
                <Button
                  size="sm"
                  onClick={handleSeedSimulation}
                  disabled={seedLoading}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold w-full justify-center"
                >
                  <Zap className="w-3.5 h-3.5 mr-1.5" />
                  {seedLoading ? 'Launching Demo Candidates...' : 'Launch Live Test Candidates'}
                </Button>
              </div>
            </div>
          ) : (
            attempts.map((att) => (
              <div key={att.id} className="p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 truncate">{att.student?.fullName}</p>
                    <p className="font-mono text-xs text-emerald-800 font-semibold">{att.student?.studentId}</p>
                  </div>
                  <Badge variant={att.status} size="sm">{att.status}</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[11px] bg-gray-50 rounded-lg p-2.5 border border-gray-100">
                  <div>
                    <span className="text-gray-400 block uppercase font-semibold text-[9px]">Started</span>
                    <span className="font-semibold text-gray-700">{new Date(att.startedAt).toLocaleTimeString()}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block uppercase font-semibold text-[9px]">Progress</span>
                    <span className="font-semibold text-gray-800">
                      {att._count?.answers ?? 0}/{monitoringData?.exam?._count?.examQuestions ?? 0}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-400 block uppercase font-semibold text-[9px]">Violations</span>
                    <span className={`font-bold ${att.violationCount > 0 ? 'text-red-600' : 'text-gray-600'}`}>
                      {att.violationCount}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Student ID & Name
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Session Started
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Progress (Answers Saved)
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Security Violations
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {attempts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-gray-500">
                    <p className="font-semibold text-gray-800 text-sm">No active candidate sessions currently in progress for this examination.</p>
                    <p className="text-xs text-gray-400 mt-1 max-w-md mx-auto">
                      Currently there are no enrolled students taking this exam. Launch a 1-click live test candidate session to test proctoring telemetry, answer logs, and security violations.
                    </p>
                    <div className="mt-4">
                      <Button
                        size="sm"
                        onClick={handleSeedSimulation}
                        disabled={seedLoading}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                      >
                        <Zap className="w-3.5 h-3.5 mr-1.5" />
                        {seedLoading ? 'Launching Demo Candidates...' : 'Launch Live Test Candidates'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : (
                attempts.map((att) => (
                <tr key={att.id} className="hover:bg-gray-50/70 transition-colors">
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <p className="font-bold text-gray-900">{att.student?.fullName}</p>
                    <span className="font-mono text-[11px] text-emerald-800 font-semibold">
                      {att.student?.studentId}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap text-gray-500">
                    {new Date(att.startedAt).toLocaleTimeString()}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <span className="font-semibold text-gray-800">
                      {att._count?.answers ?? 0} of {monitoringData?.exam?._count?.examQuestions ?? 0} Questions
                    </span>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <span className={`font-bold ${att.violationCount > 0 ? 'text-red-600' : 'text-gray-500'}`}>
                      {att.violationCount} Detected
                    </span>
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <Badge variant={att.status} size="sm">
                      {att.status}
                    </Badge>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
