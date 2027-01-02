// ============================================================
// LSC ExamHub - Course Coupons Management (Super Admin & Branch Admin)
// One auto-generated coupon per course discount with auto-decrementing
// usage quota and configurable per-user frequency limit.
// ============================================================

'use client';

import React, { useState, useEffect, useCallback, useId } from 'react';
import Link from 'next/link';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import { formatPriceOptionText } from '../../../lib/pricing';
import { toggleIdInList, toggleAllInList } from '../../../lib/bulkDelete';
import {
  Ticket,
  Plus,
  Search,
  Copy,
  Check,
  Trash2,
  PauseCircle,
  PlayCircle,
  BookOpen,
  Building2,
  Percent,
  IndianRupee,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  Sparkles,
  Edit2,
  Users,
  UploadCloud,
} from 'lucide-react';

function formatDiscountLabel(discountType, discountValue) {
  const val = Number(discountValue) || 0;
  return discountType === 'PERCENTAGE' ? `${val}% OFF` : `₹${val.toLocaleString('en-IN')} OFF`;
}

function getStatusBadgeVariant(status) {
  if (status === 'ACTIVE') return 'success';
  if (status === 'USED') return 'info';
  if (status === 'INACTIVE') return 'warning';
  if (status === 'EXPIRED') return 'danger';
  return 'default';
}

