// ============================================================
// LSC ExamHub - Super Admin Branch 360° Overview
// Comprehensive Institutional Resource Inspector & Data Boundary Auditing
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import notify from '../../../../lib/notify';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import {
  Building2,
  ArrowLeft,
  Users,
  UserCheck,
  BookOpen,
  ClipboardCheck,
  CreditCard,
  ScanLine,
  Newspaper,
  ShieldAlert,
  Calendar,
  Mail,
  Phone,
  MapPin,
  Clock,
  Award,
  Activity,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Eye,
  UserCog,
  Plus,
  Edit2,
  Trash2,
  FileDown,
  Check,
  Printer,
  Layers,
} from 'lucide-react';
import api from '../../../../lib/api';
import { useAuth } from '../../../../context/AuthContext';
import { useSiteConfig } from '../../../../context/SiteConfigContext';
import { downloadBranchCertificatePdf, printBranchCertificateHtml } from '../../../../lib/branchCertificate';
import { formatFeatureLinesForInput } from '../../../../lib/courseFeatures';
import Card from '../../../../components/ui/Card';
import Badge from '../../../../components/ui/Badge';
import Button from '../../../../components/ui/Button';
import Input from '../../../../components/ui/Input';
import Modal from '../../../../components/ui/Modal';
import DeleteConfirmModal from '../../../../components/ui/DeleteConfirmModal';
import BranchGlobalCourseSelectorModal from '../../../../components/admin/BranchGlobalCourseSelectorModal';

