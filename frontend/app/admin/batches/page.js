// ============================================================
// LSC ExamHub - Branch-Scoped Batch & Class Timing Management
// Create, edit, schedule class timings, and delete batches per branch
// ============================================================

'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Clock,
  Plus,
  Search,
  Building2,
  BookOpen,
  Edit2,
  Trash2,
  Users,
  Calendar,
  UserCheck,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import api from '../../../lib/api';
import notify from '../../../lib/notify';
import { useAuth } from '../../../context/AuthContext';
import useDebounce from '../../../lib/useDebounce';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import BatchManagerModal from '../../../components/admin/BatchManagerModal';

function AdminBatchesInner() {
  const { user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const isSuperOrAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';
  const canManage = isSuperOrAdmin || isBranchAdmin;

  const [batches, setBatches] = useState([]);
  const [courses, setCourses] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);

  const [branchFilter, setBranchFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState(() => searchParams.get('courseId') || 'ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const debouncedSearch = useDebounce(searchTerm, 220);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (user?.role && !['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER', 'BRANCH_STAFF'].includes(user.role)) {
      router.push('/admin/dashboard');
    }
  }, [user?.role, router]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (isSuperOrAdmin && branchFilter !== 'ALL') {
        params.set('branchId', branchFilter);
      }
      if (courseFilter && courseFilter !== 'ALL') {
        params.set('courseId', courseFilter);
      }
      if (statusFilter !== 'ALL') {
        params.set('status', statusFilter);
      }
      if (debouncedSearch.trim()) {
        params.set('search', debouncedSearch.trim());
      }

      const [batchRes, courseRes, branchRes] = await Promise.all([
        api.get(`/courses/batches?${params.toString()}`, {}, { bypassCache: true }),
        api.get('/courses', {}, { bypassCache: true }),
        isSuperOrAdmin ? api.get('/branches?limit=200', {}, { bypassCache: true }) : Promise.resolve(null),
      ]);

      if (batchRes?.success && Array.isArray(batchRes.data)) {
        setBatches(batchRes.data);
      }
      if (courseRes?.success && Array.isArray(courseRes.data)) {
        setCourses(courseRes.data);
      }
      if (branchRes?.success) {
        const bList = Array.isArray(branchRes.data) ? branchRes.data : branchRes.data?.branches || [];
        setBranches(bList);
      }
    } catch (err) {
      notify(err?.message || 'Failed to load batches.');
    } finally {
      setLoading(false);
    }
  }, [isSuperOrAdmin, branchFilter, courseFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stats = useMemo(() => {
    const active = batches.filter((b) => b.status === 'ACTIVE').length;
    const totalStudents = batches.reduce(
      (sum, b) => sum + Math.max(b._count?.students || 0, b._count?.enrollments || 0),
      0
    );
    return { total: batches.length, active, totalStudents };
  }, [batches]);

  const handleToggleStatus = async (batch) => {
    const nextStatus = batch.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      const res = await api.put(`/courses/batches/${batch.id}`, { status: nextStatus });
      if (res?.success) {
        notify(`Batch "${batch.name}" marked ${nextStatus}.`);
        loadData();
      }
    } catch (err) {
      notify(err?.message || 'Unable to update batch status.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/courses/batches/${deleteTarget.id}`);
      if (res?.success) {
        notify(res.message || 'Batch deleted.');
        setDeleteTarget(null);
        loadData();
      }
    } catch (err) {
      notify(err?.message || 'Failed to delete batch.');
    } finally {
      setDeleting(false);
    }
  };

  if (user?.role === 'EXAM_CONTROLLER') {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-gray-200 space-y-3">
        <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">Access Restricted</h2>
        <p className="text-xs text-gray-500">Batch and timing administration is restricted to branch and institutional administrators.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Clock className="w-6 h-6 text-emerald-700" />
            <span>{isBranchAdmin ? 'Branch Batches & Class Timings' : 'Course Batches & Class Timings'}</span>
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            {isBranchAdmin
              ? `Create and schedule class batches with custom days & timings exclusively for ${user?.branch?.name || 'your branch'}.`
              : 'Configure branch-specific class timings, days of week, and student enrollment batches.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={isBranchAdmin ? '/branch-admin/courses' : '/admin/courses'}>
            <Button variant="outline" size="sm" className="flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-emerald-700" />
              <span>Courses</span>
            </Button>
          </Link>
          {canManage && (
            <Button
              size="sm"
              data-testid="create-batch-btn"
              onClick={() => {
                setEditingBatch(null);
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Create Batch &amp; Time</span>
            </Button>
          )}
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <Card className="p-3.5 sm:p-4 bg-white border-gray-200">
          <span className="text-[10px] font-bold uppercase text-gray-400 block">Total Batches</span>
          <p className="text-xl sm:text-2xl font-extrabold text-gray-900 mt-1">{stats.total}</p>
        </Card>
        <Card className="p-3.5 sm:p-4 bg-white border-gray-200">
          <span className="text-[10px] font-bold uppercase text-gray-400 block">Active Timings</span>
          <p className="text-xl sm:text-2xl font-extrabold text-emerald-700 mt-1">{stats.active}</p>
        </Card>
        <Card className="p-3.5 sm:p-4 bg-white border-gray-200">
          <span className="text-[10px] font-bold uppercase text-gray-400 block">Assigned Students</span>
          <p className="text-xl sm:text-2xl font-extrabold text-indigo-700 mt-1">{stats.totalStudents}</p>
        </Card>
      </div>

      {/* Filters */}
      <Card className="p-3.5 bg-white border-gray-200">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search batch name, code, time..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 min-h-[42px] md:min-h-[36px] text-base md:text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          {isSuperOrAdmin && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter batches by branch"
              className="w-full px-3 py-2 min-h-[42px] md:min-h-[36px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
            >
              <option value="ALL">All Branches</option>
              <option value="GLOBAL">Global Fallback Batches</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
          )}

          <select
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filter batches by course"
            className="w-full px-3 py-2 min-h-[42px] md:min-h-[36px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
          >
            <option value="ALL">All Courses</option>
            {courses.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name} ({c.code})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter batches by status"
            className="w-full px-3 py-2 min-h-[42px] md:min-h-[36px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-1 focus:ring-emerald-600"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Only</option>
            <option value="INACTIVE">Inactive Only</option>
          </select>
        </div>
      </Card>

      {/* Batches Mobile Cards + Desktop Table */}
      <Card className="p-0 border-gray-200 bg-white overflow-hidden">
        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
          {loading ? (
            <div className="p-8 text-center text-xs text-gray-500">Loading branch batches...</div>
          ) : batches.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-xs text-gray-500">
              <Layers className="w-8 h-8 text-gray-300 mx-auto" />
              <p className="font-bold text-gray-800">No Batches Found</p>
              <p>Create a batch to set class days &amp; timings for this branch.</p>
            </div>
          ) : (
            batches.map((b) => (
              <div key={b.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        {b.code}
                      </span>
                      {b.branch ? (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200">
                          {b.branch.name}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-100 text-gray-700">
                          Global
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-sm text-gray-900 mt-1 truncate">{b.name}</p>
                    <p className="text-xs text-gray-600 truncate">{b.course?.name || `Course #${b.courseId}`}</p>
                  </div>
                  <Badge variant={b.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm">
                    {b.status}
                  </Badge>
                </div>

                <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-2.5 text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                    <Clock className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
                    <span>{b.schedule || 'Timing not set'}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-gray-600">
                    <span>{b.instructor ? `Instructor: ${b.instructor}` : 'General Faculty'}</span>
                    <span className="font-semibold">{Math.max(b._count?.students || 0, b._count?.enrollments || 0)} Students</span>
                  </div>
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingBatch(b);
                        setModalOpen(true);
                      }}
                      className="flex-1 justify-center"
                    >
                      <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit Time
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleToggleStatus(b)}
                    >
                      {b.status === 'ACTIVE' ? (
                        <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                      ) : (
                        <PlayCircle className="w-3.5 h-3.5 text-emerald-700" />
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setDeleteTarget(b)}
                      className="text-red-600 border-red-200 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">Batch &amp; Code</th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">Branch</th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">Course &amp; Class</th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">Class Days &amp; Timing</th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">Instructor &amp; Count</th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">Status</th>
                {canManage && (
                  <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                )}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="px-5 py-10 text-center text-gray-500">
                    Loading branch batches &amp; schedules...
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="px-5 py-10 text-center text-gray-500">
                    No batches created yet. Click <strong>Create Batch &amp; Time</strong> to configure batch timings for a branch.
                  </td>
                </tr>
              ) : (
                batches.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-bold text-gray-900">{b.name}</p>
                      <code className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded inline-block mt-0.5">
                        {b.code}
                      </code>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {b.branch ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 font-semibold text-[11px]">
                          <Building2 className="w-3 h-3" />
                          {b.branch.name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-semibold text-[11px]">
                          Global Fallback
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-semibold text-gray-900">{b.course?.name || `Course #${b.courseId}`}</p>
                      <p className="text-[11px] text-gray-500">
                        {b.course?.code} {b.classLevel ? `• ${b.classLevel}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-[11px]">
                        <Clock className="w-3.5 h-3.5 text-emerald-700" />
                        <span>{b.schedule || 'Regular Timing'}</span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-gray-800">{b.instructor || '—'}</p>
                      <p className="text-[11px] text-gray-500 flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        <span>{Math.max(b._count?.students || 0, b._count?.enrollments || 0)} Students</span>
                      </p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge variant={b.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm">
                        {b.status}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3.5 whitespace-nowrap text-right space-x-1.5">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            setEditingBatch(b);
                            setModalOpen(true);
                          }}
                        >
                          <Edit2 className="w-3.5 h-3.5 mr-1" /> Edit
                        </Button>
                        <Button size="xs" variant="outline" onClick={() => handleToggleStatus(b)}>
                          {b.status === 'ACTIVE' ? (
                            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                          ) : (
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-700" />
                          )}
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => setDeleteTarget(b)}
                          className="text-red-600 border-red-200 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <BatchManagerModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        editingBatch={editingBatch}
        branches={branches}
        courses={courses}
        user={user}
        defaultBranchId={branchFilter !== 'ALL' && branchFilter !== 'GLOBAL' ? branchFilter : ''}
        defaultCourseId={courseFilter !== 'ALL' ? courseFilter : ''}
        onSaved={loadData}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Batch & Class Timing"
        message={
          deleteTarget
            ? `Are you sure you want to delete batch "${deleteTarget.name}" (${deleteTarget.code})? Assigned students will remain enrolled in their course with batch unassigned.`
            : ''
        }
        confirmLabel="Delete Batch"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}

export default function AdminBatchesPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-gray-500">Loading Batches &amp; Class Timings...</div>}>
      <AdminBatchesInner />
    </Suspense>
  );
}
