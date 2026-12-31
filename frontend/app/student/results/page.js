// ============================================================
// LSC ExamHub - Student Results & Detailed Review
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import FormattedQuestionText from '../../../components/ui/FormattedQuestionText';
import { ResultListSkeleton } from '../../../components/ui/Skeleton';
import {
  Award,
  CheckCircle,
  XCircle,
  HelpCircle,
  Clock,
  Eye,
  FileCheck,
} from 'lucide-react';

export default function StudentResultsPage() {
  const [results, setResults] = useState([]);
  const [pendingReviews, setPendingReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeResult, setActiveResult] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    async function loadResults() {
      try {
        const res = await api.get('/results');
        if (res.success && res.data) {
          setResults(res.data);
          setPendingReviews(Array.isArray(res.meta?.pendingReviews) ? res.meta.pendingReviews : []);
        }
      } catch (err) {
        console.error('Failed to load results:', err);
      } finally {
        setLoading(false);
      }
    }
    loadResults();
  }, []);

  const openResultDetail = async (resultId) => {
    setDetailLoading(true);
    try {
      const res = await api.get(`/results/${resultId}`);
      if (res.success && res.data) {
        setActiveResult(res.data);
      }
    } catch (err) {
      notify(err.message || 'Failed to load result breakdown.');
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Examination Results & Performance</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Official graded evaluations with question-level answer keys and faculty feedback
        </p>
      </div>

      {pendingReviews.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600" />
            <span>Submitted — Result & Marks Pending Review</span>
          </h2>
          {pendingReviews.map((pr) => (
            <Card key={pr.id} className="border-amber-200 bg-amber-50/50">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant="warning" size="sm">AWAITING CONTROLLER / TEACHER RELEASE</Badge>
                    <span className="text-xs text-gray-500 font-mono">{pr.exam?.examCode}</span>
                  </div>
                  <h3 className="text-sm font-bold text-gray-900">{pr.exam?.title}</h3>
                  <p className="text-xs text-gray-600">
                    Submitted on {new Date(pr.attempt?.submittedAt || pr.createdAt).toLocaleString()} • Marks are hidden until published by your Exam Controller or Teacher.
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {loading ? (
        <ResultListSkeleton count={3} />
      ) : results.length === 0 && pendingReviews.length === 0 ? (
        <Card className="text-center py-12 bg-white">
          <Award className="w-12 h-12 text-gray-300 mx-auto mb-2" />
          <p className="text-base font-bold text-gray-800">No Published Results Yet</p>
          <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
            Once you complete an examination and results are published by the controller or teacher, your score card and question breakdown will appear here.
          </p>
        </Card>
      ) : results.length === 0 ? null : (
        <div className="space-y-4">
          {results.map((r) => (
            <Card key={r.id} className="border-gray-200 bg-white">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={r.resultStatus} size="sm">
                      {r.resultStatus}
                    </Badge>
                    <span className="text-xs text-gray-400 font-mono">{r.exam.examCode}</span>
                  </div>
                  <h3 className="text-base font-bold text-gray-900">{r.exam.title}</h3>
                  <div className="flex items-center gap-4 text-xs text-gray-500 pt-1">
                    <span>
                      Score: <strong className="text-emerald-800 font-extrabold">{r.obtainedMarks}</strong> / {r.totalMarks}
                    </span>
                    <span>
                      Percentage: <strong className="text-gray-900">{Number(r.percentage).toFixed(1)}%</strong>
                    </span>
                    <span>Date: {new Date(r.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openResultDetail(r.id)}
                    loading={detailLoading}
                  >
                    <Eye className="w-3.5 h-3.5 mr-1" />
                    Review Answers
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Detailed Result Breakdown Modal */}
      {activeResult && (
        <Modal
          isOpen={!!activeResult}
          onClose={() => setActiveResult(null)}
          title={`Detailed Score Card: ${activeResult.summary.exam.title}`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-6">
            {/* Score Banner */}
            <div className="p-6 bg-gradient-to-r from-emerald-800 to-gray-900 text-white rounded-xl flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-emerald-300 font-semibold uppercase">Official Score Report</p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold">{activeResult.summary.obtainedMarks}</span>
                  <span className="text-sm text-emerald-200">/ {activeResult.summary.exam.totalMarks} Marks</span>
                </div>
                <p className="text-xs text-emerald-200 mt-1">
                  Percentage: {Number(activeResult.summary.percentage).toFixed(1)}% • Status: {activeResult.summary.resultStatus}
                </p>
              </div>

              <div className="flex gap-4 text-xs text-center">
                <div className="p-2.5 bg-white/10 rounded-lg">
                  <span className="block font-bold text-emerald-300 text-sm">{activeResult.summary.correctCount}</span>
                  <span className="text-[10px] text-gray-300 uppercase">Correct</span>
                </div>
                <div className="p-2.5 bg-white/10 rounded-lg">
                  <span className="block font-bold text-red-300 text-sm">{activeResult.summary.wrongCount}</span>
                  <span className="text-[10px] text-gray-300 uppercase">Wrong</span>
                </div>
                <div className="p-2.5 bg-white/10 rounded-lg">
                  <span className="block font-bold text-gray-300 text-sm">{activeResult.summary.unansweredCount}</span>
                  <span className="text-[10px] text-gray-300 uppercase">Blank</span>
                </div>
              </div>
            </div>

            {/* Question by Question Table */}
            <div>
              <h4 className="text-sm font-bold text-gray-900 mb-3">Question-by-Question Analysis</h4>

              <div className="space-y-4 max-h-[50vh] overflow-y-auto pr-1">
                {activeResult.breakdown.map((item, idx) => (
                  <div
                    key={idx}
                    className={`p-4 rounded-xl border text-xs space-y-2.5 ${
                      item.isCorrect
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : item.studentSelectedKey
                        ? 'bg-red-50/40 border-red-200'
                        : 'bg-gray-50 border-gray-200'
                    }`}
                  >
                    <div className="flex items-start justify-between font-semibold gap-3">
                      <div className="text-gray-900 font-bold flex-1">
                        <span className="text-emerald-800 mr-1.5 font-bold">Q{item.questionNumber}:</span>
                        <FormattedQuestionText text={item.questionText} className="inline-block font-normal" />
                      </div>
                      <span className={item.isCorrect ? 'text-emerald-700 font-bold' : 'text-red-600 font-bold'}>
                        {item.marksAwarded > 0 ? `+${item.marksAwarded}` : item.marksAwarded} Marks
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1 border-t border-gray-100">
                      <div>
                        <span className="text-gray-500">Your Answer: </span>
                        <strong className={item.isCorrect ? 'text-emerald-800' : 'text-red-700'}>
                          {item.studentSelectedKey ? `Option ${item.studentSelectedKey}` : 'Unanswered (Blank)'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-gray-500">Correct Answer: </span>
                        <strong className="text-emerald-800">
                          {item.correctOptionKey ? `Option ${item.correctOptionKey} - ${item.correctOptionText}` : 'Evaluated by Faculty'}
                        </strong>
                      </div>
                    </div>

                    {item.explanation && (
                      <div className="p-2.5 bg-white rounded-lg border border-gray-200/80 text-gray-600">
                        <span className="font-bold text-emerald-800">Explanation: </span>
                        {item.explanation}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <Button size="sm" onClick={() => setActiveResult(null)}>
                Close Review
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
