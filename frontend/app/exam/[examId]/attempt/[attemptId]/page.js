// ============================================================
// LSC ExamHub - Authoritative Online Examination Engine
// Real-time server timer, debounced autosave, anti-cheat detection, & question palette
// ============================================================

'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import notify from '../../../../../lib/notify';
import { useRouter, useParams } from 'next/navigation';
import Image from 'next/image';
import api from '../../../../../lib/api';
import Modal from '../../../../../components/ui/Modal';
import Button from '../../../../../components/ui/Button';
import Badge from '../../../../../components/ui/Badge';
import FormattedQuestionText from '../../../../../components/ui/FormattedQuestionText';
import {
  Clock,
  ShieldAlert,
  CheckCircle2,
  HelpCircle,
  AlertTriangle,
  Flag,
  ArrowLeft,
  ArrowRight,
  Maximize,
  Save,
  Send,
} from 'lucide-react';

export default function ExamAttemptPage() {
  const params = useParams();
  const router = useRouter();
  const { examId, attemptId } = params;

  // Session state
  const [exam, setExam] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState({}); // { [questionId]: { selectedOptionId, selectedOptionKey, answerText, isMarkedForReview } }
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [violations, setViolations] = useState(0);
  const [maxViolations, setMaxViolations] = useState(3);
  const [saveStatus, setSaveStatus] = useState('saved'); // 'saving' | 'saved' | 'error'
  const [loading, setLoading] = useState(true);

  // Modals
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showWarningModal, setShowWarningModal] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Per-question debounced autosave timers & pending payload tracking
  const autosaveTimersRef = useRef({});
  const pendingAnswersRef = useRef({});
  const isSubmittingRef = useRef(false);

  const exitFullscreenMode = useCallback(async () => {
    if (typeof document === 'undefined') return;
    const isFs =
      document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement;
    if (!isFs) return;
    const exitFn =
      document.exitFullscreen ||
      document.webkitExitFullscreen ||
      document.mozCancelFullScreen ||
      document.msExitFullscreen;
    try {
      await Promise.resolve(exitFn?.call(document));
    } catch (_) {}
  }, []);

  // 1. Initialize attempt session (reuse recent handoff from system-check to skip duplicate /start request)
  useEffect(() => {
    async function initSession() {
      try {
        let d = null;
        if (typeof window !== 'undefined') {
          try {
            const cacheKey = `lsc_exam_start_${examId}_${attemptId}`;
            const rawCache = sessionStorage.getItem(cacheKey);
            if (rawCache) {
              const parsed = JSON.parse(rawCache);
              sessionStorage.removeItem(cacheKey);
              if (parsed?.data && Date.now() - Number(parsed.cachedAt || 0) < 30000) {
                d = parsed.data;
              }
            }
          } catch (_) {}
        }

        if (!d) {
          const res = await api.post(`/exams/${examId}/start`);
          if (res.success && res.data) {
            d = res.data;
          }
        }

        if (d) {
          setExam(d.exam);
          setQuestions(d.questions);
          setRemainingSeconds(d.timing.serverRemainingSeconds);
          setMaxViolations(d.security?.maxViolations || 3);
          setViolations(d.currentViolations || 0);

          // Populate already answered questions
          const initialAnswers = {};
          d.questions.forEach((q) => {
            if (q.currentAnswer) {
              initialAnswers[q.id] = q.currentAnswer;
            }
          });
          setAnswers(initialAnswers);
        }
      } catch (err) {
        notify(err.message || 'Failed to initialize exam session.');
        router.push('/student/exams');
      } finally {
        setLoading(false);
      }
    }

    initSession();
  }, [examId, attemptId, router]);

  // 2. Authoritative Server Timer countdown tick (stable interval, no per-second teardown)
  useEffect(() => {
    if (loading) return undefined;

    const interval = setInterval(() => {
      setRemainingSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => clearInterval(interval);
  }, [loading]);

  // Flush pending autosaves and restore normal browser window mode on exit/unmount
  useEffect(() => {
    return () => {
      isSubmittingRef.current = true;
      Object.values(autosaveTimersRef.current).forEach((t) => clearTimeout(t));
      autosaveTimersRef.current = {};
      exitFullscreenMode();
    };
  }, [exitFullscreenMode]);

  // 3. Security Violation Listeners
  const reportViolation = useCallback(async (eventType, description) => {
    if (isSubmittingRef.current) return;

    try {
      const res = await api.post(`/attempts/${attemptId}/events`, {
        eventType,
        metadata: { description, timestamp: new Date().toISOString() },
      });

      if (res.data?.autoSubmitted) {
        isSubmittingRef.current = true;
        await exitFullscreenMode();
        notify('Examination automatically submitted due to security policy violations.');
        router.push(
          `/exam/${examId}/submitted?autoSubmitted=true&resultReleased=${res.data?.resultPublished === false ? 'false' : 'true'}`
        );
        return;
      }

      if (res.data?.violationCount) {
        setViolations(res.data.violationCount);
        setWarningMessage(
          `Security Alert: ${description} (Violation ${res.data.violationCount} of ${maxViolations}). Repeated violations will result in automatic submission.`
        );
        setShowWarningModal(true);
      }
    } catch (err) {
      console.error('Failed to log security event:', err);
    }
  }, [attemptId, examId, maxViolations, router]);

  useEffect(() => {
    if (loading) return;
    let unmounted = false;

    function handleVisibilityChange() {
      if (unmounted) return;
      if (document.hidden) {
        reportViolation('TAB_SWITCH', 'Browser tab changed or window minimized');
      }
    }

    function handleWindowBlur() {
      if (unmounted) return;
      reportViolation('WINDOW_BLUR', 'Examination window lost focus');
    }

    function handleFullscreenChange() {
      if (unmounted) return;
      if (!document.fullscreenElement && !isSubmittingRef.current) {
        reportViolation('FULLSCREEN_EXIT', 'Exited fullscreen examination mode');
      }
    }

    function handleContextMenu(e) {
      if (unmounted) return;
      e.preventDefault();
      reportViolation('RIGHT_CLICK', 'Context menu attempted');
    }

    function handleCopyPaste(e) {
      if (unmounted) return;
      e.preventDefault();
      reportViolation('COPY_PASTE_ATTEMPT', 'Copy/Paste attempted');
    }

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);

    return () => {
      unmounted = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
    };
  }, [loading, reportViolation]);

  // 4. Per-question Debounced Autosave Routine & Flush helper
  const saveSingleAnswerNow = useCallback(async (qId, answerData) => {
    const res = await api.post(`/attempts/${attemptId}/answers`, {
      questionId: qId,
      selectedOptionId: answerData.selectedOptionId,
      selectedOptionKey: answerData.selectedOptionKey,
      answerText: answerData.answerText,
      isMarkedForReview: answerData.isMarkedForReview,
    });
    return res;
  }, [attemptId]);

  const flushPendingAutosaves = useCallback(async () => {
    const pendingEntries = Object.entries(pendingAnswersRef.current);
    Object.values(autosaveTimersRef.current).forEach((t) => clearTimeout(t));
    autosaveTimersRef.current = {};
    pendingAnswersRef.current = {};
    if (pendingEntries.length === 0) return;
    await Promise.all(
      pendingEntries.map(([qId, data]) => saveSingleAnswerNow(parseInt(qId, 10), data).catch(() => null))
    );
  }, [saveSingleAnswerNow]);

  const triggerAutosave = (qId, answerData) => {
    setSaveStatus('saving');
    pendingAnswersRef.current[qId] = answerData;
    if (autosaveTimersRef.current[qId]) clearTimeout(autosaveTimersRef.current[qId]);

    autosaveTimersRef.current[qId] = setTimeout(async () => {
      delete autosaveTimersRef.current[qId];
      delete pendingAnswersRef.current[qId];
      try {
        const res = await saveSingleAnswerNow(qId, answerData);
        if (res.success && Object.keys(pendingAnswersRef.current).length === 0) {
          setSaveStatus('saved');
        }
      } catch (err) {
        if (err.code === 'EXAM_EXPIRED') {
          handleAutoSubmit('TIME_EXPIRED');
        } else {
          setSaveStatus('error');
        }
      }
    }, 600); // 600ms debounce per question
  };

  // Option select handler
  const handleSelectOption = (opt) => {
    const currentQ = questions[currentIndex];
    const newAnswer = {
      ...answers[currentQ.id],
      selectedOptionId: opt.id,
      selectedOptionKey: opt.optionKey,
    };

    setAnswers((prev) => ({ ...prev, [currentQ.id]: newAnswer }));
    triggerAutosave(currentQ.id, newAnswer);
  };

  // Subjective text handler
  const handleTextChange = (text) => {
    const currentQ = questions[currentIndex];
    const newAnswer = {
      ...answers[currentQ.id],
      answerText: text,
    };

    setAnswers((prev) => ({ ...prev, [currentQ.id]: newAnswer }));
    triggerAutosave(currentQ.id, newAnswer);
  };

  // Toggle Mark for Review
  const toggleMarkForReview = () => {
    const currentQ = questions[currentIndex];
    const isCurrentlyMarked = !!answers[currentQ.id]?.isMarkedForReview;
    const newAnswer = {
      ...answers[currentQ.id],
      isMarkedForReview: !isCurrentlyMarked,
    };

    setAnswers((prev) => ({ ...prev, [currentQ.id]: newAnswer }));
    triggerAutosave(currentQ.id, newAnswer);
  };

  // Clear current response
  const clearCurrentResponse = () => {
    const currentQ = questions[currentIndex];
    const newAnswer = {
      selectedOptionId: null,
      selectedOptionKey: null,
      answerText: '',
      isMarkedForReview: false,
    };

    setAnswers((prev) => ({ ...prev, [currentQ.id]: newAnswer }));
    triggerAutosave(currentQ.id, newAnswer);
  };

  // 5. Submission Handlers
  const handleManualSubmit = async () => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setSubmitting(true);

    try {
      await flushPendingAutosaves();
      const res = await api.post(`/attempts/${attemptId}/submit`);
      if (res.success) {
        await exitFullscreenMode();
        const releasedParam = res.data?.resultPublished === false ? '?resultReleased=false' : '';
        router.push(`/exam/${examId}/submitted${releasedParam}`);
      }
    } catch (err) {
      notify(err.message || 'Submission failed.');
      setSubmitting(false);
      isSubmittingRef.current = false;
    }
  };

  const handleAutoSubmit = useCallback(async (reason) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      await flushPendingAutosaves();
      const res = await api.post(`/attempts/${attemptId}/submit`);
      await exitFullscreenMode();
      const releasedParam = res?.data?.resultPublished === false ? '&resultReleased=false' : '';
      router.push(`/exam/${examId}/submitted?reason=${reason}${releasedParam}`);
    } catch (e) {
      await exitFullscreenMode();
      router.push(`/exam/${examId}/submitted?reason=${reason}`);
    }
  }, [attemptId, examId, exitFullscreenMode, flushPendingAutosaves, router]);

  useEffect(() => {
    if (!loading && remainingSeconds <= 0 && !isSubmittingRef.current) {
      handleAutoSubmit('TIME_EXPIRED');
    }
  }, [loading, remainingSeconds, handleAutoSubmit]);

  // Question summary calculation
  const totalQuestions = questions.length;
  let answeredCount = 0;
  let reviewCount = 0;

  questions.forEach((q) => {
    const ans = answers[q.id];
    if (ans?.selectedOptionId || (ans?.answerText && ans.answerText.trim().length > 0)) {
      answeredCount++;
    }
    if (ans?.isMarkedForReview) {
      reviewCount++;
    }
  });

  const unansweredCount = totalQuestions - answeredCount;

  // Format timer
  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Timer visual state: Normal (>10m), Warning (5-10m), Critical (<5m)
  const timerState = remainingSeconds < 300 ? 'critical' : remainingSeconds < 600 ? 'warning' : 'normal';

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-900 text-white">
        <div className="text-center space-y-3">
          <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-semibold">Initializing Authoritative Examination Session...</p>
        </div>
      </div>
    );
  }

  const currentQ = questions[currentIndex] || {};
  const currentAnswer = answers[currentQ.id] || {};

  return (
    <div className="min-h-[100dvh] lg:h-[100dvh] flex flex-col bg-gray-100 exam-secure-mode select-none">
      {/* 1. Exam Header */}
      <header className="min-h-16 h-auto py-2 bg-gray-950 text-white px-3 sm:px-6 flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-b border-gray-800 sticky top-0 z-30 shrink-0">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <div className="w-8 h-8 relative flex-shrink-0 bg-white rounded p-0.5">
            <Image src="/logo/logo.png" alt="LSC" width={32} height={32} className="object-contain" priority />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-bold text-xs sm:text-sm text-white truncate max-w-full sm:max-w-md">
              {exam?.title || 'Online Examination'}
            </h1>
            <span className="text-[10px] text-gray-400 font-mono block truncate">
              Violations: {violations}/{maxViolations}
            </span>
          </div>
        </div>

        {/* Center: Autosave status indicator */}
        <div className="hidden lg:flex items-center gap-2 text-xs font-mono shrink-0">
          {saveStatus === 'saving' && (
            <span className="text-amber-400 flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
              Saving...
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              Answers Synchronized
            </span>
          )}
          {saveStatus === 'error' && (
            <span className="text-red-400 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
              Reconnecting...
            </span>
          )}
        </div>

        {/* Right: Authoritative Timer & Submit Button */}
        <div className="flex items-center gap-2 sm:gap-4 shrink-0 ml-auto">
          <div
            className={`px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-xl font-mono text-xs sm:text-sm font-extrabold flex items-center gap-1.5 sm:gap-2 border transition-all ${
              timerState === 'critical'
                ? 'bg-red-950/80 border-red-500 text-red-400 animate-pulse'
                : timerState === 'warning'
                ? 'bg-amber-950/80 border-amber-500 text-amber-300'
                : 'bg-gray-900 border-gray-700 text-emerald-400'
            }`}
          >
            <Clock className="w-4 h-4" />
            <span>{formatTimer(remainingSeconds)}</span>
          </div>

          <Button
            size="sm"
            variant="danger"
            onClick={() => setShowSubmitModal(true)}
            className="shadow-sm font-bold"
          >
            Submit Exam
          </Button>
        </div>
      </header>

      {/* 2. Main Exam Arena */}
      <div className="flex-1 flex flex-col lg:flex-row lg:overflow-hidden">
        {/* Left / Center: Question Paper Surface */}
        <main className="flex-1 lg:overflow-y-auto p-3 sm:p-6 lg:p-8 flex flex-col justify-between">
          <div className="max-w-3xl xl:max-w-4xl w-full mx-auto space-y-6">
            {/* Question Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-200">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-base text-gray-900">
                  Question {currentIndex + 1} of {totalQuestions}
                </span>
                <Badge variant={currentQ.questionType === 'MCQ_SINGLE' ? 'success' : 'info'} size="sm">
                  {currentQ.questionType}
                </Badge>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <span className="text-emerald-800 font-bold">+{currentQ.marks} Marks</span>
                {currentQ.negativeMarks > 0 && (
                  <span className="text-red-600 font-bold">-{currentQ.negativeMarks} Neg</span>
                )}
              </div>
            </div>

            {/* Question Content */}
            <div className="bg-white rounded-2xl border border-gray-200/90 shadow-subtle p-6 sm:p-8 space-y-6">
              <FormattedQuestionText
                text={currentQ.questionText}
                className="text-base sm:text-lg font-medium text-gray-900 leading-relaxed"
              />

              {/* Optional Question Image */}
              {currentQ.questionImage && (
                <div className="rounded-xl border border-gray-200 p-2 bg-gray-50 max-w-md">
                  <Image
                    src={currentQ.questionImage}
                    alt="Question Diagram"
                    width={400}
                    height={250}
                    className="object-contain rounded-lg mx-auto"
                  />
                </div>
              )}

              {/* Options Surface for MCQs */}
              {currentQ.options && currentQ.options.length > 0 ? (
                <div className="space-y-3 pt-2">
                  {currentQ.options.map((opt, optIdx) => {
                    const isSelected = currentAnswer.selectedOptionId === opt.id;
                    const displayLabel = String.fromCharCode(65 + optIdx);
                    return (
                      <div
                        key={opt.id}
                        onClick={() => handleSelectOption(opt)}
                        className={`p-4 rounded-xl border-2 cursor-pointer transition-all flex items-center gap-4 ${
                          isSelected
                            ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                            : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        <span
                          className={`w-7 h-7 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-emerald-700 text-white shadow-xs'
                              : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {displayLabel}
                        </span>
                        <span className={`text-sm ${isSelected ? 'font-semibold text-emerald-950' : 'text-gray-800'}`}>
                          {opt.optionText}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Subjective Textarea */
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">
                    Type Your Detailed Answer:
                  </label>
                  <textarea
                    rows={8}
                    value={currentAnswer.answerText || ''}
                    onChange={(e) => handleTextChange(e.target.value)}
                    placeholder="Enter your subjective explanation here. Answers are autosaved automatically..."
                    className="w-full rounded-xl border border-gray-300 p-4 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                  <span className="text-[11px] text-gray-400 block text-right">
                    Characters: {currentAnswer.answerText?.length || 0}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Question Controls Bar */}
          <div className="max-w-3xl xl:max-w-4xl w-full mx-auto pt-6 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              >
                <ArrowLeft className="w-4 h-4 mr-1" />
                Previous
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={toggleMarkForReview}
                className={currentAnswer.isMarkedForReview ? 'bg-amber-50 border-amber-300 text-amber-800' : ''}
              >
                <Flag className="w-4 h-4 mr-1 text-amber-600" />
                {currentAnswer.isMarkedForReview ? 'Unmark Review' : 'Mark for Review'}
              </Button>

              <button
                type="button"
                onClick={clearCurrentResponse}
                className="text-xs text-gray-500 hover:text-gray-800 font-medium px-2 py-1.5"
              >
                Clear Selection
              </button>
            </div>

            <div>
              {currentIndex < totalQuestions - 1 ? (
                <Button
                  size="sm"
                  onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                >
                  Save & Next
                  <ArrowRight className="w-4 h-4 ml-1.5" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="success"
                  onClick={() => setShowSubmitModal(true)}
                >
                  <Send className="w-4 h-4 mr-1.5" />
                  Review & Submit
                </Button>
              )}
            </div>
          </div>
        </main>

        {/* Right: Question Palette Navigation Sidebar */}
        <aside className="w-full lg:w-80 xl:w-96 bg-white border-t lg:border-t-0 lg:border-l border-gray-200 p-4 sm:p-5 flex flex-col justify-between lg:overflow-y-auto shrink-0">
          <div>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
              Question Navigator Palette
            </h3>

            {/* Grid of question bubbles */}
            <div className="grid grid-cols-5 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-5 gap-2 sm:gap-2.5">
              {questions.map((q, idx) => {
                const ans = answers[q.id];
                const hasAnswer = ans?.selectedOptionId || (ans?.answerText && ans.answerText.trim().length > 0);
                const isMarked = ans?.isMarkedForReview;
                const isCurrent = currentIndex === idx;

                let btnStyle = 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50';

                if (isCurrent) {
                  btnStyle = 'ring-2 ring-blue-600 border-blue-600 bg-blue-50 text-blue-900 font-bold';
                } else if (isMarked) {
                  btnStyle = 'border-amber-400 bg-amber-50 text-amber-900 font-bold';
                } else if (hasAnswer) {
                  btnStyle = 'border-emerald-600 bg-emerald-600 text-white font-bold';
                }

                return (
                  <button
                    key={q.id}
                    onClick={() => setCurrentIndex(idx)}
                    className={`h-9 rounded-lg border text-xs flex items-center justify-center transition-all ${btnStyle}`}
                  >
                    {isMarked ? '★ ' : ''}
                    {String(idx + 1).padStart(2, '0')}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Palette Legend */}
          <div className="pt-6 border-t border-gray-100 text-xs space-y-2 text-gray-600">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-emerald-600"></span>
                <span>Answered:</span>
              </span>
              <strong className="text-emerald-800 font-bold">{answeredCount}</strong>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-white border border-gray-300"></span>
                <span>Unanswered:</span>
              </span>
              <strong className="text-gray-700 font-bold">{unansweredCount}</strong>
            </div>

            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-amber-100 border border-amber-400"></span>
                <span>Marked for Review:</span>
              </span>
              <strong className="text-amber-800 font-bold">{reviewCount}</strong>
            </div>
          </div>
        </aside>
      </div>

      {/* 3. Final Submission Confirmation Modal */}
      <Modal
        isOpen={showSubmitModal}
        onClose={() => setShowSubmitModal(false)}
        title="Submit Examination Assessment?"
      >
        <div className="space-y-4 text-xs">
          <p className="text-gray-600">
            Please review your exam attempt status before final authoritative grading:
          </p>

          <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
            <div>
              <span className="text-[10px] text-gray-400 uppercase font-bold block">Answered</span>
              <span className="text-xl font-extrabold text-emerald-700">{answeredCount}</span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 uppercase font-bold block">Unanswered</span>
              <span className="text-xl font-extrabold text-gray-700">{unansweredCount}</span>
            </div>
            <div>
              <span className="text-[10px] text-gray-400 uppercase font-bold block">For Review</span>
              <span className="text-xl font-extrabold text-amber-700">{reviewCount}</span>
            </div>
          </div>

          <p className="text-gray-500 italic">
            Once submitted, your examination attempt will be permanently locked and answers cannot be modified.
          </p>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
            <Button variant="outline" size="sm" onClick={() => setShowSubmitModal(false)}>
              Resume Exam
            </Button>
            <Button size="sm" variant="danger" loading={submitting} onClick={handleManualSubmit}>
              Confirm Final Submission
            </Button>
          </div>
        </div>
      </Modal>

      {/* 4. Anti-Cheat Security Violation Warning Modal */}
      <Modal
        isOpen={showWarningModal}
        onClose={() => setShowWarningModal(false)}
        title="⚠️ Examination Security Warning"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3.5 bg-red-50 rounded-xl border border-red-200 text-red-800">
            <p className="font-bold">{warningMessage}</p>
          </div>
          <p className="text-gray-600">
            The examination system requires uninterrupted fullscreen focus. Do not switch tabs, minimize windows, or interact with other applications.
          </p>
          <div className="flex justify-end pt-2">
            <Button size="sm" onClick={() => setShowWarningModal(false)}>
              Return to Fullscreen Exam
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
