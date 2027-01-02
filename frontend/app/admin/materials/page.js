// ============================================================
// LSC ExamHub - Admin Study Materials & LMS Uploads
// Categorized by Class, Course, and Topic with Role-Based Deletions
// Admin Direct Delete & Teacher/Controller Deletion Request Workflow
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import notify from '../../../lib/notify';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import MaterialPreviewModal from '../../../components/materials/MaterialPreviewModal';
import TopicSubjectDropdown from '../../../components/ui/TopicSubjectDropdown';
import BulkUploadPanel from '../../../components/ui/BulkUploadPanel';
import { autoArrangeMaterials } from '../../../lib/bookAutoArranger';
import { analyzeLinkSafety, inspectTextForVulgarLinks } from '../../../lib/linkSafety';
import {
  FileText,
  Upload,
  Trash2,
  Eye,
  Download,
  Plus,
  Search,
  GraduationCap,
  BookOpen,
  Bookmark,
  Layers,
  Send,
  Inbox,
  AlertTriangle,
  XCircle,
  CheckCircle,
  Clock,
  BookMarked,
  Library,
  FileSpreadsheet,
  Link2,
} from 'lucide-react';

const DEFAULT_CLASS_OPTIONS = [
  { value: 'ALL', label: 'All Classes' },
  { value: 'Class 1', label: 'Class 1' },
  { value: 'Class 2', label: 'Class 2' },
  { value: 'Class 3', label: 'Class 3' },
  { value: 'Class 4', label: 'Class 4' },
  { value: 'Class 5', label: 'Class 5' },
  { value: 'Class 6', label: 'Class 6' },
  { value: 'Class 7', label: 'Class 7' },
  { value: 'Class 8', label: 'Class 8' },
  { value: 'Class 9', label: 'Class 9' },
  { value: 'Class 10', label: 'Class 10' },
  { value: 'Class 11', label: 'Class 11' },
  { value: 'Class 12', label: 'Class 12' },
  { value: 'Undergraduate', label: 'Undergraduate' },
  { value: 'Competitive', label: 'Competitive' },
];

