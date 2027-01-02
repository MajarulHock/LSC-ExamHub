// ============================================================
// LSC ExamHub - Staff & Exam Controller Assignment Management
// Assign Teachers to Students, Controllers to Students & Exams
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import {
  Users,
  UserCheck,
  ClipboardCheck,
  Search,
  Filter,
  Trash2,
  AlertCircle,
  CheckCircle,
  Clock,
  ShieldCheck,
  Plus,
  BookOpen,
  Calendar,
  Layers,
  GraduationCap,
  ArrowRight,
} from 'lucide-react';

export default function AssignmentsManagementPage() {
  const { user: currentUser, loading: authLoading } = useAuth();
  const router = useRouter();

  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isAdmin = currentUser?.role === 'ADMIN';
  const isBranchAdmin = currentUser?.role === 'BRANCH_ADMIN';
  const isAuthorized = isSuperAdmin || isAdmin || isBranchAdmin;

  // Active Tab: 'staff-students' | 'controller-exams'
  const [activeTab, setActiveTab] = useState('staff-students');

  // Assignment data lists
  const [staffStudentAssignments, setStaffStudentAssignments] = useState([]);
  const [controllerExamAssignments, setControllerExamAssignments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Reference lists for dropdowns / assignment modals
  const [staffUsers, setStaffUsers] = useState([]);
  const [allStudents, setAllStudents] = useState([]);
  const [allExams, setAllExams] = useState([]);

  // Search and filters
  const [searchStaffStudent, setSearchStaffStudent] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState('ALL');
  const [searchControllerExam, setSearchControllerExam] = useState('');

  // Modals state
  const [showAssignStaffModal, setShowAssignStaffModal] = useState(false);
  const [showAssignExamModal, setShowAssignExamModal] = useState(false);
  const [deleteModal, setDeleteModal] = useState({ open: false, type: '', item: null });

  // Modal forms
  const [staffStudentForm, setStaffStudentForm] = useState({
    staffId: '',
    studentIds: [],
    notes: '',
  });
  const [studentModalSearch, setStudentModalSearch] = useState('');

  const [controllerExamForm, setControllerExamForm] = useState({
    controllerId: '',
    examIds: [],
    notes: '',
  });
  const [examModalSearch, setExamModalSearch] = useState('');

  // Feedback and action loading
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [assignModalError, setAssignModalError] = useState('');
  const [selectedStaffAssignmentIds, setSelectedStaffAssignmentIds] = useState([]);
  const [selectedControllerAssignmentIds, setSelectedControllerAssignmentIds] = useState([]);
  const [bulkDeleteState, setBulkDeleteState] = useState({ open: false, type: '' });
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Load all assignments and reference data
  const loadData = async () => {
    setLoading(true);
    try {
      const [staffStudentRes, controllerExamRes, usersRes, studentsRes, examsRes] = await Promise.all([
        api.get('/assignments/staff-students', {}, { bypassCache: true }),
        api.get('/assignments/controller-exams', {}, { bypassCache: true }),
        api.get('/users?limit=200', {}, { bypassCache: true }),
        api.get('/students?compact=1&limit=300', {}, { bypassCache: true }),
        api.get('/exams', {}, { bypassCache: true }),
      ]);

      if (staffStudentRes.success && staffStudentRes.data) {
        setStaffStudentAssignments(staffStudentRes.data);
      }
      if (controllerExamRes.success && controllerExamRes.data) {
        setControllerExamAssignments(controllerExamRes.data);
      }
      if (usersRes.success && usersRes.data) {
        // Filter users who are TEACHER or EXAM_CONTROLLER
        const eligibleStaff = usersRes.data.filter((u) =>
          ['TEACHER', 'EXAM_CONTROLLER'].includes(u.role) && u.status === 'ACTIVE'
        );
        setStaffUsers(eligibleStaff);
      }
      if (studentsRes.success && studentsRes.data) {
        setAllStudents(studentsRes.data);
      }
      if (examsRes.success && examsRes.data) {
        setAllExams(examsRes.data);
      }
    } catch (err) {
      console.error('Failed to load assignments data:', err);
      setFeedback({ type: 'error', message: err.message || 'Failed to load assignments data.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && isAuthorized) {
      loadData();
    }
  }, [authLoading, isAuthorized]);

  // Auto clear feedback after 5s
  useEffect(() => {
    if (feedback.message) {
      const t = setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
      return () => clearTimeout(t);
    }
  }, [feedback]);

  // Filtered Staff-Student Assignments
  const filteredStaffStudentAssignments = useMemo(() => {
    return staffStudentAssignments.filter((a) => {
      const matchesRole =
        staffRoleFilter === 'ALL' || a.staff?.role === staffRoleFilter;

      const q = searchStaffStudent.toLowerCase().trim();
      const matchesSearch =
        !q ||
        a.student?.fullName?.toLowerCase().includes(q) ||
        a.student?.studentId?.toLowerCase().includes(q) ||
        a.staff?.name?.toLowerCase().includes(q) ||
        a.staff?.email?.toLowerCase().includes(q) ||
        a.assignedBy?.name?.toLowerCase().includes(q);

      return matchesRole && matchesSearch;
    });
  }, [staffStudentAssignments, searchStaffStudent, staffRoleFilter]);

  // Filtered Controller-Exam Assignments
  const filteredControllerExamAssignments = useMemo(() => {
    return controllerExamAssignments.filter((a) => {
      const q = searchControllerExam.toLowerCase().trim();
      return (
        !q ||
        a.exam?.title?.toLowerCase().includes(q) ||
        a.exam?.examCode?.toLowerCase().includes(q) ||
        a.controller?.name?.toLowerCase().includes(q) ||
        a.controller?.email?.toLowerCase().includes(q) ||
        a.assignedBy?.name?.toLowerCase().includes(q)
      );
    });
  }, [controllerExamAssignments, searchControllerExam]);

  // Filter students in modal
  const filteredStudentsInModal = useMemo(() => {
    const q = studentModalSearch.toLowerCase().trim();
    if (!q) return allStudents;
    return allStudents.filter(
      (s) =>
        s.fullName?.toLowerCase().includes(q) ||
        s.studentId?.toLowerCase().includes(q) ||
        s.user?.email?.toLowerCase().includes(q)
    );
  }, [allStudents, studentModalSearch]);

  // Filter exams in modal
  const filteredExamsInModal = useMemo(() => {
    const q = examModalSearch.toLowerCase().trim();
    if (!q) return allExams;
    return allExams.filter(
      (e) =>
        e.title?.toLowerCase().includes(q) ||
        e.examCode?.toLowerCase().includes(q) ||
        e.course?.name?.toLowerCase().includes(q)
    );
  }, [allExams, examModalSearch]);

  // Exam controllers list for modal
  const examControllers = useMemo(() => {
    return staffUsers.filter((u) => u.role === 'EXAM_CONTROLLER');
  }, [staffUsers]);

  // -------------------------------------------------------------
  // Submit: Assign Staff to Students
  // -------------------------------------------------------------
  const handleAssignStaffSubmit = async (e) => {
    e.preventDefault();
    setAssignModalError('');
    const validStaff = staffUsers.find((s) => String(s.id) === String(staffStudentForm.staffId));
    if (!staffStudentForm.staffId || !validStaff) {
      const msg = 'Please select a valid Staff Member (Teacher or Exam Controller) from the list.';
      setAssignModalError(msg);
      setFeedback({ type: 'error', message: msg });
      return;
    }
    if (staffStudentForm.studentIds.length === 0) {
      const msg = 'Please select at least one student for assignment.';
      setAssignModalError(msg);
      setFeedback({ type: 'error', message: msg });
      return;
    }

    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const res = await api.post('/assignments/staff-students', {
        staffId: parseInt(staffStudentForm.staffId, 10),
        studentIds: staffStudentForm.studentIds,
        notes: staffStudentForm.notes,
      });

      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setAssignModalError('');
        setShowAssignStaffModal(false);
        setStaffStudentForm({ staffId: '', studentIds: [], notes: '' });
        setStudentModalSearch('');
        loadData();
      }
    } catch (err) {
      setAssignModalError(err.message || 'Failed to assign staff.');
      setFeedback({ type: 'error', message: err.message || 'Failed to assign staff.' });
    } finally {
      setActionLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Submit: Assign Controller to Exams
  // -------------------------------------------------------------
  const handleAssignExamSubmit = async (e) => {
    e.preventDefault();
    setAssignModalError('');
    const validCtrl = examControllers.find((c) => String(c.id) === String(controllerExamForm.controllerId));
    if (!controllerExamForm.controllerId || !validCtrl) {
      const msg = 'Please select a valid Exam Controller from the list.';
      setAssignModalError(msg);
      setFeedback({ type: 'error', message: msg });
      return;
    }
    if (controllerExamForm.examIds.length === 0) {
      const msg = 'Please select at least one examination for assignment.';
      setAssignModalError(msg);
      setFeedback({ type: 'error', message: msg });
      return;
    }

    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const res = await api.post('/assignments/controller-exams', {
        controllerId: parseInt(controllerExamForm.controllerId, 10),
        examIds: controllerExamForm.examIds,
        notes: controllerExamForm.notes,
      });

      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setShowAssignExamModal(false);
        setControllerExamForm({ controllerId: '', examIds: [], notes: '' });
        setExamModalSearch('');
        loadData();
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to assign controller.' });
    } finally {
      setActionLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Delete Assignment
  // -------------------------------------------------------------
  const confirmDeleteAssignment = async () => {
    if (!deleteModal.item) return;
    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const endpoint =
        deleteModal.type === 'staff-student'
          ? `/assignments/staff-students/${deleteModal.item.id}`
          : `/assignments/controller-exams/${deleteModal.item.id}`;

      const res = await api.delete(endpoint);
      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setDeleteModal({ open: false, type: '', item: null });
        loadData();
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to remove assignment.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkDeleteAssignments = async () => {
    const isStaffTab = bulkDeleteState.type === 'staff-student';
    const ids = isStaffTab ? selectedStaffAssignmentIds : selectedControllerAssignmentIds;
    if (ids.length === 0) return;
    setBulkDeleting(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await executeBulkDelete({
        entityType: isStaffTab ? 'staff-assignments' : 'controller-assignments',
        ids,
        timeOption: 'IMMEDIATE',
      });
      if (res?.success) {
        setFeedback({ type: 'success', message: res.message || 'Selected assignments removed.' });
        setBulkDeleteState({ open: false, type: '' });
        if (isStaffTab) {
          setSelectedStaffAssignmentIds([]);
        } else {
          setSelectedControllerAssignmentIds([]);
        }
        loadData();
      } else {
        setFeedback({ type: 'error', message: res?.message || 'Bulk removal failed.' });
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to bulk remove assignments.' });
    } finally {
      setBulkDeleting(false);
    }
  };

  // Multi-select helpers for students modal
  const toggleStudentSelection = (id) => {
    setStaffStudentForm((prev) => {
      const exists = prev.studentIds.includes(id);
      return {
        ...prev,
        studentIds: exists ? prev.studentIds.filter((sId) => sId !== id) : [...prev.studentIds, id],
      };
    });
  };

  const selectAllFilteredStudents = () => {
    const ids = filteredStudentsInModal.map((s) => s.id);
    setStaffStudentForm((prev) => ({
      ...prev,
      studentIds: Array.from(new Set([...prev.studentIds, ...ids])),
    }));
  };

  const deselectAllFilteredStudents = () => {
    const idsToClear = new Set(filteredStudentsInModal.map((s) => s.id));
    setStaffStudentForm((prev) => ({
      ...prev,
      studentIds: prev.studentIds.filter((id) => !idsToClear.has(id)),
    }));
  };

  // Multi-select helpers for exams modal
  const toggleExamSelection = (id) => {
    setControllerExamForm((prev) => {
      const exists = prev.examIds.includes(id);
      return {
        ...prev,
        examIds: exists ? prev.examIds.filter((eId) => eId !== id) : [...prev.examIds, id],
      };
    });
  };

  const selectAllFilteredExams = () => {
    const ids = filteredExamsInModal.map((e) => e.id);
    setControllerExamForm((prev) => ({
      ...prev,
      examIds: Array.from(new Set([...prev.examIds, ...ids])),
    }));
  };

  const deselectAllFilteredExams = () => {
    const idsToClear = new Set(filteredExamsInModal.map((e) => e.id));
    setControllerExamForm((prev) => ({
      ...prev,
      examIds: prev.examIds.filter((id) => !idsToClear.has(id)),
    }));
  };

  // Role Badge Helper
  const renderRoleBadge = (role) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">
            Super Admin
          </span>
        );
      case 'ADMIN':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
            Admin
          </span>
        );
      case 'EXAM_CONTROLLER':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
            Exam Controller
          </span>
        );
      case 'TEACHER':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
            Teacher
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-gray-100 text-gray-800 border border-gray-200">
            {role}
          </span>
        );
    }
  };

  // Unauthorized Access Guard
  if (!authLoading && !isAuthorized) {
    return (
      <div className="p-8 max-w-2xl mx-auto text-center">
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 shadow-sm">
          <AlertCircle className="w-12 h-12 text-red-600 mx-auto mb-3" />
          <h2 className="text-xl font-bold text-red-900 mb-2">Access Restricted</h2>
          <p className="text-sm text-red-700 mb-6">
            Only Administrators and Super Administrators can manage staff and exam controller assignments.
          </p>
          <Button onClick={() => router.push('/admin/dashboard')} variant="primary">
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              Staff & Exam Controller Assignments
            </h1>
            <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Strict Data Isolation
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Assign Teachers to Students, and Exam Controllers to Students and Examinations.
            Assigned staff can only access data assigned to them, with clear attribution of who assigned them.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            onClick={() => setShowAssignStaffModal(true)}
            size="sm"
            variant="primary"
            className="flex items-center gap-1.5 shadow-sm"
          >
            <UserCheck className="w-4 h-4" />
            Assign Staff to Students
          </Button>

          <Button
            onClick={() => setShowAssignExamModal(true)}
            size="sm"
            variant="outline"
            className="flex items-center gap-1.5 border-purple-300 text-purple-700 hover:bg-purple-50"
          >
            <ClipboardCheck className="w-4 h-4" />
            Assign Controller to Exams
          </Button>
        </div>
      </div>

      {/* Feedback Toast Banner */}
      {feedback.message && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium transition-all ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback({ type: '', message: '' })}
            className="text-gray-400 hover:text-gray-600 font-bold ml-4"
          >
            ×
          </button>
        </div>
      )}

      {/* Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border-gray-200 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600">
            <UserCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Staff-Student Links
            </p>
            <p className="text-xl font-bold text-gray-900">{staffStudentAssignments.length}</p>
          </div>
        </Card>

        <Card className="p-4 bg-white border-gray-200 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
            <ClipboardCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Controller-Exam Links
            </p>
            <p className="text-xl font-bold text-gray-900">{controllerExamAssignments.length}</p>
          </div>
        </Card>

        <Card className="p-4 bg-white border-gray-200 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Eligible Faculty
            </p>
            <p className="text-xl font-bold text-gray-900">{staffUsers.length}</p>
          </div>
        </Card>

        <Card className="p-4 bg-white border-gray-200 flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
              Total Examinations
            </p>
            <p className="text-xl font-bold text-gray-900">{allExams.length}</p>
          </div>
        </Card>
      </div>

      {/* Tabs Control */}
      <div className="border-b border-gray-200 flex items-center gap-4 sm:gap-6 overflow-x-auto max-w-full tab-scroll-strip">
        <button
          onClick={() => setActiveTab('staff-students')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 tab-btn-smooth transition-all ${
            activeTab === 'staff-students'
              ? 'border-emerald-600 text-emerald-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          Staff to Student Assignments
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              activeTab === 'staff-students' ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
            }`}
          >
            {staffStudentAssignments.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('controller-exams')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 tab-btn-smooth transition-all ${
            activeTab === 'controller-exams'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Exam Controller to Examination Assignments
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              activeTab === 'controller-exams' ? 'bg-purple-100 text-purple-800' : 'bg-gray-100 text-gray-600'
            }`}
          >
            {controllerExamAssignments.length}
          </span>
        </button>
      </div>

      {/* TAB 1: Staff to Student Assignments */}
      {activeTab === 'staff-students' && (
        <div key="staff-students" className="space-y-4 animate-tab-fade">
          {/* Filters */}
          <Card className="p-3.5 bg-white border-gray-200">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search student, staff, or assigner..."
                  value={searchStaffStudent}
                  onChange={(e) => setSearchStaffStudent(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-xs text-gray-500 flex items-center gap-1">
                  <Filter className="w-3.5 h-3.5" /> Staff Role:
                </span>
                <select
                  value={staffRoleFilter}
                  onChange={(e) => setStaffRoleFilter(e.target.value)}
                  className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ALL">All Roles</option>
                  <option value="TEACHER">Teachers Only</option>
                  <option value="EXAM_CONTROLLER">Exam Controllers Only</option>
                </select>
              </div>
            </div>
          </Card>

          {(() => {
            const visibleIds = filteredStaffStudentAssignments.map((a) => a.id);
            if (visibleIds.length === 0) return null;
            return (
              <BulkActionBar
                totalCount={visibleIds.length}
                selectedCount={selectedStaffAssignmentIds.filter((id) => visibleIds.includes(id)).length}
                allSelected={
                  visibleIds.length > 0 && visibleIds.every((id) => selectedStaffAssignmentIds.includes(id))
                }
                onToggleSelectAll={() =>
                  setSelectedStaffAssignmentIds((prev) => toggleAllInList(prev, visibleIds))
                }
                onClearSelection={() => setSelectedStaffAssignmentIds([])}
                onDeleteSelected={() => setBulkDeleteState({ open: true, type: 'staff-student' })}
                itemLabel="assignment"
                loading={bulkDeleting}
              />
            );
          })()}

          {/* Mobile Stacked Cards + Desktop Table */}
          <Card className="p-0 border-gray-200 bg-white overflow-hidden shadow-sm">
            <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
              {loading ? (
                <div className="px-5 py-8 text-center text-xs text-gray-500">Loading student assignments...</div>
              ) : filteredStaffStudentAssignments.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-gray-500">
                  No staff-to-student assignments found matching your criteria.
                </div>
              ) : (
                filteredStaffStudentAssignments.map((assignment) => (
                  <div
                    key={assignment.id}
                    className={`p-3.5 space-y-2.5 ${
                      selectedStaffAssignmentIds.includes(assignment.id) ? 'bg-red-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedStaffAssignmentIds.includes(assignment.id)}
                          onChange={() =>
                            setSelectedStaffAssignmentIds((prev) => toggleIdInList(prev, assignment.id))
                          }
                          aria-label={`Select staff assignment ${assignment.id}`}
                          className="w-4 h-4 mt-1 rounded border-gray-300 text-red-600"
                        />
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                            {assignment.student.studentId}
                          </span>
                          <p className="font-bold text-sm text-gray-900 mt-0.5 truncate">{assignment.student.fullName}</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDeleteModal({ open: true, type: 'staff-student', item: assignment })
                        }
                        className="text-red-600 border-red-200 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" /> Remove
                      </Button>
                    </div>

                    <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-gray-500">Supervisor:</span>
                        <strong className="text-gray-900">{assignment.staff.name}</strong>
                        {renderRoleBadge(assignment.staff.role)}
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Assigned by {assignment.assignedBy.name} • {new Date(assignment.assignedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredStaffStudentAssignments.length > 0 &&
                          filteredStaffStudentAssignments.every((a) =>
                            selectedStaffAssignmentIds.includes(a.id)
                          )
                        }
                        onChange={() =>
                          setSelectedStaffAssignmentIds((prev) =>
                            toggleAllInList(
                              prev,
                              filteredStaffStudentAssignments.map((a) => a.id)
                            )
                          )
                        }
                        aria-label="Select all staff assignments"
                        className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                      />
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Assigned Student
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Staff Member (Supervisor)
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Assigned By (Accountability)
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Assignment Date & Notes
                    </th>
                    <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                        Loading student assignments...
                      </td>
                    </tr>
                  ) : filteredStaffStudentAssignments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                        No staff-to-student assignments found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredStaffStudentAssignments.map((assignment) => (
                      <tr
                        key={assignment.id}
                        className={`hover:bg-gray-50/70 transition-colors ${
                          selectedStaffAssignmentIds.includes(assignment.id) ? 'bg-red-50/40' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <input
                            type="checkbox"
                            checked={selectedStaffAssignmentIds.includes(assignment.id)}
                            onChange={() =>
                              setSelectedStaffAssignmentIds((prev) => toggleIdInList(prev, assignment.id))
                            }
                            aria-label={`Select staff assignment ${assignment.id}`}
                            className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                              {assignment.student.studentId}
                            </span>
                            <div>
                              <p className="font-bold text-gray-900">{assignment.student.fullName}</p>
                              <p className="text-[11px] text-gray-500">
                                {assignment.student.course || 'General'} • {assignment.student.batch || 'Batch'}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-gray-900">{assignment.staff.name}</p>
                              {renderRoleBadge(assignment.staff.role)}
                            </div>
                            <p className="text-[11px] text-gray-500">
                              {assignment.staff.email} • {assignment.staff.designation}
                            </p>
                          </div>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-gray-900">
                                {assignment.assignedBy.name}
                              </span>
                              {renderRoleBadge(assignment.assignedBy.role)}
                            </div>
                            <p className="text-[11px] text-gray-500">{assignment.assignedBy.email}</p>
                          </div>
                        </td>

                        <td className="px-5 py-3.5">
                          <div className="space-y-0.5">
                            <p className="text-gray-600 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-gray-400" />
                              {new Date(assignment.assignedAt).toLocaleDateString()} at{' '}
                              {new Date(assignment.assignedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                            {assignment.notes && (
                              <p className="text-[11px] text-gray-500 italic max-w-xs truncate">
                                &ldquo;{assignment.notes}&rdquo;
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setDeleteModal({
                                open: true,
                                type: 'staff-student',
                                item: assignment,
                              })
                            }
                            className="text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-1" />
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: Controller to Examination Assignments */}
      {activeTab === 'controller-exams' && (
        <div key="controller-exams" className="space-y-4 animate-tab-fade">
          {/* Filters */}
          <Card className="p-3.5 bg-white border-gray-200">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search exam code, title, or controller..."
                  value={searchControllerExam}
                  onChange={(e) => setSearchControllerExam(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-600"
                />
              </div>

              <div className="text-xs text-gray-500 flex items-center gap-1">
                <ClipboardCheck className="w-4 h-4 text-purple-600" />
                Showing {filteredControllerExamAssignments.length} Examination Controller assignments
              </div>
            </div>
          </Card>

          {(() => {
            const visibleIds = filteredControllerExamAssignments.map((a) => a.id);
            if (visibleIds.length === 0) return null;
            return (
              <BulkActionBar
                totalCount={visibleIds.length}
                selectedCount={selectedControllerAssignmentIds.filter((id) => visibleIds.includes(id)).length}
                allSelected={
                  visibleIds.length > 0 && visibleIds.every((id) => selectedControllerAssignmentIds.includes(id))
                }
                onToggleSelectAll={() =>
                  setSelectedControllerAssignmentIds((prev) => toggleAllInList(prev, visibleIds))
                }
                onClearSelection={() => setSelectedControllerAssignmentIds([])}
                onDeleteSelected={() => setBulkDeleteState({ open: true, type: 'controller-exam' })}
                itemLabel="controller assignment"
                loading={bulkDeleting}
              />
            );
          })()}

          {/* Mobile Stacked Cards + Desktop Table */}
          <Card className="p-0 border-gray-200 bg-white overflow-hidden shadow-sm">
            <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
              {loading ? (
                <div className="px-5 py-8 text-center text-xs text-gray-500">
                  Loading exam controller assignments...
                </div>
              ) : filteredControllerExamAssignments.length === 0 ? (
                <div className="px-5 py-8 text-center text-xs text-gray-500">
                  No exam controller assignments found matching your criteria.
                </div>
              ) : (
                filteredControllerExamAssignments.map((assignment) => (
                  <div
                    key={assignment.id}
                    className={`p-3.5 space-y-2.5 ${
                      selectedControllerAssignmentIds.includes(assignment.id) ? 'bg-red-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedControllerAssignmentIds.includes(assignment.id)}
                          onChange={() =>
                            setSelectedControllerAssignmentIds((prev) =>
                              toggleIdInList(prev, assignment.id)
                            )
                          }
                          aria-label={`Select controller assignment ${assignment.id}`}
                          className="w-4 h-4 mt-1 rounded border-gray-300 text-red-600"
                        />
                        <div className="min-w-0">
                          <span className="font-mono text-[11px] font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                            {assignment.exam.examCode}
                          </span>
                          <p className="font-bold text-sm text-gray-900 mt-0.5 truncate">{assignment.exam.title}</p>
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDeleteModal({ open: true, type: 'controller-exam', item: assignment })
                        }
                        className="text-red-600 border-red-200 hover:bg-red-50"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" /> Remove
                      </Button>
                    </div>

                    <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-gray-500">Controller:</span>
                        <strong className="text-gray-900">{assignment.controller.name}</strong>
                        {renderRoleBadge(assignment.controller.role)}
                      </div>
                      <p className="text-[11px] text-gray-500">
                        Assigned by {assignment.assignedBy.name} • {new Date(assignment.assignedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-xs">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-4 py-3 text-left w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredControllerExamAssignments.length > 0 &&
                          filteredControllerExamAssignments.every((a) =>
                            selectedControllerAssignmentIds.includes(a.id)
                          )
                        }
                        onChange={() =>
                          setSelectedControllerAssignmentIds((prev) =>
                            toggleAllInList(
                              prev,
                              filteredControllerExamAssignments.map((a) => a.id)
                            )
                          )
                        }
                        aria-label="Select all controller assignments"
                        className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                      />
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Assigned Examination
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Exam Controller
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Assigned By (Accountability)
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Assignment Date & Notes
                    </th>
                    <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                        Loading exam controller assignments...
                      </td>
                    </tr>
                  ) : filteredControllerExamAssignments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                        No exam controller assignments found matching your criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredControllerExamAssignments.map((assignment) => (
                      <tr
                        key={assignment.id}
                        className={`hover:bg-gray-50/70 transition-colors ${
                          selectedControllerAssignmentIds.includes(assignment.id) ? 'bg-red-50/40' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <input
                            type="checkbox"
                            checked={selectedControllerAssignmentIds.includes(assignment.id)}
                            onChange={() =>
                              setSelectedControllerAssignmentIds((prev) =>
                                toggleIdInList(prev, assignment.id)
                              )
                            }
                            aria-label={`Select controller assignment ${assignment.id}`}
                            className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                          />
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-100">
                              {assignment.exam.examCode}
                            </span>
                            <div>
                              <p className="font-bold text-gray-900">{assignment.exam.title}</p>
                              <p className="text-[11px] text-gray-500">
                                {assignment.exam.courseName || 'General'} • {assignment.exam.durationMinutes}m •{' '}
                                {assignment.exam.totalMarks} Marks
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <p className="font-bold text-gray-900">{assignment.controller.name}</p>
                              {renderRoleBadge(assignment.controller.role)}
                            </div>
                            <p className="text-[11px] text-gray-500">{assignment.controller.email}</p>
                          </div>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <div className="space-y-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-gray-900">
                                {assignment.assignedBy.name}
                              </span>
                              {renderRoleBadge(assignment.assignedBy.role)}
                            </div>
                            <p className="text-[11px] text-gray-500">{assignment.assignedBy.email}</p>
                          </div>
                        </td>

                        <td className="px-5 py-3.5">
                          <div className="space-y-0.5">
                            <p className="text-gray-600 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-gray-400" />
                              {new Date(assignment.assignedAt).toLocaleDateString()} at{' '}
                              {new Date(assignment.assignedAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                            {assignment.notes && (
                              <p className="text-[11px] text-gray-500 italic max-w-xs truncate">
                                &ldquo;{assignment.notes}&rdquo;
                              </p>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-3.5 whitespace-nowrap text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setDeleteModal({
                                open: true,
                                type: 'controller-exam',
                                item: assignment,
                              })
                            }
                            className="text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5 mr-1" />
                            Remove
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ============================================================= */}
      {/* MODAL 1: Assign Staff to Students                             */}
      {/* ============================================================= */}
      <Modal
        isOpen={showAssignStaffModal}
        onClose={() => { setShowAssignStaffModal(false); setAssignModalError(''); }}
        title="Assign Staff to Students"
        size="lg"
      >
        <form onSubmit={handleAssignStaffSubmit} className="space-y-4 text-xs">
          {assignModalError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{assignModalError}</span>
            </div>
          )}
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Select Staff Member (Teacher or Exam Controller) *
            </label>
            <select
              required
              value={staffStudentForm.staffId}
              onChange={(e) => {
                const nextId = e.target.value;
                if (!nextId || !staffUsers.some((s) => String(s.id) === String(nextId))) return;
                setAssignModalError('');
                setStaffStudentForm({ ...staffStudentForm, staffId: nextId });
              }}
              className="w-full text-xs border border-gray-300 rounded-lg p-2.5 bg-white focus:ring-1 focus:ring-emerald-600"
            >
              <option value="" disabled>-- Select Faculty / Controller --</option>
              {staffUsers.map((staff) => (
                <option key={staff.id} value={String(staff.id)}>
                  {staff.teacherProfile?.fullName || staff.adminProfile?.fullName || staff.email} ({staff.role}) - {staff.email}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold text-gray-700">
                Select Students for Assignment * ({staffStudentForm.studentIds.length} selected)
              </label>
              <div className="space-x-2">
                <button
                  type="button"
                  onClick={selectAllFilteredStudents}
                  className="text-emerald-700 hover:underline font-medium"
                >
                  Select All
                </button>
                <span className="text-gray-300">•</span>
                <button
                  type="button"
                  onClick={deselectAllFilteredStudents}
                  className="text-gray-500 hover:underline font-medium"
                >
                  Deselect All
                </button>
              </div>
            </div>

            {/* Quick search inside modal */}
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search students by name, Student ID, or email..."
                value={studentModalSearch}
                onChange={(e) => setStudentModalSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            {/* Scrollable Checkbox List */}
            <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100 bg-gray-50/50">
              {filteredStudentsInModal.length === 0 ? (
                <div className="p-4 text-center text-gray-500">No students match your search.</div>
              ) : (
                filteredStudentsInModal.map((student) => {
                  const isChecked = staffStudentForm.studentIds.includes(student.id);
                  return (
                    <label
                      key={student.id}
                      className={`flex items-center justify-between p-2.5 hover:bg-emerald-50/60 cursor-pointer transition-colors ${
                        isChecked ? 'bg-emerald-50/80 font-medium' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleStudentSelection(student.id)}
                          className="w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500"
                        />
                        <div>
                          <p className="text-gray-900 font-semibold">{student.fullName}</p>
                          <p className="text-[11px] text-gray-500">
                            {student.user?.email} • {student.course?.name || 'General'}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-gray-600 bg-white border border-gray-200 px-1.5 py-0.5 rounded">
                        {student.studentId}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Supervision Notes / Special Instructions (Optional)
            </label>
            <textarea
              rows={2}
              value={staffStudentForm.notes}
              onChange={(e) => setStaffStudentForm({ ...staffStudentForm, notes: e.target.value })}
              placeholder="e.g. Assigned for mentoring, lab supervision, or viva guidance..."
              className="w-full text-xs border border-gray-300 rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAssignStaffModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={actionLoading}
            >
              {actionLoading ? 'Assigning...' : `Assign ${staffStudentForm.studentIds.length} Student(s)`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================= */}
      {/* MODAL 2: Assign Controller to Exams                           */}
      {/* ============================================================= */}
      <Modal
        isOpen={showAssignExamModal}
        onClose={() => { setShowAssignExamModal(false); setAssignModalError(''); }}
        title="Assign Exam Controller to Examinations"
        size="lg"
      >
        <form onSubmit={handleAssignExamSubmit} className="space-y-4 text-xs">
          {assignModalError && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{assignModalError}</span>
            </div>
          )}
          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Select Exam Controller *
            </label>
            <select
              required
              value={controllerExamForm.controllerId}
              onChange={(e) => {
                const nextId = e.target.value;
                if (!nextId || !examControllers.some((c) => String(c.id) === String(nextId))) return;
                setAssignModalError('');
                setControllerExamForm({ ...controllerExamForm, controllerId: nextId });
              }}
              className="w-full text-xs border border-gray-300 rounded-lg p-2.5 bg-white focus:ring-1 focus:ring-purple-600"
            >
              <option value="" disabled>-- Select Exam Controller --</option>
              {examControllers.map((ctrl) => (
                <option key={ctrl.id} value={String(ctrl.id)}>
                  {ctrl.adminProfile?.fullName || ctrl.email} - {ctrl.email}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold text-gray-700">
                Select Examinations * ({controllerExamForm.examIds.length} selected)
              </label>
              <div className="space-x-2">
                <button
                  type="button"
                  onClick={selectAllFilteredExams}
                  className="text-purple-700 hover:underline font-medium"
                >
                  Select All
                </button>
                <span className="text-gray-300">•</span>
                <button
                  type="button"
                  onClick={deselectAllFilteredExams}
                  className="text-gray-500 hover:underline font-medium"
                >
                  Deselect All
                </button>
              </div>
            </div>

            {/* Quick search inside modal */}
            <div className="relative mb-2">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search exams by title, exam code, or course..."
                value={examModalSearch}
                onChange={(e) => setExamModalSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-600"
              />
            </div>

            {/* Scrollable Checkbox List */}
            <div className="max-h-60 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100 bg-gray-50/50">
              {filteredExamsInModal.length === 0 ? (
                <div className="p-4 text-center text-gray-500">No examinations match your search.</div>
              ) : (
                filteredExamsInModal.map((exam) => {
                  const isChecked = controllerExamForm.examIds.includes(exam.id);
                  return (
                    <label
                      key={exam.id}
                      className={`flex items-center justify-between p-2.5 hover:bg-purple-50/60 cursor-pointer transition-colors ${
                        isChecked ? 'bg-purple-50/80 font-medium' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleExamSelection(exam.id)}
                          className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-500"
                        />
                        <div>
                          <p className="text-gray-900 font-semibold">{exam.title}</p>
                          <p className="text-[11px] text-gray-500">
                            {exam.course?.name || 'General'} • {exam.durationMinutes}m • {exam.totalMarks} Marks
                          </p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-purple-800 bg-purple-50 border border-purple-100 px-1.5 py-0.5 rounded">
                        {exam.examCode}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">
              Controller Instructions / Responsibilities (Optional)
            </label>
            <textarea
              rows={2}
              value={controllerExamForm.notes}
              onChange={(e) => setControllerExamForm({ ...controllerExamForm, notes: e.target.value })}
              placeholder="e.g. Chief invigilator, monitor live proctoring violations, verify grading..."
              className="w-full text-xs border border-gray-300 rounded-lg p-2.5 focus:outline-none focus:ring-1 focus:ring-purple-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowAssignExamModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={actionLoading}
            >
              {actionLoading ? 'Assigning...' : `Assign ${controllerExamForm.examIds.length} Exam(s)`}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================= */}
      {/* MODAL 3: Confirm Delete Assignment                            */}
      {/* ============================================================= */}
      <Modal
        isOpen={deleteModal.open}
        onClose={() => setDeleteModal({ open: false, type: '', item: null })}
        title="Remove Assignment"
        size="sm"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-start gap-3 p-3 bg-red-50 text-red-800 rounded-xl border border-red-200">
            <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Are you sure you want to remove this assignment?</p>
              {deleteModal.type === 'staff-student' ? (
                <p className="mt-1 text-red-700">
                  Staff member <strong>{deleteModal.item?.staff?.name}</strong> will no longer have
                  access to student <strong>{deleteModal.item?.student?.fullName}</strong>.
                </p>
              ) : (
                <p className="mt-1 text-red-700">
                  Controller <strong>{deleteModal.item?.controller?.name}</strong> will no longer have
                  access to examination <strong>{deleteModal.item?.exam?.title}</strong>.
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteModal({ open: false, type: '', item: null })}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={actionLoading}
              onClick={confirmDeleteAssignment}
            >
              {actionLoading ? 'Removing...' : 'Confirm Removal'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Bulk Assignment Removal Modal */}
      {bulkDeleteState.open && (
        <DeleteConfirmModal
          isOpen={bulkDeleteState.open}
          onClose={() => !bulkDeleting && setBulkDeleteState({ open: false, type: '' })}
          onConfirm={handleBulkDeleteAssignments}
          title={
            bulkDeleteState.type === 'staff-student'
              ? `Remove ${selectedStaffAssignmentIds.length} Staff-Student Assignment(s)`
              : `Remove ${selectedControllerAssignmentIds.length} Controller-Exam Assignment(s)`
          }
          itemName={
            bulkDeleteState.type === 'staff-student'
              ? `${selectedStaffAssignmentIds.length} selected staff-to-student assignment(s)`
              : `${selectedControllerAssignmentIds.length} selected controller-to-exam assignment(s)`
          }
          itemType="assignments"
          warningText="Removing these assignments will immediately revoke the associated supervisory links."
          loading={bulkDeleting}
        />
      )}
    </div>
  );
}
