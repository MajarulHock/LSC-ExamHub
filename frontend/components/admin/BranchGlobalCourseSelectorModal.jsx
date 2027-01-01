// ============================================================
// LSC ExamHub - Branch Global Course Selector & Control Modal
// Shared modal for Super Admin (specify courses & permissions per branch)
// and Branch Admin (self-select provided Global courses when allowed).
// ============================================================

'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import notify from '../../lib/notify';
import api from '../../lib/api';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import PriceDisplay from '../ui/PriceDisplay';
import {
  Globe,
  Building2,
  CheckCircle2,
  Lock,
  Unlock,
  Search,
  Clock,
  GraduationCap,
  ShieldCheck,
  Loader2,
  BookOpen,
} from 'lucide-react';

export default function BranchGlobalCourseSelectorModal({
  isOpen,
  onClose,
  branchId: initialBranchId = null,
  branches = [],
  isSuperAdmin = false,
  allowBranchSwitch = false,
  onSaved,
}) {
  const [selectedBranchId, setSelectedBranchId] = useState(
    initialBranchId ? String(initialBranchId) : 'current'
  );
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');

  const [branchInfo, setBranchInfo] = useState(null);
  const [globalCourses, setGlobalCourses] = useState([]);
  const [branchOwnCourses, setBranchOwnCourses] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [restrictGlobalCourses, setRestrictGlobalCourses] = useState(true);
  const [allowGlobalCourseSelection, setAllowGlobalCourseSelection] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    if (initialBranchId) {
      setSelectedBranchId(String(initialBranchId));
    } else if (isSuperAdmin && branches.length > 0) {
      setSelectedBranchId(String(branches[0].id));
    } else {
      setSelectedBranchId('current');
    }
    setSearch('');
  }, [isOpen, initialBranchId, isSuperAdmin, branches]);

  const loadCatalog = useCallback(async (targetId) => {
    if (!targetId) return;
    setLoading(true);
    try {
      const endpoint = targetId === 'current' ? '/branches/current/global-courses' : `/branches/${targetId}/global-courses`;
      const res = await api.get(endpoint);
      if (res?.success && res.data) {
        setBranchInfo(res.data.branch || null);
        setGlobalCourses(Array.isArray(res.data.globalCourses) ? res.data.globalCourses : []);
        setBranchOwnCourses(Array.isArray(res.data.branchOwnCourses) ? res.data.branchOwnCourses : []);
        setSelectedIds(Array.isArray(res.data.assignedCourseIds) ? res.data.assignedCourseIds : []);
        setRestrictGlobalCourses(res.data.branch?.restrictGlobalCourses !== false);
        setAllowGlobalCourseSelection(Boolean(res.data.branch?.allowGlobalCourseSelection));
      }
    } catch (err) {
      notify(err.message || 'Failed to load branch global course settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && selectedBranchId) {
      loadCatalog(selectedBranchId);
    }
  }, [isOpen, selectedBranchId, loadCatalog]);

  const filteredGlobalCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return globalCourses;
    return globalCourses.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.code?.toLowerCase().includes(q) ||
        c.classLevel?.toLowerCase().includes(q)
    );
  }, [globalCourses, search]);

  const canModifyCourseList = isSuperAdmin || allowGlobalCourseSelection;

  const toggleCourse = (courseId) => {
    if (!canModifyCourseList) return;
    setSelectedIds((prev) =>
      prev.includes(courseId) ? prev.filter((id) => id !== courseId) : [...prev, courseId]
    );
  };

  const handleSave = async () => {
    if (!selectedBranchId) return;
    setSaving(true);
    try {
      const endpoint =
        selectedBranchId === 'current'
          ? '/branches/current/global-courses'
          : `/branches/${selectedBranchId}/global-courses`;
      const payload = {
        courseIds: selectedIds,
        ...(isSuperAdmin
          ? {
              restrictGlobalCourses,
              allowGlobalCourseSelection,
            }
          : {}),
      };
      const res = await api.put(endpoint, payload);
      if (res?.success) {
        notify(
          `Saved ${selectedIds.length} global course${selectedIds.length === 1 ? '' : 's'} for ${
            res.data?.branch?.name || branchInfo?.name || 'branch'
          }.`,
          'success'
        );
        onSaved?.(res.data);
        onClose?.();
      } else {
        notify(res?.message || 'Unable to save global course configuration.');
      }
    } catch (err) {
      notify(err.message || 'Failed to save global course configuration.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        isSuperAdmin
          ? 'Manage Branch Global Courses & Permissions'
          : 'Select Global Courses Offered by Branch'
      }
      subtitle={
        branchInfo
          ? `${branchInfo.name} (${branchInfo.branchCode}) • ${branchOwnCourses.length} Branch Course${
              branchOwnCourses.length === 1 ? '' : 's'
            } • ${selectedIds.length} Selected Global Course${selectedIds.length === 1 ? '' : 's'}`
          : 'Configure which global courses this branch conducts for admission and enrollment'
      }
      size="lg"
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-gray-500 font-medium">
            {restrictGlobalCourses ? (
              <span>
                Branch conducts <strong className="text-emerald-800">{selectedIds.length}</strong>{' '}
                selected global course{selectedIds.length === 1 ? '' : 's'} +{' '}
                <strong className="text-gray-900">{branchOwnCourses.length}</strong> own branch course
                {branchOwnCourses.length === 1 ? '' : 's'}.
              </span>
            ) : (
              <span>
                Branch currently conducts <strong className="text-emerald-800">all active global courses</strong> automatically.
              </span>
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            {(isSuperAdmin || allowGlobalCourseSelection) && (
              <Button
                type="button"
                size="sm"
                loading={saving}
                data-testid="save-branch-global-courses-btn"
                onClick={handleSave}
              >
                Save Branch Courses
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs">
        {/* Optional Super Admin Branch Picker */}
        {isSuperAdmin && allowBranchSwitch && branches.length > 0 && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <label className="font-bold text-slate-800 flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-emerald-700" />
              Select Branch to Configure
            </label>
            <select
              data-testid="branch-global-course-branch-select"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
          </div>
        )}

        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center text-gray-500 gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
            <span>Loading global course catalog for branch...</span>
          </div>
        ) : (
          <>
            {/* Super Admin Permission & Scoping Controls */}
            {isSuperAdmin ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-emerald-200 bg-emerald-50/50 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="toggle-restrict-global-courses"
                    checked={restrictGlobalCourses}
                    onChange={(e) => setRestrictGlobalCourses(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <div>
                    <span className="font-bold text-emerald-950 block">
                      Restrict to Selected Global Courses Only
                    </span>
                    <span className="text-[11px] text-emerald-800/80 block mt-0.5 leading-snug">
                      When enabled, students registering at this branch can choose only its own courses plus the global courses checked below.
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="toggle-allow-branch-selection"
                    checked={allowGlobalCourseSelection}
                    onChange={(e) => setAllowGlobalCourseSelection(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <div>
                    <span className="font-bold text-slate-900 flex items-center gap-1">
                      {allowGlobalCourseSelection ? (
                        <Unlock className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      Allow Branch Admin Self-Selection
                    </span>
                    <span className="text-[11px] text-slate-600 block mt-0.5 leading-snug">
                      Lets the Branch Admin log into their panel and choose which Global Courses their branch provides.
                    </span>
                  </div>
                </label>
              </div>
            ) : (
              <div
                className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                  allowGlobalCourseSelection
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                {allowGlobalCourseSelection ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-700 flex-shrink-0 mt-0.5" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                )}
                <div className="leading-snug">
                  <p className="font-bold">
                    {allowGlobalCourseSelection
                      ? 'Branch Global Course Selection Enabled'
                      : 'Global Course Selection Locked by Super Admin'}
                  </p>
                  <p className="text-[11px] mt-0.5 opacity-90">
                    {allowGlobalCourseSelection
                      ? 'Select the Global Courses your branch conducts. Selected courses appear immediately for your branch students during registration.'
                      : 'Your branch does not currently have permission to modify global courses by itself. Please contact the Super Administrator to add global courses or unlock self-selection.'}
                  </p>
                </div>
              </div>
            )}

            {/* Search & Quick Bulk Selection */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search global courses by title, code, or class..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
              {canModifyCourseList && globalCourses.length > 0 && (
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setSelectedIds(globalCourses.map((c) => c.id))}
                  >
                    Select All ({globalCourses.length})
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => setSelectedIds([])}
                  >
                    Clear All
                  </Button>
                </div>
              )}
            </div>

            {!restrictGlobalCourses && (
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[11px] font-medium">
                Note: &ldquo;Restrict to Selected Global Courses Only&rdquo; is turned OFF, so all active Global Courses automatically appear for this branch regardless of individual checkboxes below.
              </div>
            )}

            {/* Global Courses Checklist */}
            {filteredGlobalCourses.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-gray-300 rounded-xl bg-gray-50/70 space-y-1.5">
                <Globe className="w-8 h-8 text-gray-400 mx-auto" />
                <p className="font-bold text-gray-800">No Global Courses Found</p>
                <p className="text-[11px] text-gray-500">
                  {globalCourses.length === 0
                    ? 'Super Admin has not created any Global Courses yet.'
                    : 'No global courses match your search filter.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {filteredGlobalCourses.map((course) => {
                  const isChecked = selectedIds.includes(course.id);
                  return (
                    <label
                      key={course.id}
                      data-testid={`global-course-row-${course.id}`}
                      className={`flex items-start justify-between gap-3 p-3 rounded-xl border transition-all ${
                        canModifyCourseList ? 'cursor-pointer' : 'cursor-not-allowed opacity-80'
                      } ${
                        isChecked
                          ? 'bg-emerald-50/80 border-emerald-400 ring-1 ring-emerald-200'
                          : 'bg-white border-gray-200 hover:border-emerald-200'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          disabled={!canModifyCourseList}
                          checked={isChecked}
                          onChange={() => toggleCourse(course.id)}
                          className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 flex-shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-bold text-gray-900">{course.name}</span>
                            <span className="font-mono text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                              {course.code}
                            </span>
                            {course.addedByRole && isChecked && (
                              <Badge variant="info" size="sm">
                                Enabled ({course.addedByRole === 'BRANCH_ADMIN' ? 'By Branch' : 'By Super Admin'})
                              </Badge>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-emerald-700" />
                              {course.duration || 'Flexible'}
                            </span>
                            {course.classLevel && (
                              <span className="inline-flex items-center gap-1">
                                <GraduationCap className="w-3 h-3 text-slate-600" />
                                {course.classLevel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <PriceDisplay item={course} size="xs" align="right" priceClassName="text-emerald-800" />
                        {isChecked && <CheckCircle2 className="w-4 h-4 text-emerald-700" />}
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {/* Summary of Branch-Owned Courses */}
            {branchOwnCourses.length > 0 && (
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-gray-800">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Branch-Specific Own Courses ({branchOwnCourses.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {branchOwnCourses.map((bc) => (
                    <span
                      key={bc.id}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[11px] font-medium text-gray-700"
                    >
                      <span className="font-mono text-[10px] text-emerald-700 font-bold">{bc.code}</span>
                      <span>{bc.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
