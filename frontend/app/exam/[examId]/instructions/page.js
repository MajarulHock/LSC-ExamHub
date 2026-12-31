// ============================================================
// LSC ExamHub - Exam Instructions & Candidate Code of Conduct
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import api from '../../../../lib/api';
import Card from '../../../../components/ui/Card';
import Badge from '../../../../components/ui/Badge';
import Button from '../../../../components/ui/Button';
import {
  ShieldAlert,
  Clock,
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  Maximize,
  Eye,
  FileCheck,
} from 'lucide-react';

export default function ExamInstructionsPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params.examId;

  const [exam, setExam] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement)) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
      Promise.resolve(exitFn?.call(document)).catch(() => {});
    }
  }, []);

  useEffect(() => {
    async function loadExam() {
      try {
        const res = await api.get(`/exams/${examId}`);
        if (res.success && res.data) {
          setExam(res.data.exam);
        }
      } catch (err) {
        console.error('Failed to load exam details:', err);
      } finally {
        setLoading(false);
      }
    }
    loadExam();
  }, [examId]);

  const handleProceed = () => {
    router.push(`/exam/${examId}/system-check`);
  };

  return (
    <div className="min-h-screen bg-canvas py-12 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center">
          <Badge variant="purple" size="md" className="mb-2">
            OFFICIAL EXAMINATION PORTAL
          </Badge>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-gray-950 tracking-tight">
            {exam?.title || 'Examination Assessment'}
          </h1>
          <p className="text-xs text-gray-500 font-mono mt-1">
            CODE: {exam?.examCode || 'EXAM-2026'} • DURATION: {exam?.durationMinutes || 45} MINUTES
          </p>
        </div>

        <Card className="p-6 sm:p-8 border-gray-200 bg-white space-y-6">
          {/* Exam Summary Row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-gray-50 rounded-xl border border-gray-200 text-xs text-center">
            <div>
              <span className="text-gray-400 font-bold uppercase block text-[10px]">Total Marks</span>
              <span className="text-base font-extrabold text-gray-900">{exam?.totalMarks || 100}</span>
            </div>
            <div>
              <span className="text-gray-400 font-bold uppercase block text-[10px]">Pass Mark</span>
              <span className="text-base font-extrabold text-emerald-800">{exam?.passMarks || 40}</span>
            </div>
            <div>
              <span className="text-gray-400 font-bold uppercase block text-[10px]">Duration</span>
              <span className="text-base font-extrabold text-gray-900">{exam?.durationMinutes || 45} Min</span>
            </div>
            <div>
              <span className="text-gray-400 font-bold uppercase block text-[10px]">Negative Marks</span>
              <span className="text-base font-extrabold text-red-600">
                {exam?.negativeMarking ? '-0.25' : 'None'}
              </span>
            </div>
          </div>

          {/* Security & Instructions */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-gray-900 uppercase tracking-wider flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-700" />
              <span>Mandatory Anti-Cheat & Examination Protocols</span>
            </h3>

            <div className="space-y-3 text-xs text-gray-600 leading-relaxed">
              <div className="flex items-start gap-3 p-3 bg-emerald-50 rounded-lg border border-emerald-100">
                <Clock className="w-4 h-4 text-emerald-700 mt-0.5 flex-shrink-0" />
                <span>
                  <strong>Server-Authoritative Timer:</strong> The countdown is controlled by our backend server. Adjusting your device clock will NOT grant additional time. When time expires, your exam is auto-submitted immediately.
                </span>
              </div>

              <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
                <Maximize className="w-4 h-4 text-blue-700 mt-0.5 flex-shrink-0" />
                <span>
                  <strong>Continuous Fullscreen Required:</strong> The examination must remain in fullscreen mode. Exiting fullscreen will be logged as a security event.
                </span>
              </div>

              <div className="flex items-start gap-3 p-3 bg-amber-50 rounded-lg border border-amber-100">
                <AlertTriangle className="w-4 h-4 text-amber-700 mt-0.5 flex-shrink-0" />
                <span>
                  <strong>Tab & Focus Switching Detection:</strong> Switching browser tabs, opening developer tools, or losing window focus records a policy violation. Exceeding 3 violations triggers automatic termination.
                </span>
              </div>

              <div className="flex items-start gap-3 p-3 bg-purple-50 rounded-lg border border-purple-100">
                <CheckCircle className="w-4 h-4 text-purple-700 mt-0.5 flex-shrink-0" />
                <span>
                  <strong>Continuous Autosave:</strong> Your selected answers are synchronized in the background. If you lose internet briefly, your latest answer will synchronize automatically upon reconnect.
                </span>
              </div>
            </div>
          </div>

          {/* Agreement Checkbox */}
          <div className="pt-4 border-t border-gray-100">
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
                className="mt-1 h-4 w-4 rounded text-emerald-700 focus:ring-emerald-600"
              />
              <span className="text-xs text-gray-700 font-medium">
                I have read, understood, and agreed to abide by the Learn Study Center Examination Rules and Academic Integrity Policy.
              </span>
            </label>
          </div>

          {/* Buttons */}
          <div className="flex justify-between items-center pt-2">
            <Button variant="outline" size="sm" onClick={() => router.push('/student/exams')}>
              Return to Exams
            </Button>
            <Button
              size="md"
              disabled={!agreed}
              onClick={handleProceed}
              className="shadow-sm"
            >
              Proceed to System Readiness Check
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
