// ============================================================
// LSC ExamHub - Super Admin Multi-Branch Management
// Executive Overview, Branch Provisioning, Admin Assignment & Lifecycle Controls
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import {
  Building2,
  Plus,
  Search,
  Users,
  BookOpen,
  ClipboardCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Archive,
  UserCheck,
  UserPlus,
  MoreVertical,
  ExternalLink,
  Edit,
  ShieldAlert,
  Loader2,
  RefreshCw,
  Mail,
  Phone,
  MapPin,
  Calendar,
  Check,
  Trash2,
  FileDown,
  Award,
  Clock,
  Inbox,
  Eye,
  FileText,
  ChevronLeft,
  ChevronRight,
  UploadCloud,
  CreditCard,
} from 'lucide-react';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import { useSiteConfig } from '../../../context/SiteConfigContext';
import { downloadBranchCertificatePdf } from '../../../lib/branchCertificate';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import BranchGlobalCourseSelectorModal from '../../../components/admin/BranchGlobalCourseSelectorModal';
import useDebounce from '../../../lib/useDebounce';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';

const HAND_OPEN_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 24 24'%3E%3Cpath fill='%23ffffff' stroke='%230f172a' stroke-width='2' stroke-linejoin='round' stroke-linecap='round' d='M 8.5 12 V 5.5 C 8.5 4.2 10.5 4.2 10.5 5.5 V 11 M 10.5 10 V 3.5 C 10.5 2.2 12.7 2.2 12.7 3.5 V 10.5 M 12.7 10 V 4.2 C 12.7 2.9 14.9 2.9 14.9 4.2 V 11 M 14.9 11 V 6.5 C 14.9 5.2 17 5.2 17 6.5 V 14.5 C 17 18.2 14.6 20.5 11.2 20.5 H 9.5 C 7.2 20.5 5.5 18.6 4.5 16.2 L 3.3 13.5 C 2.7 12.3 3.9 11 5.1 11.5 L 7 12.4 L 8.5 13 Z'/%3E%3C/svg%3E") 12 12, grab`;
const HAND_GRAB_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28' viewBox='0 0 24 24'%3E%3Cpath fill='%23ffffff' stroke='%230f172a' stroke-width='2' stroke-linejoin='round' stroke-linecap='round' d='M 6.5 11.5 C 6.5 10 8.5 10 8.5 11.5 L 8.5 12.2 L 8.8 9.2 C 8.8 7.8 11.2 7.8 11.2 9.2 L 11.2 12 L 11.5 8.8 C 11.5 7.4 13.8 7.4 13.8 8.8 L 13.8 12 L 14.1 9.4 C 14.1 8 16.4 8 16.4 9.4 L 16.4 12.2 L 16.6 10.4 C 16.6 9.1 18.8 9.1 18.8 10.4 L 18.8 14.8 C 18.8 18 16.3 20.5 12.8 20.5 L 10.4 20.5 C 8 20.5 6.2 18.6 5.2 16.5 L 4.4 14.8 C 3.9 13.7 4.9 12.4 6 12.8 L 6.5 13 Z'/%3E%3C/svg%3E") 12 12, grabbing`;

