// ============================================================
// LSC ExamHub - Question Bank Management
// Categorized by Class, Course, and Topic with Role-Based Deletions
// Admin Direct Delete & Teacher/Controller Deletion Request Workflow
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import notify from '../../../lib/notify';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import useDebounce from '../../../lib/useDebounce';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import FormattedQuestionText from '../../../components/ui/FormattedQuestionText';
import TopicSubjectDropdown from '../../../components/ui/TopicSubjectDropdown';
import { autoArrangeQuestions } from '../../../lib/bookAutoArranger';

const QuestionRichEditor = dynamic(() => import('../../../components/ui/QuestionRichEditor'), {
  ssr: false,
  loading: () => <div className="h-36 w-full rounded-xl bg-gray-100 animate-pulse border border-gray-200" />,
});
const BulkUploadPanel = dynamic(() => import('../../../components/ui/BulkUploadPanel'), {
  ssr: false,
  loading: () => <div className="h-44 w-full rounded-xl bg-gray-100 animate-pulse border border-gray-200" />,
});
import {
  HelpCircle,
  Plus,
  Search,
  Upload,
  CheckCircle,
  Layers,
  BookOpen,
  GraduationCap,
  Bookmark,
  Filter,
  Trash2,
  Send,
  Inbox,
  AlertTriangle,
  XCircle,
  Clock,
  Check,
  UserCheck,
  BookMarked,
  Library,
  Download,
  FileSpreadsheet,
} from 'lucide-react';

const DEFAULT_CLASS_OPTIONS = [
  { value: 'ALL', label: 'All Classes' },
  { value: 'Class 1', label: 'Class 1' },
  { value: 'Class 2', label: 'Class 2' },
  { value: 'Class 3', label: 'Class 3' },
  { value: 'Class 4', label: 'Class 4' },
  { value: 'Class 5', label: 'Class 5' },
  { value: 'Class 6', label: 'Class 6' },
  { value: 'Class 7', label: 'Class 7' },
  { value: 'Class 8', label: 'Class 8' },
  { value: 'Class 9', label: 'Class 9' },
  { value: 'Class 10', label: 'Class 10' },
  { value: 'Class 11', label: 'Class 11' },
  { value: 'Class 12', label: 'Class 12' },
  { value: 'Undergraduate', label: 'Undergraduate' },
  { value: 'Competitive', label: 'Competitive' },
];

