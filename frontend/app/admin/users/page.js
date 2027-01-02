// ============================================================
// LSC ExamHub - User Access & Role Management Portal
// Super Admin Direct Create/Delete + Admin Creation Request Workflow
// ============================================================

'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import AdminStudentRegistrationForm, {
  validateAdminStudentStep,
} from '../../../components/admin/AdminStudentRegistrationForm';
import {
  Users,
  UserPlus,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  CheckCircle,
  XCircle,
  Clock,
  Edit3,
  Search,
  Filter,
  GraduationCap,
  Briefcase,
  UserCheck,
  Send,
  AlertCircle,
  Phone,
  Mail,
  Calendar,
  Layers,
  Lock,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

function UserManagementContent() {
  const { user: currentUser, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const roleParam = searchParams.get('role');
  const branchParam = searchParams.get('branchId');
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const isAdmin = currentUser?.role === 'ADMIN';
  const isBranchAdmin = currentUser?.role === 'BRANCH_ADMIN';
  const isAuthorized = isSuperAdmin || isAdmin || isBranchAdmin;

  // Branch-required role constraints: Student, Teacher, Exam Controller, Branch Staff, and Branch Administrator must have a branch
  const BRANCH_REQUIRED_ROLES = ['STUDENT', 'TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF', 'BRANCH_ADMIN'];
  const isBranchRequiredRole = (role) => BRANCH_REQUIRED_ROLES.includes(role);
  const getRoleDisplayName = (role) => {
    switch (role) {
      case 'STUDENT': return 'Student';
      case 'TEACHER': return 'Faculty / Teacher';
      case 'EXAM_CONTROLLER': return 'Exam Controller';
      case 'BRANCH_STAFF': return 'Branch Staff';
      case 'BRANCH_ADMIN': return 'Branch Administrator';
      case 'ADMIN': return 'Administrator';
      case 'SUPER_ADMIN': return 'Super Administrator';
      default: return role || '';
    }
  };

  const [activeTab, setActiveTab] = useState('users'); // 'users' | 'requests'
  const [users, setUsers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [branches, setBranches] = useState([]);
  const [courses, setCourses] = useState([]);
  const [plans, setPlans] = useState([]);
  const [academicClasses, setAcademicClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [requestsLoading, setRequestsLoading] = useState(false);

  // Filters for Users
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState(branchParam || 'ALL');
  const [roleFilter, setRoleFilter] = useState(roleParam || 'ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [userPage, setUserPage] = useState(1);
  const [userMeta, setUserMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [summaryCounts, setSummaryCounts] = useState(null);
  const searchMountRef = useRef(true);

  useEffect(() => {
    if (roleParam) {
      setRoleFilter(roleParam);
    }
  }, [roleParam]);

  useEffect(() => {
    if (branchParam) {
      setBranchFilter(branchParam);
    }
  }, [branchParam]);

  // Filters for Requests
  const [requestStatusFilter, setRequestStatusFilter] = useState('ALL');

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [bulkUserUploadOpen, setBulkUserUploadOpen] = useState(false);
  const [deleteModal, setDeleteModal] = useState({ open: false, user: null });
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [rejectModal, setRejectModal] = useState({ open: false, request: null, reason: '' });
  const [editModal, setEditModal] = useState({ open: false, user: null });

  // Loading flags & inline modal state
  const [actionLoading, setActionLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [studentFormStep, setStudentFormStep] = useState(1);
  const [createModalError, setCreateModalError] = useState('');
  const [studentDocumentFile, setStudentDocumentFile] = useState(null);
  const [studentProfileImageFile, setStudentProfileImageFile] = useState(null);

  // Super Admin Edit Form
  const [editForm, setEditForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    role: 'STUDENT',
    status: 'ACTIVE',
    password: '',
    designation: '',
    department: '',
    studentId: '',
    branchId: '',
  });

  const INITIAL_CREATE_FORM = {
    fullName: '',
    fatherName: '',
    motherName: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
    email: '',
    mobile: '',
    aadhaarNo: '',
    password: '',
    confirmPassword: '',
    securityQuestion: 'What was the name of your first school?',
    securityAnswer: '',
    role: '',
    designation: '',
    department: '',
    status: 'ACTIVE',
    branchId: '',
    classLevel: 'Class 10',
    courseId: '',
    batchId: '',
    enrollmentType: 'FULL_ADMISSION_WITH_EXAMS',
    planId: '',
    courseBillingType: 'PAY',
    planBillingType: 'PAY',
    paymentMethod: 'CASH',
    paymentStatus: 'VERIFIED',
    transactionId: '',
  };

  // Direct Create Form (Super Admin / Admin / Branch Admin)
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);

  // Request Form (Admin)
  const [requestForm, setRequestForm] = useState({
    requestedRole: 'TEACHER',
    fullName: '',
    email: '',
    mobile: '',
    notes: '',
    temporaryPassword: '',
  });

  // Load Branches & Student Catalog Datasets (Courses, Subscription Plans, Classes)
  const loadBranches = async () => {
    try {
      const [branchesRes, coursesRes, plansRes, classesRes] = await Promise.all([
        api.get('/branches?limit=500').catch(() => ({})),
        api.get('/courses').catch(() => ({ data: [] })),
        api.get('/subscriptions/plans').catch(() => ({ data: [] })),
        api.get('/curriculum/classes').catch(() => ({ data: [] })),
      ]);

      if (branchesRes?.success) {
        const list = Array.isArray(branchesRes.data)
          ? branchesRes.data
          : (branchesRes.data?.items || branchesRes.data?.branches || []);
        setBranches(list);
      }
      if (coursesRes?.data && Array.isArray(coursesRes.data)) {
        setCourses(coursesRes.data);
      }
      if (plansRes?.data && Array.isArray(plansRes.data)) {
        setPlans(plansRes.data);
      }
      if (classesRes?.data && Array.isArray(classesRes.data)) {
        setAcademicClasses(classesRes.data.map((c) => c.name));
      }
    } catch (err) {
      console.error('Failed to load branches & catalog:', err);
    }
  };

  // Load All Users
  const loadUsers = async (targetPage = userPage, overrides = {}) => {
    if (!isAuthorized) return;
    try {
      setLoading(true);
      const effectiveRole = overrides.role !== undefined ? overrides.role : roleFilter;
      const effectiveBranch = overrides.branchId !== undefined ? overrides.branchId : branchFilter;
      const effectiveStatus = overrides.status !== undefined ? overrides.status : statusFilter;
      const params = new URLSearchParams();
      params.append('page', String(targetPage));
      params.append('limit', '25');
      if (searchQuery) params.append('search', searchQuery);
      if ((isSuperAdmin || isAdmin) && effectiveBranch && effectiveBranch !== 'ALL') {
        params.append('branchId', effectiveBranch);
      }
      if (effectiveRole !== 'ALL') params.append('role', effectiveRole);
      if (effectiveStatus !== 'ALL') params.append('status', effectiveStatus);

      const res = await api.get(`/users?${params.toString()}`, {}, { bypassCache: true });
      if (res.success && res.data) {
        setUsers(res.data);
        const pageInfo = res.meta || res.pagination;
        if (pageInfo) {
          setUserMeta({
            page: pageInfo.page || targetPage,
            limit: pageInfo.limit || 25,
            total: pageInfo.total ?? res.data.length,
            totalPages: Math.max(1, pageInfo.totalPages || 1),
          });
        }
        if (res.counts) {
          setSummaryCounts(res.counts);
        }
      }
    } catch (err) {
      console.error('Failed to load users:', err);
    } finally {
      setLoading(false);
    }
  };

  // Load User Creation Requests (Super Admin / Admin only)
  const loadRequests = async () => {
    if (!isAuthorized || (!isSuperAdmin && !isAdmin)) {
      setRequests([]);
      setRequestsLoading(false);
      return;
    }
    try {
      setRequestsLoading(true);
      const params = new URLSearchParams();
      if (requestStatusFilter !== 'ALL') params.append('status', requestStatusFilter);

      const res = await api.get(`/user-requests?${params.toString()}`, {}, { bypassCache: true });
      if (res.success && res.data) {
        setRequests(res.data);
      }
    } catch (err) {
      console.error('Failed to load user requests:', err);
    } finally {
      setRequestsLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && !isAuthorized) {
      router.replace('/admin/dashboard');
    }
  }, [authLoading, isAuthorized, router]);

  useEffect(() => {
    setRoleFilter(roleParam || 'ALL');
  }, [roleParam]);

  useEffect(() => {
    if (isAuthorized) {
      loadBranches();
    }
  }, [isAuthorized]);

  useEffect(() => {
    if (isAuthorized) {
      setUserPage(1);
      loadUsers(1);
    }
  }, [isAuthorized, branchFilter, roleFilter, statusFilter]);

  useEffect(() => {
    if (isAuthorized) {
      loadUsers(userPage);
    }
  }, [userPage]);

  useEffect(() => {
    if (isAuthorized && (isSuperAdmin || isAdmin)) {
      loadRequests();
    }
  }, [isAuthorized, isSuperAdmin, isAdmin, requestStatusFilter]);

  // Debounced user search (skips duplicate call on initial mount)
  useEffect(() => {
    if (!isAuthorized) return undefined;
    if (searchMountRef.current) {
      searchMountRef.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      setUserPage(1);
      loadUsers(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, isAuthorized]);

  // Auto clear feedback after 5s
  useEffect(() => {
    if (feedback.message) {
      const t = setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
      return () => clearTimeout(t);
    }
  }, [feedback]);

  // Metrics
  const metrics = useMemo(() => {
    const total = summaryCounts?.total ?? (userMeta.total || users.length);
    const admins = summaryCounts?.admins ?? users.filter((u) => ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(u.role)).length;
    const faculty = summaryCounts?.faculty ?? users.filter((u) => ['TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF'].includes(u.role)).length;
    const students = summaryCounts?.students ?? users.filter((u) => u.role === 'STUDENT').length;
    const pendingReqs = requests.filter((r) => r.status === 'PENDING').length;
    return { total, admins, faculty, students, pendingReqs };
  }, [summaryCounts, userMeta.total, users, requests]);

  const roleFilterOptions = useMemo(() => {
    if (isBranchAdmin) {
      return [
        { value: 'ALL', label: 'All Branch Roles' },
        { value: 'BRANCH_ADMIN', label: 'Branch Admin' },
        { value: 'TEACHER', label: 'Faculty / Teacher' },
        { value: 'EXAM_CONTROLLER', label: 'Exam Controller' },
        { value: 'BRANCH_STAFF', label: 'Branch Staff' },
        { value: 'STUDENT', label: 'Student' },
      ];
    }
    if (branchFilter === 'GLOBAL') {
      return [
        { value: 'ALL', label: 'All Global Roles' },
        { value: 'SUPER_ADMIN', label: 'Super Admin' },
        { value: 'ADMIN', label: 'Admin' },
      ];
    }
    if (branchFilter !== 'ALL') {
      return [
        { value: 'ALL', label: 'All Branch Roles' },
        { value: 'BRANCH_ADMIN', label: 'Branch Admin' },
        { value: 'BRANCH_STAFF', label: 'Branch Staff' },
        { value: 'EXAM_CONTROLLER', label: 'Exam Controller' },
        { value: 'TEACHER', label: 'Faculty / Teacher' },
        { value: 'STUDENT', label: 'Student' },
      ];
    }
    return [
      { value: 'ALL', label: 'All Roles' },
      { value: 'SUPER_ADMIN', label: 'Super Admin' },
      { value: 'ADMIN', label: 'Admin' },
      { value: 'BRANCH_ADMIN', label: 'Branch Admin' },
      { value: 'BRANCH_STAFF', label: 'Branch Staff' },
      { value: 'EXAM_CONTROLLER', label: 'Exam Controller' },
      { value: 'TEACHER', label: 'Faculty / Teacher' },
      { value: 'STUDENT', label: 'Student' },
    ];
  }, [isBranchAdmin, branchFilter]);

  // -------------------------------------------------------------
  // Super Admin / Admin / Branch Admin: Direct Create User
  // -------------------------------------------------------------
  const handleDirectCreate = async (e) => {
    e.preventDefault();
    setCreateModalError('');
    setFeedback({ type: '', message: '' });

    if (!createForm.role) {
      const msg = 'Please select a User Role before creating an account.';
      setCreateModalError(msg);
      setFeedback({ type: 'error', message: msg });
      return;
    }

    // Validate that branch-required roles (Student, Teacher, Exam Controller, Branch Staff, Branch Administrator) have an assigned branch
    const isBranchRole = isBranchRequiredRole(createForm.role);
    if (!isBranchAdmin && isBranchRole && (!createForm.branchId || createForm.branchId === '' || createForm.branchId === 'GLOBAL')) {
      const msg = `Branch selection is required for ${getRoleDisplayName(createForm.role)}. Global (No Branch) cannot be assigned to this role.`;
      setCreateModalError(msg);
      setFeedback({ type: 'error', message: msg });
      return;
    }

    // Validate full student registration form when creating a Student
    if (createForm.role === 'STUDENT') {
      const err1 = validateAdminStudentStep(1, createForm, isBranchAdmin);
      if (err1) {
        setStudentFormStep(1);
        setCreateModalError(err1);
        return;
      }
      const err2 = validateAdminStudentStep(2, createForm, isBranchAdmin);
      if (err2) {
        setStudentFormStep(2);
        setCreateModalError(err2);
        return;
      }
    }

    setActionLoading(true);
    try {
      const resolvedBranchId = isBranchAdmin
        ? (currentUser?.branchId || '')
        : (createForm.branchId && createForm.branchId !== 'GLOBAL' ? String(parseInt(createForm.branchId, 10)) : '');

      const hasFiles = createForm.role === 'STUDENT' && (studentDocumentFile || studentProfileImageFile);
      let res;
      if (hasFiles) {
        const fd = new FormData();
        Object.entries(createForm).forEach(([k, v]) => {
          if (k === 'branchId') return;
          if (v !== undefined && v !== null) fd.append(k, String(v));
        });
        if (resolvedBranchId) fd.append('branchId', resolvedBranchId);
        if (studentDocumentFile) fd.append('documentFile', studentDocumentFile);
        if (studentProfileImageFile) fd.append('profileImage', studentProfileImageFile);
        res = await api.post('/users', fd);
      } else {
        const payload = {
          ...createForm,
          branchId: resolvedBranchId ? parseInt(resolvedBranchId, 10) : undefined,
        };
        res = await api.post('/users', payload);
      }

      if (res.success) {
        api.invalidateCache();
        const createdRole = createForm.role;
        setFeedback({ type: 'success', message: res.message });
        setShowCreateModal(false);
        setStudentFormStep(1);
        setCreateModalError('');
        setCreateForm(INITIAL_CREATE_FORM);
        setStudentDocumentFile(null);
        setStudentProfileImageFile(null);
        if (roleFilter !== 'ALL' && roleFilter !== createdRole) {
          setRoleFilter('ALL');
          loadUsers(1, { role: 'ALL' });
        } else {
          loadUsers(1);
        }
      }
    } catch (err) {
      const errMessage = err.message || 'Failed to create user.';
      setCreateModalError(errMessage);
      setFeedback({ type: 'error', message: errMessage });
    } finally {
      setActionLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Super Admin: Delete User (Supports Time Options)
  // -------------------------------------------------------------
  const confirmDeleteUser = async ({ timeOption = 'IMMEDIATE', scheduledAt = '', reason = '' } = {}) => {
    if (!deleteModal.user) return;
    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const res = await api.delete(
        `/users/${deleteModal.user.id}?timeOption=${timeOption}&scheduledAt=${encodeURIComponent(scheduledAt || '')}&reason=${encodeURIComponent(reason || '')}`
      );
      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setSelectedUserIds((prev) => prev.filter((id) => id !== deleteModal.user.id));
        setDeleteModal({ open: false, user: null });
        loadUsers();
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete user.' });
    } finally {
      setActionLoading(false);
    }
  };

  const confirmBulkDeleteUsers = async ({ timeOption = 'IMMEDIATE', scheduledAt = '', reason = '' } = {}) => {
    if (selectedUserIds.length === 0) return;
    setActionLoading(true);
    setFeedback({ type: '', message: '' });
    try {
      const res = await executeBulkDelete({
        entityType: 'users',
        ids: selectedUserIds,
        timeOption,
        scheduledAt,
        reason,
      });
      setFeedback({ type: res?.data?.failedCount > 0 ? 'error' : 'success', message: res.message });
      setBulkDeleteOpen(false);
      setSelectedUserIds([]);
      loadUsers();
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete selected users.' });
    } finally {
      setActionLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Super Admin: Open & Submit Edit User
  // -------------------------------------------------------------
  const handleOpenEditModal = (targetUser) => {
    setEditModal({ open: true, user: targetUser });
    setEditForm({
      fullName: targetUser.name || '',
      email: targetUser.email || '',
      mobile: targetUser.mobile || '',
      role: targetUser.role || 'STUDENT',
      status: targetUser.status || 'ACTIVE',
      password: '',
      designation: targetUser.designation || '',
      department: targetUser.department || '',
      studentId: targetUser.studentId || '',
      branchId: targetUser.branchId ? String(targetUser.branchId) : (isBranchAdmin && currentUser?.branchId ? String(currentUser.branchId) : ''),
    });
  };

  const handleUpdateUser = async (e) => {
    e.preventDefault();
    if (!editModal.user) return;
    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    // Validate that branch-required roles (Student, Teacher, Exam Controller, Branch Staff, Branch Administrator) have an assigned branch
    const isBranchRole = isBranchRequiredRole(editForm.role);
    if (isBranchRole && (!editForm.branchId || editForm.branchId === '' || editForm.branchId === 'GLOBAL')) {
      setActionLoading(false);
      setFeedback({
        type: 'error',
        message: `Branch selection is required for ${getRoleDisplayName(editForm.role)}. Global (No Branch) cannot be assigned to this role.`,
      });
      return;
    }

    try {
      const payload = {
        fullName: editForm.fullName,
        email: editForm.email,
        mobile: editForm.mobile,
        role: editForm.role,
        status: editForm.status,
        designation: editForm.designation,
        department: editForm.department,
        studentId: editForm.studentId,
        branchId: editForm.branchId ? parseInt(editForm.branchId, 10) : null,
      };
      if (editForm.password && editForm.password.trim().length > 0) {
        payload.password = editForm.password;
      }

      const res = await api.put(`/users/${editModal.user.id}`, payload);
      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setEditModal({ open: false, user: null });
        loadUsers();
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to update user.' });
    } finally {
      setActionLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Admin: Submit User Creation Request
  // -------------------------------------------------------------
  const handleRequestUser = async (e) => {
    e.preventDefault();
    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const res = await api.post('/user-requests', requestForm);
      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setShowRequestModal(false);
        setRequestForm({
          requestedRole: 'TEACHER',
          fullName: '',
          email: '',
          mobile: '',
          notes: '',
          temporaryPassword: '',
        });
        loadRequests();
        setActiveTab('requests');
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to submit request.' });
    } finally {
      setActionLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Super Admin: Approve Request
  // -------------------------------------------------------------
  const handleApproveRequest = async (requestId) => {
    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const res = await api.put(`/user-requests/${requestId}/approve`);
      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        loadRequests();
        loadUsers();
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to approve request.' });
    } finally {
      setActionLoading(false);
    }
  };

  // -------------------------------------------------------------
  // Super Admin: Reject Request
  // -------------------------------------------------------------
  const handleRejectRequest = async () => {
    if (!rejectModal.request) return;
    setActionLoading(true);
    setFeedback({ type: '', message: '' });

    try {
      const res = await api.put(`/user-requests/${rejectModal.request.id}/reject`, {
        reason: rejectModal.reason,
      });
      if (res.success) {
        setFeedback({ type: 'success', message: res.message });
        setRejectModal({ open: false, request: null, reason: '' });
        loadRequests();
      }
    } catch (err) {
      setFeedback({ type: 'error', message: err.message || 'Failed to reject request.' });
    } finally {
      setActionLoading(false);
    }
  };

  const getRoleBadge = (role) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return <Badge variant="purple" size="sm">👑 SUPER ADMIN</Badge>;
      case 'ADMIN':
        return <Badge variant="primary" size="sm">⚙️ ADMIN</Badge>;
      case 'BRANCH_ADMIN':
        return <Badge variant="indigo" size="sm">🏢 BRANCH ADMIN</Badge>;
      case 'BRANCH_STAFF':
        return <Badge variant="teal" size="sm">👥 BRANCH STAFF</Badge>;
      case 'EXAM_CONTROLLER':
        return <Badge variant="indigo" size="sm">📋 EXAM CONTROLLER</Badge>;
      case 'TEACHER':
        return <Badge variant="info" size="sm">👨‍🏫 FACULTY</Badge>;
      case 'STUDENT':
        return <Badge variant="success" size="sm">🎓 STUDENT</Badge>;
      default:
        return <Badge variant="secondary" size="sm">{role}</Badge>;
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center text-gray-500 text-xs">
        Verifying administrator authorization...
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="py-20 flex flex-col items-center justify-center text-center p-6">
        <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mb-4 border border-amber-200 shadow-xs">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-gray-900">Access Restricted</h2>
        <p className="text-xs text-gray-500 mt-1 max-w-md">
          This panel is restricted to Administrators and Super Administrators only.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={() => router.replace('/admin/dashboard')}
        >
          Return to Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Toast Alert Feedback */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl text-sm font-medium flex items-center justify-between shadow-md transition-all ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-red-50 text-red-800 border border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback({ type: '', message: '' })}
            className="text-gray-400 hover:text-gray-600 text-xs font-bold px-2 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Header & Main Actions */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-gray-200 pb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-black text-gray-900 tracking-tight">
              User Access & Role Control
            </h1>
            {isSuperAdmin ? (
              <Badge variant="purple" size="sm">
                Super Admin Master Control
              </Badge>
            ) : (
              <Badge variant="primary" size="sm">
                Admin Management
              </Badge>
            )}
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Manage institutional users, review delegation creation requests, and enforce role-based access across LSC ExamHub.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto">
          {isSuperAdmin || isAdmin ? (
            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              <Button
                variant="outline"
                size="sm"
                className="flex items-center gap-2 w-full sm:w-auto justify-center"
                onClick={() => setBulkUserUploadOpen(true)}
              >
                <UploadCloud className="w-4 h-4 text-emerald-700" />
                <span>Bulk Upload (Excel / CSV)</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="w-full sm:w-auto justify-center"
                onClick={() => {
                  setCreateForm(INITIAL_CREATE_FORM);
                  setCreateModalError('');
                  setStudentFormStep(1);
                  setShowCreateModal(true);
                }}
              >
                <UserPlus className="w-4 h-4" />
                <span>Create User / Admin</span>
              </Button>
              {isAdmin && !isSuperAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  className="flex items-center gap-2 border-emerald-600 text-emerald-700 hover:bg-emerald-50 w-full sm:w-auto justify-center"
                  onClick={() => setShowRequestModal(true)}
                >
                  <Send className="w-4 h-4" />
                  <span>Request Creation</span>
                </Button>
              )}
            </div>
          ) : isBranchAdmin ? (
            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              <Button
                variant="outline"
                size="sm"
                className="flex items-center gap-2 w-full sm:w-auto justify-center"
                onClick={() => setBulkUserUploadOpen(true)}
              >
                <UploadCloud className="w-4 h-4 text-emerald-700" />
                <span>Bulk Upload (Excel / CSV)</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                className="w-full sm:w-auto justify-center"
                onClick={() => {
                  setCreateForm(INITIAL_CREATE_FORM);
                  setCreateModalError('');
                  setStudentFormStep(1);
                  setShowCreateModal(true);
                }}
              >
                <UserPlus className="w-4 h-4" />
                <span>Create Branch User</span>
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5 sm:gap-4">
        <Card className="p-3 sm:p-4 bg-white border-gray-200 shadow-xs min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gray-100 flex items-center justify-center text-gray-700 flex-shrink-0">
              <Users className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 block truncate">Total Users</span>
              <span className="text-lg sm:text-xl font-black text-gray-900">{metrics.total}</span>
            </div>
          </div>
        </Card>

        <Card className="p-3 sm:p-4 bg-white border-gray-200 shadow-xs min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-purple-100 flex items-center justify-center text-purple-700 flex-shrink-0">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 block truncate">Administrators</span>
              <span className="text-lg sm:text-xl font-black text-gray-900">{metrics.admins}</span>
            </div>
          </div>
        </Card>

        <Card className="p-3 sm:p-4 bg-white border-gray-200 shadow-xs min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 flex-shrink-0">
              <Briefcase className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 block truncate">Faculty & Staff</span>
              <span className="text-lg sm:text-xl font-black text-gray-900">{metrics.faculty}</span>
            </div>
          </div>
        </Card>

        <Card className="p-3 sm:p-4 bg-white border-gray-200 shadow-xs min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-700 flex-shrink-0">
              <GraduationCap className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 block truncate">Students</span>
              <span className="text-lg sm:text-xl font-black text-gray-900">{metrics.students}</span>
            </div>
          </div>
        </Card>

        <Card className="p-3 sm:p-4 bg-white border-gray-200 shadow-xs col-span-2 lg:col-span-1 min-w-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${metrics.pendingReqs > 0 ? 'bg-amber-100 text-amber-700 animate-pulse' : 'bg-gray-100 text-gray-500'}`}>
              <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-gray-400 block truncate">Pending Requests</span>
              <div className="flex items-center gap-1.5">
                <span className="text-lg sm:text-xl font-black text-gray-900">{metrics.pendingReqs}</span>
                {metrics.pendingReqs > 0 && (
                  <span className="text-[10px] bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded-full font-bold">
                    Action Req.
                  </span>
                )}
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 overflow-x-auto max-w-full pb-px tab-scroll-strip">
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2.5 text-xs font-bold border-b-2 tab-btn-smooth transition-all flex items-center gap-2 ${
            activeTab === 'users'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>All System Users ({userMeta.total || users.length})</span>
        </button>

        {(isSuperAdmin || isAdmin) && (
          <button
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 tab-btn-smooth transition-all flex items-center gap-2 ${
              activeTab === 'requests'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-gray-500 hover:text-gray-900'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>User Creation Requests</span>
            {metrics.pendingReqs > 0 && (
              <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] flex items-center justify-center font-bold">
                {metrics.pendingReqs}
              </span>
            )}
          </button>
        )}
      </div>

      {/* ============================================================= */}
      {/* TAB 1: ALL USERS DIRECTORY                                    */}
      {/* ============================================================= */}
      {activeTab === 'users' && (
        <div key="users" className="space-y-4 animate-tab-fade">
          {/* Filters Bar */}
          <div className="bg-white p-3.5 rounded-xl border border-gray-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, email, student ID, mobile..."
                className="w-full pl-9 pr-4 py-2 text-xs bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full lg:w-auto lg:min-w-[520px]">
              {(isSuperAdmin || isAdmin) && (
                <Select
                  id="users-branch-filter"
                  aria-label="Filter by Branch"
                  placeholder=""
                  value={branchFilter}
                  onChange={(e) => {
                    const nextBranch = e.target.value;
                    setBranchFilter(nextBranch);
                    if (nextBranch === 'GLOBAL' && !['ALL', 'SUPER_ADMIN', 'ADMIN'].includes(roleFilter)) {
                      setRoleFilter('ALL');
                    } else if (nextBranch !== 'ALL' && nextBranch !== 'GLOBAL' && ['SUPER_ADMIN', 'ADMIN'].includes(roleFilter)) {
                      setRoleFilter('ALL');
                    }
                  }}
                  options={[
                    { value: 'ALL', label: 'All Branches' },
                    { value: 'GLOBAL', label: 'Global / Head Office' },
                    ...branches.map((b) => ({
                      value: String(b.id),
                      label: `${b.name} (${b.branchCode})`,
                    })),
                  ]}
                />
              )}

              <Select
                id="users-role-filter"
                aria-label="Filter by Role"
                placeholder=""
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                options={roleFilterOptions}
              />

              <Select
                id="users-status-filter"
                aria-label="Filter by Status"
                placeholder=""
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'PENDING', label: 'Pending' },
                  { value: 'SUSPENDED', label: 'Suspended' },
                  { value: 'BLOCKED', label: 'Blocked' },
                ]}
              />
            </div>
          </div>

          {/* Bulk Action Bar */}
          {(() => {
            const deletableIds = users.filter((u) => currentUser?.id !== u.id).map((u) => u.id);
            const allSelected = deletableIds.length > 0 && deletableIds.every((id) => selectedUserIds.includes(id));
            return (
              <BulkActionBar
                totalCount={deletableIds.length}
                selectedCount={selectedUserIds.length}
                allSelected={allSelected}
                onToggleSelectAll={() => setSelectedUserIds((prev) => toggleAllInList(prev, deletableIds))}
                onClearSelection={() => setSelectedUserIds([])}
                onDeleteSelected={() => setBulkDeleteOpen(true)}
                itemLabel="users"
                loading={actionLoading}
              />
            );
          })()}

          {/* Users Table */}
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            {loading ? (
              <div className="py-20 text-center text-xs text-gray-400">Loading user records...</div>
            ) : users.length === 0 ? (
              <div className="py-16 text-center text-gray-500">
                <Users className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                <p className="font-semibold text-sm">No users match your criteria.</p>
                <p className="text-xs text-gray-400 mt-1">Try adjusting your search query or role filters.</p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked User Cards */}
                <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
                  {users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const isChecked = selectedUserIds.includes(u.id);
                    return (
                      <div key={u.id} className={`p-3.5 space-y-2.5 ${isChecked ? 'bg-emerald-50/40' : 'bg-white'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {!isSelf && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => setSelectedUserIds((prev) => toggleIdInList(prev, u.id))}
                                className="w-4 h-4 mt-1 rounded border-gray-300 text-emerald-700"
                                aria-label={`Select ${u.email}`}
                              />
                            )}
                            <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-extrabold flex items-center justify-center flex-shrink-0 text-xs">
                              {u.name ? u.name.charAt(0).toUpperCase() : 'U'}
                            </div>
                            <div className="min-w-0">
                              <span className="font-bold text-sm text-gray-900 block truncate">{u.name}</span>
                              <span className="text-[11px] text-gray-500 block truncate">{u.email}</span>
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                              u.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : u.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {u.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {getRoleBadge(u.role)}
                          {u.branch ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 text-gray-800 font-semibold">
                              {u.branch.name}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-semibold">
                              Global / HO
                            </span>
                          )}
                          {u.mobile && <span className="font-mono text-gray-500">{u.mobile}</span>}
                        </div>

                        {(isSuperAdmin || isAdmin || (isBranchAdmin && !['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(u.role))) && (
                          <div className="flex items-center gap-2 pt-1.5 border-t border-gray-100">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditModal(u)}
                              className="flex-1 text-indigo-600 border-indigo-200 hover:bg-indigo-50 justify-center"
                            >
                              <Edit3 className="w-3.5 h-3.5 mr-1" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={isSelf}
                              onClick={() => setDeleteModal({ open: true, user: u })}
                              className={`flex-1 text-red-600 border-red-200 hover:bg-red-50 justify-center ${
                                isSelf ? 'opacity-40 cursor-not-allowed' : ''
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5 mr-1" />
                              Delete
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-3 pl-4 pr-2 w-8">
                        <input
                          type="checkbox"
                          checked={users.filter((u) => currentUser?.id !== u.id).length > 0 && users.filter((u) => currentUser?.id !== u.id).every((u) => selectedUserIds.includes(u.id))}
                          onChange={() => setSelectedUserIds((prev) => toggleAllInList(prev, users.filter((u) => currentUser?.id !== u.id).map((u) => u.id)))}
                          className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                          aria-label="Select all users"
                        />
                      </th>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4">Identifier / Title</th>
                      <th className="py-3 px-4">Contact</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Created Date</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {users.map((u) => {
                      const isSelf = currentUser?.id === u.id;
                      const isChecked = selectedUserIds.includes(u.id);
                      return (
                        <tr key={u.id} className={`hover:bg-gray-50/80 transition-colors ${isChecked ? 'bg-emerald-50/40' : ''}`}>
                          <td className="py-3 pl-4 pr-2">
                            {!isSelf && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => setSelectedUserIds((prev) => toggleIdInList(prev, u.id))}
                                className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                                aria-label={`Select ${u.email}`}
                              />
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 font-extrabold flex items-center justify-center flex-shrink-0 text-xs">
                                {u.name ? u.name.charAt(0).toUpperCase() : 'U'}
                              </div>
                              <div>
                                <span className="font-bold text-gray-900 block">{u.name}</span>
                                <span className="text-[11px] text-gray-400 block">{u.email}</span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {getRoleBadge(u.role)}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {u.branch ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-gray-100 text-gray-800 font-semibold text-[11px]">
                                {u.branch.name}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-semibold text-[11px]">
                                Global / HO
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-gray-600">
                            {u.studentId ? (
                              <span className="font-mono font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100 text-[11px]">
                                {u.studentId}
                              </span>
                            ) : u.designation ? (
                              <span className="text-gray-700 font-medium">{u.designation}</span>
                            ) : (
                              <span className="text-gray-400 italic">—</span>
                            )}
                          </td>

                          <td className="py-3 px-4 text-gray-500 whitespace-nowrap">
                            {u.mobile ? (
                              <span className="flex items-center gap-1 font-mono text-[11px]">
                                <Phone className="w-3 h-3 text-gray-400" />
                                {u.mobile}
                              </span>
                            ) : (
                              <span className="text-gray-400 italic">—</span>
                            )}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                u.status === 'ACTIVE'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : u.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {u.status}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-gray-400 whitespace-nowrap">
                            {new Date(u.createdAt).toLocaleDateString()}
                          </td>

                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {(isSuperAdmin || isAdmin || (isBranchAdmin && !['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(u.role))) ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleOpenEditModal(u)}
                                  title="Edit User Information"
                                  className="text-indigo-600 hover:bg-indigo-50 hover:border-indigo-300 py-1 px-2.5"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span className="ml-1 text-[11px]">Edit</span>
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={isSelf}
                                  onClick={() => setDeleteModal({ open: true, user: u })}
                                  title={isSelf ? 'Cannot delete your own account' : 'Permanently Delete User'}
                                  className={`text-red-600 hover:bg-red-50 hover:border-red-300 py-1 px-2.5 ${
                                    isSelf ? 'opacity-40 cursor-not-allowed' : ''
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span className="ml-1 text-[11px]">Delete</span>
                                </Button>
                              </div>
                            ) : (
                              <span className="text-[10px] text-gray-400 font-medium italic">
                                Admin View
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}

            {userMeta.total > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-5 py-3 bg-gray-50/80 border-t border-gray-200 text-xs">
                <span className="text-gray-600">
                  Page <strong className="text-gray-900">{userMeta.page}</strong> of{' '}
                  <strong className="text-gray-900">{userMeta.totalPages}</strong> ({userMeta.total.toLocaleString()} total users)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={userMeta.page <= 1 || loading}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={userMeta.page >= userMeta.totalPages || loading}
                    onClick={() => setUserPage((p) => Math.min(userMeta.totalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ============================================================= */}
      {/* TAB 2: USER CREATION REQUESTS                                 */}
      {/* ============================================================= */}
      {activeTab === 'requests' && (
        <div key="requests" className="space-y-4 animate-tab-fade">
          {/* Explanation Banner */}
          <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 flex items-start gap-3 text-xs text-blue-900">
            <ShieldCheck className="w-5 h-5 text-blue-700 flex-shrink-0 mt-0.5" />
            <div>
              <h4 className="font-bold text-sm text-blue-950">Administrative Delegation Workflow</h4>
              <p className="mt-0.5 text-blue-800 leading-relaxed">
                Admins can submit user creation requests for students, teachers, exam controllers, or fellow admins.
                Super Admins authorize requests to instantly provision accounts. Requests for Super Admin privileges are prohibited.
              </p>
            </div>
          </div>

          {/* Request Status Filter */}
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setRequestStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    requestStatusFilter === st
                      ? 'bg-gray-900 text-white shadow-xs'
                      : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {currentUser?.role === 'ADMIN' && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowRequestModal(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit New Request</span>
              </Button>
            )}
          </div>

          {/* Requests Table */}
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            {requestsLoading ? (
              <div className="py-20 text-center text-xs text-gray-400">Loading creation requests...</div>
            ) : requests.length === 0 ? (
              <div className="py-16 text-center text-gray-500">
                <Send className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                <p className="font-semibold text-sm">No user creation requests found.</p>
                <p className="text-xs text-gray-400 mt-1">
                  When admins submit user requests, they appear here for Super Admin approval.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked Creation Request Cards */}
                <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
                  {requests.map((r) => {
                    const isPending = r.status === 'PENDING';
                    return (
                      <div key={r.id} className="p-3.5 space-y-2.5 bg-white">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="font-bold text-sm text-gray-900 block truncate">{r.fullName}</span>
                            <span className="text-[11px] text-gray-500 block font-mono truncate">{r.email}</span>
                            {r.mobile && <span className="text-[10px] text-gray-500 block font-mono">{r.mobile}</span>}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex-shrink-0 ${
                              r.status === 'APPROVED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.status === 'PENDING'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {r.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {getRoleBadge(r.requestedRole)}
                          <span className="text-gray-500">
                            By: <strong className="text-gray-800">{r.requestedBy?.adminProfile?.fullName || r.requestedBy?.email}</strong>
                          </span>
                        </div>

                        {(r.notes || r.rejectionReason) && (
                          <p className="text-xs text-gray-600 bg-gray-50 rounded-lg p-2 border border-gray-100">
                            {r.notes || ''}
                            {r.rejectionReason && (
                              <span className="block text-red-600 font-semibold mt-0.5">Rejection: {r.rejectionReason}</span>
                            )}
                          </p>
                        )}

                        {isSuperAdmin && isPending && (
                          <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={actionLoading}
                              onClick={() => handleApproveRequest(r.id)}
                              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white justify-center"
                            >
                              <CheckCircle className="w-3.5 h-3.5 mr-1" />
                              Approve
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={actionLoading}
                              onClick={() => setRejectModal({ open: true, request: r, reason: '' })}
                              className="flex-1 text-red-600 border-red-200 hover:bg-red-50 justify-center"
                            >
                              <XCircle className="w-3.5 h-3.5 mr-1" />
                              Reject
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider text-[10px]">
                      <th className="py-3 px-4">Requested User</th>
                      <th className="py-3 px-4">Role Requested</th>
                      <th className="py-3 px-4">Submitted By</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Reason / Notes</th>
                      <th className="py-3 px-4">Date</th>
                      {isSuperAdmin && <th className="py-3 px-4 text-right">Super Admin Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {requests.map((r) => {
                      const isPending = r.status === 'PENDING';
                      return (
                        <tr key={r.id} className="hover:bg-gray-50/80 transition-colors">
                          <td className="py-3 px-4">
                            <span className="font-bold text-gray-900 block">{r.fullName}</span>
                            <span className="text-[11px] text-gray-400 block font-mono">{r.email}</span>
                            {r.mobile && (
                              <span className="text-[10px] text-gray-500 block font-mono">
                                📞 {r.mobile}
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            {getRoleBadge(r.requestedRole)}
                          </td>

                          <td className="py-3 px-4 text-gray-700 whitespace-nowrap">
                            <span className="font-medium block">
                              {r.requestedBy?.adminProfile?.fullName || r.requestedBy?.email}
                            </span>
                            <span className="text-[10px] text-gray-400 font-mono block">
                              Role: {r.requestedBy?.role}
                            </span>
                          </td>

                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                r.status === 'APPROVED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : r.status === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {r.status}
                            </span>
                          </td>

                          <td className="py-3 px-4 text-gray-600 max-w-xs">
                            <p className="truncate text-xs">{r.notes || '—'}</p>
                            {r.rejectionReason && (
                              <p className="text-[10px] text-red-600 font-semibold mt-1">
                                Rejection: {r.rejectionReason}
                              </p>
                            )}
                          </td>

                          <td className="py-3 px-4 text-gray-400 whitespace-nowrap">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </td>

                          {isSuperAdmin && (
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {isPending ? (
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    disabled={actionLoading}
                                    onClick={() => handleApproveRequest(r.id)}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] py-1 px-2.5 flex items-center gap-1"
                                  >
                                    <CheckCircle className="w-3.5 h-3.5" />
                                    <span>Approve & Create</span>
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={actionLoading}
                                    onClick={() => setRejectModal({ open: true, request: r, reason: '' })}
                                    className="text-red-600 hover:bg-red-50 hover:border-red-300 text-[11px] py-1 px-2.5 flex items-center gap-1"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Reject</span>
                                  </Button>
                                </div>
                              ) : (
                                <span className="text-[10px] text-gray-400 italic">
                                  Reviewed by {r.reviewedBy?.adminProfile?.fullName || 'Super Admin'}
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              </>
            )}

            {userMeta.total > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-5 py-3 bg-gray-50/80 border-t border-gray-200 text-xs">
                <span className="text-gray-600">
                  Page <strong className="text-gray-900">{userMeta.page}</strong> of{' '}
                  <strong className="text-gray-900">{userMeta.totalPages}</strong> ({userMeta.total.toLocaleString()} total users)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={userMeta.page <= 1 || loading}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={userMeta.page >= userMeta.totalPages || loading}
                    onClick={() => setUserPage((p) => Math.min(userMeta.totalPages, p + 1))}
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ============================================================= */}
      {/* MODAL 1: SUPER ADMIN DIRECT CREATE USER                       */}
      {/* ============================================================= */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => {
          if (!actionLoading) {
            setShowCreateModal(false);
            setCreateModalError('');
          }
        }}
        title={
          createForm.role === 'STUDENT'
            ? (isBranchAdmin ? 'Branch Student Admission & Provisioning' : 'Admin Student Registration & Assignment')
            : (isBranchAdmin ? 'Create Branch Account' : 'Direct User & Administrator Provisioning')
        }
        maxWidth={createForm.role === 'STUDENT' ? 'max-w-3xl' : 'max-w-lg'}
      >
        <form onSubmit={handleDirectCreate} className="space-y-4">
          <div className="bg-purple-50 border border-purple-200 rounded-xl p-3 text-xs text-purple-900 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-purple-700 flex-shrink-0 mt-0.5" />
            <p>
              {createForm.role === 'STUDENT'
                ? 'Fill out the full student registration details and assign any course or subscription plan for free or for pay.'
                : isBranchAdmin
                ? 'Create branch Exam Controller, Teacher/Faculty, or Student accounts. All accounts are automatically assigned to your branch.'
                : 'Provision institutional users, branch administrators, faculty, and staff directly. Student IDs and academic profiles will be automatically created.'}
            </p>
          </div>

          {createModalError && createForm.role !== 'STUDENT' && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{createModalError}</span>
            </div>
          )}

          {/* Role, Account Status, and Assigned Branch Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="User Role"
              required
              placeholder="Select an option"
              value={createForm.role}
              onChange={(e) => {
                setCreateModalError('');
                setCreateForm({ ...createForm, role: e.target.value });
              }}
              options={
                isBranchAdmin
                  ? [
                      { value: 'EXAM_CONTROLLER', label: '📋 Branch Exam Controller' },
                      { value: 'TEACHER', label: '👨‍🏫 Branch Teacher / Faculty' },
                      { value: 'BRANCH_STAFF', label: '👥 Branch Staff' },
                      { value: 'STUDENT', label: '🎓 Branch Student' },
                    ]
                  : [
                      {
                        value: 'STUDENT',
                        label: `🎓 Student${(!createForm.branchId || createForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                        disabled: !createForm.branchId || createForm.branchId === 'GLOBAL',
                      },
                      {
                        value: 'TEACHER',
                        label: `👨‍🏫 Faculty / Teacher${(!createForm.branchId || createForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                        disabled: !createForm.branchId || createForm.branchId === 'GLOBAL',
                      },
                      {
                        value: 'EXAM_CONTROLLER',
                        label: `📋 Exam Controller${(!createForm.branchId || createForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                        disabled: !createForm.branchId || createForm.branchId === 'GLOBAL',
                      },
                      {
                        value: 'BRANCH_STAFF',
                        label: `👥 Branch Staff${(!createForm.branchId || createForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                        disabled: !createForm.branchId || createForm.branchId === 'GLOBAL',
                      },
                      ...(isSuperAdmin
                        ? [
                            {
                              value: 'BRANCH_ADMIN',
                              label: `🏢 Branch Administrator${(!createForm.branchId || createForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                              disabled: !createForm.branchId || createForm.branchId === 'GLOBAL',
                            },
                          ]
                        : []),
                      { value: 'ADMIN', label: '⚙️ Administrator' },
                      ...(isSuperAdmin ? [{ value: 'SUPER_ADMIN', label: '👑 Super Administrator' }] : []),
                    ]
              }
              helperText={
                !isBranchAdmin && (!createForm.branchId || createForm.branchId === 'GLOBAL')
                  ? 'Select a branch to assign Student, Teacher, Exam Controller, Branch Staff, or Branch Administrator.'
                  : undefined
              }
            />

            <Select
              label="Account Status"
              placeholder=""
              value={createForm.status}
              onChange={(e) => setCreateForm({ ...createForm, status: e.target.value })}
              options={[
                { value: 'ACTIVE', label: 'Active (Immediate Access)' },
                { value: 'PENDING', label: 'Pending Approval' },
              ]}
            />
          </div>

          {!isBranchAdmin ? (
            <div>
              <Select
                label={isBranchRequiredRole(createForm.role) ? 'Assigned Branch *' : 'Assigned Branch'}
                required={isBranchRequiredRole(createForm.role)}
                value={createForm.branchId}
                onChange={(e) => {
                  const newBranchId = e.target.value;
                  setCreateModalError('');
                  if (newBranchId === 'GLOBAL' && isBranchRequiredRole(createForm.role)) {
                    setCreateForm({
                      ...createForm,
                      branchId: newBranchId,
                      role: 'ADMIN',
                    });
                  } else {
                    setCreateForm({ ...createForm, branchId: newBranchId });
                  }
                }}
                placeholder={isBranchRequiredRole(createForm.role) ? '-- Select a Branch (Required) --' : '-- Select an Assigned Branch --'}
                options={[
                  {
                    value: 'GLOBAL',
                    label: isBranchRequiredRole(createForm.role)
                      ? `-- Global (Not Allowed for ${getRoleDisplayName(createForm.role)}) --`
                      : '-- Global / Head Office (No Branch) --',
                    disabled: isBranchRequiredRole(createForm.role),
                  },
                  ...branches.map((b) => ({
                    value: String(b.id),
                    label: `${b.name} (${b.branchCode})`,
                  })),
                ]}
                error={
                  isBranchRequiredRole(createForm.role) && (!createForm.branchId || createForm.branchId === 'GLOBAL')
                    ? `Please select a branch. Global cannot be assigned to ${getRoleDisplayName(createForm.role)}.`
                    : undefined
                }
                helperText={
                  !isBranchRequiredRole(createForm.role)
                    ? 'Global / Head Office allows institutional administration across all branches.'
                    : undefined
                }
              />
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-xs text-emerald-800">
              <span className="font-semibold">Assigned Branch:</span> Users created will be automatically assigned to your branch ({currentUser?.branch?.name || 'Assigned Branch'}).
            </div>
          )}

          {createForm.role === 'STUDENT' ? (
            <AdminStudentRegistrationForm
              formData={createForm}
              setFormData={setCreateForm}
              branches={branches}
              courses={courses}
              plans={plans}
              academicClasses={academicClasses}
              isBranchAdmin={isBranchAdmin}
              effectiveBranchId={isBranchAdmin ? String(currentUser?.branchId || '') : createForm.branchId}
              step={studentFormStep}
              setStep={setStudentFormStep}
              errorMsg={createModalError}
              setErrorMsg={setCreateModalError}
              actionLoading={actionLoading}
              documentFile={studentDocumentFile}
              onDocumentFileChange={setStudentDocumentFile}
              profileImageFile={studentProfileImageFile}
              onProfileImageFileChange={setStudentProfileImageFile}
              onCancel={() => {
                setShowCreateModal(false);
                setCreateModalError('');
                setStudentDocumentFile(null);
                setStudentProfileImageFile(null);
              }}
            />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Full Name"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                />

                <Input
                  label="Email Address"
                  type="email"
                  required
                  placeholder="user@example.com"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Password (min 6 chars)"
                  type="password"
                  required
                  placeholder="••••••••"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                />

                <Input
                  label="Mobile Number (Optional)"
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={createForm.mobile}
                  onChange={(e) => setCreateForm({ ...createForm, mobile: e.target.value })}
                />
              </div>

              {createForm.role === 'TEACHER' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label="Faculty Designation"
                    placeholder="e.g. Senior Lecturer"
                    value={createForm.designation}
                    onChange={(e) => setCreateForm({ ...createForm, designation: e.target.value })}
                  />
                  <Input
                    label="Academic Department"
                    placeholder="e.g. Computer Science"
                    value={createForm.department}
                    onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={actionLoading}
                  onClick={() => {
                    setShowCreateModal(false);
                    setCreateModalError('');
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={
                    actionLoading ||
                    !createForm.role ||
                    (!isBranchAdmin && isBranchRequiredRole(createForm.role) && (!createForm.branchId || createForm.branchId === 'GLOBAL'))
                  }
                >
                  {actionLoading ? 'Creating User...' : 'Provision User Account'}
                </Button>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* ============================================================= */}
      {/* MODAL 2: ADMIN REQUEST USER CREATION (EXCLUDING SUPER ADMIN)  */}
      {/* ============================================================= */}
      <Modal
        isOpen={showRequestModal}
        onClose={() => !actionLoading && setShowRequestModal(false)}
        title="Submit User Creation Request"
      >
        <form onSubmit={handleRequestUser} className="space-y-4">
          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900 flex items-start gap-2.5">
            <Send className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
            <p>
              Your request will be submitted directly to the Super Admin. Upon authorization, the user account will be provisioned automatically.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Full Name"
              required
              placeholder="e.g. Priya Banerjee"
              value={requestForm.fullName}
              onChange={(e) => setRequestForm({ ...requestForm, fullName: e.target.value })}
            />

            <Input
              label="Email Address"
              type="email"
              required
              placeholder="user@learnstudycenter.com"
              value={requestForm.email}
              onChange={(e) => setRequestForm({ ...requestForm, email: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Requested Role"
              required
              value={requestForm.requestedRole}
              onChange={(e) => setRequestForm({ ...requestForm, requestedRole: e.target.value })}
              options={[
                { value: 'TEACHER', label: '👨‍🏫 Faculty / Teacher' },
                { value: 'EXAM_CONTROLLER', label: '📋 Examination Controller' },
                { value: 'ADMIN', label: '⚙️ Administrator' },
                { value: 'STUDENT', label: '🎓 Student' },
              ]}
            />

            <Input
              label="Mobile Number (Optional)"
              type="tel"
              placeholder="e.g. 9876543210"
              value={requestForm.mobile}
              onChange={(e) => setRequestForm({ ...requestForm, mobile: e.target.value })}
            />
          </div>

          <Input
            label="Temporary Password (Optional, defaults to User@2026)"
            type="text"
            placeholder="User@2026"
            value={requestForm.temporaryPassword}
            onChange={(e) => setRequestForm({ ...requestForm, temporaryPassword: e.target.value })}
          />

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Purpose / Reason for Super Admin Review
            </label>
            <textarea
              rows={2}
              placeholder="State the institutional necessity or academic department for this account..."
              value={requestForm.notes}
              onChange={(e) => setRequestForm({ ...requestForm, notes: e.target.value })}
              className="w-full p-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionLoading}
              onClick={() => setShowRequestModal(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={actionLoading}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {actionLoading ? 'Submitting...' : 'Send Request to Super Admin'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================= */}
      {/* MODAL 3: SUPER ADMIN CONFIRM USER DELETION                    */}
      {/* ============================================================= */}
      <DeleteConfirmModal
        isOpen={deleteModal.open}
        onClose={() => !actionLoading && setDeleteModal({ open: false, user: null })}
        onConfirm={confirmDeleteUser}
        title="Permanently Delete User Account"
        itemName={deleteModal.user ? `${deleteModal.user.name} (${deleteModal.user.email} - ${deleteModal.user.role})` : ''}
        itemType="user account"
        warningText="Deleting this user will authoritatively purge their profile, notifications, and permissions. You cannot delete your own Super Admin account. Select your required time option below."
        loading={actionLoading}
      />

      <DeleteConfirmModal
        isOpen={bulkDeleteOpen}
        onClose={() => !actionLoading && setBulkDeleteOpen(false)}
        onConfirm={confirmBulkDeleteUsers}
        title="Delete Multiple User Accounts"
        itemName={`${selectedUserIds.length} selected user account(s)`}
        itemType="user accounts"
        warningText="Selected user accounts (excluding restricted or self accounts) will be purged according to the chosen time option."
        loading={actionLoading}
      />

      {/* ============================================================= */}
      {/* MODAL 4: SUPER ADMIN REJECT REQUEST MODAL                     */}
      {/* ============================================================= */}
      <Modal
        isOpen={rejectModal.open}
        onClose={() => !actionLoading && setRejectModal({ open: false, request: null, reason: '' })}
        title="Decline User Creation Request"
      >
        <div className="space-y-4">
          <p className="text-xs text-gray-500">
            Provide an explanation for declining this request. The submitting administrator will be notified.
          </p>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Reason for Declining
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Duplicate account, unverified credentials, or quota exceeded..."
              value={rejectModal.reason}
              onChange={(e) => setRejectModal({ ...rejectModal, reason: e.target.value })}
              className="w-full p-2.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-red-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
            <Button
              variant="outline"
              size="sm"
              disabled={actionLoading}
              onClick={() => setRejectModal({ open: false, request: null, reason: '' })}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={actionLoading}
              onClick={handleRejectRequest}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {actionLoading ? 'Rejecting...' : 'Decline Request'}
            </Button>
          </div>
        </div>
      </Modal>
      {/* ============================================================= */}
      {/* MODAL 5: SUPER ADMIN EDIT USER MODAL                          */}
      {/* ============================================================= */}
      <Modal
        isOpen={editModal.open}
        onClose={() => !actionLoading && setEditModal({ open: false, user: null })}
        title="Edit User Information (Super Admin)"
      >
        <form onSubmit={handleUpdateUser} className="space-y-4">
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-3 text-xs text-indigo-900 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-indigo-700 flex-shrink-0 mt-0.5" />
            <p>
              As Super Admin, you can edit this user&apos;s name, email, credentials, mobile, role assignment, and active status.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Full Name"
              required
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
            />

            <Input
              label="Email Address"
              type="email"
              required
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="User Role"
              required
              disabled={editModal.user?.id === currentUser?.id}
              value={editForm.role}
              onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
              options={
                isBranchAdmin
                  ? [
                      { value: 'STUDENT', label: '🎓 Branch Student' },
                      { value: 'TEACHER', label: '👨‍🏫 Faculty / Teacher' },
                      { value: 'EXAM_CONTROLLER', label: '📋 Exam Controller' },
                      { value: 'BRANCH_STAFF', label: '👥 Branch Staff' },
                    ]
                  : [
                {
                  value: 'STUDENT',
                  label: `🎓 Student${(!editForm.branchId || editForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                  disabled: !editForm.branchId || editForm.branchId === 'GLOBAL',
                },
                {
                  value: 'TEACHER',
                  label: `👨‍🏫 Faculty / Teacher${(!editForm.branchId || editForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                  disabled: !editForm.branchId || editForm.branchId === 'GLOBAL',
                },
                {
                  value: 'EXAM_CONTROLLER',
                  label: `📋 Exam Controller${(!editForm.branchId || editForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                  disabled: !editForm.branchId || editForm.branchId === 'GLOBAL',
                },
                {
                  value: 'BRANCH_STAFF',
                  label: `👥 Branch Staff${(!editForm.branchId || editForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                  disabled: !editForm.branchId || editForm.branchId === 'GLOBAL',
                },
                ...(isSuperAdmin
                  ? [
                      {
                        value: 'BRANCH_ADMIN',
                        label:
                          editModal.user?.role === 'STUDENT' || Boolean(editModal.user?.studentProfile)
                            ? '🏢 Branch Administrator (Not allowed for Students)'
                            : `🏢 Branch Administrator${(!editForm.branchId || editForm.branchId === 'GLOBAL') ? ' (Branch required)' : ''}`,
                        disabled:
                          editModal.user?.role === 'STUDENT' ||
                          Boolean(editModal.user?.studentProfile) ||
                          !editForm.branchId ||
                          editForm.branchId === 'GLOBAL',
                      },
                    ]
                  : []),
                ...(isSuperAdmin || isAdmin ? [{ value: 'ADMIN', label: '⚙️ Administrator' }] : []),
                ...(isSuperAdmin ? [{ value: 'SUPER_ADMIN', label: '👑 Super Administrator' }] : []),
              ]
              }
              helperText={
                editModal.user?.id === currentUser?.id
                  ? 'Self role change disabled'
                  : (editModal.user?.role === 'STUDENT' || Boolean(editModal.user?.studentProfile))
                  ? 'Students cannot be assigned as Branch Administrator.'
                  : (!editForm.branchId || editForm.branchId === 'GLOBAL')
                  ? 'Global selected: Only Administrator and Super Administrator can be assigned under Global.'
                  : ''
              }
            />

            <Select
              label="Account Status"
              required
              disabled={editModal.user?.id === currentUser?.id}
              value={editForm.status}
              onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'PENDING', label: 'Pending' },
                { value: 'SUSPENDED', label: 'Suspended' },
                { value: 'BLOCKED', label: 'Blocked' },
              ]}
              helperText={editModal.user?.id === currentUser?.id ? 'Self status change disabled' : ''}
            />
          </div>

          <div>
            <Select
              label={isBranchRequiredRole(editForm.role) ? 'Assigned Branch *' : 'Assigned Branch'}
              required={isBranchRequiredRole(editForm.role)}
              disabled={isBranchAdmin}
              value={editForm.branchId}
              onChange={(e) => {
                const newBranchId = e.target.value;
                if ((!newBranchId || newBranchId === 'GLOBAL') && isBranchRequiredRole(editForm.role)) {
                  setEditForm({
                    ...editForm,
                    branchId: newBranchId,
                    role: 'ADMIN',
                  });
                } else {
                  setEditForm({ ...editForm, branchId: newBranchId });
                }
              }}
              placeholder={isBranchRequiredRole(editForm.role) ? '-- Select a Branch (Required) --' : '-- Select an Assigned Branch --'}
              options={[
                {
                  value: '',
                  label: isBranchRequiredRole(editForm.role)
                    ? `-- Global (Not Allowed for ${getRoleDisplayName(editForm.role)}) --`
                    : '-- Global / Head Office (No Branch) --',
                  disabled: isBranchRequiredRole(editForm.role),
                },
                ...branches.map((b) => ({
                  value: String(b.id),
                  label: `${b.name} (${b.branchCode})`,
                })),
              ]}
              error={
                isBranchRequiredRole(editForm.role) && (!editForm.branchId || editForm.branchId === 'GLOBAL')
                  ? `Please select a branch. Global cannot be assigned to ${getRoleDisplayName(editForm.role)}.`
                  : undefined
              }
              helperText={
                !isBranchRequiredRole(editForm.role)
                  ? 'Global / Head Office allows institutional administration across all branches.'
                  : undefined
              }
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Mobile Number"
              type="tel"
              value={editForm.mobile}
              onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
            />

            <Input
              label="Reset Password (Optional)"
              type="password"
              placeholder="Leave blank to keep current"
              value={editForm.password}
              onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
            />
          </div>

          {editForm.role === 'TEACHER' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Faculty Designation"
                value={editForm.designation}
                onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
              />
              <Input
                label="Academic Department"
                value={editForm.department}
                onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
              />
            </div>
          )}

          {editForm.role === 'STUDENT' && (
            <Input
              label="Student ID (Optional override)"
              value={editForm.studentId}
              onChange={(e) => setEditForm({ ...editForm, studentId: e.target.value })}
            />
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={actionLoading}
              onClick={() => setEditModal({ open: false, user: null })}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={actionLoading || (isBranchRequiredRole(editForm.role) && (!editForm.branchId || editForm.branchId === 'GLOBAL'))}
            >
              {actionLoading ? 'Saving Changes...' : 'Save User Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      <BulkUploadModal
        isOpen={bulkUserUploadOpen}
        onClose={() => setBulkUserUploadOpen(false)}
        entityType="users"
        title="Bulk Upload Faculty, Controllers & Staff (Excel / CSV)"
        contextOptions={{ branches }}
        onSuccess={loadUsers}
      />
    </div>
  );
}

export default function UserManagementPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-gray-500">Loading user directory...</div>}>
      <UserManagementContent />
    </Suspense>
  );
}

