// ============================================================
// LSC ExamHub - Branch-Scoped Batch & Class Timing Modal
// Reusable Create/Edit Modal with Interactive Day & Time Controls
// ============================================================

'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Clock, Calendar, Users, CheckCircle2, Layers } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import api from '../../lib/api';

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DAY_PRESETS = [
  { label: 'Mon–Fri', value: 'Mon, Tue, Wed, Thu, Fri' },
  { label: 'Mon–Sat', value: 'Mon, Tue, Wed, Thu, Fri, Sat' },
  { label: 'MWF', value: 'Mon, Wed, Fri' },
  { label: 'TTS', value: 'Tue, Thu, Sat' },
  { label: 'Weekends', value: 'Sat, Sun' },
];

export function formatTimeTo12h(timeStr) {
  if (!timeStr) return '';
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr).trim());
  if (!match) return String(timeStr).trim();
  let hh = parseInt(match[1], 10);
  const mm = match[2];
  if (hh < 0 || hh > 23) return String(timeStr).trim();
  const meridiem = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return `${String(hh).padStart(2, '0')}:${mm} ${meridiem}`;
}

export function buildSchedulePreview({ daysOfWeek, startTime, endTime, customSchedule }) {
  const days = daysOfWeek ? String(daysOfWeek).trim() : '';
  const st = formatTimeTo12h(startTime);
  const et = formatTimeTo12h(endTime);
  const timeRange = st && et ? `${st} - ${et}` : st ? `Starts ${st}` : et ? `Until ${et}` : '';
  if (days && timeRange) return `${days} • ${timeRange}`;
  if (timeRange) return timeRange;
  if (days) return days;
  return customSchedule ? String(customSchedule).trim() : '';
}