export default function SuperAdminBranchDetailPage() {
  const routeParams = useParams();
  const branchId = routeParams?.id;
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { config: siteConfig } = useSiteConfig();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  const [branchData, setBranchData] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  // Edit Branch Info Modal state
  const [editBranchModalOpen, setEditBranchModalOpen] = useState(false);
  const [editBranchLoading, setEditBranchLoading] = useState(false);
  const [editBranchError, setEditBranchError] = useState('');
  const [editBranchSuccess, setEditBranchSuccess] = useState('');
  const [editBranchForm, setEditBranchForm] = useState({
    name: '',
    branchType: 'PHYSICAL',
    status: 'ACTIVE',
    email: '',
    phone: '',
    alternatePhone: '',
    address: '',
    city: '',
    district: '',
    state: '',
    country: 'India',
    postalCode: '',
    openingDate: '',
    workingHours: '',
    description: '',
    paymentUpiId: '',
    paymentAccountName: '',
    paymentBankName: '',
    paymentBankBranch: '',
    paymentAccountNumber: '',
    paymentIfscCode: '',
    bundleDiscountPercent: '10',
  });

  // Assign Branch Admin Modal state (Super Admin exclusive, non-students only)
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [assignLoading, setAssignLoading] = useState(false);
  const [assignError, setAssignError] = useState('');
  const [assignSuccess, setAssignSuccess] = useState('');
  const [assignMode, setAssignMode] = useState('EXISTING');
  const [assignUserId, setAssignUserId] = useState('');
  const [adminCandidates, setAdminCandidates] = useState([]);
  const [newAssignAdmin, setNewAssignAdmin] = useState({
    fullName: '',
    email: '',
    password: '',
    mobile: '',
  });

  // Branch Course Management state for Super Admin
  const [addCourseModalOpen, setAddCourseModalOpen] = useState(false);
  const [courseFormLoading, setCourseFormLoading] = useState(false);
  const [courseForm, setCourseForm] = useState({
    name: '',
    code: '',
    classLevel: '',
    duration: '6 Months',
    price: '1999',
    description: '',
    features: '',
    status: 'ACTIVE',
  });

  const [editingCourse, setEditingCourse] = useState(null);
  const [updatingCourse, setUpdatingCourse] = useState(false);

  const [deleteCourseModalOpen, setDeleteCourseModalOpen] = useState(false);
  const [courseToDelete, setCourseToDelete] = useState(null);
  const [deleteCourseLoading, setDeleteCourseLoading] = useState(false);
  const [globalCoursesModalOpen, setGlobalCoursesModalOpen] = useState(false);

  const loadBranchDetails = useCallback(async () => {
    try {
      setLoading(true);
      const [resBranch, resMetrics] = await Promise.allSettled([
        api.get(`/branches/${branchId}`),
        api.get(`/branches/${branchId}/metrics`),
      ]);

      if (resBranch.status === 'fulfilled' && resBranch.value?.success) {
        setBranchData(resBranch.value.data);
      }
      if (resMetrics.status === 'fulfilled' && resMetrics.value?.success) {
        setMetrics(resMetrics.value.data?.metrics);
      }
    } catch (err) {
      console.error('Failed to load branch 360 overview:', err);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  const loadAdminCandidates = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      const res = await api.get('/users?limit=200&excludeRole=STUDENT');
      if (res?.success) {
        const rawUsers = Array.isArray(res.data) ? res.data : (res.data?.users || res.data?.items || []);
        setAdminCandidates(
          rawUsers.filter((u) => u && u.role !== 'STUDENT' && u.role !== 'SUPER_ADMIN' && !u.studentProfile)
        );
      }
    } catch (err) {
      console.error('Failed to load eligible admin candidates:', err);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (branchId) {
      loadBranchDetails();
      loadAdminCandidates();
    }
  }, [branchId, loadBranchDetails, loadAdminCandidates]);

  const handleOpenEditBranch = () => {
    if (!branchData) return;
    setEditBranchForm({
      name: branchData.name || '',
      branchType: branchData.branchType || 'PHYSICAL',
      status: branchData.status || 'ACTIVE',
      email: branchData.email || '',
      phone: branchData.phone || '',
      alternatePhone: branchData.alternatePhone || '',
      address: branchData.address || '',
      city: branchData.city || '',
      district: branchData.district || '',
      state: branchData.state || '',
      country: branchData.country || 'India',
      postalCode: branchData.postalCode || '',
      openingDate: branchData.openingDate ? String(branchData.openingDate).split('T')[0] : '',
      workingHours: branchData.workingHours || '',
      description: branchData.description || '',
      paymentUpiId: branchData.paymentUpiId || '',
      paymentAccountName: branchData.paymentAccountName || '',
      paymentBankName: branchData.paymentBankName || '',
      paymentBankBranch: branchData.paymentBankBranch || '',
      paymentAccountNumber: branchData.paymentAccountNumber || '',
      paymentIfscCode: branchData.paymentIfscCode || '',
      bundleDiscountPercent:
        branchData.bundleDiscountPercent !== undefined && branchData.bundleDiscountPercent !== null
          ? String(Number(branchData.bundleDiscountPercent))
          : '10',
    });
    setEditBranchError('');
    setEditBranchSuccess('');
    setEditBranchModalOpen(true);
  };

  const handleUpdateBranchSubmit = async (e) => {
    e.preventDefault();
    setEditBranchError('');
    setEditBranchSuccess('');
    setEditBranchLoading(true);
    try {
      const res = await api.patch(`/branches/${branchId}`, editBranchForm);
      if (res?.success) {
        if (res.data) setBranchData(res.data);
        setEditBranchSuccess('Branch information updated successfully!');
        await loadBranchDetails();
        setTimeout(() => {
          setEditBranchModalOpen(false);
        }, 700);
      } else {
        setEditBranchError(res?.message || 'Failed to update branch details.');
      }
    } catch (err) {
      setEditBranchError(err.message || 'Error updating branch information.');
    } finally {
      setEditBranchLoading(false);
    }
  };

  const handleOpenAssignModal = () => {
    setAssignUserId(branchData?.adminUser?.id ? String(branchData.adminUser.id) : '');
    setAssignMode('EXISTING');
    setNewAssignAdmin({ fullName: '', email: '', password: '', mobile: '' });
    setAssignError('');
    setAssignSuccess('');
    loadAdminCandidates();
    setAssignModalOpen(true);
  };

  const handleAssignAdminSubmit = async (e) => {
    e.preventDefault();
    setAssignError('');
    setAssignSuccess('');
    setAssignLoading(true);
    try {
      let targetUserId = assignUserId ? parseInt(assignUserId, 10) : undefined;
      if (assignMode === 'NEW') {
        if (!newAssignAdmin.fullName.trim() || !newAssignAdmin.email.trim() || !newAssignAdmin.password.trim()) {
          setAssignError('Full name, email address, and password (min 6 chars) are required.');
          setAssignLoading(false);
          return;
        }
        const createRes = await api.post('/users', {
          fullName: newAssignAdmin.fullName.trim(),
          email: newAssignAdmin.email.trim(),
          password: newAssignAdmin.password,
          mobile: newAssignAdmin.mobile.trim(),
          role: 'BRANCH_ADMIN',
          branchId: parseInt(branchId, 10),
          status: 'ACTIVE',
        });
        if (!createRes?.success || !createRes?.data?.id) {
          setAssignError(createRes?.message || 'Failed to create Branch Administrator account.');
          setAssignLoading(false);
          return;
        }
        targetUserId = createRes.data.id;
      }

      const res = await api.post(`/branches/${branchId}/assign-admin`, {
        userId: targetUserId,
        adminUserId: targetUserId,
      });
      if (res?.success) {
        setAssignSuccess('Branch Administrator assigned successfully!');
        await Promise.all([loadBranchDetails(), loadAdminCandidates()]);
        setTimeout(() => {
          setAssignModalOpen(false);
        }, 700);
      } else {
        setAssignError(res?.message || 'Failed to assign Branch Administrator.');
      }
    } catch (err) {
      setAssignError(err.message || 'Error assigning administrator.');
    } finally {
      setAssignLoading(false);
    }
  };

  const handleOpenAddCourse = () => {
    setCourseForm({
      name: '',
      code: '',
      classLevel: '',
      duration: '6 Months',
      price: '1999',
      description: '',
      features: '',
      status: 'ACTIVE',
    });
    setAddCourseModalOpen(true);
  };

  const handleCreateBranchCourse = async (e) => {
    e.preventDefault();
    setCourseFormLoading(true);
    try {
      const payload = {
        name: courseForm.name.trim(),
        code: courseForm.code.trim().toUpperCase(),
        classLevel: courseForm.classLevel ? courseForm.classLevel.trim() : null,
        duration: courseForm.duration,
        price: courseForm.price,
        description: courseForm.description,
        features: courseForm.features,
        status: courseForm.status,
        scope: 'BRANCH',
        branchId: parseInt(branchId, 10),
      };
      const res = await api.post('/courses', payload);
      if (res.success) {
        setAddCourseModalOpen(false);
        setCourseForm({
          name: '',
          code: '',
          classLevel: '',
          duration: '6 Months',
          price: '1999',
          description: '',
          features: '',
          status: 'ACTIVE',
        });
        await loadBranchDetails();
      }
    } catch (err) {
      notify(err.message || 'Failed to add course to branch.');
    } finally {
      setCourseFormLoading(false);
    }
  };

  const handleOpenEditCourse = (course) => {
    setEditingCourse({
      id: course.id,
      name: course.name || course.title,
      code: course.code,
      classLevel: course.classLevel || '',
      duration: course.duration || '6 Months',
      price: course.price ? String(course.price) : '0',
      description: course.description || '',
      features: formatFeatureLinesForInput(course.features),
      status: course.status || 'ACTIVE',
    });
  };

  const handleUpdateBranchCourse = async (e) => {
    e.preventDefault();
    if (!editingCourse) return;
    setUpdatingCourse(true);
    try {
      const payload = {
        name: editingCourse.name.trim(),
        code: editingCourse.code.trim().toUpperCase(),
        classLevel: editingCourse.classLevel ? editingCourse.classLevel.trim() : null,
        duration: editingCourse.duration,
        price: editingCourse.price,
        description: editingCourse.description,
        features: editingCourse.features,
        status: editingCourse.status,
      };
      const res = await api.put(`/courses/${editingCourse.id}`, payload);
      if (res.success) {
        setEditingCourse(null);
        await loadBranchDetails();
      }
    } catch (err) {
      notify(err.message || 'Failed to update course.');
    } finally {
      setUpdatingCourse(false);
    }
  };

  const handleDeleteCourseClick = (course) => {
    setCourseToDelete(course);
    setDeleteCourseModalOpen(true);
  };

  const handleConfirmDeleteCourse = async ({ timeOption, scheduledAt, reason }) => {
    if (!courseToDelete) return;
    setDeleteCourseLoading(true);
    try {
      const res = await api.delete(`/courses/${courseToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res.success) {
        setDeleteCourseModalOpen(false);
        setCourseToDelete(null);
        await loadBranchDetails();
      } else {
        notify(res.message || 'Failed to delete course.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete course.');
    } finally {
      setDeleteCourseLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-gray-500">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-2" />
        <p className="text-xs font-semibold tracking-wide uppercase">
          Loading Branch 360° Institutional Records...
        </p>
      </div>
    );
  }

  if (!branchData) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-gray-200">
        <ShieldAlert className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-gray-900">Branch Not Found</h2>
        <p className="text-xs text-gray-500 mt-1 mb-4">
          The requested institutional branch does not exist or access is restricted.
        </p>
        <Link href="/super-admin/branches">
          <Button size="sm">
            <ArrowLeft className="w-4 h-4 mr-1.5" />
            Back to Branches
          </Button>
        </Link>
      </div>
    );
  }

  const {
    name,
    branchCode,
    registrationId,
    branchType = 'PHYSICAL',
    slug,
    description,
    email,
    phone,
    alternatePhone,
    address,
    city,
    district,
    state,
    country,
    postalCode,
    openingDate,
    workingHours,
    status,
    creator,
    adminUser,
    staff = [],
    teachers = [],
    examControllers = [],
    students = [],
    courses = [],
    exams = [],
    payments = [],
    subscriptions = [],
    branchPlans = [],
    resolvedPayment,
    totalRevenue = 0,
    pendingRevenue = 0,
    bundleDiscountPercent = 10,
    posts = [],
    omrTemplates = [],
    auditLogs = [],
    _count = {},
  } = branchData;

  const tabs = [
    { id: 'overview', label: 'Overview & Info', icon: Building2 },
    { id: 'full', label: 'Full Record (All-in-One)', icon: Layers },
    { id: 'students', label: `Students (${_count.students ?? students.length})`, icon: Users },
    { id: 'personnel', label: `Staff & Faculty (${(teachers.length + examControllers.length + staff.length)})`, icon: UserCheck },
    { id: 'academic', label: `Courses (${courses.length})`, icon: BookOpen },
    { id: 'exams', label: `Exams & OMR (${exams.length})`, icon: ClipboardCheck },
    { id: 'finance', label: `Payments (${_count.payments ?? payments.length})`, icon: CreditCard },
    { id: 'posts', label: `Notices & Posts (${_count.posts ?? posts.length})`, icon: Newspaper },
    { id: 'audits', label: `Audit Trail (${_count.auditLogs ?? auditLogs.length})`, icon: ShieldAlert },
  ];

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Super Admin Branch View Notice Banner (Requirement 36) */}
      <div className="p-3 bg-purple-900 text-purple-100 rounded-xl flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          <span className="px-2 py-0.5 bg-purple-800 text-purple-200 text-[10px] font-black tracking-wider uppercase rounded">
            SUPER ADMIN
          </span>
          <span className="text-xs font-medium">
            Viewing Controlled Branch Context:{' '}
            <strong className="text-white tracking-wide uppercase font-bold">{name}</strong> ({branchCode})
          </span>
        </div>
        <Link
          href="/super-admin/branches"
          className="text-xs text-purple-200 hover:text-white flex items-center gap-1 font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All Branches
        </Link>
      </div>

      {/* Main Header Card */}
      <Card className="bg-white border-gray-200 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center flex-shrink-0">
              <Building2 className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-black text-gray-950 tracking-tight">{name}</h1>
                <span className="font-mono text-xs font-bold bg-gray-100 text-gray-800 px-2 py-0.5 rounded">
                  {branchCode}
                </span>
                {registrationId && (
                  <span className="font-mono text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded">
                    Reg: {registrationId}
                  </span>
                )}
                <Badge variant={branchType === 'VIRTUAL' ? 'purple' : 'info'} size="sm">
                  {branchType === 'VIRTUAL' ? 'Virtual Branch' : 'Physical Branch'}
                </Badge>
                <Badge
                  variant={
                    status === 'ACTIVE'
                      ? 'success'
                      : status === 'SUSPENDED'
                      ? 'danger'
                      : status === 'ARCHIVED'
                      ? 'default'
                      : 'warning'
                  }
                  size="sm"
                >
                  {status}
                </Badge>
              </div>
              <p className="text-xs text-gray-500 mt-1 max-w-2xl">
                {description || 'Institutional center for competitive examination coaching and academic guidance.'}
              </p>
              <div className="flex items-center gap-4 text-[11px] text-gray-400 mt-2 flex-wrap">
                {city && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-gray-500" />
                    {city}, {district || state}
                  </span>
                )}
                {phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-gray-500" />
                    {phone}
                  </span>
                )}
                {email && (
                  <span className="flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-gray-500" />
                    {email}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap self-start md:self-auto print:hidden">
            <Button variant="outline" size="sm" onClick={loadBranchDetails}>
              <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleOpenEditBranch} className="border-blue-300 text-blue-800 hover:bg-blue-50">
              <Edit2 className="w-3.5 h-3.5 mr-1.5" />
              Update Info
            </Button>
            {isSuperAdmin && (
              <Button variant="outline" size="sm" onClick={handleOpenAssignModal} className="border-purple-300 text-purple-800 hover:bg-purple-50">
                <UserCheck className="w-3.5 h-3.5 mr-1.5" />
                {adminUser ? 'Change Admin' : 'Assign Branch Admin'}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => downloadBranchCertificatePdf(branchData, siteConfig)}
              className="border-emerald-400 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 font-bold"
            >
              <FileDown className="w-3.5 h-3.5 mr-1.5" />
              Certificate (PDF)
            </Button>
            <Button
              variant={activeTab === 'full' ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setActiveTab(activeTab === 'full' ? 'overview' : 'full')}
            >
              <Layers className="w-3.5 h-3.5 mr-1.5" />
              {activeTab === 'full' ? 'Tabbed View' : 'Full Record'}
            </Button>
            <Link href={`/admin/reports?branchId=${branchId}`}>
              <Button size="sm">
                <FileText className="w-3.5 h-3.5 mr-1.5" />
                Branch Report
              </Button>
            </Link>
          </div>
        </div>
      </Card>

      {/* KPI Overview Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Students</p>
          <p className="text-xl font-black text-gray-900 mt-1">{_count.students || students.length}</p>
        </div>
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Teachers</p>
          <p className="text-xl font-black text-blue-700 mt-1">{_count.teachers || teachers.length}</p>
        </div>
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Controllers</p>
          <p className="text-xl font-black text-purple-700 mt-1">{_count.examControllers || examControllers.length}</p>
        </div>
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Staff</p>
          <p className="text-xl font-black text-indigo-700 mt-1">{_count.staff || staff.length}</p>
        </div>
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Courses</p>
          <p className="text-xl font-black text-emerald-700 mt-1">{_count.courses || courses.length}</p>
        </div>
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Exams</p>
          <p className="text-xl font-black text-amber-700 mt-1">{_count.exams || exams.length}</p>
        </div>
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Payments</p>
          <p className="text-xl font-black text-teal-700 mt-1">{_count.payments || payments.length}</p>
        </div>
        <div className="p-3 bg-white border border-gray-200 rounded-xl text-center shadow-2xs">
          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Posts</p>
          <p className="text-xl font-black text-rose-700 mt-1">{_count.posts || posts.length}</p>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="border-b border-gray-200 bg-white rounded-t-xl px-4 flex items-center gap-2 overflow-x-auto shadow-2xs">
        {tabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 py-3 px-3 text-xs font-bold border-b-2 transition-colors whitespace-nowrap ${
                isActive
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-gray-500 hover:text-gray-900 hover:border-gray-300'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-600' : 'text-gray-400'}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB CONTENT PANELS */}
      <div className="space-y-6">
        {/* 1. OVERVIEW & CONTACT */}
        {(activeTab === 'overview' || activeTab === 'full') && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-600" />
                  Branch Registration, Location & Contact Specs
                </h3>
                <button
                  type="button"
                  onClick={handleOpenEditBranch}
                  className="text-[11px] font-bold text-blue-700 hover:underline flex items-center gap-1"
                >
                  <Edit2 className="w-3 h-3" /> Edit Info
                </button>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-3 gap-x-4 text-xs">
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">Unique Registration ID</dt>
                  <dd className="font-mono font-bold text-emerald-800 mt-0.5">{registrationId || 'Pending'}</dd>
                </div>
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">Branch Type / Opening</dt>
                  <dd className="font-medium text-gray-900 mt-0.5">
                    {branchType === 'VIRTUAL' ? 'Virtual Branch' : 'Physical Branch'} •{' '}
                    {openingDate ? new Date(openingDate).toLocaleDateString() : 'Not set'}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">Street Address</dt>
                  <dd className="font-medium text-gray-900 mt-0.5">{address || 'Not specified'}</dd>
                </div>
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">City / District</dt>
                  <dd className="font-medium text-gray-900 mt-0.5">
                    {city || 'N/A'}, {district || 'N/A'}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">State & Country</dt>
                  <dd className="font-medium text-gray-900 mt-0.5">
                    {state || 'N/A'}, {country || 'India'} {postalCode ? `- ${postalCode}` : ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">Working Hours</dt>
                  <dd className="font-medium text-gray-900 mt-0.5">{workingHours || 'Standard'}</dd>
                </div>
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">Primary Email</dt>
                  <dd className="font-medium text-gray-900 mt-0.5">{email || 'Not specified'}</dd>
                </div>
                <div>
                  <dt className="text-gray-400 font-semibold uppercase text-[10px]">Phones</dt>
                  <dd className="font-medium text-gray-900 mt-0.5">
                    {phone || 'N/A'} {alternatePhone && `| ${alternatePhone}`}
                  </dd>
                </div>
              </dl>
              <div className="pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-gray-500">
                  Authorized by: <strong className="text-gray-800">{creator?.adminProfile?.fullName || creator?.email || 'Super Administrator'}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => printBranchCertificateHtml(branchData, siteConfig)}
                    className="text-gray-600 hover:text-gray-900 font-semibold inline-flex items-center gap-1"
                  >
                    <Printer className="w-3 h-3" /> Print View
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBranchCertificatePdf(branchData, siteConfig)}
                    className="text-emerald-700 hover:text-emerald-900 font-bold inline-flex items-center gap-1"
                  >
                    <FileDown className="w-3 h-3" /> Download Certificate PDF
                  </button>
                </div>
              </div>
            </Card>

            {/* Branch Settlement UPI, Bank Account & Revenue Card */}
            <Card className="md:col-span-2 bg-gradient-to-br from-emerald-50/60 to-white border-emerald-200 shadow-xs p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-2">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-700" />
                  Branch Settlement UPI, Account &amp; Financial Revenue
                </h3>
                <Badge variant={resolvedPayment?.isBranchPaymentAccount ? 'success' : 'warning'} size="sm">
                  {resolvedPayment?.isBranchPaymentAccount ? 'Branch-Specific UPI Active' : 'Global UPI Fallback Active'}
                </Badge>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Active UPI ID</span>
                  <span className="font-mono font-bold text-emerald-900 break-all">
                    {resolvedPayment?.payment_upi_id || 'Global Default'}
                  </span>
                  <span className="text-[10px] text-gray-500 block mt-0.5">
                    {resolvedPayment?.isBranchPaymentAccount ? 'Dedicated Branch Account' : 'Branch UPI not set — routed to Global UPI'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Account / Bank</span>
                  <span className="font-semibold text-gray-900 block">
                    {resolvedPayment?.payment_account_name || name}
                  </span>
                  <span className="text-[10px] text-gray-500 font-mono block">
                    {resolvedPayment?.payment_bank_name ? `${resolvedPayment.payment_bank_name} • ${resolvedPayment.payment_ifsc_code || ''}` : 'Configured via UPI'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Verified Revenue</span>
                  <span className="text-lg font-black text-emerald-700 block">
                    ₹{Number(totalRevenue || 0).toLocaleString('en-IN')}
                  </span>
                  <span className="text-[10px] text-amber-700 block">
                    Pending: ₹{Number(pendingRevenue || 0).toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Bundle Discount &amp; Plans</span>
                  <span className="font-bold text-gray-900 block">
                    {Number(bundleDiscountPercent ?? 10)}% Instant Discount
                  </span>
                  <span className="text-[10px] text-gray-500 block">
                    {branchPlans.length} Branch Subscription Plan{branchPlans.length === 1 ? '' : 's'}
                  </span>
                </div>
              </div>
            </Card>

            <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b pb-2">
                <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-purple-600" />
                  Designated Branch Administrator
                </h3>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenAssignModal}
                    className="text-[11px] font-bold text-purple-700 hover:underline"
                  >
                    {adminUser ? 'Reassign Admin' : 'Assign Admin Now'}
                  </button>
                )}
              </div>
              {adminUser ? (
                <div className="flex items-start justify-between gap-3 bg-gray-50 p-4 rounded-xl">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
                      {adminUser.name?.charAt(0) || 'A'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm text-gray-900 break-words">{adminUser.name}</p>
                      <p className="text-xs text-gray-500 break-all">{adminUser.email}</p>
                      {adminUser.mobile && <p className="text-[11px] text-gray-400 mt-0.5">{adminUser.mobile}</p>}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <Badge variant="purple" size="sm">
                          {adminUser.role}
                        </Badge>
                        <span className="text-[11px] text-gray-400">Assigned Branch Head</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center bg-amber-50 rounded-xl border border-amber-200 space-y-2">
                  <AlertTriangle className="w-6 h-6 text-amber-600 mx-auto" />
                  <p className="text-xs font-bold text-amber-900">No Branch Administrator Assigned</p>
                  <p className="text-[11px] text-amber-700">
                    Only Super Admin can assign a non-student Branch Administrator for this branch.
                  </p>
                  {isSuperAdmin && (
                    <Button size="sm" onClick={handleOpenAssignModal} className="mt-1">
                      <UserCheck className="w-3.5 h-3.5 mr-1.5" />
                      Assign Branch Admin Yourself
                    </Button>
                  )}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* 2. STUDENTS TAB */}
        {(activeTab === 'students' || activeTab === 'full') && (
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                Enrolled Branch Students ({students.length})
              </h3>
              <Link href={`/admin/students?branchId=${branchId}`}>
                <Button size="sm" variant="outline">
                  View in Student Roster
                </Button>
              </Link>
            </div>
            <div className="overflow-x-auto touch-pan-x [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-emerald-600">
              <table className="min-w-max w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-4">Roll Number</th>
                    <th className="py-2.5 px-4">Email</th>
                    <th className="py-2.5 px-4">Admission Date</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-gray-400">
                        No students enrolled in this branch yet.
                      </td>
                    </tr>
                  ) : (
                    students.map((st) => (
                      <tr key={st.id} className="hover:bg-gray-50/80">
                        <td className="py-2.5 px-4 font-bold text-gray-900">
                          {st.fullName || st.user?.name || 'Student'}
                          {st.course?.name && (
                            <span className="block text-[10px] font-medium text-emerald-700">{st.course.name}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-gray-700">
                          {st.studentId || st.rollNumber || 'PENDING'}
                        </td>
                        <td className="py-2.5 px-4 text-gray-500">{st.user?.email || '—'}</td>
                        <td className="py-2.5 px-4 text-gray-500">
                          {st.createdAt ? new Date(st.createdAt).toLocaleDateString() : st.admissionDate ? new Date(st.admissionDate).toLocaleDateString() : 'N/A'}
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge variant={(st.approvalStatus || st.status) === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                            {st.approvalStatus || st.status || 'ACTIVE'}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* 3. PERSONNEL TAB (TEACHERS, CONTROLLERS, STAFF) */}
        {(activeTab === 'personnel' || activeTab === 'full') && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Teachers */}
            <Card className="bg-white border-gray-200 shadow-xs p-4 space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center justify-between">
                <span>Faculty & Teachers</span>
                <Badge variant="info" size="sm">{teachers.length}</Badge>
              </h4>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {teachers.length === 0 ? (
                  <p className="text-xs text-gray-400 py-4 text-center">No faculty assigned.</p>
                ) : (
                  teachers.map((t) => (
                    <div key={t.id} className="p-2.5 bg-gray-50 rounded-lg text-xs">
                      <p className="font-bold text-gray-900">{t.name || t.fullName || t.teacher?.user?.name || 'Faculty Member'}</p>
                      <p className="text-[10px] text-gray-500">{t.email || t.user?.email || t.teacher?.user?.email}</p>
                      <p className="text-[10px] text-emerald-700 font-semibold mt-1">
                        Role: {t.designation || t.role || 'Instructor'} {t.department ? `• ${t.department}` : ''} {t.isPrimary ? '• Primary Branch' : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Exam Controllers */}
            <Card className="bg-white border-gray-200 shadow-xs p-4 space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center justify-between">
                <span>Exam Controllers</span>
                <Badge variant="purple" size="sm">{examControllers.length}</Badge>
              </h4>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {examControllers.length === 0 ? (
                  <p className="text-xs text-gray-400 py-4 text-center">No controllers assigned.</p>
                ) : (
                  examControllers.map((ec) => (
                    <div key={ec.id} className="p-2.5 bg-gray-50 rounded-lg text-xs">
                      <p className="font-bold text-gray-900">{ec.name || ec.adminProfile?.fullName || ec.email}</p>
                      <p className="text-[10px] text-gray-500">{ec.email}</p>
                      <p className="text-[10px] text-purple-700 font-semibold mt-1">
                        Scope: {ec.roleTitle || 'Branch Examination Authority'}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </Card>

            {/* Branch Staff */}
            <Card className="bg-white border-gray-200 shadow-xs p-4 space-y-3">
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider flex items-center justify-between">
                <span>Branch Staff</span>
                <Badge variant="default" size="sm">{staff.length}</Badge>
              </h4>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {staff.length === 0 ? (
                  <p className="text-xs text-gray-400 py-4 text-center">No branch staff recorded.</p>
                ) : (
                  staff.map((s) => (
                    <div key={s.id} className="p-2.5 bg-gray-50 rounded-lg text-xs">
                      <p className="font-bold text-gray-900">{s.name || s.fullName || s.user?.name || 'Staff'}</p>
                      <p className="text-[10px] text-gray-500">{s.email || s.user?.email}</p>
                      <p className="text-[10px] text-gray-600 font-medium mt-1">
                        {s.designation || 'Staff'} • {s.department || 'Operations'}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        )}

        {/* 4. COURSES TAB */}
        {(activeTab === 'academic' || activeTab === 'full') && (
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Branch & Conducting Global Courses ({courses.length})
                </h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  Courses conducted by {name} • Policy:{' '}
                  <strong className="text-emerald-800">
                    {branchData?.restrictGlobalCourses !== false ? 'Selected Global Courses Only' : 'All Global Courses'}
                  </strong>{' '}
                  • Branch Self-Selection:{' '}
                  <strong className={branchData?.allowGlobalCourseSelection ? 'text-emerald-700' : 'text-amber-700'}>
                    {branchData?.allowGlobalCourseSelection ? 'Allowed' : 'Locked by Super Admin'}
                  </strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setGlobalCoursesModalOpen(true)}
                  className="flex items-center gap-1 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Manage Global Courses
                </Button>
                <Button size="xs" onClick={handleOpenAddCourse} className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white">
                  <Plus className="w-3.5 h-3.5" />
                  Add Course to Branch
                </Button>
              </div>
            </div>
            <div className="overflow-x-auto touch-pan-x [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-emerald-600">
              <table className="min-w-max w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-4">Course Title</th>
                    <th className="py-2.5 px-4">Code</th>
                    <th className="py-2.5 px-4">Duration</th>
                    <th className="py-2.5 px-4">Course Fee</th>
                    <th className="py-2.5 px-4">Scope</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {courses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-gray-400 space-y-2">
                        <BookOpen className="w-8 h-8 text-gray-300 mx-auto" />
                        <p>No branch-owned courses provisioned yet.</p>
                        <Button size="xs" onClick={handleOpenAddCourse} className="bg-emerald-600 hover:bg-emerald-700 text-white mt-1">
                          <Plus className="w-3.5 h-3.5 mr-1" />
                          Add Course to Branch
                        </Button>
                      </td>
                    </tr>
                  ) : (
                    courses.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50/80">
                        <td className="py-2.5 px-4 font-bold text-gray-900">{c.name || c.title}</td>
                        <td className="py-2.5 px-4 font-mono text-gray-600 font-bold">
                          <span className="bg-gray-100 px-1.5 py-0.5 rounded">{c.code}</span>
                        </td>
                        <td className="py-2.5 px-4 text-gray-600">{c.duration || '6 Months'}</td>
                        <td className="py-2.5 px-4 font-semibold text-emerald-900">
                          ₹{parseFloat(c.price || 0).toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge variant={c.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                            {c.scope || 'BRANCH'}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge variant={c.status === 'PUBLISHED' || c.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                            {c.status}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenEditCourse(c)}
                              className="p-1.5 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                              title="Edit Course"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDeleteCourseClick(c)}
                              className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                              title="Delete Course"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* 5. EXAMS & OMR TAB */}
        {(activeTab === 'exams' || activeTab === 'full') && (
          <div className="space-y-4">
            <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex items-center justify-between">
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Branch Examinations ({exams.length})
                </h3>
              </div>
              <div className="overflow-x-auto touch-pan-x [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-emerald-600">
                <table className="min-w-max w-full text-left text-xs">
                  <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Exam Name</th>
                      <th className="py-2.5 px-4">Code</th>
                      <th className="py-2.5 px-4">Duration</th>
                      <th className="py-2.5 px-4">Marks</th>
                      <th className="py-2.5 px-4">Scope</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {exams.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-gray-400">
                          No branch examinations scheduled yet.
                        </td>
                      </tr>
                    ) : (
                      exams.map((ex) => (
                        <tr key={ex.id} className="hover:bg-gray-50/80">
                          <td className="py-2.5 px-4 font-bold text-gray-900">{ex.title}</td>
                          <td className="py-2.5 px-4 font-mono text-gray-600">{ex.examCode}</td>
                          <td className="py-2.5 px-4 text-gray-600">{ex.durationMinutes} mins</td>
                          <td className="py-2.5 px-4 text-gray-600">{ex.totalMarks}</td>
                          <td className="py-2.5 px-4">
                            <Badge variant={ex.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                              {ex.scope || 'BRANCH'}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-4">
                            <Badge variant={ex.status === 'PUBLISHED' || ex.status === 'ACTIVE' ? 'success' : 'warning'} size="sm">
                              {ex.status}
                            </Badge>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* OMR Templates */}
            <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-gray-100">
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Branch OMR Evaluation Templates ({omrTemplates.length})
                </h3>
              </div>
              <div className="p-4">
                {omrTemplates.length === 0 ? (
                  <p className="text-xs text-gray-400 text-center py-4">No branch OMR templates generated.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {omrTemplates.map((tpl) => (
                      <div key={tpl.id} className="p-3 bg-gray-50 rounded-lg border border-gray-200 text-xs">
                        <p className="font-bold text-gray-900">{tpl.name}</p>
                        <p className="text-[11px] text-gray-500 mt-1">
                          Questions: {tpl.questionsCount ?? tpl.totalQuestions ?? 50} • Page: {tpl.pageSize || tpl.sheetType || 'A4'}
                          {tpl.code ? ` • ${tpl.code}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>
        )}

        {/* 6. PAYMENTS & SUBSCRIPTIONS */}
        {(activeTab === 'finance' || activeTab === 'full') && (
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Branch Payment Records ({payments.length})
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Verified Revenue: <strong className="text-emerald-700">₹{Number(totalRevenue || 0).toLocaleString('en-IN')}</strong>
                  {' • '}Pending: <strong className="text-amber-700">₹{Number(pendingRevenue || 0).toLocaleString('en-IN')}</strong>
                  {' • '}Active UPI: <strong className="font-mono text-gray-800">{resolvedPayment?.payment_upi_id || 'Global Default'}</strong>
                </p>
              </div>
              <Badge variant={resolvedPayment?.isBranchPaymentAccount ? 'success' : 'warning'} size="sm">
                {resolvedPayment?.isBranchPaymentAccount ? 'BRANCH UPI ACTIVE' : 'GLOBAL UPI FALLBACK'}
              </Badge>
            </div>
            <div className="overflow-x-auto touch-pan-x [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-emerald-600">
              <table className="min-w-max w-full text-left text-xs">
                <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-4">Student</th>
                    <th className="py-2.5 px-4">Course / Plan</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Transaction ID</th>
                    <th className="py-2.5 px-4">Recipient UPI &amp; Method</th>
                    <th className="py-2.5 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-gray-400">
                        No financial records recorded for this branch.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50/80">
                        <td className="py-2.5 px-4 font-bold text-gray-900">
                          {p.student?.fullName || p.student?.user?.name || 'Student'}
                          {p.student?.studentId && (
                            <span className="block text-[10px] font-mono text-gray-400">{p.student.studentId}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="font-semibold text-gray-800 block">
                            {p.course?.name || p.plan?.name || 'Admission Fee'}
                          </span>
                          {p.course && p.plan && (
                            <span className="text-[10px] text-emerald-700">+ {p.plan.name}</span>
                          )}
                        </td>
                        <td className="py-2.5 px-4 font-black text-emerald-700">₹{Number(p.amount || 0).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-4 font-mono text-gray-600">{p.transactionId || p.paymentReference || 'OFFLINE'}</td>
                        <td className="py-2.5 px-4 text-gray-600">
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.5 rounded border mr-1.5 ${
                              p.recipientScope === 'BRANCH'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-blue-50 text-blue-800 border-blue-200'
                            }`}
                          >
                            {p.recipientScope === 'BRANCH' ? 'BRANCH UPI' : 'GLOBAL UPI'}
                          </span>
                          <span className="font-mono text-[10px]">{p.recipientUpiId || resolvedPayment?.payment_upi_id || ''}</span>
                          <span className="block text-[10px] text-gray-400">{p.paymentMethod || 'UPI'}</span>
                        </td>
                        <td className="py-2.5 px-4">
                          <Badge variant={p.status === 'VERIFIED' ? 'success' : p.status === 'PENDING' ? 'warning' : 'danger'} size="sm">
                            {p.status}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* 7. POSTS & NOTICES */}
        {(activeTab === 'posts' || activeTab === 'full') && (
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100">
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                Branch Announcements & Notices ({posts.length})
              </h3>
            </div>
            <div className="divide-y divide-gray-100">
              {posts.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">No announcements posted for this branch.</p>
              ) : (
                posts.map((post) => (
                  <div key={post.id} className="p-4 hover:bg-gray-50/80 transition-colors flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-xs font-bold text-gray-900">{post.title}</h4>
                        <Badge variant="purple" size="sm">{post.category || 'NOTICE'}</Badge>
                        <Badge variant={post.status === 'ACTIVE' || post.status === 'PUBLISHED' ? 'success' : 'default'} size="sm">
                          {post.status}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-gray-500 mt-1 line-clamp-1">{post.content}</p>
                    </div>
                    <span className="text-[10px] text-gray-400 whitespace-nowrap">
                      {new Date(post.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Card>
        )}

        {/* 8. AUDIT LOGS */}
        {(activeTab === 'audits' || activeTab === 'full') && (
          <Card className="bg-white border-gray-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-gray-100">
              <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                Branch Security Audit Trail ({auditLogs.length})
              </h3>
            </div>
            <div className="divide-y divide-gray-100 font-mono text-[11px]">
              {auditLogs.length === 0 ? (
                <p className="text-xs font-sans text-gray-400 text-center py-8">No audit events recorded.</p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="p-3 hover:bg-gray-50 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                        {log.action}
                      </span>
                      <span className="text-gray-700 ml-2 font-sans">
                        {log.details || `${log.actorName || 'System'} (${log.actorRole || 'ADMIN'}) • ${log.entityType || 'RECORD'} #${log.entityId || ''}`}
                      </span>
                    </div>
                    <span className="text-gray-400 text-[10px] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </Card>
        )}
      </div>

      {/* ADD COURSE TO BRANCH MODAL */}
      {addCourseModalOpen && (
        <Modal
          isOpen={addCourseModalOpen}
          onClose={() => setAddCourseModalOpen(false)}
          title={`Add Course to Branch: ${name} (${branchCode})`}
        >
          <form onSubmit={handleCreateBranchCourse} className="space-y-4 text-xs">
            <Input
              label="Course / Program Name"
              required
              placeholder="e.g. Diploma in Web Development"
              value={courseForm.name}
              onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course Code"
                required
                placeholder="e.g. DWD-2026"
                value={courseForm.code}
                onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
              />
              <Input
                label="Duration"
                placeholder="e.g. 6 Months"
                value={courseForm.duration}
                onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course Fee (INR)"
                type="number"
                placeholder="1999"
                value={courseForm.price}
                onChange={(e) => setCourseForm({ ...courseForm, price: e.target.value })}
              />
              <div>
                <label className="block text-gray-700 font-bold mb-1">Status</label>
                <select
                  value={courseForm.status}
                  onChange={(e) => setCourseForm({ ...courseForm, status: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ACTIVE">ACTIVE (Published)</option>
                  <option value="INACTIVE">INACTIVE (Hidden)</option>
                </select>
              </div>
            </div>

            <div className="p-2.5 bg-purple-50 rounded-lg border border-purple-200 text-purple-900 text-[11px] flex items-center gap-2">
              <Building2 className="w-4 h-4 shrink-0 text-purple-600" />
              <span>Assigned Branch: <strong>{name}</strong> (Branch-Scoped Course)</span>
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">Course Description:</label>
              <textarea
                rows={3}
                placeholder="Curriculum summary, career outcomes, and learning modules..."
                value={courseForm.description}
                onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Course Highlights (One per line)
              </label>
              <textarea
                rows={4}
                placeholder={'Class 11 & 12 Focus: Complete syllabus coverage.\nFundamentals First: Strong basics for faster understanding.'}
                value={courseForm.features || ''}
                onChange={(e) => setCourseForm({ ...courseForm, features: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setAddCourseModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={courseFormLoading}>
                Add to Branch
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* EDIT COURSE MODAL */}
      {editingCourse && (
        <Modal
          isOpen={Boolean(editingCourse)}
          onClose={() => setEditingCourse(null)}
          title={`Edit Course: ${editingCourse.name}`}
        >
          <form onSubmit={handleUpdateBranchCourse} className="space-y-4 text-xs">
            <Input
              label="Course / Program Name"
              required
              value={editingCourse.name}
              onChange={(e) => setEditingCourse({ ...editingCourse, name: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course Code"
                required
                value={editingCourse.code}
                onChange={(e) => setEditingCourse({ ...editingCourse, code: e.target.value })}
              />
              <Input
                label="Duration"
                value={editingCourse.duration}
                onChange={(e) => setEditingCourse({ ...editingCourse, duration: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course Fee (INR)"
                type="number"
                value={editingCourse.price}
                onChange={(e) => setEditingCourse({ ...editingCourse, price: e.target.value })}
              />
              <div>
                <label className="block text-gray-700 font-bold mb-1">Status</label>
                <select
                  value={editingCourse.status}
                  onChange={(e) => setEditingCourse({ ...editingCourse, status: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ACTIVE">ACTIVE (Published)</option>
                  <option value="INACTIVE">INACTIVE (Hidden)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">Course Description:</label>
              <textarea
                rows={3}
                value={editingCourse.description}
                onChange={(e) => setEditingCourse({ ...editingCourse, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Course Highlights (One per line)
              </label>
              <textarea
                rows={4}
                placeholder={'Class 11 & 12 Focus: Complete syllabus coverage.\nFundamentals First: Strong basics for faster understanding.'}
                value={editingCourse.features || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, features: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setEditingCourse(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={updatingCourse}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* DELETE COURSE MODAL */}
      {deleteCourseModalOpen && courseToDelete && (
        <DeleteConfirmModal
          isOpen={deleteCourseModalOpen}
          onClose={() => {
            setDeleteCourseModalOpen(false);
            setCourseToDelete(null);
          }}
          onConfirm={handleConfirmDeleteCourse}
          title="Delete Branch Course"
          itemName={`${courseToDelete.name || courseToDelete.title} (${courseToDelete.code})`}
          itemType="course"
          warningText="Deleting this course unbinds enrolled students, exams, and curriculum modules according to institutional retention rules."
          loading={deleteCourseLoading}
        />
      )}

      {/* UPDATE BRANCH INFORMATION MODAL */}
      <Modal
        isOpen={editBranchModalOpen}
        onClose={() => setEditBranchModalOpen(false)}
        title={`Update Branch Information: ${name}`}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleUpdateBranchSubmit} className="space-y-4 text-xs">
          {editBranchError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">{editBranchError}</div>
          )}
          {editBranchSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{editBranchSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Name *</label>
              <input
                type="text"
                required
                value={editBranchForm.name}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, name: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Type</label>
              <select
                value={editBranchForm.branchType}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, branchType: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500 bg-white"
              >
                <option value="PHYSICAL">Physical Branch</option>
                <option value="VIRTUAL">Virtual Branch</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Status</label>
              <select
                value={editBranchForm.status}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, status: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500 bg-white"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Code</label>
              <input
                type="text"
                disabled
                value={branchCode || ''}
                className="w-full px-3 py-2 border bg-gray-100 font-mono text-gray-500 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Registration ID</label>
              <input
                type="text"
                disabled
                value={registrationId || ''}
                className="w-full px-3 py-2 border bg-emerald-50 font-mono text-emerald-800 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Opening Date</label>
              <input
                type="date"
                value={editBranchForm.openingDate}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, openingDate: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={editBranchForm.email}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, email: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Primary Phone</label>
              <input
                type="text"
                value={editBranchForm.phone}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, phone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Alternate Phone</label>
              <input
                type="text"
                value={editBranchForm.alternatePhone}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, alternatePhone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Street Address</label>
              <input
                type="text"
                value={editBranchForm.address}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, address: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Working Hours</label>
              <input
                type="text"
                value={editBranchForm.workingHours}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, workingHours: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">City</label>
              <input
                type="text"
                value={editBranchForm.city}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, city: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">District</label>
              <input
                type="text"
                value={editBranchForm.district}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, district: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">State</label>
              <input
                type="text"
                value={editBranchForm.state}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, state: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Postal Code</label>
              <input
                type="text"
                value={editBranchForm.postalCode}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, postalCode: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Country</label>
              <input
                type="text"
                value={editBranchForm.country}
                onChange={(e) => setEditBranchForm({ ...editBranchForm, country: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={editBranchForm.description}
              onChange={(e) => setEditBranchForm({ ...editBranchForm, description: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2.5">
            <p className="font-bold text-emerald-950 text-[11px] uppercase tracking-wider">
              Branch Settlement UPI, Account &amp; Bundle Discount (%)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Branch UPI ID</label>
                <input
                  type="text"
                  placeholder="Leave blank to use Global UPI"
                  value={editBranchForm.paymentUpiId}
                  onChange={(e) => setEditBranchForm({ ...editBranchForm, paymentUpiId: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg bg-white font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Instant Bundle Discount (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={editBranchForm.bundleDiscountPercent}
                  onChange={(e) => setEditBranchForm({ ...editBranchForm, bundleDiscountPercent: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg bg-white font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Payee / Account Name</label>
                <input
                  type="text"
                  value={editBranchForm.paymentAccountName}
                  onChange={(e) => setEditBranchForm({ ...editBranchForm, paymentAccountName: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Bank &amp; IFSC</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    placeholder="Bank Name"
                    value={editBranchForm.paymentBankName}
                    onChange={(e) => setEditBranchForm({ ...editBranchForm, paymentBankName: e.target.value })}
                    className="w-full px-2.5 py-2 border rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="IFSC Code"
                    value={editBranchForm.paymentIfscCode}
                    onChange={(e) => setEditBranchForm({ ...editBranchForm, paymentIfscCode: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-2 border rounded-lg bg-white font-mono uppercase"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setEditBranchModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={editBranchLoading}>
              {editBranchLoading ? 'Updating...' : 'Save Branch Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ASSIGN BRANCH ADMIN MODAL (SUPER ADMIN EXCLUSIVE • STUDENTS EXCLUDED) */}
      <Modal
        isOpen={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={`Assign Branch Administrator: ${name}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAssignAdminSubmit} className="space-y-4 text-xs">
          {assignError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg">{assignError}</div>
          )}
          {assignSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{assignSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-gray-100 rounded-lg">
            <button
              type="button"
              onClick={() => { setAssignMode('EXISTING'); setAssignError(''); }}
              className={`py-2 px-3 rounded-md font-bold transition-colors ${
                assignMode === 'EXISTING' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-gray-600'
              }`}
            >
              Existing Non-Student User
            </button>
            <button
              type="button"
              onClick={() => { setAssignMode('NEW'); setAssignError(''); }}
              className={`py-2 px-3 rounded-md font-bold transition-colors ${
                assignMode === 'NEW' ? 'bg-white text-purple-800 shadow-2xs' : 'text-gray-600'
              }`}
            >
              Create New Branch Admin
            </button>
          </div>

          {assignMode === 'EXISTING' ? (
            <div>
              <label className="block font-semibold text-gray-700 mb-1.5">
                Select Eligible Staff / Administrator (Students Excluded) *
              </label>
              <select
                required
                value={assignUserId}
                onChange={(e) => setAssignUserId(e.target.value)}
                className="w-full px-3 py-2.5 border rounded-lg focus:ring-1 focus:ring-emerald-500 bg-white"
              >
                <option value="">-- Choose Eligible Non-Student User --</option>
                {adminCandidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email}) - {u.role}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={newAssignAdmin.fullName}
                    onChange={(e) => setNewAssignAdmin({ ...newAssignAdmin, fullName: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Mobile Number</label>
                  <input
                    type="text"
                    value={newAssignAdmin.mobile}
                    onChange={(e) => setNewAssignAdmin({ ...newAssignAdmin, mobile: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={newAssignAdmin.email}
                    onChange={(e) => setNewAssignAdmin({ ...newAssignAdmin, email: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Password (min 6 chars) *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newAssignAdmin.password}
                    onChange={(e) => setNewAssignAdmin({ ...newAssignAdmin, password: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px]">
            <strong>Policy Enforcement:</strong> No student can ever be assigned as Branch Administrator. Only Super Admin assigns Branch Administrators.
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={assignLoading}>
              {assignLoading ? 'Saving...' : assignMode === 'NEW' ? 'Create & Assign Admin' : 'Confirm Assignment'}
            </Button>
          </div>
        </form>
      </Modal>

      <BranchGlobalCourseSelectorModal
        isOpen={globalCoursesModalOpen}
        onClose={() => setGlobalCoursesModalOpen(false)}
        branchId={branchId}
        isSuperAdmin={isSuperAdmin}
        allowBranchSwitch={false}
        onSaved={loadBranchDetails}
      />
    </div>
  );
}