export default function SuperAdminBranchesPage() {
  const { user: currentUser } = useAuth();
  const { config: siteConfig } = useSiteConfig();
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';
  const branchesTableRef = React.useRef(null);
  const requestsTableRef = React.useRef(null);
  const dragPanRef = React.useRef({ isDown: false, target: null, startX: 0, scrollLeft: 0 });
  const [draggingTable, setDraggingTable] = useState(null);

  const [activeTab, setActiveTab] = useState('branches'); // 'branches' | 'requests'
  const [branches, setBranches] = useState([]);
  const [accumulatedRevenueMeta, setAccumulatedRevenueMeta] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 250);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [branchPage, setBranchPage] = useState(1);
  const BRANCHES_PER_PAGE = 25;

  useEffect(() => {
    setBranchPage(1);
  }, [debouncedSearchQuery, statusFilter]);

  // Branch Requests (Super Admin only)
  const [branchRequests, setBranchRequests] = useState([]);
  const [requestsMeta, setRequestsMeta] = useState({ total: 0, pendingCount: 0, underReviewCount: 0, approvedCount: 0, rejectedCount: 0 });
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [requestStatusFilter, setRequestStatusFilter] = useState('ALL');
  const [requestSearch, setRequestSearch] = useState('');
  const [processModalOpen, setProcessModalOpen] = useState(false);
  const [activeRequest, setActiveRequest] = useState(null);
  const [processAction, setProcessAction] = useState('APPROVED'); // 'APPROVED' | 'UNDER_REVIEW' | 'REJECTED'
  const [processForm, setProcessForm] = useState({
    name: '',
    branchType: 'PHYSICAL',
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
    workingHours: 'Mon - Sat: 9:00 AM - 6:00 PM',
    description: '',
    reviewNotes: '',
    rejectionReason: '',
  });
  const [processingReq, setProcessingReq] = useState(false);
  const [processError, setProcessError] = useState('');
  const [processSuccess, setProcessSuccess] = useState('');
  const [certPreviewRequest, setCertPreviewRequest] = useState(null);

  // Modals state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState(null);

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [branchToDelete, setBranchToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [selectedBranchIds, setSelectedBranchIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Form states
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    branchCode: '',
    registrationId: '',
    branchType: 'PHYSICAL',
    slug: '',
    description: '',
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
    workingHours: 'Mon - Sat: 9:00 AM - 6:00 PM',
    status: 'ACTIVE',
    restrictGlobalCourses: true,
    allowGlobalCourseSelection: true,
    paymentUpiId: '',
    paymentAccountName: '',
    paymentBankName: '',
    paymentBankBranch: '',
    paymentAccountNumber: '',
    paymentIfscCode: '',
    bundleDiscountPercent: '10',
    logo: '',
    coverImage: '',
    adminUserId: '',
  });
  const [courseControlBranch, setCourseControlBranch] = useState(null);

  const [assignUserId, setAssignUserId] = useState('');
  const [assignMode, setAssignMode] = useState('EXISTING'); // 'EXISTING' | 'NEW'
  const [newAssignAdmin, setNewAssignAdmin] = useState({
    fullName: '',
    email: '',
    password: '',
    mobile: '',
  });
  const [adminCandidates, setAdminCandidates] = useState([]);

  // Create Branch Admin Modal state
  const [createAdminModalOpen, setCreateAdminModalOpen] = useState(false);
  const [adminFormData, setAdminFormData] = useState({
    fullName: '',
    email: '',
    password: '',
    mobile: '',
    branchId: '',
  });
  const [adminFormLoading, setAdminFormLoading] = useState(false);
  const [adminFormError, setAdminFormError] = useState('');
  const [adminFormSuccess, setAdminFormSuccess] = useState('');

  // Fetch branches
  const loadBranches = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/branches?limit=500', {}, { bypassCache: true });
      if (res?.success) {
        const rawBranches = Array.isArray(res.data) ? res.data : (res.data?.items || res.data?.branches || []);
        const formatted = rawBranches.map((b) => {
          const adminObj = b.adminUser || (b.branchAdmin ? {
            id: b.branchAdmin.id,
            email: b.branchAdmin.email,
            name: b.branchAdmin.adminProfile?.fullName || b.branchAdmin.name || b.branchAdmin.email?.split('@')[0],
            role: b.branchAdmin.role,
          } : null);
          return {
            ...b,
            adminUser: adminObj,
          };
        });
        setBranches(formatted);
        const metaRev = Number(res.meta?.metrics?.accumulatedRevenue ?? res.data?.meta?.metrics?.accumulatedRevenue ?? NaN);
        setAccumulatedRevenueMeta(
          Number.isFinite(metaRev)
            ? metaRev
            : formatted.reduce((acc, row) => acc + Number(row.totalRevenue || 0), 0)
        );
      }
    } catch (err) {
      console.error('Failed to load branches:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch eligible non-student users who can be assigned as Branch Admins
  const loadAdminCandidates = useCallback(async () => {
    try {
      const res = await api.get('/users?limit=500&excludeRole=STUDENT', {}, { bypassCache: true });
      if (res?.success) {
        const rawUsers = Array.isArray(res.data) ? res.data : (res.data?.users || res.data?.items || []);
        const eligible = rawUsers.filter(
          (u) =>
            u &&
            ['BRANCH_ADMIN', 'ADMIN', 'TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF'].includes(u.role) &&
            !u.studentProfile
        );
        setAdminCandidates(eligible);
      }
    } catch (err) {
      console.error('Failed to load admin candidates:', err);
    }
  }, []);

  const loadBranchRequests = useCallback(async () => {
    if (!isSuperAdmin) return;
    try {
      setRequestsLoading(true);
      const res = await api.get('/branches/requests');
      if (res?.success) {
        setBranchRequests(Array.isArray(res.data) ? res.data : []);
        if (res.meta) setRequestsMeta(res.meta);
      }
    } catch (err) {
      console.error('Failed to load branch requests:', err);
    } finally {
      setRequestsLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('tab') === 'requests' && isSuperAdmin) {
        setActiveTab('requests');
      }
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadBranches();
    loadAdminCandidates();
    loadBranchRequests();
  }, [loadBranches, loadAdminCandidates, loadBranchRequests]);

  const openProcessModal = (reqItem) => {
    setActiveRequest(reqItem);
    const b = reqItem.branch || {};
    setProcessAction(reqItem.status === 'REJECTED' ? 'REJECTED' : 'APPROVED');
    setProcessForm({
      name: b.name || '',
      branchType: b.branchType || reqItem.branchOption || 'PHYSICAL',
      email: b.email || reqItem.email || '',
      phone: b.phone || reqItem.mobile || '',
      alternatePhone: b.alternatePhone || '',
      address: b.address || '',
      city: b.city || '',
      district: b.district || '',
      state: b.state || '',
      country: b.country || 'India',
      postalCode: b.postalCode || '',
      openingDate: b.openingDate ? new Date(b.openingDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      workingHours: b.workingHours || 'Mon - Sat: 9:00 AM - 6:00 PM',
      description: b.description || '',
      reviewNotes: reqItem.reviewNotes || '',
      rejectionReason: reqItem.rejectionReason || '',
    });
    setProcessError('');
    setProcessSuccess('');
    setProcessModalOpen(true);
  };

  const handleProcessRequestSubmit = async (e) => {
    e.preventDefault();
    if (!activeRequest) return;
    setProcessError('');
    setProcessSuccess('');
    setProcessingReq(true);
    try {
      const res = await api.patch(`/branches/requests/${activeRequest.id}/process`, {
        action: processAction,
        ...processForm,
      });
      if (res?.success && res.data) {
        setActiveRequest(res.data);
        setProcessSuccess(res.message || 'Branch application processed successfully!');
        await Promise.all([loadBranchRequests(), loadBranches()]);
      }
    } catch (err) {
      setProcessError(err.message || 'Failed to process branch application.');
    } finally {
      setProcessingReq(false);
    }
  };

  // Generate 8-character unique Branch Code and Slug
  const generate8CharBranchCode = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = 'BR';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code; // exactly 8 characters e.g. "BR7K9M2P"
  };

  const generate8CharSlug = (code) => {
    return (code || generate8CharBranchCode()).toLowerCase(); // exactly 8 characters e.g. "br7k9m2p"
  };

  const handleNameChange = (e) => {
    const val = e.target.value;
    setFormData((prev) => ({
      ...prev,
      name: val,
    }));
  };

  const openCreateModal = () => {
    const autoBranchCode = generate8CharBranchCode();
    const autoSlug = generate8CharSlug(autoBranchCode);
    setFormData({
      name: '',
      branchCode: autoBranchCode,
      registrationId: '',
      branchType: 'PHYSICAL',
      slug: autoSlug,
      description: '',
      email: '',
      phone: '',
      alternatePhone: '',
      address: '',
      city: '',
      district: '',
      state: '',
      country: 'India',
      postalCode: '',
      openingDate: new Date().toISOString().split('T')[0],
      workingHours: 'Mon - Sat: 9:00 AM - 6:00 PM',
      status: 'ACTIVE',
      restrictGlobalCourses: true,
      allowGlobalCourseSelection: true,
      paymentUpiId: '',
      paymentAccountName: '',
      paymentBankName: '',
      paymentBankBranch: '',
      paymentAccountNumber: '',
      paymentIfscCode: '',
      bundleDiscountPercent: '10',
      logo: '',
      coverImage: '',
      adminUserId: '',
    });
    setFormError('');
    setFormSuccess('');
    setCreateModalOpen(true);
  };

  const openEditModal = (branch) => {
    setSelectedBranch(branch);
    setFormData({
      name: branch.name || '',
      branchCode: branch.branchCode || '',
      registrationId: branch.registrationId || '',
      branchType: branch.branchType || 'PHYSICAL',
      slug: branch.slug || '',
      description: branch.description || '',
      email: branch.email || '',
      phone: branch.phone || '',
      alternatePhone: branch.alternatePhone || '',
      address: branch.address || '',
      city: branch.city || '',
      district: branch.district || '',
      state: branch.state || '',
      country: branch.country || 'India',
      postalCode: branch.postalCode || '',
      openingDate: branch.openingDate ? String(branch.openingDate).split('T')[0] : '',
      workingHours: branch.workingHours || '',
      status: branch.status || 'ACTIVE',
      restrictGlobalCourses: branch.restrictGlobalCourses !== false,
      allowGlobalCourseSelection: branch.allowGlobalCourseSelection !== false,
      paymentUpiId: branch.paymentUpiId || '',
      paymentAccountName: branch.paymentAccountName || '',
      paymentBankName: branch.paymentBankName || '',
      paymentBankBranch: branch.paymentBankBranch || '',
      paymentAccountNumber: branch.paymentAccountNumber || '',
      paymentIfscCode: branch.paymentIfscCode || '',
      bundleDiscountPercent:
        branch.bundleDiscountPercent !== undefined && branch.bundleDiscountPercent !== null
          ? String(Number(branch.bundleDiscountPercent))
          : '10',
      logo: branch.logo || '',
      coverImage: branch.coverImage || '',
      adminUserId: branch.adminUser?.id || '',
    });
    setFormError('');
    setFormSuccess('');
    setEditModalOpen(true);
  };

  const openAssignModal = (branch) => {
    setSelectedBranch(branch);
    const currentId = branch.adminUser?.id ? String(branch.adminUser.id) : '';
    const hasMatch = currentId && adminCandidates.some((u) => String(u.id) === currentId);
    setAssignUserId(hasMatch ? currentId : '');
    setAssignMode('EXISTING');
    setNewAssignAdmin({ fullName: '', email: '', password: '', mobile: '' });
    setFormError('');
    setFormSuccess('');
    setAssignModalOpen(true);
  };

  const handleCreateBranch = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormLoading(true);

    try {
      const payload = {
        ...formData,
        adminUserId: formData.adminUserId ? parseInt(formData.adminUserId, 10) : undefined,
      };
      const res = await api.post('/branches', payload);
      if (res?.success) {
        setFormSuccess('Branch provisioned successfully!');
        setTimeout(() => {
          setCreateModalOpen(false);
          loadBranches();
          loadAdminCandidates();
        }, 800);
      } else {
        setFormError(res?.message || 'Failed to create branch');
      }
    } catch (err) {
      setFormError(err.message || 'Error creating branch');
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdateBranch = async (e) => {
    e.preventDefault();
    if (!selectedBranch) return;
    setFormError('');
    setFormLoading(true);

    try {
      const res = await api.patch(`/branches/${selectedBranch.id}`, formData);
      if (res?.success) {
        setFormSuccess('Branch profile updated successfully!');
        setTimeout(() => {
          setEditModalOpen(false);
          loadBranches();
        }, 800);
      } else {
        setFormError(res?.message || 'Failed to update branch');
      }
    } catch (err) {
      setFormError(err.message || 'Error updating branch');
    } finally {
      setFormLoading(false);
    }
  };

  const handleAssignAdmin = async (e) => {
    e.preventDefault();
    if (!selectedBranch) return;
    setFormError('');

    let targetUserId = assignUserId ? parseInt(assignUserId, 10) : undefined;

    if (assignMode === 'EXISTING') {
      const matchedCandidate = adminCandidates.find((u) => String(u.id) === String(assignUserId));
      if (!assignUserId || !targetUserId || !matchedCandidate) {
        setFormError('Please select a valid eligible non-student user from the predefined sections.');
        return;
      }
    }

    setFormLoading(true);

    try {
      if (assignMode === 'NEW') {
        if (!newAssignAdmin.fullName.trim() || !newAssignAdmin.email.trim() || newAssignAdmin.password.length < 6) {
          setFormError('Full name, valid email address, and password (min 6 chars) are required to create a Branch Administrator.');
          setFormLoading(false);
          return;
        }
        const createRes = await api.post('/users', {
          fullName: newAssignAdmin.fullName.trim(),
          email: newAssignAdmin.email.trim(),
          password: newAssignAdmin.password,
          mobile: newAssignAdmin.mobile.trim(),
          role: 'BRANCH_ADMIN',
          branchId: selectedBranch.id,
          status: 'ACTIVE',
        });
        if (!createRes?.success || !createRes?.data?.id) {
          setFormError(createRes?.message || 'Failed to create Branch Administrator account');
          setFormLoading(false);
          return;
        }
        targetUserId = createRes.data.id;
      }

      const res = await api.post(`/branches/${selectedBranch.id}/assign-admin`, {
        userId: targetUserId,
        adminUserId: targetUserId,
      });
      if (res?.success) {
        setFormSuccess('Branch Administrator assigned successfully!');
        setTimeout(() => {
          setAssignModalOpen(false);
          loadBranches();
          loadAdminCandidates();
        }, 700);
      } else {
        setFormError(res?.message || 'Failed to assign Branch Admin');
      }
    } catch (err) {
      setFormError(err.message || 'Error assigning administrator');
    } finally {
      setFormLoading(false);
    }
  };

  const handleCreateBranchAdmin = async (e) => {
    e.preventDefault();
    setAdminFormError('');
    setAdminFormLoading(true);

    try {
      const res = await api.post('/users', {
        fullName: adminFormData.fullName,
        email: adminFormData.email,
        password: adminFormData.password,
        mobile: adminFormData.mobile,
        role: 'BRANCH_ADMIN',
        branchId: adminFormData.branchId ? parseInt(adminFormData.branchId, 10) : undefined,
        status: 'ACTIVE',
      });
      if (res?.success) {
        if (res.data?.id && adminFormData.branchId) {
          await api.post(`/branches/${adminFormData.branchId}/assign-admin`, {
            userId: res.data.id,
            adminUserId: res.data.id,
          }).catch(() => { });
        }
        setAdminFormSuccess('Branch Administrator created successfully!');
        setTimeout(() => {
          setCreateAdminModalOpen(false);
          setAdminFormData({ fullName: '', email: '', password: '', mobile: '', branchId: '' });
          setAdminFormSuccess('');
          loadBranches();
          loadAdminCandidates();
        }, 800);
      } else {
        setAdminFormError(res?.message || 'Failed to create branch administrator');
      }
    } catch (err) {
      setAdminFormError(err.message || 'Error creating branch administrator');
    } finally {
      setAdminFormLoading(false);
    }
  };

  const [statusConfirm, setStatusConfirm] = useState({
    open: false,
    branchId: null,
    newStatus: '',
    loading: false,
  });

  const handleStatusChange = (branchId, newStatus) => {
    setStatusConfirm({
      open: true,
      branchId,
      newStatus,
      loading: false,
    });
  };

  const handleConfirmStatusChange = async () => {
    const { branchId, newStatus } = statusConfirm;
    if (!branchId) return;
    setStatusConfirm((prev) => ({ ...prev, loading: true }));
    try {
      const res = await api.patch(`/branches/${branchId}/status`, { status: newStatus });
      if (res?.success) {
        loadBranches();
      } else {
        notify(res?.message || 'Failed to update status');
      }
    } catch (err) {
      notify(err.message || 'Error changing branch status');
    } finally {
      setStatusConfirm({ open: false, branchId: null, newStatus: '', loading: false });
    }
  };

  // Delete branch action
  const handleDeleteBranchClick = (branch) => {
    setBranchToDelete(branch);
    setDeleteModalOpen(true);
  };

  const scrollTableBy = (tableKey, deltaX) => {
    const ref = tableKey === 'requests' ? requestsTableRef : branchesTableRef;
    if (!ref.current) return;
    ref.current.scrollBy({ left: deltaX, behavior: 'smooth' });
  };

  const startTableDrag = (tableKey, e) => {
    if (e.button !== 0) return;
    if (e.target.closest('button, a, input, select, textarea, label')) return;
    const ref = tableKey === 'requests' ? requestsTableRef : branchesTableRef;
    const el = ref.current;
    if (!el) return;
    dragPanRef.current = {
      isDown: true,
      target: tableKey,
      startX: e.clientX,
      scrollLeft: el.scrollLeft,
    };
    setDraggingTable(tableKey);
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!dragPanRef.current.isDown) return;
      const ref = dragPanRef.current.target === 'requests' ? requestsTableRef : branchesTableRef;
      if (!ref.current) return;
      const dx = e.clientX - dragPanRef.current.startX;
      ref.current.scrollLeft = dragPanRef.current.scrollLeft - dx;
    };
    const handleMouseUp = () => {
      if (!dragPanRef.current.isDown) return;
      dragPanRef.current.isDown = false;
      dragPanRef.current.target = null;
      setDraggingTable(null);
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const handleConfirmDeleteBranch = async ({ timeOption, scheduledAt, reason }) => {
    if (!branchToDelete) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete(`/branches/${branchToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        setSelectedBranchIds((prev) => prev.filter((id) => id !== branchToDelete.id));
        setDeleteModalOpen(false);
        setBranchToDelete(null);
        await loadBranches();
      } else {
        notify(res?.message || 'Failed to delete branch.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete branch.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleConfirmBulkDeleteBranches = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedBranchIds.length === 0) return;
    setDeleteLoading(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'branches',
        ids: selectedBranchIds,
        timeOption,
        scheduledAt,
        reason,
      });
      setBulkDeleteOpen(false);
      setSelectedBranchIds([]);
      await loadBranches();
      if (res?.message) notify(res.message);
    } catch (err) {
      notify(err.message || 'Failed to delete selected branches.');
    } finally {
      setDeleteLoading(false);
    }
  };

  // Metrics summary
  const totalBranches = branches.filter((b) => b.status !== 'ARCHIVED').length;
  const activeBranches = branches.filter((b) => b.status === 'ACTIVE').length;
  const inactiveBranches = branches.filter((b) => b.status === 'INACTIVE').length;
  const suspendedBranches = branches.filter((b) => b.status === 'SUSPENDED').length;
  const totalAccumulatedRevenue = Math.max(
    accumulatedRevenueMeta || 0,
    branches.reduce((sum, b) => sum + Number(b.totalRevenue || 0), 0)
  );

  // Filtered branches (uses debounced search input for responsive rendering)
  const filteredBranches = branches.filter((b) => {
    const q = (debouncedSearchQuery || '').trim().toLowerCase();
    const nameMatch = (b.name || '').toLowerCase().includes(q);
    const codeMatch = (b.branchCode || '').toLowerCase().includes(q);
    const cityMatch = (b.city || '').toLowerCase().includes(q);
    const adminMatch = (b.adminUser?.name || '').toLowerCase().includes(q);

    const matchesSearch = !q || nameMatch || codeMatch || cityMatch || adminMatch;
    const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-gray-950 tracking-tight">Institutional Branches</h1>
            <Badge variant="purple" size="sm">SUPER ADMIN SCOPE</Badge>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Super Administrator controls the complete multi-branch hierarchy. Manage organizational branch lifecycles, administrators, and isolation boundaries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Button variant="outline" size="sm" onClick={() => { loadBranches(); loadBranchRequests(); }} disabled={loading || requestsLoading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${(loading || requestsLoading) ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setAdminFormData({ fullName: '', email: '', password: '', mobile: '', branchId: '' });
              setAdminFormError('');
              setAdminFormSuccess('');
              setCreateAdminModalOpen(true);
            }}
            className="border-purple-300 text-purple-700 hover:bg-purple-50"
          >
            <UserPlus className="w-3.5 h-3.5 mr-1.5 text-purple-600" />
            Create Branch Admin
          </Button>
          <Button variant="outline" size="sm" onClick={() => setBulkUploadOpen(true)}>
            <UploadCloud className="w-3.5 h-3.5 mr-1.5 text-emerald-700" />
            Bulk Upload Branches
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="w-4 h-4 mr-1.5" />
            Provision New Branch
          </Button>
        </div>
      </div>

      {/* Super Admin Tabs: Branches Directory vs Public Branch Requests */}
      {isSuperAdmin && (
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab('branches')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${activeTab === 'branches'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Branches Directory ({branches.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${activeTab === 'requests'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
          >
            <Inbox className="w-3.5 h-3.5" />
            <span>Branch Applications / Requests</span>
            {requestsMeta.pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-gray-900">
                {requestsMeta.pendingCount} Pending
              </span>
            )}
          </button>
        </div>
      )}

      {isSuperAdmin && activeTab === 'requests' ? (
        <div className="space-y-4">
          <Card className="bg-white border-gray-200 shadow-xs p-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search tracking ID, applicant, email, mobile, reg ID..."
                  value={requestSearch}
                  onChange={(e) => setRequestSearch(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {['ALL', 'PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setRequestStatusFilter(st)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${requestStatusFilter === st
                      ? 'bg-gray-900 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          <Card className="!p-0 bg-white border-gray-200 shadow-xs overflow-hidden w-full min-w-0">
            <div className="px-4 py-2 bg-gray-50/70 border-b border-gray-200 flex items-center justify-between gap-2 text-[11px] text-gray-500">
              <span className="font-semibold text-gray-700">Branch Applications ({branchRequests.length})</span>
              <div className="flex items-center gap-1.5">
                <span className="hidden sm:inline text-gray-400 mr-1">Drag or scroll left/right</span>
                <button
                  type="button"
                  onClick={() => scrollTableBy('requests', -280)}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
                  title="Scroll Left"
                  aria-label="Scroll requests table left"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTableBy('requests', 280)}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
                  title="Scroll Right"
                  aria-label="Scroll requests table right"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div
              ref={requestsTableRef}
              onMouseDown={(e) => startTableDrag('requests', e)}
              style={{ cursor: draggingTable === 'requests' ? HAND_GRAB_CURSOR : HAND_OPEN_CURSOR }}
              className={`w-full overflow-x-auto touch-pan-x [&_button]:!cursor-pointer [&_a]:!cursor-pointer [&_input]:!cursor-pointer [&_select]:!cursor-pointer [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-emerald-600 ${draggingTable === 'requests' ? 'select-none' : ''
                }`}
            >
              <table className="min-w-max w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Tracking ID</th>
                    <th className="py-3 px-4">Applicant Details</th>
                    <th className="py-3 px-4">Option</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Registration & Branch</th>
                    <th className="py-3 px-4">Created / Processed By</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {requestsLoading ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-gray-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                        Loading branch requests...
                      </td>
                    </tr>
                  ) : (() => {
                    const filteredReqs = branchRequests.filter((r) => {
                      const matchesSt = requestStatusFilter === 'ALL' || r.status === requestStatusFilter;
                      const q = requestSearch.toLowerCase();
                      const matchesQ =
                        !q ||
                        r.trackingId?.toLowerCase().includes(q) ||
                        r.applicantName?.toLowerCase().includes(q) ||
                        r.email?.toLowerCase().includes(q) ||
                        r.mobile?.includes(q) ||
                        r.registrationId?.toLowerCase().includes(q);
                      return matchesSt && matchesQ;
                    });

                    if (filteredReqs.length === 0) {
                      return (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-gray-400">
                            <Inbox className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                            No branch application requests found.
                          </td>
                        </tr>
                      );
                    }

                    return filteredReqs.map((r) => (
                      <tr key={r.id} className="hover:bg-gray-50/70">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            {r.trackingId}
                          </span>
                          <p className="text-[10px] text-gray-400 mt-1">
                            {new Date(r.createdAt).toLocaleDateString()}
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-gray-900">{r.applicantName}</p>
                          <p className="text-[11px] text-gray-500">{r.email} • {r.mobile}</p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold border ${r.branchOption === 'VIRTUAL'
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                              }`}
                          >
                            {r.branchOption === 'VIRTUAL' ? 'Virtual Branch' : 'Physical Branch'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <Badge
                            variant={
                              r.status === 'APPROVED'
                                ? 'ACTIVE'
                                : r.status === 'REJECTED'
                                  ? 'SUSPENDED'
                                  : 'PENDING'
                            }
                            size="sm"
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-4">
                          {r.branch ? (
                            <div>
                              <p className="font-bold text-gray-900">{r.branch.name}</p>
                              <p className="font-mono text-[11px] text-emerald-800 font-bold">
                                Reg ID: {r.registrationId || r.branch.registrationId}
                              </p>
                              <p className="text-[10px] text-gray-500">
                                Code: {r.branch.branchCode} • {r.branch.city}, {r.branch.state}
                              </p>
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">Awaiting Super Admin completion</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {r.processedByName ? (
                            <div>
                              <p className="font-semibold text-gray-800">{r.processedByName}</p>
                              <p className="text-[10px] text-gray-500">{r.processedByEmail}</p>
                            </div>
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-right space-x-1.5">
                          <Button
                            size="sm"
                            variant={r.status === 'APPROVED' ? 'outline' : 'primary'}
                            onClick={() => openProcessModal(r)}
                          >
                            <Edit className="w-3.5 h-3.5 mr-1" />
                            {r.status === 'APPROVED' ? 'Edit / View' : 'Process & Fill Info'}
                          </Button>
                          {r.status === 'APPROVED' && r.branch && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setCertPreviewRequest(r)}
                                className="text-purple-700 border-purple-200 hover:bg-purple-50"
                              >
                                <Award className="w-3.5 h-3.5 mr-1" />
                                View Certificate
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => downloadBranchCertificatePdf(r, siteConfig)}
                                className="text-emerald-700 border-emerald-300 bg-emerald-50 hover:bg-emerald-100"
                              >
                                <FileDown className="w-3.5 h-3.5 mr-1" />
                                Download PDF
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ));
                  })()}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : (
        <>

          {/* Summary KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <Card className="bg-white border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase tracking-wider">Total Branches</span>
                <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-gray-900 mt-2">{totalBranches}</p>
              <p className="text-xs text-gray-400 mt-1">Institutional centers configured</p>
            </Card>

            <Card className="bg-white border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase tracking-wider">Active Branches</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <CheckCircle2 className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-emerald-700 mt-2">{activeBranches}</p>
              <p className="text-xs text-emerald-600 mt-1">Operational & admitting students</p>
            </Card>

            <Card className="bg-white border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase tracking-wider">Inactive Branches</span>
                <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                  <XCircle className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-amber-700 mt-2">{inactiveBranches}</p>
              <p className="text-xs text-amber-600 mt-1">Pending setup or temporarily offline</p>
            </Card>

            <Card className="bg-white border-gray-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500 font-bold uppercase tracking-wider">Suspended</span>
                <span className="w-8 h-8 rounded-lg bg-red-50 text-red-700 flex items-center justify-center">
                  <AlertTriangle className="w-4 h-4" />
                </span>
              </div>
              <p className="text-3xl font-black text-red-700 mt-2">{suspendedBranches}</p>
              <p className="text-xs text-red-600 mt-1">Access restricted by security rule</p>
            </Card>

            <Card className="bg-gradient-to-br from-emerald-50 to-white border-emerald-200 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs text-emerald-900 font-bold uppercase tracking-wider">Accumulated Revenue</span>
                <span className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </span>
              </div>
              <p className="text-2xl lg:text-3xl font-black text-emerald-800 mt-2">
                ₹{Number(totalAccumulatedRevenue || 0).toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-emerald-700 mt-1">All branches verified total</p>
            </Card>
          </div>

          {/* Filter and Search Bar */}
          <Card className="bg-white border-gray-200 shadow-xs p-4">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by branch name, code, city, or admin..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
                <span className="text-xs font-semibold text-gray-500">Status:</span>
                {['ALL', 'ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors ${statusFilter === st
                      ? 'bg-gray-900 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          <BulkActionBar
            totalCount={filteredBranches.length}
            selectedCount={selectedBranchIds.length}
            allSelected={filteredBranches.length > 0 && filteredBranches.every((b) => selectedBranchIds.includes(b.id))}
            onToggleSelectAll={() => setSelectedBranchIds((prev) => toggleAllInList(prev, filteredBranches.map((b) => b.id)))}
            onClearSelection={() => setSelectedBranchIds([])}
            onDeleteSelected={() => setBulkDeleteOpen(true)}
            itemLabel="branches"
            loading={deleteLoading}
          />

          {/* Branches Table */}
          <Card className="!p-0 bg-white border-gray-200 shadow-xs overflow-hidden w-full min-w-0">
            <div className="px-4 py-2.5 bg-slate-50/90 border-b border-gray-200 flex items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-slate-800 whitespace-nowrap">
                  Branch & Report Summary ({filteredBranches.length})
                </span>
                <span className="hidden md:inline text-slate-400 truncate">
                  • Drag horizontally with hand cursor or use arrows to view every column cleanly
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => scrollTableBy('branches', -320)}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-900 font-medium transition-colors"
                  title="Scroll Left"
                  aria-label="Scroll branches table left"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Left</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollTableBy('branches', 320)}
                  className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-gray-200 bg-white text-gray-600 hover:bg-gray-100 hover:text-gray-900 font-medium transition-colors"
                  title="Scroll Right"
                  aria-label="Scroll branches table right"
                >
                  <span className="hidden sm:inline">Right</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Mobile Card List (Super Admin Branches) */}
            <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
              {loading ? (
                <div className="py-10 text-center text-xs text-gray-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                  Loading institutional branch architecture...
                </div>
              ) : filteredBranches.length === 0 ? (
                <div className="py-10 text-center text-xs text-gray-400">
                  <Building2 className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                  No branches match the selected criteria.
                </div>
              ) : (
                (() => {
                  const branchTotalPages = Math.max(1, Math.ceil(filteredBranches.length / BRANCHES_PER_PAGE));
                  const safeBranchPage = Math.min(branchPage, branchTotalPages);
                  const paginatedBranches = filteredBranches.slice(
                    (safeBranchPage - 1) * BRANCHES_PER_PAGE,
                    safeBranchPage * BRANCHES_PER_PAGE
                  );
                  return paginatedBranches.map((branch) => {
                    const studentCount = branch.studentsCount ?? branch._count?.students ?? branch._count?.studentProfiles ?? 0;
                    const courseCount = branch.coursesCount ?? branch._count?.courses ?? 0;
                    const examCount = branch.examsCount ?? branch._count?.exams ?? 0;
                    const isChecked = selectedBranchIds.includes(branch.id);
                    return (
                      <div key={branch.id} className={`p-3.5 space-y-2.5 ${isChecked ? 'bg-emerald-50/40' : 'bg-white'}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => setSelectedBranchIds((prev) => toggleIdInList(prev, branch.id))}
                              className="w-4 h-4 mt-1 rounded border-gray-300 text-emerald-700"
                              aria-label={`Select ${branch.name}`}
                            />
                            <div className="min-w-0">
                              <Link
                                href={`/super-admin/branches/${branch.id}`}
                                className="font-bold text-sm text-gray-900 hover:text-emerald-700 block truncate"
                              >
                                {branch.name}
                              </Link>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-gray-500">
                                <span className="font-mono font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">{branch.branchCode}</span>
                                <span>{branch.branchType === 'VIRTUAL' ? 'Virtual' : 'Physical'}</span>
                                {branch.city && <span>• {branch.city}</span>}
                              </div>
                            </div>
                          </div>
                          <Badge
                            variant={
                              branch.status === 'ACTIVE'
                                ? 'success'
                                : branch.status === 'SUSPENDED'
                                  ? 'danger'
                                  : branch.status === 'ARCHIVED'
                                    ? 'default'
                                    : 'warning'
                            }
                            size="sm"
                          >
                            {branch.status}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center bg-gray-50 rounded-lg p-2 border border-gray-100 text-xs">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Students</span>
                            <span className="font-extrabold text-blue-700">{studentCount}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Courses</span>
                            <span className="font-extrabold text-emerald-700">{courseCount}</span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-gray-400 block">Revenue</span>
                            <span className="font-extrabold text-gray-900">₹{Number(branch.totalRevenue || 0).toLocaleString('en-IN')}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
                          <span className="truncate">
                            Admin: <strong className="text-gray-800">{branch.adminUser ? branch.adminUser.name : 'Unassigned'}</strong>
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${branch.paymentUpiId ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-gray-100 text-gray-600 border-gray-200'}`}>
                            {branch.paymentUpiId ? 'BRANCH UPI' : 'GLOBAL UPI'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-gray-100">
                          <Link
                            href={`/super-admin/branches/${branch.id}`}
                            className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg"
                          >
                            <Eye className="w-3.5 h-3.5" /> Overview
                          </Link>
                          <Link
                            href={`/admin/reports?branchId=${branch.id}`}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg"
                          >
                            <FileText className="w-3.5 h-3.5" /> Report
                          </Link>
                          <button
                            type="button"
                            onClick={() => openEditModal(branch)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-lg"
                          >
                            <Edit className="w-3.5 h-3.5" /> Edit
                          </button>
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => setCourseControlBranch(branch)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg"
                            >
                              <BookOpen className="w-3.5 h-3.5" /> Courses ({examCount})
                            </button>
                          )}
                          {isSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => openAssignModal(branch)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-purple-700 bg-purple-50 border border-purple-200 rounded-lg"
                            >
                              <UserCheck className="w-3.5 h-3.5" /> Admin
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteBranchClick(branch)}
                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-lg ml-auto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  });
                })()
              )}
            </div>

            <div
              ref={branchesTableRef}
              onMouseDown={(e) => startTableDrag('branches', e)}
              style={{ cursor: draggingTable === 'branches' ? HAND_GRAB_CURSOR : HAND_OPEN_CURSOR }}
              className={`hidden md:block w-full overflow-x-auto touch-pan-x [&_button]:!cursor-pointer [&_a]:!cursor-pointer [&_input]:!cursor-pointer [&_select]:!cursor-pointer [&::-webkit-scrollbar]:h-2 [&::-webkit-scrollbar-track]:bg-gray-100 [&::-webkit-scrollbar-thumb]:bg-gray-300 [&::-webkit-scrollbar-thumb]:rounded-full hover:[&::-webkit-scrollbar-thumb]:bg-emerald-600 ${draggingTable === 'branches' ? 'select-none' : ''
                }`}
            >
              <table className="min-w-max w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-gray-200 text-slate-600 font-bold uppercase tracking-wider text-[10px] whitespace-nowrap">
                    <th className="py-3 pl-4 pr-2 w-9">
                      <input
                        type="checkbox"
                        checked={filteredBranches.length > 0 && filteredBranches.every((b) => selectedBranchIds.includes(b.id))}
                        onChange={() => setSelectedBranchIds((prev) => toggleAllInList(prev, filteredBranches.map((b) => b.id)))}
                        className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                        aria-label="Select all branches"
                      />
                    </th>
                    <th className="py-3 px-4 min-w-[230px]">Branch Details</th>
                    <th className="py-3 px-4 min-w-[190px]">Code & Registration</th>
                    <th className="py-3 px-4 min-w-[210px]">Branch Administrator</th>
                    <th className="py-3 px-2.5 text-center">Students</th>
                    <th className="py-3 px-2.5 text-center">Faculty</th>
                    <th className="py-3 px-2.5 text-center">Controllers</th>
                    <th className="py-3 px-2.5 text-center">Courses</th>
                    <th className="py-3 px-2.5 text-center">Exams</th>
                    <th className="py-3 px-4 min-w-[175px]">UPI &amp; Revenue</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-4 text-right min-w-[330px]">Overview, Report & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-gray-400">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                        Loading institutional branch architecture...
                      </td>
                    </tr>
                  ) : filteredBranches.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-12 text-center text-gray-400">
                        <Building2 className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                        No branches match the selected criteria.
                      </td>
                    </tr>
                  ) : (
                    (() => {
                      const branchTotalPages = Math.max(1, Math.ceil(filteredBranches.length / BRANCHES_PER_PAGE));
                      const safeBranchPage = Math.min(branchPage, branchTotalPages);
                      const paginatedBranches = filteredBranches.slice(
                        (safeBranchPage - 1) * BRANCHES_PER_PAGE,
                        safeBranchPage * BRANCHES_PER_PAGE
                      );
                      return paginatedBranches.map((branch) => {
                      const studentCount = branch.studentsCount ?? branch._count?.students ?? branch._count?.studentProfiles ?? 0;
                      const teacherCount = branch.teachersCount ?? branch._count?.teachers ?? branch._count?.teacherProfiles ?? 0;
                      const controllerCount = branch.examControllersCount ?? branch._count?.examControllers ?? 0;
                      const courseCount = branch.coursesCount ?? branch._count?.courses ?? 0;
                      const examCount = branch.examsCount ?? branch._count?.exams ?? 0;
                      const isChecked = selectedBranchIds.includes(branch.id);
                      const countPill = (val, activeTone) =>
                        `inline-flex items-center justify-center min-w-[2.15rem] px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums border ${val > 0
                          ? activeTone
                          : 'bg-slate-100 text-slate-500 border-slate-200/80'
                        }`;

                      return (
                        <tr key={branch.id} className={`hover:bg-emerald-50/25 transition-colors ${isChecked ? 'bg-emerald-50/50' : 'bg-white'}`}>
                          <td className="py-3.5 pl-4 pr-2 align-middle">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => setSelectedBranchIds((prev) => toggleIdInList(prev, branch.id))}
                              className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                              aria-label={`Select ${branch.name}`}
                            />
                          </td>
                          {/* Name & Location */}
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700 flex items-center justify-center flex-shrink-0">
                                <Building2 className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <Link
                                  href={`/super-admin/branches/${branch.id}`}
                                  className="font-bold text-gray-900 hover:text-emerald-700 transition-colors block truncate max-w-[210px]"
                                >
                                  {branch.name}
                                </Link>
                                <div className="flex items-center gap-1.5 text-[11px] text-gray-500 mt-0.5">
                                  {branch.city && <span>{branch.city}</span>}
                                  {branch.state && <span>• {branch.state}</span>}
                                  {branch.phone && <span>• {branch.phone}</span>}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Code & Registration */}
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-[11px]">
                                {branch.branchCode}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold border ${branch.branchType === 'VIRTUAL'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : 'bg-sky-50 text-sky-700 border-sky-200'
                                  }`}
                              >
                                {branch.branchType === 'VIRTUAL' ? 'Virtual' : 'Physical'}
                              </span>
                            </div>
                            <span className="text-[10px] text-emerald-700 font-mono block mt-1">
                              {branch.registrationId || 'Pending Reg ID'}
                            </span>
                          </td>

                          {/* Admin User */}
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            {branch.adminUser ? (
                              <div className="flex items-center gap-2">
                                <span className="w-7 h-7 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center flex-shrink-0">
                                  <UserCheck className="w-3.5 h-3.5" />
                                </span>
                                <div className="min-w-0">
                                  <p className="font-semibold text-gray-900 truncate max-w-[180px]">
                                    {branch.adminUser.name}
                                  </p>
                                  <p className="text-[10px] text-gray-500 truncate max-w-[180px]">
                                    {branch.adminUser.email}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold">
                                  Unassigned
                                </span>
                                {isSuperAdmin && (
                                  <button
                                    onClick={() => openAssignModal(branch)}
                                    className="text-[11px] text-emerald-700 hover:underline font-bold"
                                  >
                                    Assign
                                  </button>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Polished Report Count Pills */}
                          <td className="py-3.5 px-2.5 text-center align-middle whitespace-nowrap">
                            <span className={countPill(studentCount, 'bg-blue-50 text-blue-700 border-blue-200')}>
                              {studentCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-2.5 text-center align-middle whitespace-nowrap">
                            <span className={countPill(teacherCount, 'bg-indigo-50 text-indigo-700 border-indigo-200')}>
                              {teacherCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-2.5 text-center align-middle whitespace-nowrap">
                            <span className={countPill(controllerCount, 'bg-purple-50 text-purple-700 border-purple-200')}>
                              {controllerCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-2.5 text-center align-middle whitespace-nowrap">
                            <span className={countPill(courseCount, 'bg-emerald-50 text-emerald-700 border-emerald-200')}>
                              {courseCount}
                            </span>
                          </td>
                          <td className="py-3.5 px-2.5 text-center align-middle whitespace-nowrap">
                            <span className={countPill(examCount, 'bg-amber-50 text-amber-700 border-amber-200')}>
                              {examCount}
                            </span>
                          </td>

                          {/* Branch Settlement UPI & Verified Revenue */}
                          <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                            <div className="font-bold text-emerald-800">
                              ₹{Number(branch.totalRevenue || 0).toLocaleString('en-IN')}
                            </div>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                                  branch.paymentUpiId
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-gray-100 text-gray-600 border-gray-200'
                                }`}
                              >
                                {branch.paymentUpiId ? 'BRANCH UPI' : 'GLOBAL UPI'}
                              </span>
                              <span className="font-mono text-[10px] text-gray-600 truncate max-w-[125px]">
                                {branch.resolvedPayment?.payment_upi_id || branch.paymentUpiId || 'Default'}
                              </span>
                            </div>
                          </td>

                          {/* Status */}
                          <td className="py-3.5 px-3 text-center align-middle whitespace-nowrap">
                            <Badge
                              variant={
                                branch.status === 'ACTIVE'
                                  ? 'success'
                                  : branch.status === 'SUSPENDED'
                                    ? 'danger'
                                    : branch.status === 'ARCHIVED'
                                      ? 'default'
                                      : 'warning'
                              }
                              size="sm"
                            >
                              {branch.status}
                            </Badge>
                          </td>

                          {/* Actions (Single Non-Wrapping Polished Row) */}
                          <td className="py-3.5 px-4 text-right align-middle whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5 flex-nowrap">
                              <Link
                                href={`/super-admin/branches/${branch.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                                title="Open Branch Overview & Full Record"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Overview</span>
                              </Link>

                              <Link
                                href={`/admin/reports?branchId=${branch.id}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 bg-indigo-50/70 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors"
                                title="View Branch Report"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Report</span>
                              </Link>

                              <button
                                onClick={() => downloadBranchCertificatePdf(branch, siteConfig)}
                                className="inline-flex items-center justify-center w-8 h-8 text-emerald-700 bg-white hover:bg-emerald-50 border border-gray-200 hover:border-emerald-300 rounded-lg transition-colors"
                                title="Download Branch Registration Certificate (PDF)"
                              >
                                <FileDown className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => openEditModal(branch)}
                                className="inline-flex items-center justify-center w-8 h-8 text-gray-600 hover:text-blue-700 bg-white hover:bg-blue-50 border border-gray-200 hover:border-blue-300 rounded-lg transition-colors"
                                title="Update Branch Information"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </button>

                              {isSuperAdmin && (
                                <button
                                  onClick={() => setCourseControlBranch(branch)}
                                  className="inline-flex items-center justify-center w-8 h-8 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
                                  title="Configure Branch Global Courses & Permissions"
                                  data-testid={`branch-courses-btn-${branch.id}`}
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {isSuperAdmin && (
                                <button
                                  onClick={() => openAssignModal(branch)}
                                  className="inline-flex items-center justify-center w-8 h-8 text-gray-600 hover:text-purple-700 bg-white hover:bg-purple-50 border border-gray-200 hover:border-purple-300 rounded-lg transition-colors"
                                  title="Assign / Reassign Branch Administrator"
                                >
                                  <UserCheck className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {branch.status === 'ACTIVE' ? (
                                <button
                                  onClick={() => handleStatusChange(branch.id, 'SUSPENDED')}
                                  className="inline-flex items-center justify-center w-8 h-8 text-gray-500 hover:text-amber-700 bg-white hover:bg-amber-50 border border-gray-200 hover:border-amber-300 rounded-lg transition-colors"
                                  title="Suspend Branch Access"
                                >
                                  <AlertTriangle className="w-3.5 h-3.5" />
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleStatusChange(branch.id, 'ACTIVE')}
                                  className="inline-flex items-center justify-center w-8 h-8 text-gray-500 hover:text-emerald-700 bg-white hover:bg-emerald-50 border border-gray-200 hover:border-emerald-300 rounded-lg transition-colors"
                                  title="Activate Branch"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              <button
                                onClick={() => handleDeleteBranchClick(branch)}
                                className="inline-flex items-center justify-center w-8 h-8 text-gray-500 hover:text-red-700 bg-white hover:bg-red-50 border border-gray-200 hover:border-red-300 rounded-lg transition-colors"
                                title="Delete Branch"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })()
                  )}
                </tbody>
              </table>
            </div>

            {filteredBranches.length > BRANCHES_PER_PAGE && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-5 py-3 bg-gray-50/80 border-t border-gray-200 text-xs">
                <span className="text-gray-600">
                  Page <strong className="text-gray-900">{Math.min(branchPage, Math.ceil(filteredBranches.length / BRANCHES_PER_PAGE))}</strong> of{' '}
                  <strong className="text-gray-900">{Math.ceil(filteredBranches.length / BRANCHES_PER_PAGE)}</strong> ({filteredBranches.length} branches)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={branchPage <= 1}
                    onClick={() => setBranchPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                    Prev
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={branchPage >= Math.ceil(filteredBranches.length / BRANCHES_PER_PAGE)}
                    onClick={() => setBranchPage((p) => Math.min(Math.ceil(filteredBranches.length / BRANCHES_PER_PAGE), p + 1))}
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </>
      )}

      {/* SUPER ADMIN PROCESS BRANCH APPLICATION MODAL */}
      {isSuperAdmin && processModalOpen && activeRequest && (
        <Modal
          isOpen={processModalOpen}
          onClose={() => setProcessModalOpen(false)}
          title={`Process Branch Application — ${activeRequest.trackingId}`}
          maxWidth="max-w-3xl"
        >
          <form onSubmit={handleProcessRequestSubmit} className="space-y-4 text-xs pr-1">
            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase block">Applicant</span>
                <span className="font-bold text-gray-900">{activeRequest.applicantName}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase block">Email / Mobile</span>
                <span className="font-medium text-gray-800">{activeRequest.email} • {activeRequest.mobile}</span>
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-400 uppercase block">Requested Type</span>
                <span className="font-bold text-emerald-800">
                  {activeRequest.branchOption === 'VIRTUAL' ? 'Virtual Branch' : 'Physical Branch'}
                </span>
              </div>
            </div>

            {processError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg font-semibold">
                {processError}
              </div>
            )}

            {processSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold">{processSuccess}</p>
                  {activeRequest.registrationId && (
                    <p className="text-[11px] font-mono mt-0.5">
                      Unique Registration ID: <strong>{activeRequest.registrationId}</strong> • Created by: <strong>{activeRequest.processedByName}</strong>
                    </p>
                  )}
                </div>
                {activeRequest.status === 'APPROVED' && activeRequest.branch && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => downloadBranchCertificatePdf(activeRequest, siteConfig)}
                  >
                    <FileDown className="w-3.5 h-3.5 mr-1.5" />
                    Download Branch Certificate PDF
                  </Button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-gray-700">Processing Decision:</span>
              {[
                { value: 'APPROVED', label: 'Fill Details & Approve Branch' },
                { value: 'UNDER_REVIEW', label: 'Mark Under Review' },
                { value: 'REJECTED', label: 'Reject Request' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setProcessAction(opt.value)}
                  className={`px-3 py-1.5 rounded-lg font-bold border transition-colors ${processAction === opt.value
                    ? opt.value === 'REJECTED'
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {processAction === 'APPROVED' && (
              <div className="space-y-3 border border-emerald-200 bg-emerald-50/30 rounded-xl p-3.5">
                <p className="font-bold text-emerald-900">Complete Branch Information Required by Super Admin</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Branch Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Learn Study Center - Salt Lake"
                      value={processForm.name}
                      onChange={(e) => setProcessForm({ ...processForm, name: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Branch Infrastructure Type *</label>
                    <select
                      value={processForm.branchType}
                      onChange={(e) => setProcessForm({ ...processForm, branchType: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    >
                      <option value="PHYSICAL">Physical Branch</option>
                      <option value="VIRTUAL">Virtual Branch</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Official Branch Email *</label>
                    <input
                      type="email"
                      required
                      value={processForm.email}
                      onChange={(e) => setProcessForm({ ...processForm, email: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Primary Contact Phone *</label>
                    <input
                      type="text"
                      required
                      value={processForm.phone}
                      onChange={(e) => setProcessForm({ ...processForm, phone: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Alternate Phone</label>
                    <input
                      type="text"
                      value={processForm.alternatePhone}
                      onChange={(e) => setProcessForm({ ...processForm, alternatePhone: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Opening Date</label>
                    <input
                      type="date"
                      value={processForm.openingDate}
                      onChange={(e) => setProcessForm({ ...processForm, openingDate: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Full Registered Street Address *</label>
                  <input
                    type="text"
                    required
                    placeholder="House / Building / Street / Landmark"
                    value={processForm.address}
                    onChange={(e) => setProcessForm({ ...processForm, address: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">City *</label>
                    <input
                      type="text"
                      required
                      value={processForm.city}
                      onChange={(e) => setProcessForm({ ...processForm, city: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">District *</label>
                    <input
                      type="text"
                      required
                      value={processForm.district}
                      onChange={(e) => setProcessForm({ ...processForm, district: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">State *</label>
                    <input
                      type="text"
                      required
                      value={processForm.state}
                      onChange={(e) => setProcessForm({ ...processForm, state: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Country</label>
                    <input
                      type="text"
                      value={processForm.country}
                      onChange={(e) => setProcessForm({ ...processForm, country: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Postal / PIN Code *</label>
                    <input
                      type="text"
                      required
                      value={processForm.postalCode}
                      onChange={(e) => setProcessForm({ ...processForm, postalCode: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Working Hours *</label>
                    <input
                      type="text"
                      required
                      value={processForm.workingHours}
                      onChange={(e) => setProcessForm({ ...processForm, workingHours: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-gray-700 mb-1">Branch Description / Facilities Notes</label>
                  <textarea
                    rows={2}
                    value={processForm.description}
                    onChange={(e) => setProcessForm({ ...processForm, description: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg bg-white"
                  />
                </div>
              </div>
            )}

            {processAction === 'REJECTED' && (
              <div>
                <label className="block font-semibold text-red-700 mb-1">Rejection Reason *</label>
                <textarea
                  rows={3}
                  required
                  placeholder="Provide reason shown to the applicant when tracking status..."
                  value={processForm.rejectionReason}
                  onChange={(e) => setProcessForm({ ...processForm, rejectionReason: e.target.value })}
                  className="w-full px-3 py-2 border border-red-300 rounded-lg bg-white"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-gray-700 mb-1">Review / Verification Notes (Optional)</label>
              <input
                type="text"
                placeholder="Notes visible in tracking summary..."
                value={processForm.reviewNotes}
                onChange={(e) => setProcessForm({ ...processForm, reviewNotes: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg bg-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <Button type="button" variant="outline" size="sm" onClick={() => setProcessModalOpen(false)}>
                Close
              </Button>
              <Button type="submit" size="sm" disabled={processingReq}>
                {processingReq
                  ? 'Saving...'
                  : processAction === 'APPROVED'
                    ? 'Save All Info & Generate Branch'
                    : processAction === 'REJECTED'
                      ? 'Confirm Rejection'
                      : 'Update Status'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* BRANCH REGISTRATION CERTIFICATE PREVIEW MODAL */}
      {isSuperAdmin && certPreviewRequest && (
        <Modal
          isOpen={!!certPreviewRequest}
          onClose={() => setCertPreviewRequest(null)}
          title="Branch Registration Certificate"
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="border-4 border-double border-emerald-700 rounded-xl p-5 bg-gradient-to-b from-white to-emerald-50/30 space-y-4">
              <div className="text-center border-b border-emerald-200 pb-3">
                <p className="text-base font-black text-emerald-900">
                  {siteConfig.organization_name || 'LEARN STUDY CENTER'}
                </p>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 mt-1">
                  Certificate of Authorized Branch Registration
                </p>
              </div>

              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold text-gray-500 uppercase block">Unique Registration ID</span>
                  <span className="font-mono font-black text-sm text-emerald-900">
                    {certPreviewRequest.registrationId || certPreviewRequest.branch?.registrationId}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-gray-500 uppercase block">Branch Code</span>
                  <span className="font-mono font-bold text-gray-900">
                    {certPreviewRequest.branch?.branchCode}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold text-gray-500 uppercase block">Tracking ID</span>
                  <span className="font-mono font-bold text-gray-700">{certPreviewRequest.trackingId}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white p-3.5 rounded-lg border border-gray-200">
                <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block">Branch Name</span>
                  <span className="font-bold text-gray-900">{certPreviewRequest.branch?.name}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block">Branch Type</span>
                  <span className="font-bold text-gray-900">
                    {(certPreviewRequest.branch?.branchType || certPreviewRequest.branchOption) === 'VIRTUAL'
                      ? 'Virtual Branch'
                      : 'Physical Branch'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block">Applicant Name</span>
                  <span className="font-semibold text-gray-800">{certPreviewRequest.applicantName}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block">Official Email & Phone</span>
                  <span className="font-semibold text-gray-800">
                    {certPreviewRequest.branch?.email} • {certPreviewRequest.branch?.phone}
                  </span>
                </div>
                <div className="sm:col-span-2">
                  <span className="text-[10px] text-gray-400 font-bold uppercase block">Registered Address</span>
                  <span className="font-semibold text-gray-800">
                    {[
                      certPreviewRequest.branch?.address,
                      certPreviewRequest.branch?.city,
                      certPreviewRequest.branch?.district,
                      certPreviewRequest.branch?.state,
                      certPreviewRequest.branch?.postalCode,
                      certPreviewRequest.branch?.country,
                    ].filter(Boolean).join(', ')}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block">Working Hours</span>
                  <span className="font-semibold text-gray-800">{certPreviewRequest.branch?.workingHours || '—'}</span>
                </div>
                <div>
                  <span className="text-[10px] text-gray-400 font-bold uppercase block">Created & Authorized By</span>
                  <span className="font-bold text-emerald-800">
                    {certPreviewRequest.processedByName || 'Super Administrator'} ({certPreviewRequest.processedByEmail || 'SUPER_ADMIN'})
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setCertPreviewRequest(null)}>
                Close
              </Button>
              <Button size="sm" onClick={() => downloadBranchCertificatePdf(certPreviewRequest, siteConfig)}>
                <FileDown className="w-3.5 h-3.5 mr-1.5" />
                Download Certificate (PDF)
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* CREATE BRANCH MODAL */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Provision New Institutional Branch"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateBranch} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          {formSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Amtala Branch"
                value={formData.name}
                onChange={handleNameChange}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Code (Unique) *</label>
              <input
                type="text"
                readOnly
                disabled
                maxLength={8}
                value={formData.branchCode}
                className="w-full px-3 py-2 border font-mono rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed uppercase font-semibold"
                title="Assigned automatically by system (8 characters)"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">URL Slug (Unique) *</label>
              <input
                type="text"
                readOnly
                disabled
                maxLength={8}
                value={formData.slug}
                className="w-full px-3 py-2 border font-mono rounded-lg bg-gray-100 text-gray-600 cursor-not-allowed lowercase font-semibold"
                title="Assigned automatically by system (8 characters)"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Contact Email</label>
              <input
                type="email"
                placeholder="branch@learnstudycenter.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Type</label>
              <select
                value={formData.branchType}
                onChange={(e) => setFormData({ ...formData, branchType: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500 bg-white"
              >
                <option value="PHYSICAL">Physical Branch</option>
                <option value="VIRTUAL">Virtual Branch</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Primary Phone</label>
              <input
                type="text"
                placeholder="+91 9876543210"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Alternate Phone</label>
              <input
                type="text"
                placeholder="+91 9876543211"
                value={formData.alternatePhone}
                onChange={(e) => setFormData({ ...formData, alternatePhone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Opening Date</label>
              <input
                type="date"
                value={formData.openingDate}
                onChange={(e) => setFormData({ ...formData, openingDate: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Street Address</label>
            <input
              type="text"
              placeholder="e.g. 12, Station Road, Near Post Office"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">City</label>
              <input
                type="text"
                placeholder="Amtala"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">District</label>
              <input
                type="text"
                placeholder="South 24 Parganas"
                value={formData.district}
                onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">State</label>
              <input
                type="text"
                placeholder="West Bengal"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Postal Code</label>
              <input
                type="text"
                placeholder="743398"
                value={formData.postalCode}
                onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Assign Initial Branch Admin (Super Admin Only • Non-Students Only)</label>
            <select
              value={formData.adminUserId}
              onChange={(e) => setFormData({ ...formData, adminUserId: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            >
              <option value="">-- Leave Unassigned (Assign Later Yourself) --</option>
              {adminCandidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email}) - {u.role}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-gray-500 mt-1">
              Students are automatically excluded and cannot be assigned as Branch Administrator.
            </p>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Description</label>
            <textarea
              rows={2}
              placeholder="Institutional overview, facilities, courses offered..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
            <p className="font-bold text-emerald-950 text-[11px] uppercase tracking-wider">
              Global Course Controls
            </p>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.restrictGlobalCourses !== false}
                onChange={(e) => setFormData({ ...formData, restrictGlobalCourses: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span className="text-[11px] text-emerald-900">
                <strong>Selected Global Courses Only:</strong> Students at this branch only see branch courses and explicitly enabled Global Courses.
              </span>
            </label>
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.allowGlobalCourseSelection !== false}
                onChange={(e) => setFormData({ ...formData, allowGlobalCourseSelection: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span className="text-[11px] text-emerald-900">
                <strong>Allow Branch Admin Self-Selection:</strong> Branch Admin can add/select Global Courses from their branch dashboard.
              </span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={formLoading}>
              {formLoading ? 'Provisioning...' : 'Provision Branch'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* EDIT BRANCH MODAL */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title={`Edit Branch: ${selectedBranch?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleUpdateBranch} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          {formSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Type</label>
              <select
                value={formData.branchType}
                onChange={(e) => setFormData({ ...formData, branchType: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500 bg-white"
              >
                <option value="PHYSICAL">Physical Branch</option>
                <option value="VIRTUAL">Virtual Branch</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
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
                value={formData.branchCode}
                className="w-full px-3 py-2 border bg-gray-100 font-mono text-gray-500 rounded-lg cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Registration Certificate ID</label>
              <input
                type="text"
                disabled
                value={formData.registrationId || 'Auto-assigned'}
                className="w-full px-3 py-2 border bg-emerald-50/70 font-mono text-emerald-800 rounded-lg cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Opening Date</label>
              <input
                type="date"
                value={formData.openingDate}
                onChange={(e) => setFormData({ ...formData, openingDate: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Contact Email</label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Primary Phone</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Alternate Phone</label>
              <input
                type="text"
                value={formData.alternatePhone}
                onChange={(e) => setFormData({ ...formData, alternatePhone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Working Hours</label>
              <input
                type="text"
                value={formData.workingHours}
                onChange={(e) => setFormData({ ...formData, workingHours: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Street Address</label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">City</label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">District</label>
              <input
                type="text"
                value={formData.district}
                onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">State</label>
              <input
                type="text"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Postal Code</label>
              <input
                type="text"
                value={formData.postalCode}
                onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          {isSuperAdmin && (
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <p className="font-bold text-emerald-950 text-[11px] uppercase tracking-wider">
                Global Course Controls
              </p>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.restrictGlobalCourses !== false}
                  onChange={(e) => setFormData({ ...formData, restrictGlobalCourses: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span className="text-[11px] text-emerald-900">
                  <strong>Selected Global Courses Only:</strong> Students at this branch only see branch courses and explicitly enabled Global Courses.
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.allowGlobalCourseSelection !== false}
                  onChange={(e) => setFormData({ ...formData, allowGlobalCourseSelection: e.target.checked })}
                  className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
                />
                <span className="text-[11px] text-emerald-900">
                  <strong>Allow Branch Admin Self-Selection:</strong> Branch Admin can add/select Global Courses from their branch dashboard.
                </span>
              </label>
            </div>
          )}

          <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2.5">
            <p className="font-bold text-blue-950 text-[11px] uppercase tracking-wider">
              Branch Settlement UPI, Bank Account &amp; Instant Discount (Optional — Defaults to Global UPI)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Branch UPI ID</label>
                <input
                  type="text"
                  placeholder="e.g. branch@okaxis (blank = Global UPI)"
                  value={formData.paymentUpiId}
                  onChange={(e) => setFormData({ ...formData, paymentUpiId: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg font-mono bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Instant Bundle Discount (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={formData.bundleDiscountPercent}
                  onChange={(e) => setFormData({ ...formData, bundleDiscountPercent: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg bg-white font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Account Holder / Payee Name</label>
                <input
                  type="text"
                  value={formData.paymentAccountName}
                  onChange={(e) => setFormData({ ...formData, paymentAccountName: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-gray-700 mb-1">Bank Name &amp; Account / IFSC</label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    placeholder="Bank Name"
                    value={formData.paymentBankName}
                    onChange={(e) => setFormData({ ...formData, paymentBankName: e.target.value })}
                    className="w-full px-2.5 py-2 border rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    placeholder="IFSC Code"
                    value={formData.paymentIfscCode}
                    onChange={(e) => setFormData({ ...formData, paymentIfscCode: e.target.value.toUpperCase() })}
                    className="w-full px-2.5 py-2 border rounded-lg bg-white font-mono uppercase"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t">
            {selectedBranch && (
              <Button
                type="button"
                variant="outline"
                onClick={() => downloadBranchCertificatePdf(selectedBranch, siteConfig)}
                className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
              >
                <FileDown className="w-3.5 h-3.5 mr-1.5" />
                Download Certificate (PDF)
              </Button>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <Button variant="outline" type="button" onClick={() => setEditModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={formLoading}>
                {formLoading ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </form>
      </Modal>

      {/* ASSIGN BRANCH ADMIN MODAL */}
      <Modal
        isOpen={assignModalOpen}
        onClose={() => setAssignModalOpen(false)}
        title={`Assign Administrator: ${selectedBranch?.name || ''}`}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleAssignAdmin} className="space-y-4 text-xs">
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          {formSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span>{formSuccess}</span>
            </div>
          )}

          {/* Mode Toggle: Assign Eligible Non-Student User vs Create & Assign New Branch Admin */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-gray-100 rounded-lg">
            <button
              type="button"
              onClick={() => { setAssignMode('EXISTING'); setFormError(''); }}
              className={`py-2 px-3 rounded-md font-bold transition-colors ${assignMode === 'EXISTING' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                }`}
            >
              Assign Existing Eligible User
            </button>
            <button
              type="button"
              onClick={() => { setAssignMode('NEW'); setFormError(''); }}
              className={`py-2 px-3 rounded-md font-bold transition-colors ${assignMode === 'NEW' ? 'bg-white text-purple-800 shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                }`}
            >
              Create & Assign New Admin
            </button>
          </div>

          {assignMode === 'EXISTING' ? (
            <>
              <p className="text-gray-600">
                Select a non-student staff/admin account to serve as{' '}
                <strong className="text-gray-900">BRANCH_ADMIN</strong> for{' '}
                <strong className="text-emerald-700">{selectedBranch?.name}</strong>.
              </p>

              <div>
                <label htmlFor="assign-eligible-user-select" className="block font-semibold text-gray-700 mb-1.5">
                  Select Eligible User (Students Excluded) *
                </label>
                <select
                  id="assign-eligible-user-select"
                  name="assignUserId"
                  required
                  value={assignUserId}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    if (!nextVal || !adminCandidates.some((u) => String(u.id) === String(nextVal))) {
                      return;
                    }
                    setFormError('');
                    setAssignUserId(nextVal);
                  }}
                  className="w-full px-3 py-2.5 border rounded-lg focus:ring-1 focus:ring-emerald-500 bg-white"
                >
                  <option value="" disabled>
                    -- Choose Non-Student User --
                  </option>
                  {[
                    { role: 'BRANCH_ADMIN', label: 'Branch Administrators' },
                    { role: 'ADMIN', label: 'Administrators' },
                    { role: 'TEACHER', label: 'Faculty / Teachers' },
                    { role: 'EXAM_CONTROLLER', label: 'Exam Controllers' },
                    { role: 'BRANCH_STAFF', label: 'Branch Staff' },
                  ].map((group) => {
                    const groupUsers = adminCandidates.filter((u) => u.role === group.role);
                    if (groupUsers.length === 0) return null;
                    return (
                      <optgroup key={group.role} label={group.label}>
                        {groupUsers.map((u) => (
                          <option key={u.id} value={String(u.id)}>
                            {u.name} ({u.email}) — {u.role}
                          </option>
                        ))}
                      </optgroup>
                    );
                  })}
                </select>
                {adminCandidates.length === 0 && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    No eligible non-student staff accounts found yet. Use &ldquo;Create &amp; Assign New Admin&rdquo; above to create one.
                  </p>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="text-gray-600">
                Create a dedicated <strong className="text-purple-800">BRANCH_ADMIN</strong> account yourself and assign it directly to{' '}
                <strong className="text-emerald-700">{selectedBranch?.name}</strong>.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="assign-new-full-name" className="block font-semibold text-gray-700 mb-1">Full Name *</label>
                  <input
                    id="assign-new-full-name"
                    name="new_assign_full_name"
                    type="text"
                    required
                    autoComplete="off"
                    placeholder="e.g. Subhashish Roy"
                    value={newAssignAdmin.fullName}
                    onChange={(e) => { setFormError(''); setNewAssignAdmin({ ...newAssignAdmin, fullName: e.target.value }); }}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label htmlFor="assign-new-mobile" className="block font-semibold text-gray-700 mb-1">Mobile Number</label>
                  <input
                    id="assign-new-mobile"
                    name="new_assign_mobile"
                    type="tel"
                    autoComplete="off"
                    placeholder="e.g. 9876543210"
                    value={newAssignAdmin.mobile}
                    onChange={(e) => setNewAssignAdmin({ ...newAssignAdmin, mobile: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="assign-new-email" className="block font-semibold text-gray-700 mb-1">Email Address *</label>
                  <input
                    id="assign-new-email"
                    name="new_assign_email"
                    type="email"
                    required
                    autoComplete="off"
                    placeholder="admin@learnstudycenter.com"
                    value={newAssignAdmin.email}
                    onChange={(e) => { setFormError(''); setNewAssignAdmin({ ...newAssignAdmin, email: e.target.value }); }}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label htmlFor="assign-new-password" className="block font-semibold text-gray-700 mb-1">Password (min 6 chars) *</label>
                  <input
                    id="assign-new-password"
                    name="new_assign_password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="••••••••"
                    value={newAssignAdmin.password}
                    onChange={(e) => { setFormError(''); setNewAssignAdmin({ ...newAssignAdmin, password: e.target.value }); }}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px] leading-relaxed">
            <strong>Policy Guard:</strong> Students can never be assigned as Branch Administrator. Only Super Admin assigns Branch Administrators, and any prior administrator on this branch is safely transitioned without affecting student records.
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={formLoading}
            >
              {formLoading ? 'Assigning...' : assignMode === 'NEW' ? 'Create & Assign Admin' : 'Confirm Assignment'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* CREATE BRANCH ADMIN MODAL */}
      <Modal
        isOpen={createAdminModalOpen}
        onClose={() => setCreateAdminModalOpen(false)}
        title="Create Branch Administrator"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateBranchAdmin} className="space-y-4 text-xs">
          {adminFormError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 flex-shrink-0" />
              <span>{adminFormError}</span>
            </div>
          )}
          {adminFormSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-2">
              <Check className="w-4 h-4 flex-shrink-0" />
              <span>{adminFormSuccess}</span>
            </div>
          )}

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Subhashish Roy"
              value={adminFormData.fullName}
              onChange={(e) => setAdminFormData({ ...adminFormData, fullName: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Email Address *</label>
            <input
              type="email"
              required
              placeholder="admin.amtala@learnstudycenter.com"
              value={adminFormData.email}
              onChange={(e) => setAdminFormData({ ...adminFormData, email: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Password *</label>
              <input
                type="password"
                required
                placeholder="Min 6 characters"
                value={adminFormData.password}
                onChange={(e) => setAdminFormData({ ...adminFormData, password: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Mobile</label>
              <input
                type="text"
                placeholder="+91 9876543210"
                value={adminFormData.mobile}
                onChange={(e) => setAdminFormData({ ...adminFormData, mobile: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Assign to Branch</label>
            <select
              value={adminFormData.branchId}
              onChange={(e) => setAdminFormData({ ...adminFormData, branchId: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-purple-500 bg-white"
            >
              <option value="">-- Select Branch (Optional) --</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setCreateAdminModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={adminFormLoading}>
              {adminFormLoading ? 'Creating...' : 'Create Branch Admin'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* BRANCH DELETION MODAL WITH TIME OPTION */}
      {deleteModalOpen && branchToDelete && (
        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          onClose={() => {
            setDeleteModalOpen(false);
            setBranchToDelete(null);
          }}
          onConfirm={handleConfirmDeleteBranch}
          title="Delete Institutional Branch"
          itemName={`${branchToDelete.name} (${branchToDelete.branchCode})`}
          itemType="branch"
          warningText="Deleting this branch will unbind all associated student profiles, faculty records, courses, exams, and financial entries. Super Admin authorization is logged in the permanent audit ledger."
          loading={deleteLoading}
        />
      )}

      <DeleteConfirmModal
        isOpen={bulkDeleteOpen}
        onClose={() => !deleteLoading && setBulkDeleteOpen(false)}
        onConfirm={handleConfirmBulkDeleteBranches}
        title="Delete Multiple Institutional Branches"
        itemName={`${selectedBranchIds.length} selected branch(es)`}
        itemType="branches"
        warningText="Deleting selected branches will unbind associated student profiles, faculty records, courses, exams, and financial entries."
        loading={deleteLoading}
      />

      <ConfirmModal
        isOpen={statusConfirm.open}
        onClose={() => !statusConfirm.loading && setStatusConfirm({ open: false, branchId: null, newStatus: '', loading: false })}
        onConfirm={handleConfirmStatusChange}
        title="Update Branch Status"
        message={`Are you sure you want to change this branch's status to ${statusConfirm.newStatus}?`}
        confirmLabel={`Set ${statusConfirm.newStatus || 'Status'}`}
        tone={statusConfirm.newStatus === 'ACTIVE' ? 'primary' : 'warning'}
        loading={statusConfirm.loading}
      />

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType="branches"
        title="Bulk Provision Institutional Branches (Excel / CSV)"
        onSuccess={loadBranches}
      />

      <BranchGlobalCourseSelectorModal
        isOpen={Boolean(courseControlBranch)}
        onClose={() => setCourseControlBranch(null)}
        branchId={courseControlBranch?.id}
        isSuperAdmin={isSuperAdmin}
        allowBranchSwitch={false}
        onSaved={loadBranches}
      />
    </div>
  );
}
