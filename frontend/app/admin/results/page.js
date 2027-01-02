// ============================================================
// LSC ExamHub - Admin Results & Subjective Grading
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import FormattedQuestionText from '../../../components/ui/FormattedQuestionText';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import { Award, Eye, EyeOff, CheckCircle, Edit3, Send, Trash2, Clock } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';

export default function AdminResultsPage() {
  const { user } = useAuth();
  const canDelete = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(user?.role);
  const canToggleVisibility = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER'].includes(user?.role);

  const [results, setResults] = useState([]);
  const [examsList, setExamsList] = useState([]);
  const [examFilter, setExamFilter] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [selectedResult, setSelectedResult] = useState(null);
  const [detailLoadingId, setDetailLoadingId] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [bulkVisibilityLoading, setBulkVisibilityLoading] = useState(false);
  const [publishAfterGrade, setPublishAfterGrade] = useState(true);
  const [gradingModal, setGradingModal] = useState({
    open: false,
    result: null,
    loadingDetail: false,
    subjectiveItems: [],
    selectedItemIndex: 0,
  });
  const [awardedMarks, setAwardedMarks] = useState('');
  const [feedback, setFeedback] = useState('');
  const [gradingLoading, setGradingLoading] = useState(false);

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [resultToDelete, setResultToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [selectedResultIds, setSelectedResultIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const loadResults = async () => {
    try {
      const [res, examsRes] = await Promise.all([
        api.get('/results?limit=500'),
        api.get('/exams').catch(() => ({ data: [] })),
      ]);
      if (res.success && res.data) {
        setResults(res.data);
      }
      if (examsRes?.success && Array.isArray(examsRes.data)) {
        setExamsList(examsRes.data);
      }
    } catch (err) {
      console.error('Failed to load results:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResults();
  }, []);

  const openGradingModal = async (resultRow) => {
    setGradingModal({
      open: true,
      result: resultRow,
      loadingDetail: true,
      subjectiveItems: [],
      selectedItemIndex: 0,
    });
    setAwardedMarks('');
    setFeedback('');
    setPublishAfterGrade(Boolean(resultRow?.isPublished || resultRow?.exam?.showImmediateResult !== false));

    try {
      const res = await api.get(`/results/${resultRow.id}`);
      const detail = res?.data;
      const eqs = detail?.exam?.examQuestions || [];
      const answers = detail?.attempt?.answers || [];
      const evals = detail?.attempt?.evaluations || [];
      const answerByQ = {};
      answers.forEach((a) => {
        answerByQ[a.questionId] = a;
      });
      const evalByQ = {};
      evals.forEach((ev) => {
        evalByQ[ev.questionId] = ev;
      });

      const items = eqs
        .filter((eq) => {
          const qt = (eq.question?.questionType || '').toUpperCase();
          return qt && !qt.startsWith('MCQ') && qt !== 'TRUE_FALSE';
        })
        .map((eq) => {
          const ans = answerByQ[eq.questionId] || null;
          const ev = evalByQ[eq.questionId] || null;
          return {
            questionId: eq.questionId,
            questionText: eq.question?.questionText || 'Subjective Question',
            maxMarks: Number(eq.marks || eq.question?.marks || 5),
            studentAnswerId: ans?.id || null,
            answerText: ans?.answerText || '',
            currentAwarded: ev?.awardedMarks ?? ans?.marksAwarded ?? '',
            currentFeedback: ev?.feedback || '',
          };
        });

      const firstGradable = items.findIndex((it) => it.studentAnswerId);
      const activeIdx = firstGradable >= 0 ? firstGradable : 0;
      const activeItem = items[activeIdx];

      setGradingModal({
        open: true,
        result: detail || resultRow,
        loadingDetail: false,
        subjectiveItems: items,
        selectedItemIndex: activeIdx,
      });
      if (activeItem) {
        setAwardedMarks(activeItem.currentAwarded !== '' ? String(activeItem.currentAwarded) : '');
        setFeedback(activeItem.currentFeedback || '');
      }
    } catch (err) {
      setGradingModal((prev) => ({ ...prev, loadingDetail: false }));
    }
  };

  const handleSelectSubjectiveItem = (idx) => {
    const item = gradingModal.subjectiveItems?.[idx];
    setGradingModal((prev) => ({ ...prev, selectedItemIndex: idx }));
    if (item) {
      setAwardedMarks(item.currentAwarded !== '' ? String(item.currentAwarded) : '');
      setFeedback(item.currentFeedback || '');
    }
  };

  const handleGradeSubjective = async (e) => {
    e.preventDefault();
    if (!gradingModal.result) return;
    const activeItem = gradingModal.subjectiveItems?.[gradingModal.selectedItemIndex];
    if (!activeItem || !activeItem.studentAnswerId) {
      notify('No submitted subjective student answer record found to grade.');
      return;
    }

    setGradingLoading(true);
    try {
      await api.post('/results/evaluate-subjective', {
        attemptId: gradingModal.result.attemptId,
        questionId: activeItem.questionId,
        studentAnswerId: activeItem.studentAnswerId,
        awardedMarks: parseFloat(awardedMarks),
        feedback,
        publishResult: publishAfterGrade,
      });

      notify(
        publishAfterGrade
          ? 'Subjective answer graded and marks released to student.'
          : 'Subjective answer graded. Marks remain hidden from student until you publish.'
      );
      setGradingModal({ open: false, result: null, loadingDetail: false, subjectiveItems: [], selectedItemIndex: 0 });
      loadResults();
    } catch (err) {
      notify(err.message || 'Grading submission failed.');
    } finally {
      setGradingLoading(false);
    }
  };

  const handleToggleVisibility = async (resultRow, nextPublished) => {
    setTogglingId(resultRow.id);
    try {
      const res = await api.patch(`/results/${resultRow.id}/visibility`, { isPublished: nextPublished });
      if (res.success) {
        notify(res.message || (nextPublished ? 'Marks shown to student.' : 'Marks hidden from student.'));
        setResults((prev) => prev.map((item) => (item.id === resultRow.id ? { ...item, isPublished: nextPublished } : item)));
        if (selectedResult?.summary?.id === resultRow.id) {
          setSelectedResult((prev) => (prev ? { ...prev, isPublished: nextPublished } : prev));
        }
      }
    } catch (err) {
      notify(err.message || 'Failed to update result visibility.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleExamBulkVisibility = async (nextPublished) => {
    if (!examFilter) return;
    setBulkVisibilityLoading(true);
    try {
      const res = await api.post(`/results/exam/${examFilter}/visibility`, { isPublished: nextPublished });
      if (res.success) {
        notify(res.message);
        loadResults();
      }
    } catch (err) {
      notify(err.message || 'Failed to update exam result visibility.');
    } finally {
      setBulkVisibilityLoading(false);
    }
  };

  const handleInspectResult = async (resultRow) => {
    setDetailLoadingId(resultRow.id);
    try {
      const res = await api.get(`/results/${resultRow.id}`);
      if (res.success && res.data) {
        setSelectedResult({ ...res.data, isPublished: resultRow.isPublished });
      }
    } catch (err) {
      notify(err.message || 'Failed to load candidate answer sheet.');
    } finally {
      setDetailLoadingId(null);
    }
  };

  const handleDeleteResultClick = (result) => {
    setResultToDelete(result);
    setDeleteModalOpen(true);
  };

  const handleConfirmDeleteResult = async ({ timeOption, scheduledAt, reason }) => {
    if (!resultToDelete) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete(`/results/${resultToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res.success) {
        setDeleteModalOpen(false);
        setResultToDelete(null);
        loadResults();
      } else {
        notify(res.message || 'Failed to delete result.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete result.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const examOptionsFromResults = [];
  const seenExIds = new Set();
  examsList.forEach((ex) => {
    if (!seenExIds.has(String(ex.id))) {
      seenExIds.add(String(ex.id));
      examOptionsFromResults.push({ id: ex.id, title: ex.title, examCode: ex.examCode });
    }
  });
  results.forEach((r) => {
    if (r.exam && !seenExIds.has(String(r.exam.id))) {
      seenExIds.add(String(r.exam.id));
      examOptionsFromResults.push(r.exam);
    }
  });

  const filteredResults = results.filter((r) => {
    if (examFilter && String(r.examId) !== String(examFilter)) return false;
    if (visibilityFilter === 'HIDDEN' && r.isPublished) return false;
    if (visibilityFilter === 'PUBLISHED' && !r.isPublished) return false;
    return true;
  });

  const resultIds = filteredResults.map((r) => r.id);

  const handleBulkDeleteResults = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedResultIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'results',
        ids: selectedResultIds,
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        notify(res.message || 'Selected results processed.');
        setBulkDeleteOpen(false);
        setSelectedResultIds([]);
        loadResults();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete selected results.');
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Examination Results &amp; Grading</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Review objective scores, check candidate answer sheets, evaluate subjective responses, and control whether students see marks
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto min-w-0">
          <select
            value={examFilter}
            onChange={(e) => setExamFilter(e.target.value)}
            aria-label="Filter results by examination"
            className="w-full sm:w-auto max-w-full sm:max-w-[280px] min-w-0 text-xs border border-gray-300 rounded-lg px-3 py-2 bg-white text-gray-800 truncate focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            <option value="">All Examinations</option>
            {examOptionsFromResults.map((ex) => (
              <option key={ex.id} value={String(ex.id)}>
                {ex.title} ({ex.examCode})
              </option>
            ))}
          </select>

          <div className="flex items-center bg-gray-100 p-1 rounded-lg border border-gray-200">
            {[
              { key: 'ALL', label: 'All' },
              { key: 'HIDDEN', label: 'Hidden' },
              { key: 'PUBLISHED', label: 'Visible' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setVisibilityFilter(tab.key)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  visibilityFilter === tab.key
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {canToggleVisibility && examFilter && filteredResults.length > 0 && (
            <>
              <Button
                size="sm"
                variant="success"
                loading={bulkVisibilityLoading}
                onClick={() => handleExamBulkVisibility(true)}
              >
                <Eye className="w-3.5 h-3.5 mr-1" />
                Show All Marks
              </Button>
              <Button
                size="sm"
                variant="outline"
                loading={bulkVisibilityLoading}
                onClick={() => handleExamBulkVisibility(false)}
              >
                <EyeOff className="w-3.5 h-3.5 mr-1" />
                Hide All Marks
              </Button>
            </>
          )}
        </div>
      </div>

      {canDelete && filteredResults.length > 0 && (
        <BulkActionBar
          totalCount={resultIds.length}
          selectedCount={selectedResultIds.filter((id) => resultIds.includes(id)).length}
          allSelected={resultIds.length > 0 && resultIds.every((id) => selectedResultIds.includes(id))}
          onToggleSelectAll={() => setSelectedResultIds((prev) => toggleAllInList(prev, resultIds))}
          onClearSelection={() => setSelectedResultIds([])}
          onDeleteSelected={() => setBulkDeleteOpen(true)}
          itemLabel="result"
          loading={bulkDeleting}
        />
      )}

      <Card className="p-0 border-gray-200 bg-white overflow-hidden">
        {/* Mobile Stacked Result Cards */}
        <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
          {filteredResults.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-gray-500">
              No matching examination results found.
            </div>
          ) : (
            filteredResults.map((r) => (
              <div
                key={r.id}
                className={`p-3.5 space-y-2.5 ${
                  selectedResultIds.includes(r.id) ? 'bg-red-50/40' : 'bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {canDelete && (
                      <input
                        type="checkbox"
                        checked={selectedResultIds.includes(r.id)}
                        onChange={() => setSelectedResultIds((prev) => toggleIdInList(prev, r.id))}
                        aria-label={`Select result ${r.id}`}
                        className="w-4 h-4 mt-1 rounded border-gray-300 text-red-600"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-gray-900 truncate">{r.student?.fullName}</p>
                      <p className="font-mono text-xs text-emerald-800 font-semibold">{r.student?.studentId}</p>
                    </div>
                  </div>
                  <Badge variant={r.resultStatus} size="sm">{r.resultStatus}</Badge>
                </div>

                <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 space-y-1 text-xs">
                  <p className="font-semibold text-gray-900 truncate">{r.exam?.title}</p>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-emerald-900">
                      {r.obtainedMarks} / {r.totalMarks} ({Number(r.percentage).toFixed(1)}%)
                    </span>
                    <span className={r.isPublished ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                      {r.isPublished ? 'Visible' : 'Hidden'}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    loading={detailLoadingId === r.id}
                    onClick={() => handleInspectResult(r)}
                  >
                    <Eye className="w-3.5 h-3.5 mr-1" /> Answers
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openGradingModal(r)}>
                    <Edit3 className="w-3.5 h-3.5 mr-1" /> Grade
                  </Button>
                  {canToggleVisibility && (
                    r.isPublished ? (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={togglingId === r.id}
                        onClick={() => handleToggleVisibility(r, false)}
                      >
                        <EyeOff className="w-3.5 h-3.5 mr-1 text-amber-700" /> Hide
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="success"
                        loading={togglingId === r.id}
                        onClick={() => handleToggleVisibility(r, true)}
                      >
                        <Send className="w-3.5 h-3.5 mr-1" /> Show
                      </Button>
                    )
                  )}
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDeleteResultClick(r)}
                      className="text-white ml-auto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                {canDelete && (
                  <th className="px-4 py-3 text-left w-10">
                    <input
                      type="checkbox"
                      checked={resultIds.length > 0 && resultIds.every((id) => selectedResultIds.includes(id))}
                      onChange={() => setSelectedResultIds((prev) => toggleAllInList(prev, resultIds))}
                      aria-label="Select all results"
                      className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                    />
                  </th>
                )}
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Student Name & ID
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Exam Title & Code
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Score & Marks
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Percentage
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Grading Status
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Student Visibility
                </th>
                <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {filteredResults.length === 0 ? (
                <tr>
                  <td colSpan={canDelete ? 8 : 7} className="px-5 py-8 text-center text-gray-500">
                    No matching examination results found.
                  </td>
                </tr>
              ) : (
                filteredResults.map((r) => (
                  <tr
                    key={r.id}
                    className={`hover:bg-gray-50/70 transition-colors ${
                      selectedResultIds.includes(r.id) ? 'bg-red-50/40' : ''
                    }`}
                  >
                    {canDelete && (
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={selectedResultIds.includes(r.id)}
                          onChange={() => setSelectedResultIds((prev) => toggleIdInList(prev, r.id))}
                          aria-label={`Select result ${r.id}`}
                          className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                      </td>
                    )}
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-bold text-gray-900">{r.student?.fullName}</p>
                      <span className="font-mono text-[11px] text-emerald-800 font-semibold">
                        {r.student?.studentId}
                      </span>
                      {r.student?.branch && (
                        <span className="block mt-0.5 text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded w-fit">
                          {r.student.branch.name}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-gray-900">{r.exam?.title}</p>
                      <span className="font-mono text-[11px] text-gray-400">{r.exam?.examCode}</span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-bold text-emerald-900">
                      {r.obtainedMarks} / {r.totalMarks}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-bold">
                      {Number(r.percentage).toFixed(1)}%
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge variant={r.resultStatus} size="sm">
                        {r.resultStatus}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {r.isPublished ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Eye className="w-3 h-3" />
                          Visible to Student
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          <EyeOff className="w-3 h-3" />
                          Hidden (Pending Release)
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-right space-x-2">
                      <Button
                        size="sm"
                        variant="outline"
                        loading={detailLoadingId === r.id}
                        onClick={() => handleInspectResult(r)}
                      >
                        <Eye className="w-3.5 h-3.5 mr-1" />
                        Check Answers
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openGradingModal(r)}
                      >
                        <Edit3 className="w-3.5 h-3.5 mr-1" />
                        Grade Subjective
                      </Button>
                      {canToggleVisibility && (
                        r.isPublished ? (
                          <Button
                            size="sm"
                            variant="outline"
                            loading={togglingId === r.id}
                            onClick={() => handleToggleVisibility(r, false)}
                            title="Hide marks from student"
                          >
                            <EyeOff className="w-3.5 h-3.5 mr-1 text-amber-700" />
                            Hide Marks
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="success"
                            loading={togglingId === r.id}
                            onClick={() => handleToggleVisibility(r, true)}
                            title="Allow student to view marks"
                          >
                            <Send className="w-3.5 h-3.5 mr-1" />
                            Show Marks
                          </Button>
                        )
                      )}
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleDeleteResultClick(r)}
                          className="text-white hover:bg-red-700"
                          title="Delete Result"
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1" />
                          Delete
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Subjective Evaluation Modal */}
      {gradingModal.open && (() => {
        const items = gradingModal.subjectiveItems || [];
        const activeItem = items[gradingModal.selectedItemIndex] || null;
        const maxMarksVal = activeItem?.maxMarks ?? 5;
        return (
          <Modal
            isOpen={gradingModal.open}
            onClose={() => setGradingModal({ open: false, result: null, loadingDetail: false, subjectiveItems: [], selectedItemIndex: 0 })}
            title="Manual Subjective Evaluation"
          >
            <form onSubmit={handleGradeSubjective} className="space-y-4 text-xs">
              <div className="p-3 bg-gray-50 rounded-lg space-y-1">
                <p>Candidate: <strong>{gradingModal.result?.student?.fullName}</strong> ({gradingModal.result?.student?.studentId})</p>
                <p>Exam: <strong>{gradingModal.result?.exam?.title}</strong></p>
              </div>

              {gradingModal.loadingDetail ? (
                <div className="p-6 text-center text-gray-500">Loading subjective question responses...</div>
              ) : !activeItem ? (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-amber-800">
                  No subjective questions found on this examination attempt.
                </div>
              ) : (
                <>
                  {items.length > 1 && (
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Select Subjective Question</label>
                      <select
                        value={gradingModal.selectedItemIndex}
                        onChange={(e) => handleSelectSubjectiveItem(Number(e.target.value))}
                        className="w-full p-2 border border-gray-300 rounded text-xs bg-white"
                      >
                        {items.map((it, idx) => (
                          <option key={it.questionId} value={idx}>
                            Q{idx + 1} (Max {it.maxMarks} marks){it.studentAnswerId ? '' : ' — Unanswered'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100 text-xs">
                    <span className="font-bold text-emerald-900 block mb-1">
                      Question: {activeItem.questionText}
                    </span>
                    <p className="text-gray-700 italic bg-white p-2.5 rounded border border-gray-200 whitespace-pre-wrap">
                      {activeItem.answerText ? activeItem.answerText : 'Candidate left this subjective question unanswered.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Max Question Marks</label>
                      <input
                        type="text"
                        disabled
                        value={Number(maxMarksVal).toFixed(2)}
                        className="w-full p-2 bg-gray-100 border border-gray-300 rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">Awarded Marks (0 - {maxMarksVal})</label>
                      <input
                        type="number"
                        step="0.5"
                        max={maxMarksVal}
                        min="0"
                        required
                        disabled={!activeItem.studentAnswerId}
                        value={awardedMarks}
                        onChange={(e) => setAwardedMarks(e.target.value)}
                        className="w-full p-2 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-emerald-600"
                      />
                    </div>
                  </div>
                </>
              )}

            <div>
              <label className="block font-bold text-gray-700 mb-1">Evaluator Feedback Comments:</label>
              <textarea
                rows={3}
                placeholder="Evaluation notes and remarks..."
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-lg bg-gray-50 border border-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={publishAfterGrade}
                onChange={(e) => setPublishAfterGrade(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span className="text-xs font-semibold text-gray-800">
                Show / release marks to student immediately after saving
              </span>
            </label>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setGradingModal({ open: false, result: null, loadingDetail: false, subjectiveItems: [], selectedItemIndex: 0 })
                }
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={gradingLoading}
                disabled={!activeItem || !activeItem.studentAnswerId}
              >
                Submit Grade & Recalculate
              </Button>
            </div>
          </form>
        </Modal>
        );
      })()}

      {/* Candidate Answer Sheet Review & Visibility Control Modal */}
      {selectedResult && (
        <Modal
          isOpen={!!selectedResult}
          onClose={() => setSelectedResult(null)}
          title={`Answer Sheet Review: ${selectedResult.summary?.student?.fullName || 'Candidate'}`}
          maxWidth="max-w-4xl"
        >
          <div className="space-y-5 text-xs">
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-bold text-gray-900 text-sm">{selectedResult.summary?.exam?.title}</p>
                <p className="text-gray-600">
                  Student: <span className="font-semibold text-gray-900">{selectedResult.summary?.student?.fullName}</span> ({selectedResult.summary?.student?.studentId})
                </p>
                <p className="font-bold text-emerald-800">
                  Calculated Score: {selectedResult.summary?.obtainedMarks} / {selectedResult.summary?.exam?.totalMarks} ({Number(selectedResult.summary?.percentage || 0).toFixed(1)}%) • {selectedResult.summary?.resultStatus}
                </p>
              </div>
              {canToggleVisibility && (
                <div className="flex items-center gap-2">
                  {selectedResult.isPublished ? (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={togglingId === selectedResult.summary?.id}
                      onClick={() => handleToggleVisibility({ id: selectedResult.summary?.id }, false)}
                    >
                      <EyeOff className="w-3.5 h-3.5 mr-1 text-amber-700" />
                      Hide Marks from Student
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="success"
                      loading={togglingId === selectedResult.summary?.id}
                      onClick={() => handleToggleVisibility({ id: selectedResult.summary?.id }, true)}
                    >
                      <Send className="w-3.5 h-3.5 mr-1" />
                      Approve &amp; Show Marks to Student
                    </Button>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
              {(selectedResult.breakdown || []).map((item, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl border space-y-2 ${
                    item.isCorrect
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : item.studentSelectedKey || item.studentAnswerText
                      ? 'bg-amber-50/40 border-amber-200'
                      : 'bg-gray-50 border-gray-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="font-semibold text-gray-900 flex-1">
                      <span className="text-emerald-800 font-bold mr-1.5">Q{item.questionNumber}:</span>
                      <FormattedQuestionText text={item.questionText} className="inline-block font-normal" />
                    </div>
                    <span className="font-bold text-gray-800 whitespace-nowrap">
                      {item.marksAwarded} / {item.marksAllocated} Marks
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1 border-t border-gray-100">
                    <div>
                      <span className="text-gray-500">Student Answer: </span>
                      <strong className="text-gray-900">
                        {item.studentSelectedKey
                          ? `Option ${item.studentSelectedKey}`
                          : item.studentAnswerText
                          ? item.studentAnswerText
                          : 'Unanswered'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-gray-500">Correct Answer: </span>
                      <strong className="text-emerald-800">
                        {item.correctOptionKey
                          ? `Option ${item.correctOptionKey} - ${item.correctOptionText}`
                          : 'Manual Subjective Evaluation'}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <Button size="sm" variant="outline" onClick={() => setSelectedResult(null)}>
                Close Review
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* BULK RESULT DELETION MODAL */}
      {bulkDeleteOpen && (
        <DeleteConfirmModal
          isOpen={bulkDeleteOpen}
          onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
          onConfirm={handleBulkDeleteResults}
          title={`Bulk Delete ${selectedResultIds.length} Result${selectedResultIds.length === 1 ? '' : 's'}`}
          itemName={`${selectedResultIds.length} selected examination result(s)`}
          itemType="results"
          warningText={`Deleting ${selectedResultIds.length} selected examination result(s) will remove these official grade records according to retention rules.`}
          loading={bulkDeleting}
        />
      )}

      {/* RESULT DELETION MODAL WITH TIME OPTION */}
      {deleteModalOpen && resultToDelete && (
        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          onClose={() => {
            setDeleteModalOpen(false);
            setResultToDelete(null);
          }}
          onConfirm={handleConfirmDeleteResult}
          title="Delete Examination Result"
          itemName={`${resultToDelete.student?.fullName || 'Student'} - ${resultToDelete.exam?.title || 'Exam'}`}
          itemType="result"
          warningText="Deleting this result will remove the official grade record according to institutional retention rules."
          loading={deleteLoading}
        />
      )}
    </div>
  );
}