export default function AdminMaterialsPage() {
  const { user } = useAuth();
  const isAdmin = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(user?.role);
  const isStaff = ['TEACHER', 'EXAM_CONTROLLER'].includes(user?.role);

  const [materials, setMaterials] = useState([]);
  const [courses, setCourses] = useState([]);
  const [availableClasses, setAvailableClasses] = useState(DEFAULT_CLASS_OPTIONS);
  const [curriculumSubjects, setCurriculumSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvText, setCsvText] = useState('');
  const [csvDefaults, setCsvDefaults] = useState({
    courseId: '',
    classLevel: 'Class 5',
    topic: '',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [topicFilter, setTopicFilter] = useState('ALL');
  const [selectedPartFilter, setSelectedPartFilter] = useState('ALL');

  // Deletion Request & Direct Delete States
  const [deletionRequests, setDeletionRequests] = useState([]);
  const [showRequestsModal, setShowRequestsModal] = useState(false);
  const [requestTarget, setRequestTarget] = useState(null);
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [rejectingRequestId, setRejectingRequestId] = useState(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [requestFilterStatus, setRequestFilterStatus] = useState('ALL');
  const [selectedMaterialIds, setSelectedMaterialIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [materialConfirmAction, setMaterialConfirmAction] = useState(null);
  const [confirmActionLoading, setConfirmActionLoading] = useState(false);

  const [previewMaterial, setPreviewMaterial] = useState(null);
  const [uploadError, setUploadError] = useState('');

  const [form, setForm] = useState({
    courseId: '',
    classLevel: 'Class 5',
    topic: 'History',
    title: '',
    description: '',
    type: 'PDF',
    uploadMode: 'FILE', // 'FILE' | 'LINK'
    linkUrl: '',
    isDownloadable: true,
    file: null,
  });

  const loadData = async () => {
    try {
      const [matRes, courseRes, reqRes, curClsRes, curSubRes] = await Promise.all([
        api.get('/materials', {}, { bypassCache: true }),
        api.get('/courses', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/deletion-requests?contentType=MATERIAL', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/curriculum/classes', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/curriculum/subjects', {}, { bypassCache: true }).catch(() => ({ data: [] })),
      ]);
      if (matRes.success && matRes.data) setMaterials(matRes.data);
      if (courseRes.success && courseRes.data) {
        setCourses(courseRes.data);
        if (courseRes.data.length > 0 && !form.courseId) {
          setForm(prev => ({ ...prev, courseId: String(courseRes.data[0].id) }));
        }
      }
      if (reqRes.success && reqRes.data) {
        setDeletionRequests(reqRes.data);
      }
      if (curClsRes.success && Array.isArray(curClsRes.data) && curClsRes.data.length > 0) {
        const dynamicClasses = [
          { value: 'ALL', label: 'All Classes' },
          ...curClsRes.data.map(c => ({ value: c.name, label: c.name })),
        ];
        setAvailableClasses(dynamicClasses);
      }
      if (curSubRes.success && Array.isArray(curSubRes.data)) {
        setCurriculumSubjects(curSubRes.data);
      }
    } catch (err) {
      console.error('Failed to load materials:', err);
    } finally {
      setLoading(false);
    }
  };

  const loadRequestsOnly = async () => {
    try {
      const res = await api.get('/deletion-requests?contentType=MATERIAL');
      if (res.success && res.data) {
        setDeletionRequests(res.data);
      }
    } catch (err) {
      console.error('Failed to reload requests:', err);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDownloadSampleMaterialCsv = () => {
    const sample = [
      'title,courseCode,classLevel,topic,type,fileUrl,description,isDownloadable',
      '"Chapter 1: Number Systems Notes",CS-2026,Class 10,Mathematics,PDF,https://example.com/notes/ch1.pdf,"Comprehensive chapter summary & formulas",true',
      '"Indian History Timeline Video",CS-2026,Class 10,History,VIDEO,https://example.com/videos/history-1,"Recorded lecture walkthrough",false',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'course_materials_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkCsvUpload = async (e) => {
    e.preventDefault();
    if (!csvFile && !csvText.trim()) {
      notify('Please select a CSV file or paste CSV content.');
      return;
    }
    if (csvText.trim()) {
      const csvSafety = inspectTextForVulgarLinks(csvText);
      if (!csvSafety.safe) {
        notify(csvSafety.reason || 'Bulk CSV contains a vulgar or inappropriate link and was automatically rejected.');
        return;
      }
    }
    setCsvImporting(true);
    try {
      let res;
      if (csvFile) {
        const fd = new FormData();
        fd.append('csvFile', csvFile);
        if (csvDefaults.courseId || form.courseId) fd.append('courseId', csvDefaults.courseId || form.courseId);
        if (csvDefaults.classLevel) fd.append('classLevel', csvDefaults.classLevel);
        if (csvDefaults.topic) fd.append('topic', csvDefaults.topic);
        res = await api.post('/materials/bulk-csv', fd);
      } else {
        res = await api.post('/materials/bulk-csv', {
          csvText,
          courseId: csvDefaults.courseId || form.courseId || null,
          classLevel: csvDefaults.classLevel || null,
          topic: csvDefaults.topic || null,
        });
      }
      if (res?.success) {
        notify(res.message || 'Course materials uploaded from CSV successfully!');
        setShowCsvModal(false);
        setCsvFile(null);
        setCsvText('');
        loadData();
      }
    } catch (err) {
      notify(err.message || 'Bulk CSV upload failed.');
    } finally {
      setCsvImporting(false);
    }
  };

  const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
  const MAX_IMAGE_BYTES = 1 * 1024 * 1024; // 1 MB

  const handleMaterialFileChange = (e) => {
    const picked = e.target.files?.[0];
    setUploadError('');
    if (!picked) {
      setForm({ ...form, file: null });
      return;
    }

    const name = (picked.name || '').toLowerCase();
    const mime = (picked.type || '').toLowerCase();
    const isPdf = mime === 'application/pdf' || name.endsWith('.pdf');
    const isImage = mime.startsWith('image/') || /\.(jpg|jpeg|png|webp)$/i.test(name);

    if (!isPdf && !isImage) {
      setUploadError('Only PDF notes (max 10 MB) or Images (max 1 MB) are allowed for file upload.');
      e.target.value = '';
      setForm({ ...form, file: null });
      return;
    }
    if (isPdf && picked.size > MAX_PDF_BYTES) {
      setUploadError(`Selected PDF is ${(picked.size / (1024 * 1024)).toFixed(2)} MB. Maximum allowed size for PDF notes is 10 MB.`);
      e.target.value = '';
      setForm({ ...form, file: null });
      return;
    }
    if (isImage && picked.size > MAX_IMAGE_BYTES) {
      setUploadError(`Selected image is ${(picked.size / (1024 * 1024)).toFixed(2)} MB. Maximum allowed size for images is 1 MB.`);
      e.target.value = '';
      setForm({ ...form, file: null });
      return;
    }

    setForm({
      ...form,
      file: picked,
      type: isImage ? 'IMAGE' : 'PDF',
    });
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    setUploadError('');

    if (form.uploadMode === 'FILE' && !form.file) {
      setUploadError('Please select a PDF (max 10 MB) or Image (max 1 MB) file to upload.');
      return;
    }
    if (form.uploadMode === 'LINK') {
      const trimmedLink = (form.linkUrl || '').trim();
      if (!trimmedLink) {
        setUploadError('Please enter a valid PDF or Image link URL.');
        return;
      }
      const linkSafety = analyzeLinkSafety(trimmedLink);
      if (!linkSafety.safe) {
        setUploadError(linkSafety.reason || 'Vulgar or inappropriate links are automatically rejected.');
        return;
      }
      try {
        const parsed = new URL(trimmedLink);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          throw new Error('Link URL must begin with https:// or http://.');
        }
      } catch (urlErr) {
        setUploadError(urlErr.message || 'Please enter a valid http:// or https:// URL.');
        return;
      }
    }
    const textSafety = inspectTextForVulgarLinks(`${form.title || ''} ${form.description || ''}`);
    if (!textSafety.safe) {
      setUploadError(textSafety.reason || 'Vulgar or inappropriate link detected in material details.');
      return;
    }

    setUploading(true);

    try {
      const formData = new FormData();
      if (form.courseId) formData.append('courseId', form.courseId);
      formData.append('classLevel', form.classLevel || '');
      formData.append('topic', form.topic || '');
      formData.append('title', form.title);
      formData.append('description', form.description);
      formData.append('type', form.type);
      formData.append('isDownloadable', String(form.isDownloadable));
      if (form.uploadMode === 'FILE' && form.file) {
        formData.append('materialFile', form.file);
      } else if (form.uploadMode === 'LINK' && form.linkUrl.trim()) {
        formData.append('linkUrl', form.linkUrl.trim());
      }

      const res = await api.post('/materials', formData);
      if (res.success) {
        setShowUploadModal(false);
        setUploadError('');
        setForm({
          ...form,
          title: '',
          description: '',
          topic: 'History',
          uploadMode: 'FILE',
          linkUrl: '',
          file: null,
        });
        loadData();
      }
    } catch (err) {
      const msg = err.message || 'Upload failed.';
      setUploadError(msg);
      notify(msg);
    } finally {
      setUploading(false);
    }
  };

  // Direct Delete by Super Admin / Admin
  const handleDeleteDirect = (id, title) => {
    setMaterialConfirmAction({ mode: 'direct', id, title });
  };

  const handleBulkDeleteMaterials = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedMaterialIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'materials',
        ids: selectedMaterialIds,
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        notify(res.message || 'Selected study materials processed.');
        setBulkDeleteOpen(false);
        setSelectedMaterialIds([]);
        loadData();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Bulk deletion failed.');
    } finally {
      setBulkDeleting(false);
    }
  };

  // Submit Deletion Request by Teacher / Exam Controller
  const handleSubmitDeletionRequest = async (e) => {
    e.preventDefault();
    if (!requestTarget || !requestReason.trim()) return;
    setSubmittingRequest(true);

    try {
      const res = await api.post('/deletion-requests', {
        contentType: 'MATERIAL',
        contentId: requestTarget.id,
        reason: requestReason.trim(),
      });
      if (res.success) {
        notify('Material deletion request submitted to administration successfully.');
        setRequestTarget(null);
        setRequestReason('');
        loadRequestsOnly();
      }
    } catch (err) {
      notify(err.message || 'Failed to submit deletion request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  // Admin Approve Request
  const handleApproveRequest = (reqId) => {
    setMaterialConfirmAction({ mode: 'approveRequest', reqId });
  };

  const handleConfirmMaterialAction = async () => {
    if (!materialConfirmAction) return;
    setConfirmActionLoading(true);
    try {
      if (materialConfirmAction.mode === 'direct') {
        await api.delete(`/materials/${materialConfirmAction.id}`);
        await loadData();
      } else if (materialConfirmAction.mode === 'approveRequest') {
        const res = await api.post(`/deletion-requests/${materialConfirmAction.reqId}/approve`, {
          reviewNotes: 'Approved and deleted by Administrator.',
        });
        if (res?.success) {
          await loadData();
        }
      }
      setMaterialConfirmAction(null);
    } catch (err) {
      notify(err?.message || 'Action failed.');
    } finally {
      setConfirmActionLoading(false);
    }
  };

  // Admin Reject Request
  const handleRejectRequest = async () => {
    if (!rejectingRequestId) return;
    try {
      const res = await api.post(`/deletion-requests/${rejectingRequestId}/reject`, {
        rejectionReason: rejectionReason.trim() || 'Study material must remain active in the academic repository.',
      });
      if (res.success) {
        setRejectingRequestId(null);
        setRejectionReason('');
        loadRequestsOnly();
      }
    } catch (err) {
      notify(err.message || 'Failed to reject request.');
    }
  };

  // Distinct topics merged from curriculum subjects and uploaded materials
  const availableTopics = Array.from(
    new Set([
      ...curriculumSubjects.map(s => s.name),
      ...materials.map(m => m.topic),
    ].filter(Boolean))
  );

  const handleSubjectAdded = (newSubj) => {
    if (!newSubj) return;
    setCurriculumSubjects(prev => (
      prev.some(s => String(s.id) === String(newSubj.id) || s.name.toLowerCase() === newSubj.name.toLowerCase())
        ? prev
        : [...prev, newSubj]
    ));
  };
  const pendingRequestsCount = deletionRequests.filter(r => r.status === 'PENDING').length;

  const pendingDeletionMap = useMemo(() => {
    const map = new Map();
    deletionRequests
      .filter((r) => r.status === 'PENDING')
      .forEach((r) => {
        map.set(r.contentId, r);
      });
    return map;
  }, [deletionRequests]);

  const filteredMaterials = materials.filter((m) => {
    if (classFilter !== 'ALL' && m.classLevel !== classFilter) return false;
    if (courseFilter !== 'ALL' && String(m.courseId) !== String(courseFilter)) return false;
    if (topicFilter !== 'ALL' && m.topic !== topicFilter) return false;
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      const matchTitle = m.title?.toLowerCase().includes(q);
      const matchTopic = m.topic?.toLowerCase().includes(q);
      const matchDesc = m.description?.toLowerCase().includes(q);
      if (!matchTitle && !matchTopic && !matchDesc) return false;
    }
    return true;
  });

  const arranged = useMemo(() => {
    return autoArrangeMaterials(filteredMaterials);
  }, [filteredMaterials]);

  const displayBooks = useMemo(() => {
    let result = arranged.books;
    if (selectedPartFilter !== 'ALL') {
      result = result
        .map((b) => ({
          ...b,
          parts: b.parts.filter((p) => String(p.partNumber) === String(selectedPartFilter)),
        }))
        .filter((b) => b.parts.length > 0);
    }
    return result;
  }, [arranged, selectedPartFilter]);

  const availablePartNumbers = useMemo(() => {
    const set = new Set();
    arranged.books.forEach((b) => {
      b.parts.forEach((p) => set.add(p.partNumber));
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [arranged]);

  const filteredRequests = deletionRequests.filter((r) => {
    if (requestFilterStatus !== 'ALL' && r.status !== requestFilterStatus) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Study Materials & Notes Delivery</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Organized and served to students strictly categorized by enrolled <strong>Class</strong>, <strong>Course</strong>, and <strong>Topic</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Deletion Requests Review Button */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowRequestsModal(true)}
            className="relative border-amber-300 text-amber-900 hover:bg-amber-50"
          >
            <Inbox className="w-4 h-4 mr-1.5 text-amber-700" />
            <span>{isAdmin ? 'Deletion Requests' : 'My Requests'}</span>
            {pendingRequestsCount > 0 && (
              <span className="ml-1.5 px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-extrabold animate-pulse">
                {pendingRequestsCount}
              </span>
            )}
          </Button>

          <Button variant="outline" size="sm" onClick={() => setShowCsvModal(true)}>
            <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-700" />
            Bulk Upload (Excel / CSV)
          </Button>
          <Button size="sm" onClick={() => setShowUploadModal(true)}>
            <Upload className="w-4 h-4 mr-1.5" />
            Upload Study Material
          </Button>
        </div>
      </div>

      {/* Categorization & Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="relative max-w-sm w-full">
            <input
              type="text"
              placeholder="Search title, description, or topic..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
            />
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          </div>

          <div className="flex items-center gap-3 text-xs text-gray-500">
            <span>
              Showing <strong className="text-gray-900">{filteredMaterials.length}</strong> items
            </span>
            {(classFilter !== 'ALL' || courseFilter !== 'ALL' || topicFilter !== 'ALL' || searchTerm) && (
              <button
                onClick={() => {
                  setClassFilter('ALL');
                  setCourseFilter('ALL');
                  setTopicFilter('ALL');
                  setSearchTerm('');
                }}
                className="text-emerald-700 hover:underline font-semibold"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Dynamic Dropdowns for Class, Course, Topic */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-gray-100 text-xs">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="w-full py-1.5 px-2.5 border border-gray-300 rounded-lg bg-white text-xs font-medium focus:ring-1 focus:ring-emerald-600"
            >
              {availableClasses.map(c => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="w-full py-1.5 px-2.5 border border-gray-300 rounded-lg bg-white text-xs font-medium focus:ring-1 focus:ring-emerald-600"
            >
              <option value="ALL">All Courses & Programs</option>
              {courses.map(c => (
                <option key={c.id} value={String(c.id)}>{c.name} ({c.code})</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-emerald-700 flex-shrink-0" />
            <select
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="w-full py-1.5 px-2.5 border border-gray-300 rounded-lg bg-white text-xs font-medium focus:ring-1 focus:ring-emerald-600"
            >
              <option value="ALL">All Topics & Chapters</option>
              {availableTopics.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Part Navigation Tabs */}
      {availablePartNumbers.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Book Parts:</span>
          <button
            type="button"
            onClick={() => setSelectedPartFilter('ALL')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all ${
              selectedPartFilter === 'ALL'
                ? 'bg-emerald-700 text-white font-bold shadow-xs'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            All Parts ({arranged.totalParts})
          </button>
          {availablePartNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setSelectedPartFilter(String(num))}
              className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
                String(selectedPartFilter) === String(num)
                  ? 'bg-emerald-700 text-white font-bold shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Part {num}
            </button>
          ))}
        </div>
      )}

      {/* Auto-Arranged Materials by Book & Part Cards */}
      {displayBooks.length === 0 ? (
        <Card className="p-8 text-center text-gray-500 bg-white border-gray-200">
          <FileText className="w-8 h-8 text-gray-400 mx-auto mb-2 opacity-50" />
          <p className="font-semibold text-gray-800">No study materials matching filters.</p>
          <p className="text-xs text-gray-500 mt-1">Try switching Class, Course, Topic, or Part selections.</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {isAdmin && (() => {
            const visibleIds = displayBooks.flatMap((b) =>
              b.parts.flatMap((p) =>
                p.items
                  .filter(
                    (m) => user?.role !== 'BRANCH_ADMIN' || Number(m.branchId) === Number(user?.branchId)
                  )
                  .map((m) => m.id)
              )
            );
            if (visibleIds.length === 0) return null;
            return (
              <BulkActionBar
                totalCount={visibleIds.length}
                selectedCount={selectedMaterialIds.filter((id) => visibleIds.includes(id)).length}
                allSelected={
                  visibleIds.length > 0 && visibleIds.every((id) => selectedMaterialIds.includes(id))
                }
                onToggleSelectAll={() =>
                  setSelectedMaterialIds((prev) => toggleAllInList(prev, visibleIds))
                }
                onClearSelection={() => setSelectedMaterialIds([])}
                onDeleteSelected={() => setBulkDeleteOpen(true)}
                itemLabel="study material"
                loading={bulkDeleting}
              />
            );
          })()}
          <div className="space-y-8">
          {displayBooks.map((book) => (
            <div key={book.bookId} className="space-y-4">
              {/* Book Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b-2 border-emerald-700/20">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-emerald-800 text-white flex items-center justify-center font-extrabold text-xs shadow-xs">
                    {book.bookCode.slice(0, 3)}
                  </span>
                  <div>
                    <h2 className="text-base font-extrabold text-gray-900 tracking-tight">
                      {book.bookTitle}
                    </h2>
                    <span className="text-[11px] text-gray-500">
                      Curriculum Book • {book.parts.length} Sequential Part(s)
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="purple" size="sm">
                    {book.classLevel}
                  </Badge>
                  <span className="text-xs text-emerald-800 font-bold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    {book.totalItems} Materials
                  </span>
                </div>
              </div>

              {/* Arranged Parts for this Book */}
              <div className="grid grid-cols-1 gap-6">
                {book.parts.map((part) => (
                  <Card
                    key={part.partId}
                    className={`border-2 ${part.theme.accentBorder} bg-white shadow-xs overflow-hidden transition-all`}
                  >
                    {/* Part Card Header */}
                    <div
                      className={`p-4 sm:p-5 bg-gradient-to-r ${part.theme.gradient} border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[11px] font-extrabold px-2.5 py-0.5 rounded border ${part.theme.badgeBg} ${part.theme.badgeText} ${part.theme.badgeBorder}`}
                          >
                            {part.partBadge}
                          </span>
                          <span className="text-[11px] text-gray-500 font-semibold">
                            Module & Unit Division
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-gray-900">{part.partTitle}</h3>
                        {part.topic && (
                          <div className="flex items-center gap-1.5 text-xs text-gray-600 pt-0.5">
                            <Bookmark className={`w-3.5 h-3.5 ${part.theme.iconColor}`} />
                            <span className="font-medium">Chapter Focus: {part.topic}</span>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-xs font-bold text-gray-700 bg-white px-3 py-1 rounded-lg border border-gray-200 shadow-2xs">
                          {part.itemCount} {part.itemCount === 1 ? 'Item' : 'Items'} • {part.totalSizeFormatted}
                        </span>
                      </div>
                    </div>

                    {/* Part Card Body: Nested Material Cards */}
                    <div className="p-4 sm:p-6 bg-gray-50/50">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {part.items.map((m) => {
                          const canSelectMaterial =
                            isAdmin &&
                            (user?.role !== 'BRANCH_ADMIN' || Number(m.branchId) === Number(user?.branchId));
                          const isMSelected = selectedMaterialIds.includes(m.id);
                          return (
                          <Card
                            key={m.id}
                            className={`p-4 border-gray-200 bg-white flex flex-col justify-between shadow-xs transition-all ${
                              isMSelected ? 'ring-2 ring-red-400 border-red-300' : ''
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between mb-2.5 gap-2">
                                <div className="flex items-center gap-2">
                                  {canSelectMaterial && (
                                    <input
                                      type="checkbox"
                                      checked={isMSelected}
                                      onChange={() =>
                                        setSelectedMaterialIds((prev) => toggleIdInList(prev, m.id))
                                      }
                                      aria-label={`Select material ${m.title}`}
                                      className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                                    />
                                  )}
                                  <Badge variant="info" size="sm">{m.type}</Badge>
                                </div>
                                {pendingDeletionMap.has(m.id) && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse">
                                    <Clock className="w-3 h-3 text-amber-700" />
                                    <span>Deletion Pending Review</span>
                                  </span>
                                )}
                                <span className="text-[10px] font-mono text-gray-400">
                                  {m.fileSize
                                    ? m.fileSize >= 1024 * 1024
                                      ? `${(m.fileSize / 1024 / 1024).toFixed(2)} MB`
                                      : `${Math.ceil(m.fileSize / 1024)} KB`
                                    : 'Link Resource'}
                                </span>
                              </div>

                              <h4 className="text-xs font-bold text-gray-900 leading-snug mb-1.5">{m.title}</h4>
                              <p className="text-[11px] text-gray-500 mb-3 line-clamp-2">{m.description}</p>

                              <div className="p-2 bg-gray-50 rounded-lg text-[10px] space-y-1 text-gray-600 border border-gray-100 mb-3">
                                <div className="flex justify-between">
                                  <span className="text-gray-400">Curriculum:</span>
                                  <span className="font-semibold text-gray-800">{m.classLevel || 'All Classes'}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-400">Downloads:</span>
                                  <span className={`font-bold ${m.isDownloadable ? 'text-emerald-700' : 'text-gray-500'}`}>
                                    {m.isDownloadable ? 'Allowed' : 'Preview Only'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Card Footer: Preview + Role-based Deletion */}
                            <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-gray-400">
                                  {new Date(m.createdAt).toLocaleDateString()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPreviewMaterial(m)}
                                  className="text-emerald-700 hover:text-emerald-900 text-[11px] font-bold inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Open</span>
                                </button>
                              </div>

                              <div className="flex items-center gap-2">
                                {pendingDeletionMap.has(m.id) && isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => handleApproveRequest(pendingDeletionMap.get(m.id).id)}
                                    className="text-xs text-emerald-700 hover:text-emerald-900 font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-colors"
                                  >
                                    <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>Approve Request</span>
                                  </button>
                                )}
                                {isAdmin ? (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteDirect(m.id, m.title)}
                                    className="text-red-600 hover:text-red-800 text-[11px] font-semibold flex items-center gap-1 px-2 py-1 rounded hover:bg-red-50 transition-colors"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Archive / Delete</span>
                                  </button>
                                ) : isStaff ? (
                                  pendingDeletionMap.has(m.id) ? (
                                    <span className="text-[11px] text-amber-700 font-semibold bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200 flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      <span>Deletion Request Pending</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRequestTarget(m);
                                        setRequestReason('');
                                      }}
                                      className="text-amber-700 hover:text-amber-900 text-[11px] font-semibold flex items-center gap-1 px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 border border-amber-200 transition-colors"
                                    >
                                      <Send className="w-3 h-3 text-amber-600" />
                                      <span>Request Deletion</span>
                                    </button>
                                  )
                                ) : null}
                              </div>
                            </div>
                          </Card>
                          );
                        })}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
          </div>
        </div>
      )}

      {/* Bulk Excel & CSV Upload Modal for Course Materials */}
      {showCsvModal && (
        <Modal
          isOpen={showCsvModal}
          onClose={() => !csvImporting && setShowCsvModal(false)}
          title="Bulk Upload Study Materials (Excel / CSV)"
          maxWidth="max-w-3xl"
        >
          <BulkUploadPanel
            entityType="materials"
            existingCount={materials.length}
            itemLabel="materials"
            contextOptions={{
              courses,
              classes: availableClasses,
              subjects: curriculumSubjects,
            }}
            onSuccess={loadData}
            onClose={() => setShowCsvModal(false)}
          />
        </Modal>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <Modal
          isOpen={showUploadModal}
          onClose={() => setShowUploadModal(false)}
          title="Upload New Study Material"
        >
          <form onSubmit={handleUpload} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Target Class / Grade"
                required
                value={form.classLevel}
                onChange={(e) => setForm({ ...form, classLevel: e.target.value })}
                options={availableClasses.filter(c => c.value !== 'ALL')}
              />

              <div>
                <TopicSubjectDropdown
                  label="Topic / Subject"
                  required
                  value={form.topic}
                  onChange={(topicName, subj) => setForm({ ...form, topic: topicName, subjectId: subj?.id || form.subjectId })}
                  subjects={curriculumSubjects}
                  existingTopics={availableTopics}
                  classLevel={form.classLevel}
                  courseId={form.courseId}
                  availableClasses={availableClasses}
                  onSubjectAdded={handleSubjectAdded}
                  helperText="Select from dropdown or add a new subject first if not listed."
                />
              </div>
            </div>

            <Select
              label="Select Academic Course"
              required
              placeholder="Select a course..."
              value={form.courseId}
              onChange={(e) => setForm({ ...form, courseId: e.target.value })}
              options={courses.map((c) => ({
                value: String(c.id),
                label: `${c.name} (${c.code})${c.branch?.name ? ` — ${c.branch.name}` : c.scope === 'GLOBAL' ? ' — Global' : ''}`,
              }))}
            />

            <Input
              label="Material / Chapter Title"
              required
              placeholder="e.g. Chapter 5: Indian Freedom Struggle Notes"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />

            <div>
              <label className="block text-gray-700 font-bold mb-1">Description / Key Notes:</label>
              <textarea
                rows={3}
                placeholder="Summary of topics covered in this document..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-gray-800">Resource Source</span>
                <div className="inline-flex rounded-lg bg-white border border-gray-300 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => { setUploadError(''); setForm({ ...form, uploadMode: 'FILE', linkUrl: '' }); }}
                    className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 ${
                      form.uploadMode === 'FILE' ? 'bg-emerald-700 text-white' : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <Upload className="w-3 h-3" />
                    Upload File
                  </button>
                  <button
                    type="button"
                    onClick={() => { setUploadError(''); setForm({ ...form, uploadMode: 'LINK', file: null }); }}
                    className={`px-2.5 py-1 rounded-md font-semibold flex items-center gap-1 ${
                      form.uploadMode === 'LINK' ? 'bg-emerald-700 text-white' : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                    PDF / Image Link
                  </button>
                </div>
              </div>

              {form.uploadMode === 'FILE' ? (
                <div>
                  <label className="block text-gray-700 font-bold mb-1">
                    Select PDF Note (Max 10 MB) or Image (Max 1 MB)
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                    onChange={handleMaterialFileChange}
                    className="block w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 border border-gray-300 rounded-lg p-1.5 bg-white"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Allowed limits: PDF notes up to <strong>10 MB</strong> &bull; Image notes up to <strong>1 MB</strong>.
                  </p>
                  {form.file && (
                    <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                      ✓ Selected: {form.file.name} (
                      {form.file.size >= 1024 * 1024
                        ? `${(form.file.size / (1024 * 1024)).toFixed(2)} MB`
                        : `${Math.ceil(form.file.size / 1024)} KB`}
                      ) &bull; Type: {form.type}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <Input
                    label="Direct PDF or Image URL Link"
                    required
                    placeholder="https://example.com/study-notes.pdf or https://example.com/diagram.png"
                    value={form.linkUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      const lower = val.toLowerCase();
                      const inferred = /\.(png|jpe?g|webp|gif|bmp|svg)(\?|#|$)/i.test(lower)
                        ? 'IMAGE'
                        : /\.pdf(\?|#|$)/i.test(lower)
                        ? 'PDF'
                        : form.type;
                      setForm({ ...form, linkUrl: val, type: inferred });
                    }}
                  />
                  <Select
                    label="Linked Content Format"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    options={[
                      { value: 'PDF', label: 'PDF Document Link' },
                      { value: 'IMAGE', label: 'Image File Link' },
                      { value: 'LINK', label: 'Web PDF / Image Viewer Link' },
                    ]}
                  />
                </div>
              )}

              {uploadError && (
                <p className="text-[11px] text-red-700 font-semibold bg-red-50 border border-red-200 px-3 py-2 rounded-lg">
                  {uploadError}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="isDownloadable"
                checked={form.isDownloadable}
                onChange={(e) => setForm({ ...form, isDownloadable: e.target.checked })}
                className="rounded text-emerald-700 focus:ring-emerald-600 h-4 w-4"
              />
              <label htmlFor="isDownloadable" className="text-gray-700 font-medium">
                Allow subscribed students to download offline copies
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setShowUploadModal(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={uploading}>
                Upload & Publish
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Small Window Viewer Modal for Uploaded / Linked Materials */}
      <MaterialPreviewModal
        isOpen={!!previewMaterial}
        onClose={() => setPreviewMaterial(null)}
        material={previewMaterial}
      />

      {/* Staff Request Deletion Modal */}
      {requestTarget && (
        <Modal
          isOpen={!!requestTarget}
          onClose={() => setRequestTarget(null)}
          title={`Request Study Material Deletion`}
        >
          <form onSubmit={handleSubmitDeletionRequest} className="space-y-4 text-xs">
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs">
              <p className="font-bold">Administrative Approval Required</p>
              <p className="text-amber-800 mt-0.5">
                Your request to remove this study material will be submitted to the Super Admin and Admin for review.
              </p>
            </div>

            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-1">
              <p className="font-bold text-gray-900">{requestTarget.title}</p>
              <p className="text-[11px] text-gray-500">
                Class: {requestTarget.classLevel || 'General'} • Topic: {requestTarget.topic || 'General'}
              </p>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">
                Reason / Justification for Removal: <span className="text-red-500">*</span>
              </label>
              <textarea
                required
                rows={3}
                placeholder="Explain why this material should be deleted (e.g. superseded by updated curriculum chapter, formatting error)..."
                value={requestReason}
                onChange={(e) => setRequestReason(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600 bg-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setRequestTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={submittingRequest} className="bg-amber-600 hover:bg-amber-700 text-white">
                <Send className="w-3.5 h-3.5 mr-1" />
                Submit Deletion Request
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Deletion Requests Review Modal */}
      {showRequestsModal && (
        <Modal
          isOpen={showRequestsModal}
          onClose={() => setShowRequestsModal(false)}
          title={isAdmin ? "Study Material Deletion Requests Queue" : "My Material Deletion Requests"}
          maxWidth="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            {/* Filter Tabs */}
            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-xl w-fit">
              {['ALL', 'PENDING', 'APPROVED', 'REJECTED'].map((st) => (
                <button
                  key={st}
                  onClick={() => setRequestFilterStatus(st)}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition-all ${
                    requestFilterStatus === st
                      ? 'bg-white text-gray-900 shadow-xs'
                      : 'text-gray-500 hover:text-gray-800'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            {filteredRequests.length === 0 ? (
              <div className="py-8 text-center text-gray-500">
                <Inbox className="w-8 h-8 text-gray-400 mx-auto mb-1 opacity-50" />
                <p className="font-semibold text-gray-700">No deletion requests matching filter.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
                {filteredRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="p-4 rounded-xl border border-gray-200 bg-white space-y-2.5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-gray-700 font-bold">
                          Requested by {reqItem.requestedBy?.name} ({reqItem.requestedBy?.role})
                        </span>
                        <span className="text-gray-400 text-[10px]">
                          {new Date(reqItem.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <Badge
                        variant={
                          reqItem.status === 'APPROVED'
                            ? 'success'
                            : reqItem.status === 'REJECTED'
                            ? 'danger'
                            : 'warning'
                        }
                        size="sm"
                      >
                        {reqItem.status}
                      </Badge>
                    </div>

                    <p className="font-bold text-gray-900">{reqItem.itemTitle}</p>

                    <div className="p-2.5 bg-gray-50 rounded-lg text-gray-700 border border-gray-100">
                      <span className="text-gray-400 font-bold uppercase text-[10px] block mb-0.5">
                        Staff Reason for Request:
                      </span>
                      <p className="text-xs italic text-gray-800">"{reqItem.reason}"</p>
                    </div>

                    {reqItem.status === 'REJECTED' && reqItem.reviewNotes && (
                      <div className="p-2 bg-red-50 text-red-800 rounded-lg border border-red-200 text-[11px]">
                        <strong>Rejection Rationale:</strong> {reqItem.reviewNotes}
                      </div>
                    )}

                    {reqItem.status === 'APPROVED' && (
                      <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                        <CheckCircle className="w-3.5 h-3.5" />
                        <span>Study material permanently deleted by {reqItem.reviewedBy?.name || 'Admin'}</span>
                      </div>
                    )}

                    {/* Admin Actions for Pending Request */}
                    {isAdmin && reqItem.status === 'PENDING' && (
                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => {
                            setRejectingRequestId(reqItem.id);
                            setRejectionReason('');
                          }}
                        >
                          <XCircle className="w-3.5 h-3.5 mr-1" />
                          Reject Request
                        </Button>
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() => handleApproveRequest(reqItem.id)}
                        >
                          <CheckCircle className="w-3.5 h-3.5 mr-1" />
                          Approve & Delete Material
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setShowRequestsModal(false)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Admin Rejection Reason Prompt Modal */}
      {rejectingRequestId && (
        <Modal
          isOpen={!!rejectingRequestId}
          onClose={() => setRejectingRequestId(null)}
          title="Reject Material Deletion Request"
        >
          <div className="space-y-4 text-xs">
            <p className="text-gray-600">
              Please provide feedback explaining why this study material must remain active in the curriculum.
            </p>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Rejection Reason:</label>
              <textarea
                rows={3}
                required
                placeholder="e.g. This document is required reading for ongoing classes..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600 bg-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
              <Button variant="outline" size="sm" onClick={() => setRejectingRequestId(null)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleRejectRequest}>
                Confirm Rejection
              </Button>
            </div>
          </div>
        </Modal>
      )}
      <ConfirmModal
        isOpen={Boolean(materialConfirmAction)}
        onClose={() => !confirmActionLoading && setMaterialConfirmAction(null)}
        onConfirm={handleConfirmMaterialAction}
        title={
          materialConfirmAction?.mode === 'approveRequest'
            ? 'Approve Material Deletion'
            : 'Delete Study Material'
        }
        message={
          materialConfirmAction?.mode === 'approveRequest'
            ? 'Approve this deletion request and permanently remove the study material from the library?'
            : `Permanently archive/delete study material "${materialConfirmAction?.title || ''}"?`
        }
        confirmLabel={materialConfirmAction?.mode === 'approveRequest' ? 'Approve & Delete' : 'Delete Material'}
        tone="danger"
        loading={confirmActionLoading}
      />

      {/* Bulk Material Deletion Modal */}
      {bulkDeleteOpen && (
        <DeleteConfirmModal
          isOpen={bulkDeleteOpen}
          onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
          onConfirm={handleBulkDeleteMaterials}
          title={`Bulk Delete ${selectedMaterialIds.length} Study Material${selectedMaterialIds.length === 1 ? '' : 's'}`}
          itemName={`${selectedMaterialIds.length} selected study material(s)`}
          itemType="study materials"
          warningText={`Deleting ${selectedMaterialIds.length} selected study material(s) will remove or archive these resources according to institutional policy.`}
          loading={bulkDeleting}
        />
      )}
    </div>
  );
}
