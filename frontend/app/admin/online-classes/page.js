// ============================================================
// LSC ExamHub - Online Live Classes Scheduler (Admin / Faculty)
// Supports Meeting Link, Scheduled Date/Time & Manual Unlock Window
// (Default: 5 minutes before start, or any manually selected time)
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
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
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import { analyzeLinkSafety, inspectTextForVulgarLinks, isSafeUrlForUse } from '../../../lib/linkSafety';
import {
  Video,
  Plus,
  Calendar,
  Clock,
  Link2,
  Edit3,
  Trash2,
  ExternalLink,
  Copy,
  Check,
  Users,
  BookOpen,
  Timer,
  Layers,
  UserCheck,
  Search,
  UploadCloud,
} from 'lucide-react';

const PRESET_UNLOCK_MINUTES = [5, 10, 15, 30];

export default function AdminOnlineClassesPage() {
  const { user: currentUser } = useAuth();
  const isSuperAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(currentUser?.role);

  const [classes, setClasses] = useState([]);
  const [courses, setCourses] = useState([]);
  const [branches, setBranches] = useState([]);
  const [students, setStudents] = useState([]);
  const [loadingBranchStudents, setLoadingBranchStudents] = useState(false);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [studentSearch, setStudentSearch] = useState('');

  // Multi-select bulk deletion state
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [deletingSingle, setDeletingSingle] = useState(false);

  const initialForm = {
    title: '',
    description: '',
    meetingLink: '',
    scheduledAt: '',
    durationMinutes: '60',
    unlockBeforeMinutes: '5',
    courseId: 'ALL',
    batchId: 'ALL',
    branchId: 'ALL',
    targetMode: 'FILTERED',
    studentIds: [],
    instructorName: '',
    status: 'SCHEDULED',
  };
  const [form, setForm] = useState(initialForm);

  const loadData = async () => {
    try {
      const [clsRes, courseRes, branchRes, studentRes] = await Promise.all([
        api.get('/online-classes'),
        api.get('/courses').catch(() => ({ data: [] })),
        isSuperAdmin
          ? api.get('/branches?limit=500').catch(() => ({ data: [] }))
          : api.get('/branches/public').catch(() => ({ data: [] })),
        api.get('/students?status=ACTIVE&compact=1&limit=1000').catch(() => ({ data: [] })),
      ]);
      if (clsRes?.success && Array.isArray(clsRes.data)) setClasses(clsRes.data);
      if (courseRes?.success && Array.isArray(courseRes.data)) setCourses(courseRes.data);
      if (studentRes?.success && Array.isArray(studentRes.data)) setStudents(studentRes.data);
      if (branchRes?.success) {
        const list = Array.isArray(branchRes.data)
          ? branchRes.data
          : (branchRes.data?.items || branchRes.data?.branches || []);
        setBranches(list);
      }
    } catch (err) {
      console.error('Failed to load online classes:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [isSuperAdmin]);

  // Ensure full active student list for the selected Target Branch is loaded when Super Admin switches branches
  useEffect(() => {
    if (!modalOpen || !isSuperAdmin || !form.branchId || form.branchId === 'ALL') return;
    let active = true;
    setLoadingBranchStudents(true);
    api
      .get(`/students?branchId=${form.branchId}&status=ACTIVE&compact=1&limit=1000`)
      .then((res) => {
        if (!active) return;
        if (res?.success && Array.isArray(res.data)) {
          setStudents((prev) => {
            const otherBranches = prev.filter((s) => String(s.branchId) !== String(form.branchId));
            return [...otherBranches, ...res.data];
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingBranchStudents(false);
      });
    return () => {
      active = false;
    };
  }, [modalOpen, isSuperAdmin, form.branchId]);

  const branchAvailableCourses = React.useMemo(() => {
    if (!form.branchId) return [];
    if (form.branchId === 'ALL') return courses;
    const enrolledCourseIdsOnBranch = new Set(
      students
        .filter((s) => String(s.branchId) === String(form.branchId))
        .flatMap((s) => [
          ...(s.courseId ? [String(s.courseId)] : []),
          ...((s.enrollments || []).map((e) => String(e.courseId))),
        ])
    );
    return courses.filter(
      (c) =>
        c.scope === 'GLOBAL' ||
        !c.branchId ||
        String(c.branchId) === String(form.branchId) ||
        enrolledCourseIdsOnBranch.has(String(c.id))
    );
  }, [courses, students, form.branchId]);

  const availableBatches = React.useMemo(() => {
    if (!form.courseId) return [];
    const matchesBranch = (b) =>
      !form.branchId || form.branchId === 'ALL' || !b.branchId || String(b.branchId) === String(form.branchId);
    if (form.courseId === 'ALL') {
      return branchAvailableCourses.flatMap((c) =>
        (c.batches || []).filter(matchesBranch).map((b) => ({
          ...b,
          courseId: c.id,
          courseName: c.name,
        }))
      );
    }
    const selectedCourse = branchAvailableCourses.find((c) => String(c.id) === String(form.courseId));
    return (selectedCourse?.batches || []).filter(matchesBranch).map((b) => ({
      ...b,
      courseId: selectedCourse.id,
      courseName: selectedCourse.name,
    }));
  }, [branchAvailableCourses, form.courseId, form.branchId]);

  const selectedBranchObj = React.useMemo(
    () =>
      branches.find((b) => String(b.id) === String(form.branchId)) ||
      (currentUser?.branch && String(currentUser.branch.id) === String(form.branchId) ? currentUser.branch : null),
    [branches, currentUser, form.branchId]
  );

  const selectedCourseObj = React.useMemo(
    () => courses.find((c) => String(c.id) === String(form.courseId)) || null,
    [courses, form.courseId]
  );

  const filteredCandidateStudents = React.useMemo(() => {
    if (!form.branchId || !form.courseId) return [];
    const q = studentSearch.trim().toLowerCase();
    return students.filter((s) => {
      if (form.branchId !== 'ALL' && String(s.branchId) !== String(form.branchId)) return false;
      if (form.courseId !== 'ALL') {
        const inPrimary = String(s.courseId) === String(form.courseId);
        const inEnroll = (s.enrollments || []).some((e) => String(e.courseId) === String(form.courseId));
        if (!inPrimary && !inEnroll) return false;
      }

      if (form.targetMode === 'FILTERED' && form.batchId && form.batchId !== 'ALL') {
        const inPrimaryBatch = String(s.batchId) === String(form.batchId);
        const inEnrollBatch = (s.enrollments || []).some(
          (e) =>
            (form.courseId === 'ALL' || String(e.courseId) === String(form.courseId)) &&
            String(e.batchId) === String(form.batchId)
        );
        if (!inPrimaryBatch && !inEnrollBatch) return false;
      }

      if (!q) return true;
      return (
        (s.fullName || '').toLowerCase().includes(q) ||
        (s.studentId || '').toLowerCase().includes(q) ||
        (s.user?.email || '').toLowerCase().includes(q) ||
        (s.course?.name || '').toLowerCase().includes(q)
      );
    });
  }, [students, form.branchId, form.courseId, form.batchId, form.targetMode, studentSearch]);

  const handleOpenCreate = () => {
    setEditingId(null);
    setStudentSearch('');
    const defaultBranchId = isSuperAdmin ? 'ALL' : (currentUser?.branchId ? String(currentUser.branchId) : '');
    setForm({
      ...initialForm,
      branchId: defaultBranchId,
      courseId: 'ALL',
      batchId: 'ALL',
      instructorName: currentUser?.name || '',
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (cls) => {
    setEditingId(cls.id);
    setStudentSearch('');
    const localDt = cls.scheduledAt
      ? new Date(new Date(cls.scheduledAt).getTime() - new Date().getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16)
      : '';
    const existingTargetIds = (cls.targetStudents || []).map((t) => t.studentId || t.student?.id).filter(Boolean);
    setForm({
      title: cls.title || '',
      description: cls.description || '',
      meetingLink: cls.meetingLink || '',
      scheduledAt: localDt,
      durationMinutes: String(cls.durationMinutes || 60),
      unlockBeforeMinutes: String(cls.unlockBeforeMinutes ?? 5),
      courseId: cls.courseId ? String(cls.courseId) : 'ALL',
      batchId: cls.batchId ? String(cls.batchId) : 'ALL',
      branchId: cls.branchId ? String(cls.branchId) : (isSuperAdmin ? 'ALL' : (currentUser?.branchId ? String(currentUser.branchId) : '')),
      targetMode: cls.targetMode || (existingTargetIds.length > 0 ? 'SELECTED_STUDENTS' : 'FILTERED'),
      studentIds: existingTargetIds,
      instructorName: cls.instructorName || '',
      status: cls.status || 'SCHEDULED',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.meetingLink.trim() || !form.scheduledAt || !form.durationMinutes || form.unlockBeforeMinutes === '' || !form.branchId || !form.courseId || !form.batchId || !form.instructorName.trim()) {
      notify('Please fill in all mandatory fields (Title, Link, Schedule, Duration, Unlock Time, Instructor, Target Branch, Target Course, and Target Batch).');
      return;
    }
    const linkCheck = analyzeLinkSafety(form.meetingLink);
    if (!linkCheck.safe) {
      notify(linkCheck.reason || 'Vulgar or inappropriate meeting links are strictly prohibited.');
      return;
    }
    if (form.description) {
      const descCheck = inspectTextForVulgarLinks(form.description);
      if (!descCheck.safe) {
        notify(descCheck.reason || 'Vulgar or inappropriate links in notes are strictly prohibited.');
        return;
      }
    }
    if (form.targetMode === 'SELECTED_STUDENTS' && (!form.studentIds || form.studentIds.length === 0)) {
      notify('Please select at least one particular student, or switch Target Audience to All Matching Students.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...form,
        classLevel: null,
        durationMinutes: parseInt(form.durationMinutes, 10) || 60,
        unlockBeforeMinutes: form.unlockBeforeMinutes !== '' ? parseInt(form.unlockBeforeMinutes, 10) : 5,
        courseId: form.courseId && form.courseId !== 'ALL' ? parseInt(form.courseId, 10) : null,
        batchId: form.batchId && form.batchId !== 'ALL' ? parseInt(form.batchId, 10) : null,
        branchId: form.branchId && form.branchId !== 'ALL' ? parseInt(form.branchId, 10) : null,
        studentIds: form.targetMode === 'SELECTED_STUDENTS' ? form.studentIds : [],
      };

      const res = editingId
        ? await api.put(`/online-classes/${editingId}`, payload)
        : await api.post('/online-classes', payload);

      if (res?.success) {
        setModalOpen(false);
        setEditingId(null);
        await loadData();
      }
    } catch (err) {
      notify(err.message || 'Failed to save online class.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id) => {
    setDeleteTargetId(id);
  };

  const handleConfirmDeleteSingle = async () => {
    if (!deleteTargetId) return;
    setDeletingSingle(true);
    try {
      const res = await api.delete(`/online-classes/${deleteTargetId}`);
      if (res?.success) {
        setSelectedIds((prev) => prev.filter((x) => x !== deleteTargetId));
        setDeleteTargetId(null);
        await loadData();
      }
    } catch (err) {
      notify(err.message || 'Failed to delete online class.');
    } finally {
      setDeletingSingle(false);
    }
  };

  const handleBulkDeleteConfirm = async (deleteOptions) => {
    if (selectedIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'online-classes',
        ids: selectedIds,
        ...deleteOptions,
      });
      setBulkDeleteOpen(false);
      setSelectedIds([]);
      await loadData();
      if (res?.message) notify(res.message);
    } catch (err) {
      notify(err.message || 'Failed to delete selected classes.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const copyLink = (cls) => {
    if (!cls.meetingLink) return;
    navigator.clipboard.writeText(cls.meetingLink);
    setCopiedId(cls.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Video className="w-6 h-6 text-emerald-700" />
            Online Classes & Live Sessions
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Schedule online class links with automated countdown access — clickable 5 minutes before start (or set manually).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setBulkUploadOpen(true)}>
            <UploadCloud className="w-4 h-4 mr-1.5 text-emerald-700" />
            Bulk Upload (Excel / CSV)
          </Button>
          <Button size="sm" onClick={handleOpenCreate}>
            <Plus className="w-4 h-4 mr-1.5" />
            Schedule Online Class
          </Button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      <BulkActionBar
        totalCount={classes.length}
        selectedCount={selectedIds.length}
        allSelected={classes.length > 0 && classes.every((c) => selectedIds.includes(c.id))}
        onToggleSelectAll={() => setSelectedIds((prev) => toggleAllInList(prev, classes.map((c) => c.id)))}
        onClearSelection={() => setSelectedIds([])}
        onDeleteSelected={() => setBulkDeleteOpen(true)}
        itemLabel="classes"
        loading={bulkDeleting}
      />

      {/* Classes List */}
      {loading ? (
        <div className="py-16 text-center text-xs text-gray-400">Loading online classes...</div>
      ) : classes.length === 0 ? (
        <Card className="p-12 text-center border-gray-200 bg-white">
          <Video className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="font-bold text-sm text-gray-800">No Online Classes Scheduled Yet</p>
          <p className="text-xs text-gray-500 mt-1">
            Click &ldquo;Schedule Online Class&rdquo; to publish a meeting link with timed student click access.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {classes.map((cls) => (
            <Card
              key={cls.id}
              className={`p-5 bg-white border space-y-3 transition-all ${
                selectedIds.includes(cls.id) ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-gray-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(cls.id)}
                      onChange={() => setSelectedIds((prev) => toggleIdInList(prev, cls.id))}
                      className="w-4 h-4 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600 cursor-pointer"
                      aria-label={`Select ${cls.title}`}
                    />
                    <Badge
                      variant={
                        cls.isCancelled ? 'danger' : cls.canJoin ? 'success' : cls.isEnded ? 'default' : 'warning'
                      }
                      size="sm"
                    >
                      {cls.isCancelled
                        ? 'CANCELLED'
                        : cls.isLiveNow
                        ? 'LIVE NOW'
                        : cls.canJoin
                        ? 'LINK UNLOCKED'
                        : cls.isEnded
                        ? 'ENDED'
                        : 'SCHEDULED'}
                    </Badge>
                    <span className="text-[11px] font-bold bg-purple-50 text-purple-800 px-2 py-0.5 rounded border border-purple-200 flex items-center gap-1">
                      <Timer className="w-3 h-3" />
                      Opens {cls.unlockBeforeMinutes ?? 5} min before
                    </span>
                    {cls.batch?.name && (
                      <span className="text-[11px] font-bold bg-blue-50 text-blue-800 px-2 py-0.5 rounded border border-blue-200 flex items-center gap-1">
                        <Layers className="w-3 h-3" />
                        Batch: {cls.batch.name}
                      </span>
                    )}
                    {(cls.targetMode === 'SELECTED_STUDENTS' || (cls.targetStudents && cls.targetStudents.length > 0)) && (
                      <span className="text-[11px] font-bold bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                        <UserCheck className="w-3 h-3" />
                        {cls.targetStudents?.length || 0} Specific Student(s)
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-bold text-gray-900 mt-1.5">{cls.title}</h3>
                  {cls.description && (
                    <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{cls.description}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-gray-50 p-3 rounded-xl border border-gray-100">
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Date & Time</span>
                  <span className="font-semibold text-gray-800 flex items-center gap-1 mt-0.5">
                    <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                    {new Date(cls.scheduledAt).toLocaleString()}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Duration & Faculty</span>
                  <span className="font-semibold text-gray-800 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-700" />
                    {cls.durationMinutes} min • {cls.instructorName || 'Faculty'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Course & Batch Target</span>
                  <span className="font-medium text-gray-700 flex items-center gap-1 mt-0.5">
                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                    {cls.course?.name || 'All Courses'}{cls.batch?.name ? ` • ${cls.batch.name}` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-gray-400 block">Branch & Students Scope</span>
                  <span className="font-medium text-gray-700 flex items-center gap-1 mt-0.5">
                    <Users className="w-3.5 h-3.5 text-purple-600" />
                    {cls.branch?.name || 'Global (All Branches)'}
                    {cls.targetMode === 'SELECTED_STUDENTS' && cls.targetStudents?.length > 0
                      ? ` (${cls.targetStudents.length} selected)`
                      : ''}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  {cls.meetingLink && isSafeUrlForUse(cls.meetingLink) ? (
                    <>
                      <a
                        href={cls.meetingLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:underline truncate"
                      >
                        <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                        <span className="truncate">{cls.meetingLink}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => copyLink(cls)}
                        className="p-1 text-gray-500 hover:text-emerald-700 rounded border border-gray-200"
                        title="Copy meeting link"
                      >
                        {copiedId === cls.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      </button>
                    </>
                  ) : (
                    <span className="text-[11px] font-semibold text-red-600">
                      Link blocked by content safety filter
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Button size="sm" variant="outline" onClick={() => handleOpenEdit(cls)} className="py-1 px-2">
                    <Edit3 className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDelete(cls.id)} className="text-red-600 py-1 px-2">
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Online Class Modal */}
      {modalOpen && (
        <Modal
          isOpen={modalOpen}
          onClose={() => !saving && setModalOpen(false)}
          title={editingId ? 'Edit Online Class Schedule' : 'Schedule Online Live Class'}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            <Input
              label="Online Class Title"
              required
              placeholder="e.g. Class 10 Mathematics Doubt Clearing Session"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />

            <Input
              label="Class Meeting Link (Zoom / Google Meet / Teams)"
              type="url"
              required
              placeholder="https://meet.google.com/xxx-xxxx-xxx"
              value={form.meetingLink}
              onChange={(e) => setForm({ ...form, meetingLink: e.target.value })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input
                label="Class Start Date & Time"
                type="datetime-local"
                required
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              />
              <Input
                label="Duration (Minutes)"
                type="number"
                min="10"
                required
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
              />
            </div>

            {/* Configurable Pre-Class Click Unlock Time */}
            <div className="p-3.5 bg-purple-50 rounded-xl border border-purple-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-purple-950 flex items-center gap-1.5">
                  <Timer className="w-4 h-4 text-purple-700" />
                  Link Clickable Before Class (Minutes Remaining)
                </label>
                <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">
                  Default: 5 min
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {PRESET_UNLOCK_MINUTES.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setForm({ ...form, unlockBeforeMinutes: String(mins) })}
                    className={`px-3 py-1.5 rounded-lg font-bold border transition-all ${
                      String(form.unlockBeforeMinutes) === String(mins)
                        ? 'bg-purple-700 text-white border-purple-700 shadow-xs'
                        : 'bg-white text-gray-700 border-purple-200 hover:bg-purple-100'
                    }`}
                  >
                    {mins} Min Before{mins === 5 ? ' (Default)' : ''}
                  </button>
                ))}

                <div className="flex items-center gap-1.5 ml-auto">
                  <span className="text-[11px] font-semibold text-purple-900">
                    Manual (mins) <span className="text-red-500">*</span>:
                  </span>
                  <input
                    type="number"
                    required
                    min="0"
                    max="180"
                    value={form.unlockBeforeMinutes}
                    onChange={(e) => setForm({ ...form, unlockBeforeMinutes: e.target.value })}
                    className="w-20 px-2.5 py-1.5 rounded-lg border border-purple-300 bg-white font-bold text-purple-950 focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
              <p className="text-[11px] text-purple-800">
                Students can see this scheduled class anytime, but the join link button stays locked until{' '}
                <strong>{form.unlockBeforeMinutes || 0} minute(s)</strong> remain before start time.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Target Branch <span className="text-red-500">*</span>
                </label>
                {isSuperAdmin ? (
                  <select
                    required
                    value={form.branchId}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        branchId: e.target.value,
                        courseId: 'ALL',
                        batchId: 'ALL',
                        studentIds: [],
                      })
                    }
                    className="block w-full rounded-lg border border-gray-300 text-sm py-2.5 px-3 bg-white focus:outline-none focus:ring-emerald-600 focus:border-emerald-600"
                  >
                    <option value="ALL">All Branches (All Courses)</option>
                    {branches.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name} ({b.branchCode})
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    required
                    disabled
                    value={form.branchId}
                    className="block w-full rounded-lg border border-gray-300 text-sm py-2.5 px-3 bg-gray-100 text-gray-700 cursor-not-allowed"
                  >
                    {selectedBranchObj ? (
                      <option value={String(selectedBranchObj.id)}>
                        {selectedBranchObj.name} ({selectedBranchObj.branchCode})
                      </option>
                    ) : (
                      <option value={form.branchId || ''}>Assigned Branch #{form.branchId || '-'}</option>
                    )}
                  </select>
                )}
              </div>

              <Input
                label="Instructor / Faculty Name"
                required
                placeholder="e.g. Prof. Anirban Sen"
                value={form.instructorName}
                onChange={(e) => setForm({ ...form, instructorName: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Target Course (Available on Branch) <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={!form.branchId}
                  value={form.courseId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      courseId: e.target.value,
                      batchId: 'ALL',
                      studentIds: [],
                    })
                  }
                  className="block w-full rounded-lg border border-gray-300 text-sm py-2.5 px-3 bg-white disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-emerald-600 focus:border-emerald-600"
                >
                  <option value="ALL">All Courses</option>
                  {branchAvailableCourses.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Target Batch <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  disabled={!form.courseId}
                  value={form.batchId}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      batchId: e.target.value,
                    })
                  }
                  className="block w-full rounded-lg border border-gray-300 text-sm py-2.5 px-3 bg-white disabled:bg-gray-100 disabled:cursor-not-allowed focus:outline-none focus:ring-emerald-600 focus:border-emerald-600"
                >
                  <option value="ALL">All Batches</option>
                  {availableBatches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} ({b.code}){b.schedule ? ` • ${b.schedule}` : ''}{form.courseId === 'ALL' ? ` — ${b.courseName}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Course-Wise Student Names for Selected Branch & Target Course */}
            <div className="p-3.5 bg-emerald-50/70 rounded-xl border border-emerald-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="font-bold text-emerald-950 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-700" />
                  Course-Wise Students ({form.branchId === 'ALL' ? 'All Branches' : (selectedBranchObj?.name || 'Select Branch')})
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, targetMode: 'FILTERED' })}
                    className={`px-2.5 py-1 rounded-lg font-bold border transition ${
                      form.targetMode === 'FILTERED'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-gray-700 border-emerald-200'
                    }`}
                  >
                    All Matching Students
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, targetMode: 'SELECTED_STUDENTS' })}
                    className={`px-2.5 py-1 rounded-lg font-bold border transition ${
                      form.targetMode === 'SELECTED_STUDENTS'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-gray-700 border-emerald-200'
                    }`}
                  >
                    Particular Students ({form.studentIds.length})
                  </button>
                </div>
              </div>

              {!form.branchId ? (
                <div className="p-3 rounded-lg bg-white border border-emerald-100 text-gray-500 text-center">
                  Select a <strong>Target Branch</strong> above to load available courses and branch students.
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-100/80 border border-emerald-200 text-[11px] font-bold text-emerald-950">
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
                      {form.courseId === 'ALL'
                        ? 'All Courses'
                        : `${selectedCourseObj?.name} (${selectedCourseObj?.code})`}{' '}
                      — {form.branchId === 'ALL' ? 'All Branches' : selectedBranchObj?.name}
                    </span>
                    <span className="bg-white px-2 py-0.5 rounded-full text-emerald-800 border border-emerald-300">
                      {loadingBranchStudents ? 'Loading...' : `${filteredCandidateStudents.length} Student(s)`}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative w-full sm:flex-1 sm:min-w-[180px] min-w-0">
                      <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                      <input
                        type="text"
                        placeholder="Search students by name, Student ID, course, or email..."
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    {form.targetMode === 'SELECTED_STUDENTS' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setForm((prev) => ({
                              ...prev,
                              studentIds: Array.from(
                                new Set([...prev.studentIds, ...filteredCandidateStudents.map((s) => s.id)])
                              ),
                            }))
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          Select Visible ({filteredCandidateStudents.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, studentIds: [] }))}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 font-bold text-gray-600 hover:bg-gray-100"
                        >
                          Clear
                        </button>
                      </>
                    )}
                  </div>

                  <div className="max-h-48 overflow-y-auto rounded-lg border border-emerald-200 bg-white divide-y divide-gray-100">
                    {filteredCandidateStudents.length === 0 ? (
                      <div className="p-3 text-center text-gray-400">
                        No students enrolled in{' '}
                        <strong>{form.courseId === 'ALL' ? 'All Courses' : selectedCourseObj?.name}</strong> under{' '}
                        <strong>{form.branchId === 'ALL' ? 'All Branches' : selectedBranchObj?.name}</strong> match your search/filters.
                      </div>
                    ) : (
                      filteredCandidateStudents.map((st) => {
                        const checked = form.studentIds.includes(st.id);
                        const enrollMatch =
                          form.courseId !== 'ALL'
                            ? (st.enrollments || []).find((e) => String(e.courseId) === String(form.courseId))
                            : (st.enrollments || [])[0];
                        const courseLabel = st.course?.name || enrollMatch?.course?.name || 'No Course';
                        const batchName = st.batch?.name || enrollMatch?.batch?.name || 'No Batch Assigned';

                        if (form.targetMode === 'SELECTED_STUDENTS') {
                          return (
                            <label
                              key={st.id}
                              className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer hover:bg-emerald-50/50 ${
                                checked ? 'bg-emerald-50' : ''
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setForm((prev) => ({
                                      ...prev,
                                      studentIds: toggleIdInList(prev.studentIds, st.id),
                                    }))
                                  }
                                  className="w-3.5 h-3.5 rounded border-gray-300 text-emerald-700 focus:ring-emerald-600"
                                />
                                <span className="font-semibold text-gray-900 truncate">{st.fullName}</span>
                                <span className="font-mono text-[10px] text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                  {st.studentId}
                                </span>
                              </div>
                              <span className="text-[10px] text-gray-500 truncate max-w-[200px]">
                                {form.courseId === 'ALL' ? `${courseLabel} • ` : ''}{batchName}
                              </span>
                            </label>
                          );
                        }

                        return (
                          <div
                            key={st.id}
                            className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-emerald-50/40"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-2 h-2 rounded-full bg-emerald-600 flex-shrink-0" />
                              <span className="font-semibold text-gray-900 truncate">{st.fullName}</span>
                              <span className="font-mono text-[10px] text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                                {st.studentId}
                              </span>
                            </div>
                            <span className="text-[10px] text-gray-500 truncate max-w-[200px]">
                              {form.courseId === 'ALL' ? `${courseLabel} • ` : ''}{batchName}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {editingId && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Session Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="block w-full rounded-lg border border-gray-300 text-sm py-2.5 px-3 bg-white"
                >
                  <option value="SCHEDULED">Scheduled</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
            )}

            <div>
              <label className="block font-bold text-gray-700 mb-1">Topic / Agenda Notes (Optional):</label>
              <textarea
                rows={2}
                placeholder="Topics to cover during this live class..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                <Video className="w-3.5 h-3.5 mr-1.5" />
                {editingId ? 'Save Changes' : 'Publish Online Class'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        onClose={() => !deletingSingle && setDeleteTargetId(null)}
        onConfirm={handleConfirmDeleteSingle}
        title="Delete Scheduled Online Class"
        message="Delete this scheduled live class and remove its meeting access link for enrolled students?"
        confirmLabel="Delete Class"
        tone="danger"
        loading={deletingSingle}
      />

      <DeleteConfirmModal
        isOpen={bulkDeleteOpen}
        onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
        onConfirm={handleBulkDeleteConfirm}
        title="Delete Multiple Online Classes"
        itemName={`${selectedIds.length} selected online class(es)`}
        itemType="online classes"
        warningText="Selected scheduled live classes and their student target lists will be permanently deleted."
        loading={bulkDeleting}
      />

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType="online-classes"
        title="Bulk Schedule Online Live Classes (Excel / CSV)"
        existingCount={classes.length}
        itemLabel="classes"
        contextOptions={{ courses, branches }}
        onSuccess={loadData}
      />
    </div>
  );
}
