// ============================================================
// LSC ExamHub - Admin Student Management
// Verification, Approval, Suspension, and Academic Records
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import api, { resolveBackendAssetUrl } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import { formatPriceOptionText } from '../../../lib/pricing';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import { compressDocumentFile, formatBytesCompact } from '../../../lib/imageCompressor';
import { downloadStudentProfilePdf, exportStudentsToExcel } from '../../../lib/studentExport';
import { analyzeLinkSafety, isSafeUrlForUse } from '../../../lib/linkSafety';
import {
  buildCertificateShareContent,
  buildMailtoHref,
  buildGmailComposeUrl,
  buildWhatsAppHref,
} from '../../../lib/certificateShare';
import {
  Users,
  Search,
  CheckCircle,
  XCircle,
  Eye,
  ShieldAlert,
  UserCheck,
  UserX,
  Filter,
  Info,
  Clock,
  GraduationCap,
  Trash2,
  Award,
  Upload,
  Link2,
  ExternalLink,
  Edit3,
  FileDown,
  FileSpreadsheet,
  BookPlus,
  CreditCard,
  Gift,
  Wallet,
  Building2,
  Mail,
  MessageCircle,
  Send,
  BookOpen,
  Layers,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

function resolveAssetUrl(url) {
  return resolveBackendAssetUrl(url);
}

const HAND_OPEN_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 24 24'%3E%3Cpath fill='%23ffffff' stroke='%230f172a' stroke-width='2' stroke-linejoin='round' stroke-linecap='round' d='M 8.5 13 L 8.5 5.5 C 8.5 4.1 11 4.1 11 5.5 L 11 10 L 11.2 4 C 11.2 2.6 13.8 2.6 13.8 4 L 13.8 10 L 14 5.2 C 14 3.8 16.5 3.8 16.5 5.2 L 16.5 10.5 L 16.7 7.2 C 16.7 5.8 19.2 5.8 19.2 7.2 L 19.2 14 C 19.2 17.8 16.5 20.5 12.8 20.5 L 10.2 20.5 C 8.2 20.5 6.8 19.3 5.5 17.8 L 3.4 15 C 2.6 13.9 3.7 12.3 5 12.7 L 8.5 13.8 Z'/%3E%3C/svg%3E") 12 12, grab`;

const HAND_GRAB_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 24 24'%3E%3Cpath fill='%23ffffff' stroke='%230f172a' stroke-width='2' stroke-linejoin='round' stroke-linecap='round' d='M 6.5 11.5 C 6.5 10 8.5 10 8.5 11.5 L 8.5 12.2 L 8.8 9.2 C 8.8 7.8 11.2 7.8 11.2 9.2 L 11.2 12 L 11.5 8.8 C 11.5 7.4 13.8 7.4 13.8 8.8 L 13.8 12 L 14.1 9.4 C 14.1 8 16.4 8 16.4 9.4 L 16.4 12.2 L 16.6 10.4 C 16.6 9.1 18.8 9.1 18.8 10.4 L 18.8 14.8 C 18.8 18 16.3 20.5 12.8 20.5 L 10.4 20.5 C 8 20.5 6.2 18.6 5.2 16.5 L 4.4 14.8 C 3.9 13.7 4.9 12.4 6 12.8 L 6.5 13 Z'/%3E%3C/svg%3E") 12 12, grabbing`;

export default function AdminStudentsPage() {
  const { user: currentUser } = useAuth();
  const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(currentUser?.role);
  const canManageStudents = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('status') || '';
    }
    return '';
  });
  const [classFilter, setClassFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [meta, setMeta] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const tableScrollRef = React.useRef(null);
  const dragPanRef = React.useRef({ isDown: false, startX: 0, scrollLeft: 0 });
  const [isDraggingTable, setIsDraggingTable] = useState(false);
  const [branchFilter, setBranchFilter] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('branchId') || '';
    }
    return '';
  });
  const [branches, setBranches] = useState([]);
  const [plans, setPlans] = useState([]);
  const [academicClasses, setAcademicClasses] = useState([]);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [actionModal, setActionModal] = useState({ open: false, type: '', student: null });
  const [processing, setProcessing] = useState(false);
  const [actionReason, setActionReason] = useState('');

  // Internal Edit Student Modal state
  const [editModal, setEditModal] = useState({ open: false, student: null });
  const [editForm, setEditForm] = useState({
    fullName: '',
    fatherName: '',
    motherName: '',
    email: '',
    mobile: '',
    aadhaarNo: '',
    dateOfBirth: '',
    gender: 'Male',
    address: '',
    classLevel: '',
    studentId: '',
    branchId: '',
    courseId: '',
    batchId: '',
    approvalStatus: 'ACTIVE',
    password: '',
  });
  const [editDocFile, setEditDocFile] = useState(null);
  const [editDocMeta, setEditDocMeta] = useState(null);
  const [editPhotoFile, setEditPhotoFile] = useState(null);
  const [editPhotoMeta, setEditPhotoMeta] = useState(null);
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Assign Course / Subscription (Free or Paid + Auto-Queueing) Modal state
  const [assignModal, setAssignModal] = useState({ open: false, student: null });
  const [assignForm, setAssignForm] = useState({
    courseId: '',
    batchId: '',
    courseBillingType: 'FREE',
    courseAmount: '',
    couponCode: '',
    setPrimaryCourse: false,
    planId: '',
    planBillingType: 'FREE',
    planAmount: '',
    paymentMethod: 'CASH',
    transactionId: '',
    notes: '',
  });
  const [assignCouponPreview, setAssignCouponPreview] = useState(null);
  const [assignCouponMsg, setAssignCouponMsg] = useState('');
  const [validatingAssignCoupon, setValidatingAssignCoupon] = useState(false);
  const [assignError, setAssignError] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [certDeleteId, setCertDeleteId] = useState(null);
  const [deletingCert, setDeletingCert] = useState(false);
  const [cancelAccessTarget, setCancelAccessTarget] = useState(null);
  const [cancellingAccess, setCancellingAccess] = useState(false);

  // Course Completion Certificate modal state
  const [certModal, setCertModal] = useState({ open: false, student: null });
  const [certForm, setCertForm] = useState({
    title: 'Course Completion Certificate',
    courseId: '',
    sourceType: 'UPLOAD', // 'UPLOAD' | 'LINK'
    certificateUrl: '',
    remarks: '',
    file: null,
  });
  const [certPreviewUrl, setCertPreviewUrl] = useState('');
  const [issuingCert, setIssuingCert] = useState(false);
  const [previewCertModal, setPreviewCertModal] = useState({ open: false, cert: null, student: null });
  const [shareCertState, setShareCertState] = useState({
    open: false,
    cert: null,
    student: null,
    email: '',
    mobile: '',
    subject: '',
    body: '',
    whatsappMessage: '',
    courseName: '',
    branchName: '',
  });
  const [courses, setCourses] = useState([]);

  const loadStudents = async (overrides = {}) => {
    setLoading(true);
    try {
      const targetPage = overrides.page ?? page;
      const targetLimit = overrides.limit ?? limit;
      const targetSearch = overrides.search !== undefined ? overrides.search : searchTerm;
      const targetCourse = overrides.courseId !== undefined ? overrides.courseId : courseFilter;
      const targetBatch = overrides.batchId !== undefined ? overrides.batchId : batchFilter;

      const query = new URLSearchParams();
      query.append('page', String(targetPage));
      query.append('limit', String(targetLimit));
      if (statusFilter) query.append('status', statusFilter);
      if (classFilter) query.append('classLevel', classFilter);
      if (targetCourse) query.append('courseId', targetCourse);
      if (targetBatch) query.append('batchId', targetBatch);
      if (targetSearch) query.append('search', targetSearch);
      if (branchFilter && isSuperOrGlobalAdmin) query.append('branchId', branchFilter);

      const res = await api.get(`/students?${query.toString()}`, {}, { bypassCache: true });
      if (res.success && res.data) {
        setStudents(res.data);
        if (res.meta) {
          setMeta(res.meta);
        }
      }
    } catch (err) {
      console.error('Failed to load students:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [page, limit, statusFilter, classFilter, courseFilter, batchFilter, branchFilter, isSuperOrGlobalAdmin]);

  const searchMountedRef = React.useRef(false);
  useEffect(() => {
    if (!searchMountedRef.current) {
      searchMountedRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      if (page !== 1) {
        setPage(1);
      } else {
        loadStudents({ page: 1, search: searchTerm });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    Promise.all([
      api.get('/courses').catch(() => ({})),
      api.get('/subscriptions/plans?all=true').catch(() => ({})),
      api.get('/curriculum/classes').catch(() => ({})),
      isSuperOrGlobalAdmin ? api.get('/branches?limit=500').catch(() => ({})) : Promise.resolve(null),
    ]).then(([coursesRes, plansRes, classesRes, branchesRes]) => {
      if (coursesRes?.success && Array.isArray(coursesRes.data)) setCourses(coursesRes.data);
      if (plansRes?.success && Array.isArray(plansRes.data)) setPlans(plansRes.data);
      if (classesRes?.success && Array.isArray(classesRes.data)) setAcademicClasses(classesRes.data);
      if (branchesRes?.success && Array.isArray(branchesRes.data)) setBranches(branchesRes.data);
    });
  }, [isSuperOrGlobalAdmin]);

  const handleSearch = (e) => {
    e.preventDefault();
    if (page !== 1) {
      setPage(1);
    } else {
      loadStudents({ page: 1, search: searchTerm });
    }
  };

  const filterBatches = React.useMemo(() => {
    if (courseFilter) {
      const c = courses.find((item) => String(item.id) === String(courseFilter));
      return (c?.batches || []).map((b) => ({ ...b, courseName: c.name }));
    }
    return courses.flatMap((c) => (c.batches || []).map((b) => ({ ...b, courseName: c.name })));
  }, [courses, courseFilter]);

  const handleAction = async () => {
    if (!actionModal.student) return;
    setProcessing(true);

    try {
      const id = actionModal.student.id;
      if (actionModal.type === 'APPROVE') {
        await api.post(`/students/${id}/approve`);
      } else if (actionModal.type === 'REJECT') {
        await api.post(`/students/${id}/reject`, { reason: actionReason });
      } else if (actionModal.type === 'SUSPEND') {
        await api.post(`/students/${id}/suspend`);
      } else if (actionModal.type === 'ACTIVATE') {
        await api.post(`/students/${id}/activate`);
      }

      setActionModal({ open: false, type: '', student: null });
      setActionReason('');
      loadStudents();
    } catch (err) {
      notify(err.message || 'Action failed.');
    } finally {
      setProcessing(false);
    }
  };

  const openCertificateSharePanel = (cert, student) => {
    const share = buildCertificateShareContent({ cert, student });
    setShareCertState({
      open: true,
      cert,
      student,
      email: share.recipientEmail,
      mobile: share.recipientMobile,
      subject: share.subject,
      body: share.body,
      whatsappMessage: share.whatsappMessage,
      courseName: share.courseName,
      branchName: share.branchName,
    });
  };

  const handleDispatchEmail = async (useGmail = false) => {
    if (!shareCertState.cert) return;
    if (!isSafeUrlForUse(shareCertState.cert.certificateUrl)) {
      notify('Blocked: This certificate link failed content safety verification.');
      return;
    }

    if (!useGmail) {
      try {
        const res = await api.post(`/certificates/${shareCertState.cert.id}/dispatch`, {
          channel: 'EMAIL',
          recipient: shareCertState.email,
          subject: shareCertState.subject,
          message: shareCertState.body,
        });
        if (res?.data?.delivered) {
          notify(`Certificate emailed directly via server SMTP (${shareCertState.email}).`);
          setShareCertState((prev) => ({ ...prev, open: false }));
          return;
        }
      } catch (err) {
        if (err?.message && !/not configured/i.test(err.message)) {
          notify(err.message);
        }
      }
    } else {
      api
        .post(`/certificates/${shareCertState.cert.id}/share-log`, {
          channel: 'EMAIL',
          recipient: shareCertState.email,
        })
        .catch(() => {});
    }

    const targetUrl = useGmail
      ? buildGmailComposeUrl({
          to: shareCertState.email,
          subject: shareCertState.subject,
          body: shareCertState.body,
        })
      : buildMailtoHref({
          to: shareCertState.email,
          subject: shareCertState.subject,
          body: shareCertState.body,
        });

    if (useGmail) {
      window.open(targetUrl, '_blank', 'noopener,noreferrer');
    } else {
      window.location.href = targetUrl;
    }
  };

  const handleDispatchWhatsApp = async () => {
    if (!shareCertState.cert) return;
    if (!isSafeUrlForUse(shareCertState.cert.certificateUrl)) {
      notify('Blocked: This certificate link failed content safety verification.');
      return;
    }
    try {
      const res = await api.post(`/certificates/${shareCertState.cert.id}/dispatch`, {
        channel: 'WHATSAPP',
        recipient: shareCertState.mobile,
        message: shareCertState.whatsappMessage || shareCertState.body,
      });
      if (res?.data?.delivered) {
        notify(`Certificate sent via WhatsApp API (${shareCertState.mobile}).`);
        setShareCertState((prev) => ({ ...prev, open: false }));
        return;
      }
    } catch (err) {
      if (err?.message && !/not configured/i.test(err.message)) {
        notify(err.message);
      }
    }

    const waUrl = buildWhatsAppHref({
      mobile: shareCertState.mobile,
      message: shareCertState.whatsappMessage || shareCertState.body,
    });
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleOpenCertModal = (student) => {
    setCertModal({ open: true, student });
    setCertForm({
      title: 'Course Completion Certificate',
      courseId: student.courseId ? String(student.courseId) : (courses[0]?.id ? String(courses[0].id) : ''),
      sourceType: 'UPLOAD',
      certificateUrl: '',
      remarks: '',
      file: null,
    });
    setCertPreviewUrl('');
  };

  const handleIssueCertificate = async (e) => {
    e.preventDefault();
    if (!certModal.student) return;
    if (certForm.sourceType === 'UPLOAD' && !certForm.file) {
      notify('Please select a certificate image file to upload.');
      return;
    }
    if (certForm.sourceType === 'LINK' && !certForm.certificateUrl.trim()) {
      notify('Please enter the certificate image or document link URL.');
      return;
    }
    if (certForm.sourceType === 'LINK') {
      const linkSafety = analyzeLinkSafety(certForm.certificateUrl.trim());
      if (!linkSafety.safe) {
        notify(linkSafety.reason || 'Vulgar or inappropriate certificate link automatically rejected.');
        return;
      }
    }

    setIssuingCert(true);
    try {
      let res;
      if (certForm.sourceType === 'UPLOAD' && certForm.file) {
        const fd = new FormData();
        fd.append('studentId', String(certModal.student.id));
        if (certForm.courseId) fd.append('courseId', certForm.courseId);
        fd.append('title', certForm.title || 'Course Completion Certificate');
        fd.append('sourceType', 'UPLOAD');
        if (certForm.remarks) fd.append('remarks', certForm.remarks);
        fd.append('certificateImage', certForm.file);
        res = await api.post('/certificates', fd);
      } else {
        res = await api.post('/certificates', {
          studentId: certModal.student.id,
          courseId: certForm.courseId || null,
          title: certForm.title || 'Course Completion Certificate',
          sourceType: 'LINK',
          certificateUrl: certForm.certificateUrl.trim(),
          remarks: certForm.remarks,
        });
      }

      if (res?.success) {
        const targetStudent = certModal.student;
        setCertModal({ open: false, student: null });
        setCertPreviewUrl('');
        await loadStudents();
        if (res.data) {
          openCertificateSharePanel(res.data, targetStudent);
        } else {
          notify(res.message || 'Certificate issued successfully!');
        }
      }
    } catch (err) {
      notify(err.message || 'Failed to issue certificate.');
    } finally {
      setIssuingCert(false);
    }
  };

  const handleDeleteCertificate = (certId) => {
    setCertDeleteId(certId);
  };

  const handleConfirmDeleteCertificate = async () => {
    if (!certDeleteId) return;
    setDeletingCert(true);
    try {
      const res = await api.delete(`/certificates/${certDeleteId}`);
      if (res?.success) {
        await loadStudents();
        if (selectedStudent) {
          setSelectedStudent(prev => prev ? {
            ...prev,
            certificates: (prev.certificates || []).filter(c => c.id !== certDeleteId),
          } : null);
        }
        setCertDeleteId(null);
      }
    } catch (err) {
      notify(err.message || 'Failed to delete certificate.');
    } finally {
      setDeletingCert(false);
    }
  };

  const handleDeleteStudentClick = (student) => {
    setStudentToDelete(student);
    setDeleteModalOpen(true);
  };

  const handleConfirmDeleteStudent = async ({ timeOption, scheduledAt, reason }) => {
    if (!studentToDelete) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete(`/students/${studentToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        setSelectedStudentIds((prev) => prev.filter((id) => id !== studentToDelete.id));
        setDeleteModalOpen(false);
        setStudentToDelete(null);
        await loadStudents();
      } else {
        notify(res?.message || 'Failed to delete student.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete student.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleConfirmBulkDeleteStudents = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedStudentIds.length === 0) return;
    setDeleteLoading(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'students',
        ids: selectedStudentIds,
        timeOption,
        scheduledAt,
        reason,
      });
      setBulkDeleteOpen(false);
      setSelectedStudentIds([]);
      await loadStudents();
      if (res?.message) notify(res.message);
    } catch (err) {
      notify(err.message || 'Failed to delete selected students.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleOpenDetailModal = async (student) => {
    setSelectedStudent(student);
    setDetailModalOpen(true);
    setLoadingDetail(true);
    try {
      const res = await api.get(`/students/${student.id}`);
      if (res?.success && res.data) {
        setSelectedStudent(res.data);
      }
    } catch (err) {
      console.error('Failed to refresh full student details:', err);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleDownloadSinglePdf = async (student) => {
    try {
      const res = await api.get(`/students/${student.id}`);
      downloadStudentProfilePdf(res?.data || student);
    } catch (_) {
      downloadStudentProfilePdf(student);
    }
  };

  const handleExportExcelReport = async () => {
    setExportingExcel(true);
    try {
      const query = new URLSearchParams({ limit: '5000' });
      if (branchFilter && isSuperOrGlobalAdmin) query.append('branchId', branchFilter);
      if (statusFilter) query.append('status', statusFilter);
      if (classFilter) query.append('classLevel', classFilter);
      if (searchTerm) query.append('search', searchTerm);

      const res = await api.get(`/students?${query.toString()}`, {}, { bypassCache: true });
      const rows = res?.data || [];
      const selectedBranchObj = branches.find((b) => String(b.id) === String(branchFilter));
      const scopeLabel = isSuperOrGlobalAdmin
        ? (selectedBranchObj ? `${selectedBranchObj.name} (${selectedBranchObj.branchCode})` : 'All Branches — Full Institute Report')
        : (currentUser?.branch?.name || 'Branch Students Report');
      const filePrefix = isSuperOrGlobalAdmin
        ? (selectedBranchObj ? `Branch_Students_${selectedBranchObj.branchCode}` : 'Full_Institute_Students_Report')
        : 'Branch_Students_Report';

      exportStudentsToExcel(rows, { scopeLabel, filePrefix });
    } catch (err) {
      notify(err.message || 'Failed to export Excel report.');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleOpenEditModal = (student) => {
    setEditError('');
    setEditDocFile(null);
    setEditDocMeta(null);
    setEditPhotoFile(null);
    setEditPhotoMeta(null);
    setEditForm({
      fullName: student.fullName || '',
      fatherName: student.fatherName || '',
      motherName: student.motherName || '',
      email: student.user?.email || '',
      mobile: student.mobile || '',
      aadhaarNo: student.aadhaarNo || '',
      dateOfBirth: student.dateOfBirth ? new Date(student.dateOfBirth).toISOString().slice(0, 10) : '',
      gender: student.gender || 'Male',
      address: student.address || '',
      classLevel: student.classLevel || '',
      studentId: student.studentId || '',
      branchId: student.branchId ? String(student.branchId) : '',
      courseId: student.courseId ? String(student.courseId) : '',
      batchId: student.batchId ? String(student.batchId) : '',
      approvalStatus: student.approvalStatus || 'ACTIVE',
      password: '',
    });
    setEditModal({ open: true, student });
  };

  const handleEditFilePick = async (e, kind) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setEditError('');
    try {
      const result = await compressDocumentFile(picked);
      if (kind === 'doc') {
        setEditDocFile(result.file);
        setEditDocMeta(result);
      } else {
        setEditPhotoFile(result.file);
        setEditPhotoMeta(result);
      }
    } catch (err) {
      setEditError(err.message || 'Unable to compress file under 200 KB.');
      e.target.value = '';
    }
  };

  const handleSaveStudentEdit = async (e) => {
    e.preventDefault();
    if (!editModal.student) return;
    setEditError('');
    setSavingEdit(true);
    try {
      let res;
      if (editDocFile || editPhotoFile) {
        const fd = new FormData();
        Object.entries(editForm).forEach(([k, v]) => {
          if (v !== undefined && v !== null) fd.append(k, String(v));
        });
        if (editDocFile) fd.append('documentFile', editDocFile);
        if (editPhotoFile) fd.append('profileImage', editPhotoFile);
        res = await api.put(`/students/${editModal.student.id}`, fd);
      } else {
        res = await api.put(`/students/${editModal.student.id}`, editForm);
      }
      if (res?.success) {
        setEditModal({ open: false, student: null });
        await loadStudents();
      }
    } catch (err) {
      setEditError(err.message || 'Failed to update student record.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenAssignModal = (student) => {
    setAssignError('');
    setAssignCouponPreview(null);
    setAssignCouponMsg('');
    setAssignForm({
      courseId: '',
      batchId: '',
      courseBillingType: 'FREE',
      courseAmount: '',
      couponCode: '',
      setPrimaryCourse: false,
      planId: '',
      planBillingType: 'FREE',
      planAmount: '',
      paymentMethod: 'CASH',
      transactionId: '',
      notes: '',
    });
    setAssignModal({ open: true, student });
  };

  const handleApplyAssignCoupon = async () => {
    if (!assignForm.courseId || !assignForm.couponCode.trim() || !assignModal.student) return;
    setValidatingAssignCoupon(true);
    setAssignCouponMsg('');
    setAssignError('');
    try {
      const res = await api.post('/coupons/validate', {
        code: assignForm.couponCode.trim().toUpperCase(),
        courseId: parseInt(assignForm.courseId, 10),
        studentId: assignModal.student.id,
      });
      if (res?.success && res.data) {
        setAssignCouponPreview(res.data);
        setAssignCouponMsg(res.message);
        setAssignForm((prev) => ({
          ...prev,
          couponCode: res.data.code,
          courseAmount: String(res.data.finalAmount),
        }));
      }
    } catch (err) {
      setAssignCouponPreview(null);
      setAssignCouponMsg('');
      setAssignError(err.message || 'Invalid coupon code for this course.');
    } finally {
      setValidatingAssignCoupon(false);
    }
  };

  const handleConfirmCancelStudentAccess = async () => {
    if (!cancelAccessTarget) return;
    setCancellingAccess(true);
    try {
      let res;
      if (cancelAccessTarget.type === 'course') {
        res = await api.post(`/students/${cancelAccessTarget.studentId}/enrollments/${cancelAccessTarget.courseId}/cancel`);
      } else if (cancelAccessTarget.type === 'subscription') {
        res = await api.post(`/subscriptions/${cancelAccessTarget.subId}/cancel`);
      }
      if (res?.success) {
        const stuId = cancelAccessTarget.studentId;
        setCancelAccessTarget(null);
        await loadStudents();
        if (selectedStudent && selectedStudent.id === stuId) {
          const refreshed = await api.get(`/students/${stuId}`, {}, { bypassCache: true }).catch(() => null);
          if (refreshed?.success && refreshed.data) setSelectedStudent(refreshed.data);
        }
        notify(res.message || 'Cancelled successfully.');
      }
    } catch (err) {
      notify(err?.message || 'Failed to cancel.');
    } finally {
      setCancellingAccess(false);
    }
  };

  const handleSubmitAssignAccess = async (e) => {
    e.preventDefault();
    if (!assignModal.student) return;
    setAssignError('');
    if (!assignForm.courseId && !assignForm.planId) {
      setAssignError('Please select at least a Course or a Subscription Plan to assign.');
      return;
    }
    const stu = assignModal.student;
    if (assignForm.courseId) {
      const enrolledSet = new Set([
        ...((stu.enrollments || []).filter((en) => en.status === 'ACTIVE').map((en) => String(en.courseId))),
        ...(stu.courseId && !(stu.enrollments || []).some((en) => String(en.courseId) === String(stu.courseId) && en.status !== 'ACTIVE')
          ? [String(stu.courseId)]
          : []),
      ]);
      if (enrolledSet.has(String(assignForm.courseId))) {
        setAssignError('Cannot assign duplicate course: Student is already actively enrolled. The student must cancel the previous enrollment first.');
        return;
      }
    }
    if (assignForm.planId) {
      const activePlanSet = new Set(
        (stu.subscriptions || [])
          .filter((s) => s.status === 'PENDING' || ((s.status === 'ACTIVE' || s.status === 'QUEUED') && new Date(s.endDate) > new Date()))
          .map((s) => String(s.planId))
      );
      if (activePlanSet.has(String(assignForm.planId))) {
        setAssignError('Cannot assign duplicate subscription plan: Student already has an ongoing subscription for this plan. The student must cancel it first.');
        return;
      }
    }
    setSavingAssign(true);
    try {
      const res = await api.post(`/students/${assignModal.student.id}/assign-access`, assignForm);
      if (res?.success) {
        setAssignModal({ open: false, student: null });
        await loadStudents();
        notify(res.message || 'Assigned successfully.');
      }
    } catch (err) {
      setAssignError(err.message || 'Failed to assign course or subscription.');
    } finally {
      setSavingAssign(false);
    }
  };

  const handleTableMouseDown = (e) => {
    if (e.button !== 0) return;
    if (e.target.closest('button, a, input, select, textarea, label')) return;
    const el = tableScrollRef.current;
    if (!el) return;
    dragPanRef.current = {
      isDown: true,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
    };
    setIsDraggingTable(true);
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!dragPanRef.current.isDown || !tableScrollRef.current) return;
      const dx = e.clientX - dragPanRef.current.startX;
      tableScrollRef.current.scrollLeft = dragPanRef.current.scrollLeft - dx;
    };
    const handleMouseUp = () => {
      if (!dragPanRef.current.isDown) return;
      dragPanRef.current.isDown = false;
      setIsDraggingTable(false);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  return (
    <div className="space-y-6 w-full min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
            {currentUser?.role === 'EXAM_CONTROLLER' ? 'Allocated Students' : 'Student Management'}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {currentUser?.role === 'EXAM_CONTROLLER'
              ? 'Supervisory overview of students allocated to your examination and academic authority'
              : 'Review admissions, approve registrations, verify Student IDs, and manage academic statuses'}
          </p>
        </div>

        {/* Top-Right Primary Actions (Clean uniform rounded-lg h-9 structure) */}
        {canManageStudents && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setBulkUploadOpen(true)}
              className="whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-emerald-700" />
              Bulk Upload (Excel / CSV)
            </Button>
            <Button
              size="sm"
              variant="primary"
              loading={exportingExcel}
              onClick={handleExportExcelReport}
              className="whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4" />
              {isSuperOrGlobalAdmin
                ? (branchFilter ? 'Download Branch Excel' : 'Download Full Excel')
                : 'Download Branch Excel'}
            </Button>
          </div>
        )}
      </div>

      {/* Unified Status, Scope & Search Controls Card */}
      <Card className="p-4 bg-white border-gray-200 space-y-3">
        {/* Row 1: Status Tabs + Branch & Class Selectors (Uniform h-9 rounded-lg controls) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-gray-100">
          {!['EXAM_CONTROLLER'].includes(currentUser?.role) && (
            <div className="flex flex-wrap items-center gap-2 bg-gray-100 p-1.5 rounded-xl border border-gray-200 text-xs w-full lg:w-auto">
              {[
                { label: 'All Statuses', value: '' },
                { label: 'Pending Approval', value: 'PENDING' },
                { label: 'Active', value: 'ACTIVE' },
                { label: 'Suspended', value: 'SUSPENDED' },
              ].map((f) => (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => {
                    setStatusFilter(f.value);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg font-semibold transition-all cursor-pointer ${
                    statusFilter === f.value
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:items-center gap-2.5">
            {isSuperOrGlobalAdmin && branches.length > 0 && (
              <div className="flex items-center gap-2 h-9 px-3 rounded-lg border border-gray-300 bg-white text-xs hover:border-gray-400 transition-colors">
                <Building2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                <select
                  value={branchFilter}
                  onChange={(e) => {
                    setBranchFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by Branch"
                  className="w-full lg:w-44 bg-transparent text-xs font-medium text-gray-800 focus:outline-none cursor-pointer"
                >
                  <option value="">All Branches (Full)</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} ({b.branchCode})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center gap-2 h-9 px-3 rounded-lg border border-gray-300 bg-white text-xs hover:border-gray-400 transition-colors">
              <GraduationCap className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              <select
                value={classFilter}
                onChange={(e) => {
                  setClassFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by Class Level"
                className="w-full lg:w-40 bg-transparent text-xs font-medium text-gray-800 focus:outline-none cursor-pointer"
              >
                <option value="">All Classes</option>
                {(academicClasses.length > 0
                  ? academicClasses.map((c) => c.name)
                  : ['Class 1','Class 2','Class 3','Class 4','Class 5','Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12','Undergraduate','Competitive']
                ).map((clsName) => (
                  <option key={clsName} value={clsName}>{clsName}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Row 2: Search + Course & Batch Filters */}
        <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by student name, ID (LSC2026-...), email, or mobile..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full h-9 pl-9 pr-4 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 bg-white"
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2 h-9 px-3 border border-gray-300 rounded-lg bg-white text-xs hover:border-gray-400 transition-colors">
            <BookOpen className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={courseFilter}
              onChange={(e) => {
                setCourseFilter(e.target.value);
                setBatchFilter('');
                setPage(1);
              }}
              aria-label="Filter by Course"
              className="w-full bg-transparent text-xs font-medium text-gray-800 focus:outline-none cursor-pointer"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2 h-9 px-3 border border-gray-300 rounded-lg bg-white text-xs hover:border-gray-400 transition-colors">
            <Layers className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={batchFilter}
              onChange={(e) => {
                setBatchFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by Batch"
              className="w-full bg-transparent text-xs font-medium text-gray-800 focus:outline-none cursor-pointer"
            >
              <option value="">All Batches</option>
              {filterBatches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name}{b.schedule ? ` (${b.schedule})` : ''}{!courseFilter ? ` — ${b.courseName}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2">
            <Button type="submit" size="sm" className="flex-1">Search</Button>
            {(searchTerm || courseFilter || batchFilter || statusFilter || classFilter || branchFilter) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchTerm('');
                  setCourseFilter('');
                  setBatchFilter('');
                  setStatusFilter('');
                  setClassFilter('');
                  setBranchFilter('');
                  setPage(1);
                  loadStudents({ page: 1, search: '', courseId: '', batchId: '' });
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </form>
      </Card>

      {/* Staff Scope Banner (Teachers & Exam Controllers) */}
      {['TEACHER', 'EXAM_CONTROLLER'].includes(currentUser?.role) && (
        <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-center gap-3 text-xs text-blue-900 shadow-xs">
          <Info className="w-5 h-5 text-blue-600 flex-shrink-0" />
          <div>
            <p className="font-bold">
              Assigned Students Scope ({currentUser?.role === 'TEACHER' ? 'Teacher' : 'Exam Controller'})
            </p>
            <p className="text-blue-700 mt-0.5">
              You are viewing strictly your allocated student cohort. You have full academic and examination supervisory control over these students.
            </p>
          </div>
        </div>
      )}

      {canManageStudents && (
        <BulkActionBar
          totalCount={students.length}
          selectedCount={selectedStudentIds.length}
          allSelected={students.length > 0 && students.every((s) => selectedStudentIds.includes(s.id))}
          onToggleSelectAll={() => setSelectedStudentIds((prev) => toggleAllInList(prev, students.map((s) => s.id)))}
          onClearSelection={() => setSelectedStudentIds([])}
          onDeleteSelected={() => setBulkDeleteOpen(true)}
          itemLabel="students"
          loading={deleteLoading}
        />
      )}

      {/* Mobile Stacked Student Cards */}
      <Card className="p-0 border-gray-200 bg-white overflow-hidden w-full min-w-0">
        {students.length === 0 ? (
          <div className="md:hidden px-5 py-8 text-center text-xs text-gray-500">
            No allocated student records matching your query.
          </div>
        ) : (
          <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
            {students.map((student) => {
              const isChecked = selectedStudentIds.includes(student.id);
              return (
                <div key={student.id} className={`p-3.5 space-y-2.5 ${isChecked ? 'bg-emerald-50/40' : 'bg-white'}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {canManageStudents && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => setSelectedStudentIds((prev) => toggleIdInList(prev, student.id))}
                          className="w-4 h-4 mt-1 rounded border-gray-300 text-emerald-700"
                          aria-label={`Select ${student.studentId}`}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-gray-900 truncate">{student.fullName}</p>
                        <p className="font-mono text-xs font-bold text-emerald-800">{student.studentId}</p>
                        {currentUser?.role !== 'EXAM_CONTROLLER' && (
                          <p className="text-[11px] text-gray-500 truncate">{student.mobile} • {student.user?.email}</p>
                        )}
                      </div>
                    </div>
                    {!['EXAM_CONTROLLER'].includes(currentUser?.role) && (
                      <Badge variant={student.approvalStatus} size="sm">{student.approvalStatus}</Badge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200 truncate max-w-[200px]">
                      {student.course?.name || student.enrollments?.[0]?.course?.name || 'Portal Access'}
                    </span>
                    {student.classLevel && (
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-bold border border-blue-200">
                        {student.classLevel}
                      </span>
                    )}
                    {student.branch && (
                      <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 font-bold border border-purple-200">
                        {student.branch.name}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-gray-100">
                    <Button size="sm" variant="outline" onClick={() => handleOpenDetailModal(student)}>
                      <Eye className="w-3.5 h-3.5 mr-1" /> View
                    </Button>
                    {canManageStudents && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleOpenEditModal(student)}>
                          <Edit3 className="w-3.5 h-3.5 mr-1" /> Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenAssignModal(student)}
                          className="text-emerald-700 border-emerald-200"
                        >
                          <BookPlus className="w-3.5 h-3.5 mr-1" /> Course/Sub
                        </Button>
                        {student.approvalStatus === 'PENDING' ? (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => setActionModal({ open: true, type: 'APPROVE', student })}
                          >
                            Approve
                          </Button>
                        ) : student.approvalStatus === 'ACTIVE' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setActionModal({ open: true, type: 'SUSPEND', student })}
                            className="text-red-600 border-red-200"
                          >
                            Suspend
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => setActionModal({ open: true, type: 'ACTIVATE', student })}
                          >
                            Reactivate
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDownloadSinglePdf(student)}
                          className="text-emerald-700 border-emerald-200"
                        >
                          <FileDown className="w-3.5 h-3.5 mr-1" /> PDF
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteStudentClick(student)}
                          className="text-red-600 border-red-200 ml-auto"
                          aria-label={`Delete ${student.fullName}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Students Data Table (Desktop): Strictly 5 Columns for Exam Controller */}
        <div
          ref={tableScrollRef}
          onMouseDown={handleTableMouseDown}
          style={{ cursor: isDraggingTable ? HAND_GRAB_CURSOR : HAND_OPEN_CURSOR }}
          className={`hidden md:block w-full overflow-x-auto touch-pan-x [&_button]:!cursor-pointer [&_a]:!cursor-pointer [&_input]:!cursor-pointer [&_select]:!cursor-pointer [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-400 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-emerald-600 ${
            isDraggingTable ? 'select-none' : ''
          }`}
        >
          <table className="min-w-max w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                {canManageStudents && (
                  <th className="pl-4 pr-2 py-3 w-8">
                    <input
                      type="checkbox"
                      checked={students.length > 0 && students.every((s) => selectedStudentIds.includes(s.id))}
                      onChange={() => setSelectedStudentIds((prev) => toggleAllInList(prev, students.map((s) => s.id)))}
                      className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                      aria-label="Select all students"
                    />
                  </th>
                )}
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Student ID
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Full Name
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Course & Batch
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Assigned By / Supervision
                </th>
                {!['EXAM_CONTROLLER'].includes(currentUser?.role) && (
                  <>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Approval Status
                    </th>
                    <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                      Registered Date
                    </th>
                  </>
                )}
                <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {students.length === 0 ? (
                <tr>
                  <td colSpan={currentUser?.role === 'EXAM_CONTROLLER' ? 5 : (canManageStudents ? 8 : 7)} className="px-5 py-8 text-center text-gray-500">
                    No allocated student records matching your query.
                  </td>
                </tr>
              ) : (
                students.map((student) => {
                  const isChecked = selectedStudentIds.includes(student.id);
                  return (
                  <tr key={student.id} className={`hover:bg-gray-50/70 transition-colors ${isChecked ? 'bg-emerald-50/40' : ''}`}>
                    {canManageStudents && (
                      <td className="pl-4 pr-2 py-3.5 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => setSelectedStudentIds((prev) => toggleIdInList(prev, student.id))}
                          className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                          aria-label={`Select ${student.studentId}`}
                        />
                      </td>
                    )}
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono font-bold text-emerald-800">
                      {student.studentId}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-bold text-gray-900">{student.fullName}</p>
                      {currentUser?.role !== 'EXAM_CONTROLLER' && (
                        <p className="text-[11px] text-gray-500">{student.user?.email} • {student.mobile}</p>
                      )}
                      {student.branch && (
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                            {student.branch.name}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="font-medium text-gray-900">
                        {student.course?.name || student.enrollments?.[0]?.course?.name || '—'}
                        {(student.enrollments?.length || 0) > 1 && (
                          <span className="ml-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                            +{student.enrollments.length - 1} more
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                          <GraduationCap className="w-3 h-3" />
                          {student.classLevel || '—'}
                        </span>
                        <span className="text-[11px] text-gray-500">{student.batch?.name || 'No Batch'}</span>
                      </div>
                      {currentUser?.role !== 'EXAM_CONTROLLER' && Array.isArray(student.subscriptions) && student.subscriptions.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {student.subscriptions.filter((sub) => sub.status === 'ACTIVE').slice(0, 1).map((sub) => (
                            <span key={sub.id} className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Active: {sub.plan?.name || 'Plan'}
                            </span>
                          ))}
                          {student.subscriptions.filter((sub) => sub.status === 'QUEUED').map((sub) => (
                            <span key={sub.id} className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              Queued: {sub.plan?.name || 'Plan'}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {student.staffAssignments && student.staffAssignments.length > 0 ? (
                        student.staffAssignments.map((sa) => (
                          <div key={sa.id} className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <UserCheck className="w-3 h-3 text-emerald-600" />
                              Assigned by {sa.assignedBy?.adminProfile?.fullName || sa.assignedBy?.email || 'Admin'}
                            </span>
                            <p className="text-[10px] text-gray-400">
                              {sa.assignedBy?.role} • {new Date(sa.assignedAt).toLocaleDateString()}
                            </p>
                          </div>
                        ))
                      ) : (
                        <span className="text-[11px] text-gray-400 italic">Institutional</span>
                      )}
                    </td>
                    {!['EXAM_CONTROLLER'].includes(currentUser?.role) && (
                      <>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <Badge variant={student.approvalStatus} size="sm">
                            {student.approvalStatus}
                          </Badge>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap text-gray-500">
                          {new Date(student.createdAt).toLocaleDateString()}
                        </td>
                      </>
                    )}
                    <td className="px-5 py-3 whitespace-nowrap text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleOpenDetailModal(student)}
                          title="View Full Student Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </Button>
                        {canManageStudents && (
                          <>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleDownloadSinglePdf(student)}
                              className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              title="Download Individual Student PDF"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              PDF
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleOpenEditModal(student)}
                              title="Edit Student Information"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleOpenAssignModal(student)}
                              className="text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              title="Add Course or Subscription Plan (Free/Paid)"
                            >
                              <BookPlus className="w-3.5 h-3.5" />
                              Course/Sub
                            </Button>
                            {student.approvalStatus === 'PENDING' ? (
                              <>
                                <Button
                                  size="xs"
                                  variant="primary"
                                  onClick={() => setActionModal({ open: true, type: 'APPROVE', student })}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="xs"
                                  variant="danger"
                                  onClick={() => setActionModal({ open: true, type: 'REJECT', student })}
                                >
                                  Reject
                                </Button>
                              </>
                            ) : student.approvalStatus === 'ACTIVE' ? (
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => setActionModal({ open: true, type: 'SUSPEND', student })}
                                className="text-red-600 border-red-200 hover:bg-red-50"
                              >
                                Suspend
                              </Button>
                            ) : (
                              <Button
                                size="xs"
                                variant="primary"
                                onClick={() => setActionModal({ open: true, type: 'ACTIVATE', student })}
                              >
                                Reactivate
                              </Button>
                            )}

                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleOpenCertModal(student)}
                              title="Issue Course Completion Certificate"
                            >
                              <Award className="w-3.5 h-3.5 text-emerald-700" />
                              Certificate
                            </Button>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => handleDeleteStudentClick(student)}
                              className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                              title="Delete Student"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3 text-gray-600">
            <span>
              Showing{' '}
              <strong className="text-gray-900">
                {meta.total === 0 ? 0 : (page - 1) * limit + 1}
              </strong>
              –
              <strong className="text-gray-900">
                {Math.min(page * limit, meta.total)}
              </strong>{' '}
              of <strong className="text-gray-900">{meta.total}</strong> students
            </span>
            <select
              value={limit}
              onChange={(e) => {
                setLimit(parseInt(e.target.value, 10) || 20);
                setPage(1);
              }}
              aria-label="Students per page"
              className="px-2 py-1 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-700 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            >
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 text-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-0.5" />
              Prev
            </Button>

            {Array.from({ length: Math.max(1, meta.totalPages || 1) }, (_, idx) => idx + 1)
              .filter((pNum) => {
                const totalP = meta.totalPages || 1;
                if (totalP <= 7) return true;
                return pNum === 1 || pNum === totalP || Math.abs(pNum - page) <= 1;
              })
              .reduce((acc, pNum, idx, arr) => {
                if (idx > 0 && pNum - arr[idx - 1] > 1) {
                  acc.push(`ellipsis-${pNum}`);
                }
                acc.push(pNum);
                return acc;
              }, [])
              .map((item) =>
                typeof item === 'string' ? (
                  <span key={item} className="px-1.5 text-gray-400">
                    ...
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    disabled={loading}
                    onClick={() => setPage(item)}
                    className={`px-2.5 py-1 rounded-lg font-bold border transition-colors ${
                      item === page
                        ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                        : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                    }`}
                  >
                    {item}
                  </button>
                )
              )}

            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= (meta.totalPages || 1) || loading}
              onClick={() => setPage((p) => Math.min(meta.totalPages || 1, p + 1))}
              className="px-2.5 py-1 text-xs"
            >
              Next
              <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
            </Button>
          </div>
        </div>
      </Card>

      {/* Action Confirmation Modal */}
      {actionModal.open && (
        <Modal
          isOpen={actionModal.open}
          onClose={() => setActionModal({ open: false, type: '', student: null })}
          title={`Confirm Action: ${actionModal.type} Student`}
        >
          <div className="space-y-4 text-xs">
            <p className="text-gray-700 leading-relaxed">
              Are you sure you want to <strong>{actionModal.type}</strong> registration for{' '}
              <span className="font-bold text-emerald-800">{actionModal.student?.fullName}</span> (
              {actionModal.student?.studentId})?
            </p>

            {actionModal.type === 'APPROVE' && (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 text-emerald-900">
                <p className="font-bold">Approval Outcome:</p>
                <p>The student account will be activated, and the student will receive an in-app confirmation.</p>
              </div>
            )}

            {actionModal.type === 'REJECT' && (
              <div>
                <label className="block text-gray-700 font-bold mb-1">Reason for Rejection:</label>
                <textarea
                  rows={3}
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Explain why this registration was rejected..."
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActionModal({ open: false, type: '', student: null })}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant={actionModal.type === 'REJECT' || actionModal.type === 'SUSPEND' ? 'danger' : 'primary'}
                loading={processing}
                onClick={handleAction}
              >
                Confirm {actionModal.type}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Full Student Dossier & Details Modal */}
      {detailModalOpen && selectedStudent && (
        <Modal
          isOpen={detailModalOpen}
          onClose={() => {
            setDetailModalOpen(false);
            setSelectedStudent(null);
          }}
          title="Complete Student Admission & Academic Dossier"
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">
              <div className="flex items-center gap-3">
                {selectedStudent.profileImage ? (
                  <img
                    src={resolveAssetUrl(selectedStudent.profileImage)}
                    alt={selectedStudent.fullName}
                    className="w-12 h-12 rounded-xl object-cover border border-emerald-300 bg-white"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white font-bold text-lg flex items-center justify-center">
                    {selectedStudent.fullName?.charAt(0)?.toUpperCase() || 'S'}
                  </div>
                )}
                <div>
                  <p className="text-base font-bold text-gray-900">{selectedStudent.fullName}</p>
                  <p className="text-emerald-900 font-mono font-bold text-[11px]">
                    ID: {selectedStudent.studentId} {selectedStudent.branch ? `• ${selectedStudent.branch.name} (${selectedStudent.branch.branchCode})` : ''}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={selectedStudent.approvalStatus}>{selectedStudent.approvalStatus}</Badge>
                {canManageStudents && (
                  <Button size="sm" variant="outline" onClick={() => downloadStudentProfilePdf(selectedStudent)} className="bg-white border-emerald-300 text-emerald-800">
                    <FileDown className="w-3.5 h-3.5 mr-1" />
                    Download PDF
                  </Button>
                )}
              </div>
            </div>

            {loadingDetail && (
              <p className="text-[11px] text-emerald-700 font-semibold">Refreshing complete records...</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Father&apos;s Name</p>
                <p className="font-semibold text-gray-800">{selectedStudent.fatherName || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Mother&apos;s Name</p>
                <p className="font-semibold text-gray-800">{selectedStudent.motherName || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Aadhaar Number</p>
                <p className="font-mono font-semibold text-gray-800">{selectedStudent.aadhaarNo || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Email Address</p>
                <p className="font-medium text-gray-800 break-all">{selectedStudent.user?.email || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Mobile Number</p>
                <p className="font-medium text-gray-800">{selectedStudent.mobile || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Date of Birth / Gender</p>
                <p className="font-medium text-gray-800">
                  {selectedStudent.dateOfBirth ? new Date(selectedStudent.dateOfBirth).toLocaleDateString() : '—'} • {selectedStudent.gender || '—'}
                </p>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <p className="text-[10px] font-bold text-gray-400 uppercase">Residential Address</p>
                <p className="font-medium text-gray-800">{selectedStudent.address || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Primary Course</p>
                <p className="font-medium text-gray-800">{selectedStudent.course?.name || 'Not Assigned'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Enrolled Class</p>
                <p className="font-bold text-blue-800 flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
                  {selectedStudent.classLevel || '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase">Batch</p>
                <p className="font-medium text-gray-800">{selectedStudent.batch?.name || 'Not Assigned'}</p>
              </div>
            </div>

            {/* Uploaded Identity / Admission Document */}
            {selectedStudent.documentFile && (
              <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-gray-900">Uploaded Identity / Admission Document (Compressed &le; 200 KB)</p>
                  <a
                    href={resolveAssetUrl(selectedStudent.documentFile)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-700 hover:underline font-semibold inline-flex items-center gap-1"
                  >
                    Open Full File <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                {/\.(png|jpe?g|webp|gif|bmp)$/i.test(selectedStudent.documentFile) && (
                  <img
                    src={resolveAssetUrl(selectedStudent.documentFile)}
                    alt="Student Document"
                    className="max-h-48 rounded-lg border border-gray-200 object-contain bg-gray-50"
                  />
                )}
              </div>
            )}

            {/* Enrolled Courses & Active/Queued Subscriptions Timeline */}
            {currentUser?.role !== 'EXAM_CONTROLLER' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-gray-900">Enrolled Courses ({selectedStudent.enrollments?.length || 0})</p>
                    {canManageStudents && (
                      <Button size="sm" variant="outline" onClick={() => handleOpenAssignModal(selectedStudent)} className="py-1 px-2 text-[11px]">
                        <BookPlus className="w-3 h-3 mr-1" /> Add
                      </Button>
                    )}
                  </div>
                  {(selectedStudent.enrollments || []).length > 0 ? (
                    <div className="space-y-1.5">
                      {selectedStudent.enrollments.map((enr) => (
                        <div key={enr.id} className="p-2 bg-gray-50 rounded-lg border border-gray-200 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-gray-800">{enr.course?.name || `Course #${enr.courseId}`}</p>
                            {enr.batch?.name && <p className="text-[11px] text-gray-500">Batch: {enr.batch.name}</p>}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge variant={enr.status} size="sm">{enr.status}</Badge>
                            {canManageStudents && enr.status === 'ACTIVE' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCancelAccessTarget({
                                    type: 'course',
                                    studentId: selectedStudent.id,
                                    courseId: enr.courseId,
                                    label: enr.course?.name || `Course #${enr.courseId}`,
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-red-200 text-red-700 hover:bg-red-50 text-[10px] font-semibold"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500 italic">No courses enrolled.</p>
                  )}
                </div>

                <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-gray-900">Subscriptions Timeline ({selectedStudent.subscriptions?.length || 0})</p>
                    {canManageStudents && (
                      <Button size="sm" variant="outline" onClick={() => handleOpenAssignModal(selectedStudent)} className="py-1 px-2 text-[11px]">
                        <CreditCard className="w-3 h-3 mr-1" /> Add Plan
                      </Button>
                    )}
                  </div>
                  {(selectedStudent.subscriptions || []).length > 0 ? (
                    <div className="space-y-1.5">
                      {selectedStudent.subscriptions.map((sub) => (
                        <div key={sub.id} className="p-2 bg-gray-50 rounded-lg border border-gray-200 flex items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-gray-800">{sub.plan?.name || `Plan #${sub.planId}`}</p>
                            <p className="text-[11px] text-gray-500">
                              {new Date(sub.startDate).toLocaleDateString()} &rarr; {new Date(sub.endDate).toLocaleDateString()}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge variant={sub.status} size="sm">{sub.status}</Badge>
                            {canManageStudents && ['ACTIVE', 'QUEUED', 'PENDING'].includes(sub.status) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCancelAccessTarget({
                                    type: 'subscription',
                                    studentId: selectedStudent.id,
                                    subId: sub.id,
                                    label: sub.plan?.name || `Plan #${sub.planId}`,
                                  })
                                }
                                className="px-2 py-0.5 rounded border border-red-200 text-red-700 hover:bg-red-50 text-[10px] font-semibold"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-gray-500 italic">No subscription plans attached.</p>
                  )}
                </div>
              </div>
            )}

            {/* Payment Records */}
            {currentUser?.role !== 'EXAM_CONTROLLER' && (selectedStudent.payments || []).length > 0 && (
              <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
                <p className="font-bold text-gray-900">Payment History ({selectedStudent.payments.length})</p>
                <div className="space-y-1.5">
                  {selectedStudent.payments.map((p) => (
                    <div key={p.id} className="p-2 bg-gray-50 rounded-lg border border-gray-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div>
                        <span className="font-mono font-bold text-gray-800">{p.paymentReference}</span>
                        <span className="text-gray-500 ml-2">({p.paymentMethod})</span>
                        {p.internalNotes && <p className="text-[10px] text-gray-500 mt-0.5">{p.internalNotes}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-emerald-800">₹{Number(p.amount || 0).toLocaleString()}</span>
                        <Badge variant={p.status} size="sm">{p.status}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Assignment & Attribution Information */}
            <div className="border border-gray-200 rounded-xl p-3 bg-white space-y-2">
              <p className="font-bold text-gray-900 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                Staff Assignment & Attribution
              </p>

              {selectedStudent.staffAssignments && selectedStudent.staffAssignments.length > 0 ? (
                selectedStudent.staffAssignments.map((sa) => (
                  <div key={sa.id} className="p-2.5 bg-gray-50 rounded-lg border border-gray-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-gray-800">
                        Assigned by {sa.assignedBy?.adminProfile?.fullName || sa.assignedBy?.email || 'Administrator'}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">
                        {sa.assignedBy?.role}
                      </span>
                    </div>
                    <p className="text-gray-500 text-[11px]">
                      Contact: {sa.assignedBy?.email} • Assigned on {new Date(sa.assignedAt).toLocaleString()}
                    </p>
                    {sa.notes && (
                      <p className="text-gray-600 italic bg-white p-1.5 rounded border border-gray-200 text-[11px]">
                        &ldquo;{sa.notes}&rdquo;
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-gray-500 italic">No specific individual staff assignment record found.</p>
              )}
            </div>

            {/* Issued Course Completion Certificates */}
            <div className="border border-purple-200 rounded-xl p-3 bg-purple-50/40 space-y-2">
              <div className="flex items-center justify-between">
                <p className="font-bold text-gray-900 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-purple-700" />
                  Course Completion Certificates ({selectedStudent.certificates?.length || 0})
                </p>
                {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role) && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDetailModalOpen(false);
                      handleOpenCertModal(selectedStudent);
                    }}
                    className="text-purple-700 border-purple-300 bg-white hover:bg-purple-50 py-1 px-2.5 text-[11px]"
                  >
                    <Award className="w-3 h-3 mr-1" />
                    Issue Certificate
                  </Button>
                )}
              </div>

              {selectedStudent.certificates && selectedStudent.certificates.length > 0 ? (
                <div className="space-y-2">
                  {selectedStudent.certificates.map((cert) => (
                    <div key={cert.id} className="p-2.5 bg-white rounded-lg border border-purple-100 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-bold text-gray-900 block truncate">{cert.title}</span>
                        <span className="text-[10px] font-mono text-purple-700">
                          {cert.certificateCode} • {cert.sourceType === 'LINK' ? 'External Link' : 'Uploaded Image'} • Issued {new Date(cert.issuedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0 flex-wrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewCertModal({ open: true, cert, student: selectedStudent })}
                          className="text-emerald-700 border-emerald-200 py-1 px-2 text-[11px]"
                        >
                          <Eye className="w-3 h-3 mr-1" />
                          Preview
                        </Button>
                        {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role) && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => openCertificateSharePanel(cert, selectedStudent)}
                              className="text-blue-700 border-blue-200 bg-white hover:bg-blue-50 py-1 px-2 text-[11px]"
                              title="Send Certificate via Email or WhatsApp"
                            >
                              <Send className="w-3 h-3 mr-1" />
                              Send (Mail / WhatsApp)
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteCertificate(cert.id)}
                              className="text-red-600 border-red-200 py-1 px-2 text-[11px]"
                            >
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-500 italic">No final course completion certificate issued yet.</p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              {canManageStudents && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => downloadStudentProfilePdf(selectedStudent)}
                >
                  <FileDown className="w-3.5 h-3.5 mr-1" />
                  Save PDF
                </Button>
              )}
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setDetailModalOpen(false);
                  setSelectedStudent(null);
                }}
              >
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* INTERNAL EDIT STUDENT INFORMATION MODAL */}
      {editModal.open && editModal.student && (
        <Modal
          isOpen={editModal.open}
          onClose={() => setEditModal({ open: false, student: null })}
          title={`Edit Student — ${editModal.student.fullName} (${editModal.student.studentId})`}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleSaveStudentEdit} className="space-y-4 text-xs">
            {editError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 font-semibold">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Full Name"
                required
                value={editForm.fullName}
                onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
              />
              <Input
                label="Student ID"
                value={editForm.studentId}
                onChange={(e) => setEditForm({ ...editForm, studentId: e.target.value })}
              />
              <Input
                label="Father's Name"
                value={editForm.fatherName}
                onChange={(e) => setEditForm({ ...editForm, fatherName: e.target.value })}
              />
              <Input
                label="Mother's Name"
                value={editForm.motherName}
                onChange={(e) => setEditForm({ ...editForm, motherName: e.target.value })}
              />
              <Input
                label="Email Address"
                type="email"
                required
                value={editForm.email}
                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              />
              <Input
                label="Mobile Number (10 digits)"
                value={editForm.mobile}
                onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })}
              />
              <Input
                label="Aadhaar Number (12 digits)"
                value={editForm.aadhaarNo}
                onChange={(e) => setEditForm({ ...editForm, aadhaarNo: e.target.value })}
              />
              <Input
                label="Date of Birth"
                type="date"
                value={editForm.dateOfBirth}
                onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
              />
              <div>
                <label className="block text-gray-700 font-semibold mb-1">Gender</label>
                <select
                  value={editForm.gender}
                  onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-700 font-semibold mb-1">Approval Status</label>
                <select
                  value={editForm.approvalStatus}
                  onChange={(e) => setEditForm({ ...editForm, approvalStatus: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="PENDING">PENDING</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="BLOCKED">BLOCKED</option>
                </select>
              </div>
              <div>
                <label className="block text-gray-700 font-semibold mb-1">Enrolled Class</label>
                <input
                  type="text"
                  value={editForm.classLevel}
                  onChange={(e) => setEditForm({ ...editForm, classLevel: e.target.value })}
                  placeholder="e.g. Class 10"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
                />
              </div>
              {isSuperOrGlobalAdmin && (
                <div>
                  <label className="block text-gray-700 font-semibold mb-1">Assigned Branch</label>
                  <select
                    value={editForm.branchId}
                    onChange={(e) => setEditForm({ ...editForm, branchId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
                  >
                    <option value="">Select Branch...</option>
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} ({b.branchCode})
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-gray-700 font-semibold mb-1">Primary Course</label>
                <select
                  value={editForm.courseId}
                  onChange={(e) => setEditForm({ ...editForm, courseId: e.target.value, batchId: '' })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="">No Primary Course</option>
                  {courses.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-gray-700 font-semibold mb-1">Batch</label>
                <select
                  value={editForm.batchId}
                  onChange={(e) => setEditForm({ ...editForm, batchId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="">No Batch</option>
                  {(courses.find((c) => String(c.id) === String(editForm.courseId))?.batches || [])
                    .filter((b) => !editForm.branchId || !b.branchId || String(b.branchId) === String(editForm.branchId))
                    .map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}{b.schedule ? ` — ${b.schedule}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <Input
              label="Residential Address"
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
            />

            <Input
              label="Reset Account Password (Leave empty to keep existing)"
              type="password"
              placeholder="Minimum 6 characters"
              value={editForm.password}
              onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
            />

            <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Replace Identity Document (Compressed &le; 200 KB)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => handleEditFilePick(e, 'doc')}
                  className="block w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-white file:text-emerald-700 border border-gray-200 rounded-lg bg-white"
                />
                {editDocMeta && (
                  <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                    ✓ {editDocFile?.name} ({formatBytesCompact(editDocMeta.finalSize)})
                  </p>
                )}
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">
                  Replace Photo (Compressed &le; 200 KB)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleEditFilePick(e, 'photo')}
                  className="block w-full text-xs text-gray-500 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-white file:text-emerald-700 border border-gray-200 rounded-lg bg-white"
                />
                {editPhotoMeta && (
                  <p className="text-[11px] text-emerald-800 font-semibold mt-1">
                    ✓ {editPhotoFile?.name} ({formatBytesCompact(editPhotoMeta.finalSize)})
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditModal({ open: false, student: null })}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={savingEdit}>
                Save Student Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ASSIGN COURSE / SUBSCRIPTION PLAN MODAL (FREE OR PAID + AUTO-QUEUEING) */}
      {assignModal.open && assignModal.student && (() => {
        const stu = assignModal.student;
        const ongoingSubs = (stu.subscriptions || []).filter(
          (s) => s.status === 'PENDING' || ((s.status === 'ACTIVE' || s.status === 'QUEUED') && new Date(s.endDate) > new Date())
        );
        const ongoingPlanIds = new Set(ongoingSubs.map((s) => String(s.planId)));
        const activeCourseIds = new Set([
          ...((stu.enrollments || []).filter((en) => en.status === 'ACTIVE').map((en) => String(en.courseId))),
          ...(stu.courseId && !(stu.enrollments || []).some((en) => String(en.courseId) === String(stu.courseId) && en.status !== 'ACTIVE')
            ? [String(stu.courseId)]
            : []),
        ]);
        const latestOngoingEnd = ongoingSubs.length > 0
          ? ongoingSubs.reduce((maxD, s) => (new Date(s.endDate) > maxD ? new Date(s.endDate) : maxD), new Date(ongoingSubs[0].endDate))
          : null;
        const pickedCourse = courses.find((c) => String(c.id) === String(assignForm.courseId));
        const pickedPlan = plans.find((p) => String(p.id) === String(assignForm.planId));

        return (
          <Modal
            isOpen={assignModal.open}
            onClose={() => setAssignModal({ open: false, student: null })}
            title={`Add Course / Subscription — ${stu.fullName} (${stu.studentId})`}
            maxWidth="max-w-xl"
          >
            <form onSubmit={handleSubmitAssignAccess} className="space-y-4 text-xs">
              {assignError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 font-semibold">
                  {assignError}
                </div>
              )}

              {/* Course Addition Section */}
              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900">1. Add Course Enrollment (Optional)</span>
                  <div className="inline-flex rounded-lg bg-white border border-gray-300 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setAssignForm({ ...assignForm, courseBillingType: 'FREE' })}
                      className={`px-2.5 py-0.5 rounded font-bold ${assignForm.courseBillingType === 'FREE' ? 'bg-emerald-700 text-white' : 'text-gray-600'}`}
                    >
                      Free (No Payment)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignForm({ ...assignForm, courseBillingType: 'PAY' })}
                      className={`px-2.5 py-0.5 rounded font-bold ${assignForm.courseBillingType === 'PAY' ? 'bg-blue-700 text-white' : 'text-gray-600'}`}
                    >
                      With Payment
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={assignForm.courseId}
                    onChange={(e) => {
                      const cObj = courses.find((c) => String(c.id) === e.target.value);
                      setAssignCouponPreview(null);
                      setAssignCouponMsg('');
                      setAssignForm({
                        ...assignForm,
                        courseId: e.target.value,
                        batchId: '',
                        couponCode: '',
                        courseAmount: cObj ? String(cObj.price || '0') : '',
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="">Do not add a course</option>
                    {courses.map((c) => {
                      const alreadyEnrolled = activeCourseIds.has(String(c.id));
                      return (
                        <option key={c.id} value={String(c.id)} disabled={alreadyEnrolled}>
                          {c.name} ({c.code}) — {formatPriceOptionText(c)}{alreadyEnrolled ? ' (Already Active — Cancel First)' : ''}
                        </option>
                      );
                    })}
                  </select>

                  <select
                    value={assignForm.batchId}
                    onChange={(e) => setAssignForm({ ...assignForm, batchId: e.target.value })}
                    disabled={!pickedCourse}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="">Select Batch (Optional)</option>
                    {(pickedCourse?.batches || [])
                      .filter((b) => !assignModal?.student?.branchId || !b.branchId || String(b.branchId) === String(assignModal.student.branchId))
                      .map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name}{b.schedule ? ` — ${b.schedule}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {pickedCourse && (
                  <div className="p-2 bg-white rounded-lg border border-gray-200 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-gray-600 font-medium">Selected Course Fee:</span>
                    <PriceDisplay item={pickedCourse} size="xs" align="right" priceClassName="text-emerald-800" />
                  </div>
                )}

                {assignForm.courseId && assignForm.courseBillingType === 'PAY' && (
                  <div className="space-y-2.5 pt-1">
                    <div className="flex flex-col sm:flex-row gap-2 items-end">
                      <div className="flex-1 w-full">
                        <label htmlFor="assign-coupon-code" className="block text-[11px] font-bold text-gray-700 mb-1">
                          Apply Course Coupon Code (Optional)
                        </label>
                        <input
                          id="assign-coupon-code"
                          type="text"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="e.g. CPN-CS101-A7B9K2"
                          value={assignForm.couponCode}
                          onChange={(e) => {
                            setAssignCouponPreview(null);
                            setAssignCouponMsg('');
                            setAssignForm({ ...assignForm, couponCode: e.target.value.toUpperCase() });
                          }}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white font-mono text-xs uppercase"
                        />
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        loading={validatingAssignCoupon}
                        onClick={handleApplyAssignCoupon}
                        disabled={!assignForm.couponCode.trim()}
                      >
                        Apply Coupon
                      </Button>
                    </div>
                    {assignCouponPreview && (
                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center justify-between gap-2">
                        <span>{assignCouponMsg}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const cObj = courses.find((c) => String(c.id) === String(assignForm.courseId));
                            setAssignCouponPreview(null);
                            setAssignCouponMsg('');
                            setAssignForm({
                              ...assignForm,
                              couponCode: '',
                              courseAmount: cObj ? String(cObj.price || '0') : '',
                            });
                          }}
                          className="text-red-600 underline"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                    <Input
                      label="Course Fee Paid (₹)"
                      type="number"
                      value={assignForm.courseAmount}
                      disabled={Boolean(assignCouponPreview)}
                      onChange={(e) => setAssignForm({ ...assignForm, courseAmount: e.target.value })}
                    />
                  </div>
                )}
              </div>

              {/* Subscription Plan Section */}
              <div className="p-3.5 bg-gray-50 rounded-xl border border-gray-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-900">2. Add Subscription Plan (Optional)</span>
                  <div className="inline-flex rounded-lg bg-white border border-gray-300 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setAssignForm({ ...assignForm, planBillingType: 'FREE' })}
                      className={`px-2.5 py-0.5 rounded font-bold ${assignForm.planBillingType === 'FREE' ? 'bg-emerald-700 text-white' : 'text-gray-600'}`}
                    >
                      Free (No Payment)
                    </button>
                    <button
                      type="button"
                      onClick={() => setAssignForm({ ...assignForm, planBillingType: 'PAY' })}
                      className={`px-2.5 py-0.5 rounded font-bold ${assignForm.planBillingType === 'PAY' ? 'bg-blue-700 text-white' : 'text-gray-600'}`}
                    >
                      With Payment
                    </button>
                  </div>
                </div>

                <select
                  value={assignForm.planId}
                  onChange={(e) => {
                    const pObj = plans.find((p) => String(p.id) === e.target.value);
                    setAssignForm({
                      ...assignForm,
                      planId: e.target.value,
                      planAmount: pObj ? String(pObj.price || '0') : '',
                    });
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                >
                  <option value="">Do not add a subscription plan</option>
                  {plans.map((p) => {
                    const alreadyHasPlan = ongoingPlanIds.has(String(p.id));
                    return (
                      <option key={p.id} value={String(p.id)} disabled={alreadyHasPlan}>
                        {p.name} ({p.durationDays} Days) — {formatPriceOptionText(p)}{alreadyHasPlan ? ' (Already Active/Queued — Cancel First)' : ''}
                      </option>
                    );
                  })}
                </select>

                {pickedPlan && (
                  <div className="p-2 bg-white rounded-lg border border-gray-200 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-gray-600 font-medium">Selected Plan Fee:</span>
                    <PriceDisplay item={pickedPlan} suffix="/ term" size="xs" align="right" priceClassName="text-emerald-800" />
                  </div>
                )}

                {pickedPlan && latestOngoingEnd && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px] flex items-start gap-2">
                    <Clock className="w-4 h-4 text-amber-700 flex-shrink-0 mt-0.5" />
                    <span>
                      This student already has an active subscription ending on <strong>{latestOngoingEnd.toLocaleDateString()}</strong>. Adding <strong>{pickedPlan.name}</strong> will save it as <strong>QUEUED</strong> and automatically activate it right after the current subscription ends!
                    </span>
                  </div>
                )}

                {assignForm.planId && assignForm.planBillingType === 'PAY' && (
                  <Input
                    label="Subscription Fee Paid (₹)"
                    type="number"
                    value={assignForm.planAmount}
                    onChange={(e) => setAssignForm({ ...assignForm, planAmount: e.target.value })}
                  />
                )}
              </div>

              {(assignForm.courseBillingType === 'PAY' || assignForm.planBillingType === 'PAY') && (assignForm.courseId || assignForm.planId) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-blue-50/60 border border-blue-200 rounded-xl">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Payment Method</label>
                    <select
                      value={assignForm.paymentMethod}
                      onChange={(e) => setAssignForm({ ...assignForm, paymentMethod: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                    </select>
                  </div>
                  <Input
                    label="Transaction / Receipt Ref (Optional)"
                    placeholder="e.g. REC-2026-001"
                    value={assignForm.transactionId}
                    onChange={(e) => setAssignForm({ ...assignForm, transactionId: e.target.value })}
                  />
                </div>
              )}

              <Input
                label="Internal Assignment Notes (Optional)"
                placeholder="e.g. Added secondary module / renewal extension"
                value={assignForm.notes}
                onChange={(e) => setAssignForm({ ...assignForm, notes: e.target.value })}
              />

              <div className="flex justify-end gap-2 pt-2 border-t">
                <Button type="button" variant="outline" size="sm" onClick={() => setAssignModal({ open: false, student: null })}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" loading={savingAssign}>
                  Confirm & Assign
                </Button>
              </div>
            </form>
          </Modal>
        );
      })()}

      {/* ISSUE COURSE COMPLETION CERTIFICATE MODAL */}
      {certModal.open && certModal.student && (
        <Modal
          isOpen={certModal.open}
          onClose={() => !issuingCert && setCertModal({ open: false, student: null })}
          title={`Issue Final Certificate — ${certModal.student.fullName}`}
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleIssueCertificate} className="space-y-4 text-xs">
            <div className="p-3 bg-purple-50 border border-purple-200 rounded-xl text-purple-900 flex items-center justify-between">
              <div>
                <p className="font-bold">{certModal.student.fullName}</p>
                <p className="text-[11px] font-mono text-purple-700">{certModal.student.studentId}</p>
              </div>
              <Badge variant="purple" size="sm">Course Completion</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Certificate Title"
                required
                value={certForm.title}
                onChange={(e) => setCertForm({ ...certForm, title: e.target.value })}
              />
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Completed Course</label>
                <select
                  value={certForm.courseId}
                  onChange={(e) => setCertForm({ ...certForm, courseId: e.target.value })}
                  className="block w-full rounded-lg border border-gray-300 text-sm py-2.5 px-3 bg-white"
                >
                  <option value="">General / All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={String(c.id)}>{c.name} ({c.code})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Source Switcher: Direct Image Upload vs Link URL */}
            <div className="space-y-2">
              <label className="block font-bold text-gray-700">Certificate Format / Source:</label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setCertForm({ ...certForm, sourceType: 'UPLOAD' })}
                  className={`p-2.5 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 transition-all ${
                    certForm.sourceType === 'UPLOAD'
                      ? 'border-purple-600 bg-purple-50 text-purple-900'
                      : 'border-gray-200 bg-white text-gray-600'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  Upload Image File
                </button>
                <button
                  type="button"
                  onClick={() => setCertForm({ ...certForm, sourceType: 'LINK' })}
                  className={`p-2.5 rounded-xl border-2 font-bold flex items-center justify-center gap-1.5 transition-all ${
                    certForm.sourceType === 'LINK'
                      ? 'border-purple-600 bg-purple-50 text-purple-900'
                      : 'border-gray-200 bg-white text-gray-600'
                  }`}
                >
                  <Link2 className="w-4 h-4" />
                  Certificate Link / URL
                </button>
              </div>
            </div>

            {certForm.sourceType === 'UPLOAD' ? (
              <div>
                <label className="block text-gray-700 font-bold mb-1">
                  Select Certificate Image (PNG, JPG, WebP) <span className="text-red-500">*</span>
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setCertForm({ ...certForm, file });
                    if (file) {
                      setCertPreviewUrl(URL.createObjectURL(file));
                    } else {
                      setCertPreviewUrl('');
                    }
                  }}
                  className="block w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-purple-50 file:text-purple-700 hover:file:bg-purple-100 border border-gray-300 rounded-lg p-1.5"
                />
              </div>
            ) : (
              <Input
                label="Certificate Link / Image URL"
                required
                placeholder="https://example.com/certificates/cert-001.png"
                value={certForm.certificateUrl}
                onChange={(e) => {
                  setCertForm({ ...certForm, certificateUrl: e.target.value });
                  setCertPreviewUrl(e.target.value);
                }}
                helperText="Students can preview image URLs directly or open external certificate links."
              />
            )}

            {/* Live Certificate Preview Box */}
            {certPreviewUrl && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2">
                <span className="text-[10px] font-bold uppercase text-gray-500 block">Live Preview</span>
                <div className="rounded-lg overflow-hidden border border-gray-200 bg-white flex items-center justify-center max-h-60">
                  <img
                    src={certPreviewUrl}
                    alt="Certificate Preview"
                    className="max-h-56 object-contain"
                    onError={(e) => { e.currentTarget.style.display = 'none'; }}
                  />
                </div>
              </div>
            )}

            <Input
              label="Remarks / Completion Note (Optional)"
              placeholder="e.g. Completed with Grade A+"
              value={certForm.remarks}
              onChange={(e) => setCertForm({ ...certForm, remarks: e.target.value })}
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setCertModal({ open: false, student: null })}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={issuingCert}>
                <Award className="w-3.5 h-3.5 mr-1.5" />
                Issue & Publish Certificate
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* CERTIFICATE PREVIEW MODAL */}
      {previewCertModal.open && previewCertModal.cert && (
        <Modal
          isOpen={previewCertModal.open}
          onClose={() => setPreviewCertModal({ open: false, cert: null, student: null })}
          title={`${previewCertModal.cert.title} (${previewCertModal.cert.certificateCode})`}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 flex items-center justify-center min-h-[260px]">
              {isSafeUrlForUse(previewCertModal.cert.certificateUrl) ? (
                <img
                  src={resolveAssetUrl(previewCertModal.cert.certificateUrl)}
                  alt={previewCertModal.cert.title}
                  className="max-h-[60vh] w-auto object-contain rounded-lg shadow-sm"
                />
              ) : (
                <p className="text-xs font-semibold text-red-600">Preview blocked: Unsafe certificate URL detected.</p>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
              {isSafeUrlForUse(previewCertModal.cert.certificateUrl) ? (
                <a
                  href={resolveAssetUrl(previewCertModal.cert.certificateUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-emerald-700 font-bold hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Full Certificate in New Tab
                </a>
              ) : (
                <span className="text-xs font-semibold text-red-600">External link blocked</span>
              )}
              <div className="flex items-center gap-2">
                {['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(currentUser?.role) && previewCertModal.student && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const { cert, student } = previewCertModal;
                      setPreviewCertModal({ open: false, cert: null, student: null });
                      openCertificateSharePanel(cert, student);
                    }}
                    className="text-blue-700 border-blue-200 hover:bg-blue-50"
                  >
                    <Send className="w-3.5 h-3.5 mr-1" />
                    Send via Mail / WhatsApp
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setPreviewCertModal({ open: false, cert: null, student: null })}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* SEND CERTIFICATE VIA EMAIL OR WHATSAPP MODAL (AFTER UPLOAD & ANYTIME) */}
      {shareCertState.open && shareCertState.cert && (
        <Modal
          isOpen={shareCertState.open}
          onClose={() => setShareCertState((prev) => ({ ...prev, open: false }))}
          title={`Send Certificate — ${shareCertState.cert.certificateCode}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                  Certificate Uploaded & Issued Successfully!
                </p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  {shareCertState.student?.fullName} ({shareCertState.student?.studentId}) •{' '}
                  <strong>{shareCertState.courseName}</strong> •{' '}
                  <strong>{shareCertState.branchName}</strong>
                </p>
              </div>
              {isSafeUrlForUse(shareCertState.cert.certificateUrl) && (
                <a
                  href={resolveAssetUrl(shareCertState.cert.certificateUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-bold hover:bg-emerald-100 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  View File
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Student Email Address (For Mail)"
                type="email"
                placeholder="student@example.com"
                value={shareCertState.email}
                onChange={(e) => setShareCertState((prev) => ({ ...prev, email: e.target.value }))}
              />
              <Input
                label="Student WhatsApp / Mobile Number"
                placeholder="e.g. 9876543210"
                value={shareCertState.mobile}
                onChange={(e) => setShareCertState((prev) => ({ ...prev, mobile: e.target.value }))}
              />
            </div>

            <Input
              label="Auto-Generated Mail Subject (Based on Course & Branch)"
              value={shareCertState.subject}
              onChange={(e) => setShareCertState((prev) => ({ ...prev, subject: e.target.value }))}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Auto-Generated Mail Body (Course & Branch Included)
              </label>
              <textarea
                rows={8}
                value={shareCertState.body}
                onChange={(e) => setShareCertState((prev) => ({ ...prev, body: e.target.value }))}
                className="block w-full rounded-lg border border-gray-300 bg-white text-xs text-gray-900 p-3 focus:outline-none focus:ring-emerald-600 focus:border-emerald-600 font-sans leading-relaxed"
              />
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleDispatchEmail(false)}
                  className="bg-blue-700 hover:bg-blue-800 text-white"
                >
                  <Mail className="w-3.5 h-3.5 mr-1.5" />
                  Send via Mail
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => handleDispatchEmail(true)}
                  className="border-blue-300 text-blue-800 hover:bg-blue-50"
                  title="Open pre-filled email inside Gmail Web"
                >
                  <ExternalLink className="w-3.5 h-3.5 mr-1" />
                  Open in Gmail
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handleDispatchWhatsApp}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <MessageCircle className="w-3.5 h-3.5 mr-1.5" />
                  Send via WhatsApp
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setShareCertState((prev) => ({ ...prev, open: false }))}
              >
                Done
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* STUDENT DELETION MODAL WITH TIME OPTION */}
      {deleteModalOpen && studentToDelete && (
        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          onClose={() => {
            setDeleteModalOpen(false);
            setStudentToDelete(null);
          }}
          onConfirm={handleConfirmDeleteStudent}
          title="Delete Student Account"
          itemName={`${studentToDelete.fullName} (${studentToDelete.studentId})`}
          itemType="student"
          warningText="Deleting this student account will permanently remove their profile, enrollment, exam attempts, responses, and records according to institutional retention rules."
          loading={deleteLoading}
        />
      )}

      <DeleteConfirmModal
        isOpen={bulkDeleteOpen}
        onClose={() => !deleteLoading && setBulkDeleteOpen(false)}
        onConfirm={handleConfirmBulkDeleteStudents}
        title="Delete Multiple Student Accounts"
        itemName={`${selectedStudentIds.length} selected student(s)`}
        itemType="students"
        warningText="Deleting selected student accounts will remove their profiles, enrollments, exam attempts, responses, and payment/subscription records."
        loading={deleteLoading}
      />

      <ConfirmModal
        isOpen={Boolean(certDeleteId)}
        onClose={() => !deletingCert && setCertDeleteId(null)}
        onConfirm={handleConfirmDeleteCertificate}
        title="Remove Student Certificate"
        message="Remove this issued certificate from the student record? Students will no longer be able to download it."
        confirmLabel="Remove Certificate"
        tone="danger"
        loading={deletingCert}
      />

      <ConfirmModal
        isOpen={Boolean(cancelAccessTarget)}
        onClose={() => !cancellingAccess && setCancelAccessTarget(null)}
        onConfirm={handleConfirmCancelStudentAccess}
        title={cancelAccessTarget?.type === 'course' ? 'Cancel Student Course Enrollment' : 'Cancel Student Subscription'}
        message={`Are you sure you want to cancel "${cancelAccessTarget?.label || ''}" for this student? Once cancelled, a new course or subscription can be assigned.`}
        confirmLabel="Confirm Cancellation"
        tone="danger"
        loading={cancellingAccess}
      />

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType="students"
        title="Bulk Upload & Enroll Students (Excel / CSV)"
        existingCount={meta.total}
        itemLabel="students"
        contextOptions={{
          branches,
          courses,
          classes: academicClasses.map((c) => ({ value: c.name, label: c.name })),
        }}
        onSuccess={() => loadStudents()}
      />
    </div>
  );
}
