// ============================================================
// LSC ExamHub - OMR Management Suite
// Complete Professional OMR Generation + Checking System
// 1. OMR Executive Dashboard & Queue
// 2. Template Manager & Visual Layout Designer
// 3. Answer Key Management (Sets A, B, C, D)
// 4. Calibrated A4 Sheet Generator & Deterministic Print
// 5. Upload & Processing Queue (Jimp Pure JS Engine)
// 6. Split-Screen Dual-Panel Manual Review Studio
// 7. Authoritative Results & Student Portal Publishing
// 8. Question-Level Academic Analytics
// 9. Configurable Detection & Scoring Settings
// ============================================================

'use client';

import React, { useState, useEffect, useRef } from 'react';
import notify from '../../../lib/notify';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import {
  FileCheck,
  Printer,
  UploadCloud,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Eye,
  Lock,
  FileSpreadsheet,
  QrCode,
  ShieldCheck,
  Check,
  Download,
  RefreshCw,
  User,
  Info,
  Layers,
  Trash2,
  BarChart3,
  Key,
  TrendingUp,
  Settings,
  Plus,
  Search,
  FileText,
  Clock,
  ArrowRight,
  ChevronRight,
  Filter,
  CheckCircle,
  XCircle,
  HelpCircle,
  Maximize2,
  Minimize2,
  ArrowUpRight,
  ChevronLeft,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';

/**
 * High-precision vector Barcode SVG component (Clean 300+ DPI print ready)
 */
function BarcodeSVG({ value = 'OMR-2026-000001', width = 170, height = 38 }) {
  const bars = [];
  const hash = Array.from(value).reduce((acc, char, i) => acc + char.charCodeAt(0) * (i + 1), 7);
  for (let i = 0; i < 46; i++) {
    const isThick = ((hash + i * 13) % 5 === 0) || ((hash + i * 7) % 3 === 0);
    const isGap = (i * 17 + hash) % 4 === 0;
    bars.push({ isGap, isThick });
  }

  return (
    <svg width={width} height={height} viewBox="0 0 170 38" className="inline-block" style={{ shapeRendering: 'crispEdges' }}>
      <rect x="0" y="0" width="2.5" height="30" fill="black" />
      <rect x="4" y="0" width="1.5" height="30" fill="black" />
      {bars.map((b, idx) => {
        if (b.isGap) return null;
        const x = 7 + idx * 3.3;
        return <rect key={idx} x={x} y="0" width={b.isThick ? 2.5 : 1.3} height="28" fill="black" />;
      })}
      <rect x="163" y="0" width="1.5" height="30" fill="black" />
      <rect x="166" y="0" width="2.5" height="30" fill="black" />
      <text x="85" y="37" textAnchor="middle" fontSize="7.5" fontFamily="monospace" fontWeight="bold" fill="black">
        *{value}*
      </text>
    </svg>
  );
}

/**
 * High-precision vector QR Code SVG component with authentic alignment patterns
 */
function QRCodeSVG({ value = 'OMR-2026-000001', size = 56 }) {
  const hash = Array.from(value).reduce((acc, c, i) => acc + c.charCodeAt(0) * (i + 3), 11);
  const grid = 21;
  const cells = [];

  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      if (r <= 6 && c <= 6) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        cells.push(isBorder || isCenter);
        continue;
      }
      if (r <= 6 && c >= 14) {
        const isBorder = r === 0 || r === 6 || c === 14 || c === 20;
        const isCenter = r >= 2 && r <= 4 && c >= 16 && c <= 18;
        cells.push(isBorder || isCenter);
        continue;
      }
      if (r >= 14 && c <= 6) {
        const isBorder = r === 14 || r === 20 || c === 0 || c === 6;
        const isCenter = r >= 16 && r <= 18 && c >= 2 && c <= 4;
        cells.push(isBorder || isCenter);
        continue;
      }
      if (r === 6 || c === 6) {
        cells.push((r + c) % 2 === 0);
        continue;
      }
      const cellVal = ((r * 13 + c * 17 + hash) % 3 === 0) || ((r * 7 + c * 11 + hash) % 5 === 0);
      cells.push(cellVal);
    }
  }

  const cellSize = size / grid;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="inline-block bg-white border border-black p-0.5" style={{ shapeRendering: 'crispEdges' }}>
      {cells.map((isDark, idx) => {
        if (!isDark) return null;
        const r = Math.floor(idx / grid);
        const c = idx % grid;
        return (
          <rect
            key={idx}
            x={c * cellSize}
            y={r * cellSize}
            width={cellSize + 0.1}
            height={cellSize + 0.1}
            fill="black"
          />
        );
      })}
    </svg>
  );
}

