// ============================================================
// LSC ExamHub - Admin Course & Curriculum Management (CRUD)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import PricingFieldsGroup from '../../../components/admin/PricingFieldsGroup';
import BranchGlobalCourseSelectorModal from '../../../components/admin/BranchGlobalCourseSelectorModal';
import BatchManagerModal from '../../../components/admin/BatchManagerModal';
import CourseHighlightsPanel from '../../../components/courses/CourseHighlightsPanel';
import { getInitialPricingFields, buildPricingPayload } from '../../../lib/pricing';
import { formatFeatureLinesForInput } from '../../../lib/courseFeatures';
import useDebounce from '../../../lib/useDebounce';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import {
  BookOpen,
  Plus,
  Edit2,
  Trash2,
  Search,
  CheckCircle,
  AlertCircle,
  Clock,
  Layers,
  Users,
  ShieldAlert,
  Building2,
  Lock,
  UploadCloud,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function AdminCoursesPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [courses, setCourses] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 250);
  const [selectedBranchFilter, setSelectedBranchFilter] = useState('');
  const [coursePage, setCoursePage] = useState(1);
  const COURSES_PER_PAGE = 24;
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [globalCoursesModalOpen, setGlobalCoursesModalOpen] = useState(false);
  const [batchModalCourse, setBatchModalCourse] = useState(null);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';

  useEffect(() => {
    if (user?.role === 'EXAM_CONTROLLER') {
      router.push('/admin/dashboard');
    }
  }, [user, router]);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);

  const [editingCourse, setEditingCourse] = useState(null);
  const [updating, setUpdating] = useState(false);

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [courseToDelete, setCourseToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [selectedCourseIds, setSelectedCourseIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    code: '',
    duration: '6 Months',
    ...getInitialPricingFields(null, '1999'),
    description: '',
    features: '',
    status: 'ACTIVE',
    scope: 'GLOBAL',
    branchId: '',
  });

  const loadCourses = async () => {
    setLoading(true);
    try {
      const res = await api.get('/courses');
      if (res.success && res.data) {
        setCourses(res.data);
      }
    } catch (err) {
      console.error('Failed to load courses:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  // Fetch branches for Super Admin to allow branch course assignment
  useEffect(() => {
    if (isSuperAdmin) {
      api.get('/branches?limit=500').then((res) => {
        if (res?.success && res.data) {
          const branchItems = Array.isArray(res.data)
            ? res.data
            : (res.data?.items || res.data?.branches || []);
          setBranches(branchItems);
        }
      }).catch((err) => {
        console.error('Failed to load branches:', err);
      });
    }
  }, [isSuperAdmin]);

  // Permission checkers: Only Super Admin can delete any course; Branch Admin can delete only branch-assigned courses
  const canDeleteCourse = (course) => {
    if (isSuperAdmin) return true;
    if (isBranchAdmin) {
      return Boolean(course.branchId && course.branchId === user?.branchId && course.scope === 'BRANCH');
    }
    return false;
  };

  const canEditCourse = (course) => {
    if (isSuperAdmin) return true;
    if (isBranchAdmin) {
      return Boolean(course.branchId && course.branchId === user?.branchId && course.scope === 'BRANCH');
    }
    return false;
  };

  const handleOpenCreate = () => {
    setForm({
      name: '',
      code: '',
      classLevel: '',
      duration: '6 Months',
      ...getInitialPricingFields(null, '1999'),
      description: '',
      features: '',
      status: 'ACTIVE',
      scope: isBranchAdmin ? 'BRANCH' : 'GLOBAL',
      branchId: isBranchAdmin ? (user?.branchId ? String(user.branchId) : '') : '',
    });
    setShowCreateModal(true);
  };

  const handleCreateCourse = async (e) => {
    e.preventDefault();
    const pricingCheck = buildPricingPayload(form);
    if (pricingCheck.error) {
      notify(pricingCheck.error);
      return;
    }
    setCreating(true);

    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        classLevel: form.classLevel ? form.classLevel.trim() : null,
        duration: form.duration,
        ...pricingCheck.payload,
        description: form.description,
        features: form.features,
        status: form.status,
        scope: isBranchAdmin ? 'BRANCH' : (form.scope || 'GLOBAL'),
        branchId: isBranchAdmin
          ? user?.branchId
          : (form.scope === 'BRANCH' && form.branchId ? parseInt(form.branchId, 10) : null),
      };

      const res = await api.post('/courses', payload);
      if (res.success) {
        setShowCreateModal(false);
        setForm({
          name: '',
          code: '',
          classLevel: '',
          duration: '6 Months',
          ...getInitialPricingFields(null, '1999'),
          description: '',
          features: '',
          status: 'ACTIVE',
          scope: 'GLOBAL',
          branchId: '',
        });
        await loadCourses();
      }
    } catch (err) {
      notify(err.message || 'Failed to create course.');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (course) => {
    if (!canEditCourse(course)) {
      notify(isBranchAdmin ? 'Access denied. Branch Admins can only edit courses assigned to their branch.' : 'Access denied.');
      return;
    }

    setEditingCourse({
      id: course.id,
      name: course.name,
      code: course.code,
      classLevel: course.classLevel || '',
      duration: course.duration || '6 Months',
      ...getInitialPricingFields(course, '0'),
      description: course.description || '',
      features: formatFeatureLinesForInput(course.features),
      status: course.status || 'ACTIVE',
      scope: course.scope || 'GLOBAL',
      branchId: course.branchId ? String(course.branchId) : '',
    });
  };

  const handleUpdateCourse = async (e) => {
    e.preventDefault();
    if (!editingCourse) return;
    const pricingCheck = buildPricingPayload(editingCourse);
    if (pricingCheck.error) {
      notify(pricingCheck.error);
      return;
    }
    setUpdating(true);

    try {
      const payload = {
        name: editingCourse.name.trim(),
        code: editingCourse.code.trim().toUpperCase(),
        classLevel: editingCourse.classLevel ? editingCourse.classLevel.trim() : null,
        duration: editingCourse.duration,
        ...pricingCheck.payload,
        description: editingCourse.description,
        features: editingCourse.features,
        status: editingCourse.status,
        ...(isSuperAdmin ? {
          scope: editingCourse.scope,
          branchId: editingCourse.scope === 'BRANCH' && editingCourse.branchId ? parseInt(editingCourse.branchId, 10) : null,
        } : {}),
      };

      const res = await api.put(`/courses/${editingCourse.id}`, payload);
      if (res.success) {
        setEditingCourse(null);
        await loadCourses();
      }
    } catch (err) {
      notify(err.message || 'Failed to update course.');
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteCourseClick = (course) => {
    if (!canDeleteCourse(course)) {
      notify(isBranchAdmin ? 'Access denied. You can only delete courses belonging to your branch.' : 'Access denied. Only authorized administrators can delete courses.');
      return;
    }
    setCourseToDelete(course);
    setDeleteModalOpen(true);
  };

  const handleConfirmDeleteCourse = async ({ timeOption, scheduledAt, reason }) => {
    if (!courseToDelete) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete(`/courses/${courseToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res.success) {
        setSelectedCourseIds((prev) => prev.filter((id) => id !== courseToDelete.id));
        setDeleteModalOpen(false);
        setCourseToDelete(null);
        await loadCourses();
      } else {
        notify(res.message || 'Failed to delete course.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete course.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleConfirmBulkDeleteCourses = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedCourseIds.length === 0) return;
    setDeleteLoading(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'courses',
        ids: selectedCourseIds,
        timeOption,
        scheduledAt,
        reason,
      });
      setBulkDeleteOpen(false);
      setSelectedCourseIds([]);
      await loadCourses();
      if (res?.message) notify(res.message);
    } catch (err) {
      notify(err.message || 'Failed to delete selected courses.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const filteredCourses = courses.filter((c) => {
    const q = debouncedSearchQuery.toLowerCase();
    const matchesSearch = (
      c.name?.toLowerCase().includes(q) ||
      c.code?.toLowerCase().includes(q) ||
      c.description?.toLowerCase().includes(q)
    );
    const matchesBranch = !selectedBranchFilter || (
      selectedBranchFilter === 'GLOBAL'
        ? c.scope === 'GLOBAL'
        : (
            (c.scope === 'BRANCH' && String(c.branchId) === selectedBranchFilter) ||
            (c.scope === 'GLOBAL' &&
              Array.isArray(c.branchGlobalCourses) &&
              c.branchGlobalCourses.some((bg) => String(bg.branchId) === selectedBranchFilter))
          )
    );
    return matchesSearch && matchesBranch;
  });

  const courseTotalPages = Math.max(1, Math.ceil(filteredCourses.length / COURSES_PER_PAGE));
  const safeCoursePage = Math.min(coursePage, courseTotalPages);
  const paginatedCourses = filteredCourses.slice(
    (safeCoursePage - 1) * COURSES_PER_PAGE,
    safeCoursePage * COURSES_PER_PAGE
  );

  useEffect(() => {
    setCoursePage(1);
  }, [debouncedSearchQuery, selectedBranchFilter]);

  if (user?.role === 'EXAM_CONTROLLER') {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-gray-200 space-y-3">
        <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">Access Restricted</h2>
        <p className="text-xs text-gray-500 max-w-md mx-auto">
          Course curriculum and pricing administration are managed exclusively by institutional administrators. Redirecting to your examination dashboard...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-emerald-700" />
            {isBranchAdmin ? 'Branch Courses & Academic Programs' : 'Course & Academic Programs'}
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {isBranchAdmin
              ? `Manage curriculum programs for ${user?.branch?.name || 'your assigned branch'}. Super Admin can manage all global and branch programs.`
              : 'Add, update, or remove academic diploma programs. Changes appear live on the platform.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(isSuperAdmin || isBranchAdmin) && (
            <Link href="/admin/batches">
              <Button
                variant="outline"
                size="sm"
                className="flex items-center gap-1.5 border-gray-300 text-gray-800 hover:bg-gray-50"
              >
                <Clock className="w-4 h-4 text-emerald-700" />
                Batches &amp; Timings
              </Button>
            </Link>
          )}
          {(isSuperAdmin || isBranchAdmin) && (
            <Button
              variant="outline"
              size="sm"
              data-testid="open-branch-global-courses-btn"
              onClick={() => setGlobalCoursesModalOpen(true)}
              className="flex items-center gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
            >
              <Building2 className="w-4 h-4 text-emerald-700" />
              {isSuperAdmin ? 'Assign Global Courses to Branch' : 'Select Global Courses'}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setBulkUploadOpen(true)} className="flex items-center gap-1.5">
            <UploadCloud className="w-4 h-4 text-emerald-700" />
            Bulk Upload (Excel / CSV)
          </Button>
          <Button size="sm" onClick={handleOpenCreate} className="flex items-center gap-1.5">
            <Plus className="w-4 h-4" />
            Add New Program
          </Button>
        </div>
      </div>

      {/* Search & Statistics Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-xl border border-gray-200">
        <div className="flex flex-col sm:flex-row items-center gap-2.5 w-full sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search programs by name or code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          {isSuperAdmin && branches.length > 0 && (
            <select
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="w-full sm:w-auto py-1.5 px-3 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white text-gray-700 font-medium"
            >
              <option value="">All Programs & Branches</option>
              <option value="GLOBAL">Global Programs Only</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  Branch: {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="text-xs text-gray-500 font-medium self-end sm:self-auto">
          Total Programs: <span className="font-bold text-gray-900">{filteredCourses.length}</span> | Active: <span className="font-bold text-emerald-700">{filteredCourses.filter(c => c.status === 'ACTIVE').length}</span>
        </div>
      </div>

      {/* Courses Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-xl p-6 border border-gray-200 animate-pulse space-y-4">
              <div className="h-5 w-20 bg-gray-200 rounded"></div>
              <div className="h-6 w-3/4 bg-gray-200 rounded"></div>
              <div className="h-16 bg-gray-100 rounded"></div>
            </div>
          ))}
        </div>
      ) : filteredCourses.length === 0 ? (
        <Card className="p-12 text-center bg-white border-dashed border-gray-300">
          <BookOpen className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-gray-900">No Academic Programs Found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
            {searchQuery ? 'No courses match your search criteria.' : 'No courses have been added yet. Click "Add New Program" to create your first curriculum.'}
          </p>
          <div className="mt-4">
            <Button size="sm" onClick={handleOpenCreate}>
              <Plus className="w-4 h-4 mr-1" />
              Add First Course
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {(() => {
            const deletableIds = filteredCourses.filter(canDeleteCourse).map((c) => c.id);
            const allSelected = deletableIds.length > 0 && deletableIds.every((id) => selectedCourseIds.includes(id));
            return (
              <BulkActionBar
                totalCount={deletableIds.length}
                selectedCount={selectedCourseIds.length}
                allSelected={allSelected}
                onToggleSelectAll={() => setSelectedCourseIds((prev) => toggleAllInList(prev, deletableIds))}
                onClearSelection={() => setSelectedCourseIds([])}
                onDeleteSelected={() => setBulkDeleteOpen(true)}
                itemLabel="courses"
                loading={deleteLoading}
              />
            );
          })()}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {paginatedCourses.map((c) => {
            const userCanDelete = canDeleteCourse(c);
            const userCanEdit = canEditCourse(c);
            const isChecked = selectedCourseIds.includes(c.id);

            return (
              <Card key={c.id} className={`p-6 border bg-white flex flex-col justify-between shadow-xs transition-all ${isChecked ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-gray-200'}`}>
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {userCanDelete && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => setSelectedCourseIds((prev) => toggleIdInList(prev, c.id))}
                          className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                          aria-label={`Select ${c.name}`}
                        />
                      )}
                      <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
                        {c.code}
                      </span>
                      <Badge variant={c.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                        {c.scope || 'GLOBAL'}
                      </Badge>
                      {c.classLevel && (
                        <span className="text-[10px] text-emerald-800 font-bold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          Class: {c.classLevel}
                        </span>
                      )}
                      {c.branch && (
                        <span className="text-[10px] text-gray-500 font-semibold bg-gray-100 px-1.5 py-0.5 rounded">
                          {c.branch.name}
                        </span>
                      )}
                      {isSuperAdmin && c.scope === 'GLOBAL' && Array.isArray(c.branchGlobalCourses) && (
                        <span className="text-[10px] text-purple-700 font-semibold bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded">
                          {c.branchGlobalCourses.length} Branch{c.branchGlobalCourses.length === 1 ? '' : 'es'} Conducting
                        </span>
                      )}
                      {isBranchAdmin && c.scope === 'GLOBAL' && (
                        <span className="text-[10px] text-emerald-800 font-semibold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          Enabled Global Course
                        </span>
                      )}
                    </div>
                    <Badge variant={c.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm">
                      {c.status}
                    </Badge>
                  </div>

                  <h3 className="text-base font-bold text-gray-900 leading-snug mb-2">{c.name}</h3>
                  <p className="text-xs text-gray-500 line-clamp-3 mb-4 leading-relaxed">{c.description}</p>

                  {c.features && (
                    <CourseHighlightsPanel
                      features={c.features}
                      title="Course Highlights"
                      maxItems={4}
                      className="mb-4"
                    />
                  )}

                  <div className="p-3 bg-gray-50 rounded-lg text-xs space-y-1.5 border border-gray-100 mb-4">
                    <div className="flex justify-between">
                      <span className="text-gray-400">Duration:</span>
                      <span className="font-semibold text-gray-800">{c.duration || '6 Months'}</span>
                    </div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-gray-400">Course Fee:</span>
                      <PriceDisplay
                        item={c}
                        size="sm"
                        align="right"
                        priceClassName="text-emerald-800"
                      />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gray-400">Enrolled Students:</span>
                      <span className="font-semibold text-gray-800">{c._count?.students || 0}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-200/70">
                      <span className="text-gray-400">Batches &amp; Timings:</span>
                      <span className="font-semibold text-emerald-800">
                        {Array.isArray(c.batches) && c.batches.length > 0
                          ? `${c.batches.length} Active`
                          : 'None configured'}
                      </span>
                    </div>
                    {Array.isArray(c.batches) && c.batches.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {c.batches.slice(0, 2).map((b) => (
                          <span
                            key={b.id}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-semibold text-emerald-900"
                          >
                            <Clock className="w-2.5 h-2.5 text-emerald-700" />
                            {b.name}{b.schedule ? ` (${b.schedule})` : ''}
                          </span>
                        ))}
                        {c.batches.length > 2 && (
                          <Link href={`/admin/batches?courseId=${c.id}`} className="text-[10px] font-bold text-emerald-700 hover:underline px-1">
                            +{c.batches.length - 2} more
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-gray-500">{c.subjects?.length || 0} Subjects</span>
                    {(isSuperAdmin || isBranchAdmin) && (
                      <button
                        type="button"
                        onClick={() => setBatchModalCourse(c)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold hover:bg-emerald-100 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        Batch Time
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {userCanEdit ? (
                      <button
                        onClick={() => handleOpenEdit(c)}
                        className="p-1.5 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded transition-colors"
                        title="Edit Course"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <span
                        className="p-1.5 text-gray-300 cursor-not-allowed"
                        title={isBranchAdmin ? "Only branch-assigned courses can be edited by Branch Admin" : "Editing restricted"}
                      >
                        <Edit2 className="w-4 h-4" />
                      </span>
                    )}

                    {userCanDelete ? (
                      <button
                        onClick={() => handleDeleteCourseClick(c)}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="Delete Course"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    ) : (
                      <span
                        className="p-1.5 text-gray-300 cursor-not-allowed"
                        title={isBranchAdmin ? "Only branch-assigned courses can be deleted by Branch Admin" : "Super Admin only"}
                      >
                        <Trash2 className="w-4 h-4" />
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
          </div>

          {courseTotalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-3 bg-white rounded-xl border border-gray-200 text-xs">
              <span className="text-gray-600">
                Page <strong className="text-gray-900">{safeCoursePage}</strong> of{' '}
                <strong className="text-gray-900">{courseTotalPages}</strong> ({filteredCourses.length} courses)
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safeCoursePage <= 1}
                  onClick={() => setCoursePage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                  Prev
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={safeCoursePage >= courseTotalPages}
                  onClick={() => setCoursePage((p) => Math.min(courseTotalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Course Modal */}
      {showCreateModal && (
        <Modal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          title="Create New Academic Program"
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleCreateCourse} className="space-y-4 text-xs">
            <Input
              label="Course / Program Name"
              required
              placeholder="e.g. Full Stack Web Development"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Course Code"
                required
                placeholder="e.g. FSWD-2026"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
              <Input
                label="Duration"
                placeholder="e.g. 6 Months"
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Target Enrolled Class"
                placeholder="e.g. Class 10, Class 11 Arts, or ALL"
                value={form.classLevel}
                onChange={(e) => setForm({ ...form, classLevel: e.target.value })}
                helperText="Course is displayed when student selects this class."
              />
              <div>
                <label className="block text-gray-700 font-bold mb-1">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                >
                  <option value="ACTIVE">ACTIVE (Published)</option>
                  <option value="INACTIVE">INACTIVE (Hidden)</option>
                </select>
              </div>
            </div>

            <PricingFieldsGroup
              values={form}
              onChange={setForm}
              priceLabel="Standard Course Fee (₹ INR)"
            />

            {/* Scope & Branch Configuration */}
            {isSuperAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Scope</label>
                  <select
                    value={form.scope}
                    onChange={(e) => setForm({ ...form, scope: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value="GLOBAL">GLOBAL (Available to All Branches)</option>
                    <option value="BRANCH">BRANCH (Specific Branch Only)</option>
                  </select>
                </div>
                {form.scope === 'BRANCH' && (
                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Assign to Branch</label>
                    <select
                      value={form.branchId}
                      onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                      required={form.scope === 'BRANCH'}
                      className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                    >
                      <option value="" disabled>Select Branch...</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.branchCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {isBranchAdmin && (
              <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <Building2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>
                  This program will be automatically assigned to your branch: <strong>{user?.branch?.name || 'Assigned Branch'}</strong>.
                </span>
              </div>
            )}

            <div>
              <label className="block text-gray-700 font-bold mb-1">Course Description:</label>
              <textarea
                rows={3}
                placeholder="Brief summary of learning objectives, curriculum, and career targets..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Course Highlights (One per line)
              </label>
              <textarea
                rows={4}
                placeholder={'Class 11 & 12 Focus: Complete syllabus coverage.\nFundamentals First: Strong basics for faster understanding.\nLive Classes: Interactive, real-time learning with doubt clearing.'}
                value={form.features || ''}
                onChange={(e) => setForm({ ...form, features: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono focus:ring-1 focus:ring-emerald-600"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Each line appears inside the Course Highlights panel on the frontend to show why students should join this course.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setShowCreateModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={creating}>
                Create Program
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Course Modal */}
      {editingCourse && (
        <Modal
          isOpen={Boolean(editingCourse)}
          onClose={() => setEditingCourse(null)}
          title={`Edit Course: ${editingCourse.name}`}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleUpdateCourse} className="space-y-4 text-xs">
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
                label="Target Enrolled Class"
                placeholder="e.g. Class 10, Class 11 Arts, or ALL"
                value={editingCourse.classLevel}
                onChange={(e) => setEditingCourse({ ...editingCourse, classLevel: e.target.value })}
                helperText="Course is displayed when student selects this class."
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

            <PricingFieldsGroup
              values={editingCourse}
              onChange={setEditingCourse}
              priceLabel="Course Fee (₹ INR)"
            />

            {/* Scope & Branch Configuration for Super Admin in Edit */}
            {isSuperAdmin && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 p-3 rounded-lg border border-gray-200">
                <div>
                  <label className="block text-gray-700 font-bold mb-1">Scope</label>
                  <select
                    value={editingCourse.scope}
                    onChange={(e) => setEditingCourse({ ...editingCourse, scope: e.target.value })}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value="GLOBAL">GLOBAL (Available to All Branches)</option>
                    <option value="BRANCH">BRANCH (Specific Branch Only)</option>
                  </select>
                </div>
                {editingCourse.scope === 'BRANCH' && (
                  <div>
                    <label className="block text-gray-700 font-bold mb-1">Assign to Branch</label>
                    <select
                      value={editingCourse.branchId}
                      onChange={(e) => setEditingCourse({ ...editingCourse, branchId: e.target.value })}
                      required={editingCourse.scope === 'BRANCH'}
                      className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                    >
                      <option value="" disabled>Select Branch...</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.branchCode})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block text-gray-700 font-bold mb-1">Course Description:</label>
              <textarea
                rows={3}
                value={editingCourse.description}
                onChange={(e) => setEditingCourse({ ...editingCourse, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Course Highlights (One per line)
              </label>
              <textarea
                rows={4}
                placeholder={'Class 11 & 12 Focus: Complete syllabus coverage.\nFundamentals First: Strong basics for faster understanding.\nLive Classes: Interactive, real-time learning with doubt clearing.'}
                value={editingCourse.features || ''}
                onChange={(e) => setEditingCourse({ ...editingCourse, features: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-base md:text-xs font-mono focus:ring-1 focus:ring-emerald-600"
              />
              <p className="text-[10px] text-gray-400 mt-1">
                Each line appears inside the Course Highlights panel on the frontend.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setEditingCourse(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={updating}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* COURSE DELETION MODAL WITH TIME OPTION */}
      {deleteModalOpen && courseToDelete && (
        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          onClose={() => {
            setDeleteModalOpen(false);
            setCourseToDelete(null);
          }}
          onConfirm={handleConfirmDeleteCourse}
          title="Delete Course Program"
          itemName={`${courseToDelete.name} (${courseToDelete.code})`}
          itemType="course"
          warningText="Deleting this course unbinds enrolled students, exams, and curriculum modules according to institutional retention rules."
          loading={deleteLoading}
        />
      )}

      <DeleteConfirmModal
        isOpen={bulkDeleteOpen}
        onClose={() => !deleteLoading && setBulkDeleteOpen(false)}
        onConfirm={handleConfirmBulkDeleteCourses}
        title="Delete Multiple Course Programs"
        itemName={`${selectedCourseIds.length} selected course(s)`}
        itemType="courses"
        warningText="Deleting selected courses will unbind enrolled students, exams, and curriculum modules according to institutional retention rules."
        loading={deleteLoading}
      />

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType="courses"
        title="Bulk Upload Courses (Excel / CSV)"
        existingCount={courses.length}
        itemLabel="courses"
        contextOptions={{ branches }}
        onSuccess={loadCourses}
      />

      <BranchGlobalCourseSelectorModal
        isOpen={globalCoursesModalOpen}
        onClose={() => setGlobalCoursesModalOpen(false)}
        branchId={
          isSuperAdmin
            ? selectedBranchFilter && selectedBranchFilter !== 'GLOBAL'
              ? selectedBranchFilter
              : branches[0]?.id
            : 'current'
        }
        branches={branches}
        isSuperAdmin={isSuperAdmin}
        allowBranchSwitch={isSuperAdmin}
        onSaved={loadCourses}
      />

      <BatchManagerModal
        isOpen={Boolean(batchModalCourse)}
        onClose={() => setBatchModalCourse(null)}
        branches={branches}
        courses={courses}
        user={user}
        defaultBranchId={
          isSuperAdmin
            ? batchModalCourse?.branchId
              ? String(batchModalCourse.branchId)
              : selectedBranchFilter && selectedBranchFilter !== 'GLOBAL'
              ? selectedBranchFilter
              : ''
            : String(user?.branchId || '')
        }
        defaultCourseId={batchModalCourse?.id ? String(batchModalCourse.id) : ''}
        onSaved={loadCourses}
      />
    </div>
  );
}
