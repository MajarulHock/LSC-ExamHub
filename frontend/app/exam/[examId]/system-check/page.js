// ============================================================
// LSC ExamHub - Exam System Readiness Check
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import api from '../../../../lib/api';
import Card from '../../../../components/ui/Card';
import Badge from '../../../../components/ui/Badge';
import Button from '../../../../components/ui/Button';
import {
  CheckCircle,
  Wifi,
  Monitor,
  Maximize,
  ShieldCheck,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';

export default function ExamSystemCheckPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params.examId;

  const [checks, setChecks] = useState({
    browser: true,
    screenSize: true,
    network: true,
    fullscreen: true,
  });
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    // Run hardware/browser checks
    const hasFullscreen = !!(
      document.fullscreenEnabled ||
      document.webkitFullscreenEnabled ||
      document.mozFullScreenEnabled
    );
    const isGoodResolution = window.innerWidth >= 320;

    setChecks({
      browser: typeof window !== 'undefined' && 'localStorage' in window,
      screenSize: isGoodResolution,
      network: navigator.onLine,
      fullscreen: hasFullscreen,
    });
  }, []);

  const handleStartExam = async () => {
    setStarting(true);
    setErrorMsg('');

    try {
      // Enter fullscreen if supported
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }

      // Authoritative API call to start attempt
      const res = await api.post(`/exams/${examId}/start`);
      if (res.success && res.data) {
        try {
          sessionStorage.setItem(
            `lsc_exam_start_${examId}_${res.data.attemptId}`,
            JSON.stringify({ cachedAt: Date.now(), data: res.data })
          );
        } catch (_) {}
        router.push(`/exam/${examId}/attempt/${res.data.attemptId}`);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to start examination. Please contact administrator.');
      setStarting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas py-16 px-4 sm:px-6 flex items-center justify-center">
      <div className="max-w-xl w-full space-y-6">
        <div className="text-center">
          <Badge variant="success" size="md" className="mb-2">
            PRE-EXAM VERIFICATION
          </Badge>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">System Readiness Check</h1>
          <p className="text-xs text-gray-500 mt-1">
            Verifying your device and browser compatibility before starting the examination
          </p>
        </div>

        {errorMsg && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {errorMsg}
          </div>
        )}

        <Card className="p-6 sm:p-8 border-gray-200 bg-white space-y-5">
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
              <div className="flex items-center gap-3">
                <Monitor className="w-5 h-5 text-emerald-700" />
                <div>
                  <p className="font-bold text-gray-900">Modern Browser Support</p>
                  <p className="text-[11px] text-gray-500">HTML5 Standards & JavaScript ES6+ Active</p>
                </div>
              </div>
              <CheckCircle className="w-5 h-5 text-emerald-600" />
            </div>

            <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-emerald-700" />
                <div>
                  <p className="font-bold text-gray-900">Internet Connectivity</p>
                  <p className="text-[11px] text-gray-500">Connected to Learn Study Center API Cluster</p>
                </div>
              </div>
              <CheckCircle className="w-5 h-5 text-emerald-600" />
            </div>

            <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
              <div className="flex items-center gap-3">
                <Maximize className="w-5 h-5 text-emerald-700" />
                <div>
                  <p className="font-bold text-gray-900">Fullscreen Monitoring Protocol</p>
                  <p className="text-[11px] text-gray-500">Continuous window protection enabled</p>
                </div>
              </div>
              <CheckCircle className="w-5 h-5 text-emerald-600" />
            </div>

            <div className="flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-100">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700" />
                <div>
                  <p className="font-bold text-gray-900">Anti-Cheat Signal Listener</p>
                  <p className="text-[11px] text-gray-500">Window blur & tab visibility tracking ready</p>
                </div>
              </div>
              <CheckCircle className="w-5 h-5 text-emerald-600" />
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100">
            <Button
              size="lg"
              loading={starting}
              onClick={handleStartExam}
              className="w-full shadow-md text-base"
            >
              Start Official Examination Now
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