export default function AdminQuestionsPage() {
  const { user } = useAuth();
  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const isStaff = ['TEACHER', 'EXAM_CONTROLLER'].includes(user?.role);

  const [questions, setQuestions] = useState([]);
  const [courses, setCourses] = useState([]);
  const [availableClasses, setAvailableClasses] = useState(DEFAULT_CLASS_OPTIONS);
  const [curriculumSubjects, setCurriculumSubjects] = useState([]);
  const [activeTab, setActiveTab] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [selectedPartFilter, setSelectedPartFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Deletion & Revision Request States
  const [deletionRequests, setDeletionRequests] = useState([]);
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [requestTarget, setRequestTarget] = useState(null);
  const [requestType, setRequestType] = useState('DELETE'); // 'DELETE' or 'EDIT'
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState(null);
  const [deletingDirect, setDeletingDirect] = useState(false);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [rejectingRequestId, setRejectingRequestId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [requestFilterStatus, setRequestFilterStatus] = useState('ALL');
  const [approveReqTargetId, setApproveReqTargetId] = useState(null);
  const [approvingReq, setApprovingReq] = useState(false);

  const [form, setForm] = useState({
    questionType: 'MCQ_SINGLE',
    questionText: '',
    classLevel: 'Class 5',
    courseId: '',
    topic: 'History',
    marks: '1',
    negativeMarks: '0.25',
    difficulty: 'MEDIUM',
    explanation: '',
    options: [
      { optionKey: 'A', optionText: '', isCorrect: true },
      { optionKey: 'B', optionText: '', isCorrect: false },
      { optionKey: 'C', optionText: '', isCorrect: false },
      { optionKey: 'D', optionText: '', isCorrect: false },
    ],
  });

  const [importJson, setImportJson] = useState('');
  const [importMode, setImportMode] = useState('CSV'); // 'CSV' | 'JSON'
  const [importCsvText, setImportCsvText] = useState('');
  const [importCsvFile, setImportCsvFile] = useState(null);
  const [importDefaults, setImportDefaults] = useState({
    courseId: '',
    classLevel: '',
    topic: '',
  });
  const [importingBulk, setImportingBulk] = useState(false);

  const loadData = async () => {
    try {
      const [qRes, cRes, rRes, curClsRes, curSubRes] = await Promise.all([
        api.get('/questions'),
        api.get('/courses').catch(() => ({ data: [] })),
        api.get('/deletion-requests?contentType=QUESTION').catch(() => ({ data: [] })),
        api.get('/curriculum/classes').catch(() => ({ data: [] })),
        api.get('/curriculum/subjects').catch(() => ({ data: [] })),
      ]);
      if (qRes.success && qRes.data) {
        setQuestions(qRes.data);
      }
      if (cRes.success && cRes.data) {
        setCourses(cRes.data);
        if (cRes.data.length > 0 && !form.courseId) {
          setForm(prev => ({ ...prev, courseId: String(cRes.data[0].id) }));
        }
      }
      if (rRes.success && rRes.data) {
        setDeletionRequests(rRes.data);
      }
      if (curClsRes.success && Array.isArray(curClsRes.data) && curClsRes.data.length > 0) {
        const dynamicClasses = [
          { value: 'ALL', label: 'All Classes' },
          ...curClsRes.data.map(c => ({ value: c.name, label: c.name })),
        ];
        setAvailableClasses(dynamicClasses);
      }
      if (curSubRes.success && Array.isArray(curSubRes.data)) {
        setCurriculumSubjects(curSubRes.data);
      }
    } catch (err) {
      console.error('Failed to load questions:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadRequestsOnly = async () => {
    try {
      const res = await api.get('/deletion-requests?contentType=QUESTION');
      if (res.success && res.data) {
        setDeletionRequests(res.data);
      }
    } catch (err) {
      console.error('Failed to reload requests:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOptionChange = (idx, text) => {
    const newOptions = [...form.options];
    newOptions[idx].optionText = text;
    setForm({ ...form, options: newOptions });
  };

  const handleCorrectOptionSelect = (idx) => {
    const newOptions = form.options.map((opt, i) => ({
      ...opt,
      isCorrect: i === idx,
    }));
    setForm({ ...form, options: newOptions });
  };

  const handleCreateQuestion = async (e) => {
    e.preventDefault();
    setCreating(true);

    try {
      const isSubjective = ['SHORT_ANSWER', 'LONG_ANSWER'].includes(form.questionType);
      const payload = {
        ...form,
        courseId: form.courseId ? parseInt(form.courseId, 10) : null,
        options: isSubjective ? [] : form.options,
      };

      const res = await api.post('/questions', payload);
      if (res.success) {
        setShowCreateModal(false);
        setForm({
          questionType: 'MCQ_SINGLE',
          questionText: '',
          classLevel: 'Class 5',
          courseId: courses.length > 0 ? String(courses[0].id) : '',
          topic: 'History',
          marks: '1',
          negativeMarks: '0.25',
          difficulty: 'MEDIUM',
          explanation: '',
          options: [
            { optionKey: 'A', optionText: '', isCorrect: true },
            { optionKey: 'B', optionText: '', isCorrect: false },
            { optionKey: 'C', optionText: '', isCorrect: false },
            { optionKey: 'D', optionText: '', isCorrect: false },
          ],
        });
        loadData();
      }
    } catch (err) {
      notify(err.message || 'Failed to create question.');
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadSampleQuestionsCsv = () => {
    const sample = [
      'questionText,questionType,classLevel,topic,courseCode,marks,negativeMarks,difficulty,optionA,optionB,optionC,optionD,correctAnswer,explanation',
      '"Who was the Mughal emperor during the First Battle of Panipat?",MCQ_SINGLE,Class 10,History,,1,0.25,MEDIUM,Babur,Akbar,Humayun,Shah Jahan,A,"Babur defeated Ibrahim Lodi in 1526."',
      '"The Earth revolves around the Sun.",TRUE_FALSE,Class 6,Science,,1,0,EASY,True,False,,,A,"Heliocentric model of the solar system."',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'questions_bulk_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    setImportingBulk(true);
    try {
      let res;
      if (importMode === 'CSV') {
        if (!importCsvFile && !importCsvText.trim()) {
          notify('Please upload a CSV file or paste CSV rows.');
          setImportingBulk(false);
          return;
        }
        if (importCsvFile) {
          const fd = new FormData();
          fd.append('csvFile', importCsvFile);
          if (importDefaults.courseId) fd.append('courseId', importDefaults.courseId);
          if (importDefaults.classLevel) fd.append('classLevel', importDefaults.classLevel);
          if (importDefaults.topic) fd.append('topic', importDefaults.topic);
          res = await api.post('/questions/import', fd);
        } else {
          res = await api.post('/questions/import', {
            csvText: importCsvText,
            courseId: importDefaults.courseId || null,
            classLevel: importDefaults.classLevel || null,
            topic: importDefaults.topic || null,
          });
        }
      } else {
        const parsed = JSON.parse(importJson);
        res = await api.post('/questions/import', {
          questions: parsed,
          courseId: importDefaults.courseId || null,
          classLevel: importDefaults.classLevel || null,
          topic: importDefaults.topic || null,
        });
      }

      if (res.success) {
        notify(res.message || 'Questions imported successfully!');
        setShowImportModal(false);
        setImportJson('');
        setImportCsvText('');
        setImportCsvFile(null);
        loadData();
      }
    } catch (err) {
      notify('Bulk import failed: ' + err.message);
    } finally {
      setImportingBulk(false);
    }
  };

  // Direct Delete by Super Admin / Admin
  const handleExecuteDirectDelete = async ({ timeOption, scheduledAt, reason }) => {
    if (!confirmDeleteTarget) return;
    setDeletingDirect(true);

    try {
      const res = await api.delete(`/questions/${confirmDeleteTarget.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res.success) {
        setConfirmDeleteTarget(null);
        loadData();
      } else {
        notify(res.message || 'Failed to delete question.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete question.');
    } finally {
      setDeletingDirect(false);
    }
  };

  const handleBulkDeleteQuestions = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedQuestionIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'questions',
        ids: selectedQuestionIds,
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        notify(res.message || 'Selected questions processed.');
        setBulkDeleteOpen(false);
        setSelectedQuestionIds([]);
        loadData();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete selected questions.');
    } finally {
      setBulkDeleting(false);
    }
  };

  // Submit Deletion or Revision Request by Teacher / Exam Controller
  const handleSubmitDeletionRequest = async (e) => {
    e.preventDefault();
    if (!requestTarget || !requestReason.trim()) return;
    setSubmittingRequest(true);

    try {
      const prefix = requestType === 'EDIT' ? '[EDIT REVISION REQUEST]: ' : '';
      const res = await api.post('/deletion-requests', {
        contentType: 'QUESTION',
        contentId: requestTarget.id,
        reason: `${prefix}${requestReason.trim()}`,
      });
      if (res.success) {
        notify(
          requestType === 'EDIT'
            ? 'Question revision request submitted to administration for review.'
            : 'Deletion request submitted to administration successfully.'
        );
        setRequestTarget(null);
        setRequestReason('');
        loadRequestsOnly();
      }
    } catch (err) {
      notify(err.message || 'Failed to submit request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  // Admin Approve Request
  const handleApproveRequest = (reqId) => {
    setApproveReqTargetId(reqId);
  };

  const handleConfirmApproveRequest = async () => {
    if (!approveReqTargetId) return;
    setApprovingReq(true);
    try {
      const res = await api.post(`/deletion-requests/${approveReqTargetId}/approve`, {
        reviewNotes: 'Approved and deleted by Administrator.',
      });
      if (res?.success) {
        setApproveReqTargetId(null);
        await loadData();
      }
    } catch (err) {
      notify(err.message || 'Failed to approve request.');
    } finally {
      setApprovingReq(false);
    }
  };

  // Admin Reject Request
  const handleRejectRequest = async () => {
    if (!rejectingRequestId) return;
    try {
      const res = await api.post(`/deletion-requests/${rejectingRequestId}/reject`, {
        rejectionReason: rejectionReason.trim() || 'Does not meet deletion criteria.',
      });
      if (res.success) {
        setRejectingRequestId(null);
        setRejectionReason('');
        loadRequestsOnly();
      }
    } catch (err) {
      notify(err.message || 'Failed to reject request.');
    }
  };

  // Distinct topics merged from curriculum subjects and existing questions
  const availableTopics = Array.from(
    new Set([
      ...curriculumSubjects.map(s => s.name),
      ...questions.map(q => q.topic),
    ].filter(Boolean))
  );

  const handleSubjectAdded = (newSubj) => {
    if (!newSubj) return;
    setCurriculumSubjects(prev => (
      prev.some(s => String(s.id) === String(newSubj.id) || s.name.toLowerCase() === newSubj.name.toLowerCase())
        ? prev
        : [...prev, newSubj]
    ));
  };

  const pendingRequestsCount = deletionRequests.filter(r => r.status === 'PENDING').length;
  const debouncedSearchTerm = useDebounce(searchTerm, 250);

  const filteredQuestions = questions.filter((q) => {
    if (activeTab !== 'ALL' && q.questionType !== activeTab) return false;
    if (classFilter !== 'ALL' && q.classLevel !== classFilter) return false;
    if (courseFilter !== 'ALL' && String(q.courseId) !== String(courseFilter)) return false;
    if (topicFilter !== 'ALL' && q.topic !== topicFilter) return false;
    if (debouncedSearchTerm && !q.questionText.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) && !q.topic?.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) return false;
    return true;
  });

  const arranged = useMemo(() => {
    return autoArrangeQuestions(filteredQuestions);
  }, [filteredQuestions]);

  const displayBooks = useMemo(() => {
    let result = arranged.books;
    if (selectedPartFilter !== 'ALL') {
      result = result
        .map((b) => ({
          ...b,
          parts: b.parts.filter((p) => String(p.partNumber) === String(selectedPartFilter)),
        }))
        .filter((b) => b.parts.length > 0);
    }
    return result;
  }, [arranged, selectedPartFilter]);

  const availablePartNumbers = useMemo(() => {
    const set = new Set();
    arranged.books.forEach((b) => {
      b.parts.forEach((p) => set.add(p.partNumber));
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [arranged]);

  const filteredRequests = deletionRequests.filter((r) => {
    if (requestFilterStatus !== 'ALL' && r.status !== requestFilterStatus) return false;
    return true;
  });

  const pendingDeletionMap = useMemo(() => {
    const map = new Map();
    deletionRequests
      .filter((r) => r.status === 'PENDING')
      .forEach((r) => {
        map.set(r.contentId, r);
      });
    return map;
  }, [deletionRequests]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Question Bank Management</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Categorize and serve examination questions filtered by enrolled <strong>Class</strong>, <strong>Course</strong>, and <strong>Topic</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Deletion Requests Review Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowRequestsModal(true)}
            className="relative border-amber-300 text-amber-900 hover:bg-amber-50"
          >
            <Inbox className="w-4 h-4 mr-1.5 text-amber-700" />
            <span>{isAdmin ? 'Deletion Requests' : 'My Requests'}</span>
            {pendingRequestsCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-extrabold animate-pulse">
                {pendingRequestsCount}
              </span>
            )}
          </Button>

          <Button variant="outline" size="sm" onClick={() => setShowImportModal(true)}>
            <Upload className="w-4 h-4 mr-1.5" />
            Bulk Upload Excel / CSV
            <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
              {questions.length}
            </span>
          </Button>
          <Button size="sm" onClick={() => setShowCreateModal(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            Create Question
          </Button>
        </div>
      </div>

      {/* Categorization & Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Question Type Tabs */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-gray-50 p-1.5 rounded-xl border border-gray-200 text-xs overflow-x-auto">
            {[
              { label: 'All Types', value: 'ALL' },
              { label: 'MCQ Single', value: 'MCQ_SINGLE' },
              { label: 'True / False', value: 'TRUE_FALSE' },
              { label: 'Subjective', value: 'SHORT_ANSWER' },
            ].map((tab) => (
              <button
                key={tab.value}
                onClick={() => setActiveTab(tab.value)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg font-medium whitespace-nowrap tab-btn-smooth transition-all ${
                  activeTab === tab.value
                    ? 'bg-emerald-700 text-white font-bold shadow-xs'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search bar */}
          <div className="relative max-w-sm w-full">
            <input
              type="text"
              placeholder="Search question text or topic..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
            />
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          </div>
        </div>

        {/* Dynamic Categorization Selectors: Class, Course, Topic */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-gray-100 text-xs">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full py-1.5 px-2.5 border border-gray-300 rounded-lg bg-white text-xs font-medium focus:ring-1 focus:ring-emerald-600"
            >
              {availableClasses.map(c => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="w-full py-1.5 px-2.5 border border-gray-300 rounded-lg bg-white text-xs font-medium focus:ring-1 focus:ring-emerald-600"
            >
              <option value="ALL">All Courses & Programs</option>
              {courses.map(c => (
                <option key={c.id} value={String(c.id)}>{c.name} ({c.code})</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="w-full py-1.5 px-2.5 border border-gray-300 rounded-lg bg-white text-xs font-medium focus:ring-1 focus:ring-emerald-600"
            >
              <option value="ALL">All Topics & Chapters</option>
              {availableTopics.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Active Count Banner */}
      <div className="flex items-center justify-between text-xs text-gray-500 px-1">
        <span>
          Showing <strong className="text-gray-900">{filteredQuestions.length}</strong> questions
          {classFilter !== 'ALL' && <span> for <strong>{classFilter}</strong></span>}
          {topicFilter !== 'ALL' && <span> in Topic: <strong>{topicFilter}</strong></span>}
        </span>
        {(classFilter !== 'ALL' || courseFilter !== 'ALL' || topicFilter !== 'ALL' || searchTerm) && (
          <button
            onClick={() => {
              setClassFilter('ALL');
              setCourseFilter('ALL');
              setTopicFilter('ALL');
              setSearchTerm('');
            }}
            className="text-emerald-700 hover:underline font-semibold"
          >
            Reset Filters
          </button>
        )}
      </div>

      {/* Part Navigation Tabs */}
      {availablePartNumbers.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Book Parts:</span>
          <button
            type="button"
            onClick={() => setSelectedPartFilter('ALL')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all ${
              selectedPartFilter === 'ALL'
                ? 'bg-emerald-700 text-white font-bold shadow-xs'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            All Parts ({arranged.totalParts})
          </button>
          {availablePartNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setSelectedPartFilter(String(num))}
              className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
                String(selectedPartFilter) === String(num)
                  ? 'bg-emerald-700 text-white font-bold shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Part {num}
            </button>
          ))}
        </div>
      )}

      {/* Auto-Arranged Question Books & Parts in Card Format */}
      {displayBooks.length === 0 ? (
        <Card className="p-8 text-center text-gray-500 bg-white border-gray-200">
          <HelpCircle className="w-8 h-8 text-gray-400 mx-auto mb-2 opacity-50" />
          <p className="font-semibold text-gray-800">No questions found matching the selected criteria.</p>
          <p className="text-xs text-gray-500 mt-1">Try switching Class, Course, Topic, or Part selections.</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {isAdmin && (() => {
            const visibleIds = displayBooks.flatMap((b) =>
              b.parts.flatMap((p) => p.items.map((q) => q.id))
            );
            if (visibleIds.length === 0) return null;
            return (
              <BulkActionBar
                totalCount={visibleIds.length}
                selectedCount={selectedQuestionIds.filter((id) => visibleIds.includes(id)).length}
                allSelected={
                  visibleIds.length > 0 && visibleIds.every((id) => selectedQuestionIds.includes(id))
                }
                onToggleSelectAll={() =>
                  setSelectedQuestionIds((prev) => toggleAllInList(prev, visibleIds))
                }
                onClearSelection={() => setSelectedQuestionIds([])}
                onDeleteSelected={() => setBulkDeleteOpen(true)}
                itemLabel="question"
                loading={bulkDeleting}
              />
            );
          })()}
          <div className="space-y-8">
          {displayBooks.map((book) => (
            <div key={book.bookId} className="space-y-6">
              {/* Question Book Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b-2 border-emerald-700/20">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-emerald-800 text-white flex items-center justify-center font-extrabold text-xs shadow-xs">
                    {book.bookCode.slice(0, 3)}
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold text-gray-900 tracking-tight">
                      {book.bookTitle}
                    </h2>
                    <span className="text-[11px] text-gray-500">
                      Curriculum Question Bank • {book.parts.length} Sequential Part(s)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="purple" size="sm">
                    {book.classLevel}
                  </Badge>
                  <span className="text-xs text-emerald-800 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    {book.totalItems} Questions
                  </span>
                </div>
              </div>

              {/* Arranged Parts for this Book */}
              <div className="space-y-6">
                {book.parts.map((part) => (
                  <Card
                    key={part.partId}
                    className={`border-2 ${part.theme.accentBorder} bg-white shadow-xs overflow-hidden transition-all`}
                  >
                    {/* Part Card Header */}
                    <div
                      className={`p-4 sm:p-5 bg-gradient-to-r ${part.theme.gradient} border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[11px] font-extrabold px-2.5 py-0.5 rounded border ${part.theme.badgeBg} ${part.theme.badgeText} ${part.theme.badgeBorder}`}
                          >
                            {part.partBadge}
                          </span>
                          <span className="text-[11px] text-gray-500 font-semibold">
                            Chapter Question Booklet Part
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-gray-900">{part.partTitle}</h3>
                        {part.topic && (
                          <div className="flex items-center gap-1.5 text-xs text-gray-600 pt-0.5">
                            <Bookmark className={`w-3.5 h-3.5 ${part.theme.iconColor}`} />
                            <span className="font-medium">Chapter Focus: {part.topic}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-xs font-bold text-gray-700 bg-white px-3 py-1 rounded-lg border border-gray-200 shadow-2xs">
                          {part.itemCount} Questions • {part.totalMarks} Marks
                        </span>
                      </div>
                    </div>

                    {/* Part Card Body: Nested Question Cards */}
                    <div className="p-4 sm:p-6 bg-gray-50/50 space-y-4">
                      {part.items.map((q, qIdx) => {
                        const isQSelected = selectedQuestionIds.includes(q.id);
                        return (
                        <Card
                          key={q.id}
                          className={`p-5 border-gray-200 bg-white space-y-3 shadow-xs transition-all ${
                            isQSelected ? 'ring-2 ring-red-400 border-red-300' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              {isAdmin && (
                                <input
                                  type="checkbox"
                                  checked={isQSelected}
                                  onChange={() =>
                                    setSelectedQuestionIds((prev) => toggleIdInList(prev, q.id))
                                  }
                                  aria-label={`Select question ${q.questionCode}`}
                                  className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                                />
                              )}
                              <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                {q.questionCode}
                              </span>
                              <span className="text-[11px] text-gray-400 font-medium">
                                Question #{qIdx + 1} in {part.partBadge}
                              </span>
                              <Badge variant={q.questionType === 'MCQ_SINGLE' ? 'success' : q.questionType === 'TRUE_FALSE' ? 'warning' : 'info'} size="sm">
                                {q.questionType}
                              </Badge>
                              {q.classLevel && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                  <GraduationCap className="w-3 h-3" />
                                  {q.classLevel}
                                </span>
                              )}
                              {pendingDeletionMap.has(q.id) && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse">
                                  <Clock className="w-3 h-3 text-amber-700" />
                                  <span>Deletion Pending Review</span>
                                </span>
                              )}
                              <span className="text-[11px] text-gray-400">Version #{q.version}</span>
                            </div>

                            <div className="flex items-center gap-3 text-xs">
                              <span className="text-emerald-700 font-bold">+{q.marks} Marks</span>
                              {q.negativeMarks > 0 && <span className="text-red-600 font-bold">-{q.negativeMarks} Neg</span>}
                              <Badge variant="default" size="sm">{q.difficulty}</Badge>
                            </div>
                          </div>

                          <FormattedQuestionText text={q.questionText} className="text-sm font-semibold text-gray-900" />

                          {q.options && q.options.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                              {q.options.map((opt) => (
                                <div
                                  key={opt.id || opt.optionKey}
                                  className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${
                                    opt.isCorrect
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-semibold'
                                      : 'bg-gray-50 border-gray-200 text-gray-700'
                                  }`}
                                >
                                  <span className={`w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] ${
                                    opt.isCorrect ? 'bg-emerald-700 text-white' : 'bg-gray-200 text-gray-700'
                                  }`}>
                                    {opt.optionKey}
                                  </span>
                                  <span>{opt.optionText}</span>
                                  {opt.isCorrect && <CheckCircle className="w-3.5 h-3.5 text-emerald-600 ml-auto" />}
                                </div>
                              ))}
                            </div>
                          )}

                          {q.explanation && (
                            <p className="text-[11px] text-gray-500 bg-gray-50 p-2.5 rounded border border-gray-100">
                              <strong className="text-emerald-800">Pedagogical Explanation:</strong> {q.explanation}
                            </p>
                          )}

                          {/* Card Action Footer: Role-Based Deletion & Author Attribution */}
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-100 text-xs">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <span className="text-[11px] text-gray-400">
                                Created: {new Date(q.createdAt).toLocaleDateString()}
                              </span>
                              {q.creator ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-900 border border-emerald-200">
                                  <UserCheck className="w-3 h-3 text-emerald-600" />
                                  Author: {q.creator.fullName} ({q.creator.role.replace('_', ' ')})
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] text-gray-400 bg-gray-50 border border-gray-200">
                                  Institutional Author
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              {pendingDeletionMap.has(q.id) && isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleApproveRequest(pendingDeletionMap.get(q.id).id)}
                                  className="text-xs text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-colors"
                                >
                                  <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Approve Request</span>
                                </button>
                              )}
                              {isAdmin ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteTarget(q)}
                                  className="text-xs text-red-600 hover:text-red-800 font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-red-50 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete Question</span>
                                </button>
                              ) : isStaff ? (
                                pendingDeletionMap.has(q.id) ? (
                                  <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    <span>Deletion Request Pending</span>
                                  </span>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRequestTarget(q);
                                        setRequestType('EDIT');
                                        setRequestReason('');
                                      }}
                                      className="text-xs text-blue-700 hover:text-blue-900 font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100/80 border border-blue-200 transition-colors"
                                    >
                                      <Send className="w-3.5 h-3.5 text-blue-600" />
                                      <span>Request Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRequestTarget(q);
                                        setRequestType('DELETE');
                                        setRequestReason('');
                                      }}
                                      className="text-xs text-amber-700 hover:text-amber-900 font-semibold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100/80 border border-amber-200 transition-colors"
                                    >
                                      <Send className="w-3.5 h-3.5 text-amber-600" />
                                      <span>Request Deletion</span>
                                    </button>
                                  </>
                                )
                              ) : null}
                            </div>
                          </div>
                        </Card>
                        );
                      })}
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      {/* 2-Column Question Creation Modal */}
      {showCreateModal && (
        <Modal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          title="Create New Examination Question"
          maxWidth="max-w-4xl"
        >
          <form onSubmit={handleCreateQuestion} className="space-y-6 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Question & Options */}
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold text-gray-700">
                      Question Statement / Problem <span className="text-red-500">*</span>
                    </label>
                    <span className="text-[10px] text-gray-400">
                      Supports Bold, Underline, Italic, &amp; Tables
                    </span>
                  </div>
                  <QuestionRichEditor
                    rows={4}
                    required
                    placeholder="Type question text here (use toolbar to bold, underline, italicize, or insert table)..."
                    value={form.questionText}
                    onChange={(val) => setForm({ ...form, questionText: val })}
                  />
                </div>

                {/* Options List */}
                {['MCQ_SINGLE', 'TRUE_FALSE'].includes(form.questionType) && (
                  <div className="space-y-2.5">
                    <label className="block font-bold text-gray-700">
                      Option Choices (Select the radio button for the correct answer):
                    </label>
                    {form.options.map((opt, idx) => (
                      <div key={opt.optionKey} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="correctOption"
                          checked={opt.isCorrect}
                          onChange={() => handleCorrectOptionSelect(idx)}
                          className="h-4 w-4 text-emerald-700 focus:ring-emerald-600"
                        />
                        <span className="w-6 font-mono font-bold text-gray-700 text-center">
                          {opt.optionKey}
                        </span>
                        <input
                          type="text"
                          required={form.questionType === 'MCQ_SINGLE'}
                          placeholder={`Option ${opt.optionKey} text`}
                          value={opt.optionText}
                          onChange={(e) => handleOptionChange(idx, e.target.value)}
                          className="flex-1 p-2 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {['SHORT_ANSWER', 'LONG_ANSWER'].includes(form.questionType) && (
                  <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-blue-700" />
                      <span>Subjective Assessment Question</span>
                    </p>
                    <p className="text-blue-800 text-[11px]">
                      This question requires students to submit written answers. No multiple-choice options are needed.
                      Instructors will evaluate and award subjective marks during exam review.
                    </p>
                  </div>
                )}
              </div>

              {/* Right Column: Scoring & Categorization */}
              <div className="lg:col-span-5 space-y-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                <h4 className="font-bold text-gray-800 border-b border-gray-200 pb-1.5 flex items-center gap-1.5">
                  <Layers className="w-4 h-4 text-emerald-700" />
                  <span>Curriculum & Categorization</span>
                </h4>

                <Select
                  label="Target Class / Grade Level"
                  value={form.classLevel}
                  onChange={(e) => setForm({ ...form, classLevel: e.target.value })}
                  options={availableClasses.filter(c => c.value !== 'ALL')}
                />

                <Select
                  label="Course / Academic Program"
                  value={form.courseId}
                  onChange={(e) => setForm({ ...form, courseId: e.target.value })}
                  options={[
                    { value: '', label: 'Universal / All Courses' },
                    ...courses.map(c => ({ value: String(c.id), label: `${c.name} (${c.code})` })),
                  ]}
                />

                <div>
                  <TopicSubjectDropdown
                    label="Topic / Subject"
                    required
                    value={form.topic}
                    onChange={(topicName, subj) => setForm({ ...form, topic: topicName, subjectId: subj?.id || form.subjectId })}
                    subjects={curriculumSubjects}
                    existingTopics={availableTopics}
                    classLevel={form.classLevel}
                    courseId={form.courseId}
                    availableClasses={availableClasses}
                    onSubjectAdded={handleSubjectAdded}
                    helperText="Select an existing subject/topic or add a new one first if missing."
                  />
                  {curriculumSubjects.length > 0 && (
                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                      <span className="text-[10px] text-gray-400 font-medium">Configured Curriculum Subjects:</span>
                      {curriculumSubjects
                        .filter(s => !s.classLevel || s.classLevel === form.classLevel)
                        .slice(0, 8)
                        .map(s => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              const firstChap = s.chapters?.[0]?.id;
                              setForm(prev => ({
                                ...prev,
                                topic: s.name,
                                subjectId: s.id,
                                chapterId: firstChap ? String(firstChap) : prev.chapterId,
                              }));
                            }}
                            className={`text-[10px] px-2 py-0.5 rounded-full border transition-all ${
                              form.topic === s.name
                                ? 'bg-emerald-700 text-white border-emerald-700 font-bold shadow-xs'
                                : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                            }`}
                          >
                            {s.name}
                          </button>
                        ))}
                    </div>
                  )}
                </div>

                {curriculumSubjects.find(s => s.name === form.topic)?.chapters?.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">
                      Curriculum Chapter (Optional)
                    </label>
                    <select
                      value={form.chapterId || ''}
                      onChange={(e) => setForm({ ...form, chapterId: e.target.value })}
                      className="w-full py-2 px-3 border border-gray-300 rounded-lg text-xs bg-white font-medium"
                    >
                      <option value="">-- All Chapters / General Topic --</option>
                      {curriculumSubjects.find(s => s.name === form.topic).chapters.map(ch => (
                        <option key={ch.id} value={String(ch.id)}>
                          Chapter #{ch.sortOrder}: {ch.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <Select
                  label="Question Type"
                  value={form.questionType}
                  onChange={(e) => {
                    const qType = e.target.value;
                    let newOptions = form.options;
                    if (qType === 'TRUE_FALSE') {
                      newOptions = [
                        { optionKey: 'A', optionText: 'True', isCorrect: true },
                        { optionKey: 'B', optionText: 'False', isCorrect: false },
                      ];
                    } else if (qType === 'MCQ_SINGLE' && form.options.length < 4) {
                      newOptions = [
                        { optionKey: 'A', optionText: form.options[0]?.optionText || '', isCorrect: true },
                        { optionKey: 'B', optionText: form.options[1]?.optionText || '', isCorrect: false },
                        { optionKey: 'C', optionText: '', isCorrect: false },
                        { optionKey: 'D', optionText: '', isCorrect: false },
                      ];
                    }
                    setForm({ ...form, questionType: qType, options: newOptions });
                  }}
                  options={[
                    { value: 'MCQ_SINGLE', label: 'Single Choice MCQ' },
                    { value: 'TRUE_FALSE', label: 'True / False' },
                    { value: 'SHORT_ANSWER', label: 'Short Subjective Answer' },
                    { value: 'LONG_ANSWER', label: 'Descriptive Long Answer' },
                  ]}
                />

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Marks Awarded"
                    type="number"
                    step="0.5"
                    value={form.marks}
                    onChange={(e) => setForm({ ...form, marks: e.target.value })}
                  />
                  <Input
                    label="Negative Marks"
                    type="number"
                    step="0.25"
                    value={form.negativeMarks}
                    onChange={(e) => setForm({ ...form, negativeMarks: e.target.value })}
                  />
                </div>

                <Select
                  label="Difficulty Level"
                  value={form.difficulty}
                  onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                  options={[
                    { value: 'EASY', label: 'Easy' },
                    { value: 'MEDIUM', label: 'Medium' },
                    { value: 'HARD', label: 'Hard' },
                  ]}
                />

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Pedagogical Explanation:
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Explanation shown on student score report..."
                    value={form.explanation}
                    onChange={(e) => setForm({ ...form, explanation: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600 bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setShowCreateModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={creating}>
                Save Question to Bank
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Bulk Import Modal (Excel .xlsx / CSV / Blank Format / JSON) */}
      {showImportModal && (
        <Modal
          isOpen={showImportModal}
          onClose={() => !importingBulk && setShowImportModal(false)}
          title="Bulk Upload Questions & Answers (Excel / CSV / JSON)"
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            <div className="inline-flex p-1 bg-gray-100 rounded-xl border border-gray-200">
              <button
                type="button"
                onClick={() => setImportMode('CSV')}
                className={`px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
                  importMode === 'CSV' ? 'bg-white text-emerald-800 shadow-xs' : 'text-gray-600'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Excel (.xlsx) &amp; CSV Upload
              </button>
              <button
                type="button"
                onClick={() => setImportMode('JSON')}
                className={`px-3 py-1.5 rounded-lg font-bold transition ${
                  importMode === 'JSON' ? 'bg-white text-emerald-800 shadow-xs' : 'text-gray-600'
                }`}
              >
                JSON Array
              </button>
            </div>

            {importMode === 'CSV' ? (
              <BulkUploadPanel
                entityType="questions"
                existingCount={questions.length}
                itemLabel="in bank"
                contextOptions={{
                  courses,
                  classes: availableClasses,
                  subjects: curriculumSubjects,
                }}
                onSuccess={loadData}
                onClose={() => setShowImportModal(false)}
              />
            ) : (
              <form onSubmit={handleBulkImport} className="space-y-3">
                <p className="text-gray-500">
                  Paste a JSON array of questions with Class, Topic, Course, and options:
                </p>
                <pre className="p-3 bg-gray-900 text-emerald-400 rounded-lg text-[10px] font-mono overflow-x-auto">
{`[
  {
    "questionText": "Who was the Mughal emperor during the Battle of Panipat?",
    "classLevel": "Class 5",
    "topic": "History",
    "marks": 1,
    "negativeMarks": 0.25,
    "options": [
      { "optionKey": "A", "optionText": "Babur", "isCorrect": true },
      { "optionKey": "B", "optionText": "Akbar", "isCorrect": false },
      { "optionKey": "C", "optionText": "Humayun", "isCorrect": false },
      { "optionKey": "D", "optionText": "Shah Jahan", "isCorrect": false }
    ]
  }
]`}
                </pre>
                <textarea
                  rows={7}
                  required
                  placeholder="Paste JSON array here..."
                  value={importJson}
                  onChange={(e) => setImportJson(e.target.value)}
                  className="w-full p-3 rounded-lg border border-gray-300 font-mono text-xs focus:ring-1 focus:ring-emerald-600"
                />
                <div className="flex justify-end gap-3 pt-2 border-t border-gray-100">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowImportModal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" loading={importingBulk}>
                    Import Questions
                  </Button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}

      {/* Bulk Question Deletion Modal */}
      {bulkDeleteOpen && (
        <DeleteConfirmModal
          isOpen={bulkDeleteOpen}
          onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
          onConfirm={handleBulkDeleteQuestions}
          title={`Bulk Delete ${selectedQuestionIds.length} Question${selectedQuestionIds.length === 1 ? '' : 's'}`}
          itemName={`${selectedQuestionIds.length} selected question(s)`}
          itemType="questions"
          warningText={`Deleting ${selectedQuestionIds.length} selected question(s) will remove or schedule removal of these items from the Question Bank.`}
          loading={bulkDeleting}
        />
      )}

      {/* Direct Delete Modal with Time Option (Admin / Super Admin) */}
      {confirmDeleteTarget && (
        <DeleteConfirmModal
          isOpen={!!confirmDeleteTarget}
          onClose={() => setConfirmDeleteTarget(null)}
          onConfirm={handleExecuteDirectDelete}
          title={`Delete Question: ${confirmDeleteTarget.questionCode}`}
          itemName={`${confirmDeleteTarget.questionCode} - ${confirmDeleteTarget.questionText?.slice(0, 80)}...`}
          itemType="question"
          warningText="Deleting this question will permanently remove it or schedule its removal according to institutional retention rules."
          loading={deletingDirect}
        />
      )}

      {/* Request Deletion or Revision Modal (Teacher / Exam Controller) */}
      {requestTarget && (
        <Modal
          isOpen={!!requestTarget}
          onClose={() => setRequestTarget(null)}
          title={
            requestType === 'EDIT'
              ? `Request Question Revision: ${requestTarget.questionCode}`
              : `Request Question Deletion: ${requestTarget.questionCode}`
          }
        >
          <form onSubmit={handleSubmitDeletionRequest} className="space-y-4 text-xs">
            <div className={`p-3 rounded-xl text-xs border ${
              requestType === 'EDIT'
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <p className="font-bold">Administrative Approval Required</p>
              <p className="mt-0.5">
                {requestType === 'EDIT'
                  ? 'Your requested edits and revisions for this question will be routed to the Super Admin & Admin for verification and update.'
                  : 'As an Exam Controller or Teacher, your request to delete this question will be submitted to the Super Admin & Admin for review.'}
              </p>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1">
              <span className="font-mono text-xs font-bold text-emerald-800">{requestTarget.questionCode}</span>
              <p className="font-semibold text-gray-900">{requestTarget.questionText}</p>
              <p className="text-[11px] text-gray-500">
                Class: {requestTarget.classLevel || 'Universal'} • Topic: {requestTarget.topic || 'General'}
              </p>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">
                {requestType === 'EDIT'
                  ? 'Proposed Revisions & Justification:'
                  : 'Reason / Justification for Deletion:'} <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder={
                  requestType === 'EDIT'
                    ? 'Describe the changes needed (e.g. correct Option C text, update question phrasing, adjust marks)...'
                    : 'Explain why this question should be removed (e.g. outdated syllabus, factual discrepancy, duplicate item)...'
                }
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600 bg-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setRequestTarget(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={submittingRequest}
                className={
                  requestType === 'EDIT'
                    ? 'bg-blue-600 hover:bg-blue-700 text-white'
                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                }
              >
                <Send className="w-3.5 h-3.5 mr-1" />
                {requestType === 'EDIT' ? 'Submit Revision Request' : 'Submit Deletion Request'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Deletion Requests Review Modal (Admin sees all, Staff sees own) */}
      {showRequestsModal && (
        <Modal
          isOpen={showRequestsModal}
          onClose={() => setShowRequestsModal(false)}
          title={isAdmin ? "Question Deletion Requests Queue" : "My Question Deletion Requests"}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl w-fit">
              {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setRequestFilterStatus(st)}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition-all ${
                    requestFilterStatus === st
                      ? 'bg-white text-gray-900 shadow-xs'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {filteredRequests.length === 0 ? (
              <div className="py-8 text-center text-gray-500">
                <Inbox className="w-8 h-8 text-gray-400 mx-auto mb-1 opacity-50" />
                <p className="font-semibold text-gray-700">No deletion requests matching filter.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                {filteredRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="p-4 rounded-xl border border-gray-200 bg-white space-y-2.5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {reqItem.itemDetails?.questionCode || `ID #${reqItem.contentId}`}
                        </span>
                        <span className="text-gray-700 font-bold">
                          Requested by {reqItem.requestedBy?.name} ({reqItem.requestedBy?.role})
                        </span>
                        <span className="text-gray-400 text-[10px]">
                          {new Date(reqItem.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <Badge
                        variant={
                          reqItem.status === 'APPROVED'
                            ? 'success'
                            : reqItem.status === 'REJECTED'
                            ? 'danger'
                            : 'warning'
                        }
                        size="sm"
                      >
                        {reqItem.status}
                      </Badge>
                    </div>

                    <p className="font-semibold text-gray-900 line-clamp-2">{reqItem.itemTitle}</p>

                    <div className="p-2.5 bg-gray-50 rounded-lg text-gray-700 border border-gray-100">
                      <span className="text-gray-400 font-bold uppercase text-[10px] block mb-0.5">
                        Staff Reason for Request:
                      </span>
                      <p className="text-xs italic text-gray-800">"{reqItem.reason}"</p>
                    </div>

                    {reqItem.status === 'REJECTED' && reqItem.reviewNotes && (
                      <div className="p-2 bg-red-50 text-red-800 rounded-lg border border-red-200 text-[11px]">
                        <strong>Rejection Rationale:</strong> {reqItem.reviewNotes}
                      </div>
                    )}

                    {reqItem.status === 'APPROVED' && (
                      <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Question permanently deleted by {reqItem.reviewedBy?.name || 'Admin'}</span>
                      </div>
                    )}

                    {/* Admin Actions for Pending Request */}
                    {isAdmin && reqItem.status === 'PENDING' && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setRejectingRequestId(reqItem.id);
                            setRejectionReason('');
                          }}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1" />
                          Reject Request
                        </Button>
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => handleApproveRequest(reqItem.id)}
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1" />
                          Approve & Delete Question
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setShowRequestsModal(false)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <ConfirmModal
        isOpen={Boolean(approveReqTargetId)}
        onClose={() => !approvingReq && setApproveReqTargetId(null)}
        onConfirm={handleConfirmApproveRequest}
        title="Approve Question Deletion"
        message="Approve this deletion request and permanently delete this question from the bank?"
        confirmLabel="Approve & Delete"
        tone="danger"
        loading={approvingReq}
      />

      {/* Admin Rejection Reason Prompt Modal */}
      {rejectingRequestId && (
        <Modal
          isOpen={!!rejectingRequestId}
          onClose={() => setRejectingRequestId(null)}
          title="Reject Question Deletion Request"
        >
          <div className="space-y-4 text-xs">
            <p className="text-gray-600">
              Please provide feedback explaining why this question must remain in the question bank.
            </p>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Rejection Reason:</label>
              <textarea
                rows={3}
                required
                placeholder="e.g. This question is part of an upcoming scheduled assessment..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600 bg-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setRejectingRequestId(null)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleRejectRequest}>
                Confirm Rejection
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
