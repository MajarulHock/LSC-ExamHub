// ============================================================
// LSC ExamHub - 7-Step Exam Builder Wizard & Management
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import QuestionRichEditor from '../../../components/ui/QuestionRichEditor';
import FormattedQuestionText from '../../../components/ui/FormattedQuestionText';
import TopicSubjectDropdown from '../../../components/ui/TopicSubjectDropdown';
import BulkUploadPanel from '../../../components/ui/BulkUploadPanel';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import {
  ClipboardCheck,
  Plus,
  Clock,
  Shield,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  Eye,
  EyeOff,
  Activity,
  Users,
  Info,
  UserCheck,
  FileSpreadsheet,
  UploadCloud,
  Trash2,
  Search,
  Copy,
  ListChecks,
  BookOpen,
  HelpCircle,
  CheckCircle2,
  Pencil,
  Save,
} from 'lucide-react';

export default function AdminExamsPage() {
  const { user: currentUser } = useAuth();
  const [exams, setExams] = useState([]);
  const [deleteExamModal, setDeleteExamModal] = useState({ open: false, exam: null });
  const [deletingExam, setDeletingExam] = useState(false);
  const [selectedExamIds, setSelectedExamIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [createdExamModal, setCreatedExamModal] = useState({ open: false, exam: null });
  const [questions, setQuestions] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [plans, setPlans] = useState([]);
  const [curriculumSubjects, setCurriculumSubjects] = useState([]);
  const [curriculumClasses, setCurriculumClasses] = useState([]);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [candidateCourseFilter, setCandidateCourseFilter] = useState('ALL');
  const [candidatePlanFilter, setCandidatePlanFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editingExamId, setEditingExamId] = useState(null);

  // Step 2: Question Management State (Bank + Inline Creation + Clone + Edit)
  const [questionMode, setQuestionMode] = useState('BANK'); // 'BANK' | 'CREATE' | 'SELECTED'
  const [questionSearch, setQuestionSearch] = useState('');
  const [questionCourseFilter, setQuestionCourseFilter] = useState('');
  const [creatingInlineQuestion, setCreatingInlineQuestion] = useState(false);
  const [inlineQuestionSuccess, setInlineQuestionSuccess] = useState('');
  const [cloneSourceCode, setCloneSourceCode] = useState('');
  const [editingQuestionId, setEditingQuestionId] = useState(null);
  const [editingQuestionCode, setEditingQuestionCode] = useState('');
  const [bulkExamModalOpen, setBulkExamModalOpen] = useState(false);
  const [bulkExamQuestionsTarget, setBulkExamQuestionsTarget] = useState(null);
  const [wizardBulkUploadedCount, setWizardBulkUploadedCount] = useState(0);

  const initialInlineQuestion = {
    questionText: '',
    questionType: 'MCQ_SINGLE',
    marks: '1',
    negativeMarks: '0.25',
    difficulty: 'MEDIUM',
    explanation: '',
    topic: '',
    classLevel: '',
    options: [
      { optionKey: 'A', optionText: '', isCorrect: true },
      { optionKey: 'B', optionText: '', isCorrect: false },
      { optionKey: 'C', optionText: '', isCorrect: false },
      { optionKey: 'D', optionText: '', isCorrect: false },
    ],
  };

  const [inlineQuestion, setInlineQuestion] = useState(initialInlineQuestion);

  // Wizard State
  const [wizardForm, setWizardForm] = useState({
    title: '',
    description: '',
    instructions: '1. Maintain fullscreen focus.\n2. Switching tabs will trigger security violations.\n3. Exam auto-submits when time expires.',
    courseId: '',
    totalQuestionsCount: '25',
    marksPerQuestion: '1',
    durationMinutes: '45',
    totalMarks: '25',
    passMarks: '10',
    negativeMarking: true,
    questionRandomization: true,
    optionRandomization: true,
    showImmediateResult: true,
    allowedAttempts: '1',
    startAt: '',
    endAt: '',
    selectedQuestionIds: [],
    candidateMode: 'COURSE',
    targetPlanId: '',
    selectedStudentIds: [],
    security: {
      fullscreenRequired: true,
      tabSwitchDetection: true,
      windowBlurDetection: true,
      copyDisabled: true,
      pasteDisabled: true,
      maxViolations: '3',
      autoSubmitOnViolation: true,
    },
  });
  const [endAtAutoSynced, setEndAtAutoSynced] = useState(true);

  const formatLocalDatetime = (d) => {
    if (!d || isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const computeAutoEndAt = (startStr, durationMins) => {
    if (!startStr) return '';
    const startDate = new Date(startStr);
    if (isNaN(startDate.getTime())) return '';
    const dur = Math.max(1, parseInt(durationMins, 10) || 45);
    return formatLocalDatetime(new Date(startDate.getTime() + dur * 60000));
  };

  const getScheduleValidationError = (form = wizardForm) => {
    const mins = parseInt(form.durationMinutes, 10);
    if (!mins || isNaN(mins) || mins < 1) {
      return 'Official exam duration must be at least 1 minute.';
    }
    if (form.startAt && form.endAt) {
      const s = new Date(form.startAt);
      const e = new Date(form.endAt);
      if (isNaN(s.getTime()) || isNaN(e.getTime())) {
        return 'Please enter valid window start and expiration date/time values.';
      }
      if (e.getTime() < s.getTime() + mins * 60000) {
        const minStr = computeAutoEndAt(form.startAt, mins).replace('T', ' ');
        return `Expiration date/time cannot be less than official duration (${mins} minutes after start time). Minimum allowed: ${minStr}.`;
      }
    }
    return '';
  };

  const handleDurationChange = (rawDur) => {
    setWizardForm((prev) => {
      let nextEndAt = prev.endAt;
      const durNum = parseInt(rawDur, 10);
      if (prev.startAt && durNum > 0) {
        const minEnd = computeAutoEndAt(prev.startAt, durNum);
        if (minEnd) {
          if (endAtAutoSynced) {
            nextEndAt = minEnd;
          } else if (prev.endAt) {
            const sMs = new Date(prev.startAt).getTime();
            const eMs = new Date(prev.endAt).getTime();
            if (!isNaN(sMs) && !isNaN(eMs) && eMs < sMs + durNum * 60000) {
              nextEndAt = minEnd;
              setEndAtAutoSynced(true);
            }
          }
        }
      }
      return { ...prev, durationMinutes: rawDur, endAt: nextEndAt };
    });
  };

  const handleStartAtChange = (newStartAt) => {
    setWizardForm((prev) => {
      const durNum = Math.max(1, parseInt(prev.durationMinutes, 10) || 45);
      if (!newStartAt) {
        return {
          ...prev,
          startAt: '',
          endAt: endAtAutoSynced ? '' : prev.endAt,
        };
      }
      const autoEnd = computeAutoEndAt(newStartAt, durNum);
      if (!autoEnd) {
        return { ...prev, startAt: newStartAt };
      }
      if (!prev.endAt || endAtAutoSynced) {
        setEndAtAutoSynced(true);
        return { ...prev, startAt: newStartAt, endAt: autoEnd };
      }
      const sMs = new Date(newStartAt).getTime();
      const eMs = new Date(prev.endAt).getTime();
      if (!isNaN(sMs) && !isNaN(eMs) && eMs < sMs + durNum * 60000) {
        setEndAtAutoSynced(true);
        return { ...prev, startAt: newStartAt, endAt: autoEnd };
      }
      return { ...prev, startAt: newStartAt };
    });
  };

  const handleEndAtChange = (newEndAt) => {
    if (!newEndAt) {
      setEndAtAutoSynced(false);
      setWizardForm((prev) => ({ ...prev, endAt: '' }));
      return;
    }
    const minEnd = wizardForm.startAt ? computeAutoEndAt(wizardForm.startAt, wizardForm.durationMinutes) : '';
    setEndAtAutoSynced(Boolean(minEnd && newEndAt === minEnd));
    setWizardForm((prev) => ({ ...prev, endAt: newEndAt }));
  };

  const loadData = async () => {
    try {
      const [examsRes, qRes, courseRes, studentsRes, plansRes, curSubRes, curClsRes] = await Promise.all([
        api.get('/exams', {}, { bypassCache: true }),
        api.get('/questions?limit=1000', {}, { bypassCache: true }),
        api.get('/courses', {}, { bypassCache: true }),
        api.get('/students?limit=500', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/subscriptions/plans', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/curriculum/subjects', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/curriculum/classes', {}, { bypassCache: true }).catch(() => ({ data: [] })),
      ]);
      if (examsRes.success && examsRes.data) setExams(examsRes.data);
      if (qRes.success && qRes.data) setQuestions(qRes.data);
      if (studentsRes?.success && Array.isArray(studentsRes.data)) setStudents(studentsRes.data);
      if (plansRes?.success && Array.isArray(plansRes.data)) setPlans(plansRes.data);
      if (curSubRes?.success && Array.isArray(curSubRes.data)) setCurriculumSubjects(curSubRes.data);
      if (curClsRes?.success && Array.isArray(curClsRes.data)) setCurriculumClasses(curClsRes.data);
      if (courseRes.success && courseRes.data && courseRes.data.length > 0) {
        setCourses(courseRes.data);
        setWizardForm(prev => ({
          ...prev,
          courseId: prev.courseId && courseRes.data.some(c => String(c.id) === String(prev.courseId))
            ? prev.courseId
            : String(courseRes.data[0].id),
        }));
      }
    } catch (err) {
      console.error('Failed to load exams data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Update total questions count and marks per question, auto-calculating total marks while preserving custom pass marks
  const handleQuestionsConfigChange = (newCount, newMarksPerQ) => {
    const count = parseInt(newCount || '0', 10);
    const marksQ = parseFloat(newMarksPerQ || '0');
    const calculatedTotal = count * marksQ;
    setWizardForm(prev => {
      const prevTotal = parseFloat(prev.totalMarks) || 0;
      const prevPass = parseFloat(prev.passMarks) || 0;
      let newPass = prev.passMarks;
      if (!prevPass || prevPass === Math.round(prevTotal * 0.4) || (calculatedTotal > 0 && prevPass > calculatedTotal)) {
        newPass = String(Math.round(calculatedTotal * 0.4));
      }
      // Ensure passing marks is not greater than the total marks
      if (calculatedTotal > 0 && parseFloat(newPass) > calculatedTotal) {
        newPass = String(calculatedTotal);
      }
      return {
        ...prev,
        totalQuestionsCount: newCount,
        marksPerQuestion: newMarksPerQ,
        totalMarks: String(calculatedTotal),
        passMarks: newPass,
      };
    });
    setInlineQuestion(prev => ({
      ...prev,
      marks: String(marksQ || '1'),
      negativeMarks: String((marksQ * 0.25).toFixed(2)),
    }));
  };

  // Open Create Wizard (clean reset)
  const handleOpenCreateWizard = () => {
    setEditingExamId(null);
    setWizardForm({
      title: '',
      description: '',
      instructions: '1. Maintain fullscreen focus.\n2. Switching tabs will trigger security violations.\n3. Exam auto-submits when time expires.',
      courseId: courses.length > 0 ? String(courses[0].id) : '',
      totalQuestionsCount: '25',
      marksPerQuestion: '1',
      durationMinutes: '45',
      totalMarks: '25',
      passMarks: '10',
      negativeMarking: true,
      questionRandomization: true,
      optionRandomization: true,
      showImmediateResult: true,
      allowedAttempts: '1',
      startAt: '',
      endAt: '',
      selectedQuestionIds: [],
      candidateMode: 'COURSE',
      targetPlanId: '',
      selectedStudentIds: [],
      security: {
        fullscreenRequired: true,
        tabSwitchDetection: true,
        windowBlurDetection: true,
        copyDisabled: true,
        pasteDisabled: true,
        contextMenuDisabled: true,
        maxViolations: 3,
        autoSubmitOnViolation: true,
      },
    });
    setEndAtAutoSynced(true);
    setWizardStep(1);
    setShowWizard(true);
  };

  // Open Edit Wizard for an already created examination
  const handleStartEditExam = async (exam) => {
    try {
      let fullExam = exam;
      const res = await api.get(`/exams/${exam.id}`);
      if (res?.success && res?.data) {
        fullExam = res.data.exam || res.data;
      }

      const attachedQIds = fullExam.examQuestions && fullExam.examQuestions.length > 0
        ? fullExam.examQuestions.map(eq => eq.questionId || eq.question?.id).filter(Boolean)
        : [];
      const assignedStudentIds = fullExam.assignments && fullExam.assignments.length > 0
        ? fullExam.assignments.map(a => a.studentId).filter(Boolean)
        : [];

      const marksPerQ = fullExam.examQuestions?.[0]?.marks ? String(fullExam.examQuestions[0].marks) : '1';

      const toLocalDatetimeInput = (isoStr) => {
        if (!isoStr) return '';
        return formatLocalDatetime(new Date(isoStr));
      };

      const startVal = toLocalDatetimeInput(fullExam.startAt);
      const endVal = toLocalDatetimeInput(fullExam.endAt);
      const durVal = fullExam.durationMinutes || 45;
      setEndAtAutoSynced(!endVal || (Boolean(startVal) && endVal === computeAutoEndAt(startVal, durVal)));

      setEditingExamId(fullExam.id);
      setWizardForm({
        title: fullExam.title || '',
        description: fullExam.description || '',
        instructions: fullExam.instructions || '',
        courseId: fullExam.courseId ? String(fullExam.courseId) : (courses.length > 0 ? String(courses[0].id) : ''),
        totalQuestionsCount: String(attachedQIds.length || fullExam._count?.examQuestions || 5),
        marksPerQuestion: marksPerQ,
        durationMinutes: String(durVal),
        totalMarks: String(fullExam.totalMarks || 100),
        passMarks: String(fullExam.passMarks || 40),
        negativeMarking: fullExam.negativeMarking === true,
        questionRandomization: fullExam.questionRandomization !== false,
        optionRandomization: fullExam.optionRandomization !== false,
        showImmediateResult: fullExam.showImmediateResult !== false,
        allowedAttempts: String(fullExam.allowedAttempts || 1),
        startAt: startVal,
        endAt: endVal,
        selectedQuestionIds: attachedQIds,
        candidateMode: fullExam.candidateMode || (assignedStudentIds.length > 0 ? 'SELECTED_STUDENTS' : 'COURSE'),
        targetPlanId: fullExam.targetPlanId ? String(fullExam.targetPlanId) : '',
        selectedStudentIds: assignedStudentIds,
        security: fullExam.securitySetting || {
          fullscreenRequired: true,
          tabSwitchDetection: true,
          windowBlurDetection: true,
          copyDisabled: true,
          pasteDisabled: true,
          contextMenuDisabled: true,
          maxViolations: 3,
          autoSubmitOnViolation: true,
        },
      });
      setWizardStep(1);
      setShowWizard(true);
    } catch (err) {
      console.error('Failed to load exam for editing:', err);
      notify('Failed to load examination details for editing: ' + (err.message || ''));
    }
  };

  // Dynamic Options Management
  const handleAddOption = () => {
    const nextChar = String.fromCharCode(65 + inlineQuestion.options.length);
    setInlineQuestion(prev => ({
      ...prev,
      options: [...prev.options, { optionKey: nextChar, optionText: '', isCorrect: false }],
    }));
  };

  const handleRemoveOption = (indexToRemove) => {
    if (inlineQuestion.options.length <= 2) {
      notify('A multiple choice question must have at least 2 options.');
      return;
    }
    setInlineQuestion(prev => {
      const filtered = prev.options.filter((_, i) => i !== indexToRemove);
      return {
        ...prev,
        options: filtered.map((opt, i) => ({
          ...opt,
          optionKey: String.fromCharCode(65 + i),
        })),
      };
    });
  };

  const handleToggleQuestion = (qId) => {
    const current = wizardForm.selectedQuestionIds;
    if (current.includes(qId)) {
      setWizardForm({ ...wizardForm, selectedQuestionIds: current.filter(id => id !== qId) });
    } else {
      setWizardForm({ ...wizardForm, selectedQuestionIds: [...current, qId] });
    }
  };

  // Filtered Question Bank items
  const filteredBankQuestions = questions.filter((q) => {
    const qMatchesSearch = !questionSearch.trim() || (
      q.questionText?.toLowerCase().includes(questionSearch.toLowerCase()) ||
      q.questionCode?.toLowerCase().includes(questionSearch.toLowerCase()) ||
      q.topic?.toLowerCase().includes(questionSearch.toLowerCase())
    );
    const qMatchesCourse = !questionCourseFilter || questionCourseFilter === 'ALL' || (
      String(q.courseId) === String(questionCourseFilter)
    );
    return qMatchesSearch && qMatchesCourse;
  });

  // Start editing an existing question (to correct any mistakes)
  const handleStartEditQuestion = (q) => {
    setEditingQuestionId(q.id);
    setEditingQuestionCode(q.questionCode);
    setCloneSourceCode('');
    setInlineQuestionSuccess('');
    setInlineQuestion({
      questionText: q.questionText || '',
      questionType: q.questionType || 'MCQ_SINGLE',
      marks: String(q.marks || wizardForm.marksPerQuestion || '1'),
      negativeMarks: String(q.negativeMarks !== undefined && q.negativeMarks !== null ? q.negativeMarks : (parseFloat(wizardForm.marksPerQuestion || 1) * 0.25).toFixed(2)),
      difficulty: q.difficulty || 'MEDIUM',
      explanation: q.explanation || '',
      topic: q.topic || '',
      classLevel: q.classLevel || '',
      options: q.options && q.options.length > 0
        ? q.options.map(opt => ({
            optionKey: opt.optionKey,
            optionText: opt.optionText || '',
            isCorrect: Boolean(opt.isCorrect),
          }))
        : [
            { optionKey: 'A', optionText: '', isCorrect: true },
            { optionKey: 'B', optionText: '', isCorrect: false },
            { optionKey: 'C', optionText: '', isCorrect: false },
            { optionKey: 'D', optionText: '', isCorrect: false },
          ],
    });
    setQuestionMode('CREATE'); // Open in question editor tab
  };

  // Cancel question edit / reset form
  const handleCancelEdit = () => {
    setEditingQuestionId(null);
    setEditingQuestionCode('');
    setCloneSourceCode('');
    setInlineQuestion({
      questionText: '',
      questionType: 'MCQ_SINGLE',
      marks: String(wizardForm.marksPerQuestion || '1'),
      negativeMarks: String((parseFloat(wizardForm.marksPerQuestion || 1) * 0.25).toFixed(2)),
      difficulty: 'MEDIUM',
      explanation: '',
      topic: '',
      classLevel: '',
      options: [
        { optionKey: 'A', optionText: '', isCorrect: true },
        { optionKey: 'B', optionText: '', isCorrect: false },
        { optionKey: 'C', optionText: '', isCorrect: false },
        { optionKey: 'D', optionText: '', isCorrect: false },
      ],
    });
  };

  // Create question myself or update existing question
  const handleSaveExamQuestion = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!inlineQuestion.questionText.trim()) {
      notify('Please enter the question statement text.');
      return;
    }

    const isSubjective = ['SHORT_ANSWER', 'LONG_ANSWER'].includes(inlineQuestion.questionType);
    let preparedOptions = [];
    if (!isSubjective) {
      const validOptions = inlineQuestion.options.filter(o => o.optionText && o.optionText.trim() !== '');
      if (validOptions.length < 2) {
        notify('Please provide at least 2 options with text.');
        return;
      }
      const hasCorrect = validOptions.some(o => o.isCorrect);
      if (!hasCorrect) {
        notify('Please mark at least one option as the correct answer.');
        return;
      }
      preparedOptions = validOptions.map((opt, i) => ({
        optionKey: String.fromCharCode(65 + i),
        optionText: opt.optionText.trim(),
        isCorrect: Boolean(opt.isCorrect),
      }));
    }

    setCreatingInlineQuestion(true);
    setInlineQuestionSuccess('');
    try {
      const resolvedCourseId = wizardForm.courseId && courses.some(c => String(c.id) === String(wizardForm.courseId))
        ? parseInt(wizardForm.courseId, 10)
        : (courses.length > 0 ? courses[0].id : null);

      const payload = {
        questionText: inlineQuestion.questionText.trim(),
        questionType: inlineQuestion.questionType,
        marks: parseFloat(inlineQuestion.marks) || (parseFloat(wizardForm.marksPerQuestion) || 1.0),
        negativeMarks: wizardForm.negativeMarking
          ? (parseFloat(inlineQuestion.negativeMarks) || (parseFloat(inlineQuestion.marks || wizardForm.marksPerQuestion || 1) * 0.25))
          : 0.0,
        difficulty: inlineQuestion.difficulty,
        explanation: inlineQuestion.explanation.trim() || null,
        topic: inlineQuestion.topic.trim() || null,
        classLevel: inlineQuestion.classLevel.trim() || null,
        courseId: resolvedCourseId,
        examOnly: true,
        options: preparedOptions,
      };

      if (editingQuestionId) {
        // UPDATE QUESTION (mistake correction)
        const res = await api.put(`/questions/${editingQuestionId}`, payload);
        if (res.success && res.data) {
          const updatedQ = res.data;
          setQuestions(prev => prev.map(item => item.id === updatedQ.id ? { ...item, ...updatedQ } : item));
          setInlineQuestionSuccess(`Question "${updatedQ.questionCode}" updated successfully!`);
          handleCancelEdit();
        } else {
          notify(res.message || 'Failed to update question.');
        }
      } else {
        // CREATE NEW QUESTION
        const res = await api.post('/questions', payload);
        if (res.success && res.data) {
          const createdQ = res.data;
          setQuestions(prev => [createdQ, ...prev]);
          setWizardForm(prev => ({
            ...prev,
            selectedQuestionIds: prev.selectedQuestionIds.includes(createdQ.id)
              ? prev.selectedQuestionIds
              : [...prev.selectedQuestionIds, createdQ.id],
          }));

          setInlineQuestionSuccess(`Question "${createdQ.questionCode}" created and added to exam! (${wizardForm.selectedQuestionIds.length + 1}/${wizardForm.totalQuestionsCount || 25})`);
          handleCancelEdit();
        } else {
          notify(res.message || 'Failed to create question.');
        }
      }
    } catch (err) {
      console.error('Failed to save question:', err);
      notify(err.message || 'Failed to save question. Please verify your inputs and try again.');
    } finally {
      setCreatingInlineQuestion(false);
    }
  };

  // Create exam questions myself using question bank as a template
  const handleCloneFromBank = (q) => {
    setEditingQuestionId(null);
    setEditingQuestionCode('');
    setCloneSourceCode(q.questionCode);
    setInlineQuestion({
      questionText: q.questionText || '',
      questionType: q.questionType || 'MCQ_SINGLE',
      marks: String(q.marks || wizardForm.marksPerQuestion || '1'),
      negativeMarks: String(q.negativeMarks || (parseFloat(wizardForm.marksPerQuestion || 1) * 0.25).toFixed(2)),
      difficulty: q.difficulty || 'MEDIUM',
      explanation: q.explanation || '',
      topic: q.topic || '',
      classLevel: q.classLevel || '',
      options: q.options && q.options.length > 0
        ? q.options.map(opt => ({
            optionKey: opt.optionKey,
            optionText: opt.optionText || '',
            isCorrect: Boolean(opt.isCorrect),
          }))
        : [
            { optionKey: 'A', optionText: '', isCorrect: true },
            { optionKey: 'B', optionText: '', isCorrect: false },
            { optionKey: 'C', optionText: '', isCorrect: false },
            { optionKey: 'D', optionText: '', isCorrect: false },
          ],
    });
    setQuestionMode('CREATE');
  };

  const handlePublishExam = async () => {
    if (!wizardForm.title.trim()) {
      notify('Please enter an examination title before publishing.');
      setWizardStep(1);
      return;
    }
    const maxPassAllowed = parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0;
    if (maxPassAllowed > 0 && parseFloat(wizardForm.passMarks || '0') > maxPassAllowed) {
      notify(`Passing marks (${wizardForm.passMarks}) cannot be greater than the total marks (${maxPassAllowed}).`);
      return;
    }
    const scheduleErr = getScheduleValidationError();
    if (scheduleErr) {
      notify(scheduleErr);
      setWizardStep(4);
      return;
    }
    setCreating(true);
    try {
      const resolvedCourseId = wizardForm.courseId && courses.some(c => String(c.id) === String(wizardForm.courseId))
        ? parseInt(wizardForm.courseId, 10)
        : (courses.length > 0 ? courses[0].id : null);

      const uniqueQuestionIds = Array.from(new Set(wizardForm.selectedQuestionIds));

      const payload = {
        title: wizardForm.title.trim(),
        description: wizardForm.description,
        instructions: wizardForm.instructions,
        courseId: resolvedCourseId,
        durationMinutes: parseInt(wizardForm.durationMinutes, 10) || 45,
        totalMarks: parseFloat(wizardForm.totalMarks) || 25,
        passMarks: parseFloat(wizardForm.passMarks) || 10,
        negativeMarking: wizardForm.negativeMarking,
        questionRandomization: wizardForm.questionRandomization,
        optionRandomization: wizardForm.optionRandomization,
        showImmediateResult: wizardForm.showImmediateResult !== false,
        allowedAttempts: parseInt(wizardForm.allowedAttempts, 10) || 1,
        startAt: wizardForm.startAt ? new Date(wizardForm.startAt).toISOString() : null,
        endAt: wizardForm.endAt ? new Date(wizardForm.endAt).toISOString() : null,
        status: wizardForm.startAt && new Date(wizardForm.startAt) > new Date() ? 'SCHEDULED' : 'LIVE',
        candidateMode: wizardForm.candidateMode || 'COURSE',
        targetPlanId: wizardForm.candidateMode === 'SUBSCRIPTION' && wizardForm.targetPlanId
          ? parseInt(wizardForm.targetPlanId, 10)
          : null,
        selectedStudentIds: wizardForm.candidateMode === 'SELECTED_STUDENTS'
          ? wizardForm.selectedStudentIds
          : [],
        securitySetting: wizardForm.security,
        selectedQuestions: uniqueQuestionIds.map(id => {
          const matchedQ = questions.find(q => q.id === id);
          return {
            questionId: id,
            marks: matchedQ?.marks ? parseFloat(matchedQ.marks) : (parseFloat(wizardForm.marksPerQuestion) || 1.0),
            negativeMarks: wizardForm.negativeMarking
              ? (matchedQ?.negativeMarks ? parseFloat(matchedQ.negativeMarks) : 0.25)
              : 0.0,
          };
        }),
      };

      let res;
      if (editingExamId) {
        res = await api.put(`/exams/${editingExamId}`, payload);
      } else {
        res = await api.post('/exams', payload);
      }

      if (res.success) {
        const wasEditing = Boolean(editingExamId);
        setShowWizard(false);
        setWizardStep(1);
        setEditingExamId(null);
        setCreatedExamModal({ open: true, exam: res.data || payload, isEdit: wasEditing });
        loadData();
      }
    } catch (err) {
      console.error('Failed to create exam:', err);
      notify(err.message || 'Failed to create exam.');
    } finally {
      setCreating(false);
    }
  };

  const confirmDeleteExam = async ({ timeOption, scheduledAt, reason }) => {
    if (!deleteExamModal.exam) return;
    setDeletingExam(true);
    try {
      const res = await api.delete(
        `/exams/${deleteExamModal.exam.id}?timeOption=${timeOption}&scheduledAt=${encodeURIComponent(scheduledAt || '')}&reason=${encodeURIComponent(reason || '')}`
      );
      if (res.success) {
        notify(res.message);
        setDeleteExamModal({ open: false, exam: null });
        loadData();
      }
    } catch (err) {
      notify(err.message || 'Failed to delete examination.');
    } finally {
      setDeletingExam(false);
    }
  };

  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const handleToggleExamStatus = async (exam, nextStatus) => {
    setUpdatingStatusId(exam.id);
    try {
      const res = await api.patch(`/exams/${exam.id}/status`, { status: nextStatus });
      if (res?.success) {
        await loadData();
      } else {
        notify(res?.message || 'Unable to update examination status.');
      }
    } catch (err) {
      notify(err.message || 'Failed to update examination status.');
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const canBulkDeleteExams = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role);
  const selectableExamIds = canBulkDeleteExams
    ? exams
        .filter(
          (ex) =>
            currentUser?.role !== 'BRANCH_ADMIN' ||
            (ex.scope === 'BRANCH' && Number(ex.branchId) === Number(currentUser?.branchId))
        )
        .map((ex) => ex.id)
    : [];

  const handleBulkDeleteExams = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedExamIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'exams',
        ids: selectedExamIds,
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        notify(res.message || 'Selected examinations processed.');
        setBulkDeleteOpen(false);
        setSelectedExamIds([]);
        loadData();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Failed to bulk delete examinations.');
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Examinations & Test Scheduling</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Create multi-stage evaluations with the 7-step builder wizard and monitor active sessions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER'].includes(currentUser?.role) && (
            <Button variant="outline" size="sm" onClick={() => setBulkExamModalOpen(true)}>
              <UploadCloud className="w-4 h-4 mr-1.5 text-emerald-700" />
              Bulk Upload Exams
            </Button>
          )}
          {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role) ? (
            <Button size="sm" onClick={() => { setWizardBulkUploadedCount(0); handleOpenCreateWizard(); }}>
              <Plus className="w-4 h-4 mr-1.5" />
              Launch 7-Step Exam Wizard
            </Button>
          ) : currentUser?.role === 'EXAM_CONTROLLER' ? (
            <Button size="sm" variant="primary" onClick={() => { setWizardBulkUploadedCount(0); handleOpenCreateWizard(); }}>
              <Plus className="w-4 h-4 mr-1.5" />
              Prepare Questions & Request Allocation
            </Button>
          ) : null}
        </div>
      </div>

      {/* Scope Banner for Exam Controller */}
      {currentUser?.role === 'EXAM_CONTROLLER' && (
        <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl flex items-center gap-3 text-xs text-purple-900 shadow-xs">
          <Info className="w-5 h-5 text-purple-600 flex-shrink-0" />
          <div>
            <p className="font-bold">Assigned Examinations Scope (Exam Controller)</p>
            <p className="text-purple-700 mt-0.5">
              You can view and conduct only the examinations allocated to you by administrators.
              You can also prepare question sets and submit new examination allocation requests for administrative approval.
            </p>
          </div>
        </div>
      )}

      {/* Existing Exams Grid */}
      {exams.length === 0 ? (
        <Card className="p-12 text-center bg-white border border-dashed border-gray-300">
          <ClipboardCheck className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-gray-900">
            {currentUser?.role === 'EXAM_CONTROLLER'
              ? 'No Allocated Examinations'
              : 'No Examinations Configured'}
          </h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
            {currentUser?.role === 'EXAM_CONTROLLER'
              ? 'No exams have been allocated to your supervisory authority yet. You can prepare questions and submit an allocation request to administrators.'
              : 'No examinations have been created yet. Click "Create Examination" to set up your first online test.'}
          </p>
          <div className="mt-4">
            <Button size="sm" onClick={handleOpenCreateWizard}>
              <Plus className="w-4 h-4 mr-1.5" />
              {currentUser?.role === 'EXAM_CONTROLLER'
                ? 'Prepare Questions & Request Allocation'
                : 'Create Examination'}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {canBulkDeleteExams && selectableExamIds.length > 0 && (
            <BulkActionBar
              totalCount={selectableExamIds.length}
              selectedCount={selectedExamIds.filter((id) => selectableExamIds.includes(id)).length}
              allSelected={
                selectableExamIds.length > 0 &&
                selectableExamIds.every((id) => selectedExamIds.includes(id))
              }
              onToggleSelectAll={() =>
                setSelectedExamIds((prev) => toggleAllInList(prev, selectableExamIds))
              }
              onClearSelection={() => setSelectedExamIds([])}
              onDeleteSelected={() => setBulkDeleteOpen(true)}
              itemLabel="examination"
              loading={bulkDeleting}
            />
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {exams.map((exam) => {
            const isSelectableExam = selectableExamIds.includes(exam.id);
            const isSelectedExam = selectedExamIds.includes(exam.id);
            return (
            <Card
              key={exam.id}
              className={`p-6 border-gray-200 bg-white flex flex-col justify-between transition-all ${
                isSelectedExam ? 'ring-2 ring-red-400 border-red-300' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {isSelectableExam && (
                      <input
                        type="checkbox"
                        checked={isSelectedExam}
                        onChange={() =>
                          setSelectedExamIds((prev) => toggleIdInList(prev, exam.id))
                        }
                        aria-label={`Select examination ${exam.title}`}
                        className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                      />
                    )}
                    <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded">
                      {exam.examCode}
                    </span>
                    <Badge variant={exam.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                      {exam.scope || 'GLOBAL'}
                    </Badge>
                    {exam.branch && (
                      <span className="text-[10px] text-gray-500 font-semibold bg-gray-100 px-1.5 py-0.5 rounded">
                        {exam.branch.name}
                      </span>
                    )}
                  </div>
                  <Badge variant={exam.status} size="sm">{exam.status}</Badge>
                </div>

                <h3 className="text-base font-bold text-gray-900 leading-snug mb-2">{exam.title}</h3>
                <p className="text-xs text-gray-500 mb-4 line-clamp-2">{exam.description}</p>

                <div className="p-3 bg-gray-50 rounded-lg text-xs space-y-1.5 border border-gray-100 mb-4">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Duration:</span>
                    <span className="font-bold text-gray-800">{exam.durationMinutes} Minutes</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Total Marks:</span>
                    <span className="font-bold text-emerald-800">{exam.totalMarks}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Passing Threshold:</span>
                    <span className="font-semibold text-gray-800">{exam.passMarks}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Questions Attached:</span>
                    <span className="font-semibold text-gray-800">{exam._count?.examQuestions ?? 0}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Result Release:</span>
                    <span className={`font-semibold ${exam.showImmediateResult === false ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {exam.showImmediateResult === false ? 'Controller / Teacher Review' : 'Immediate Auto-Show'}
                    </span>
                  </div>
                </div>

                {/* Controller Assignment Attribution */}
                {exam.controllerAssignments && exam.controllerAssignments.length > 0 && (
                  <div className="space-y-1.5 mb-3">
                    {exam.controllerAssignments.map((ca) => (
                      <div
                        key={ca.id}
                        className="p-2 bg-purple-50 rounded-lg border border-purple-100 text-[11px] text-purple-900"
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span className="flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-purple-600" />
                            Controller: {ca.controller?.adminProfile?.fullName || ca.controller?.email}
                          </span>
                        </div>
                        <p className="text-[10px] text-purple-600 mt-0.5">
                          Assigned by {ca.assignedBy?.adminProfile?.fullName || ca.assignedBy?.email} (
                          {ca.assignedBy?.role}) • {new Date(ca.assignedAt).toLocaleDateString()}
                        </p>
                        {ca.notes && (
                          <p className="text-[10px] text-purple-700 italic mt-0.5">&ldquo;{ca.notes}&rdquo;</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <Link href={`/admin/live-exams`}>
                    <span className="text-xs font-bold text-emerald-700 flex items-center gap-1 hover:underline">
                      <Activity className="w-3.5 h-3.5 text-red-500 animate-pulse" />
                      Live Monitor
                    </span>
                  </Link>
                  {currentUser?.role !== 'EXAM_CONTROLLER' && (
                    <Link href={`/admin/omr?tab=print&examId=${exam.id}`}>
                      <span className="text-xs font-semibold text-gray-600 flex items-center gap-1 hover:text-emerald-700 hover:underline">
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                        Print OMR
                      </span>
                    </Link>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="default" size="sm">
                    Attempts: {exam._count?.attempts || 0}
                  </Badge>
                  {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role) && exam.status !== 'LIVE' && (
                    <button
                      onClick={() => handleToggleExamStatus(exam, 'LIVE')}
                      disabled={updatingStatusId === exam.id}
                      className="px-2.5 py-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors flex items-center gap-1 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      title="Make Examination Live for Assigned Students Immediately"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Go Live</span>
                    </button>
                  )}
                  {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role) && exam.status === 'LIVE' && (
                    <button
                      onClick={() => handleToggleExamStatus(exam, 'ENDED')}
                      disabled={updatingStatusId === exam.id}
                      className="px-2.5 py-1 text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors flex items-center gap-1 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      title="End Examination and Release Attached Exam Questions to Eligible Student Question Bank"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-700" />
                      <span>End Exam</span>
                    </button>
                  )}
                  {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER'].includes(currentUser?.role) && (
                    <button
                      type="button"
                      onClick={() => setBulkExamQuestionsTarget(exam)}
                      className="px-2 py-1 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                      title="Bulk Upload Questions via Excel / CSV directly into this examination"
                    >
                      <UploadCloud className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Bulk Qs</span>
                    </button>
                  )}
                  {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER'].includes(currentUser?.role) && (
                    <button
                      onClick={() => { setWizardBulkUploadedCount(0); handleStartEditExam(exam); }}
                      className="px-2 py-1 text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-md transition-colors flex items-center gap-1 text-[11px] font-semibold"
                      title="Edit Entire Examination (Title, Questions, Pass Marks, Duration, Rules)"
                    >
                      <Pencil className="w-3.5 h-3.5 text-purple-600" />
                      <span>Edit</span>
                    </button>
                  )}
                  {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role) && (
                    <button
                      onClick={() => setDeleteExamModal({ open: true, exam })}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                      title="Delete Examination"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </Card>
            );
          })}
          </div>
        </div>
      )}

      {/* 7-Step Exam Wizard Modal */}
      {showWizard && (
        <Modal
          isOpen={showWizard}
          onClose={() => setShowWizard(false)}
          title={
            editingExamId
              ? `Edit Examination (${wizardForm.title || 'Exam'}) — Step ${wizardStep} of 7`
              : currentUser?.role === 'EXAM_CONTROLLER'
              ? `Prepare Questions & Request Exam Allocation — Step ${wizardStep} of 7`
              : `Exam Builder Wizard — Step ${wizardStep} of 7`
          }
          maxWidth="max-w-3xl lg:max-w-4xl"
        >
          <div className="space-y-5 text-xs">
            {/* Step Indicators with responsive horizontal scrolling */}
            <div className="flex items-center justify-between pb-3 border-b border-gray-200 overflow-x-auto gap-2 px-1">
              {[
                'Blueprint',
                'Questions',
                'Candidates',
                'Schedule',
                'Rules',
                'Security',
                'Publish',
              ].map((label, idx) => (
                <div key={idx} className="flex flex-col items-center flex-shrink-0">
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] ${
                      wizardStep === idx + 1
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : wizardStep > idx + 1
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-gray-100 text-gray-400'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-[10px] text-gray-500 mt-1 hidden sm:inline whitespace-nowrap">{label}</span>
                </div>
              ))}
            </div>

            {/* Step 1: Basic Information */}
            {wizardStep === 1 && (
              <div className="space-y-5 animate-fade-in">
                {/* 1st Step Priority: Question Count & Each Question's Marks Blueprint */}
                <div className="p-4 bg-emerald-50/70 border-2 border-emerald-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center">
                        1
                      </span>
                      <h4 className="text-sm font-bold text-emerald-950">
                        1st: Examination Question Blueprint & Marks Configuration
                      </h4>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-800 bg-white px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-2xs">
                      Primary Blueprint
                    </span>
                  </div>

                  <p className="text-xs text-emerald-800">
                    First, specify how many questions you want to put in this examination and each question&apos;s marks. Total exam marks and passing threshold will auto-calculate based on this.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="block text-xs font-bold text-gray-800 mb-1">
                        How Many Questions to Put? <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="500"
                        required
                        value={wizardForm.totalQuestionsCount}
                        onChange={(e) => handleQuestionsConfigChange(e.target.value, wizardForm.marksPerQuestion)}
                        placeholder="e.g. 25, 50, 100"
                        className="w-full p-2.5 text-xs rounded-lg border border-gray-300 bg-white font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <span className="text-[11px] text-gray-500 mt-1 block">
                        Target questions for this exam.
                      </span>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-gray-800 mb-1">
                        Each Question&apos;s Marks <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min="0.25"
                        max="100"
                        required
                        value={wizardForm.marksPerQuestion}
                        onChange={(e) => handleQuestionsConfigChange(wizardForm.totalQuestionsCount, e.target.value)}
                        placeholder="e.g. 1, 2, 4"
                        className="w-full p-2.5 text-xs rounded-lg border border-gray-300 bg-white font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      <span className="text-[11px] text-gray-500 mt-1 block">
                        Marks awarded per question.
                      </span>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block text-xs font-bold text-gray-800">
                          Exam Pass Marks <span className="text-red-500">*</span>
                        </label>
                        <span className="text-[10px] text-gray-500 font-medium">
                          Max: {wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))} Marks
                        </span>
                      </div>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || undefined}
                        required
                        value={wizardForm.passMarks}
                        onChange={(e) => {
                          const val = e.target.value;
                          const currentTotal = parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0;
                          if (val !== '' && !isNaN(val) && currentTotal > 0 && parseFloat(val) > currentTotal) {
                            setWizardForm({ ...wizardForm, passMarks: String(currentTotal) });
                          } else {
                            setWizardForm({ ...wizardForm, passMarks: val });
                          }
                        }}
                        placeholder="e.g. 10, 15, 20"
                        className={`w-full p-2.5 text-xs rounded-lg border ${
                          parseFloat(wizardForm.passMarks || '0') > (parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0)
                            ? 'border-red-400 bg-red-50 text-red-900 focus:ring-red-500'
                            : 'border-gray-300 bg-white font-bold text-emerald-900 focus:ring-emerald-600'
                        } focus:outline-none focus:ring-2`}
                      />
                      {parseFloat(wizardForm.passMarks || '0') > (parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0) ? (
                        <span className="text-[11px] text-red-600 font-semibold mt-1 block">
                          Passing marks cannot be greater than total marks ({wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))} Marks).
                        </span>
                      ) : (
                        <span className="text-[11px] text-gray-500 mt-1 block">
                          Must be ≤ total marks ({wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))} Marks).
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Blueprint Summary */}
                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-emerald-200/80 text-xs">
                    <span className="font-medium text-emerald-900">
                      Calculated Total Marks:{' '}
                      <strong className="text-emerald-950 text-sm font-extrabold font-mono">
                        {wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))} Marks
                      </strong>
                    </span>
                    <span className="text-emerald-300 hidden sm:inline">•</span>
                    <span className="font-medium text-emerald-900">
                      Passing Threshold:{' '}
                      <strong className="text-emerald-950 font-bold font-mono">
                        {wizardForm.passMarks} Marks
                      </strong>
                    </span>
                    <span className="text-emerald-300 hidden sm:inline">•</span>
                    <span className="text-[11px] text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded font-medium">
                      Applies specifically to this exam
                    </span>
                  </div>
                </div>

                {/* General Examination Details */}
                <div className="space-y-3 pt-1">
                  <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                    General Examination Details
                  </h4>
                  <Input
                    label="Examination Title"
                    required
                    placeholder="e.g. Computer Fundamentals & Web Technologies Midterm"
                    value={wizardForm.title}
                    onChange={(e) => setWizardForm({ ...wizardForm, title: e.target.value })}
                  />
                  <Select
                    label="Target Course / Curriculum"
                    value={wizardForm.courseId}
                    onChange={(e) => setWizardForm({ ...wizardForm, courseId: e.target.value })}
                    options={courses.map(c => ({ value: String(c.id), label: `${c.name} (${c.code})` }))}
                  />
                  <Input
                    label="Description / Purpose"
                    placeholder="Standard evaluation for semester milestone..."
                    value={wizardForm.description}
                    onChange={(e) => setWizardForm({ ...wizardForm, description: e.target.value })}
                  />
                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Candidate Instructions:</label>
                    <textarea
                      rows={3}
                      value={wizardForm.instructions}
                      onChange={(e) => setWizardForm({ ...wizardForm, instructions: e.target.value })}
                      className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Questions Configuration (Question Bank + Create Myself) */}
            {wizardStep === 2 && (
              <div className="space-y-4 animate-fade-in">
                {/* Header & Tab Switcher */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-gray-100">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900">
                      Step 2: Examination Questions Configuration
                    </h4>
                    <p className="text-[11px] text-gray-500">
                      Select questions from the Question Bank, create custom questions for this specific exam, or customize bank questions.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 self-start sm:self-auto">
                    <span className="font-bold text-xs text-emerald-800 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 flex items-center gap-1">
                      <ListChecks className="w-3.5 h-3.5" />
                      {wizardForm.selectedQuestionIds.length} Attached to Exam
                    </span>
                  </div>
                </div>

                {/* Blueprint Goal Progress Tracker Banner */}
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl space-y-1.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <span className="font-bold text-xs text-emerald-950 flex items-center gap-1.5">
                      <ListChecks className="w-4 h-4 text-emerald-700" />
                      Exam Blueprint Goal: {wizardForm.selectedQuestionIds.length} of {wizardForm.totalQuestionsCount || 25} Questions Attached
                    </span>
                    <span className="text-[11px] text-emerald-800 font-semibold">
                      {wizardForm.marksPerQuestion || 1} Marks each • Target Total: {wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))} Marks
                    </span>
                  </div>

                  <div className="w-full bg-emerald-200/60 rounded-full h-2 overflow-hidden">
                    <div
                      className={`h-2 transition-all duration-300 ${
                        wizardForm.selectedQuestionIds.length >= parseInt(wizardForm.totalQuestionsCount || '25', 10)
                          ? 'bg-emerald-600'
                          : 'bg-emerald-500'
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((wizardForm.selectedQuestionIds.length / Math.max(1, parseInt(wizardForm.totalQuestionsCount || '25', 10))) * 100))}%`,
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-emerald-700 font-medium">
                    <span>
                      {wizardForm.selectedQuestionIds.length < parseInt(wizardForm.totalQuestionsCount || '25', 10)
                        ? `Need ${parseInt(wizardForm.totalQuestionsCount || '25', 10) - wizardForm.selectedQuestionIds.length} more question(s) to reach your target.`
                        : wizardForm.selectedQuestionIds.length === parseInt(wizardForm.totalQuestionsCount || '25', 10)
                        ? 'Target reached! Exactly the planned number of questions attached.'
                        : `${wizardForm.selectedQuestionIds.length} questions attached (exceeds planned ${wizardForm.totalQuestionsCount}).`}
                    </span>
                    <span>
                      Current: {wizardForm.selectedQuestionIds.reduce((sum, id) => {
                        const q = questions.find(item => item.id === id);
                        return sum + (q?.marks ? parseFloat(q.marks) : (parseFloat(wizardForm.marksPerQuestion) || 1.0));
                      }, 0).toFixed(1)} / {wizardForm.totalMarks} Marks
                    </span>
                  </div>
                </div>

                {/* Sub-tabs: Question Bank vs Create Question Myself vs Bulk Upload Excel/CSV vs Selected for this Exam */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-gray-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => { setQuestionMode('BANK'); setInlineQuestionSuccess(''); }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      questionMode === 'BANK'
                        ? 'bg-white text-emerald-800 shadow-xs border border-gray-200'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate">Question Bank</span>
                    <span className="text-[10px] bg-gray-200 px-1.5 py-0.2 rounded-full font-mono text-gray-700 flex-shrink-0">
                      {questions.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setQuestionMode('CREATE'); setInlineQuestionSuccess(''); }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      questionMode === 'CREATE'
                        ? 'bg-white text-emerald-800 shadow-xs border border-gray-200'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span className="truncate">Create Myself</span>
                    {cloneSourceCode ? (
                      <span className="text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.2 rounded-full font-mono flex-shrink-0">
                        Template
                      </span>
                    ) : (
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded-full font-mono flex-shrink-0">
                        #{wizardForm.selectedQuestionIds.length + 1}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setQuestionMode('BULK'); setInlineQuestionSuccess(''); }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      questionMode === 'BULK'
                        ? 'bg-white text-emerald-800 shadow-xs border border-gray-200'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
                    }`}
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                    <span className="truncate">Bulk Upload</span>
                    {wizardBulkUploadedCount > 0 && (
                      <span className="text-[10px] bg-emerald-700 text-white px-1.5 py-0.2 rounded-full font-mono font-bold flex-shrink-0">
                        +{wizardBulkUploadedCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => { setQuestionMode('SELECTED'); setInlineQuestionSuccess(''); }}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                      questionMode === 'SELECTED'
                        ? 'bg-white text-emerald-800 shadow-xs border border-gray-200'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-200/60'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                    <span className="truncate">Selected Questions</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold flex-shrink-0 ${
                      wizardForm.selectedQuestionIds.length >= parseInt(wizardForm.totalQuestionsCount || '0', 10)
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {wizardForm.selectedQuestionIds.length}/{wizardForm.totalQuestionsCount}
                    </span>
                  </button>
                </div>

                {/* TAB 1: SELECT FROM QUESTION BANK */}
                {questionMode === 'BANK' && (
                  <div className="space-y-3">
                    {/* Search & Filter toolbar - Completely contained within window bounds */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-gray-50 p-2.5 rounded-xl border border-gray-200">
                      <div className="relative flex-1 min-w-0">
                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          placeholder="Search questions by code, text, topic..."
                          value={questionSearch}
                          onChange={(e) => setQuestionSearch(e.target.value)}
                          className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                        />
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <select
                          value={questionCourseFilter}
                          onChange={(e) => setQuestionCourseFilter(e.target.value)}
                          className="w-36 sm:w-44 py-1.5 px-2 text-xs rounded-lg border border-gray-300 bg-white text-gray-700 truncate"
                        >
                          <option value="">All Courses</option>
                          {courses.map(c => (
                            <option key={c.id} value={String(c.id)}>
                              {c.name} ({c.code})
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => {
                            const filteredIds = filteredBankQuestions.map(q => q.id);
                            const allSelected = filteredIds.length > 0 && filteredIds.every(id => wizardForm.selectedQuestionIds.includes(id));
                            if (allSelected) {
                              setWizardForm(prev => ({
                                ...prev,
                                selectedQuestionIds: prev.selectedQuestionIds.filter(id => !filteredIds.includes(id)),
                              }));
                            } else {
                              const newIds = Array.from(new Set([...wizardForm.selectedQuestionIds, ...filteredIds]));
                              setWizardForm(prev => ({ ...prev, selectedQuestionIds: newIds }));
                            }
                          }}
                          className="px-3 py-1.5 text-[11px] font-semibold rounded-lg bg-gray-200 text-gray-800 hover:bg-gray-300 transition whitespace-nowrap flex-shrink-0"
                        >
                          Toggle All
                        </button>
                      </div>
                    </div>

                    {/* Questions List */}
                    <div className="max-h-72 overflow-y-auto space-y-2 border border-gray-200 rounded-xl p-3 bg-gray-50">
                      {filteredBankQuestions.length === 0 ? (
                        <div className="p-8 text-center text-gray-400">
                          <HelpCircle className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                          <p className="text-xs font-semibold text-gray-600">No questions found matching your filter</p>
                          <p className="text-[11px] text-gray-400 mt-1">Try another search term or click &ldquo;Create Myself&rdquo; to add a new question.</p>
                        </div>
                      ) : (
                        filteredBankQuestions.map((q) => {
                          const isChecked = wizardForm.selectedQuestionIds.includes(q.id);
                          return (
                            <div
                              key={q.id}
                              className={`p-3 rounded-lg border transition-all flex items-start gap-3 ${
                                isChecked ? 'bg-emerald-50/80 border-emerald-300 shadow-xs' : 'bg-white border-gray-200 hover:border-gray-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleQuestion(q.id)}
                                className="h-4 w-4 mt-0.5 rounded text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                              />

                              <div
                                className="flex-1 cursor-pointer min-w-0"
                                onClick={() => handleToggleQuestion(q.id)}
                              >
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <span className="font-mono text-[10px] font-bold text-gray-600 bg-gray-100 px-1.5 py-0.5 rounded">
                                    {q.questionCode}
                                  </span>
                                  {q.topic && (
                                    <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-medium">
                                      {q.topic}
                                    </span>
                                  )}
                                  <Badge variant="default" size="sm">+{q.marks}M</Badge>
                                </div>
                                <div className="text-xs font-medium text-gray-900 leading-snug line-clamp-2">
                                  <FormattedQuestionText text={q.questionText} compact={true} />
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartEditQuestion(q);
                                  }}
                                  title="Edit this question to fix any mistake"
                                  className="px-2 py-1 text-[10px] font-semibold rounded-md border border-purple-200 text-purple-700 bg-purple-50 hover:bg-purple-100 transition whitespace-nowrap flex items-center gap-1"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleCloneFromBank(q);
                                  }}
                                  title="Use this bank question as template to create/customize for this exam"
                                  className="px-2 py-1 text-[10px] font-semibold rounded-md border border-gray-200 text-gray-700 bg-gray-100 hover:bg-gray-200 transition whitespace-nowrap flex items-center gap-1"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>Clone</span>
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 2: CREATE QUESTION MYSELF (FOR THIS SPECIFIC EXAM & QUESTION BANK) */}
                {questionMode === 'CREATE' && (
                  <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-4">
                    {/* Header: Dynamic Question Counter / Edit Status */}
                    <div className="flex items-center justify-between">
                      <div>
                        <h5 className="font-bold text-xs text-gray-900 flex items-center gap-1.5">
                          {editingQuestionId ? (
                            <>
                              <Pencil className="w-4 h-4 text-purple-600" />
                              <span>Editing Question ({editingQuestionCode})</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-4 h-4 text-emerald-700" />
                              {cloneSourceCode
                                ? `Customizing Question from Template (${cloneSourceCode})`
                                : `Create Question #${wizardForm.selectedQuestionIds.length + 1} for this Specific Exam`}
                            </>
                          )}
                        </h5>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          {editingQuestionId
                            ? 'Update any mistake in question statement, options, or marks. Changes will be saved immediately.'
                            : `This question will be automatically attached to this exam (${wizardForm.selectedQuestionIds.length + 1} of ${wizardForm.totalQuestionsCount || 25}) and saved into the Question Bank.`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {editingQuestionId && (
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="text-[11px] font-semibold text-gray-700 bg-gray-200 hover:bg-gray-300 px-2.5 py-1 rounded-md transition"
                          >
                            Cancel Edit
                          </button>
                        )}
                        {cloneSourceCode && (
                          <button
                            type="button"
                            onClick={handleCancelEdit}
                            className="text-[10px] text-gray-500 hover:text-gray-800 underline"
                          >
                            Clear Template
                          </button>
                        )}
                      </div>
                    </div>

                    {inlineQuestionSuccess && (
                      <div className="p-2.5 bg-emerald-100/70 border border-emerald-300 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                        <span>{inlineQuestionSuccess}</span>
                      </div>
                    )}

                    {/* Question Text with Rich Formatting (Bold, Underline, Italic, Table) */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="block font-bold text-gray-700 text-xs">
                          Question Statement / Problem Text <span className="text-red-500">*</span>
                        </label>
                        <span className="text-[10px] text-gray-400">
                          Supports Bold, Underline, Italic, &amp; Tables
                        </span>
                      </div>
                      <QuestionRichEditor
                        rows={4}
                        required
                        placeholder="Type question statement here (use toolbar above to bold, underline, italicize, or insert table)..."
                        value={inlineQuestion.questionText}
                        onChange={(val) => setInlineQuestion({ ...inlineQuestion, questionText: val })}
                      />
                    </div>

                    {/* Question Type, Marks, Negative Marks */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-bold text-gray-700 mb-1 text-[11px]">Question Type</label>
                        <select
                          value={inlineQuestion.questionType}
                          onChange={(e) => {
                            const newType = e.target.value;
                            if (newType === 'TRUE_FALSE') {
                              setInlineQuestion({
                                ...inlineQuestion,
                                questionType: newType,
                                options: [
                                  { optionKey: 'A', optionText: 'True', isCorrect: true },
                                  { optionKey: 'B', optionText: 'False', isCorrect: false },
                                ],
                              });
                            } else {
                              setInlineQuestion({
                                ...inlineQuestion,
                                questionType: newType,
                                options: [
                                  { optionKey: 'A', optionText: '', isCorrect: true },
                                  { optionKey: 'B', optionText: '', isCorrect: false },
                                  { optionKey: 'C', optionText: '', isCorrect: false },
                                  { optionKey: 'D', optionText: '', isCorrect: false },
                                ],
                              });
                            }
                          }}
                          className="w-full p-2 text-xs rounded-lg border border-gray-300 bg-white"
                        >
                          <option value="MCQ_SINGLE">MCQ (Single Correct)</option>
                          <option value="MCQ_MULTIPLE">MCQ (Multiple Correct)</option>
                          <option value="TRUE_FALSE">True / False</option>
                          <option value="SHORT_ANSWER">Short Written Answer</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-gray-700 mb-1 text-[11px]">Marks Awarded</label>
                        <input
                          type="number"
                          step="0.25"
                          min="0.25"
                          value={inlineQuestion.marks}
                          onChange={(e) => setInlineQuestion({ ...inlineQuestion, marks: e.target.value })}
                          className="w-full p-2 text-xs rounded-lg border border-gray-300 bg-white font-bold text-gray-900"
                        />
                      </div>

                      <div>
                        <label className="block font-bold text-gray-700 mb-1 text-[11px]">Negative Penalty</label>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          value={inlineQuestion.negativeMarks}
                          onChange={(e) => setInlineQuestion({ ...inlineQuestion, negativeMarks: e.target.value })}
                          className="w-full p-2 text-xs rounded-lg border border-gray-300 bg-white"
                        />
                      </div>

                      <div>
                        <TopicSubjectDropdown
                          compact
                          label="Topic / Subject"
                          value={inlineQuestion.topic}
                          onChange={(topicName) => setInlineQuestion({ ...inlineQuestion, topic: topicName })}
                          subjects={curriculumSubjects}
                          existingTopics={Array.from(new Set(questions.map(q => q.topic).filter(Boolean)))}
                          classLevel={inlineQuestion.classLevel}
                          courseId={wizardForm?.courseId || ''}
                          availableClasses={curriculumClasses.map(c => ({ value: c.name, label: c.name }))}
                          onSubjectAdded={(newSubj) => {
                            if (!newSubj) return;
                            setCurriculumSubjects(prev => (
                              prev.some(s => String(s.id) === String(newSubj.id) || s.name.toLowerCase() === newSubj.name.toLowerCase())
                                ? prev
                                : [...prev, newSubj]
                            ));
                          }}
                        />
                      </div>
                    </div>

                    {/* MCQ Options Configurator with Add/Remove Option controls */}
                    {!['SHORT_ANSWER', 'LONG_ANSWER'].includes(inlineQuestion.questionType) && (
                      <div className="space-y-2 pt-1 border-t border-gray-200">
                        <div className="flex items-center justify-between">
                          <label className="block font-bold text-gray-700 text-xs">
                            Answer Options & Correct Answer Selection:
                            <span className="font-normal text-gray-500 text-[11px] ml-1.5">
                              {inlineQuestion.questionType === 'MCQ_MULTIPLE'
                                ? '(Check all correct options)'
                                : '(Select radio for correct answer)'}
                            </span>
                          </label>

                          {inlineQuestion.questionType !== 'TRUE_FALSE' && (
                            <button
                              type="button"
                              onClick={handleAddOption}
                              className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 hover:underline"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add Another Option</span>
                            </button>
                          )}
                        </div>

                        <div className="space-y-2">
                          {inlineQuestion.options.map((opt, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-md bg-gray-200 text-gray-800 font-mono font-bold text-xs flex items-center justify-center flex-shrink-0">
                                {opt.optionKey}
                              </span>

                              {inlineQuestion.questionType === 'MCQ_MULTIPLE' ? (
                                <input
                                  type="checkbox"
                                  checked={opt.isCorrect}
                                  onChange={() => {
                                    setInlineQuestion({
                                      ...inlineQuestion,
                                      options: inlineQuestion.options.map((o, i) =>
                                        i === idx ? { ...o, isCorrect: !o.isCorrect } : o
                                      ),
                                    });
                                  }}
                                  title="Mark as correct answer"
                                  className="h-4 w-4 rounded text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                                />
                              ) : (
                                <input
                                  type="radio"
                                  name="inline-correct-option"
                                  checked={opt.isCorrect}
                                  onChange={() => {
                                    setInlineQuestion({
                                      ...inlineQuestion,
                                      options: inlineQuestion.options.map((o, i) => ({
                                        ...o,
                                        isCorrect: i === idx,
                                      })),
                                    });
                                  }}
                                  title="Mark as correct answer"
                                  className="h-4 w-4 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                                />
                              )}

                              <input
                                type="text"
                                placeholder={`Enter text for Option ${opt.optionKey}...`}
                                value={opt.optionText}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setInlineQuestion({
                                    ...inlineQuestion,
                                    options: inlineQuestion.options.map((o, i) =>
                                      i === idx ? { ...o, optionText: val } : o
                                    ),
                                  });
                                }}
                                className={`flex-1 p-2 text-xs rounded-lg border bg-white ${
                                  opt.isCorrect ? 'border-emerald-400 bg-emerald-50/40 font-semibold' : 'border-gray-300'
                                }`}
                              />

                              {opt.isCorrect && (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded whitespace-nowrap">
                                  Correct
                                </span>
                              )}

                              {inlineQuestion.questionType !== 'TRUE_FALSE' && inlineQuestion.options.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOption(idx)}
                                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                                  title="Remove this option"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Explanation */}
                    <div>
                      <label className="block font-bold text-gray-700 mb-1 text-[11px]">
                        Explanation / Solution Breakdown (Optional):
                      </label>
                      <input
                        type="text"
                        placeholder="Explanation displayed to candidate during evaluation review..."
                        value={inlineQuestion.explanation}
                        onChange={(e) => setInlineQuestion({ ...inlineQuestion, explanation: e.target.value })}
                        className="w-full p-2 text-xs rounded-lg border border-gray-300 bg-white"
                      />
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                      <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium">
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Will save to Question Bank & attach to this exam</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100"
                        >
                          {editingQuestionId ? 'Cancel' : 'Reset'}
                        </button>

                        <Button
                          size="sm"
                          type="button"
                          variant="primary"
                          loading={creatingInlineQuestion}
                          onClick={handleSaveExamQuestion}
                        >
                          {editingQuestionId ? (
                            <>
                              <Save className="w-4 h-4" />
                              <span>Update & Save Question</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-4 h-4" />
                              <span>Create & Add to this Exam</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB: BULK UPLOAD QUESTIONS DIRECTLY INTO THIS EXAM */}
                {questionMode === 'BULK' && (
                  <div className="space-y-3 p-1">
                    <BulkUploadPanel
                      entityType="questions"
                      titleOverride="Bulk Upload Questions for This Examination (Excel / CSV)"
                      existingCount={wizardForm.selectedQuestionIds.length}
                      itemLabel="attached to exam"
                      fixedDefaults={{
                        courseId: wizardForm.courseId || '',
                        examId: editingExamId || '',
                        examOnly: true,
                        marks: wizardForm.marksPerQuestion || '1',
                        negativeMarks: wizardForm.negativeMarks || '0',
                      }}
                      contextOptions={{
                        courses,
                        classes: curriculumClasses.map((c) => ({ value: c.name, label: c.name })),
                        subjects: curriculumSubjects,
                      }}
                      onSuccess={async (res) => {
                        const importedList = Array.isArray(res?.importedQuestions) ? res.importedQuestions : [];
                        const newIds = Array.isArray(res?.createdIds) ? res.createdIds : [];
                        if (importedList.length > 0) {
                          setQuestions((prev) => {
                            const existingSet = new Set(prev.map((q) => q.id));
                            const fresh = importedList.filter((q) => !existingSet.has(q.id));
                            return [...fresh, ...prev];
                          });
                        }
                        if (newIds.length > 0) {
                          setWizardForm((prev) => {
                            const merged = Array.from(new Set([...(prev.selectedQuestionIds || []), ...newIds]));
                            const totalNeeded = Math.max(merged.length, parseInt(prev.totalQuestionsCount || '1', 10));
                            return {
                              ...prev,
                              selectedQuestionIds: merged,
                              totalQuestionsCount: String(totalNeeded),
                            };
                          });
                          setWizardBulkUploadedCount((prev) => prev + Number(res?.importedCount || newIds.length));
                        }
                        await loadData();
                      }}
                    />
                  </div>
                )}

                {/* TAB 3: SELECTED QUESTIONS FOR THIS SPECIFIC EXAM */}
                {questionMode === 'SELECTED' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs">
                      <div>
                        <span className="font-bold text-emerald-950">
                          {wizardForm.selectedQuestionIds.length} Questions Attached to Exam
                        </span>
                        <p className="text-[11px] text-emerald-700 mt-0.5">
                          Calculated Total Marks: {' '}
                          <span className="font-extrabold text-emerald-950">
                            {wizardForm.selectedQuestionIds.reduce((sum, id) => {
                              const q = questions.find(item => item.id === id);
                              return sum + (q?.marks ? parseFloat(q.marks) : 1.0);
                            }, 0).toFixed(2)} Marks
                          </span>
                        </p>
                      </div>

                      {wizardForm.selectedQuestionIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const calculatedTotal = wizardForm.selectedQuestionIds.reduce((sum, id) => {
                              const q = questions.find(item => item.id === id);
                              return sum + (q?.marks ? parseFloat(q.marks) : 1.0);
                            }, 0);
                            setWizardForm(prev => ({
                              ...prev,
                              totalMarks: String(calculatedTotal || prev.totalMarks),
                            }));
                          }}
                          className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition"
                        >
                          Sync Exam Total Marks
                        </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto space-y-2 border border-gray-200 rounded-xl p-3 bg-gray-50">
                      {wizardForm.selectedQuestionIds.length === 0 ? (
                        <div className="p-8 text-center text-gray-400">
                          <HelpCircle className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                          <p className="text-xs font-semibold text-gray-600">No questions selected for this exam yet</p>
                          <p className="text-[11px] text-gray-400 mt-1">
                            Use the &ldquo;Select from Question Bank&rdquo; tab or &ldquo;Create Questions Myself&rdquo; tab to add questions.
                          </p>
                        </div>
                      ) : (
                        wizardForm.selectedQuestionIds.map((id, index) => {
                          const q = questions.find(item => item.id === id);
                          if (!q) return null;
                          return (
                            <div
                              key={id}
                              className="p-3 bg-white rounded-lg border border-gray-200 flex items-start justify-between gap-3 shadow-2xs"
                            >
                              <div className="flex items-start gap-2.5 flex-1">
                                <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                                  {index + 1}
                                </span>

                                <div className="space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-[10px] font-bold text-gray-700 bg-gray-100 px-1.5 py-0.2 rounded">
                                      {q.questionCode}
                                    </span>
                                    <Badge variant="default" size="sm">+{q.marks} Marks</Badge>
                                    {q.topic && (
                                      <span className="text-[10px] text-gray-500 font-medium bg-gray-50 px-1.5 py-0.2 rounded border border-gray-100">
                                        {q.topic}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs font-medium text-gray-900 leading-snug">
                                    <FormattedQuestionText text={q.questionText} />
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditQuestion(q)}
                                  className="px-2 py-1 text-[10px] font-semibold rounded-md border border-purple-200 text-purple-700 bg-purple-50 hover:bg-purple-100 transition whitespace-nowrap flex items-center gap-1"
                                  title="Edit this question to fix any mistake"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleQuestion(id)}
                                  className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition"
                                  title="Remove question from this exam"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Assignment Target */}
            {wizardStep === 3 && (() => {
              const courseStudents = students.filter(s =>
                !wizardForm.courseId ||
                String(s.courseId) === String(wizardForm.courseId) ||
                s.enrollments?.some(en => String(en.courseId) === String(wizardForm.courseId))
              );
              const subStudents = students.filter(s => {
                const activeSubs = s.subscriptions || [];
                if (activeSubs.length === 0) return false;
                if (!wizardForm.targetPlanId) return true;
                return activeSubs.some(sub => String(sub.planId || sub.plan?.id) === String(wizardForm.targetPlanId));
              });
              const filteredCandidateStudents = students.filter(s => {
                if (candidateCourseFilter !== 'ALL') {
                  const matchesC = String(s.courseId) === String(candidateCourseFilter) ||
                    s.enrollments?.some(en => String(en.courseId) === String(candidateCourseFilter));
                  if (!matchesC) return false;
                }
                if (candidatePlanFilter !== 'ALL') {
                  const activeSubs = s.subscriptions || [];
                  if (candidatePlanFilter === 'ANY_ACTIVE') {
                    if (activeSubs.length === 0) return false;
                  } else if (!activeSubs.some(sub => String(sub.planId || sub.plan?.id) === String(candidatePlanFilter))) {
                    return false;
                  }
                }
                if (candidateSearch.trim()) {
                  const q = candidateSearch.toLowerCase();
                  return (
                    s.fullName?.toLowerCase().includes(q) ||
                    s.studentId?.toLowerCase().includes(q) ||
                    s.user?.email?.toLowerCase().includes(q)
                  );
                }
                return true;
              });

              return (
                <div className="space-y-4 animate-fade-in">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900">Step 3: Candidate Assignment</h4>
                    <p className="text-[11px] text-gray-500">
                      Assign this exam to all students enrolled in the course, all students on a subscription plan, or specific selected students.
                    </p>
                  </div>

                  {/* 3 Candidate Selection Modes */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setWizardForm(prev => ({ ...prev, candidateMode: 'COURSE' }))}
                      className={`p-3 rounded-xl border-2 text-left transition-all ${
                        wizardForm.candidateMode === 'COURSE'
                          ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                          : 'border-gray-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-emerald-700 text-white">
                          Course
                        </span>
                        {wizardForm.candidateMode === 'COURSE' && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                      </div>
                      <p className="font-bold text-xs text-gray-900">All Students in Course</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">{courseStudents.length} matching student(s)</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWizardForm(prev => ({ ...prev, candidateMode: 'SUBSCRIPTION' }))}
                      className={`p-3 rounded-xl border-2 text-left transition-all ${
                        wizardForm.candidateMode === 'SUBSCRIPTION'
                          ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                          : 'border-gray-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-purple-700 text-white">
                          Subscription
                        </span>
                        {wizardForm.candidateMode === 'SUBSCRIPTION' && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                      </div>
                      <p className="font-bold text-xs text-gray-900">By Subscription Model</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">{subStudents.length} active subscriber(s)</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setWizardForm(prev => ({ ...prev, candidateMode: 'SELECTED_STUDENTS' }))}
                      className={`p-3 rounded-xl border-2 text-left transition-all ${
                        wizardForm.candidateMode === 'SELECTED_STUDENTS'
                          ? 'border-emerald-600 bg-emerald-50/70 shadow-xs'
                          : 'border-gray-200 bg-white hover:border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-blue-700 text-white">
                          Individual
                        </span>
                        {wizardForm.candidateMode === 'SELECTED_STUDENTS' && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                      </div>
                      <p className="font-bold text-xs text-gray-900">Selected Student(s)</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {wizardForm.selectedStudentIds?.length || 0} selected manually
                      </p>
                    </button>
                  </div>

                  {/* Mode 1 Details: Course Enrolled Students */}
                  {wizardForm.candidateMode === 'COURSE' && (
                    <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-950 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-xs">
                          Target Course: {courses.find(c => String(c.id) === String(wizardForm.courseId))?.name || 'Selected Course'}
                        </p>
                        <span className="text-[11px] font-bold bg-white px-2 py-0.5 rounded border border-emerald-200">
                          {courseStudents.length} Student(s) Enrolled
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-800">
                        All verified students enrolled in this course will automatically receive access to this examination.
                      </p>
                      {courseStudents.length > 0 && (
                        <div className="max-h-36 overflow-y-auto bg-white/80 rounded-lg border border-emerald-100 p-2 space-y-1">
                          {courseStudents.map(st => (
                            <div key={st.id} className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-white border border-gray-100">
                              <span className="font-semibold text-gray-900">
                                {st.fullName} <span className="font-mono text-emerald-700">({st.studentId})</span>
                              </span>
                              <span className="text-gray-500">{st.classLevel || 'Active'}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Mode 2 Details: Subscription Plan Students */}
                  {wizardForm.candidateMode === 'SUBSCRIPTION' && (
                    <div className="p-4 bg-purple-50 rounded-xl border border-purple-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <label className="text-xs font-bold text-purple-950">
                          Select Subscription Plan Model:
                        </label>
                        <span className="text-[11px] font-bold bg-white text-purple-900 px-2.5 py-0.5 rounded border border-purple-200">
                          {subStudents.length} Subscribed Student(s)
                        </span>
                      </div>

                      <select
                        value={wizardForm.targetPlanId}
                        onChange={(e) => setWizardForm(prev => ({ ...prev, targetPlanId: e.target.value }))}
                        className="w-full p-2.5 text-xs rounded-lg border border-purple-300 bg-white font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="">All Active Subscription Plans (Any Plan)</option>
                        {plans.map(p => (
                          <option key={p.id} value={String(p.id)}>
                            {p.name} ({p.code}) — ₹{p.price} / {p.durationDays} Days
                          </option>
                        ))}
                      </select>

                      {subStudents.length > 0 ? (
                        <div className="max-h-36 overflow-y-auto bg-white/80 rounded-lg border border-purple-100 p-2 space-y-1">
                          {subStudents.map(st => (
                            <div key={st.id} className="flex items-center justify-between text-[11px] px-2 py-1 rounded bg-white border border-gray-100">
                              <span className="font-semibold text-gray-900">
                                {st.fullName} <span className="font-mono text-purple-700">({st.studentId})</span>
                              </span>
                              <span className="text-purple-800 font-medium">
                                {st.subscriptions?.map(sub => sub.plan?.name).filter(Boolean).join(', ') || 'Subscribed'}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-purple-800 italic">
                          No students currently hold an active subscription for this selection. Future subscribers matching this plan will gain access automatically.
                        </p>
                      )}
                    </div>
                  )}

                  {/* Mode 3 Details: Select Particular / Specific Students */}
                  {wizardForm.candidateMode === 'SELECTED_STUDENTS' && (
                    <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-gray-900">
                          Choose Individual or Filtered Students ({wizardForm.selectedStudentIds?.length || 0} selected)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const visibleIds = filteredCandidateStudents.map(s => s.id);
                              setWizardForm(prev => ({
                                ...prev,
                                selectedStudentIds: Array.from(new Set([...(prev.selectedStudentIds || []), ...visibleIds])),
                              }));
                            }}
                            className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
                          >
                            Select All ({filteredCandidateStudents.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setWizardForm(prev => ({ ...prev, selectedStudentIds: [] }))}
                            className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-100"
                          >
                            Clear All
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                          <input
                            type="text"
                            placeholder="Search name, Student ID, email..."
                            value={candidateSearch}
                            onChange={(e) => setCandidateSearch(e.target.value)}
                            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
                          />
                        </div>
                        <select
                          value={candidateCourseFilter}
                          onChange={(e) => setCandidateCourseFilter(e.target.value)}
                          className="px-2.5 py-1.5 text-xs bg-white border border-gray-300 rounded-lg"
                        >
                          <option value="ALL">Filter: All Courses</option>
                          {courses.map(c => (
                            <option key={c.id} value={String(c.id)}>{c.name}</option>
                          ))}
                        </select>
                        <select
                          value={candidatePlanFilter}
                          onChange={(e) => setCandidatePlanFilter(e.target.value)}
                          className="px-2.5 py-1.5 text-xs bg-white border border-gray-300 rounded-lg"
                        >
                          <option value="ALL">Filter: All Subscriptions</option>
                          <option value="ANY_ACTIVE">Any Active Subscription</option>
                          {plans.map(p => (
                            <option key={p.id} value={String(p.id)}>{p.name}</option>
                          ))}
                        </select>
                      </div>

                      <div className="max-h-52 overflow-y-auto space-y-1.5 border border-gray-200 rounded-lg bg-white p-2">
                        {filteredCandidateStudents.length === 0 ? (
                          <p className="text-xs text-gray-400 text-center py-4">No students match the current filter.</p>
                        ) : (
                          filteredCandidateStudents.map(st => {
                            const isSelected = (wizardForm.selectedStudentIds || []).includes(st.id);
                            return (
                              <label
                                key={st.id}
                                className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer text-xs transition-all ${
                                  isSelected ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-gray-100 hover:bg-gray-50'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {
                                      setWizardForm(prev => {
                                        const curr = prev.selectedStudentIds || [];
                                        return {
                                          ...prev,
                                          selectedStudentIds: isSelected
                                            ? curr.filter(id => id !== st.id)
                                            : [...curr, st.id],
                                        };
                                      });
                                    }}
                                    className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                                  />
                                  <div className="truncate">
                                    <span className="font-bold text-gray-900">{st.fullName}</span>{' '}
                                    <span className="font-mono text-[11px] text-emerald-700">({st.studentId})</span>
                                    <span className="block text-[10px] text-gray-500 truncate">
                                      {st.course?.name || 'No Course'} • {st.user?.email}
                                    </span>
                                  </div>
                                </div>
                                {st.subscriptions && st.subscriptions.length > 0 && (
                                  <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full flex-shrink-0">
                                    {st.subscriptions[0].plan?.name || 'Subscribed'}
                                  </span>
                                )}
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  <Input
                    label="Allowed Attempt Limit"
                    type="number"
                    value={wizardForm.allowedAttempts}
                    onChange={(e) => setWizardForm({ ...wizardForm, allowedAttempts: e.target.value })}
                    helperText="Standard limit is 1 attempt. Subsequent attempts require retake approval."
                  />
                </div>
              );
            })()}

            {/* Step 4: Schedule & Timing */}
            {wizardStep === 4 && (() => {
              const durNum = Math.max(1, parseInt(wizardForm.durationMinutes, 10) || 45);
              const minEndAt = wizardForm.startAt ? computeAutoEndAt(wizardForm.startAt, durNum) : '';
              const scheduleError = getScheduleValidationError();
              return (
                <div className="space-y-4 animate-fade-in">
                  <h4 className="text-sm font-bold text-gray-900">Step 4: Examination Timing</h4>
                  <Input
                    label="Official Duration (Minutes)"
                    type="number"
                    min="1"
                    required
                    value={wizardForm.durationMinutes}
                    onChange={(e) => handleDurationChange(e.target.value)}
                    helperText="Authoritative server countdown duration for candidate attempts."
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="wizard-start-at" className="block text-sm font-medium text-gray-700">
                          Window Start Date / Time (Optional)
                        </label>
                        {wizardForm.startAt && (
                          <button
                            type="button"
                            onClick={() => handleStartAtChange('')}
                            className="text-[11px] font-semibold text-gray-500 hover:text-red-600 cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <Input
                        id="wizard-start-at"
                        type="datetime-local"
                        value={wizardForm.startAt}
                        onChange={(e) => handleStartAtChange(e.target.value)}
                        helperText="Leave blank for open/immediate availability."
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label htmlFor="wizard-end-at" className="block text-sm font-medium text-gray-700">
                          Window Expiration Date / Time (Optional)
                        </label>
                        <div className="flex items-center gap-2">
                          {wizardForm.startAt && minEndAt && wizardForm.endAt !== minEndAt && (
                            <button
                              type="button"
                              onClick={() => {
                                setEndAtAutoSynced(true);
                                setWizardForm((prev) => ({ ...prev, endAt: minEndAt }));
                              }}
                              className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                            >
                              Set +{durNum}m
                            </button>
                          )}
                          {wizardForm.endAt && (
                            <button
                              type="button"
                              onClick={() => handleEndAtChange('')}
                              className="text-[11px] font-semibold text-gray-500 hover:text-red-600 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <Input
                        id="wizard-end-at"
                        type="datetime-local"
                        min={minEndAt || undefined}
                        value={wizardForm.endAt}
                        onChange={(e) => handleEndAtChange(e.target.value)}
                        aria-invalid={scheduleError ? 'true' : 'false'}
                        error={scheduleError || undefined}
                        helperText={
                          !scheduleError
                            ? wizardForm.startAt && minEndAt
                              ? `Auto-follows start time (+${durNum} min minimum: ${minEndAt.replace('T', ' ')}). Longer windows are allowed, or clear to keep open-ended.`
                              : 'Auto-sets from Start Date & Time once chosen, or clear to keep open-ended.'
                            : undefined
                        }
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Step 5: Academic Rules & Scoring */}
            {wizardStep === 5 && (
              <div className="space-y-4 animate-fade-in">
                <h4 className="text-sm font-bold text-gray-900">Step 5: Scoring Rules & Randomization</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Input
                    label="Total Marks"
                    type="number"
                    value={wizardForm.totalMarks}
                    onChange={(e) => setWizardForm({ ...wizardForm, totalMarks: e.target.value })}
                  />
                  <Input
                    label={`Passing Threshold (Max: ${wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))} Marks)`}
                    type="number"
                    max={parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || undefined}
                    value={wizardForm.passMarks}
                    onChange={(e) => {
                      const val = e.target.value;
                      const maxM = parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0;
                      if (val !== '' && !isNaN(val) && maxM > 0 && parseFloat(val) > maxM) {
                        setWizardForm({ ...wizardForm, passMarks: String(maxM) });
                      } else {
                        setWizardForm({ ...wizardForm, passMarks: val });
                      }
                    }}
                    helperText={
                      parseFloat(wizardForm.passMarks || '0') > (parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0)
                        ? `Passing marks cannot exceed total marks (${wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))} Marks)`
                        : undefined
                    }
                    error={parseFloat(wizardForm.passMarks || '0') > (parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0)}
                  />
                </div>

                <div className="space-y-3 pt-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardForm.negativeMarking}
                      onChange={(e) => setWizardForm({ ...wizardForm, negativeMarking: e.target.checked })}
                      className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                    />
                    <span className="text-gray-800 font-medium">Enable Negative Marking (-0.25 per wrong MCQ)</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardForm.questionRandomization}
                      onChange={(e) => setWizardForm({ ...wizardForm, questionRandomization: e.target.checked })}
                      className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                    />
                    <span className="text-gray-800 font-medium">Randomize Question Order per Candidate Attempt</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardForm.optionRandomization}
                      onChange={(e) => setWizardForm({ ...wizardForm, optionRandomization: e.target.checked })}
                      className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                    />
                    <span className="text-gray-800 font-medium">Randomize Option Choices (A, B, C, D)</span>
                  </label>

                  <div className="mt-3 p-4 rounded-xl border border-gray-200 bg-gray-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1 flex-1">
                      <div id="wizard-result-vis-label" className="font-bold text-gray-900 text-xs flex items-center gap-1.5">
                        {wizardForm.showImmediateResult ? (
                          <Eye className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-amber-700" />
                        )}
                        <span>Immediate Result &amp; Marks Visibility</span>
                      </div>
                      <p id="wizard-result-vis-desc" className="text-[11px] text-gray-600 leading-relaxed">
                        {wizardForm.showImmediateResult
                          ? 'ON — Candidates see their marks and score card immediately upon submission (unless subjective questions need manual grading).'
                          : 'OFF — Marks remain hidden from candidates after submission until checked and released by an Exam Controller, Teacher, or Admin.'}
                      </p>
                    </div>

                    <label
                      htmlFor="wizard-show-immediate-result"
                      className="inline-flex items-center gap-2.5 cursor-pointer select-none flex-shrink-0"
                    >
                      <input
                        id="wizard-show-immediate-result"
                        type="checkbox"
                        role="switch"
                        aria-labelledby="wizard-result-vis-label"
                        aria-describedby="wizard-result-vis-desc"
                        aria-checked={Boolean(wizardForm.showImmediateResult)}
                        checked={Boolean(wizardForm.showImmediateResult)}
                        onChange={(e) => setWizardForm({ ...wizardForm, showImmediateResult: e.target.checked })}
                        className="sr-only peer"
                      />
                      <span className="relative inline-flex h-6 w-11 items-center rounded-full bg-gray-300 transition-colors peer-checked:bg-emerald-700 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-700 after:content-[''] after:inline-block after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow-xs after:transition-transform after:translate-x-0.5 peer-checked:after:translate-x-5" />
                      <span className={`text-xs font-bold ${wizardForm.showImmediateResult ? 'text-emerald-800' : 'text-amber-800'}`}>
                        {wizardForm.showImmediateResult ? 'ON (Show Immediately)' : 'OFF (Hold Until Checked)'}
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Step 6: Security Policy */}
            {wizardStep === 6 && (
              <div className="space-y-4 animate-fade-in">
                <h4 className="text-sm font-bold text-gray-900">Step 6: Anti-Cheat & Monitoring Configuration</h4>

                <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-200">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardForm.security.fullscreenRequired}
                      onChange={(e) => setWizardForm({
                        ...wizardForm,
                        security: { ...wizardForm.security, fullscreenRequired: e.target.checked }
                      })}
                      className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                    />
                    <span className="font-semibold text-gray-900">Require Continuous Fullscreen</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardForm.security.tabSwitchDetection}
                      onChange={(e) => setWizardForm({
                        ...wizardForm,
                        security: { ...wizardForm.security, tabSwitchDetection: e.target.checked }
                      })}
                      className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                    />
                    <span className="font-semibold text-gray-900">Track Browser Tab Switching & Window Blur</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wizardForm.security.autoSubmitOnViolation}
                      onChange={(e) => setWizardForm({
                        ...wizardForm,
                        security: { ...wizardForm.security, autoSubmitOnViolation: e.target.checked }
                      })}
                      className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
                    />
                    <span className="font-semibold text-gray-900">Auto-Submit Attempt on Reaching Violation Threshold</span>
                  </label>
                </div>

                <Input
                  label="Maximum Permitted Security Violations"
                  type="number"
                  value={wizardForm.security.maxViolations}
                  onChange={(e) => setWizardForm({
                    ...wizardForm,
                    security: { ...wizardForm.security, maxViolations: e.target.value }
                  })}
                  helperText="Attempt will be terminated if this count is exceeded."
                />
              </div>
            )}

            {/* Step 7: Review & Publish */}
            {wizardStep === 7 && (
              <div className="space-y-4 animate-fade-in">
                <h4 className="text-sm font-bold text-gray-900">Step 7: Review Examination Configuration</h4>

                <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                  <div className="flex justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-gray-500">Exam Title:</span>
                    <span className="font-bold text-gray-900">{wizardForm.title || 'Untitled Assessment'}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-gray-500">Duration:</span>
                    <span className="font-bold text-emerald-800">{wizardForm.durationMinutes} Minutes</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-gray-500">Question Blueprint:</span>
                    <span className="font-bold text-emerald-800 font-mono">
                      {wizardForm.totalQuestionsCount} Questions × {wizardForm.marksPerQuestion}M each
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-gray-500">Attached Questions:</span>
                    <span className={`font-bold ${
                      wizardForm.selectedQuestionIds.length >= parseInt(wizardForm.totalQuestionsCount || '0', 10)
                        ? 'text-emerald-700'
                        : 'text-amber-600'
                    }`}>
                      {wizardForm.selectedQuestionIds.length} of {wizardForm.totalQuestionsCount} Questions Attached
                    </span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-gray-500">Total Marks:</span>
                    <span className="font-bold text-gray-900 font-mono">{wizardForm.totalMarks} Marks</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-gray-500">Passing Threshold:</span>
                    <span className="font-bold text-gray-900 font-mono">{wizardForm.passMarks} Marks</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-200 pb-1.5">
                    <span className="text-gray-500">Result &amp; Marks Release:</span>
                    <span className={`font-bold ${wizardForm.showImmediateResult ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {wizardForm.showImmediateResult ? 'Immediate Auto-Show' : 'Hidden Until Checked by Controller / Teacher'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Anti-Cheat Policy:</span>
                    <span className="font-bold text-red-600">
                      Fullscreen & Max {wizardForm.security.maxViolations} Violations
                    </span>
                  </div>
                </div>

                {currentUser?.role === 'EXAM_CONTROLLER' && (
                  <div className="p-3.5 bg-purple-50 rounded-xl border border-purple-200 text-purple-900 text-xs">
                    <p className="font-bold">Exam Allocation Submission Notice:</p>
                    <p className="mt-0.5">
                      Submitting this examination will bundle the selected questions and create an allocation request to administrators. Once allocated to you by an Admin or Super Admin, you will be able to take and conduct this examination.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Navigation Buttons: Responsive & Validated */}
            <div className="flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-3 pt-4 border-t border-gray-100">
              {wizardStep > 1 ? (
                <Button variant="outline" size="sm" onClick={() => setWizardStep(prev => prev - 1)}>
                  <ArrowLeft className="w-4 h-4 mr-1" />
                  Previous Step
                </Button>
              ) : (
                <div className="hidden sm:block"></div>
              )}

              {wizardStep < 7 ? (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {wizardStep === 2 && wizardForm.selectedQuestionIds.length < parseInt(wizardForm.totalQuestionsCount || '1', 10) && (
                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg text-center">
                      Attach all {wizardForm.totalQuestionsCount} questions to continue ({wizardForm.selectedQuestionIds.length}/{wizardForm.totalQuestionsCount})
                    </span>
                  )}
                  <Button
                    size="sm"
                    disabled={
                      (wizardStep === 1 && (
                        !wizardForm.title.trim() ||
                        parseInt(wizardForm.totalQuestionsCount || '0', 10) < 1 ||
                        parseFloat(wizardForm.passMarks || '0') > (parseFloat(wizardForm.totalMarks || (parseInt(wizardForm.totalQuestionsCount || 0, 10) * parseFloat(wizardForm.marksPerQuestion || 0))) || 0)
                      )) ||
                      (wizardStep === 2 && wizardForm.selectedQuestionIds.length < parseInt(wizardForm.totalQuestionsCount || '1', 10)) ||
                      (wizardStep === 4 && Boolean(getScheduleValidationError()))
                    }
                    onClick={() => setWizardStep(prev => prev + 1)}
                  >
                    Next Step
                    <ArrowRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  {wizardForm.selectedQuestionIds.length < parseInt(wizardForm.totalQuestionsCount || '1', 10) && (
                    <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg text-center">
                      Missing {parseInt(wizardForm.totalQuestionsCount || '1', 10) - wizardForm.selectedQuestionIds.length} question(s)
                    </span>
                  )}
                  <Button
                    size="sm"
                    variant="success"
                    loading={creating}
                    disabled={wizardForm.selectedQuestionIds.length < parseInt(wizardForm.totalQuestionsCount || '1', 10)}
                    onClick={handlePublishExam}
                  >
                    {editingExamId
                      ? 'Save Changes & Update Exam'
                      : currentUser?.role === 'EXAM_CONTROLLER'
                      ? 'Submit Exam Allocation Request'
                      : 'Publish Examination Live'}
                    <CheckCircle className="w-4 h-4 ml-1.5" />
                  </Button>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Responsive Small Window on Exam Creation Success */}
      {createdExamModal.open && (
        <Modal
          isOpen={createdExamModal.open}
          onClose={() => setCreatedExamModal({ open: false, exam: null })}
          title={createdExamModal.isEdit ? "Examination Updated Successfully" : "Examination Successfully Created"}
          maxWidth="max-w-md"
        >
          <div className="space-y-4 text-center py-1 sm:py-2">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto shadow-xs">
              <CheckCircle className="w-6 h-6 sm:w-8 sm:h-8" />
            </div>

            <div>
              <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
                {createdExamModal.exam?.examCode || 'EXAM-LIVE'}
              </span>
              <h3 className="text-sm sm:text-base font-bold text-gray-900 mt-2 leading-snug">
                {createdExamModal.exam?.title}
              </h3>
              <p className="text-xs text-gray-500 mt-1">
                {createdExamModal.isEdit
                  ? 'Your examination parameters, pass marks, and questions have been updated successfully.'
                  : currentUser?.role === 'EXAM_CONTROLLER'
                  ? 'Your examination questions have been prepared and submitted for administrator allocation.'
                  : 'Your examination has been created and scheduled live in the platform.'}
              </p>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 text-xs space-y-2 text-left">
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Total Questions:</span>
                <span className="font-bold text-gray-900 font-mono">
                  {createdExamModal.exam?.examQuestions?.length || wizardForm.selectedQuestionIds.length} Questions
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Total Marks:</span>
                <span className="font-bold text-emerald-800 font-mono">
                  {createdExamModal.exam?.totalMarks || wizardForm.totalMarks} Marks
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Duration:</span>
                <span className="font-bold text-gray-900 font-mono">
                  {createdExamModal.exam?.durationMinutes || wizardForm.durationMinutes} Minutes
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-gray-500">Passing Threshold:</span>
                <span className="font-bold text-gray-900 font-mono">
                  {createdExamModal.exam?.passMarks || wizardForm.passMarks} Marks
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
              <Link
                href="/admin/live-exams"
                className="w-full sm:flex-1 py-2 px-3 text-xs font-bold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center gap-1.5 transition shadow-xs"
                onClick={() => setCreatedExamModal({ open: false, exam: null })}
              >
                <Activity className="w-3.5 h-3.5 text-red-300 animate-pulse" />
                <span>Go to Live Monitor</span>
              </Link>

              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => setCreatedExamModal({ open: false, exam: null })}
              >
                Close Window
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Deletion Modal with Time Options */}
      <DeleteConfirmModal
        isOpen={deleteExamModal.open}
        onClose={() => !deletingExam && setDeleteExamModal({ open: false, exam: null })}
        onConfirm={confirmDeleteExam}
        title="Delete Examination"
        itemName={deleteExamModal.exam ? `${deleteExamModal.exam.title} (${deleteExamModal.exam.examCode})` : ''}
        itemType="examination"
        warningText="Deleting this examination will purge its scheduling, question sets, and student allocations. Select your required authoritative time option below."
        loading={deletingExam}
      />

      {/* Bulk Examination Deletion Modal */}
      <DeleteConfirmModal
        isOpen={bulkDeleteOpen}
        onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
        onConfirm={handleBulkDeleteExams}
        title={`Bulk Delete ${selectedExamIds.length} Examination${selectedExamIds.length === 1 ? '' : 's'}`}
        itemName={`${selectedExamIds.length} selected examination(s)`}
        itemType="examinations"
        warningText={`You are about to delete or archive ${selectedExamIds.length} selected examination(s) with their schedules and student allocations.`}
        loading={bulkDeleting}
      />

      {/* Bulk Upload Examinations Metadata Modal */}
      <BulkUploadModal
        isOpen={bulkExamModalOpen}
        onClose={() => setBulkExamModalOpen(false)}
        entityType="exams"
        title="Bulk Upload Examinations (Excel / CSV)"
        existingCount={exams.length}
        itemLabel="exams"
        contextOptions={{ courses }}
        onSuccess={loadData}
      />

      {/* Direct Bulk Upload Questions Into Selected Existing Exam */}
      <BulkUploadModal
        isOpen={Boolean(bulkExamQuestionsTarget)}
        onClose={() => setBulkExamQuestionsTarget(null)}
        entityType="questions"
        title={
          bulkExamQuestionsTarget
            ? `Bulk Upload Questions → ${bulkExamQuestionsTarget.title} (${bulkExamQuestionsTarget.examCode})`
            : 'Bulk Upload Questions to Exam'
        }
        existingCount={bulkExamQuestionsTarget?._count?.examQuestions ?? 0}
        itemLabel="attached questions"
        fixedDefaults={
          bulkExamQuestionsTarget
            ? {
                examId: bulkExamQuestionsTarget.id,
                courseId: bulkExamQuestionsTarget.courseId || '',
                examOnly: true,
              }
            : {}
        }
        contextOptions={{
          courses,
          classes: curriculumClasses.map((c) => ({ value: c.name, label: c.name })),
          subjects: curriculumSubjects,
        }}
        onSuccess={loadData}
      />
    </div>
  );
}