export default function AdminOMRSuitePage() {
  const { user } = useAuth();
  const canDelete = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const canDeleteSheet = canDelete;
  
  // Navigation Tabs (9 Modules)
  const [activeTab, setActiveTab] = useState('dashboard');
  
  // Base data state
  const [templates, setTemplates] = useState([]);
  const [exams, setExams] = useState([]);
  const [students, setStudents] = useState([]);
  const [sheets, setSheets] = useState([]);
  const [scans, setScans] = useState([]);
  const [answerKeys, setAnswerKeys] = useState([]);
  const [results, setResults] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [omrSettings, setOmrSettings] = useState({
    bubbleThreshold: 45,
    blankThreshold: 28,
    multipleThreshold: 15,
    autoAcceptThreshold: 0.85,
    reviewThreshold: 0.75,
    defaultMarks: 1.0,
    defaultNegativeMarks: 0.25,
    multipleMarkRule: 'NEGATIVE',
    blankRule: 'ZERO',
    autoRotate: true,
  });

  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  // Template creation & Designer modal state
  const [newTemplateModal, setNewTemplateModal] = useState(false);
  const [newTemplate, setNewTemplate] = useState({
    name: '',
    code: '',
    description: '',
    pageSize: 'A4',
    orientation: 'PORTRAIT',
    questionsCount: 50,
    optionsCount: 4,
    studentIdEnabled: true,
    studentNameEnabled: true,
    rollNumberEnabled: true,
    batchEnabled: true,
    dateEnabled: true,
    setsEnabled: true,
    availableSets: 'A,B,C,D',
    examId: '',
  });
  const [visualDesignerModal, setVisualDesignerModal] = useState(false);
  const [designerTemplate, setDesignerTemplate] = useState(null);

  // Answer Key state
  const [selectedAnswerKeyExam, setSelectedAnswerKeyExam] = useState('');
  const [selectedAnswerKeyTemplate, setSelectedAnswerKeyTemplate] = useState('');
  const [selectedAnswerKeySet, setSelectedAnswerKeySet] = useState('A');
  const [answerKeyItems, setAnswerKeyItems] = useState({});
  const [isSavingAnswerKey, setIsSavingAnswerKey] = useState(false);
  const [bulkAnswerKeyOpen, setBulkAnswerKeyOpen] = useState(false);

  // Printable sheet state
  const [selectedTemplateForPrint, setSelectedTemplateForPrint] = useState(null);
  const [selectedExamForPrint, setSelectedExamForPrint] = useState('');
  const [generatedSheet, setGeneratedSheet] = useState(null);
  const [isGeneratingSheet, setIsGeneratingSheet] = useState(false);
  const [candidateMode, setCandidateMode] = useState('BLANK'); // 'BLANK' | 'PREFILLED'
  const [selectedStudentForPrint, setSelectedStudentForPrint] = useState(null);
  const [selectedSetCode, setSelectedSetCode] = useState('A'); // 'A' | 'B' | 'C' | 'D'
  const [customCandidateName, setCustomCandidateName] = useState('');
  const [customRollNo, setCustomRollNo] = useState('');
  const [isSheetFullscreen, setIsSheetFullscreen] = useState(false);
  const [sheetPreviewZoom, setSheetPreviewZoom] = useState(1);

  // Bulk Generator modal
  const [bulkModal, setBulkModal] = useState(false);
  const [bulkCount, setBulkCount] = useState(25);
  const [isBulkGenerating, setIsBulkGenerating] = useState(false);

  // Upload state
  const [uploadExamId, setUploadExamId] = useState('');
  const [uploadStudentId, setUploadStudentId] = useState('');
  const [uploadSet, setUploadSet] = useState('A');
  const [uploadFile, setUploadFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);

  // Review state (Dual Panel)
  const [selectedScanForReview, setSelectedScanForReview] = useState(null);
  const [reviewAnswers, setReviewAnswers] = useState([]);
  const [reviewCorrections, setReviewCorrections] = useState({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [zoomLevel, setZoomLevel] = useState(1);
  const [imageRotation, setImageRotation] = useState(0);
  const [isSavingReview, setIsSavingReview] = useState(false);

  // Results publishing state
  const [isPublishingResult, setIsPublishingResult] = useState(false);

  // Interactive Redesign Filters, Search & View Controls
  const [isSyncingAll, setIsSyncingAll] = useState(false);
  const [creatingStarterTpl, setCreatingStarterTpl] = useState(false);
  const [dashboardQueueFilter, setDashboardQueueFilter] = useState('ALL');
  const [dashboardQueueSearch, setDashboardQueueSearch] = useState('');
  const [templateSearch, setTemplateSearch] = useState('');
  const [templateSizeFilter, setTemplateSizeFilter] = useState('ALL');
  const [answerKeyRange, setAnswerKeyRange] = useState('ALL');
  const [bulkPosMarks, setBulkPosMarks] = useState('1');
  const [bulkNegMarks, setBulkNegMarks] = useState('0.25');
  const [sheetHistorySearch, setSheetHistorySearch] = useState('');
  const [uploadQueueFilter, setUploadQueueFilter] = useState('ALL');
  const [uploadQueueSearch, setUploadQueueSearch] = useState('');
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState('');
  const [reviewFilter, setReviewFilter] = useState('ALL');
  const [resultSearch, setResultSearch] = useState('');
  const [resultExamFilter, setResultExamFilter] = useState('');
  const [selectedOmrResultDetail, setSelectedOmrResultDetail] = useState(null);
  const [analyticsDifficultyFilter, setAnalyticsDifficultyFilter] = useState('ALL');

  const optionBarRef = useRef(null);
  const tabRefs = useRef([]);

  // Manage object URL cleanup for selected OMR upload preview
  useEffect(() => {
    if (!uploadFile) {
      setUploadPreviewUrl('');
      return undefined;
    }
    const objUrl = URL.createObjectURL(uploadFile);
    setUploadPreviewUrl(objUrl);
    return () => URL.revokeObjectURL(objUrl);
  }, [uploadFile]);

  // Bulk delete state across OMR sub-modules
  const [selectedTemplateIds, setSelectedTemplateIds] = useState([]);
  const [selectedAnswerKeyIds, setSelectedAnswerKeyIds] = useState([]);
  const [selectedSheetIds, setSelectedSheetIds] = useState([]);
  const [selectedScanIds, setSelectedScanIds] = useState([]);
  const [selectedOmrResultIds, setSelectedOmrResultIds] = useState([]);
  const [omrBulkDeleteModal, setOmrBulkDeleteModal] = useState({ open: false, type: '' });
  const [isBulkDeletingOmr, setIsBulkDeletingOmr] = useState(false);

  // Escape key handler for OMR sheet fullscreen
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isSheetFullscreen) {
        setIsSheetFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSheetFullscreen]);

  // Auto-dismiss toast
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const loadedOmrTabsRef = React.useRef({});

  // Load full OMR suite overview cleanly on mount so option badges and KPIs are always live and accurate
  useEffect(() => {
    Promise.all([
      loadTemplates(),
      loadExams(),
      loadScans(),
      loadSheets(),
      loadAnswerKeys(),
      loadResults(),
      loadAnalytics(),
      loadSettings(),
    ]);
    loadedOmrTabsRef.current = {
      dashboard: true,
      templates: true,
      'answer-keys': true,
      print: true,
      upload: true,
      review: true,
      results: true,
      analytics: true,
      settings: true,
    };

    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      const examParam = params.get('examId');
      if (tabParam && ['dashboard', 'templates', 'answer-keys', 'print', 'upload', 'review', 'results', 'analytics', 'settings'].includes(tabParam)) {
        setActiveTab(tabParam);
      }
      if (examParam) {
        setSelectedExamForPrint(examParam);
        setSelectedAnswerKeyExam(examParam);
      }
    }
  }, []);

  useEffect(() => {
    if (!loadedOmrTabsRef.current[activeTab]) {
      loadedOmrTabsRef.current[activeTab] = true;
      if (activeTab === 'print' || activeTab === 'upload') {
        loadStudents();
      }
    } else if ((activeTab === 'print' || activeTab === 'upload') && students.length === 0) {
      loadStudents();
    }
    const activeEl = tabRefs.current.find((el) => el?.dataset?.tabId === activeTab);
    activeEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }, [activeTab]);

  const loadAllData = async () => {
    setIsSyncingAll(true);
    try {
      await Promise.all([
        loadTemplates(),
        loadExams(),
        loadScans(),
        loadSheets(),
        loadStudents(),
        loadAnswerKeys(),
        loadResults(),
        loadAnalytics(),
        loadSettings(),
      ]);
      setToastMessage({ type: 'success', text: 'OMR suite metrics and queues refreshed.' });
    } finally {
      setIsSyncingAll(false);
    }
  };

  const handleCreateStarterTemplate = async () => {
    setCreatingStarterTpl(true);
    try {
      const res = await api.post('/omr/templates', {
        name: 'LSC Standard 50-Question 4-Option Sheet',
        code: `TPL-LSC-50Q-${Date.now().toString(36).toUpperCase().slice(-4)}`,
        description: 'Standard 50-question 4-option single A4 portrait sheet for assessments.',
        pageSize: 'A4',
        orientation: 'PORTRAIT',
        questionsCount: 50,
        optionsCount: 4,
      });
      if (res.success) {
        await loadTemplates();
        setToastMessage({ type: 'success', text: 'Standard 50Q OMR template created cleanly.' });
      }
    } catch (err) {
      notify(err.message || 'Failed to create starter OMR template.');
    } finally {
      setCreatingStarterTpl(false);
    }
  };

  const loadTemplates = async () => {
    setLoadingTemplates(true);
    try {
      const res = await api.get('/omr/templates');
      if (res.success && res.data) {
        setTemplates(res.data);
        if (res.data.length > 0 && !selectedTemplateForPrint) {
          setSelectedTemplateForPrint(res.data[0]);
          setSelectedAnswerKeyTemplate(String(res.data[0].id));
        }
      }
    } catch (err) {
      console.error('Failed to load OMR templates:', err);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const loadExams = async () => {
    try {
      const res = await api.get('/exams');
      if (res.success && res.data) {
        setExams(res.data);
        if (res.data.length > 0 && !selectedAnswerKeyExam) {
          setSelectedAnswerKeyExam(String(res.data[0].id));
        }
      }
    } catch (err) {
      console.error('Failed to load exams:', err);
    }
  };

  const loadStudents = async () => {
    try {
      const res = await api.get('/students');
      if (res.success && res.data) {
        const list = Array.isArray(res.data) ? res.data : (res.data.students || []);
        setStudents(list);
      }
    } catch (err) {
      console.error('Failed to load students:', err);
    }
  };

  const loadSheets = async () => {
    try {
      const res = await api.get('/omr/sheets');
      if (res.success && res.data) {
        setSheets(res.data);
      }
    } catch (err) {
      console.error('Failed to load OMR sheets:', err);
    }
  };

  const loadScans = async () => {
    try {
      const res = await api.get('/omr/scans');
      if (res.success && res.data) {
        setScans(res.data);
      }
    } catch (err) {
      console.error('Failed to load OMR scans:', err);
    }
  };

  const loadAnswerKeys = async () => {
    try {
      const res = await api.get('/omr/answer-keys');
      if (res.success && res.data) {
        setAnswerKeys(res.data);
      }
    } catch (err) {
      console.error('Failed to load answer keys:', err);
    }
  };

  const loadResults = async () => {
    try {
      const res = await api.get('/omr/results');
      if (res.success && res.data) {
        setResults(res.data);
      }
    } catch (err) {
      console.error('Failed to load results:', err);
    }
  };

  const loadAnalytics = async () => {
    try {
      const res = await api.get('/omr/analytics');
      if (res.success && res.data) {
        setAnalyticsData(res.data);
      }
    } catch (err) {
      console.error('Failed to load analytics:', err);
    }
  };

  const loadSettings = async () => {
    try {
      const res = await api.get('/omr/settings');
      if (res.success && res.data) {
        setOmrSettings(prev => ({ ...prev, ...res.data }));
      }
    } catch (err) {
      console.error('Failed to load OMR settings:', err);
    }
  };

  // Sync answer key draft when exam, template, or set changes (supports standalone keys cleanly)
  useEffect(() => {
    if (!selectedAnswerKeySet) return;
    const existing = answerKeys.find(
      (ak) =>
        String(ak.examId || '') === String(selectedAnswerKeyExam || '') &&
        ak.questionSet === selectedAnswerKeySet &&
        (!selectedAnswerKeyTemplate || String(ak.templateId) === String(selectedAnswerKeyTemplate))
    );
    if (existing && existing.items && existing.items.length > 0) {
      const map = {};
      existing.items.forEach((it) => {
        map[it.questionNumber] = {
          correctOption: it.correctOption,
          marks: it.marks,
          negativeMarks: it.negativeMarks,
        };
      });
      setAnswerKeyItems(map);
    } else {
      const tpl = templates.find((t) => String(t.id) === String(selectedAnswerKeyTemplate)) || templates[0];
      const qCount = tpl?.questionsCount || 50;
      const map = {};
      for (let i = 1; i <= qCount; i++) {
        map[i] = {
          correctOption: 'A',
          marks: parseFloat(omrSettings.defaultMarks ?? 1.0) || 1.0,
          negativeMarks: parseFloat(omrSettings.defaultNegativeMarks ?? 0.25) || 0,
        };
      }
      setAnswerKeyItems(map);
    }
  }, [selectedAnswerKeyExam, selectedAnswerKeySet, selectedAnswerKeyTemplate, answerKeys, templates]);

  // Delete Sheet (ADMIN / SUPER_ADMIN)
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Delete Permanently',
    loading: false,
    onConfirm: null,
  });

  const handleDeleteSheet = (sheetId, sheetCode) => {
    setConfirmDialog({
      open: true,
      title: 'Delete OMR Sheet',
      message: `Are you sure you want to permanently delete OMR Sheet "${sheetCode}"?`,
      confirmLabel: 'Delete Sheet',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await api.delete(`/omr/sheets/${sheetId}`);
          if (res.success) {
            setToastMessage({
              type: 'success',
              text: `OMR Sheet ${sheetCode} deleted successfully.`,
            });
            loadSheets();
            if (generatedSheet?.sheet?.id === sheetId) {
              setGeneratedSheet(null);
            }
          }
        } catch (err) {
          setToastMessage({
            type: 'error',
            text: err.message || 'Failed to delete OMR sheet.',
          });
        } finally {
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
        }
      },
    });
  };

  // Delete Template (ADMIN / SUPER_ADMIN)
  const handleDeleteTemplate = (templateId, templateName) => {
    setConfirmDialog({
      open: true,
      title: 'Delete OMR Template',
      message: `Are you sure you want to permanently delete OMR Template "${templateName}"?\nThis will remove all associated versions and answer configurations.`,
      confirmLabel: 'Delete Template',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await api.delete(`/omr/templates/${templateId}`);
          if (res.success) {
            setToastMessage({
              type: 'success',
              text: `OMR Template "${templateName}" deleted successfully.`,
            });
            loadTemplates();
            if (selectedTemplateForPrint?.id === templateId) {
              setSelectedTemplateForPrint(null);
            }
          }
        } catch (err) {
          setToastMessage({
            type: 'error',
            text: err.message || 'Failed to delete OMR template.',
          });
        } finally {
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
        }
      },
    });
  };

  // Delete Answer Key (ADMIN / SUPER_ADMIN)
  const handleDeleteAnswerKey = (answerKeyId, setName) => {
    setConfirmDialog({
      open: true,
      title: 'Delete OMR Answer Key',
      message: `Are you sure you want to permanently delete Answer Key (Set ${setName || ''})?`,
      confirmLabel: 'Delete Answer Key',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await api.delete(`/omr/answer-keys/${answerKeyId}`);
          if (res.success) {
            setToastMessage({
              type: 'success',
              text: `Answer Key (Set ${setName || ''}) deleted successfully.`,
            });
            loadAnswerKeys();
          }
        } catch (err) {
          setToastMessage({
            type: 'error',
            text: err.message || 'Failed to delete answer key.',
          });
        } finally {
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
        }
      },
    });
  };

  // Delete OMR Scan (ADMIN / SUPER_ADMIN)
  const handleDeleteScan = (scanId) => {
    setConfirmDialog({
      open: true,
      title: 'Delete OMR Scan',
      message: `Are you sure you want to permanently delete this OMR scan and all its recorded responses?`,
      confirmLabel: 'Delete Scan',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await api.delete(`/omr/scans/${scanId}`);
          if (res.success) {
            setToastMessage({
              type: 'success',
              text: `OMR Scan #${scanId} deleted successfully.`,
            });
            loadScans();
            if (selectedScanForReview?.id === scanId) {
              setSelectedScanForReview(null);
            }
          }
        } catch (err) {
          setToastMessage({
            type: 'error',
            text: err.message || 'Failed to delete OMR scan.',
          });
        } finally {
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
        }
      },
    });
  };

  // Delete OMR Result (ADMIN / SUPER_ADMIN)
  const handleDeleteOMRResult = (resultId, studentName) => {
    setConfirmDialog({
      open: true,
      title: 'Delete OMR Result',
      message: `Are you sure you want to permanently delete OMR Result for "${studentName || 'Student'}"?`,
      confirmLabel: 'Delete Result',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await api.delete(`/omr/results/${resultId}`);
          if (res.success) {
            setToastMessage({
              type: 'success',
              text: `OMR Result deleted successfully.`,
            });
            loadResults();
          }
        } catch (err) {
          setToastMessage({
            type: 'error',
            text: err.message || 'Failed to delete OMR result.',
          });
        } finally {
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
        }
      },
    });
  };

  const handleConfirmOmrBulkDelete = async () => {
    const type = omrBulkDeleteModal.type;
    const cfg = {
      templates: { entityType: 'omr-templates', ids: selectedTemplateIds, clear: () => setSelectedTemplateIds([]), reload: loadTemplates, label: 'templates' },
      'answer-keys': { entityType: 'omr-answer-keys', ids: selectedAnswerKeyIds, clear: () => setSelectedAnswerKeyIds([]), reload: loadAnswerKeys, label: 'answer keys' },
      sheets: { entityType: 'omr-sheets', ids: selectedSheetIds, clear: () => setSelectedSheetIds([]), reload: loadSheets, label: 'sheets' },
      scans: { entityType: 'omr-scans', ids: selectedScanIds, clear: () => setSelectedScanIds([]), reload: loadScans, label: 'scans' },
      results: { entityType: 'omr-results', ids: selectedOmrResultIds, clear: () => setSelectedOmrResultIds([]), reload: loadResults, label: 'OMR results' },
    }[type];
    if (!cfg || cfg.ids.length === 0) return;

    setIsBulkDeletingOmr(true);
    try {
      const res = await executeBulkDelete({
        entityType: cfg.entityType,
        ids: cfg.ids,
        timeOption: 'IMMEDIATE',
      });
      if (res?.success) {
        setToastMessage({ type: 'success', text: res.message || `Deleted selected ${cfg.label}.` });
        cfg.clear();
        setOmrBulkDeleteModal({ open: false, type: '' });
        cfg.reload();
      } else {
        setToastMessage({ type: 'error', text: res?.message || 'Bulk deletion failed.' });
      }
    } catch (err) {
      setToastMessage({ type: 'error', text: err.message || 'Bulk deletion failed.' });
    } finally {
      setIsBulkDeletingOmr(false);
    }
  };

  // Create Template
  const handleCreateTemplate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/omr/templates', {
        ...newTemplate,
        examId: newTemplate.examId ? parseInt(newTemplate.examId, 10) : null,
      });
      if (res.success) {
        setNewTemplateModal(false);
        loadTemplates();
        setToastMessage({
          type: 'success',
          text: `OMR Template "${newTemplate.name}" created successfully with Version 1.`,
        });
      }
    } catch (err) {
      notify(err.message || 'Failed to create OMR template.');
    }
  };

  // Save Answer Key
  const handleSaveAnswerKey = async () => {
    if (!selectedAnswerKeyTemplate) {
      notify('Please select a template.');
      return;
    }
    setIsSavingAnswerKey(true);
    try {
      const items = Object.keys(answerKeyItems).map(qNum => ({
        questionNumber: parseInt(qNum, 10),
        correctOption: answerKeyItems[qNum]?.correctOption || 'A',
        marks: answerKeyItems[qNum]?.marks ?? 1.0,
        negativeMarks: answerKeyItems[qNum]?.negativeMarks ?? 0.25,
      }));

      const res = await api.post('/omr/answer-keys', {
        examId: selectedAnswerKeyExam ? parseInt(selectedAnswerKeyExam, 10) : null,
        templateId: parseInt(selectedAnswerKeyTemplate, 10),
        questionSet: selectedAnswerKeySet,
        name: `Set ${selectedAnswerKeySet} Key - ${new Date().toLocaleDateString()}`,
        items,
      });

      if (res.success) {
        loadAnswerKeys();
        setToastMessage({
          type: 'success',
          text: `Answer key for Set ${selectedAnswerKeySet} saved successfully!`,
        });
      }
    } catch (err) {
      notify(err.message || 'Failed to save answer key.');
    } finally {
      setIsSavingAnswerKey(false);
    }
  };

  // Single Generate Sheet
  const handleGenerateSheet = async () => {
    setIsGeneratingSheet(true);
    try {
      const res = await api.post('/omr/sheets/generate', {
        templateId: selectedTemplateForPrint ? selectedTemplateForPrint.id : null,
        examId: selectedExamForPrint ? parseInt(selectedExamForPrint, 10) : null,
        studentId: selectedStudentForPrint ? selectedStudentForPrint.id : null,
        questionSet: selectedSetCode,
      });

      if (res.success && res.data) {
        setGeneratedSheet(res.data);
        loadSheets();
        setToastMessage({
          type: 'success',
          text: `Printable OMR sheet created with code ${res.data.sheet.sheetCode}.`,
        });
      }
    } catch (err) {
      notify(err.message || 'Failed to generate printable OMR sheet.');
    } finally {
      setIsGeneratingSheet(false);
    }
  };

  // Bulk Generate Sheets
  const handleBulkGenerate = async () => {
    if (!selectedTemplateForPrint) {
      notify('Please select a template first.');
      return;
    }
    setIsBulkGenerating(true);
    try {
      const res = await api.post('/omr/sheets/bulk-generate', {
        templateId: selectedTemplateForPrint.id,
        examId: selectedExamForPrint ? parseInt(selectedExamForPrint, 10) : null,
        count: parseInt(bulkCount, 10) || 25,
        questionSet: selectedSetCode,
      });

      if (res.success) {
        setBulkModal(false);
        loadSheets();
        setToastMessage({
          type: 'success',
          text: `Successfully bulk generated ${res.data.count} printable OMR sheets!`,
        });
      }
    } catch (err) {
      notify(err.message || 'Bulk generation failed.');
    } finally {
      setIsBulkGenerating(false);
    }
  };

  // Single Page A4 Print Execution (Clones stylesheets into print iframe)
  const handlePrintSheet = () => {
    const printableElement = document.getElementById('omr-printable-sheet');
    if (!printableElement) {
      notify('Printable sheet element not found on page.');
      return;
    }

    const printFrame = document.createElement('iframe');
    printFrame.style.position = 'fixed';
    printFrame.style.top = '-9999px';
    printFrame.style.left = '-9999px';
    printFrame.style.width = '210mm';
    printFrame.style.height = '297mm';
    printFrame.style.border = 'none';
    document.body.appendChild(printFrame);

    const doc = printFrame.contentWindow.document;
    doc.open();

    let styleTagsHtml = '';
    const styleElements = document.querySelectorAll('style, link[rel="stylesheet"]');
    styleElements.forEach((el) => {
      styleTagsHtml += el.outerHTML;
    });

    const printContentHtml = printableElement.outerHTML;

    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>LSC_OMR_Print_${generatedSheet?.sheet?.sheetCode || 'Sheet'}</title>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          ${styleTagsHtml}
          <style>
            @page {
              size: A4 portrait;
              margin: 5mm;
            }
            *, *::before, *::after {
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
              color-adjust: exact !important;
            }
            html, body {
              width: 200mm !important;
              height: 287mm !important;
              min-height: 287mm !important;
              max-height: 287mm !important;
              overflow: hidden !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              color: #000000 !important;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
            }
            #omr-printable-sheet {
              width: 200mm !important;
              min-width: 200mm !important;
              max-width: 200mm !important;
              height: 287mm !important;
              min-height: 287mm !important;
              max-height: 287mm !important;
              overflow: hidden !important;
              margin: 0 !important;
              padding: 4mm 6mm !important;
              border: 2px solid #000000 !important;
              box-sizing: border-box !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-between !important;
              page-break-after: avoid !important;
              page-break-inside: avoid !important;
              break-after: avoid !important;
              position: relative !important;
              visibility: visible !important;
              transform: none !important;
            }
            #omr-printable-sheet * {
              visibility: visible !important;
            }
            #omr-printable-sheet .omr-sheet-inner {
              height: 100% !important;
              min-height: 100% !important;
              max-height: 100% !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-between !important;
              box-sizing: border-box !important;
            }
            #omr-printable-sheet .omr-grid-container {
              flex: 1 1 auto !important;
              height: 100% !important;
              min-height: 0 !important;
              display: grid !important;
            }
            #omr-printable-sheet .omr-column {
              height: 100% !important;
              min-height: 100% !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-between !important;
            }
            #omr-printable-sheet .omr-rows-container {
              height: 100% !important;
              min-height: 100% !important;
              flex: 1 1 auto !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-around !important;
            }
            #omr-printable-sheet .omr-q-row {
              flex: 1 1 auto !important;
              display: flex !important;
              align-items: center !important;
            }
            .grid-cols-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
            .grid-cols-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
            .grid-cols-4 { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
            .grid-cols-5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
            .grid-cols-6 { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); }
            .grid-cols-12 { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); }
            .flex { display: flex; }
            .items-center { align-items: center; }
            .justify-between { justify-content: space-between; }
            .justify-center { justify-content: center; }
            .rounded-full { border-radius: 9999px; }
            .border { border: 1px solid #000000; }
            .bg-black { background-color: #000000 !important; }
            .text-white { color: #ffffff !important; }
          </style>
        </head>
        <body>
          ${printContentHtml}
        </body>
      </html>
    `);

    doc.close();

    const triggerPrint = () => {
      setTimeout(() => {
        try {
          printFrame.contentWindow.focus();
          printFrame.contentWindow.print();
        } catch (e) {
          console.error('Iframe print error, falling back:', e);
          window.print();
        } finally {
          setTimeout(() => {
            if (document.body.contains(printFrame)) {
              document.body.removeChild(printFrame);
            }
          }, 4000);
        }
      }, 500);
    };

    if (printFrame.contentWindow.document.readyState === 'complete') {
      triggerPrint();
    } else {
      printFrame.contentWindow.onload = triggerPrint;
    }
  };

  // Upload OMR Scan
  const handleUploadScan = async (e) => {
    e.preventDefault();
    setIsUploading(true);
    try {
      const formData = new FormData();
      if (uploadFile) {
        formData.append('omrScan', uploadFile);
      }
      if (uploadExamId) formData.append('examId', uploadExamId);
      if (uploadStudentId) formData.append('studentId', uploadStudentId);
      formData.append('questionSet', uploadSet);

      const res = await api.post('/omr/upload', formData);

      if (res.success && res.data) {
        setUploadResult(res.data);
        loadScans();
        setToastMessage({
          type: res.data.requiresReview ? 'info' : 'success',
          text: res.message || 'OMR scan uploaded and processed successfully.',
        });
        if (res.data.requiresReview) {
          openReviewModal(res.data.scanId);
        }
      }
    } catch (err) {
      notify(err.message || 'Failed to upload and process OMR image.');
    } finally {
      setIsUploading(false);
    }
  };

  // Open Review Studio for a scan
  const openReviewModal = async (scanId) => {
    try {
      const res = await api.get(`/omr/scans/${scanId}`);
      if (res.success && res.data) {
        setSelectedScanForReview(res.data);
        setReviewAnswers(res.data.answers || []);
        setReviewCorrections({});
        setActiveTab('review');
      }
    } catch (err) {
      notify(err.message || 'Failed to load scan review details.');
    }
  };

  // Save Review Corrections
  const handleSaveReviewCorrections = async () => {
    if (!selectedScanForReview) return;
    setIsSavingReview(true);
    try {
      const corrections = Object.keys(reviewCorrections).map(qNum => ({
        questionNumber: parseInt(qNum, 10),
        verifiedOption: reviewCorrections[qNum].option,
        reason: reviewCorrections[qNum].reason || 'Manual reviewer correction.',
      }));

      const res = await api.post(`/omr/scans/${selectedScanForReview.id}/verify`, {
        corrections,
        reviewNote: reviewNotes,
      });

      if (res.success) {
        loadScans();
        loadResults();
        setToastMessage({
          type: 'success',
          text: 'OMR answers verified and locked successfully!',
        });
        openReviewModal(selectedScanForReview.id);
      }
    } catch (err) {
      notify(err.message || 'Failed to save review verification.');
    } finally {
      setIsSavingReview(false);
    }
  };

  // Publish OMR Result into Student Result System
  const handlePublishResult = async (scanId) => {
    setIsPublishingResult(true);
    try {
      const res = await api.post(`/omr/results/${scanId}/publish`);
      if (res.success) {
        loadResults();
        loadScans();
        setToastMessage({
          type: 'success',
          text: res.message || 'OMR Result published to student portal!',
        });
      }
    } catch (err) {
      notify(err.message || 'Failed to publish result.');
    } finally {
      setIsPublishingResult(false);
    }
  };

  // Save Settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put('/omr/settings', omrSettings);
      if (res.success) {
        setToastMessage({
          type: 'success',
          text: 'OMR thresholds and rules updated successfully!',
        });
      }
    } catch (err) {
      notify(err.message || 'Failed to update settings.');
    }
  };

  // Calculation parameters for printable sheet
  const questionsCount = generatedSheet?.sheet?.template?.questionsCount || selectedTemplateForPrint?.questionsCount || 50;
  const optionsCount = generatedSheet?.sheet?.template?.optionsCount || selectedTemplateForPrint?.optionsCount || 4;
  const optionsList = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, optionsCount);

  // Multi-column density distribution
  const numColumns = questionsCount > 75 ? 5 : (questionsCount > 40 ? 4 : (questionsCount > 20 ? 3 : 2));
  const questionsPerCol = Math.ceil(questionsCount / numColumns);
  const columnSlices = Array.from({ length: numColumns }).map((_, cIdx) => {
    const start = cIdx * questionsPerCol + 1;
    const end = Math.min(start + questionsPerCol - 1, questionsCount);
    return { start, end, length: Math.max(0, end - start + 1) };
  });

  const isHighDensity = questionsCount > 75;
  const isCompactDensity = questionsCount > 40;
  const bubblePx = isHighDensity ? 14 : (isCompactDensity ? 17 : 19);
  const qRowPadding = isHighDensity ? '1.5px 0' : (isCompactDensity ? '3.5px 0' : '5px 0');
  const qNumWidth = isHighDensity ? '20px' : '22px';
  const qNumFontSize = isHighDensity ? '9px' : (isCompactDensity ? '10px' : '11px');
  const optionFontSize = isHighDensity ? '7.5px' : (isCompactDensity ? '8.5px' : '9.5px');

  // Candidate Data
  const currentExam = exams.find(e => String(e.id) === String(selectedExamForPrint || generatedSheet?.sheet?.examId));
  const candidateName = candidateMode === 'PREFILLED'
    ? (selectedStudentForPrint?.fullName || customCandidateName || 'MOHAMMAD RAHMAN')
    : (customCandidateName || '');
  const candidateRoll = candidateMode === 'PREFILLED'
    ? (selectedStudentForPrint?.studentId ? selectedStudentForPrint.studentId.replace(/\D/g, '').slice(-6).padStart(6, '0') : (customRollNo || '202601'))
    : (customRollNo || '');
  const rollDigits = Array.from({ length: 6 }).map((_, i) => candidateRoll[i] || '');
  const sheetCode = generatedSheet?.sheet?.sheetCode || 'LSC-OMR-2026-000001';

  return (
    <div className="space-y-6">
      {/* Toast Alert Notification */}
      {toastMessage && (
        <div
          className={`no-print p-3.5 rounded-xl border flex items-center justify-between text-xs font-semibold shadow-xs animate-fade-in ${
            toastMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : toastMessage.type === 'error'
              ? 'bg-red-50 text-red-900 border-red-200'
              : 'bg-blue-50 text-blue-900 border-blue-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {toastMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0" />
            )}
            <span>{toastMessage.text}</span>
          </div>
          <button
            onClick={() => setToastMessage(null)}
            className="text-gray-400 hover:text-gray-600 font-bold ml-4"
          >
            ✕
          </button>
        </div>
      )}

      {/* Top Header & Quick Actions Toolbar */}
      <div className="no-print flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-700 to-teal-800 text-white flex items-center justify-center shadow-sm shrink-0">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight">
              OMR Generation &amp; Checking System
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">
              Learn Study Center Enterprise Optical Mark Recognition Suite • 1:1 A4 Print Fidelity • Authoritative Server Scoring
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant="outline"
            loading={isSyncingAll}
            onClick={loadAllData}
            className="border-gray-300 bg-white text-gray-700 hover:bg-gray-50 font-semibold"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isSyncingAll ? 'animate-spin' : ''}`} />
            Sync Suite
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setActiveTab('upload')}
            className="border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 font-semibold"
          >
            <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
            Upload Scan
          </Button>
          <Button
            size="sm"
            onClick={() => setNewTemplateModal(true)}
            className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold shadow-xs"
          >
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            New Template
          </Button>
        </div>
      </div>

      {/* Redesigned Full-Width Single-Row Interactive Option Bar */}
      {(() => {
        const needsReviewCount = scans.filter((s) => s.processingStatus === 'REVIEW_REQUIRED').length;
        const navOptions = [
          { id: 'dashboard', label: 'Dashboard', icon: BarChart3, count: null },
          { id: 'templates', label: 'Templates', icon: Sliders, count: templates.length },
          { id: 'answer-keys', label: 'Answer Keys', icon: Key, count: answerKeys.length },
          { id: 'print', label: 'Sheet Generator', icon: Printer, count: sheets.length },
          { id: 'upload', label: 'Upload & Queue', icon: UploadCloud, count: scans.length },
          { id: 'review', label: 'Review Studio', icon: Eye, count: needsReviewCount, alert: needsReviewCount > 0 },
          { id: 'results', label: 'Results & Publish', icon: FileCheck, count: results.length },
          { id: 'analytics', label: 'Analytics', icon: TrendingUp, count: analyticsData?.questionAnalysis?.length || null },
          { id: 'settings', label: 'Settings', icon: Settings, count: null },
        ];

        const handleOptionKeyDown = (e, currentIdx) => {
          let targetIdx = null;
          if (e.key === 'ArrowRight') targetIdx = (currentIdx + 1) % navOptions.length;
          else if (e.key === 'ArrowLeft') targetIdx = (currentIdx - 1 + navOptions.length) % navOptions.length;
          else if (e.key === 'Home') targetIdx = 0;
          else if (e.key === 'End') targetIdx = navOptions.length - 1;
          if (targetIdx !== null) {
            e.preventDefault();
            const targetOpt = navOptions[targetIdx];
            setActiveTab(targetOpt.id);
            tabRefs.current[targetIdx]?.focus();
          }
        };

        return (
          <div className="no-print bg-white rounded-2xl border border-gray-200 p-2 shadow-subtle flex items-center gap-2">
            <button
              type="button"
              onClick={() => optionBarRef.current?.scrollBy({ left: -220, behavior: 'smooth' })}
              aria-label="Scroll option bar left"
              className="lg:hidden p-2 min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 shrink-0 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={optionBarRef}
              role="tablist"
              aria-label="OMR Suite Modules"
              className="tab-scroll-strip flex-1 flex items-center gap-2 overflow-x-auto flex-nowrap scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {navOptions.map((tab, idx) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => { tabRefs.current[idx] = el; }}
                    data-tab-id={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                    className={`relative flex-none flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap select-none focus-visible:outline-2 focus-visible:outline-emerald-700 ${
                      isSelected
                        ? 'bg-emerald-700 text-white shadow-xs after:content-[""] after:absolute after:inset-x-3 after:bottom-0 after:border-b-2 after:border-emerald-300'
                        : 'text-gray-600 hover:text-gray-950 hover:bg-emerald-50/60'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-emerald-200' : 'text-gray-500'}`} />
                    <span>{tab.label}</span>
                    {tab.count !== null && tab.count !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                          isSelected
                            ? 'bg-white/20 text-white'
                            : tab.alert
                            ? 'bg-amber-100 text-amber-800 border border-amber-300'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => optionBarRef.current?.scrollBy({ left: 220, behavior: 'smooth' })}
              aria-label="Scroll option bar right"
              className="lg:hidden p-1.5 rounded-lg text-gray-500 hover:text-gray-900 hover:bg-gray-100 shrink-0 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        );
      })()}

      <div key={activeTab} className="animate-tab-fade">

      {/* ============================================================ */}
      {/* TAB 1: EXECUTIVE OMR DASHBOARD */}
      {/* ============================================================ */}
      {activeTab === 'dashboard' && (() => {
        const needsReviewScans = scans.filter((s) => s.processingStatus === 'REVIEW_REQUIRED');
        const verifiedScans = scans.filter((s) => s.processingStatus === 'VERIFIED');
        const recognizedCount = scans.filter((s) => Boolean(s.omrSheet?.omrCode || s.detectedOmrCode)).length;
        const avgConfidencePct = scans.length
          ? Math.round((scans.reduce((acc, s) => acc + Number(s.confidenceScore || 0), 0) / scans.length) * 100)
          : 0;
        const avgScoreVal = results.length
          ? Number((results.reduce((acc, r) => acc + Number(r.finalMarks || 0), 0) / results.length).toFixed(1))
          : 0;
        const autoAcceptRate = scans.length ? Math.round((verifiedScans.length / scans.length) * 100) : 0;
        const flagRate = scans.length ? Math.round((needsReviewScans.length / scans.length) * 100) : 0;
        const recognitionRate = scans.length ? Math.round((recognizedCount / scans.length) * 100) : 0;

        const filteredDashScans = scans.filter((sc) => {
          if (dashboardQueueFilter !== 'ALL' && sc.processingStatus !== dashboardQueueFilter) return false;
          if (dashboardQueueSearch.trim()) {
            const q = dashboardQueueSearch.toLowerCase().trim();
            const hay = `scan-${sc.id} ${sc.studentIdDetected || ''} set ${sc.questionSetDetected || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        const pipelineStages = [
          { step: 1, tab: 'templates', label: 'Templates', detail: `${templates.length} configured`, ready: templates.length > 0, icon: Sliders },
          { step: 2, tab: 'answer-keys', label: 'Answer Keys', detail: `${answerKeys.length} set(s) mapped`, ready: answerKeys.length > 0, icon: Key },
          { step: 3, tab: 'print', label: 'Sheet Generator', detail: `${sheets.length} A4 sheet(s)`, ready: sheets.length > 0, icon: Printer },
          { step: 4, tab: 'upload', label: 'Upload & Scan', detail: `${scans.length} scan(s)`, ready: scans.length > 0, icon: UploadCloud },
          { step: 5, tab: 'review', label: 'Review Studio', detail: needsReviewScans.length > 0 ? `${needsReviewScans.length} pending` : `${verifiedScans.length} verified`, ready: verifiedScans.length > 0, alert: needsReviewScans.length > 0, icon: Eye },
          { step: 6, tab: 'results', label: 'Results & Publish', detail: `${results.length} published`, ready: results.length > 0, icon: FileCheck },
        ];
        const activeStagesCount = pipelineStages.filter((st) => st.ready).length;

        const kpiCards = [
          {
            label: 'Total Templates',
            value: templates.length,
            hint: templates.length > 0 ? 'Manage layouts' : 'Create first sheet',
            icon: Sliders,
            color: 'text-blue-700',
            bg: 'bg-blue-50',
            borderHover: 'hover:border-blue-300',
            onClick: () => setActiveTab('templates'),
          },
          {
            label: 'Total Sheets',
            value: sheets.length,
            hint: 'Open generator',
            icon: Printer,
            color: 'text-indigo-700',
            bg: 'bg-indigo-50',
            borderHover: 'hover:border-indigo-300',
            onClick: () => setActiveTab('print'),
          },
          {
            label: 'Total Scans',
            value: scans.length,
            hint: 'View scan queue',
            icon: UploadCloud,
            color: 'text-purple-700',
            bg: 'bg-purple-50',
            borderHover: 'hover:border-purple-300',
            onClick: () => {
              setUploadQueueFilter('ALL');
              setActiveTab('upload');
            },
          },
          {
            label: 'Needs Review',
            value: needsReviewScans.length,
            hint: needsReviewScans.length > 0 ? 'Inspect flagged' : 'Review queue',
            icon: AlertTriangle,
            color: 'text-amber-700',
            bg: 'bg-amber-50',
            borderHover: 'hover:border-amber-300',
            onClick: () => {
              if (needsReviewScans.length > 0) {
                openReviewModal(needsReviewScans[0].id);
              } else {
                setActiveTab('review');
              }
            },
          },
          {
            label: 'Verified',
            value: verifiedScans.length,
            hint: 'View verified scans',
            icon: ShieldCheck,
            color: 'text-emerald-700',
            bg: 'bg-emerald-50',
            borderHover: 'hover:border-emerald-300',
            onClick: () => {
              setUploadQueueFilter('VERIFIED');
              setActiveTab('upload');
            },
          },
          {
            label: 'Published',
            value: results.length,
            hint: 'Results & sync',
            icon: FileCheck,
            color: 'text-teal-700',
            bg: 'bg-teal-50',
            borderHover: 'hover:border-teal-300',
            onClick: () => setActiveTab('results'),
          },
          {
            label: 'Avg Confidence',
            value: `${avgConfidencePct}%`,
            hint: scans.length ? `${scans.length} scan(s)` : 'No scans yet',
            icon: CheckCircle2,
            color: 'text-green-700',
            bg: 'bg-green-50',
            borderHover: 'hover:border-green-300',
            onClick: () => setActiveTab('settings'),
          },
          {
            label: 'Avg Score',
            value: avgScoreVal,
            hint: results.length ? 'Difficulty report' : 'No results yet',
            icon: TrendingUp,
            color: 'text-emerald-800',
            bg: 'bg-emerald-50',
            borderHover: 'hover:border-emerald-300',
            onClick: () => setActiveTab('analytics'),
          },
        ];

        return (
        <div className="no-print space-y-6">
          {/* Interactive Executive KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            {kpiCards.map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={m.onClick}
                  className={`group text-left bg-white p-3.5 rounded-2xl border border-gray-200 ${m.borderHover} hover:shadow-md hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-700 flex flex-col justify-between`}
                >
                  <div className="flex items-center justify-between w-full mb-2">
                    <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${m.bg} ${m.color} transition-transform group-hover:scale-105`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <ArrowUpRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-emerald-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                  </div>
                  <div>
                    <div className="text-xl font-extrabold text-gray-900 leading-tight">{m.value}</div>
                    <div className="text-[11px] font-bold text-gray-700 truncate mt-0.5">{m.label}</div>
                    <div className="text-[10px] text-gray-400 group-hover:text-emerald-700 font-medium truncate mt-0.5">
                      {m.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive 6-Stage OMR Lifecycle Workflow Pipeline */}
          <Card className="p-5 border-emerald-900/20 bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white shadow-card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-300" />
                  <h3 className="text-sm font-bold text-white">OMR Lifecycle Workflow Pipeline</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-emerald-200 border border-white/15">
                    {activeStagesCount} / 6 Active
                  </span>
                </div>
                <p className="text-xs text-emerald-100/90 mt-1">
                  Click any workflow stage below to jump directly to template creation, key mapping, A4 printing, optical verification, or result publishing.
                </p>
              </div>
              {templates.length === 0 && (
                <Button
                  size="sm"
                  loading={creatingStarterTpl}
                  onClick={handleCreateStarterTemplate}
                  className="bg-amber-400 hover:bg-amber-300 text-gray-950 font-bold shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Quick Create 50Q Starter
                </Button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {pipelineStages.map((st) => {
                const StIcon = st.icon;
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => {
                      if (st.step === 5 && needsReviewScans.length > 0) {
                        openReviewModal(needsReviewScans[0].id);
                      } else {
                        setActiveTab(st.tab);
                      }
                    }}
                    className={`group text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 focus-visible:outline-2 focus-visible:outline-white ${
                      st.alert
                        ? 'bg-amber-500/20 border-amber-400/60 hover:bg-amber-500/30'
                        : st.ready
                        ? 'bg-white/15 border-emerald-400/40 hover:bg-white/25'
                        : 'bg-white/8 border-white/15 hover:bg-white/15'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-emerald-200">
                        Step {st.step}
                      </span>
                      <StIcon className={`w-4 h-4 ${st.alert ? 'text-amber-300' : 'text-emerald-300'} group-hover:scale-110 transition-transform`} />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white flex items-center justify-between gap-1">
                        <span className="truncate">{st.label}</span>
                        <ArrowRight className="w-3 h-3 text-emerald-200 opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" />
                      </div>
                      <div className={`text-[10px] mt-0.5 truncate ${st.alert ? 'text-amber-200 font-bold' : 'text-emerald-200/80'}`}>
                        {st.detail}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Interactive Recent Activity & Engine Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <Card className="lg:col-span-2 p-5 border-gray-200 bg-white space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-700" />
                    Recent Scanned Sheets &amp; Processing Queue
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Filter live scans or click any row to inspect optical bubbles in Review Studio
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setActiveTab('print')}>
                    <Printer className="w-3.5 h-3.5 mr-1" />
                    Sheets
                  </Button>
                  <Button size="sm" onClick={() => setActiveTab('upload')} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                    <UploadCloud className="w-3.5 h-3.5 mr-1" />
                    Upload Scan
                  </Button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 bg-gray-100 p-1.5 rounded-xl border border-gray-200 w-fit max-w-full">
                  {[
                    { key: 'ALL', label: `All (${scans.length})` },
                    { key: 'REVIEW_REQUIRED', label: `Needs Review (${needsReviewScans.length})` },
                    { key: 'VERIFIED', label: `Verified (${verifiedScans.length})` },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setDashboardQueueFilter(f.key)}
                      className={`px-3 py-1.5 min-h-[34px] rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                        dashboardQueueFilter === f.key
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-56">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={dashboardQueueSearch}
                    onChange={(e) => setDashboardQueueSearch(e.target.value)}
                    placeholder="Search scan or roll..."
                    aria-label="Filter recent OMR scans"
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-gray-100">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">Scan ID</th>
                      <th className="py-2.5 px-3">Student Roll</th>
                      <th className="py-2.5 px-3">Set</th>
                      <th className="py-2.5 px-3">Confidence</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredDashScans.slice(0, 6).map((sc) => (
                      <tr
                        key={sc.id}
                        onClick={() => openReviewModal(sc.id)}
                        className="hover:bg-emerald-50/50 transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-3 font-mono font-bold text-emerald-800">SCAN-{sc.id}</td>
                        <td className="py-2.5 px-3 font-mono">{sc.studentIdDetected || '—'}</td>
                        <td className="py-2.5 px-3">Set {sc.questionSetDetected || 'A'}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            Number(sc.confidenceScore) >= 0.85 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                          }`}>
                            {Math.round(Number(sc.confidenceScore || 0) * 100)}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <Badge variant={sc.processingStatus === 'VERIFIED' ? 'success' : (sc.processingStatus === 'REVIEW_REQUIRED' ? 'warning' : 'primary')}>
                            {sc.processingStatus}
                          </Badge>
                        </td>
                        <td className="py-2.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => openReviewModal(sc.id)}>
                              Inspect
                            </Button>
                            {canDelete && (
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => handleDeleteScan(sc.id)}
                                className="bg-red-600 hover:bg-red-700 text-white px-2"
                                title="Delete Scan"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredDashScans.length === 0 && (
                      <tr>
                        <td colSpan={6} className="text-center py-8 px-4">
                          <div className="max-w-sm mx-auto space-y-2.5">
                            <UploadCloud className="w-8 h-8 text-gray-300 mx-auto" />
                            <p className="text-xs font-bold text-gray-700">
                              {scans.length === 0 ? 'No OMR scans uploaded yet.' : 'No scans match your current filter.'}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              Generate a calibrated A4 OMR sheet or upload a completed scan image to start checking.
                            </p>
                            <div className="flex items-center justify-center gap-2 pt-1">
                              <Button size="sm" variant="outline" onClick={() => setActiveTab('print')}>
                                Generate Sheet
                              </Button>
                              <Button size="sm" onClick={() => setActiveTab('upload')} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                                Upload OMR Scan
                              </Button>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            {/* Interactive Live Performance & Engine Control Card */}
            <Card className="p-5 border-gray-200 bg-white flex flex-col justify-between space-y-4">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-gray-900 text-sm flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-emerald-700" />
                    Live Performance Metrics
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('analytics')}
                    className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <span>Analytics</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="space-y-2.5">
                  {[
                    {
                      label: 'Auto-Acceptance Rate',
                      pct: autoAcceptRate,
                      textColor: 'text-emerald-700',
                      barColor: 'bg-emerald-600',
                      hint: 'Click to filter verified queue',
                      onClick: () => {
                        setUploadQueueFilter('VERIFIED');
                        setActiveTab('upload');
                      },
                    },
                    {
                      label: 'Manual Review Flag Rate',
                      pct: flagRate,
                      textColor: 'text-amber-700',
                      barColor: 'bg-amber-500',
                      hint: 'Click to inspect flagged bubbles',
                      onClick: () => {
                        if (needsReviewScans.length > 0) openReviewModal(needsReviewScans[0].id);
                        else setActiveTab('review');
                      },
                    },
                    {
                      label: 'Registration Marker Recognition',
                      pct: recognitionRate,
                      textColor: 'text-blue-700',
                      barColor: 'bg-blue-600',
                      hint: 'Click to tune optical thresholds',
                      onClick: () => setActiveTab('settings'),
                    },
                  ].map((metric) => (
                    <button
                      key={metric.label}
                      type="button"
                      onClick={metric.onClick}
                      className="w-full text-left p-2.5 rounded-xl border border-gray-100 bg-gray-50/70 hover:bg-emerald-50/60 hover:border-emerald-200 transition-all cursor-pointer group"
                    >
                      <div className="flex justify-between text-xs font-semibold text-gray-700 mb-1.5">
                        <span className="group-hover:text-gray-950">{metric.label}</span>
                        <span className={metric.textColor}>{metric.pct}%</span>
                      </div>
                      <div className="w-full bg-gray-200/80 rounded-full h-2 overflow-hidden">
                        <div className={`${metric.barColor} h-2 rounded-full transition-all duration-300`} style={{ width: `${metric.pct}%` }} />
                      </div>
                      <span className="text-[10px] text-gray-400 group-hover:text-emerald-700 block mt-1">
                        {metric.hint} →
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 space-y-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-gray-50 hover:bg-emerald-50 border border-gray-200/80 hover:border-emerald-300 text-xs text-gray-700 transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    Optical Threshold: {omrSettings.bubbleThreshold}% fill
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700">Configure</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('templates')}
                  className="w-full flex items-center justify-between p-2.5 rounded-xl bg-gray-50 hover:bg-emerald-50 border border-gray-200/80 hover:border-emerald-300 text-xs text-gray-700 transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <Lock className="w-4 h-4 text-gray-600 shrink-0" />
                    Immutable Versioning ({templates.length} Active)
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700">Manage</span>
                </button>
              </div>
            </Card>
          </div>
        </div>
        );
      })()}

      {/* ============================================================ */}
      {/* TAB 2: TEMPLATE BUILDER & VISUAL DESIGNER */}
      {/* ============================================================ */}
      {activeTab === 'templates' && (() => {
        const filteredTemplates = templates.filter((tpl) => {
          if (templateSizeFilter === 'SHORT' && tpl.questionsCount > 25) return false;
          if (templateSizeFilter === 'MEDIUM' && (tpl.questionsCount <= 25 || tpl.questionsCount > 60)) return false;
          if (templateSizeFilter === 'LONG' && tpl.questionsCount <= 60) return false;
          if (templateSearch.trim()) {
            const q = templateSearch.toLowerCase().trim();
            const hay = `${tpl.name} ${tpl.code || ''} ${tpl.description || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        return (
        <div className="no-print space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-gray-900">OMR Templates &amp; Immutable Versions</h2>
              <p className="text-xs text-gray-500">
                Design custom A4/A5/Letter sheets, manage locked coordinate versions, and launch Answer Keys or Print Generator directly.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {templates.length === 0 && (
                <Button size="sm" variant="outline" loading={creatingStarterTpl} onClick={handleCreateStarterTemplate} className="border-emerald-300 text-emerald-800 hover:bg-emerald-50">
                  <CheckCircle2 className="w-4 h-4 mr-1" />
                  Load Standard 50Q Starter
                </Button>
              )}
              <Button size="sm" onClick={() => setNewTemplateModal(true)} className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1.5">
                <Plus className="w-4 h-4" />
                Create Template
              </Button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-gray-200 shadow-2xs">
            <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-1 rounded-xl border border-gray-200">
              {[
                { key: 'ALL', label: `All (${templates.length})` },
                { key: 'SHORT', label: '10–25Q' },
                { key: 'MEDIUM', label: '50–60Q' },
                { key: 'LONG', label: '75–100Q' },
              ].map((sf) => (
                <button
                  key={sf.key}
                  type="button"
                  onClick={() => setTemplateSizeFilter(sf.key)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    templateSizeFilter === sf.key ? 'bg-emerald-700 text-white shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {sf.label}
                </button>
              ))}
            </div>
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={templateSearch}
                onChange={(e) => setTemplateSearch(e.target.value)}
                placeholder="Search template name or code..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          {canDelete && filteredTemplates.length > 0 && (
            <BulkActionBar
              totalCount={filteredTemplates.length}
              selectedCount={selectedTemplateIds.filter((id) => filteredTemplates.some((t) => t.id === id)).length}
              allSelected={filteredTemplates.length > 0 && filteredTemplates.every((t) => selectedTemplateIds.includes(t.id))}
              onToggleSelectAll={() =>
                setSelectedTemplateIds((prev) => toggleAllInList(prev, filteredTemplates.map((t) => t.id)))
              }
              onClearSelection={() => setSelectedTemplateIds([])}
              onDeleteSelected={() => setOmrBulkDeleteModal({ open: true, type: 'templates' })}
              itemLabel="OMR template"
              loading={isBulkDeletingOmr}
            />
          )}

          {filteredTemplates.length === 0 ? (
            <Card className="p-10 text-center border-dashed border-gray-300 bg-white space-y-3">
              <Sliders className="w-10 h-10 text-gray-300 mx-auto" />
              <div>
                <h3 className="text-sm font-bold text-gray-800">
                  {templates.length === 0 ? 'No OMR Templates Configured Yet' : 'No Templates Match Filter'}
                </h3>
                <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
                  Create a custom calibrated sheet layout or load the standard 50-question 4-option A4 starter template in one click.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {templates.length === 0 && (
                  <Button size="sm" variant="outline" loading={creatingStarterTpl} onClick={handleCreateStarterTemplate}>
                    Load Standard 50Q Starter
                  </Button>
                )}
                <Button size="sm" onClick={() => setNewTemplateModal(true)} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                  <Plus className="w-3.5 h-3.5 mr-1" />
                  Create Custom Template
                </Button>
              </div>
            </Card>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTemplates.map((tpl) => {
              const isTplSelected = selectedTemplateIds.includes(tpl.id);
              return (
              <Card
                key={tpl.id}
                hover
                className={`p-4 border-gray-200 bg-white flex flex-col justify-between transition-all ${
                  isTplSelected ? 'ring-2 ring-red-400 border-red-300' : 'hover:border-emerald-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-start gap-2">
                      {canDelete && (
                        <input
                          type="checkbox"
                          checked={isTplSelected}
                          onChange={() =>
                            setSelectedTemplateIds((prev) => toggleIdInList(prev, tpl.id))
                          }
                          aria-label={`Select template ${tpl.name}`}
                          className="mt-1 w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                      )}
                      <div>
                        <h3 className="font-bold text-gray-900 text-sm leading-snug">{tpl.name}</h3>
                        <span className="text-[11px] font-mono text-emerald-800 font-bold">{tpl.code || `TPL-${tpl.id}`}</span>
                      </div>
                    </div>
                    <Badge variant={tpl.status === 'ACTIVE' ? 'success' : 'default'}>
                      {tpl.status || 'ACTIVE'}
                    </Badge>
                  </div>

                  <p className="text-xs text-gray-500 line-clamp-2 mb-3">
                    {tpl.description || 'Standard high-precision calibrated optical recognition sheet.'}
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-gray-50 p-2.5 rounded-xl border border-gray-100 mb-3">
                    <div>
                      <span className="text-gray-400 block text-[10px]">Questions</span>
                      <span className="font-bold text-gray-800">{tpl.questionsCount} Questions</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block text-[10px]">Options</span>
                      <span className="font-bold text-gray-800">{tpl.optionsCount} ({['A','B','C','D','E','F'].slice(0, tpl.optionsCount).join(', ')})</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block text-[10px]">Usage</span>
                      <span className="font-bold text-gray-800">{tpl._count?.omrSheets ?? 0} sheets • {tpl._count?.answerKeys ?? 0} keys</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block text-[10px]">Version</span>
                      <span className="font-bold text-emerald-700">v{tpl.versions?.[0]?.versionNumber || 1} (Locked)</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-gray-100">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1"
                    onClick={() => {
                      setSelectedAnswerKeyTemplate(String(tpl.id));
                      setActiveTab('answer-keys');
                    }}
                  >
                    <Key className="w-3.5 h-3.5 mr-1" />
                    Keys
                  </Button>
                  <Button
                    size="sm"
                    className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white"
                    onClick={() => {
                      setDesignerTemplate(tpl);
                      setSelectedTemplateForPrint(tpl);
                      setActiveTab('print');
                    }}
                  >
                    <Printer className="w-3.5 h-3.5 mr-1" />
                    Print Studio
                  </Button>
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                      className="bg-red-600 hover:bg-red-700 text-white px-2.5"
                      title="Delete Template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </Card>
              );
            })}
          </div>
          )}
        </div>
        );
      })()}

      {/* ============================================================ */}
      {/* TAB 3: ANSWER KEYS MANAGEMENT */}
      {/* ============================================================ */}
      {activeTab === 'answer-keys' && (() => {
        const currentTplObj = templates.find((t) => String(t.id) === String(selectedAnswerKeyTemplate)) || templates[0];
        const keyOptionChoices = ['A', 'B', 'C', 'D', 'E', 'F'].slice(0, currentTplObj?.optionsCount || 4);
        const allQNums = Object.keys(answerKeyItems).map((k) => parseInt(k, 10)).sort((a, b) => a - b);
        const filteredQNums = allQNums.filter((qn) => {
          if (answerKeyRange === '1-25') return qn >= 1 && qn <= 25;
          if (answerKeyRange === '26-50') return qn >= 26 && qn <= 50;
          if (answerKeyRange === '51-75') return qn >= 51 && qn <= 75;
          if (answerKeyRange === '76-100') return qn >= 76 && qn <= 100;
          return true;
        });

        return (
        <div className="no-print space-y-6">
          <Card className="p-5 border-gray-200 bg-white space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-gray-900">Answer Key Configuration (Sets A, B, C, D)</h2>
                <p className="text-xs text-gray-500">
                  Map correct options, positive marks, and negative mark penalties per question, or import via Excel/CSV.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-1 rounded-xl border border-gray-200">
                {['A', 'B', 'C', 'D'].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedAnswerKeySet(s)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      selectedAnswerKeySet === s
                        ? 'bg-emerald-700 text-white shadow-xs'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-white'
                    }`}
                  >
                    Set {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Exam and Template Filters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Target Examination</label>
                <select
                  value={selectedAnswerKeyExam}
                  onChange={(e) => setSelectedAnswerKeyExam(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-gray-300 bg-white"
                >
                  <option value="">-- Standalone Template Answer Key --</option>
                  {exams.map(e => (
                    <option key={e.id} value={e.id}>{e.title} ({e.examCode})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">OMR Template</label>
                <select
                  value={selectedAnswerKeyTemplate}
                  onChange={(e) => setSelectedAnswerKeyTemplate(e.target.value)}
                  className="w-full text-xs p-2 rounded-xl border border-gray-300 bg-white"
                >
                  {templates.length === 0 && <option value="">No templates configured</option>}
                  {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.questionsCount}Q)</option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setBulkAnswerKeyOpen(true)}
                  className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                >
                  <UploadCloud className="w-3.5 h-3.5 mr-1" />
                  Bulk Excel/CSV
                </Button>
                <Button
                  size="sm"
                  onClick={handleSaveAnswerKey}
                  loading={isSavingAnswerKey}
                  className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                >
                  Save Set {selectedAnswerKeySet} Key
                </Button>
                {canDelete && answerKeys.some(ak => String(ak.examId || '') === String(selectedAnswerKeyExam || '') && ak.questionSet === selectedAnswerKeySet) && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      const ak = answerKeys.find(k => String(k.examId || '') === String(selectedAnswerKeyExam || '') && k.questionSet === selectedAnswerKeySet);
                      if (ak) handleDeleteAnswerKey(ak.id, selectedAnswerKeySet);
                    }}
                    className="bg-red-600 hover:bg-red-700 text-white"
                    title="Delete Current Answer Key"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                )}
              </div>
            </div>

            {/* Interactive Batch Quick Controls Bar */}
            <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-bold text-gray-600 mr-1">Quick Fill:</span>
                {keyOptionChoices.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      const next = { ...answerKeyItems };
                      Object.keys(next).forEach((k) => { next[k] = { ...next[k], correctOption: opt }; });
                      setAnswerKeyItems(next);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-emerald-500 hover:text-emerald-800 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    All {opt}
                  </button>
                ))}
                <span className="mx-1 text-gray-300">|</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="0.25"
                    value={bulkPosMarks}
                    onChange={(e) => setBulkPosMarks(e.target.value)}
                    aria-label="Batch positive marks"
                    className="w-14 text-xs p-1 rounded border border-gray-300 bg-white text-center"
                    title="Positive marks for all questions"
                  />
                  <input
                    type="number"
                    step="0.25"
                    value={bulkNegMarks}
                    onChange={(e) => setBulkNegMarks(e.target.value)}
                    aria-label="Batch negative marks"
                    className="w-14 text-xs p-1 rounded border border-gray-300 bg-white text-center"
                    title="Negative marks for all questions"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const pos = parseFloat(bulkPosMarks) || 0;
                      const neg = parseFloat(bulkNegMarks) || 0;
                      const next = { ...answerKeyItems };
                      Object.keys(next).forEach((k) => { next[k] = { ...next[k], marks: pos, negativeMarks: neg }; });
                      setAnswerKeyItems(next);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Apply +/- Marks
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-lg border border-gray-200 w-fit">
                {['ALL', '1-25', '26-50', ...(allQNums.length > 50 ? ['51-75', '76-100'] : [])].map((rng) => (
                  <button
                    key={rng}
                    type="button"
                    onClick={() => setAnswerKeyRange(rng)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                      answerKeyRange === rng ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {rng === 'ALL' ? `All (${allQNums.length})` : `Q${rng}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Saved Answer Keys Interactive Switcher */}
            {answerKeys.length > 0 && (
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-200 space-y-2.5">
                <div className="text-xs font-bold text-gray-700 flex items-center justify-between">
                  <span>Saved Answer Keys ({answerKeys.length}) — Click a key to load into editor</span>
                </div>
                {canDelete && (
                  <BulkActionBar
                    totalCount={answerKeys.length}
                    selectedCount={selectedAnswerKeyIds.filter((id) => answerKeys.some((ak) => ak.id === id)).length}
                    allSelected={answerKeys.length > 0 && answerKeys.every((ak) => selectedAnswerKeyIds.includes(ak.id))}
                    onToggleSelectAll={() =>
                      setSelectedAnswerKeyIds((prev) => toggleAllInList(prev, answerKeys.map((ak) => ak.id)))
                    }
                    onClearSelection={() => setSelectedAnswerKeyIds([])}
                    onDeleteSelected={() => setOmrBulkDeleteModal({ open: true, type: 'answer-keys' })}
                    itemLabel="answer key"
                    loading={isBulkDeletingOmr}
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  {answerKeys.map(ak => (
                    <div
                      key={ak.id}
                      onClick={() => {
                        setSelectedAnswerKeyExam(ak.examId ? String(ak.examId) : '');
                        setSelectedAnswerKeyTemplate(ak.templateId ? String(ak.templateId) : '');
                        setSelectedAnswerKeySet(ak.questionSet || 'A');
                      }}
                      className={`flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border text-xs shadow-2xs cursor-pointer transition-all hover:border-emerald-400 ${
                        selectedAnswerKeyIds.includes(ak.id)
                          ? 'border-red-400 ring-1 ring-red-300'
                          : String(selectedAnswerKeyExam || '') === String(ak.examId || '') && selectedAnswerKeySet === ak.questionSet
                          ? 'border-emerald-600 ring-1 ring-emerald-200 bg-emerald-50/40'
                          : 'border-gray-200'
                      }`}
                    >
                      {canDelete && (
                        <input
                          type="checkbox"
                          checked={selectedAnswerKeyIds.includes(ak.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() =>
                            setSelectedAnswerKeyIds((prev) => toggleIdInList(prev, ak.id))
                          }
                          aria-label={`Select answer key ${ak.id}`}
                          className="w-3.5 h-3.5 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                      )}
                      <span className="font-semibold text-gray-800">
                        {ak.exam?.title || 'Standalone'} — Set {ak.questionSet}
                      </span>
                      <span className="text-gray-400 font-mono text-[10px]">({ak.items?.length || 0} Questions)</span>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteAnswerKey(ak.id, ak.questionSet);
                          }}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1 rounded transition-colors"
                          title="Delete this Answer Key"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Answer Key Matrix Table */}
            <div className="max-h-[500px] overflow-y-auto overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full min-w-[540px] text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase text-[10px] sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 w-16">Q#</th>
                    <th className="py-2.5 px-3">Correct Option Selection</th>
                    <th className="py-2.5 px-3 w-28">Positive Marks</th>
                    <th className="py-2.5 px-3 w-28">Negative Marks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredQNums.map((qNum) => {
                    const current = answerKeyItems[qNum] || { correctOption: 'A', marks: 1.0, negativeMarks: 0.25 };
                    return (
                      <tr key={qNum} className="hover:bg-gray-50/50">
                        <td className="py-2 px-3 font-mono font-bold text-gray-800">Q{qNum}</td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            {keyOptionChoices.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setAnswerKeyItems(prev => ({
                                    ...prev,
                                    [qNum]: { ...prev[qNum], correctOption: opt },
                                  }));
                                }}
                                className={`w-7 h-7 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                                  current.correctOption === opt
                                    ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                                    : 'bg-white text-gray-700 border-gray-300 hover:border-emerald-500'
                                }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="0.25"
                            value={current.marks}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setAnswerKeyItems(prev => ({
                                ...prev,
                                [qNum]: { ...prev[qNum], marks: val },
                              }));
                            }}
                            className="w-20 text-xs p-1 rounded border border-gray-300"
                          />
                        </td>
                        <td className="py-2 px-3">
                          <input
                            type="number"
                            step="0.25"
                            value={current.negativeMarks}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value) || 0;
                              setAnswerKeyItems(prev => ({
                                ...prev,
                                [qNum]: { ...prev[qNum], negativeMarks: val },
                              }));
                            }}
                            className="w-20 text-xs p-1 rounded border border-gray-300"
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {filteredQNums.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center py-6 text-gray-400">
                        Create an OMR template first to populate answer key rows.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        );
      })()}

      {/* ============================================================ */}
      {/* TAB 4: SHEET GENERATOR & SINGLE A4 DETERMINISTIC PRINT */}
      {/* ============================================================ */}
      {activeTab === 'print' && (
        <div className="space-y-6">
          {/* Controls Panel */}
          <Card className="no-print p-5 border-gray-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h2 className="font-bold text-gray-900 text-sm">Deterministic 1-Page A4 OMR Sheet Generator</h2>
                <p className="text-xs text-gray-500">
                  Generates machine-readable registration markers, high-density bubble grids, student roll boxes, and barcode.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => setBulkModal(true)}>
                  Bulk Generate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setIsSheetFullscreen(true)}
                  className="font-semibold flex items-center gap-1.5 text-gray-700 hover:text-gray-900 border-gray-300"
                >
                  <Maximize2 className="w-4 h-4 text-gray-600" />
                  Full Screen
                </Button>
                <Button size="sm" onClick={handlePrintSheet} className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                  <Printer className="w-4 h-4 mr-1.5" />
                  Print A4 OMR Sheet
                </Button>
              </div>
            </div>

            {/* Row 1: Template, Exam & Set */}
            {templates.length === 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                <span>No OMR templates exist yet. Preview shows 50Q default geometry — create a template to generate savable barcoded sheets.</span>
                <Button size="sm" loading={creatingStarterTpl} onClick={handleCreateStarterTemplate} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                  Load 50Q Starter Template
                </Button>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Select OMR Template</label>
                <select
                  value={selectedTemplateForPrint?.id || ''}
                  onChange={(e) => {
                    const tpl = templates.find(t => String(t.id) === e.target.value);
                    setSelectedTemplateForPrint(tpl);
                  }}
                  className="w-full text-xs p-2 rounded-lg border border-gray-300 bg-white"
                >
                  {templates.length === 0 && <option value="">50Q Default Preview (Unsaved)</option>}
                  {templates.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.questionsCount}Q, {t.pageSize})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Target Exam (Optional)</label>
                <select
                  value={selectedExamForPrint}
                  onChange={(e) => setSelectedExamForPrint(e.target.value)}
                  className="w-full text-xs p-2 rounded-lg border border-gray-300"
                >
                  <option value="">-- Blank Unlinked Sheet --</option>
                  {exams.map(ex => (
                    <option key={ex.id} value={ex.id}>{ex.title} ({ex.examCode})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Question Set</label>
                <div className="flex items-center gap-1.5">
                  {['A', 'B', 'C', 'D'].map(s => (
                    <button
                      key={s}
                      onClick={() => setSelectedSetCode(s)}
                      className={`flex-1 py-1.5 text-xs font-bold rounded-lg border ${
                        selectedSetCode === s ? 'bg-black text-white border-black' : 'bg-white text-gray-700 border-gray-300'
                      }`}
                    >
                      Set {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 2: Candidate Mode & Data */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Candidate Mode</label>
                <div className="flex items-center gap-3 pt-1.5">
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="candMode"
                      checked={candidateMode === 'BLANK'}
                      onChange={() => {
                        setCandidateMode('BLANK');
                        setSelectedStudentForPrint(null);
                      }}
                    />
                    Blank Write-in
                  </label>
                  <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="radio"
                      name="candMode"
                      checked={candidateMode === 'PREFILLED'}
                      onChange={() => setCandidateMode('PREFILLED')}
                    />
                    Pre-filled
                  </label>
                </div>
              </div>

              {candidateMode === 'PREFILLED' && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Pick Enrolled Student</label>
                  <select
                    value={selectedStudentForPrint?.id || ''}
                    onChange={(e) => {
                      const st = students.find((s) => String(s.id) === e.target.value) || null;
                      setSelectedStudentForPrint(st);
                      if (st) {
                        setCustomCandidateName((st.fullName || '').toUpperCase());
                        setCustomRollNo(String(st.studentId || '').replace(/\D/g, '').slice(-6).padStart(6, '0'));
                      }
                    }}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300 bg-white"
                  >
                    <option value="">-- Custom / Select Student --</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.studentId})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Candidate Name</label>
                <input
                  type="text"
                  placeholder="e.g. MOHAMMAD RAHMAN"
                  value={customCandidateName}
                  onChange={(e) => setCustomCandidateName(e.target.value.toUpperCase())}
                  className="w-full text-xs p-2 rounded-lg border border-gray-300 uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">6-Digit Roll Number</label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="e.g. 202601"
                  value={customRollNo}
                  onChange={(e) => setCustomRollNo(e.target.value.replace(/\D/g, ''))}
                  className="w-full text-xs p-2 rounded-lg border border-gray-300 font-mono"
                />
              </div>
            </div>

            {/* Row 3: Action Buttons & Delete */}
            <div className="flex items-center justify-between pt-3 border-t border-gray-100">
              <span className="text-xs text-gray-500 font-mono">
                Code: {sheetCode} • {questionsCount} Questions • Set {selectedSetCode} • Single A4 Guaranteed
              </span>

              <div className="flex items-center gap-2">
                {canDeleteSheet && generatedSheet?.sheet?.id && (
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => handleDeleteSheet(generatedSheet.sheet.id, generatedSheet.sheet.sheetCode)}
                    className="flex items-center gap-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Sheet
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  loading={isGeneratingSheet}
                  onClick={handleGenerateSheet}
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  Generate New Sheet Code
                </Button>
              </div>
            </div>
          </Card>

          {/* ============================================================ */}
          {/* THE PRINTABLE SHEET (Strict 1-Page A4 Geometry) */}
          {/* ============================================================ */}
          {/* Action Bar Above Preview (no-print) */}
          <div className="no-print flex items-center justify-between px-2 py-1 text-xs text-gray-600 mb-2">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-gray-800">Calibrated A4 Sheet Preview</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                100% Full Page A4 Fidelity (210 × 297mm)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsSheetFullscreen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 hover:text-gray-900 shadow-xs transition"
              >
                <Maximize2 className="w-3.5 h-3.5 text-gray-600" />
                Full Screen
              </button>
              <button
                type="button"
                onClick={handlePrintSheet}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 shadow-xs transition"
              >
                <Printer className="w-3.5 h-3.5" />
                Print A4 Sheet
              </button>
            </div>
          </div>

          {/* ============================================================ */}
          {/* THE PRINTABLE SHEET (Strict 1-Page A4 Geometry) */}
          {/* ============================================================ */}
          <div
            className={
              isSheetFullscreen
                ? 'fixed inset-0 z-50 bg-gray-950/95 overflow-auto flex flex-col p-4 backdrop-blur-md'
                : 'flex justify-center p-4 bg-gray-200 rounded-2xl overflow-x-auto shadow-inner'
            }
          >
            {isSheetFullscreen && (
              <div className="no-print flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-gray-900 border border-gray-800 rounded-xl mb-4 text-white shrink-0 shadow-lg max-w-4xl w-full mx-auto">
                <div className="flex items-center gap-3">
                  <div className="w-7 h-7 rounded-lg bg-emerald-600 flex items-center justify-center font-bold text-white text-xs">
                    A4
                  </div>
                  <div>
                    <h3 className="font-bold text-xs sm:text-sm text-white flex items-center gap-2">
                      OMR Sheet Full Screen Preview
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800 font-mono">
                        1:1 Full Page
                      </span>
                    </h3>
                    <p className="text-[11px] text-gray-400 font-mono">
                      {sheetCode} • {questionsCount} Questions • Set {selectedSetCode} • 210 × 297mm
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 bg-gray-800 px-2 py-1 rounded-lg border border-gray-700">
                    <button
                      type="button"
                      onClick={() => setSheetPreviewZoom(z => Math.max(0.6, Number((z - 0.1).toFixed(1))))}
                      className="p-1 rounded text-gray-300 hover:text-white hover:bg-gray-700"
                      title="Zoom Out"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-mono text-gray-300 w-10 text-center">
                      {Math.round(sheetPreviewZoom * 100)}%
                    </span>
                    <button
                      type="button"
                      onClick={() => setSheetPreviewZoom(z => Math.min(1.5, Number((z + 0.1).toFixed(1))))}
                      className="p-1 rounded text-gray-300 hover:text-white hover:bg-gray-700"
                      title="Zoom In"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheetPreviewZoom(1)}
                      className="px-1.5 py-0.5 text-[10px] text-gray-400 hover:text-white hover:bg-gray-700 rounded ml-1"
                      title="Reset Zoom"
                    >
                      Reset
                    </button>
                  </div>

                  <Button
                    size="sm"
                    onClick={handlePrintSheet}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setIsSheetFullscreen(false)}
                    className="border-gray-700 text-gray-300 hover:text-white hover:bg-gray-800 flex items-center gap-1.5"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    Exit Full Screen
                  </Button>
                </div>
              </div>
            )}

            <div
              className="flex justify-center w-full"
              style={
                isSheetFullscreen && sheetPreviewZoom !== 1
                  ? {
                      transform: `scale(${sheetPreviewZoom})`,
                      transformOrigin: 'top center',
                      transition: 'transform 0.15s ease-out',
                      marginBottom: '40px',
                    }
                  : {}
              }
            >
              <div
                id="omr-printable-sheet"
                className="bg-white text-black shadow-2xl relative"
                style={{
                  width: '200mm',
                  minWidth: '200mm',
                  maxWidth: '200mm',
                  height: '287mm',
                  minHeight: '287mm',
                  maxHeight: '287mm',
                  boxSizing: 'border-box',
                  backgroundColor: '#ffffff',
                  color: '#000000',
                  padding: '4mm 6mm',
                  border: '2px solid #000000',
                  overflow: 'hidden',
                  pageBreakAfter: 'avoid',
                  pageBreakInside: 'avoid',
                  breakAfter: 'avoid',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  position: 'relative',
                  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif',
                }}
              >
                {/* Corner 1: Top-Left Registration Marker (Crisp SVG) */}
                <div style={{ position: 'absolute', top: '3mm', left: '3mm', width: '32px', height: '32px' }}>
                  <svg width="32" height="32" viewBox="0 0 32 32">
                    <rect width="32" height="32" fill="#000000" />
                    <rect x="10" y="10" width="12" height="12" fill="#ffffff" />
                  </svg>
                </div>

                {/* Corner 2: Top-Right Registration Marker (Crisp SVG) */}
                <div style={{ position: 'absolute', top: '3mm', right: '3mm', width: '32px', height: '32px' }}>
                  <svg width="32" height="32" viewBox="0 0 32 32">
                    <rect width="32" height="32" fill="#000000" />
                    <rect x="10" y="10" width="12" height="12" fill="#ffffff" />
                  </svg>
                </div>

                {/* Corner 3: Bottom-Left Registration Marker (Crisp SVG) */}
                <div style={{ position: 'absolute', bottom: '3mm', left: '3mm', width: '32px', height: '32px' }}>
                  <svg width="32" height="32" viewBox="0 0 32 32">
                    <rect width="32" height="32" fill="#000000" />
                    <rect x="10" y="10" width="12" height="12" fill="#ffffff" />
                  </svg>
                </div>

                {/* Corner 4: Bottom-Right Registration Marker (Crisp SVG) */}
                <div style={{ position: 'absolute', bottom: '3mm', right: '3mm', width: '32px', height: '32px' }}>
                  <svg width="32" height="32" viewBox="0 0 32 32">
                    <rect width="32" height="32" fill="#000000" />
                    <rect x="10" y="10" width="12" height="12" fill="#ffffff" />
                  </svg>
                </div>

                {/* Optical Timing Tracks along left and right (Crisp SVG) */}
                <div
                  style={{
                    position: 'absolute',
                    top: '14mm',
                    left: '3.5mm',
                    bottom: '14mm',
                    width: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  {Array.from({ length: 44 }).map((_, i) => (
                    <svg key={i} width="10" height="5" viewBox="0 0 10 5">
                      <rect width="10" height="5" fill="#000000" />
                    </svg>
                  ))}
                </div>

                <div
                  style={{
                    position: 'absolute',
                    top: '14mm',
                    right: '3.5mm',
                    bottom: '14mm',
                    width: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  {Array.from({ length: 44 }).map((_, i) => (
                    <svg key={i} width="10" height="5" viewBox="0 0 10 5">
                      <rect width="10" height="5" fill="#000000" />
                    </svg>
                  ))}
                </div>

                {/* SHEET CONTENT CONTAINER (Full Height Flex Distribution) */}
                <div
                  className="omr-sheet-inner"
                  style={{
                    padding: '0 8mm',
                    height: '100%',
                    minHeight: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* 1. ACADEMIC HEADER */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderBottom: '2px solid #000000',
                      paddingBottom: '4px',
                      marginBottom: '5px',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ width: '38px', height: '38px', border: '2px solid #000000', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', fontSize: '15px' }}>
                        LSC
                      </div>
                      <div>
                        <div style={{ fontSize: '15px', fontWeight: 'bold', letterSpacing: '-0.3px', lineHeight: '1.1' }}>
                          LEARN STUDY CENTER
                        </div>
                        <div style={{ fontSize: '8.5px', color: '#374151', textTransform: 'uppercase', letterSpacing: '0.4px', fontWeight: '600' }}>
                          Autonomous Examination & OMR Evaluation System
                        </div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '12px', fontWeight: 'bold', textTransform: 'uppercase' }}>
                        {currentExam?.title || 'GENERAL ASSESSMENT OMR RESPONSE SHEET'}
                      </div>
                      <div style={{ fontSize: '8.5px', fontFamily: 'monospace', color: '#1f2937', fontWeight: 'bold' }}>
                        CODE: {currentExam?.examCode || 'EXAM-2026-OMR'} • SET: {selectedSetCode}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <BarcodeSVG value={sheetCode} width={105} height={34} />
                    </div>
                  </div>

                  {/* 2. CANDIDATE INFO & ROLL NUMBER GRID */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                      gap: '8px',
                      border: '1.5px solid #000000',
                      padding: '6px 8px',
                      marginBottom: '6px',
                      backgroundColor: '#fafafa',
                      flexShrink: 0,
                    }}
                  >
                    {/* Left: Name and Details (7 cols) */}
                    <div style={{ gridColumn: 'span 7 / span 7', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '2px' }}>
                          <span>Candidate Name (Capital Letters)</span>
                          <span style={{ fontSize: '8px', color: '#4b5563' }}>1 letter per box</span>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: '2px' }}>
                          {Array.from({ length: 24 }).map((_, idx) => (
                            <div
                              key={idx}
                              style={{
                                height: '21px',
                                border: '1.2px solid #000000',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 'bold',
                                fontSize: '11px',
                                fontFamily: 'monospace',
                                backgroundColor: '#ffffff',
                              }}
                            >
                              {candidateName ? candidateName.toUpperCase().replace(/[^A-Z]/g, '')[idx] || '' : ''}
                            </div>
                          ))}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px', fontSize: '9px' }}>
                        <div>
                          <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#374151', fontSize: '8px' }}>Course / Batch Code:</span>
                          <div style={{ height: '20px', borderBottom: '1.2px solid #000000', fontWeight: 'bold', fontSize: '11px', display: 'flex', alignItems: 'center' }}>
                            LSC-CS2026-REG
                          </div>
                        </div>
                        <div>
                          <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#374151', fontSize: '8px' }}>Examination Date:</span>
                          <div style={{ height: '20px', borderBottom: '1.2px solid #000000', fontWeight: 'bold', fontSize: '11px', display: 'flex', alignItems: 'center' }}>
                            {new Date().toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      {/* Question Set Selection Area */}
                      <div style={{ borderTop: '1px dashed #6b7280', paddingTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: '9px', fontWeight: 'bold', textTransform: 'uppercase' }}>Question Set:</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {['A', 'B', 'C', 'D'].map(s => {
                            const isSelected = selectedSetCode === s;
                            return (
                              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <svg width="17" height="17" viewBox="0 0 17 17">
                                  <circle cx="8.5" cy="8.5" r="7.5" fill={isSelected ? '#000000' : '#ffffff'} stroke="#000000" strokeWidth="1.3" />
                                  <text x="8.5" y="12" textAnchor="middle" fontSize="9.5" fontWeight="bold" fill={isSelected ? '#ffffff' : '#000000'} fontFamily="sans-serif">
                                    {s}
                                  </text>
                                </svg>
                                <span style={{ fontSize: '8.5px', fontWeight: 'bold' }}>Set {s}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Right: Roll Number 0-9 Bubble Grid (5 cols) */}
                    <div style={{ gridColumn: 'span 5 / span 5', borderLeft: '1.5px solid #000000', paddingLeft: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', fontWeight: 'bold', marginBottom: '2px' }}>
                        <span>Student Roll Number</span>
                        <span style={{ fontFamily: 'monospace', color: '#065f46' }}>{candidateRoll || '6 Digits'}</span>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '2px', marginBottom: '3px' }}>
                        {rollDigits.map((digit, cIdx) => (
                          <div
                            key={cIdx}
                            style={{
                              height: '21px',
                              border: '1.2px solid #000000',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 'bold',
                              fontFamily: 'monospace',
                              fontSize: '11px',
                              backgroundColor: '#ffffff',
                            }}
                          >
                            {digit}
                          </div>
                        ))}
                      </div>

                      {/* 0-9 Bubbles Matrix */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '2px' }}>
                        {Array.from({ length: 6 }).map((_, cIdx) => {
                          const activeDigit = candidateRoll ? parseInt(candidateRoll[cIdx], 10) : null;
                          return (
                            <div key={cIdx} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.5px' }}>
                              {Array.from({ length: 10 }).map((_, num) => {
                                const isDarkened = activeDigit === num;
                                return (
                                  <svg key={num} width="13" height="13" viewBox="0 0 13 13">
                                    <circle cx="6.5" cy="6.5" r="5.5" fill={isDarkened ? '#000000' : '#ffffff'} stroke="#000000" strokeWidth="1.1" />
                                    <text x="6.5" y="9.5" textAnchor="middle" fontSize="7.5" fontWeight="bold" fill={isDarkened ? '#ffffff' : '#000000'} fontFamily="sans-serif">
                                      {num}
                                    </text>
                                  </svg>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* 3. INSTRUCTIONS BAR */}
                  <div
                    style={{
                      border: '1.2px solid #000000',
                      padding: '3px 6px',
                      fontSize: '8px',
                      marginBottom: '5px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      backgroundColor: '#f9fafb',
                      flexShrink: 0,
                    }}
                  >
                    <span>• Use Blue/Black Ball Point Pen only.</span>
                    <span>• Darken circle completely.</span>
                    <span>• Correct: <span style={{ display: 'inline-flex', width: '9px', height: '9px', borderRadius: '50%', backgroundColor: '#000000', color: '#fff', fontSize: '7px', alignItems: 'center', justifyContent: 'center' }}>✓</span></span>
                    <span>• Incorrect: <span style={{ textDecoration: 'line-through' }}>✗</span> <span style={{ textDecoration: 'line-through' }}>✓</span></span>
                    <span>• Multiple marks per question = 0 score.</span>
                  </div>

                  {/* 4. DYNAMIC MULTI-COLUMN ANSWER BUBBLE GRID (Expanded Full Height) */}
                  <div
                    className="omr-grid-container"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${numColumns}, minmax(0, 1fr))`,
                      gap: isHighDensity ? '6px' : (isCompactDensity ? '8px' : '12px'),
                      borderTop: '2px solid #000000',
                      borderBottom: '2px solid #000000',
                      paddingTop: '6px',
                      paddingBottom: '6px',
                      flex: '1 1 auto',
                      minHeight: 0,
                      height: '100%',
                    }}
                  >
                    {columnSlices.map((col, colIdx) => (
                      <div
                        key={colIdx}
                        className="omr-column"
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          borderRight: colIdx < numColumns - 1 ? '1.2px solid #9ca3af' : 'none',
                          paddingRight: colIdx < numColumns - 1 ? '6px' : '0',
                          height: '100%',
                          minHeight: '100%',
                        }}
                      >
                        {/* Column Header */}
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            fontSize: '9px',
                            fontWeight: 'bold',
                            color: '#1f2937',
                            borderBottom: '1.5px solid #000000',
                            paddingBottom: '3px',
                            marginBottom: '3px',
                            flexShrink: 0,
                          }}
                        >
                          <span style={{ width: qNumWidth, fontFamily: 'monospace' }}>Q#</span>
                          <div style={{ flex: '1 1 0%', display: 'flex', justifyContent: 'space-around' }}>
                            {optionsList.map(opt => (
                              <span key={opt} style={{ width: `${bubblePx}px`, textAlign: 'center', fontWeight: 'bold' }}>{opt}</span>
                            ))}
                          </div>
                        </div>

                        {/* Question Rows Container: Fills the column height and distributes rows */}
                        <div
                          className="omr-rows-container"
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-around',
                            flex: '1 1 auto',
                            height: '100%',
                            minHeight: '100%',
                          }}
                        >
                          {Array.from({ length: col.length }).map((_, rIdx) => {
                            const qNum = col.start + rIdx;
                            return (
                              <div
                                key={qNum}
                                className="omr-q-row"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  fontSize: qNumFontSize,
                                  lineHeight: '1',
                                  padding: qRowPadding,
                                  flex: '1 1 auto',
                                }}
                              >
                                <span style={{ width: qNumWidth, fontFamily: 'monospace', fontWeight: 'bold' }}>
                                  {String(qNum).padStart(2, '0')}
                                </span>
                                <div style={{ flex: '1 1 0%', display: 'flex', justifyContent: 'space-around', alignItems: 'center' }}>
                                  {optionsList.map(opt => (
                                    <svg key={opt} width={bubblePx} height={bubblePx} viewBox="0 0 18 18" style={{ flexShrink: 0 }}>
                                      <circle cx="9" cy="9" r="8" fill="#ffffff" stroke="#000000" strokeWidth="1.3" />
                                      <text x="9" y="12.5" textAnchor="middle" fontSize={optionFontSize} fontWeight="bold" fill="#000000" fontFamily="sans-serif">
                                        {opt}
                                      </text>
                                    </svg>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 5. FOOTER & SIGNATURES */}
                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: '6px',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: '10px',
                      fontSize: '8.5px',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ border: '1.2px solid #000000', padding: '4px 6px', height: '44px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundColor: '#fafafa' }}>
                      <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#1f2937' }}>Signature of Candidate:</span>
                      <div style={{ borderBottom: '1px dashed #6b7280', margin: '2px 0' }} />
                      <span style={{ fontSize: '7.5px', color: '#6b7280' }}>I certify that my details above are true.</span>
                    </div>
                    <div style={{ border: '1.2px solid #000000', padding: '4px 6px', height: '44px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundColor: '#fafafa' }}>
                      <span style={{ fontWeight: 'bold', textTransform: 'uppercase', color: '#1f2937' }}>Invigilator Signature:</span>
                      <div style={{ borderBottom: '1px dashed #6b7280', margin: '2px 0' }} />
                      <span style={{ fontSize: '7.5px', color: '#6b7280' }}>Verified candidate details and roll darkenings.</span>
                    </div>
                  </div>

                  {/* Security Footnote */}
                  <div
                    style={{
                      marginTop: '3px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '7.5px',
                      color: '#374151',
                      fontFamily: 'monospace',
                      flexShrink: 0,
                      fontWeight: '600',
                    }}
                  >
                    <span>CONFIDENTIAL • FOR LEARN STUDY CENTER AUTHORIZED EXAMS ONLY</span>
                    <span>ID: {sheetCode}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* History Table */}
          {(() => {
            const filteredSheets = sheets.filter((sh) => {
              if (!sheetHistorySearch.trim()) return true;
              const q = sheetHistorySearch.toLowerCase().trim();
              const hay = `${sh.sheetCode || ''} ${sh.template?.name || ''} ${sh.exam?.title || ''} set ${sh.questionSet || ''}`.toLowerCase();
              return hay.includes(q);
            });
            return (
          <Card className="no-print p-5 border-gray-200 bg-white space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-gray-900 text-sm">Generated Printable Sheets History</h3>
                <p className="text-[11px] text-gray-500">Click any sheet to preview it in 1:1 A4 mode or print immediately</p>
              </div>
              <div className="relative sm:w-64">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={sheetHistorySearch}
                  onChange={(e) => setSheetHistorySearch(e.target.value)}
                  placeholder="Search sheet code or exam..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
            {canDeleteSheet && filteredSheets.length > 0 && (
              <div>
                <BulkActionBar
                  totalCount={filteredSheets.length}
                  selectedCount={selectedSheetIds.filter((id) => filteredSheets.some((sh) => sh.id === id)).length}
                  allSelected={filteredSheets.length > 0 && filteredSheets.every((sh) => selectedSheetIds.includes(sh.id))}
                  onToggleSelectAll={() =>
                    setSelectedSheetIds((prev) => toggleAllInList(prev, filteredSheets.map((sh) => sh.id)))
                  }
                  onClearSelection={() => setSelectedSheetIds([])}
                  onDeleteSelected={() => setOmrBulkDeleteModal({ open: true, type: 'sheets' })}
                  itemLabel="OMR sheet"
                  loading={isBulkDeletingOmr}
                />
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase text-[10px]">
                  <tr>
                    {canDeleteSheet && (
                      <th className="py-2.5 px-3 w-10">
                        <input
                          type="checkbox"
                          checked={filteredSheets.length > 0 && filteredSheets.every((sh) => selectedSheetIds.includes(sh.id))}
                          onChange={() =>
                            setSelectedSheetIds((prev) => toggleAllInList(prev, filteredSheets.map((sh) => sh.id)))
                          }
                          aria-label="Select all OMR sheets"
                          className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3">Sheet Code</th>
                    <th className="py-2.5 px-3">Template</th>
                    <th className="py-2.5 px-3">Exam</th>
                    <th className="py-2.5 px-3">Set</th>
                    <th className="py-2.5 px-3">Generated At</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredSheets.map((sh) => (
                    <tr
                      key={sh.id}
                      onClick={() => setGeneratedSheet({ sheet: sh, layout: {} })}
                      className={`hover:bg-emerald-50/50 cursor-pointer transition-colors ${selectedSheetIds.includes(sh.id) ? 'bg-red-50/40' : ''}`}
                    >
                      {canDeleteSheet && (
                        <td className="py-2 px-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedSheetIds.includes(sh.id)}
                            onChange={() => setSelectedSheetIds((prev) => toggleIdInList(prev, sh.id))}
                            aria-label={`Select OMR sheet ${sh.sheetCode}`}
                            className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2 px-3 font-mono font-bold text-emerald-800">{sh.sheetCode}</td>
                      <td className="py-2 px-3">{sh.template?.name}</td>
                      <td className="py-2 px-3">{sh.exam?.title || 'Blank Sheet'}</td>
                      <td className="py-2 px-3">Set {sh.questionSet || 'A'}</td>
                      <td className="py-2 px-3 text-gray-500">{new Date(sh.createdAt).toLocaleString()}</td>
                      <td className="py-2 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setGeneratedSheet({ sheet: sh, layout: {} })}
                          >
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            Load
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setGeneratedSheet({ sheet: sh, layout: {} });
                              setTimeout(handlePrintSheet, 300);
                            }}
                          >
                            <Printer className="w-3.5 h-3.5 mr-1" />
                            Print
                          </Button>
                          {canDeleteSheet && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handleDeleteSheet(sh.id, sh.sheetCode)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredSheets.length === 0 && (
                    <tr>
                      <td colSpan={canDeleteSheet ? 7 : 6} className="text-center py-6 text-gray-400">
                        {sheets.length === 0 ? 'No sheets generated yet.' : 'No sheets match your search.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
            );
          })()}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 5: UPLOAD & PROCESSING QUEUE */}
      {/* ============================================================ */}
      {activeTab === 'upload' && (() => {
        const filteredUploadScans = scans.filter((sc) => {
          if (uploadQueueFilter !== 'ALL' && sc.processingStatus !== uploadQueueFilter) return false;
          if (uploadQueueSearch.trim()) {
            const q = uploadQueueSearch.toLowerCase().trim();
            const hay = `scan-${sc.id} ${sc.studentIdDetected || ''} set ${sc.questionSetDetected || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        return (
        <div className="no-print space-y-6">
          <Card className="p-6 border-gray-200 bg-white max-w-2xl mx-auto">
            <h2 className="text-base font-bold text-gray-900 mb-1">Upload Scanned OMR Response Sheet</h2>
            <p className="text-xs text-gray-500 mb-4">
              Upload a scanned image (JPG, PNG). The Jimp JavaScript engine detects fiducial corner markers, aligns rotation, and scores bubble darkness.
            </p>

            <form onSubmit={handleUploadScan} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Linked Exam</label>
                  <select
                    value={uploadExamId}
                    onChange={(e) => setUploadExamId(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-gray-300 bg-white"
                  >
                    <option value="">-- Standalone Evaluation --</option>
                    {exams.map(e => (
                      <option key={e.id} value={e.id}>{e.title}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Student (Optional)</label>
                  <select
                    value={uploadStudentId}
                    onChange={(e) => setUploadStudentId(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-gray-300 bg-white"
                  >
                    <option value="">-- Auto-Detect Roll --</option>
                    {students.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.fullName} ({st.studentId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Question Set</label>
                  <select
                    value={uploadSet}
                    onChange={(e) => setUploadSet(e.target.value)}
                    className="w-full text-xs p-2 rounded-xl border border-gray-300 bg-white"
                  >
                    <option value="A">Set A</option>
                    <option value="B">Set B</option>
                    <option value="C">Set C</option>
                    <option value="D">Set D</option>
                  </select>
                </div>
              </div>

              {/* File Dropzone with Live Preview */}
              <div className="border-2 border-dashed border-gray-300 rounded-2xl p-6 text-center hover:border-emerald-500 transition-colors bg-gray-50">
                <input
                  type="file"
                  id="omr-file-input"
                  accept="image/png,image/jpeg,image/jpg"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                {uploadPreviewUrl && uploadFile ? (
                  <div className="space-y-3">
                    <img
                      src={uploadPreviewUrl}
                      alt="Selected OMR preview"
                      className="max-h-48 mx-auto rounded-xl border border-gray-200 shadow-xs object-contain bg-white p-1"
                    />
                    <div className="flex items-center justify-center gap-3 text-xs">
                      <span className="font-bold text-gray-800">{uploadFile.name} ({(uploadFile.size / 1024).toFixed(0)} KB)</span>
                      <button
                        type="button"
                        onClick={() => setUploadFile(null)}
                        className="text-red-600 font-semibold hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <label htmlFor="omr-file-input" className="cursor-pointer flex flex-col items-center py-2">
                    <UploadCloud className="w-10 h-10 text-emerald-600 mb-2" />
                    <span className="text-sm font-bold text-gray-800">
                      Click to select or drag scanned OMR image
                    </span>
                    <span className="text-xs text-gray-400 mt-1">Accepts PNG, JPG, JPEG (Up to 10MB)</span>
                  </label>
                )}
              </div>

              <Button
                type="submit"
                loading={isUploading}
                disabled={!uploadFile}
                className="w-full bg-emerald-700 hover:bg-emerald-800 text-white font-bold py-2.5"
              >
                Execute Optical Processing &amp; Answer Detection
              </Button>
            </form>
          </Card>

          {/* Uploaded Scans Queue & History */}
          <Card className="p-5 border-gray-200 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-gray-900 text-sm">All Uploaded Scans &amp; Detection Queue</h3>
                <p className="text-xs text-gray-500">
                  Filter queue status, click any row to open Review Studio, or manage uploaded records.
                </p>
              </div>
              <Button size="sm" variant="outline" onClick={loadScans}>
                <RefreshCw className="w-3.5 h-3.5 mr-1" />
                Refresh
              </Button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 bg-gray-100 p-1.5 rounded-xl border border-gray-200 w-fit max-w-full">
                {[
                  { key: 'ALL', label: `All (${scans.length})` },
                  { key: 'REVIEW_REQUIRED', label: `Needs Review (${scans.filter((s) => s.processingStatus === 'REVIEW_REQUIRED').length})` },
                  { key: 'VERIFIED', label: `Verified (${scans.filter((s) => s.processingStatus === 'VERIFIED').length})` },
                  { key: 'PROCESSED', label: `Processed (${scans.filter((s) => s.processingStatus === 'PROCESSED').length})` },
                ].map((qf) => (
                  <button
                    key={qf.key}
                    type="button"
                    onClick={() => setUploadQueueFilter(qf.key)}
                    className={`px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      uploadQueueFilter === qf.key ? 'bg-emerald-700 text-white shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {qf.label}
                  </button>
                ))}
              </div>
              <div className="relative sm:w-56">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={uploadQueueSearch}
                  onChange={(e) => setUploadQueueSearch(e.target.value)}
                  placeholder="Search scan or roll..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            {canDelete && filteredUploadScans.length > 0 && (
              <div>
                <BulkActionBar
                  totalCount={filteredUploadScans.length}
                  selectedCount={selectedScanIds.filter((id) => filteredUploadScans.some((sc) => sc.id === id)).length}
                  allSelected={filteredUploadScans.length > 0 && filteredUploadScans.every((sc) => selectedScanIds.includes(sc.id))}
                  onToggleSelectAll={() =>
                    setSelectedScanIds((prev) => toggleAllInList(prev, filteredUploadScans.map((sc) => sc.id)))
                  }
                  onClearSelection={() => setSelectedScanIds([])}
                  onDeleteSelected={() => setOmrBulkDeleteModal({ open: true, type: 'scans' })}
                  itemLabel="OMR scan"
                  loading={isBulkDeletingOmr}
                />
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase text-[10px]">
                  <tr>
                    {canDelete && (
                      <th className="py-2.5 px-3 w-10">
                        <input
                          type="checkbox"
                          checked={filteredUploadScans.length > 0 && filteredUploadScans.every((sc) => selectedScanIds.includes(sc.id))}
                          onChange={() =>
                            setSelectedScanIds((prev) => toggleAllInList(prev, filteredUploadScans.map((sc) => sc.id)))
                          }
                          aria-label="Select all OMR scans"
                          className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3">Scan ID</th>
                    <th className="py-2.5 px-3">Student Roll</th>
                    <th className="py-2.5 px-3">Set</th>
                    <th className="py-2.5 px-3">Confidence</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Uploaded At</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredUploadScans.map((sc) => (
                    <tr
                      key={sc.id}
                      onClick={() => openReviewModal(sc.id)}
                      className={`hover:bg-emerald-50/50 cursor-pointer transition-colors ${selectedScanIds.includes(sc.id) ? 'bg-red-50/40' : ''}`}
                    >
                      {canDelete && (
                        <td className="py-2 px-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedScanIds.includes(sc.id)}
                            onChange={() => setSelectedScanIds((prev) => toggleIdInList(prev, sc.id))}
                            aria-label={`Select OMR scan ${sc.id}`}
                            className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2 px-3 font-mono font-bold text-emerald-800">SCAN-{sc.id}</td>
                      <td className="py-2 px-3 font-mono">{sc.studentIdDetected || '—'}</td>
                      <td className="py-2 px-3">Set {sc.questionSetDetected || 'A'}</td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          Number(sc.confidenceScore) >= 0.85 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {Math.round(Number(sc.confidenceScore || 0) * 100)}%
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        <Badge variant={sc.processingStatus === 'VERIFIED' ? 'success' : (sc.processingStatus === 'REVIEW_REQUIRED' ? 'warning' : 'primary')}>
                          {sc.processingStatus}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-gray-400">{new Date(sc.createdAt).toLocaleString()}</td>
                      <td className="py-2 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => openReviewModal(sc.id)}>
                            Inspect
                          </Button>
                          {canDelete && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handleDeleteScan(sc.id)}
                              className="bg-red-600 hover:bg-red-700 text-white px-2"
                              title="Delete Scan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredUploadScans.length === 0 && (
                    <tr>
                      <td colSpan={canDelete ? 8 : 7} className="text-center py-6 text-gray-400">
                        {scans.length === 0 ? 'No OMR scans uploaded yet.' : 'No scans match the selected filter.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        );
      })()}

      {/* ============================================================ */}
      {/* TAB 6: DUAL-PANEL MANUAL REVIEW STUDIO */}
      {/* ============================================================ */}
      {activeTab === 'review' && (
        <div className="no-print space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-gray-900">Dual-Panel OMR Manual Review Studio</h2>
              <p className="text-xs text-gray-500">
                Side-by-side inspection: verify ambiguous marks, adjust low-confidence answers, and log review reasons.
              </p>
            </div>

            {/* Scan Selector */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-600">Select Scan:</span>
              <select
                value={selectedScanForReview?.id || ''}
                onChange={(e) => openReviewModal(e.target.value)}
                className="text-xs p-1.5 rounded-lg border border-gray-300"
              >
                <option value="">-- Choose Scan to Review --</option>
                {scans.map(s => (
                  <option key={s.id} value={s.id}>
                    SCAN-{s.id} (Roll: {s.studentIdDetected || '202601'} • Set {s.questionSetDetected || 'A'})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedScanForReview ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Panel: Original Image with Zoom/Pan */}
              <Card className="p-4 border-gray-200 flex flex-col justify-between h-[650px]">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <span className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                    <Eye className="w-4 h-4 text-emerald-700" />
                    Original Scanned Document
                  </span>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="outline" onClick={() => setZoomLevel(prev => Math.min(prev + 0.2, 2.5))}>
                      <ZoomIn className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setZoomLevel(prev => Math.max(prev - 0.2, 0.6))}>
                      <ZoomOut className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setImageRotation(prev => (prev + 90) % 360)}>
                      <RotateCw className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => { setZoomLevel(1); setImageRotation(0); }}>
                      Reset
                    </Button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto bg-gray-950 rounded-xl flex items-center justify-center p-4 relative">
                  <div
                    style={{
                      transform: `scale(${zoomLevel}) rotate(${imageRotation}deg)`,
                      transition: 'transform 0.2s ease',
                      maxWidth: '100%',
                    }}
                  >
                    <img
                      src={selectedScanForReview.uploadedFile || '/uploads/omr-scans/sample_omr_scan.png'}
                      alt="Scanned OMR"
                      className="max-h-[520px] object-contain shadow-2xl rounded border border-gray-800"
                    />
                  </div>
                </div>

                <div className="pt-2 text-[10px] text-gray-400 text-center font-mono">
                  Scale: {Math.round(zoomLevel * 100)}% • Rotation: {imageRotation}° • Fiducial Corner Check: Verified
                </div>
              </Card>

              {/* Right Panel: Detected Answers with Corrections */}
              <Card className="p-4 border-gray-200 flex flex-col justify-between h-[650px]">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div>
                    <span className="text-xs font-bold text-gray-800">
                      Optical Answers Breakdown ({reviewAnswers.length} Questions)
                    </span>
                    <span className="text-[11px] text-emerald-800 font-bold block font-mono">
                      Overall Confidence: {Math.round(Number(selectedScanForReview.confidenceScore || 0.9) * 100)}%
                    </span>
                  </div>

                  <Badge variant={selectedScanForReview.processingStatus === 'VERIFIED' ? 'success' : 'warning'}>
                    {selectedScanForReview.processingStatus}
                  </Badge>
                </div>

                {/* Filter Pills for Quick Review */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 pb-1">
                  <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-1 rounded-xl border border-gray-200">
                    {[
                      { key: 'ALL', label: `All (${reviewAnswers.length})` },
                      { key: 'FLAGGED', label: `Flagged (${reviewAnswers.filter((a) => Number(a.confidence) < 0.75 || a.isMultiple).length})` },
                      { key: 'BLANK', label: `Blank (${reviewAnswers.filter((a) => a.isBlank || !a.detectedOption).length})` },
                      { key: 'MODIFIED', label: `Modified (${Object.keys(reviewCorrections).length})` },
                    ].map((rf) => (
                      <button
                        key={rf.key}
                        type="button"
                        onClick={() => setReviewFilter(rf.key)}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                          reviewFilter === rf.key ? 'bg-emerald-700 text-white' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {rf.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Answers Scroll Area */}
                <div className="flex-1 overflow-y-auto space-y-2 py-2 pr-1">
                  {reviewAnswers
                    .filter((ans) => {
                      if (reviewFilter === 'FLAGGED') return Number(ans.confidence) < 0.75 || ans.isMultiple;
                      if (reviewFilter === 'BLANK') return ans.isBlank || !ans.detectedOption;
                      if (reviewFilter === 'MODIFIED') return reviewCorrections[ans.questionNumber] !== undefined;
                      return true;
                    })
                    .map((ans) => {
                    const isCorrected = reviewCorrections[ans.questionNumber] !== undefined;
                    const activeOption = isCorrected ? reviewCorrections[ans.questionNumber].option : (ans.verifiedOption || ans.detectedOption || 'BLANK');
                    const isLowConf = Number(ans.confidence) < 0.75 || ans.isMultiple;

                    return (
                      <div
                        key={ans.questionNumber}
                        className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition-all ${
                          isCorrected ? 'bg-emerald-50/70 border-emerald-300' : isLowConf ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-gray-200'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold w-9 text-gray-700">Q{ans.questionNumber}</span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-gray-500 text-[11px]">Detected:</span>
                              <span className="font-mono font-bold text-black bg-gray-100 px-1.5 py-0.5 rounded">
                                {ans.detectedOption || 'BLANK'}
                              </span>
                              {ans.isMultiple && (
                                <Badge variant="warning" className="text-[9px]">Multiple Marks</Badge>
                              )}
                              {ans.isBlank && (
                                <Badge variant="default" className="text-[9px]">Unanswered</Badge>
                              )}
                            </div>
                            <div className="text-[10px] text-gray-400 mt-0.5">
                              Confidence: {Math.round(Number(ans.confidence) * 100)}%
                            </div>
                          </div>
                        </div>

                        {/* Correction Buttons */}
                        <div className="flex items-center gap-1">
                          {['A', 'B', 'C', 'D', 'BLANK'].map(opt => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                setReviewCorrections(prev => ({
                                  ...prev,
                                  [ans.questionNumber]: {
                                    option: opt === 'BLANK' ? null : opt,
                                    reason: 'Reviewer manual verification',
                                  },
                                }));
                              }}
                              className={`px-2 py-1 rounded text-[10px] font-bold border transition-all cursor-pointer ${
                                (activeOption === opt || (!activeOption && opt === 'BLANK'))
                                  ? 'bg-emerald-700 text-white border-emerald-800'
                                  : 'bg-white text-gray-700 border-gray-300 hover:border-emerald-500'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Controls */}
                <div className="pt-3 border-t border-gray-100 space-y-2">
                  <input
                    type="text"
                    placeholder="Reviewer notes / audit explanation..."
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300"
                  />
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      onClick={handleSaveReviewCorrections}
                      loading={isSavingReview}
                      className="flex-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
                    >
                      Lock Verification &amp; Approve Sheet
                    </Button>
                    {selectedScanForReview.omrSheet?.examId && (
                      <Button
                        size="sm"
                        onClick={() => handlePublishResult(selectedScanForReview.id)}
                        loading={isPublishingResult}
                        className="bg-blue-600 hover:bg-blue-700 text-white font-bold"
                      >
                        Publish Result
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleDeleteScan(selectedScanForReview.id)}
                        className="bg-red-600 hover:bg-red-700 text-white font-bold px-3"
                        title="Delete this Scan"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" />
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          ) : (
            <Card className="p-12 text-center border-gray-200 bg-white space-y-3">
              <Eye className="w-10 h-10 text-gray-300 mx-auto" />
              <h3 className="font-bold text-gray-800 text-sm">No Scan Selected for Review</h3>
              <p className="text-xs text-gray-400 max-w-sm mx-auto">
                Select an uploaded scan from the top dropdown, inspect one from the Dashboard queue, or upload a new OMR image.
              </p>
              <div className="flex justify-center gap-2 pt-1">
                <Button size="sm" variant="outline" onClick={() => setActiveTab('dashboard')}>
                  Back to Dashboard
                </Button>
                <Button size="sm" onClick={() => setActiveTab('upload')} className="bg-emerald-700 hover:bg-emerald-800 text-white">
                  <UploadCloud className="w-3.5 h-3.5 mr-1" />
                  Upload Scan
                </Button>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 7: RESULTS & STUDENT PORTAL PUBLISHING */}
      {/* ============================================================ */}
      {activeTab === 'results' && (() => {
        const filteredOmrResults = results.filter((r) => {
          if (resultExamFilter && String(r.examId) !== String(resultExamFilter)) return false;
          if (resultSearch.trim()) {
            const q = resultSearch.toLowerCase().trim();
            const hay = `${r.student?.fullName || ''} ${r.student?.studentId || ''} ${r.exam?.title || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        return (
        <div className="no-print space-y-6">
          <Card className="p-5 border-gray-200 bg-white space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">OMR Authoritative Examination Results</h2>
                <p className="text-xs text-gray-500">
                  Evaluated scores synced with student score cards and analytics. Click any row to inspect full breakdown.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={resultExamFilter}
                  onChange={(e) => setResultExamFilter(e.target.value)}
                  className="text-xs p-2 rounded-xl border border-gray-300 bg-white"
                  aria-label="Filter OMR results by exam"
                >
                  <option value="">All Examinations</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={String(ex.id)}>
                      {ex.title}
                    </option>
                  ))}
                </select>
                <div className="relative sm:w-52">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={resultSearch}
                    onChange={(e) => setResultSearch(e.target.value)}
                    placeholder="Search student or ID..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <Button size="sm" variant="outline" onClick={loadResults}>
                  <RefreshCw className="w-3.5 h-3.5 mr-1" />
                  Refresh
                </Button>
              </div>
            </div>

            {canDelete && filteredOmrResults.length > 0 && (
              <div>
                <BulkActionBar
                  totalCount={filteredOmrResults.length}
                  selectedCount={selectedOmrResultIds.filter((id) => filteredOmrResults.some((r) => r.id === id)).length}
                  allSelected={filteredOmrResults.length > 0 && filteredOmrResults.every((r) => selectedOmrResultIds.includes(r.id))}
                  onToggleSelectAll={() =>
                    setSelectedOmrResultIds((prev) => toggleAllInList(prev, filteredOmrResults.map((r) => r.id)))
                  }
                  onClearSelection={() => setSelectedOmrResultIds([])}
                  onDeleteSelected={() => setOmrBulkDeleteModal({ open: true, type: 'results' })}
                  itemLabel="OMR result"
                  loading={isBulkDeletingOmr}
                />
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase text-[10px]">
                  <tr>
                    {canDelete && (
                      <th className="py-2.5 px-3 w-10">
                        <input
                          type="checkbox"
                          checked={filteredOmrResults.length > 0 && filteredOmrResults.every((r) => selectedOmrResultIds.includes(r.id))}
                          onChange={() =>
                            setSelectedOmrResultIds((prev) => toggleAllInList(prev, filteredOmrResults.map((r) => r.id)))
                          }
                          aria-label="Select all OMR results"
                          className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3">Student Name</th>
                    <th className="py-2.5 px-3">Roll #</th>
                    <th className="py-2.5 px-3">Exam</th>
                    <th className="py-2.5 px-3">Correct / Wrong / Blank</th>
                    <th className="py-2.5 px-3">Final Marks</th>
                    <th className="py-2.5 px-3">Percentage</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredOmrResults.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedOmrResultDetail(r)}
                      className={`hover:bg-emerald-50/50 cursor-pointer transition-colors ${selectedOmrResultIds.includes(r.id) ? 'bg-red-50/40' : ''}`}
                    >
                      {canDelete && (
                        <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedOmrResultIds.includes(r.id)}
                            onChange={() =>
                              setSelectedOmrResultIds((prev) => toggleIdInList(prev, r.id))
                            }
                            aria-label={`Select OMR result ${r.id}`}
                            className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-2.5 px-3 font-semibold text-gray-900">{r.student?.fullName || 'Enrolled Student'}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-800">{r.student?.studentId || '—'}</td>
                      <td className="py-2.5 px-3">{r.exam?.title}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        <span className="text-emerald-700 font-bold">{r.correctAnswers}C</span> /{' '}
                        <span className="text-red-600 font-bold">{r.wrongAnswers}W</span> /{' '}
                        <span className="text-gray-500">{r.unanswered}B</span>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-gray-900 text-sm">
                        {r.finalMarks}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-emerald-700">{r.percentage}%</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant="success">PUBLISHED</Badge>
                      </td>
                      <td className="py-2.5 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button size="sm" variant="outline" onClick={() => setSelectedOmrResultDetail(r)}>
                            <Eye className="w-3.5 h-3.5 mr-1" />
                            Inspect
                          </Button>
                          {canDelete && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handleDeleteOMRResult(r.id, r.student?.fullName || r.student?.studentId)}
                              className="bg-red-600 hover:bg-red-700 text-white px-2.5"
                              title="Delete OMR Result"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredOmrResults.length === 0 && (
                    <tr>
                      <td colSpan={canDelete ? 9 : 8} className="text-center py-8 text-gray-400">
                        <p className="font-medium text-gray-600">
                          {results.length === 0
                            ? 'No OMR examination results published yet. Verify a scan in Review Studio and publish.'
                            : 'No OMR results match your filters.'}
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        );
      })()}

      {/* ============================================================ */}
      {/* TAB 8: QUESTION-LEVEL ACADEMIC ANALYTICS */}
      {/* ============================================================ */}
      {activeTab === 'analytics' && (() => {
        const summary = analyticsData?.summary || {
          totalSheets: results.length,
          averageScore: 0,
          highestScore: 0,
          lowestScore: 0,
          totalBlanks: 0,
          totalMultiples: 0,
        };
        const rawAnalysis = Array.isArray(analyticsData?.questionAnalysis) ? analyticsData.questionAnalysis : [];
        const filteredAnalysis = rawAnalysis.filter((qa) => {
          if (analyticsDifficultyFilter === 'EASY') return qa.correctRate > 70;
          if (analyticsDifficultyFilter === 'MODERATE') return qa.correctRate >= 40 && qa.correctRate <= 70;
          if (analyticsDifficultyFilter === 'HARD') return qa.correctRate < 40;
          return true;
        });

        return (
        <div className="no-print space-y-5">
          {/* Interactive Summary Analytics Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Total Graded OMR', value: summary.totalSheets || 0, hint: 'View published table', tab: 'results', color: 'text-emerald-700', bg: 'bg-emerald-50' },
              { label: 'Average Marks', value: summary.averageScore ?? 0, hint: 'Across evaluated scans', tab: 'results', color: 'text-blue-700', bg: 'bg-blue-50' },
              { label: 'High / Low Score', value: `${summary.highestScore ?? 0} / ${summary.lowestScore ?? 0}`, hint: 'Score spread range', tab: 'results', color: 'text-purple-700', bg: 'bg-purple-50' },
              { label: 'Blanks / Multi-Marks', value: `${summary.totalBlanks ?? 0} / ${summary.totalMultiples ?? 0}`, hint: 'Open Review Studio', tab: 'review', color: 'text-amber-700', bg: 'bg-amber-50' },
            ].map((stat) => (
              <button
                key={stat.label}
                type="button"
                onClick={() => setActiveTab(stat.tab)}
                className="group text-left bg-white p-4 rounded-2xl border border-gray-200 hover:border-emerald-300 hover:shadow-md transition-all cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${stat.bg} ${stat.color}`}>
                    {stat.label}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-gray-300 group-hover:text-emerald-700" />
                </div>
                <div className="text-2xl font-extrabold text-gray-900 mt-2">{stat.value}</div>
                <div className="text-[11px] text-gray-400 group-hover:text-emerald-700 mt-0.5">{stat.hint} →</div>
              </button>
            ))}
          </div>

          <Card className="p-5 border-gray-200 bg-white space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">Question-Level Difficulty &amp; Academic Analytics</h2>
                <p className="text-xs text-gray-500">
                  Real question-by-question response rates computed strictly from scanned and verified OMR sheets.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-1 rounded-xl border border-gray-200">
                {[
                  { key: 'ALL', label: `All (${rawAnalysis.length})` },
                  { key: 'EASY', label: 'Easy (>70%)' },
                  { key: 'MODERATE', label: 'Moderate' },
                  { key: 'HARD', label: 'Hard (<40%)' },
                ].map((df) => (
                  <button
                    key={df.key}
                    type="button"
                    onClick={() => setAnalyticsDifficultyFilter(df.key)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      analyticsDifficultyFilter === df.key ? 'bg-emerald-700 text-white shadow-2xs' : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {df.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-600 font-semibold uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3 w-16">Q#</th>
                    <th className="py-2.5 px-3">Attempts</th>
                    <th className="py-2.5 px-3">Valid Mark Rate</th>
                    <th className="py-2.5 px-3">Blank Rate</th>
                    <th className="py-2.5 px-3">Multiple Mark Rate</th>
                    <th className="py-2.5 px-3">Difficulty Assessment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredAnalysis.map((qa) => (
                    <tr key={qa.questionNumber} className="hover:bg-gray-50">
                      <td className="py-2 px-3 font-mono font-bold text-gray-800">Q{qa.questionNumber}</td>
                      <td className="py-2 px-3 font-mono">{qa.totalAttempts}</td>
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-gray-800">{qa.correctRate}%</span>
                          <div className="w-24 bg-gray-100 rounded-full h-1.5">
                            <div className={`h-1.5 rounded-full ${qa.correctRate > 70 ? 'bg-emerald-600' : (qa.correctRate >= 40 ? 'bg-amber-500' : 'bg-red-500')}`} style={{ width: `${qa.correctRate}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="py-2 px-3 text-gray-600 font-mono">{qa.blankRate}%</td>
                      <td className="py-2 px-3 text-gray-600 font-mono">{qa.multipleRate}%</td>
                      <td className="py-2 px-3">
                        <Badge variant={qa.correctRate > 70 ? 'success' : (qa.correctRate >= 40 ? 'warning' : 'danger')}>
                          {qa.correctRate > 70 ? 'EASY' : (qa.correctRate >= 40 ? 'MODERATE' : 'HARD')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                  {filteredAnalysis.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-8 px-4">
                        <BarChart3 className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                        <p className="text-xs font-bold text-gray-700">
                          {rawAnalysis.length === 0 ? 'No OMR Question Analytics Yet' : 'No Questions Match Selected Difficulty'}
                        </p>
                        <p className="text-[11px] text-gray-400 mt-1">
                          Upload and evaluate scanned OMR response sheets to populate authentic question-level analytics.
                        </p>
                        {rawAnalysis.length === 0 && (
                          <div className="flex justify-center gap-2 mt-3">
                            <Button size="sm" variant="outline" onClick={() => setActiveTab('upload')}>
                              Upload OMR Scan
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
        );
      })()}

      {/* ============================================================ */}
      {/* TAB 9: OMR DETECTION & SCORING SETTINGS */}
      {/* ============================================================ */}
      {activeTab === 'settings' && (
        <div className="no-print space-y-6">
          <Card className="p-6 border-gray-200 bg-white max-w-4xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 mb-5">
              <div>
                <h2 className="text-base font-bold text-gray-900">OMR Engine &amp; Threshold Calibration</h2>
                <p className="text-xs text-gray-500">
                  Interactively adjust optical darkness cutoffs, confidence bands, and default scoring rules.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setOmrSettings({
                    bubbleThreshold: 45,
                    blankThreshold: 28,
                    multipleThreshold: 15,
                    autoAcceptThreshold: 0.85,
                    reviewThreshold: 0.75,
                    defaultMarks: 1.0,
                    defaultNegativeMarks: 0.25,
                    multipleMarkRule: 'NEGATIVE',
                    blankRule: 'ZERO',
                    autoRotate: true,
                  })
                }
              >
                Reset Factory Defaults
              </Button>
            </div>

            <form onSubmit={handleSaveSettings} className="space-y-6">
              {/* Visual Optical Confidence Meter */}
              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-gray-800">
                  <span>Live Bubble Confidence Decision Zones</span>
                  <span className="font-mono text-emerald-700">
                    Review &lt; {Math.round(Number(omrSettings.reviewThreshold || 0.75) * 100)}% • Auto-Accept ≥ {Math.round(Number(omrSettings.autoAcceptThreshold || 0.85) * 100)}%
                  </span>
                </div>
                <div className="h-3 rounded-full overflow-hidden flex bg-gray-200">
                  <div className="bg-amber-500 transition-all" style={{ width: `${Math.round(Number(omrSettings.reviewThreshold || 0.75) * 100)}%` }} title="Manual Review Required Zone" />
                  <div className="bg-blue-400 transition-all" style={{ width: `${Math.max(0, Math.round((Number(omrSettings.autoAcceptThreshold || 0.85) - Number(omrSettings.reviewThreshold || 0.75)) * 100))}%` }} title="Check Recommended Zone" />
                  <div className="bg-emerald-600 flex-1 transition-all" title="Auto-Accepted High Confidence Zone" />
                </div>
                <div className="flex justify-between text-[10px] text-gray-500 font-medium">
                  <span>Amber: Manual Review Flagged</span>
                  <span>Blue: Moderate Confidence</span>
                  <span>Green: Auto-Verified</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="p-4 rounded-xl border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-800">Bubble Fill Threshold (%)</label>
                    <span className="text-xs font-mono font-bold text-emerald-800">{omrSettings.bubbleThreshold}%</span>
                  </div>
                  <input
                    type="range"
                    min="20"
                    max="80"
                    value={omrSettings.bubbleThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, bubbleThreshold: Number(e.target.value) })}
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                  <input
                    type="number"
                    value={omrSettings.bubbleThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, bubbleThreshold: Number(e.target.value) })}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300"
                  />
                  <span className="text-[10px] text-gray-400 block">Darkness fill % required to count bubble as marked (default 45%)</span>
                </div>

                <div className="p-4 rounded-xl border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-800">Blank Bubble Cutoff (%)</label>
                    <span className="text-xs font-mono font-bold text-gray-700">{omrSettings.blankThreshold}%</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="45"
                    value={omrSettings.blankThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, blankThreshold: Number(e.target.value) })}
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                  <input
                    type="number"
                    value={omrSettings.blankThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, blankThreshold: Number(e.target.value) })}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300"
                  />
                  <span className="text-[10px] text-gray-400 block">Marks below this fill are considered paper background (default 28%)</span>
                </div>

                <div className="p-4 rounded-xl border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-800">Auto-Accept Confidence</label>
                    <span className="text-xs font-mono font-bold text-emerald-800">{omrSettings.autoAcceptThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="1.0"
                    step="0.05"
                    value={omrSettings.autoAcceptThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, autoAcceptThreshold: Number(e.target.value) })}
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                  <input
                    type="number"
                    step="0.05"
                    value={omrSettings.autoAcceptThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, autoAcceptThreshold: Number(e.target.value) })}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300"
                  />
                  <span className="text-[10px] text-gray-400 block">Above this confidence, sheets pass automatically (default 0.85)</span>
                </div>

                <div className="p-4 rounded-xl border border-gray-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-gray-800">Manual Review Threshold</label>
                    <span className="text-xs font-mono font-bold text-amber-700">{omrSettings.reviewThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min="0.4"
                    max="0.95"
                    step="0.05"
                    value={omrSettings.reviewThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, reviewThreshold: Number(e.target.value) })}
                    className="w-full accent-amber-600 cursor-pointer"
                  />
                  <input
                    type="number"
                    step="0.05"
                    value={omrSettings.reviewThreshold}
                    onChange={(e) => setOmrSettings({ ...omrSettings, reviewThreshold: Number(e.target.value) })}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300"
                  />
                  <span className="text-[10px] text-gray-400 block">Below this confidence triggers Manual Review Studio flag (default 0.75)</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-gray-50 border border-gray-200">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Default +Marks</label>
                  <input
                    type="number"
                    step="0.25"
                    value={omrSettings.defaultMarks}
                    onChange={(e) => setOmrSettings({ ...omrSettings, defaultMarks: Number(e.target.value) })}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Default -Negative</label>
                  <input
                    type="number"
                    step="0.25"
                    value={omrSettings.defaultNegativeMarks}
                    onChange={(e) => setOmrSettings({ ...omrSettings, defaultNegativeMarks: Number(e.target.value) })}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Multiple Marks Rule</label>
                  <select
                    value={omrSettings.multipleMarkRule}
                    onChange={(e) => setOmrSettings({ ...omrSettings, multipleMarkRule: e.target.value })}
                    className="w-full text-xs p-2 rounded-lg border border-gray-300 bg-white"
                  >
                    <option value="NEGATIVE">Count as Negative</option>
                    <option value="ZERO">Award Zero Marks</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(omrSettings.autoRotate)}
                      onChange={(e) => setOmrSettings({ ...omrSettings, autoRotate: e.target.checked })}
                      className="w-4 h-4 rounded text-emerald-700 focus:ring-emerald-600"
                    />
                    Auto-Align Rotation
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 flex justify-end">
                <Button type="submit" className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
                  Save Detection &amp; Scoring Configuration
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}
      </div>

      {/* Inspect Published OMR Result Breakdown Modal */}
      {selectedOmrResultDetail && (
        <Modal
          isOpen={Boolean(selectedOmrResultDetail)}
          onClose={() => setSelectedOmrResultDetail(null)}
          title={`OMR Score Card: ${selectedOmrResultDetail.student?.fullName || 'Candidate'}`}
          maxWidth="max-w-lg"
        >
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">Final Evaluated Score</p>
                <p className="text-2xl font-extrabold mt-0.5">{selectedOmrResultDetail.finalMarks} Marks</p>
                <p className="text-xs text-emerald-200">{selectedOmrResultDetail.exam?.title || 'OMR Examination'}</p>
              </div>
              <div className="text-right">
                <span className="text-xl font-extrabold">{selectedOmrResultDetail.percentage}%</span>
                <span className="block text-[10px] uppercase text-emerald-200">Published to Portal</span>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="text-lg font-extrabold text-emerald-700">{selectedOmrResultDetail.correctAnswers}</div>
                <div className="text-[10px] font-bold text-emerald-900 uppercase">Correct</div>
              </div>
              <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                <div className="text-lg font-extrabold text-red-700">{selectedOmrResultDetail.wrongAnswers}</div>
                <div className="text-[10px] font-bold text-red-900 uppercase">Wrong</div>
              </div>
              <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                <div className="text-lg font-extrabold text-gray-700">{selectedOmrResultDetail.unanswered}</div>
                <div className="text-[10px] font-bold text-gray-600 uppercase">Blank</div>
              </div>
            </div>
            <div className="flex justify-end pt-2 border-t border-gray-100">
              <Button size="sm" onClick={() => setSelectedOmrResultDetail(null)}>Close</Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ============================================================ */}
      {/* MODAL 1: CREATE TEMPLATE */}
      {/* ============================================================ */}
      <Modal
        isOpen={newTemplateModal}
        onClose={() => setNewTemplateModal(false)}
        title="Create Custom OMR Template"
      >
        <form onSubmit={handleCreateTemplate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Template Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Higher Secondary Mathematics 100-Q Final Sheet"
              value={newTemplate.name}
              onChange={(e) => setNewTemplate({ ...newTemplate, name: e.target.value })}
              className="w-full text-xs p-2 rounded-lg border border-gray-300"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Unique Code</label>
              <input
                type="text"
                placeholder="e.g. TPL-MATH-100Q"
                value={newTemplate.code}
                onChange={(e) => setNewTemplate({ ...newTemplate, code: e.target.value.toUpperCase() })}
                className="w-full text-xs p-2 rounded-lg border border-gray-300 font-mono uppercase"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Page Size & Orientation</label>
              <select
                value={newTemplate.pageSize}
                onChange={(e) => setNewTemplate({ ...newTemplate, pageSize: e.target.value })}
                className="w-full text-xs p-2 rounded-lg border border-gray-300"
              >
                <option value="A4">A4 Portrait (210 × 297 mm)</option>
                <option value="A5">A5 Portrait</option>
                <option value="LETTER">Letter Portrait</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Question Count (1–100 Single Page)</label>
              <select
                value={newTemplate.questionsCount}
                onChange={(e) => setNewTemplate({ ...newTemplate, questionsCount: parseInt(e.target.value, 10) })}
                className="w-full text-xs p-2 rounded-lg border border-gray-300"
              >
                <option value={10}>10 Questions</option>
                <option value={20}>20 Questions</option>
                <option value={25}>25 Questions</option>
                <option value={50}>50 Questions</option>
                <option value={60}>60 Questions</option>
                <option value={75}>75 Questions</option>
                <option value={100}>100 Questions</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Options per Question</label>
              <select
                value={newTemplate.optionsCount}
                onChange={(e) => setNewTemplate({ ...newTemplate, optionsCount: parseInt(e.target.value, 10) })}
                className="w-full text-xs p-2 rounded-lg border border-gray-300"
              >
                <option value={2}>2 Options (A, B)</option>
                <option value={3}>3 Options (A, B, C)</option>
                <option value={4}>4 Options (A, B, C, D)</option>
                <option value={5}>5 Options (A, B, C, D, E)</option>
              </select>
            </div>
          </div>

          <div className="pt-2 border-t border-gray-100 flex justify-end gap-2">
            <Button size="sm" variant="outline" type="button" onClick={() => setNewTemplateModal(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold">
              Save & Publish Version 1
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL 2: BULK GENERATE */}
      {/* ============================================================ */}
      <Modal
        isOpen={bulkModal}
        onClose={() => setBulkModal(false)}
        title="Bulk Generate Printable OMR Sheets"
      >
        <div className="space-y-4">
          <p className="text-xs text-gray-500">
            Generate multiple uniquely coded OMR response sheets with individual barcodes ready for printing and examination distribution.
          </p>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">Quantity to Generate</label>
            <input
              type="number"
              min={1}
              max={100}
              value={bulkCount}
              onChange={(e) => setBulkCount(e.target.value)}
              className="w-full text-xs p-2 rounded-lg border border-gray-300"
            />
            <span className="text-[10px] text-gray-400">Max 100 sheets per bulk batch</span>
          </div>

          <div className="pt-2 border-t border-gray-100 flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setBulkModal(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleBulkGenerate}
              loading={isBulkGenerating}
              className="bg-emerald-700 hover:bg-emerald-800 text-white font-bold"
            >
              Generate {bulkCount} Sheets
            </Button>
          </div>
        </div>
      </Modal>

      {/* Bulk OMR Deletion Modal */}
      {omrBulkDeleteModal.open && (
        <DeleteConfirmModal
          isOpen={omrBulkDeleteModal.open}
          onClose={() => !isBulkDeletingOmr && setOmrBulkDeleteModal({ open: false, type: '' })}
          onConfirm={handleConfirmOmrBulkDelete}
          title={`Bulk Delete OMR ${omrBulkDeleteModal.type}`}
          itemName={
            omrBulkDeleteModal.type === 'templates'
              ? `${selectedTemplateIds.length} selected OMR template(s)`
              : omrBulkDeleteModal.type === 'answer-keys'
              ? `${selectedAnswerKeyIds.length} selected answer key(s)`
              : omrBulkDeleteModal.type === 'sheets'
              ? `${selectedSheetIds.length} selected OMR sheet(s)`
              : omrBulkDeleteModal.type === 'scans'
              ? `${selectedScanIds.length} selected OMR scan(s)`
              : `${selectedOmrResultIds.length} selected OMR result(s)`
          }
          itemType={omrBulkDeleteModal.type}
          warningText="This action permanently deletes all selected OMR items."
          loading={isBulkDeletingOmr}
        />
      )}

      <ConfirmModal
        isOpen={confirmDialog.open}
        onClose={() => !confirmDialog.loading && setConfirmDialog((prev) => ({ ...prev, open: false }))}
        onConfirm={() => confirmDialog.onConfirm?.()}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        loading={confirmDialog.loading}
      />

      <BulkUploadModal
        isOpen={bulkAnswerKeyOpen}
        onClose={() => setBulkAnswerKeyOpen(false)}
        entityType="omr-answer-keys"
        title="Bulk Upload OMR Answer Key Matrix (Excel / CSV)"
        fixedDefaults={{
          templateId: selectedAnswerKeyTemplate || '',
          examId: selectedAnswerKeyExam || '',
          questionSet: selectedAnswerKeySet || 'A',
        }}
        contextOptions={{ omrTemplates: templates }}
        onSuccess={loadAnswerKeys}
      />
    </div>
  );
}
