// ============================================================
// LSC ExamHub - Exam Submission Completed Confirmation
// ============================================================

'use client';

import React, { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import Card from '../../../../components/ui/Card';
import Badge from '../../../../components/ui/Badge';
import Button from '../../../../components/ui/Button';
import { CheckCircle, Award, ArrowRight, ShieldCheck, FileText } from 'lucide-react';

function ExamSubmittedContent() {
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason') || 'MANUAL';
  const autoSubmitted = searchParams.get('autoSubmitted') === 'true';
  const resultReleased = searchParams.get('resultReleased') !== 'false';

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exitFn = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen;
      Promise.resolve(exitFn?.call(document)).catch(() => {});
    }
  }, []);

  return (
    <div className="min-h-screen bg-canvas py-20 px-4 sm:px-6 flex items-center justify-center">
      <div className="max-w-md w-full">
        <Card className="border-emerald-200 p-8 text-center bg-white shadow-card space-y-6">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle className="w-10 h-10" />
          </div>

          <div>
            <Badge variant={resultReleased ? 'success' : 'warning'} size="md">
              {resultReleased ? 'EXAMINATION RECORD LOCKED' : 'SUBMISSION LOCKED • PENDING REVIEW'}
            </Badge>
            <h1 className="text-2xl font-bold text-gray-900 mt-2">
              {resultReleased ? 'Exam Submitted Successfully' : 'Exam Submitted — Pending Result Review'}
            </h1>
            <p className="text-xs text-gray-500 mt-1">
              {autoSubmitted || reason === 'TIME_EXPIRED'
                ? 'Your examination period expired and answers were automatically captured by the server.'
                : reason === 'SECURITY_VIOLATION'
                ? 'Your examination attempt was concluded according to institutional security threshold policy.'
                : 'Your responses have been authoritatively received and locked by the system.'}
            </p>
          </div>

          <div className="p-4 bg-gray-50 rounded-xl border border-gray-100 text-xs text-gray-600 text-left space-y-2">
            <div className="flex items-center gap-2 font-bold text-gray-900">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>{resultReleased ? 'Evaluation & Grading' : 'Result Visibility Policy'}</span>
            </div>
            <p>
              {resultReleased
                ? 'Objective multiple-choice questions have been scored against the official answer key. If your exam contains subjective questions, faculty evaluation is underway.'
                : 'Your examination answers have been saved securely. Marks and detailed score cards are hidden until checked and published by your Exam Controller or Teacher.'}
            </p>
          </div>

          <div className="space-y-2.5 pt-2">
            {resultReleased ? (
              <Link href="/student/results">
                <Button size="md" className="w-full shadow-sm">
                  <Award className="w-4 h-4 mr-2" />
                  View Official Score Card
                </Button>
              </Link>
            ) : (
              <Link href="/student/exams">
                <Button size="md" className="w-full shadow-sm">
                  <FileText className="w-4 h-4 mr-2" />
                  Return to Examinations
                </Button>
              </Link>
            )}
            <Link href="/student/dashboard">
              <Button variant="outline" size="sm" className="w-full">
                Return to Student Dashboard
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function ExamSubmittedPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas flex items-center justify-center text-xs text-gray-500">Loading confirmation...</div>}>
      <ExamSubmittedContent />
    </Suspense>
  );
}