export default function AdminCouponsPage() {
  const { user } = useAuth();
  const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';

  const summaryHeadingId = useId();
  const listHeadingId = useId();
  const createHeadingId = useId();

  const [coupons, setCoupons] = useState([]);
  const [courseSummary, setCourseSummary] = useState([]);
  const [stats, setStats] = useState({
    totalCoupons: 0,
    active: 0,
    totalQuota: 0,
    totalUsed: 0,
    totalRemaining: 0,
  });
  const [courses, setCourses] = useState([]);
  const [branches, setBranches] = useState([]);

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Multi-select & bulk delete
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null); // { mode: 'single' | 'bulk', coupon?: obj }
  const [deletingCoupon, setDeletingCoupon] = useState(false);

  // Copy feedback
  const [copiedId, setCopiedId] = useState(null);

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState('');
  const [createForm, setCreateForm] = useState({
    courseId: '',
    totalUses: '50',
    maxUsesPerUser: '1',
    discountType: 'PERCENTAGE',
    discountValue: '20',
    expiresAt: '',
    note: '',
  });
  const [createdCoupon, setCreatedCoupon] = useState(null);

  // Edit Quota / Per-User Limit modal
  const [editModal, setEditModal] = useState({ open: false, coupon: null });
  const [editForm, setEditForm] = useState({
    maxUses: '1',
    maxUsesPerUser: '1',
    expiresAt: '',
    note: '',
  });
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Redemptions History Modal
  const [redemptionModal, setRedemptionModal] = useState(null);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('search', searchQuery.trim());
      if (courseFilter) params.append('courseId', courseFilter);
      if (statusFilter) params.append('status', statusFilter);
      if (isSuperOrGlobalAdmin && scopeFilter) params.append('scope', scopeFilter);
      if (isSuperOrGlobalAdmin && branchFilter) params.append('branchId', branchFilter);

      const res = await api.get(`/coupons?${params.toString()}`);
      if (res?.success) {
        setCoupons(Array.isArray(res.data) ? res.data : []);
        setCourseSummary(Array.isArray(res.courseSummary) ? res.courseSummary : []);
        if (res.stats) setStats(res.stats);
        setSelectedIds([]);
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to load coupons.');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, courseFilter, statusFilter, scopeFilter, branchFilter, isSuperOrGlobalAdmin]);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  useEffect(() => {
    Promise.all([
      api.get('/courses').catch(() => ({ data: [] })),
      isSuperOrGlobalAdmin ? api.get('/branches?limit=500').catch(() => ({ data: [] })) : Promise.resolve(null),
    ]).then(([coursesRes, branchesRes]) => {
      if (coursesRes?.success && Array.isArray(coursesRes.data)) {
        setCourses(coursesRes.data);
      }
      if (branchesRes?.success && Array.isArray(branchesRes.data)) {
        setBranches(branchesRes.data);
      }
    });
  }, [isSuperOrGlobalAdmin]);

  const userBranchId = user?.branchId || user?.adminProfile?.branchId || null;
  const globalCourses = courses.filter((c) => c.status === 'ACTIVE' && (c.scope === 'GLOBAL' || !c.branchId));
  const ownBranchCourses = courses.filter(
    (c) => c.status === 'ACTIVE' && c.scope === 'BRANCH' && userBranchId && c.branchId === userBranchId
  );
  const branchCoursesAll = courses.filter((c) => c.status === 'ACTIVE' && c.scope === 'BRANCH' && c.branchId);
  const selectableCourses = isBranchAdmin ? ownBranchCourses : [...globalCourses, ...branchCoursesAll];

  const handleOpenCreate = () => {
    setFormError('');
    setCreatedCoupon(null);
    const defaultCourse = isBranchAdmin
      ? ownBranchCourses[0]
      : (globalCourses[0] || selectableCourses[0]);
    setCreateForm({
      courseId: defaultCourse ? String(defaultCourse.id) : '',
      totalUses: '50',
      maxUsesPerUser: '1',
      discountType: 'PERCENTAGE',
      discountValue: '20',
      expiresAt: '',
      note: '',
    });
    setCreateOpen(true);
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    setCreatedCoupon(null);

    if (!createForm.courseId) {
      setFormError('Please select a target course for this coupon.');
      return;
    }

    const totalUses = parseInt(createForm.totalUses, 10);
    if (!totalUses || totalUses < 1 || totalUses > 10000) {
      setFormError('Total coupon uses must be between 1 and 10,000.');
      return;
    }

    const perUser = parseInt(createForm.maxUsesPerUser, 10);
    if (!perUser || perUser < 1 || perUser > 100) {
      setFormError('Same-user usage frequency must be between 1 and 100.');
      return;
    }
    if (perUser > totalUses) {
      setFormError('Same-user frequency limit cannot exceed total coupon uses.');
      return;
    }

    const val = parseFloat(createForm.discountValue);
    if (!Number.isFinite(val) || val <= 0) {
      setFormError('Please enter a valid discount value greater than 0.');
      return;
    }
    if (createForm.discountType === 'PERCENTAGE' && val > 100) {
      setFormError('Percentage discount cannot exceed 100%.');
      return;
    }

    setCreating(true);
    try {
      const res = await api.post('/coupons', {
        courseId: parseInt(createForm.courseId, 10),
        totalUses,
        maxUsesPerUser: perUser,
        discountType: createForm.discountType,
        discountValue: val,
        expiresAt: createForm.expiresAt || null,
        note: createForm.note.trim() || null,
      });

      if (res?.success && res.data) {
        setCreatedCoupon(res.data);
        setNotice(res.message || `Coupon "${res.data.code}" created successfully.`);
        await loadCoupons();
      }
    } catch (err) {
      setFormError(err.message || 'Failed to create coupon.');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (coupon) => {
    setEditError('');
    setEditForm({
      maxUses: String(coupon.maxUses || 1),
      maxUsesPerUser: String(coupon.maxUsesPerUser || 1),
      expiresAt: coupon.expiresAt ? new Date(coupon.expiresAt).toISOString().slice(0, 10) : '',
      note: coupon.note || '',
    });
    setEditModal({ open: true, coupon });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editModal.coupon) return;
    setEditError('');
    setSavingEdit(true);
    try {
      const res = await api.patch(`/coupons/${editModal.coupon.id}`, {
        maxUses: parseInt(editForm.maxUses, 10),
        maxUsesPerUser: parseInt(editForm.maxUsesPerUser, 10),
        expiresAt: editForm.expiresAt || null,
        note: editForm.note.trim() || null,
      });
      if (res?.success) {
        setNotice(res.message || 'Coupon updated successfully.');
        setEditModal({ open: false, coupon: null });
        await loadCoupons();
      }
    } catch (err) {
      setEditError(err.message || 'Failed to update coupon.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCopyCode = async (code, id) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      // Clipboard blocked fallback
    }
  };

  const handleToggleStatus = async (coupon) => {
    try {
      const res = await api.patch(`/coupons/${coupon.id}/status`, {});
      if (res?.success) {
        setNotice(res.message);
        await loadCoupons();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Failed to update coupon status.');
    }
  };

  const handleDeleteSingle = (coupon) => {
    setConfirmDelete({ mode: 'single', coupon });
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    setConfirmDelete({ mode: 'bulk', count: selectedIds.length });
  };

  const handleConfirmCouponDelete = async () => {
    if (!confirmDelete) return;
    setDeletingCoupon(true);
    try {
      if (confirmDelete.mode === 'single' && confirmDelete.coupon) {
        const res = await api.delete(`/coupons/${confirmDelete.coupon.id}`);
        if (res?.success) {
          setNotice(res.message);
          await loadCoupons();
        }
      } else if (confirmDelete.mode === 'bulk') {
        setBulkDeleting(true);
        const res = await api.post('/coupons/bulk-delete', { ids: selectedIds });
        if (res?.success) {
          setNotice(res.message || 'Selected coupons deleted.');
          setSelectedIds([]);
          await loadCoupons();
        }
      }
      setConfirmDelete(null);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to delete coupon(s).');
    } finally {
      setDeletingCoupon(false);
      setBulkDeleting(false);
    }
  };

  const selectedCoursePreview = selectableCourses.find((c) => String(c.id) === String(createForm.courseId)) || null;
  const previewBasePrice = Number(selectedCoursePreview?.price || 0);
  const previewVal = Number(createForm.discountValue || 0);
  const previewDiscount =
    createForm.discountType === 'PERCENTAGE'
      ? Math.round(((previewBasePrice * Math.min(100, Math.max(0, previewVal))) / 100) * 100) / 100
      : Math.min(previewBasePrice, Math.max(0, previewVal));
  const previewFinal = Math.max(0, Math.round((previewBasePrice - previewDiscount) * 100) / 100);

  return (
    <div className="space-y-6 min-w-0 w-full overflow-x-hidden">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Ticket className="w-6 h-6 text-emerald-700" />
            <span>{isBranchAdmin ? 'Branch Course Coupons' : 'Course Discount Coupons'}</span>
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {isBranchAdmin
              ? 'Create one auto-generated coupon per discount for your branch courses with auto-decreasing usage quota and per-student limits.'
              : 'Create one auto-generated coupon per course discount, track remaining uses as students redeem it, and manage Super Admin & Branch Admin coupons.'}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button type="button" size="sm" variant="outline" onClick={loadCoupons} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => setBulkUploadOpen(true)}>
            <UploadCloud className="w-4 h-4 mr-1.5 text-emerald-700" />
            Bulk Upload (Excel / CSV)
          </Button>
          <Button type="button" size="sm" onClick={handleOpenCreate}>
            <Plus className="w-4 h-4 mr-1.5" />
            Create Course Coupon
          </Button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {notice && (
        <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <span>{notice}</span>
          </span>
          <button type="button" onClick={() => setNotice('')} className="text-emerald-700 hover:underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
            <span>{errorMsg}</span>
          </span>
          <button type="button" onClick={() => setErrorMsg('')} className="text-red-700 hover:underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {/* Metrics Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
        <Card className="p-3 sm:p-4 border-gray-200 bg-white min-w-0">
          <span className="text-[10px] sm:text-[11px] font-bold text-gray-400 uppercase tracking-wider block truncate">Course Coupons</span>
          <span className="text-xl sm:text-2xl font-extrabold text-gray-900 mt-1 block">{stats.totalCoupons}</span>
          <span className="text-[11px] text-gray-500">{stats.active} currently active</span>
        </Card>
        <Card className="p-3 sm:p-4 border-emerald-200 bg-emerald-50/40 min-w-0">
          <span className="text-[10px] sm:text-[11px] font-bold text-emerald-700 uppercase tracking-wider block truncate">Remaining Uses Left</span>
          <span className="text-xl sm:text-2xl font-extrabold text-emerald-800 mt-1 block">{stats.totalRemaining}</span>
          <span className="text-[11px] text-emerald-700">Auto-decreases on each use</span>
        </Card>
        <Card className="p-3 sm:p-4 border-blue-200 bg-blue-50/40 min-w-0">
          <span className="text-[10px] sm:text-[11px] font-bold text-blue-700 uppercase tracking-wider block truncate">Total Redeemed</span>
          <span className="text-xl sm:text-2xl font-extrabold text-blue-800 mt-1 block">{stats.totalUsed}</span>
          <span className="text-[11px] text-blue-700">Applied across student orders</span>
        </Card>
        <Card className="p-3 sm:p-4 border-purple-200 bg-purple-50/40 min-w-0">
          <span className="text-[10px] sm:text-[11px] font-bold text-purple-700 uppercase tracking-wider block truncate">Total Allocated Uses</span>
          <span className="text-xl sm:text-2xl font-extrabold text-purple-800 mt-1 block">{stats.totalQuota}</span>
          <span className="text-[11px] text-purple-700">Combined usage capacity</span>
        </Card>
      </div>

      {/* Per-Course Coupon Overview */}
      <Card className="!p-0 border-gray-200 bg-white overflow-hidden min-w-0">
        <div className="px-5 py-3.5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 bg-gray-50/70">
          <div>
            <h2 id={summaryHeadingId} className="text-sm font-bold text-gray-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <span>Course-Wise Coupon Balance Summary</span>
            </h2>
            <p className="text-[11px] text-gray-500">
              Shows each course&apos;s single coupon code, discount percentage/amount, remaining uses, and per-student limit.
            </p>
          </div>
          {courseFilter && (
            <Button type="button" size="sm" variant="outline" onClick={() => setCourseFilter('')}>
              Show All Courses
            </Button>
          )}
        </div>

        <div className="md:hidden divide-y divide-gray-100">
          {courseSummary.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-gray-500">
              No coupons created yet.
            </div>
          ) : (
            courseSummary.map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => setCourseFilter(String(row.courseId))}
                className={`w-full text-left p-3.5 space-y-1.5 transition-colors ${
                  String(courseFilter) === String(row.courseId) ? 'bg-emerald-50/70' : 'hover:bg-gray-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-xs text-gray-900 truncate">{row.course?.name || `Course #${row.courseId}`}</p>
                  <code className="font-mono font-bold text-xs text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 flex-shrink-0">
                    {row.code}
                  </code>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
                  <span className="font-bold text-emerald-800">{formatDiscountLabel(row.discountType, row.discountValue)}</span>
                  <span>{row.remainingUses}/{row.maxUses} left • {row.usedCount} used • Max {row.maxUsesPerUser}/user</span>
                </div>
              </button>
            ))
          )}
        </div>

        <div tabIndex={0} role="region" aria-labelledby={summaryHeadingId} className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-2.5 text-left font-bold text-gray-500 uppercase">Course</th>
                <th className="px-4 py-2.5 text-left font-bold text-gray-500 uppercase">Code</th>
                <th className="px-4 py-2.5 text-left font-bold text-gray-500 uppercase">Discount</th>
                <th className="px-4 py-2.5 text-center font-bold text-gray-500 uppercase">Remaining / Total</th>
                <th className="px-4 py-2.5 text-center font-bold text-gray-500 uppercase">Used</th>
                <th className="px-4 py-2.5 text-center font-bold text-gray-500 uppercase">Per Student</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {courseSummary.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-gray-500">
                    No coupons created yet. Click <strong>Create Course Coupon</strong> to set up a discount coupon.
                  </td>
                </tr>
              ) : (
                courseSummary.map((row) => (
                  <tr
                    key={row.id}
                    onClick={() => setCourseFilter(String(row.courseId))}
                    className={`cursor-pointer transition-colors ${
                      String(courseFilter) === String(row.courseId) ? 'bg-emerald-50/70' : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <p className="font-bold text-gray-900">{row.course?.name || `Course #${row.courseId}`}</p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-gray-500 mt-0.5">
                        <span>{row.course?.code} •</span>
                        {row.course && <PriceDisplay item={row.course} size="xs" priceClassName="text-emerald-800" />}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <code className="font-mono font-bold text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {row.code}
                      </code>
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold">
                        {row.discountType === 'PERCENTAGE' ? (
                          <Percent className="w-3 h-3" />
                        ) : (
                          <IndianRupee className="w-3 h-3" />
                        )}
                        {formatDiscountLabel(row.discountType, row.discountValue)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-center font-extrabold text-emerald-700">
                      {row.remainingUses} / {row.maxUses}
                    </td>
                    <td className="px-4 py-2.5 text-center font-bold text-blue-700">{row.usedCount}</td>
                    <td className="px-4 py-2.5 text-center font-semibold text-gray-700">
                      Max {row.maxUsesPerUser}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Filter & Search Toolbar */}
      <search className="block w-full min-w-0">
        <Card className="p-4 border-gray-200 bg-white min-w-0 overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs min-w-0">
            <div className="lg:col-span-2 min-w-0">
              <label htmlFor="coupon-search-input" className="block font-semibold text-gray-700 mb-1">
                Search Coupon Code or Course
              </label>
              <div className="relative min-w-0">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="coupon-search-input"
                  type="search"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="Code (CPN-...), course name or note..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full max-w-full min-w-0 pl-9 pr-3 py-2 border border-gray-300 rounded-lg bg-white text-base md:text-xs"
                />
              </div>
            </div>

            <div className="min-w-0">
              <label htmlFor="coupon-course-filter" className="block font-semibold text-gray-700 mb-1">
                Filter by Course
              </label>
              <select
                id="coupon-course-filter"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="w-full max-w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg bg-white text-base md:text-xs truncate"
              >
                <option value="">All Courses</option>
                {courses.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>

            {isSuperOrGlobalAdmin && (
              <div className="min-w-0">
                <label htmlFor="coupon-scope-filter" className="block font-semibold text-gray-700 mb-1">
                  Scope / Branch
                </label>
                <select
                  id="coupon-scope-filter"
                  value={branchFilter ? `BRANCH:${branchFilter}` : scopeFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith('BRANCH:')) {
                      setScopeFilter('BRANCH');
                      setBranchFilter(val.slice('BRANCH:'.length));
                    } else {
                      setScopeFilter(val);
                      setBranchFilter('');
                    }
                  }}
                  className="w-full max-w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg bg-white text-base md:text-xs truncate"
                >
                  <option value="">All Scopes &amp; Branches</option>
                  <option value="GLOBAL">Global (Superuser Only)</option>
                  <option value="BRANCH">All Branches</option>
                  {branches.map((b) => (
                    <option key={b.id} value={`BRANCH:${b.id}`}>
                      Branch: {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="min-w-0">
              <label htmlFor="coupon-status-filter" className="block font-semibold text-gray-700 mb-1">
                Status
              </label>
              <select
                id="coupon-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full max-w-full min-w-0 px-3 py-2 border border-gray-300 rounded-lg bg-white text-base md:text-xs truncate"
              >
                <option value="">All Statuses</option>
                <option value="ACTIVE">Active (Uses Left)</option>
                <option value="USED">Exhausted (0 Left)</option>
                <option value="INACTIVE">Paused (Inactive)</option>
                <option value="EXPIRED">Expired</option>
              </select>
            </div>
          </div>
        </Card>
      </search>

      {/* Bulk Action Bar */}
      <BulkActionBar
        totalCount={coupons.length}
        selectedCount={selectedIds.length}
        allSelected={coupons.length > 0 && selectedIds.length === coupons.length}
        onToggleSelectAll={() => setSelectedIds(toggleAllInList(coupons, selectedIds))}
        onClearSelection={() => setSelectedIds([])}
        onDeleteSelected={handleBulkDelete}
        itemLabel="coupons"
        loading={bulkDeleting}
      />

      {/* Coupons Directory Table */}
      <Card className="!p-0 border-gray-200 bg-white overflow-hidden min-w-0">
        <div className="px-4 sm:px-5 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2 bg-gray-50/70">
          <h2 id={listHeadingId} className="text-sm font-bold text-gray-900">
            Active &amp; Archived Course Coupons ({coupons.length})
          </h2>
        </div>

        {/* Mobile Stacked Coupon Cards */}
        <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
          {loading ? (
            <div className="px-5 py-8 text-center text-xs text-gray-500">Loading coupons...</div>
          ) : coupons.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-gray-500">
              No coupons found. Tap <strong>Create Course Coupon</strong> to add one.
            </div>
          ) : (
            coupons.map((c) => {
              const maxUses = Math.max(1, Number(c.maxUses) || 1);
              const usedCount = Number(c.usedCount) || 0;
              const remaining = Math.max(0, maxUses - usedCount);
              return (
                <div key={c.id} className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        aria-label={`Select coupon ${c.code}`}
                        checked={selectedIds.includes(c.id)}
                        onChange={() => setSelectedIds(toggleIdInList(selectedIds, c.id))}
                        className="rounded border-gray-300 text-emerald-700"
                      />
                      <code className="font-mono font-extrabold text-sm text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        {c.code}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopyCode(c.code, c.id)}
                        className="p-1.5 rounded hover:bg-gray-100 text-gray-500"
                        title="Copy coupon code"
                      >
                        {copiedId === c.id ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                    <Badge variant={getStatusBadgeVariant(c.status)} size="sm">
                      {c.status === 'USED' ? 'EXHAUSTED' : c.status}
                    </Badge>
                  </div>

                  <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-gray-900 truncate">{c.course?.name || `Course #${c.courseId}`}</span>
                      <span className="font-extrabold text-emerald-800 flex-shrink-0">{formatDiscountLabel(c.discountType, c.discountValue)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-gray-600">
                      <span>{remaining} left ({usedCount}/{maxUses} used)</span>
                      <span>Max {c.maxUsesPerUser || 1}/user</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <Button type="button" size="sm" variant="outline" onClick={() => setRedemptionModal(c)}>
                      <Users className="w-3.5 h-3.5 mr-1" /> {usedCount}
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => handleOpenEdit(c)}>
                      <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                    {(c.status === 'ACTIVE' || c.status === 'INACTIVE') && (
                      <Button type="button" size="sm" variant="outline" onClick={() => handleToggleStatus(c)}>
                        {c.status === 'ACTIVE' ? (
                          <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                        ) : (
                          <PlayCircle className="w-3.5 h-3.5 text-emerald-700" />
                        )}
                      </Button>
                    )}
                    <Button type="button" size="sm" variant="danger" onClick={() => handleDeleteSingle(c)} className="ml-auto">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div tabIndex={0} role="region" aria-labelledby={listHeadingId} className="hidden md:block overflow-x-auto max-h-[600px]">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr>
                <th className="px-4 py-3 text-left w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all coupons"
                    checked={coupons.length > 0 && selectedIds.length === coupons.length}
                    onChange={() => setSelectedIds(toggleAllInList(coupons, selectedIds))}
                    className="rounded border-gray-300 text-emerald-700"
                  />
                </th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 uppercase">Coupon Code</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 uppercase">Selected Course</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 uppercase">Discount</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 uppercase">Remaining Balance</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 uppercase">Same-User Limit</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 uppercase">Scope / Branch</th>
                <th className="px-4 py-3 text-left font-bold text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-right font-bold text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-8 text-center text-gray-500">
                    Loading coupons...
                  </td>
                </tr>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-8 text-center text-gray-500">
                    No coupons found. Click <strong>Create Course Coupon</strong> to create one.
                  </td>
                </tr>
              ) : (
                coupons.map((c) => {
                  const maxUses = Math.max(1, Number(c.maxUses) || 1);
                  const usedCount = Number(c.usedCount) || 0;
                  const remaining = Math.max(0, maxUses - usedCount);
                  const pctUsed = Math.min(100, Math.round((usedCount / maxUses) * 100));

                  return (
                    <tr key={c.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select coupon ${c.code}`}
                          checked={selectedIds.includes(c.id)}
                          onChange={() => setSelectedIds(toggleIdInList(selectedIds, c.id))}
                          className="rounded border-gray-300 text-emerald-700"
                        />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <code className="font-mono font-extrabold text-emerald-900 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded">
                            {c.code}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(c.code, c.id)}
                            className="p-1 rounded hover:bg-gray-100 text-gray-500 hover:text-emerald-700"
                            title="Copy coupon code"
                          >
                            {copiedId === c.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        {c.note && <p className="text-[10px] text-gray-500 mt-0.5 truncate max-w-[180px]">{c.note}</p>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-bold text-gray-900">{c.course?.name || `Course #${c.courseId}`}</p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-gray-500 mt-0.5">
                          <span>{c.course?.code} •</span>
                          {c.course && <PriceDisplay item={c.course} size="xs" priceClassName="text-emerald-800" />}
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-bold text-emerald-800">
                        {formatDiscountLabel(c.discountType, c.discountValue)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap min-w-[140px]">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className={remaining > 0 ? 'text-emerald-700' : 'text-gray-500'}>
                            {remaining} left
                          </span>
                          <span className="text-gray-500">
                            {usedCount}/{maxUses} used
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-gray-200 rounded-full overflow-hidden mt-1">
                          <div
                            className={`h-full transition-all ${remaining > 0 ? 'bg-emerald-600' : 'bg-blue-600'}`}
                            style={{ width: `${pctUsed}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 font-semibold text-gray-700 bg-gray-100 px-2 py-0.5 rounded">
                          <Users className="w-3 h-3 text-emerald-700" />
                          Max {c.maxUsesPerUser || 1} / user
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {c.scope === 'BRANCH' && c.branch ? (
                          <Badge variant="purple" size="sm">
                            <Building2 className="w-3 h-3 mr-1" />
                            {c.branch.name}
                          </Badge>
                        ) : (
                          <Badge variant="success" size="sm">
                            Global (Superuser)
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge variant={getStatusBadgeVariant(c.status)} size="sm">
                          {c.status === 'USED' ? 'EXHAUSTED' : c.status}
                        </Badge>
                        {c.expiresAt && (
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            Exp: {new Date(c.expiresAt).toLocaleDateString()}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right space-x-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setRedemptionModal(c)}
                          title="View students who used this coupon"
                        >
                          <Users className="w-3.5 h-3.5 mr-1" />
                          {usedCount}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenEdit(c)}
                          title="Edit total quota or per-user limit"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </Button>
                        {(c.status === 'ACTIVE' || c.status === 'INACTIVE') && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleToggleStatus(c)}
                            title={c.status === 'ACTIVE' ? 'Pause coupon' : 'Activate coupon'}
                          >
                            {c.status === 'ACTIVE' ? (
                              <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                            ) : (
                              <PlayCircle className="w-3.5 h-3.5 text-emerald-700" />
                            )}
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="danger"
                          onClick={() => handleDeleteSingle(c)}
                          title="Delete coupon"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create Single Course Coupon Modal */}
      {createOpen && (
        <Modal
          isOpen={createOpen}
          onClose={() => !creating && setCreateOpen(false)}
          title={isBranchAdmin ? 'Create Branch Course Coupon' : 'Create Course Discount Coupon'}
          maxWidth="max-w-xl"
        >
          <form aria-labelledby={createHeadingId} onSubmit={handleCreateCoupon} className="space-y-4 text-xs">
            <p id={createHeadingId} className="text-gray-600 bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
              <span>
                The system creates <strong>one auto-generated coupon code</strong> for your selected course and discount rate.
                Each time an eligible student applies it, the remaining count decreases automatically, and each student cannot exceed the per-user frequency limit.
              </span>
            </p>

            {formError && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold">
                {formError}
              </div>
            )}

            {selectableCourses.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-2">
                <p className="font-bold">
                  {isBranchAdmin
                    ? 'No branch-specific courses found for your branch.'
                    : 'No active courses available yet.'}
                </p>
                <Link
                  href={isBranchAdmin ? '/branch-admin/courses' : '/admin/courses'}
                  className="inline-block font-bold text-emerald-800 underline"
                >
                  Go to {isBranchAdmin ? 'Branch Courses' : 'Course Management'} &rarr;
                </Link>
              </div>
            ) : (
              <>
                <div>
                  <label htmlFor="coupon-course-select" className="block font-bold text-gray-800 mb-1.5">
                    Select Course (Coupon Applies Only to This Course)
                  </label>
                  <select
                    id="coupon-course-select"
                    required
                    value={createForm.courseId}
                    onChange={(e) => setCreateForm({ ...createForm, courseId: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg bg-white text-xs font-medium"
                  >
                    <option value="" disabled>Choose a course...</option>
                    {isBranchAdmin ? (
                      ownBranchCourses.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name} ({c.code}) — {formatPriceOptionText(c)}
                        </option>
                      ))
                    ) : (
                      <>
                        {globalCourses.length > 0 && (
                          <optgroup label="Superuser Courses (Global)">
                            {globalCourses.map((c) => (
                              <option key={c.id} value={String(c.id)}>
                                {c.name} ({c.code}) — {formatPriceOptionText(c)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {branchCoursesAll.length > 0 && (
                          <optgroup label="Branch Courses">
                            {branchCoursesAll.map((c) => (
                              <option key={c.id} value={String(c.id)}>
                                {c.name} ({c.code}) — {c.branch?.name || 'Branch'} — {formatPriceOptionText(c)}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    )}
                  </select>
                </div>

                {/* Discount Type Radio Group */}
                <fieldset className="space-y-1.5">
                  <legend className="font-bold text-gray-800 mb-1">Discount Type</legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label
                      className={`p-3 rounded-xl border-2 cursor-pointer flex items-center gap-2 font-bold transition-all ${
                        createForm.discountType === 'PERCENTAGE'
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-gray-200 bg-white text-gray-600'
                      }`}
                    >
                      <input
                        type="radio"
                        name="discountType"
                        value="PERCENTAGE"
                        checked={createForm.discountType === 'PERCENTAGE'}
                        onChange={() => setCreateForm({ ...createForm, discountType: 'PERCENTAGE' })}
                        className="accent-emerald-700"
                      />
                      <Percent className="w-4 h-4" />
                      <span>Percentage (%)</span>
                    </label>

                    <label
                      className={`p-3 rounded-xl border-2 cursor-pointer flex items-center gap-2 font-bold transition-all ${
                        createForm.discountType === 'FIXED'
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                          : 'border-gray-200 bg-white text-gray-600'
                      }`}
                    >
                      <input
                        type="radio"
                        name="discountType"
                        value="FIXED"
                        checked={createForm.discountType === 'FIXED'}
                        onChange={() => setCreateForm({ ...createForm, discountType: 'FIXED' })}
                        className="accent-emerald-700"
                      />
                      <IndianRupee className="w-4 h-4" />
                      <span>Fixed Amount (₹)</span>
                    </label>
                  </div>
                </fieldset>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    id="coupon-discount-value"
                    label={createForm.discountType === 'PERCENTAGE' ? 'Discount (%)' : 'Fixed Off (₹)'}
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={createForm.discountType === 'PERCENTAGE' ? '100' : undefined}
                    required
                    value={createForm.discountValue}
                    onChange={(e) => setCreateForm({ ...createForm, discountValue: e.target.value })}
                  />

                  <Input
                    id="coupon-total-uses"
                    label="Total Uses Allowed"
                    type="number"
                    min="1"
                    max="10000"
                    required
                    value={createForm.totalUses}
                    onChange={(e) => setCreateForm({ ...createForm, totalUses: e.target.value })}
                    helperText="Decreases automatically by 1 per use."
                  />

                  <Input
                    id="coupon-per-user"
                    label="Frequency Per User"
                    type="number"
                    min="1"
                    max="100"
                    required
                    value={createForm.maxUsesPerUser}
                    onChange={(e) => setCreateForm({ ...createForm, maxUsesPerUser: e.target.value })}
                    helperText="Max times 1 student can use it."
                  />
                </div>

                {selectedCoursePreview && (
                  <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="text-gray-600 flex flex-wrap items-center gap-1.5">
                      <span>Preview on <strong>{selectedCoursePreview.name}</strong>:</span>
                      <PriceDisplay item={selectedCoursePreview} size="xs" priceClassName="text-gray-900" />
                    </div>
                    <span className="font-extrabold text-emerald-800">
                      Discount: -₹{previewDiscount.toLocaleString('en-IN')} &rarr; Final: ₹{previewFinal.toLocaleString('en-IN')}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    id="coupon-expiry-input"
                    label="Expiry Date (Optional)"
                    type="date"
                    value={createForm.expiresAt}
                    onChange={(e) => setCreateForm({ ...createForm, expiresAt: e.target.value })}
                  />
                  <Input
                    id="coupon-note-input"
                    label="Campaign Note (Optional)"
                    placeholder="e.g. Early Bird Offer"
                    value={createForm.note}
                    onChange={(e) => setCreateForm({ ...createForm, note: e.target.value })}
                  />
                </div>
              </>
            )}

            {createdCoupon && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">
                    Auto-Generated Coupon Code
                  </span>
                  <code className="text-base font-mono font-extrabold text-emerald-950">
                    {createdCoupon.code}
                  </code>
                  <p className="text-[11px] text-emerald-800 mt-0.5">
                    {createdCoupon.maxUses} total uses • Max {createdCoupon.maxUsesPerUser} per student
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCode(createdCoupon.code, `created-${createdCoupon.id}`)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-900 hover:bg-emerald-100 flex items-center gap-1.5"
                >
                  {copiedId === `created-${createdCoupon.id}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Code</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Close
              </Button>
              {selectableCourses.length > 0 && (
                <Button type="submit" size="sm" loading={creating}>
                  <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                  Create Auto Coupon
                </Button>
              )}
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Quota & Per-User Limit Modal */}
      {editModal.open && editModal.coupon && (
        <Modal
          isOpen={editModal.open}
          onClose={() => !savingEdit && setEditModal({ open: false, coupon: null })}
          title={`Update Coupon — ${editModal.coupon.code}`}
          maxWidth="max-w-md"
        >
          <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
            <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1">
              <p className="font-bold text-gray-900">{editModal.coupon.course?.name}</p>
              <p className="text-gray-600">
                Discount: <strong>{formatDiscountLabel(editModal.coupon.discountType, editModal.coupon.discountValue)}</strong>
                {' • '}Already Used: <strong>{editModal.coupon.usedCount}</strong>
              </p>
            </div>

            {editError && (
              <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold">
                {editError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Total Uses Allowed"
                type="number"
                min={String(Math.max(1, editModal.coupon.usedCount || 0))}
                max="10000"
                required
                value={editForm.maxUses}
                onChange={(e) => setEditForm({ ...editForm, maxUses: e.target.value })}
                helperText={`Min ${editModal.coupon.usedCount || 0} (already used)`}
              />
              <Input
                label="Frequency Per User"
                type="number"
                min="1"
                max="100"
                required
                value={editForm.maxUsesPerUser}
                onChange={(e) => setEditForm({ ...editForm, maxUsesPerUser: e.target.value })}
                helperText="Max per student"
              />
            </div>

            <Input
              label="Expiry Date (Optional)"
              type="date"
              value={editForm.expiresAt}
              onChange={(e) => setEditForm({ ...editForm, expiresAt: e.target.value })}
            />

            <Input
              label="Campaign Note"
              value={editForm.note}
              onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
            />

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditModal({ open: false, coupon: null })}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={savingEdit}>
                Save Coupon Quota
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Redemptions Ledger Modal */}
      {redemptionModal && (
        <Modal
          isOpen={Boolean(redemptionModal)}
          onClose={() => setRedemptionModal(null)}
          title={`Coupon Redemptions — ${redemptionModal.code}`}
          maxWidth="max-w-2xl"
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-gray-900">{redemptionModal.course?.name}</p>
                <p className="text-emerald-800">
                  {formatDiscountLabel(redemptionModal.discountType, redemptionModal.discountValue)} • Max {redemptionModal.maxUsesPerUser || 1} per student
                </p>
              </div>
              <span className="font-extrabold text-emerald-900">
                {Math.max(0, (redemptionModal.maxUses || 0) - (redemptionModal.usedCount || 0))} of {redemptionModal.maxUses} remaining
              </span>
            </div>

            {!redemptionModal.redemptions || redemptionModal.redemptions.length === 0 ? (
              <p className="py-6 text-center text-gray-500">No students have redeemed this coupon yet.</p>
            ) : (
              <div className="overflow-x-auto max-h-72 border border-gray-200 rounded-xl">
                <table className="min-w-full divide-y divide-gray-200 text-xs">
                  <thead className="bg-gray-50 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 text-left font-bold text-gray-500">Student</th>
                      <th className="px-3 py-2 text-left font-bold text-gray-500">Payment Ref</th>
                      <th className="px-3 py-2 text-right font-bold text-gray-500">Saved</th>
                      <th className="px-3 py-2 text-right font-bold text-gray-500">Paid</th>
                      <th className="px-3 py-2 text-right font-bold text-gray-500">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {redemptionModal.redemptions.map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2">
                          <p className="font-bold text-gray-900">{r.student?.fullName || `Student #${r.studentId}`}</p>
                          <p className="text-[10px] font-mono text-gray-500">{r.student?.studentId}</p>
                        </td>
                        <td className="px-3 py-2 font-mono text-gray-700">
                          {r.payment?.paymentReference || 'Direct'}
                          {r.payment?.status && (
                            <span className="ml-1 text-[10px] text-gray-500">({r.payment.status})</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-700">
                          -₹{Number(r.discountApplied || 0).toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right font-bold text-gray-900">
                          ₹{Number(r.finalPaidAmount || 0).toFixed(2)}
                        </td>
                        <td className="px-3 py-2 text-right text-gray-500">
                          {new Date(r.redeemedAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <Button type="button" size="sm" variant="outline" onClick={() => setRedemptionModal(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmDelete)}
        onClose={() => !deletingCoupon && setConfirmDelete(null)}
        onConfirm={handleConfirmCouponDelete}
        title={confirmDelete?.mode === 'bulk' ? 'Delete Selected Coupons' : 'Delete Course Coupon'}
        message={
          confirmDelete?.mode === 'bulk'
            ? `Delete ${confirmDelete.count} selected coupon(s)? Active promo codes and redemption quotas will be removed permanently.`
            : `Delete coupon "${confirmDelete?.coupon?.code || ''}"? This action cannot be undone.`
        }
        confirmLabel={confirmDelete?.mode === 'bulk' ? 'Delete Selected' : 'Delete Coupon'}
        tone="danger"
        loading={deletingCoupon}
      />

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType="coupons"
        title="Bulk Upload Course Discount Coupons (Excel / CSV)"
        existingCount={coupons.length}
        itemLabel="coupons"
        contextOptions={{ courses, branches }}
        onSuccess={loadCoupons}
      />
    </div>
  );
}
