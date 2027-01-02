// ============================================================
// LSC ExamHub - Academic Targets & Curriculum Management (CRUD)
// Manage Target Class/Grade Levels, Topics/Subjects, and Chapters
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import {
  Target,
  Plus,
  Edit2,
  Trash2,
  Search,
  BookOpen,
  Layers,
  GraduationCap,
  Bookmark,
  ChevronRight,
  ChevronDown,
  FolderTree,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  FileText,
  Filter,
  UploadCloud,
} from 'lucide-react';

export default function AdminCurriculumPage() {
  const [activeTab, setActiveTab] = useState('CLASSES'); // 'CLASSES' | 'SUBJECTS' | 'CHAPTERS' | 'TREE'
  const [loading, setLoading] = useState(true);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Delete',
    onConfirm: null,
  });

  // Data states
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [chapters, setChapters] = useState([]);
  const [courses, setCourses] = useState([]);
  const [hierarchy, setHierarchy] = useState(null);

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('ALL');
  const [filterSubject, setFilterSubject] = useState('ALL');

  // Modals
  const [showClassModal, setShowClassModal] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [classForm, setClassForm] = useState({ name: '', code: '', description: '', sortOrder: '1', status: 'ACTIVE' });
  const [savingClass, setSavingClass] = useState(false);

  const [showSubjectModal, setShowSubjectModal] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', classLevel: '', courseId: '', description: '', sortOrder: '1', status: 'ACTIVE' });
  const [savingSubject, setSavingSubject] = useState(false);

  const [showChapterModal, setShowChapterModal] = useState(false);
  const [editingChapter, setEditingChapter] = useState(null);
  const [chapterForm, setChapterForm] = useState({ subjectId: '', title: '', description: '', sortOrder: '1', status: 'ACTIVE' });
  const [savingChapter, setSavingChapter] = useState(false);

  const [deletingId, setDeletingId] = useState(null);
  const [selectedClassIds, setSelectedClassIds] = useState([]);
  const [selectedSubjectIds, setSelectedSubjectIds] = useState([]);
  const [selectedChapterIds, setSelectedChapterIds] = useState([]);
  const [bulkDeleteState, setBulkDeleteState] = useState({ open: false, tab: '' });
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Tree expansion state
  const [expandedClasses, setExpandedClasses] = useState({});
  const [expandedSubjects, setExpandedSubjects] = useState({});

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [classRes, subRes, chapRes, courseRes, hierRes] = await Promise.all([
        api.get('/curriculum/classes'),
        api.get('/curriculum/subjects'),
        api.get('/curriculum/chapters'),
        api.get('/courses').catch(() => ({ data: [] })),
        api.get('/curriculum/hierarchy').catch(() => ({ data: null })),
      ]);

      if (classRes.success && classRes.data) setClasses(classRes.data);
      if (subRes.success && subRes.data) setSubjects(subRes.data);
      if (chapRes.success && chapRes.data) setChapters(chapRes.data);
      if (courseRes.success && courseRes.data) setCourses(courseRes.data);
      if (hierRes.success && hierRes.data) {
        setHierarchy(hierRes.data);
        // Expand first two classes by default
        if (hierRes.data.classes?.length > 0) {
          const initExp = {};
          hierRes.data.classes.slice(0, 2).forEach((c) => {
            initExp[c.name] = true;
          });
          setExpandedClasses(initExp);
        }
      }
    } catch (err) {
      console.error('Failed to load curriculum data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Filtered views
  const filteredClasses = useMemo(() => {
    return classes.filter((c) => {
      const q = searchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        (c.code && c.code.toLowerCase().includes(q)) ||
        (c.description && c.description.toLowerCase().includes(q))
      );
    });
  }, [classes, searchQuery]);

  const filteredSubjects = useMemo(() => {
    return subjects.filter((s) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        s.name.toLowerCase().includes(q) ||
        (s.code && s.code.toLowerCase().includes(q)) ||
        (s.classLevel && s.classLevel.toLowerCase().includes(q));

      const matchClass = filterClass === 'ALL' || s.classLevel === filterClass;
      return matchSearch && matchClass;
    });
  }, [subjects, searchQuery, filterClass]);

  const filteredChapters = useMemo(() => {
    return chapters.filter((ch) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        ch.title.toLowerCase().includes(q) ||
        (ch.subject?.name && ch.subject.name.toLowerCase().includes(q)) ||
        (ch.description && ch.description.toLowerCase().includes(q));

      const matchSubject = filterSubject === 'ALL' || String(ch.subjectId) === String(filterSubject);
      const matchClass = filterClass === 'ALL' || ch.subject?.classLevel === filterClass;

      return matchSearch && matchSubject && matchClass;
    });
  }, [chapters, searchQuery, filterSubject, filterClass]);

  // Total metrics
  const metrics = useMemo(() => {
    const totalClasses = classes.length;
    const totalSubjects = subjects.length;
    const totalChapters = chapters.length;
    return { totalClasses, totalSubjects, totalChapters };
  }, [classes, subjects, chapters]);

  // Class CRUD Handlers
  const handleOpenCreateClass = () => {
    setEditingClass(null);
    setClassForm({
      name: '',
      code: `CLS-${String(classes.length + 1).padStart(2, '0')}`,
      description: '',
      sortOrder: String(classes.length + 1),
      status: 'ACTIVE',
    });
    setShowClassModal(true);
  };

  const handleOpenEditClass = (c) => {
    setEditingClass(c);
    setClassForm({
      name: c.name,
      code: c.code || '',
      description: c.description || '',
      sortOrder: String(c.sortOrder || 1),
      status: c.status || 'ACTIVE',
    });
    setShowClassModal(true);
  };

  const handleSaveClass = async (e) => {
    e.preventDefault();
    setSavingClass(true);
    try {
      if (editingClass) {
        const res = await api.put(`/curriculum/classes/${editingClass.id}`, classForm);
        if (res.success) {
          setShowClassModal(false);
          await loadAllData();
        }
      } else {
        const res = await api.post('/curriculum/classes', classForm);
        if (res.success) {
          setShowClassModal(false);
          await loadAllData();
        }
      }
    } catch (err) {
      notify(err.message || 'Failed to save class level.');
    } finally {
      setSavingClass(false);
    }
  };

  const handleDeleteClass = (c) => {
    setConfirmDialog({
      open: true,
      title: 'Delete Target Class Level',
      message: `Are you sure you want to delete or deactivate '${c.name}'?`,
      confirmLabel: 'Delete Class',
      onConfirm: async () => {
        setDeletingId(`class-${c.id}`);
        try {
          const res = await api.delete(`/curriculum/classes/${c.id}`);
          if (res.success) {
            if (res.message) notify(res.message);
            await loadAllData();
          }
        } catch (err) {
          notify(err.message || 'Failed to delete class level.');
        } finally {
          setDeletingId(null);
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        }
      },
    });
  };

  const handleBulkDeleteCurriculum = async () => {
    const tab = bulkDeleteState.tab;
    const entityType =
      tab === 'CLASSES'
        ? 'curriculum-classes'
        : tab === 'SUBJECTS'
        ? 'curriculum-subjects'
        : 'curriculum-chapters';
    const ids =
      tab === 'CLASSES'
        ? selectedClassIds
        : tab === 'SUBJECTS'
        ? selectedSubjectIds
        : selectedChapterIds;
    if (ids.length === 0) return;

    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType,
        ids,
        timeOption: 'IMMEDIATE',
      });
      if (res?.success) {
        notify(res.message || 'Selected curriculum items deleted.');
        setBulkDeleteState({ open: false, tab: '' });
        if (tab === 'CLASSES') setSelectedClassIds([]);
        else if (tab === 'SUBJECTS') setSelectedSubjectIds([]);
        else setSelectedChapterIds([]);
        await loadAllData();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Failed to bulk delete curriculum items.');
    } finally {
      setBulkDeleting(false);
    }
  };

  // Subject CRUD Handlers
  const handleOpenCreateSubject = () => {
    setEditingSubject(null);
    setSubjectForm({
      name: '',
      code: '',
      classLevel: classes[0]?.name || 'Class 10',
      courseId: '',
      description: '',
      sortOrder: String(subjects.length + 1),
      status: 'ACTIVE',
    });
    setShowSubjectModal(true);
  };

  const handleOpenEditSubject = (s) => {
    setEditingSubject(s);
    setSubjectForm({
      name: s.name,
      code: s.code || '',
      classLevel: s.classLevel || '',
      courseId: s.courseId ? String(s.courseId) : '',
      description: s.description || '',
      sortOrder: String(s.sortOrder || 1),
      status: s.status || 'ACTIVE',
    });
    setShowSubjectModal(true);
  };

  const handleSaveSubject = async (e) => {
    e.preventDefault();
    setSavingSubject(true);
    try {
      if (editingSubject) {
        const res = await api.put(`/curriculum/subjects/${editingSubject.id}`, subjectForm);
        if (res.success) {
          setShowSubjectModal(false);
          await loadAllData();
        }
      } else {
        const res = await api.post('/curriculum/subjects', subjectForm);
        if (res.success) {
          setShowSubjectModal(false);
          await loadAllData();
        }
      }
    } catch (err) {
      notify(err.message || 'Failed to save subject / topic.');
    } finally {
      setSavingSubject(false);
    }
  };

  const handleDeleteSubject = (s) => {
    setConfirmDialog({
      open: true,
      title: 'Delete Subject & Chapters',
      message: `Are you sure you want to delete subject '${s.name}' and its chapters?`,
      confirmLabel: 'Delete Subject',
      onConfirm: async () => {
        setDeletingId(`sub-${s.id}`);
        try {
          const res = await api.delete(`/curriculum/subjects/${s.id}`);
          if (res.success) {
            if (res.message) notify(res.message);
            await loadAllData();
          }
        } catch (err) {
          notify(err.message || 'Failed to delete subject.');
        } finally {
          setDeletingId(null);
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        }
      },
    });
  };

  // Chapter CRUD Handlers
  const handleOpenCreateChapter = (defaultSubjectId) => {
    setEditingChapter(null);
    const targetSubId = defaultSubjectId || (subjects[0] ? String(subjects[0].id) : '');
    const subjectChapters = chapters.filter((ch) => String(ch.subjectId) === String(targetSubId));
    setChapterForm({
      subjectId: targetSubId,
      title: '',
      description: '',
      sortOrder: String(subjectChapters.length + 1),
      status: 'ACTIVE',
    });
    setShowChapterModal(true);
  };

  const handleOpenEditChapter = (ch) => {
    setEditingChapter(ch);
    setChapterForm({
      subjectId: String(ch.subjectId),
      title: ch.title,
      description: ch.description || '',
      sortOrder: String(ch.sortOrder || 1),
      status: ch.status || 'ACTIVE',
    });
    setShowChapterModal(true);
  };

  const handleSaveChapter = async (e) => {
    e.preventDefault();
    setSavingChapter(true);
    try {
      if (editingChapter) {
        const res = await api.put(`/curriculum/chapters/${editingChapter.id}`, chapterForm);
        if (res.success) {
          setShowChapterModal(false);
          await loadAllData();
        }
      } else {
        const res = await api.post('/curriculum/chapters', chapterForm);
        if (res.success) {
          setShowChapterModal(false);
          await loadAllData();
        }
      }
    } catch (err) {
      notify(err.message || 'Failed to save chapter.');
    } finally {
      setSavingChapter(false);
    }
  };

  const handleDeleteChapter = (ch) => {
    setConfirmDialog({
      open: true,
      title: 'Delete Chapter',
      message: `Are you sure you want to delete chapter '${ch.title}'?`,
      confirmLabel: 'Delete Chapter',
      onConfirm: async () => {
        setDeletingId(`chap-${ch.id}`);
        try {
          const res = await api.delete(`/curriculum/chapters/${ch.id}`);
          if (res.success) {
            if (res.message) notify(res.message);
            await loadAllData();
          }
        } catch (err) {
          notify(err.message || 'Failed to delete chapter.');
        } finally {
          setDeletingId(null);
          setConfirmDialog((prev) => ({ ...prev, open: false }));
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Target className="w-6 h-6 text-emerald-700" />
            Academic Targets & Curriculum Hierarchy
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage Target Class / Grade Levels, Topics & Subjects, and Chapters. Configured targets reflect across the whole system in Question Banks, Materials, and Student portals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setBulkUploadOpen(true)}
            className="whitespace-nowrap"
          >
            <UploadCloud className="w-4 h-4 text-emerald-700" />
            Bulk Upload
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleOpenCreateClass}
            className="whitespace-nowrap"
          >
            <GraduationCap className="w-4 h-4 text-emerald-700" />
            Add Target Class
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleOpenCreateSubject}
            className="whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-emerald-700" />
            Add Subject / Topic
          </Button>
          <Button
            size="sm"
            onClick={() => handleOpenCreateChapter()}
            className="whitespace-nowrap"
          >
            <Bookmark className="w-4 h-4" />
            Add Chapter
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Target Classes / Grades</p>
              <p className="text-2xl font-black text-gray-900 mt-1">{metrics.totalClasses}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
              <GraduationCap className="w-5 h-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-white border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Configured Topics / Subjects</p>
              <p className="text-2xl font-black text-emerald-700 mt-1">{metrics.totalSubjects}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-white border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Curriculum Chapters</p>
              <p className="text-2xl font-black text-blue-700 mt-1">{metrics.totalChapters}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700">
              <Bookmark className="w-5 h-5" />
            </div>
          </div>
        </Card>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center justify-between border-b border-gray-200 pb-3 flex-wrap gap-3">
        <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-1 rounded-lg text-xs font-semibold">
          {[
            { id: 'CLASSES', label: `Target Classes (${classes.length})`, icon: GraduationCap },
            { id: 'SUBJECTS', label: `Topics & Subjects (${subjects.length})`, icon: BookOpen },
            { id: 'CHAPTERS', label: `Chapters (${chapters.length})`, icon: Bookmark },
            { id: 'TREE', label: 'Hierarchy Explorer', icon: FolderTree },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg tab-btn-smooth transition-all ${
                  active
                    ? 'bg-white text-emerald-800 shadow-xs border border-gray-200 font-bold'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Global Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search classes, subjects, chapters..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-gray-200 text-xs focus:ring-1 focus:ring-emerald-600 bg-white"
          />
        </div>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: TARGET CLASSES & GRADE LEVELS */}
      {/* ============================================================ */}
      {activeTab === 'CLASSES' && (
        <div key="CLASSES" className="space-y-4 animate-tab-fade">
          <div className="flex items-center justify-between">
            <p className="text-xs text-gray-500">
              Classes and grade levels available when creating questions, uploading study notes, and student self-registration.
            </p>
            <Button size="sm" onClick={handleOpenCreateClass} className="text-xs flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Add Target Class
            </Button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 bg-white rounded-xl border border-gray-200 animate-pulse p-4" />
              ))}
            </div>
          ) : filteredClasses.length === 0 ? (
            <Card className="p-8 text-center bg-white border-dashed border-2 border-gray-200">
              <p className="text-sm font-semibold text-gray-700">No classes found matching search.</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {(() => {
                const visibleIds = filteredClasses.map((c) => c.id);
                return (
                  <BulkActionBar
                    totalCount={visibleIds.length}
                    selectedCount={selectedClassIds.filter((id) => visibleIds.includes(id)).length}
                    allSelected={
                      visibleIds.length > 0 && visibleIds.every((id) => selectedClassIds.includes(id))
                    }
                    onToggleSelectAll={() =>
                      setSelectedClassIds((prev) => toggleAllInList(prev, visibleIds))
                    }
                    onClearSelection={() => setSelectedClassIds([])}
                    onDeleteSelected={() => setBulkDeleteState({ open: true, tab: 'CLASSES' })}
                    itemLabel="target class"
                    loading={bulkDeleting}
                  />
                );
              })()}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredClasses.map((cls) => {
                const subCount = subjects.filter((s) => s.classLevel === cls.name).length;
                const isSelected = selectedClassIds.includes(cls.id);
                return (
                  <Card
                    key={cls.id}
                    className={`p-4 bg-white border flex flex-col justify-between hover:shadow-sm transition-all ${
                      isSelected ? 'ring-2 ring-red-400 border-red-300' : 'border-gray-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() =>
                              setSelectedClassIds((prev) => toggleIdInList(prev, cls.id))
                            }
                            aria-label={`Select class ${cls.name}`}
                            className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                          />
                          <span className="font-mono text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">
                          {cls.code || `PRIORITY #${cls.sortOrder}`}
                          </span>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            cls.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {cls.status}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-gray-900 flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4 text-emerald-700" />
                        {cls.name}
                      </h3>
                      <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                        {cls.description || 'Target academic stage configured in the system.'}
                      </p>

                      <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
                        <span className="font-medium text-emerald-800">
                          {subCount} Subjects Configured
                        </span>
                        <span className="text-gray-400">Order: #{cls.sortOrder}</span>
                      </div>
                    </div>

                    <div className="pt-3 mt-3 border-t border-gray-100 flex items-center justify-end gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenEditClass(cls)}
                        className="text-xs px-2.5 py-1 flex items-center gap-1"
                      >
                        <Edit2 className="w-3 h-3 text-gray-600" />
                        Edit
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        loading={deletingId === `class-${cls.id}`}
                        onClick={() => handleDeleteClass(cls)}
                        className="text-xs p-1"
                        title="Delete Class"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </Card>
                );
              })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: TOPICS & SUBJECTS */}
      {/* ============================================================ */}
      {activeTab === 'SUBJECTS' && (
        <div key="SUBJECTS" className="space-y-4 animate-tab-fade">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-xs font-semibold text-gray-500 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" />
                Filter by Class:
              </span>
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="p-1.5 text-xs rounded-lg border border-gray-200 bg-white font-medium"
              >
                <option value="ALL">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <Button size="sm" onClick={handleOpenCreateSubject} className="text-xs flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Add Subject / Topic
            </Button>
          </div>

          {filteredSubjects.length === 0 ? (
            <Card className="p-8 text-center bg-white border-dashed border-2 border-gray-200">
              <p className="text-sm font-semibold text-gray-700">No subjects found matching current filters.</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {(() => {
                const visibleIds = filteredSubjects.map((s) => s.id);
                return (
                  <BulkActionBar
                    totalCount={visibleIds.length}
                    selectedCount={selectedSubjectIds.filter((id) => visibleIds.includes(id)).length}
                    allSelected={
                      visibleIds.length > 0 && visibleIds.every((id) => selectedSubjectIds.includes(id))
                    }
                    onToggleSelectAll={() =>
                      setSelectedSubjectIds((prev) => toggleAllInList(prev, visibleIds))
                    }
                    onClearSelection={() => setSelectedSubjectIds([])}
                    onDeleteSelected={() => setBulkDeleteState({ open: true, tab: 'SUBJECTS' })}
                    itemLabel="subject"
                    loading={bulkDeleting}
                  />
                );
              })()}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredSubjects.map((sub) => {
                const isSelected = selectedSubjectIds.includes(sub.id);
                return (
                <Card
                  key={sub.id}
                  className={`p-4 bg-white border flex flex-col justify-between hover:shadow-sm transition-all ${
                    isSelected ? 'ring-2 ring-red-400 border-red-300' : 'border-gray-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() =>
                            setSelectedSubjectIds((prev) => toggleIdInList(prev, sub.id))
                          }
                          aria-label={`Select subject ${sub.name}`}
                          className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 flex items-center gap-1">
                          <GraduationCap className="w-3 h-3 text-emerald-700" />
                          {sub.classLevel || 'Universal Target'}
                        </span>
                      </div>
                      {sub.code && (
                        <span className="font-mono text-[10px] font-bold text-gray-400 bg-gray-50 px-1.5 py-0.5 rounded border border-gray-200">
                          {sub.code}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-gray-900">{sub.name}</h3>
                    {sub.course && (
                      <p className="text-[11px] font-medium text-blue-700 mt-0.5">
                        Program: {sub.course.name} ({sub.course.code})
                      </p>
                    )}
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                      {sub.description || 'Core academic topic.'}
                    </p>

                    <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
                      <span className="font-semibold text-gray-800 flex items-center gap-1">
                        <Bookmark className="w-3.5 h-3.5 text-blue-600" />
                        {sub.chapters?.length || 0} Chapters
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenCreateChapter(String(sub.id))}
                        className="text-[11px] text-emerald-700 hover:text-emerald-800 font-bold hover:underline flex items-center gap-0.5"
                      >
                        <Plus className="w-3 h-3" /> Add Chapter
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 mt-3 border-t border-gray-100 flex items-center justify-end gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEditSubject(sub)}
                      className="text-xs px-2.5 py-1 flex items-center gap-1"
                    >
                      <Edit2 className="w-3 h-3 text-gray-600" />
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={deletingId === `sub-${sub.id}`}
                      onClick={() => handleDeleteSubject(sub)}
                      className="text-xs p-1"
                      title="Delete Subject"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </Card>
                );
              })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: CHAPTERS */}
      {/* ============================================================ */}
      {activeTab === 'CHAPTERS' && (
        <div key="CHAPTERS" className="space-y-4 animate-tab-fade">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-gray-500 flex items-center gap-1">
                <Filter className="w-3.5 h-3.5" /> Filter:
              </span>
              <select
                value={filterClass}
                onChange={(e) => setFilterClass(e.target.value)}
                className="p-1.5 text-xs rounded-lg border border-gray-200 bg-white font-medium"
              >
                <option value="ALL">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={filterSubject}
                onChange={(e) => setFilterSubject(e.target.value)}
                className="p-1.5 text-xs rounded-lg border border-gray-200 bg-white font-medium"
              >
                <option value="ALL">All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name} ({s.classLevel || 'General'})
                  </option>
                ))}
              </select>
            </div>

            <Button size="sm" onClick={() => handleOpenCreateChapter()} className="text-xs flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" />
              Add Chapter
            </Button>
          </div>

          {filteredChapters.length === 0 ? (
            <Card className="p-8 text-center bg-white border-dashed border-2 border-gray-200">
              <p className="text-sm font-semibold text-gray-700">No chapters found matching current filters.</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {(() => {
                const visibleIds = filteredChapters.map((ch) => ch.id);
                return (
                  <BulkActionBar
                    totalCount={visibleIds.length}
                    selectedCount={selectedChapterIds.filter((id) => visibleIds.includes(id)).length}
                    allSelected={
                      visibleIds.length > 0 && visibleIds.every((id) => selectedChapterIds.includes(id))
                    }
                    onToggleSelectAll={() =>
                      setSelectedChapterIds((prev) => toggleAllInList(prev, visibleIds))
                    }
                    onClearSelection={() => setSelectedChapterIds([])}
                    onDeleteSelected={() => setBulkDeleteState({ open: true, tab: 'CHAPTERS' })}
                    itemLabel="chapter"
                    loading={bulkDeleting}
                  />
                );
              })()}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredChapters.map((ch) => {
                const isSelected = selectedChapterIds.includes(ch.id);
                return (
                <Card
                  key={ch.id}
                  className={`p-4 bg-white border flex flex-col justify-between hover:shadow-sm transition-all ${
                    isSelected ? 'ring-2 ring-red-400 border-red-300' : 'border-gray-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() =>
                            setSelectedChapterIds((prev) => toggleIdInList(prev, ch.id))
                          }
                          aria-label={`Select chapter ${ch.title}`}
                          className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                        <span className="font-mono text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">
                          Chapter #{ch.sortOrder}
                        </span>
                      </div>
                      <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                        {ch.subject?.name || 'Subject'}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-gray-900">{ch.title}</h3>
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                      {ch.description || 'Chapter study guide and assessment syllabus.'}
                    </p>

                    <div className="mt-2.5 text-[11px] text-gray-400">
                      Class Level: <strong>{ch.subject?.classLevel || 'General'}</strong>
                    </div>
                  </div>

                  <div className="pt-3 mt-3 border-t border-gray-100 flex items-center justify-end gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEditChapter(ch)}
                      className="text-xs px-2.5 py-1 flex items-center gap-1"
                    >
                      <Edit2 className="w-3 h-3 text-gray-600" />
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      loading={deletingId === `chap-${ch.id}`}
                      onClick={() => handleDeleteChapter(ch)}
                      className="text-xs p-1"
                      title="Delete Chapter"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </Card>
                );
              })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: HIERARCHY EXPLORER (TREE) */}
      {/* ============================================================ */}
      {activeTab === 'TREE' && (
        <div key="TREE" className="space-y-4 animate-tab-fade">
          <p className="text-xs text-gray-500">
            Interactive breakdown of the entire academic curriculum: Target Class / Grade Level &rarr; Topic / Subject &rarr; Chapters.
          </p>

          <Card className="p-6 bg-white border border-gray-200 space-y-4">
            {hierarchy?.classes?.map((cls) => {
              const isOpen = expandedClasses[cls.name];
              return (
                <div key={cls.id} className="border border-gray-200 rounded-xl overflow-hidden">
                  {/* Class Header */}
                  <div
                    onClick={() =>
                      setExpandedClasses((prev) => ({ ...prev, [cls.name]: !prev[cls.name] }))
                    }
                    className="p-3.5 bg-gray-50/80 hover:bg-gray-100 flex items-center justify-between cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-emerald-700" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-gray-400" />
                      )}
                      <GraduationCap className="w-4 h-4 text-emerald-700" />
                      <span className="font-bold text-sm text-gray-900">{cls.name}</span>
                      {cls.code && (
                        <span className="text-[10px] font-mono text-gray-400 bg-white px-1.5 py-0.5 rounded border border-gray-200">
                          {cls.code}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                        {cls.subjects.length} Subjects
                      </span>
                    </div>
                  </div>

                  {/* Subjects under Class */}
                  {isOpen && (
                    <div className="p-4 bg-white border-t border-gray-200 space-y-3">
                      {cls.subjects.length === 0 ? (
                        <div className="text-xs text-gray-400 italic p-2 flex items-center justify-between">
                          <span>No subjects configured for {cls.name} yet.</span>
                          <button
                            type="button"
                            onClick={() => {
                              handleOpenCreateSubject();
                              setSubjectForm((prev) => ({ ...prev, classLevel: cls.name }));
                            }}
                            className="text-xs text-emerald-700 font-bold hover:underline"
                          >
                            Add Subject
                          </button>
                        </div>
                      ) : (
                        cls.subjects.map((s) => {
                          const isSubOpen = expandedSubjects[s.id];
                          return (
                            <div key={s.id} className="border border-gray-150 rounded-lg p-3 bg-gray-50/40">
                              <div
                                onClick={() =>
                                  setExpandedSubjects((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                                }
                                className="flex items-center justify-between cursor-pointer"
                              >
                                <div className="flex items-center gap-2">
                                  {isSubOpen ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
                                  )}
                                  <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                                  <span className="font-semibold text-xs text-gray-800">{s.name}</span>
                                  {s.code && (
                                    <span className="text-[10px] font-mono text-gray-400">{s.code}</span>
                                  )}
                                </div>
                                <span className="text-[11px] text-gray-500 font-medium">
                                  {s.chapters.length} Chapters
                                </span>
                              </div>

                              {/* Chapters under Subject */}
                              {isSubOpen && (
                                <div className="mt-2.5 pt-2.5 border-t border-gray-200 pl-6 space-y-1.5 text-xs">
                                  {s.chapters.length === 0 ? (
                                    <div className="text-[11px] text-gray-400 italic flex items-center justify-between">
                                      <span>No chapters created yet.</span>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenCreateChapter(String(s.id))}
                                        className="text-emerald-700 font-bold hover:underline"
                                      >
                                        Add Chapter
                                      </button>
                                    </div>
                                  ) : (
                                    s.chapters.map((ch) => (
                                      <div
                                        key={ch.id}
                                        className="flex items-center justify-between text-gray-700 py-0.5"
                                      >
                                        <span className="flex items-center gap-1.5">
                                          <Bookmark className="w-3 h-3 text-blue-500" />
                                          <strong>Ch #{ch.sortOrder}:</strong> {ch.title}
                                        </span>
                                      </div>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </Card>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: CLASS LEVEL */}
      {/* ============================================================ */}
      <Modal
        isOpen={showClassModal}
        open={showClassModal}
        onClose={() => !savingClass && setShowClassModal(false)}
        title={editingClass ? `Edit Class: ${editingClass.name}` : 'Create Target Class / Grade Level'}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveClass} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-gray-700 mb-1">
              Class / Grade Level Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Class 10, Grade 12, Pre-Engineering..."
              value={classForm.name}
              onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-semibold focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Class Code</label>
              <input
                type="text"
                placeholder="e.g. CLS-10"
                value={classForm.code}
                onChange={(e) => setClassForm({ ...classForm, code: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">Sort Priority</label>
              <input
                type="number"
                min="1"
                placeholder="1"
                value={classForm.sortOrder}
                onChange={(e) => setClassForm({ ...classForm, sortOrder: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-medium"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">Description (Optional)</label>
            <textarea
              rows={2}
              placeholder="Academic level summary..."
              value={classForm.description}
              onChange={(e) => setClassForm({ ...classForm, description: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
            />
          </div>

          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingClass}
              onClick={() => setShowClassModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingClass}>
              Save Target Class
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL: TOPIC / SUBJECT */}
      {/* ============================================================ */}
      <Modal
        isOpen={showSubjectModal}
        open={showSubjectModal}
        onClose={() => !savingSubject && setShowSubjectModal(false)}
        title={editingSubject ? `Edit Subject: ${editingSubject.name}` : 'Create Topic / Subject'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveSubject} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-gray-700 mb-1">
              Subject / Topic Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Mathematics, Physical Science, History..."
              value={subjectForm.name}
              onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-semibold focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Target Class Level</label>
              <select
                value={subjectForm.classLevel}
                onChange={(e) => setSubjectForm({ ...subjectForm, classLevel: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-medium"
              >
                <option value="">Universal / All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Subject Code</label>
              <input
                type="text"
                placeholder="e.g. MATH-10"
                value={subjectForm.code}
                onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono"
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">Link to Course Program (Optional)</label>
            <select
              value={subjectForm.courseId}
              onChange={(e) => setSubjectForm({ ...subjectForm, courseId: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-medium"
            >
              <option value="">Standalone / System-Wide</option>
              {courses.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">Description (Optional)</label>
            <textarea
              rows={2}
              placeholder="Subject syllabus overview..."
              value={subjectForm.description}
              onChange={(e) => setSubjectForm({ ...subjectForm, description: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
            />
          </div>

          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingSubject}
              onClick={() => setShowSubjectModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingSubject}>
              Save Subject
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL: CHAPTER */}
      {/* ============================================================ */}
      <Modal
        isOpen={showChapterModal}
        open={showChapterModal}
        onClose={() => !savingChapter && setShowChapterModal(false)}
        title={editingChapter ? `Edit Chapter: ${editingChapter.title}` : 'Create Chapter'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveChapter} className="space-y-4 text-xs">
          <div>
            <label className="block font-bold text-gray-700 mb-1">
              Parent Subject / Topic <span className="text-red-500">*</span>
            </label>
            <select
              required
              value={chapterForm.subjectId}
              onChange={(e) => setChapterForm({ ...chapterForm, subjectId: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-medium"
            >
              <option value="" disabled>-- Select Subject --</option>
              {subjects.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name} ({s.classLevel || 'General'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">
              Chapter Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Chapter 1: Real Numbers & Polynomials"
              value={chapterForm.title}
              onChange={(e) => setChapterForm({ ...chapterForm, title: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-semibold focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Chapter Number / Sequence</label>
              <input
                type="number"
                min="1"
                placeholder="1"
                value={chapterForm.sortOrder}
                onChange={(e) => setChapterForm({ ...chapterForm, sortOrder: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-medium"
              />
            </div>
            <div>
              <label className="block font-bold text-gray-700 mb-1">Status</label>
              <select
                value={chapterForm.status}
                onChange={(e) => setChapterForm({ ...chapterForm, status: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-medium"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-gray-700 mb-1">Description (Optional)</label>
            <textarea
              rows={2}
              placeholder="Chapter breakdown and learning outcomes..."
              value={chapterForm.description}
              onChange={(e) => setChapterForm({ ...chapterForm, description: e.target.value })}
              className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
            />
          </div>

          <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={savingChapter}
              onClick={() => setShowChapterModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={savingChapter}>
              Save Chapter
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Curriculum Delete Modal */}
      {bulkDeleteState.open && (
        <DeleteConfirmModal
          isOpen={bulkDeleteState.open}
          onClose={() => !bulkDeleting && setBulkDeleteState({ open: false, tab: '' })}
          onConfirm={handleBulkDeleteCurriculum}
          title={
            bulkDeleteState.tab === 'CLASSES'
              ? `Delete ${selectedClassIds.length} Target Class(es)`
              : bulkDeleteState.tab === 'SUBJECTS'
              ? `Delete ${selectedSubjectIds.length} Subject(s)`
              : `Delete ${selectedChapterIds.length} Chapter(s)`
          }
          itemName={
            bulkDeleteState.tab === 'CLASSES'
              ? `${selectedClassIds.length} selected target class(es)`
              : bulkDeleteState.tab === 'SUBJECTS'
              ? `${selectedSubjectIds.length} selected subject(s)`
              : `${selectedChapterIds.length} selected chapter(s)`
          }
          itemType="curriculum items"
          warningText="Deleting these curriculum items will remove them from the taxonomy hierarchy."
          loading={bulkDeleting}
        />
      )}

      <ConfirmModal
        isOpen={confirmDialog.open}
        onClose={() => !deletingId && setConfirmDialog((prev) => ({ ...prev, open: false }))}
        onConfirm={() => confirmDialog.onConfirm?.()}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        loading={Boolean(deletingId)}
      />

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType={
          activeTab === 'SUBJECTS'
            ? 'curriculum-subjects'
            : activeTab === 'CHAPTERS'
            ? 'curriculum-chapters'
            : 'curriculum-classes'
        }
        allowSectionSwitch
        title="Bulk Upload Academic Curriculum (Excel / CSV)"
        contextOptions={{ courses, classes, subjects }}
        onSuccess={loadAllData}
      />
    </div>
  );
}
