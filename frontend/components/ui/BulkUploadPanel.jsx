'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  FileSpreadsheet,
  UploadCloud,
  Download,
  CheckCircle2,
  AlertTriangle,
  X,
  Info,
  RefreshCw,
  FileText,
  ChevronDown,
  ChevronUp,
  Layers,
} from 'lucide-react';
import api from '../../lib/api';
import Button from './Button';

export default function BulkUploadPanel({
  entityType: initialEntityType = 'questions',
  allowSectionSwitch = false,
  titleOverride = null,
  existingCount = null,
  itemLabel = 'records',
  fixedDefaults = {},
  contextOptions = {},
  onSuccess,
  onClose,
}) {
  const fileInputId = useId();
  const sectionSelectId = useId();
  const csvTextareaId = useId();
  const fileInputRef = useRef(null);

  const [sections, setSections] = useState([]);
  const [entityType, setEntityType] = useState(initialEntityType);
  const [loadingSections, setLoadingSections] = useState(true);

  const [inputMode, setInputMode] = useState('FILE'); // 'FILE' | 'PASTE'
  const [selectedFile, setSelectedFile] = useState(null);
  const [csvText, setCsvText] = useState('');
  const [defaults, setDefaults] = useState(() => ({ ...fixedDefaults }));

  const [downloadingKey, setDownloadingKey] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const [previewError, setPreviewError] = useState('');

  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [sessionUploadedCount, setSessionUploadedCount] = useState(0);
  const [showColumnGuide, setShowColumnGuide] = useState(false);

  useEffect(() => {
    setEntityType(initialEntityType);
  }, [initialEntityType]);

  useEffect(() => {
    setDefaults((prev) => ({ ...prev, ...fixedDefaults }));
  }, [JSON.stringify(fixedDefaults)]);

  useEffect(() => {
    let active = true;
    async function loadSections() {
      setLoadingSections(true);
      try {
        const res = await api.get('/bulk/sections');
        if (active && res?.success && Array.isArray(res.data)) {
          setSections(res.data);
          if (res.data.length > 0 && !res.data.some((s) => s.key === entityType)) {
            setEntityType(res.data[0].key);
          }
        }
      } catch {
        // Ignore if section metadata fails temporarily
      } finally {
        if (active) setLoadingSections(false);
      }
    }
    loadSections();
    return () => {
      active = false;
    };
  }, []);

  const currentSection = sections.find((s) => s.key === entityType) || null;

  const resetCurrentSelection = () => {
    setSelectedFile(null);
    setCsvText('');
    setPreviewData(null);
    setPreviewError('');
    setUploadError('');
    setUploadResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSectionChange = (nextKey) => {
    setEntityType(nextKey);
    resetCurrentSelection();
  };

  const handleDownloadTemplate = async (format, mode) => {
    const busyKey = `${format}-${mode}`;
    setDownloadingKey(busyKey);
    try {
      const ext = format === 'csv' ? 'csv' : 'xlsx';
      await api.download(
        `/bulk/templates/${entityType}?format=${format}&mode=${mode}`,
        `${entityType}_${mode}_template.${ext}`
      );
    } catch (err) {
      setPreviewError(err.message || 'Unable to download template file.');
    } finally {
      setDownloadingKey('');
    }
  };

  const runPreview = async ({ file = null, text = '' }) => {
    if (!file && !text.trim()) {
      setPreviewData(null);
      setPreviewError('');
      return;
    }

    setPreviewing(true);
    setPreviewError('');
    setUploadResult(null);
    setUploadError('');

    try {
      const fd = new FormData();
      fd.append('entityType', entityType);
      if (file) {
        fd.append('file', file);
      } else {
        fd.append('csvText', text);
      }
      Object.entries({ ...defaults, ...fixedDefaults }).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') {
          fd.append(k, String(v));
        }
      });

      const res = await api.post('/bulk/preview', fd);
      if (res?.success) {
        setPreviewData(res.data);
      }
    } catch (err) {
      setPreviewData(null);
      setPreviewError(err.message || 'Could not inspect uploaded file.');
    } finally {
      setPreviewing(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file) {
      runPreview({ file });
    } else {
      setPreviewData(null);
      setPreviewError('');
    }
  };

  const handleImportSubmit = async () => {
    if (inputMode === 'FILE' && !selectedFile) {
      setUploadError('Please select an Excel (.xlsx / .xls) or CSV (.csv) file first.');
      return;
    }
    if (inputMode === 'PASTE' && !csvText.trim()) {
      setUploadError('Please paste CSV content first or switch to Excel/CSV File Upload.');
      return;
    }

    setUploading(true);
    setUploadError('');
    setUploadResult(null);

    try {
      const mergedDefaults = { ...defaults, ...fixedDefaults };
      let res;

      if (inputMode === 'FILE' && selectedFile) {
        const fd = new FormData();
        fd.append('file', selectedFile);
        Object.entries(mergedDefaults).forEach(([k, v]) => {
          if (v !== undefined && v !== null && v !== '') {
            fd.append(k, String(v));
          }
        });
        res = await api.post(`/bulk/import/${entityType}`, fd);
      } else {
        res = await api.post(`/bulk/import/${entityType}`, {
          csvText,
          ...mergedDefaults,
        });
      }

      if (res?.success && res.data) {
        setUploadResult(res.data);
        const added = Number(res.data.importedCount || 0);
        setSessionUploadedCount((prev) => prev + added);
        if (onSuccess) {
          await onSuccess(res.data);
        }
      }
    } catch (err) {
      setUploadError(err.message || 'Bulk upload failed. Please check the file columns and retry.');
    } finally {
      setUploading(false);
    }
  };

  const showCourseSelector =
    Array.isArray(contextOptions.courses) &&
    contextOptions.courses.length > 0 &&
    !fixedDefaults.courseId &&
    ['questions', 'materials', 'students', 'curriculum-subjects', 'coupons', 'online-classes', 'exams'].includes(entityType);

  const showBranchSelector =
    Array.isArray(contextOptions.branches) &&
    contextOptions.branches.length > 0 &&
    !fixedDefaults.branchId &&
    ['courses', 'students', 'users', 'online-classes', 'exams', 'posts'].includes(entityType);

  const showClassSelector =
    Array.isArray(contextOptions.classes) &&
    contextOptions.classes.length > 0 &&
    !fixedDefaults.classLevel &&
    ['questions', 'materials', 'courses', 'students', 'curriculum-subjects'].includes(entityType);

  const showSubjectSelector =
    Array.isArray(contextOptions.subjects) &&
    contextOptions.subjects.length > 0 &&
    !fixedDefaults.subjectId &&
    ['questions', 'curriculum-chapters'].includes(entityType);

  const showOmrSelectors =
    entityType === 'omr-answer-keys' &&
    Array.isArray(contextOptions.omrTemplates) &&
    contextOptions.omrTemplates.length > 0;

  return (
    <div className="space-y-4 text-xs">
      {/* Section Header + Live Counters */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-gradient-to-r from-emerald-50 via-white to-slate-50 border border-emerald-200">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-bold text-emerald-950 text-sm">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700 flex-shrink-0" />
              {titleOverride || currentSection?.label || 'Bulk Spreadsheet Upload'}
            </span>
            {existingCount !== null && existingCount !== undefined && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white border border-gray-200 text-gray-700">
                Existing {itemLabel}: {existingCount}
              </span>
            )}
            {sessionUploadedCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-700 text-white shadow-2xs">
                Uploaded Now: +{sessionUploadedCount}
              </span>
            )}
          </div>
          {currentSection?.description && (
            <p className="text-[11px] text-gray-600 mt-0.5 leading-snug">
              {currentSection.description}
            </p>
          )}
        </div>
      </div>

      {/* Optional Multi-Section Picker (for Central Bulk Upload Center) */}
      {allowSectionSwitch && sections.length > 0 && (
        <div className="p-3 bg-gray-50 border border-gray-200 rounded-xl">
          <label htmlFor={sectionSelectId} className="block font-bold text-gray-700 mb-1 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-700" />
            Select System Section to Bulk Upload
          </label>
          <select
            id={sectionSelectId}
            value={entityType}
            onChange={(e) => handleSectionChange(e.target.value)}
            disabled={loadingSections || uploading}
            className="w-full p-2.5 border border-gray-300 rounded-lg bg-white text-xs font-semibold focus:ring-2 focus:ring-emerald-600 focus:outline-none"
          >
            {sections.map((sec) => (
              <option key={sec.key} value={sec.key}>
                {sec.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Step 1: Download Blank & Sample Excel / CSV Formats */}
      <div className="p-3.5 rounded-xl border border-gray-200 bg-white space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-gray-900 flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            1. Download Blank or Sample Template (Excel / CSV)
          </span>
          {currentSection?.columns?.length > 0 && (
            <button
              type="button"
              onClick={() => setShowColumnGuide((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
            >
              <span>{showColumnGuide ? 'Hide Column Guide' : `View ${currentSection.columns.length} Columns`}</span>
              {showColumnGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            disabled={Boolean(downloadingKey)}
            onClick={() => handleDownloadTemplate('xlsx', 'blank')}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-[11px] transition cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{downloadingKey === 'xlsx-blank' ? 'Preparing...' : 'Blank Excel (.xlsx)'}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(downloadingKey)}
            onClick={() => handleDownloadTemplate('csv', 'blank')}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-[11px] transition cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 flex-shrink-0" />
            <span>{downloadingKey === 'csv-blank' ? 'Preparing...' : 'Blank CSV (.csv)'}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(downloadingKey)}
            onClick={() => handleDownloadTemplate('xlsx', 'sample')}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-white hover:bg-gray-50 text-gray-800 border border-gray-300 font-semibold text-[11px] transition cursor-pointer disabled:opacity-60"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
            <span>{downloadingKey === 'xlsx-sample' ? 'Preparing...' : 'Sample Excel (.xlsx)'}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(downloadingKey)}
            onClick={() => handleDownloadTemplate('csv', 'sample')}
            className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-white hover:bg-gray-50 text-gray-800 border border-gray-300 font-semibold text-[11px] transition cursor-pointer disabled:opacity-60"
          >
            <FileText className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
            <span>{downloadingKey === 'csv-sample' ? 'Preparing...' : 'Sample CSV (.csv)'}</span>
          </button>
        </div>

        <p className="text-[11px] text-gray-500 leading-relaxed">
          <strong>Blank format</strong> contains clean headers ready for immediate data entry plus a{' '}
          <code>Field_Instructions</code> guide sheet inside the Excel workbook.
        </p>

        {showColumnGuide && currentSection?.columns && (
          <div className="max-h-48 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100 bg-gray-50/60">
            {currentSection.columns.map((col) => (
              <div key={col.key} className="px-2.5 py-1.5 flex items-start justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <code className="font-mono font-bold text-gray-900">{col.key}</code>
                  {col.required && (
                    <span className="ml-1.5 px-1.5 py-0.2 rounded bg-red-100 text-red-700 text-[9px] font-bold">
                      REQUIRED
                    </span>
                  )}
                  <p className="text-gray-500 text-[10px]">{col.notes}</p>
                </div>
                <span className="text-[10px] font-mono text-emerald-800 text-right flex-shrink-0 max-w-[45%]">
                  {col.format}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Step 2: Optional Default Overrides */}
      {(showCourseSelector || showBranchSelector || showClassSelector || showSubjectSelector || showOmrSelectors) && (
        <div className="p-3 rounded-xl bg-slate-50 border border-gray-200 space-y-2">
          <span className="font-bold text-gray-800 block text-[11px] uppercase tracking-wide">
            Default Context (Used when blank in spreadsheet rows)
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {showBranchSelector && (
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Default Branch</label>
                <select
                  value={defaults.branchId || ''}
                  onChange={(e) => setDefaults((p) => ({ ...p, branchId: e.target.value }))}
                  className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="">Use row branchCode / Global</option>
                  {contextOptions.branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} ({b.branchCode})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {showCourseSelector && (
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Default Course</label>
                <select
                  value={defaults.courseId || ''}
                  onChange={(e) => setDefaults((p) => ({ ...p, courseId: e.target.value }))}
                  className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="">Use row courseCode</option>
                  {contextOptions.courses.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            )}
            {showClassSelector && (
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Default Class Level</label>
                <select
                  value={defaults.classLevel || ''}
                  onChange={(e) => setDefaults((p) => ({ ...p, classLevel: e.target.value }))}
                  className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="">Use row classLevel</option>
                  {contextOptions.classes
                    .filter((c) => c.value !== 'ALL')
                    .map((c) => (
                      <option key={c.value || c.name} value={c.value || c.name}>
                        {c.label || c.name}
                      </option>
                    ))}
                </select>
              </div>
            )}
            {showSubjectSelector && (
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Default Subject</label>
                <select
                  value={defaults.subjectId || ''}
                  onChange={(e) => setDefaults((p) => ({ ...p, subjectId: e.target.value }))}
                  className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
                >
                  <option value="">Use row subjectName</option>
                  {contextOptions.subjects.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {showOmrSelectors && (
              <>
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Default OMR Template</label>
                  <select
                    value={defaults.templateId || ''}
                    onChange={(e) => setDefaults((p) => ({ ...p, templateId: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
                  >
                    <option value="">Use row templateCode</option>
                    {contextOptions.omrTemplates.map((t) => (
                      <option key={t.id} value={String(t.id)}>
                        {t.name} ({t.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Default Question Set</label>
                  <select
                    value={defaults.questionSet || 'A'}
                    onChange={(e) => setDefaults((p) => ({ ...p, questionSet: e.target.value }))}
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white text-xs"
                  >
                    {['A', 'B', 'C', 'D'].map((s) => (
                      <option key={s} value={s}>Set {s}</option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Step 3: Upload File (.xlsx / .csv) OR Paste CSV */}
      <div className="p-3.5 rounded-xl border border-gray-200 bg-white space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-gray-900 flex items-center gap-1.5">
            <UploadCloud className="w-4 h-4 text-emerald-700" />
            2. Upload Excel (.xlsx / .xls) or CSV (.csv) File
          </span>
          <div className="inline-flex p-0.5 rounded-lg bg-gray-100 border border-gray-200">
            <button
              type="button"
              onClick={() => setInputMode('FILE')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                inputMode === 'FILE' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-gray-600'
              }`}
            >
              Upload File
            </button>
            <button
              type="button"
              onClick={() => setInputMode('PASTE')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                inputMode === 'PASTE' ? 'bg-white text-emerald-800 shadow-2xs' : 'text-gray-600'
              }`}
            >
              Paste CSV Text
            </button>
          </div>
        </div>

        {inputMode === 'FILE' ? (
          <div className="space-y-2">
            <label htmlFor={fileInputId} className="block text-[11px] font-semibold text-gray-700">
              Select filled <code>.xlsx</code>, <code>.xls</code>, or <code>.csv</code> file:
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                id={fileInputId}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                onChange={handleFileChange}
                className="flex-1 min-w-0 block text-xs text-gray-700 border border-gray-300 rounded-xl p-1.5 bg-gray-50 file:mr-3 file:py-1.5 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-emerald-700 file:text-white hover:file:bg-emerald-800 cursor-pointer"
              />
              {selectedFile && (
                <button
                  type="button"
                  onClick={resetCurrentSelection}
                  className="p-2 rounded-lg border border-gray-200 text-gray-500 hover:text-red-600 hover:bg-red-50"
                  title="Clear selected file"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <label htmlFor={csvTextareaId} className="block text-[11px] font-semibold text-gray-700">
              Paste CSV Header + Data Rows:
            </label>
            <textarea
              id={csvTextareaId}
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Paste comma-separated header row followed by records..."
              className="w-full p-2.5 border border-gray-300 rounded-xl font-mono text-[11px] focus:ring-2 focus:ring-emerald-600 focus:outline-none"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!csvText.trim() || previewing}
                onClick={() => runPreview({ text: csvText })}
              >
                <RefreshCw className={`w-3.5 h-3.5 mr-1 ${previewing ? 'animate-spin' : ''}`} />
                Count &amp; Validate Pasted Rows
              </Button>
            </div>
          </div>
        )}

        {(previewing || uploading) && (
          <div className="space-y-1">
            <progress className="w-full h-2 accent-emerald-700 rounded-full" />
            <p className="text-[11px] text-emerald-700 font-semibold">
              {uploading ? 'Uploading and saving records to database...' : 'Analyzing file rows and validating columns...'}
            </p>
          </div>
        )}

        {previewError && (
          <div role="status" className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-[11px] font-semibold flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <span>{previewError}</span>
          </div>
        )}

        {/* Live Pre-Upload Row Counter & Mini Preview */}
        {previewData && !uploadResult && (
          <div role="status" aria-live="polite" className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-blue-950 flex items-center gap-1.5">
                <Info className="w-4 h-4 text-blue-700" />
                File Analyzed ({previewData.format?.toUpperCase()}): Ready to Upload
              </span>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-gray-800">
                  Total Rows: {previewData.totalRows}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-700 text-white">
                  Valid: {previewData.validCount}
                </span>
                {previewData.errorCount > 0 && (
                  <span className="px-2 py-0.5 rounded bg-red-600 text-white">
                    Issues: {previewData.errorCount}
                  </span>
                )}
              </div>
            </div>

            {previewData.previewRows?.length > 0 && (
              <div className="overflow-x-auto bg-white rounded-lg border border-blue-100 max-h-36">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-gray-200 text-gray-600">
                    <tr>
                      <th className="py-1.5 px-2">Row</th>
                      <th className="py-1.5 px-2">Status</th>
                      {Object.keys(previewData.previewRows[0])
                        .filter((k) => !k.startsWith('_'))
                        .map((colKey) => (
                          <th key={colKey} className="py-1.5 px-2 font-mono">{colKey}</th>
                        ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {previewData.previewRows.slice(0, 5).map((r) => (
                      <tr key={r._rowNumber}>
                        <td className="py-1 px-2 font-mono text-gray-500">#{r._rowNumber}</td>
                        <td className="py-1 px-2">
                          {r._valid ? (
                            <span className="text-emerald-700 font-bold">Valid</span>
                          ) : (
                            <span className="text-red-600 font-bold" title={r._issue}>Invalid</span>
                          )}
                        </td>
                        {Object.entries(r)
                          .filter(([k]) => !k.startsWith('_'))
                          .map(([k, v]) => (
                            <td key={k} className="py-1 px-2 max-w-[160px] truncate text-gray-800">
                              {String(v || '—')}
                            </td>
                          ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {previewData.errors?.length > 0 && (
              <div className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded-lg p-2 max-h-24 overflow-y-auto space-y-0.5">
                {previewData.errors.map((err, i) => (
                  <p key={i}>{err.message}</p>
                ))}
              </div>
            )}
          </div>
        )}

        {uploadError && (
          <div role="status" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </div>
        )}

        {/* Clear Uploaded Record Counter Summary */}
        {uploadResult && (
          <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-emerald-50 border-2 border-emerald-300 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-extrabold text-emerald-950 flex items-center gap-2 text-sm">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 flex-shrink-0" />
                Upload Complete — {uploadResult.importedCount} Uploaded
              </span>
              {uploadResult.examAttachmentCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-[11px] font-bold">
                  {uploadResult.examAttachmentCount} Attached to Exam
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white rounded-lg p-2 border border-emerald-200 text-center">
                <span className="block text-[10px] font-bold text-gray-500 uppercase">Total Rows</span>
                <span className="text-base font-extrabold text-gray-900">{uploadResult.totalRows}</span>
              </div>
              <div className="bg-white rounded-lg p-2 border border-emerald-200 text-center">
                <span className="block text-[10px] font-bold text-emerald-700 uppercase">Uploaded</span>
                <span className="text-base font-extrabold text-emerald-700">{uploadResult.importedCount}</span>
              </div>
              <div className="bg-white rounded-lg p-2 border border-gray-200 text-center">
                <span className="block text-[10px] font-bold text-amber-700 uppercase">Skipped</span>
                <span className="text-base font-extrabold text-amber-700">{uploadResult.skippedCount || 0}</span>
              </div>
            </div>

            {Array.isArray(uploadResult.errors) && uploadResult.errors.length > 0 && (
              <div className="bg-white border border-amber-200 rounded-lg p-2.5 max-h-32 overflow-y-auto text-[11px] text-amber-900 space-y-0.5">
                <p className="font-bold text-amber-800 mb-1">Skipped Row Details:</p>
                {uploadResult.errors.map((e, i) => (
                  <p key={i}>{typeof e === 'string' ? e : e.message}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-gray-200">
        {uploadResult && (
          <Button type="button" variant="outline" size="sm" onClick={resetCurrentSelection}>
            Upload Another Batch
          </Button>
        )}
        {onClose && (
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={uploading}>
            {uploadResult ? 'Done' : 'Cancel'}
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          loading={uploading}
          disabled={uploading || (inputMode === 'FILE' ? !selectedFile : !csvText.trim())}
          onClick={handleImportSubmit}
        >
          <UploadCloud className="w-3.5 h-3.5 mr-1.5" />
          {previewData?.validCount
            ? `Upload ${previewData.validCount} ${currentSection?.label || 'Records'}`
            : `Upload to ${currentSection?.label || 'System'}`}
        </Button>
      </div>
    </div>
  );
}