export default function BatchManagerModal({
  isOpen,
  onClose,
  editingBatch = null,
  branches = [],
  courses = [],
  user = null,
  defaultBranchId = '',
  defaultCourseId = '',
  onSaved,
}) {
  const isSuperOrAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({
    branchId: '',
    courseId: '',
    name: '',
    code: '',
    classLevel: '',
    daysOfWeek: 'Mon, Wed, Fri',
    startTime: '09:00',
    endTime: '10:30',
    schedule: '',
    instructor: '',
    startDate: '',
    endDate: '',
    status: 'ACTIVE',
  });

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    if (editingBatch) {
      setForm({
        branchId: editingBatch.branchId ? String(editingBatch.branchId) : isBranchAdmin && user?.branchId ? String(user.branchId) : '',
        courseId: editingBatch.courseId ? String(editingBatch.courseId) : '',
        name: editingBatch.name || '',
        code: editingBatch.code || '',
        classLevel: editingBatch.classLevel || editingBatch.course?.classLevel || '',
        daysOfWeek: editingBatch.daysOfWeek || '',
        startTime: editingBatch.startTime || '',
        endTime: editingBatch.endTime || '',
        schedule: editingBatch.schedule || '',
        instructor: editingBatch.instructor || '',
        startDate: editingBatch.startDate ? String(editingBatch.startDate).slice(0, 10) : '',
        endDate: editingBatch.endDate ? String(editingBatch.endDate).slice(0, 10) : '',
        status: editingBatch.status || 'ACTIVE',
      });
    } else {
      const resolvedBranchId = isBranchAdmin
        ? String(user?.branchId || '')
        : defaultBranchId || (branches[0]?.id ? String(branches[0].id) : '');
      const matchingCourse =
        courses.find((c) => String(c.id) === String(defaultCourseId)) ||
        courses.find((c) =>
          resolvedBranchId
            ? c.scope === 'GLOBAL' || !c.branchId || String(c.branchId) === resolvedBranchId
            : true
        ) ||
        courses[0];

      setForm({
        branchId: resolvedBranchId,
        courseId: matchingCourse?.id ? String(matchingCourse.id) : '',
        name: '',
        code: '',
        classLevel: matchingCourse?.classLevel || '',
        daysOfWeek: 'Mon, Wed, Fri',
        startTime: '09:00',
        endTime: '10:30',
        schedule: '',
        instructor: '',
        startDate: '',
        endDate: '',
        status: 'ACTIVE',
      });
    }
  }, [isOpen, editingBatch, isBranchAdmin, user?.branchId, defaultBranchId, defaultCourseId, branches, courses]);

  // Filter courses allowed/owned by selected branch
  const eligibleCourses = useMemo(() => {
    const activeBranchId = isBranchAdmin ? String(user?.branchId || '') : form.branchId;
    if (!activeBranchId || activeBranchId === 'GLOBAL') {
      return courses.filter((c) => c.scope === 'GLOBAL' || !c.branchId);
    }
    const brObj = branches.find((b) => String(b.id) === activeBranchId);
    const restrictGlobal = brObj ? brObj.restrictGlobalCourses !== false : false;
    return courses.filter((c) => {
      if (c.scope === 'BRANCH') {
        return Boolean(c.branchId && String(c.branchId) === activeBranchId);
      }
      if (!restrictGlobal) return true;
      if (Array.isArray(c.branchGlobalCourses) && c.branchGlobalCourses.length > 0) {
        return c.branchGlobalCourses.some((bg) => String(bg.branchId) === activeBranchId);
      }
      return true;
    });
  }, [courses, branches, form.branchId, isBranchAdmin, user?.branchId]);

  useEffect(() => {
    if (eligibleCourses.length > 0 && !eligibleCourses.some((c) => String(c.id) === String(form.courseId))) {
      const nextCourse = eligibleCourses[0];
      setForm((prev) => ({
        ...prev,
        courseId: String(nextCourse.id),
        classLevel: prev.classLevel || nextCourse.classLevel || '',
      }));
    }
  }, [eligibleCourses, form.courseId]);

  const selectedDaysSet = useMemo(() => {
    const parts = (form.daysOfWeek || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return new Set(parts);
  }, [form.daysOfWeek]);

  const toggleDay = (day) => {
    const next = new Set(selectedDaysSet);
    if (next.has(day)) next.delete(day);
    else next.add(day);
    const ordered = WEEK_DAYS.filter((d) => next.has(d));
    setForm((prev) => ({ ...prev, daysOfWeek: ordered.join(', ') }));
  };

  const liveSchedulePreview = buildSchedulePreview({
    daysOfWeek: form.daysOfWeek,
    startTime: form.startTime,
    endTime: form.endTime,
    customSchedule: form.schedule,
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!form.courseId) {
      setErrorMsg('Please select a course for this batch.');
      return;
    }
    if (!form.name.trim()) {
      setErrorMsg('Batch name is required (e.g. Morning Batch A).');
      return;
    }
    if (!isBranchAdmin && !form.branchId) {
      setErrorMsg('Please select the branch where this batch will run.');
      return;
    }
    if (!form.startTime || !form.endTime) {
      setErrorMsg('Please select both class start time and end time.');
      return;
    }
    if (form.startTime && form.endTime && form.endTime <= form.startTime) {
      setErrorMsg('Class end time must be after class start time.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        courseId: parseInt(form.courseId, 10),
        branchId: isBranchAdmin
          ? user?.branchId
          : form.branchId === 'GLOBAL'
          ? null
          : parseInt(form.branchId, 10),
        name: form.name.trim(),
        code: form.code.trim() ? form.code.trim().toUpperCase() : undefined,
        classLevel: form.classLevel.trim() || undefined,
        daysOfWeek: form.daysOfWeek.trim() || undefined,
        startTime: form.startTime.trim(),
        endTime: form.endTime.trim(),
        schedule: liveSchedulePreview || undefined,
        instructor: form.instructor.trim() || undefined,
        startDate: form.startDate || null,
        endDate: form.endDate || null,
        status: form.status,
      };

      const res = editingBatch
        ? await api.put(`/courses/batches/${editingBatch.id}`, payload)
        : await api.post('/courses/batches', payload);

      if (res?.success) {
        onSaved && (await onSaved(res.data));
        onClose();
      } else {
        setErrorMsg(res?.message || 'Unable to save batch.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to save batch schedule.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title={editingBatch ? `Edit Batch: ${editingBatch.name}` : 'Create Branch Batch & Class Timing'}
      subtitle="Assign a class batch, weekly days, and exact start/end class timing for students in a branch."
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        {errorMsg && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold">
            {errorMsg}
          </div>
        )}

        {/* Branch & Course Allocation */}
        <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
          <div className="flex items-center gap-2 font-bold text-emerald-900">
            <Building2 className="w-4 h-4 text-emerald-700" />
            <span>Branch &amp; Course Assignment</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Target Branch <span className="text-red-500">*</span>
              </label>
              {isBranchAdmin ? (
                <div className="w-full px-3 py-2.5 rounded-lg border border-emerald-300 bg-white font-bold text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                  <span className="truncate">{user?.branch?.name || 'Your Assigned Branch'}</span>
                </div>
              ) : (
                <select
                  value={form.branchId}
                  onChange={(e) => setForm((prev) => ({ ...prev, branchId: e.target.value }))}
                  required={isSuperOrAdmin}
                  className="w-full px-3 py-2.5 min-h-[42px] md:min-h-[38px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="" disabled>Select Branch...</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} ({b.branchCode})
                    </option>
                  ))}
                  <option value="GLOBAL">Global / All Branches Fallback</option>
                </select>
              )}
            </div>

            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Course / Program <span className="text-red-500">*</span>
              </label>
              <select
                value={form.courseId}
                onChange={(e) => {
                  const chosen = eligibleCourses.find((c) => String(c.id) === e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    courseId: e.target.value,
                    classLevel: chosen?.classLevel || prev.classLevel,
                  }));
                }}
                required
                className="w-full px-3 py-2.5 min-h-[42px] md:min-h-[38px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="" disabled>Select Course...</option>
                {eligibleCourses.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Batch Identity */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-1">
            <Input
              label="Batch Name *"
              required
              placeholder="e.g. Morning Batch A"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
            />
          </div>
          <div>
            <Input
              label="Batch Code (Auto if blank)"
              placeholder="e.g. BAT-MORN-01"
              value={form.code}
              onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
            />
          </div>
          <div>
            <Input
              label="Target Class Level"
              placeholder="e.g. Class 12"
              value={form.classLevel}
              onChange={(e) => setForm((prev) => ({ ...prev, classLevel: e.target.value }))}
            />
          </div>
        </div>

        {/* Interactive Class Timing & Days Builder */}
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-bold text-gray-900">
              <Clock className="w-4 h-4 text-emerald-700" />
              <span>Class Schedule &amp; Timing</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {DAY_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, daysOfWeek: preset.value }))}
                  className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors ${
                    form.daysOfWeek === preset.value
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {WEEK_DAYS.map((day) => {
              const active = selectedDaysSet.has(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`min-w-[44px] h-9 px-2.5 rounded-lg text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-emerald-700 text-white border-emerald-800 shadow-2xs'
                      : 'bg-white text-gray-700 border-gray-300 hover:border-emerald-400'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Class Start Time <span className="text-red-500">*</span>
              </label>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm((prev) => ({ ...prev, startTime: e.target.value }))}
                className="w-full px-3 py-2 min-h-[42px] md:min-h-[38px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-gray-700 font-bold mb-1">
                Class End Time <span className="text-red-500">*</span>
              </label>
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm((prev) => ({ ...prev, endTime: e.target.value }))}
                className="w-full px-3 py-2 min-h-[42px] md:min-h-[38px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="px-3 py-2 rounded-lg bg-white border border-emerald-200 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-gray-500 uppercase">Student Display Schedule:</span>
            <span className="font-bold text-emerald-800 text-xs">
              {liveSchedulePreview || 'Select class days & time'}
            </span>
          </div>
        </div>

        {/* Instructor, Dates & Status */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Assigned Instructor / Teacher"
            placeholder="e.g. Prof. S. Chatterjee"
            value={form.instructor}
            onChange={(e) => setForm((prev) => ({ ...prev, instructor: e.target.value }))}
          />
          <div>
            <label className="block text-gray-700 font-bold mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
              className="w-full px-3 py-2.5 min-h-[42px] md:min-h-[38px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              <option value="ACTIVE">ACTIVE (Visible to Students)</option>
              <option value="INACTIVE">INACTIVE (Paused / Archived)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-gray-700 font-bold mb-1">Batch Start Date (Optional)</label>
            <input
              type="date"
              value={form.startDate}
              onChange={(e) => setForm((prev) => ({ ...prev, startDate: e.target.value }))}
              className="w-full px-3 py-2 min-h-[42px] md:min-h-[38px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-gray-700 font-bold mb-1">Batch End Date (Optional)</label>
            <input
              type="date"
              value={form.endDate}
              onChange={(e) => setForm((prev) => ({ ...prev, endDate: e.target.value }))}
              className="w-full px-3 py-2 min-h-[42px] md:min-h-[38px] text-base md:text-xs rounded-lg border border-gray-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2.5 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            {editingBatch ? 'Save Batch & Timing' : 'Create Batch'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
