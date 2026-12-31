// ============================================================
// LSC ExamHub - Student Study Materials & Books Library
// Auto-arranged by Course Books & Divided into Parts in Card Format
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import MaterialPreviewModal from '../../../components/materials/MaterialPreviewModal';
import { autoArrangeMaterials } from '../../../lib/bookAutoArranger';
import { isSafeUrlForUse } from '../../../lib/linkSafety';
import {
  FileText,
  Download,
  Eye,
  Lock,
  Search,
  BookOpen,
  CheckCircle,
  GraduationCap,
  Bookmark,
  Layers,
  ChevronRight,
  FolderOpen,
  Library,
  BookMarked,
  Filter,
} from 'lucide-react';

export default function StudentMaterialsPage() {
  const { user } = useAuth();
  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [previewMaterial, setPreviewMaterial] = useState(null);
  const [downloadError, setDownloadError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBookId, setSelectedBookId] = useState('ALL');
  const [selectedPartNumber, setSelectedPartNumber] = useState('ALL');

  useEffect(() => {
    async function loadMaterials() {
      try {
        const res = await api.get('/materials');
        if (res.success && res.data) {
          setMaterials(res.data);
        }
      } catch (err) {
        console.error('Failed to load study materials:', err);
      } finally {
        setLoading(false);
      }
    }
    loadMaterials();
  }, []);

  const handleDownload = async (material) => {
    setDownloadError('');
    try {
      const token = api.getToken();
      const response = await fetch(`${api.baseUrl}/materials/${material.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || 'Download permission restricted. Check your active subscription.');
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const res = await response.json();
        if (res?.data?.url) {
          if (!res.data.url.startsWith('/uploads/') && !isSafeUrlForUse(res.data.url)) {
            throw new Error('Access blocked: this link was flagged for vulgar or inappropriate content.');
          }
          window.open(res.data.url, '_blank', 'noopener,noreferrer');
        }
      } else {
        const blob = await response.blob();
        const blobUrl = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = blobUrl;
        const ext = material.filePath?.match(/\.([a-zA-Z0-9]+)$/)?.[1] || (material.type === 'IMAGE' ? 'jpg' : 'pdf');
        link.download = `${(material.title || 'study-material').replace(/[^\w\- ]+/g, '_')}.${ext}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
      }
    } catch (err) {
      setDownloadError(err.message || 'Download permission restricted. Check your active subscription.');
    }
  };

  // Filter raw materials by search query first
  const searchedMaterials = useMemo(() => {
    if (!searchTerm.trim()) return materials;
    const q = searchTerm.toLowerCase();
    return materials.filter((m) => {
      return (
        m.title?.toLowerCase().includes(q) ||
        m.topic?.toLowerCase().includes(q) ||
        m.description?.toLowerCase().includes(q) ||
        m.course?.name?.toLowerCase().includes(q)
      );
    });
  }, [materials, searchTerm]);

  // Auto-arrange all matching materials into Books and Parts
  const arranged = useMemo(() => {
    return autoArrangeMaterials(searchedMaterials);
  }, [searchedMaterials]);

  // Filter arranged books according to selectedBookId and selectedPartNumber
  const displayBooks = useMemo(() => {
    let result = arranged.books;
    if (selectedBookId !== 'ALL') {
      result = result.filter((b) => String(b.bookId) === String(selectedBookId));
    }
    if (selectedPartNumber !== 'ALL') {
      result = result.map((b) => ({
        ...b,
        parts: b.parts.filter((p) => String(p.partNumber) === String(selectedPartNumber)),
      })).filter((b) => b.parts.length > 0);
    }
    return result;
  }, [arranged, selectedBookId, selectedPartNumber]);

  // Distinct Part Numbers available across all arranged books
  const availablePartNumbers = useMemo(() => {
    const set = new Set();
    arranged.books.forEach((b) => {
      b.parts.forEach((p) => set.add(p.partNumber));
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [arranged]);

  const studentClass = user?.classLevel || user?.studentProfile?.classLevel || '—';
  const studentCourseName = user?.studentProfile?.course?.name || '—';

  return (
    <div className="space-y-6">
      {/* Header with Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Library className="w-6 h-6 text-emerald-700" />
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
              Student Books & Study Materials Library
            </h1>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            Auto-arranged into curriculum books and divided into sequential parts in card format
          </p>
        </div>

        {/* Global Search */}
        <div className="relative max-w-xs w-full">
          <input
            type="text"
            placeholder="Search books, parts, or chapters..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600 shadow-xs"
          />
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
        </div>
      </div>

      {/* Enrolled Academic Context Badge */}
      <div className="p-3.5 bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex items-center gap-2 text-emerald-950 font-medium">
          <GraduationCap className="w-4 h-4 text-emerald-700" />
          <span>Curriculum Tailored to Your Academic Profile:</span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold bg-white text-emerald-800 border border-emerald-300 shadow-2xs">
            <GraduationCap className="w-3.5 h-3.5 text-emerald-700" />
            {studentClass}
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold bg-white text-blue-800 border border-blue-300 shadow-2xs">
            <BookOpen className="w-3.5 h-3.5 text-blue-700" />
            {studentCourseName}
          </span>
        </div>
        <div className="text-[11px] text-gray-600 font-semibold flex items-center gap-2">
          <span>{arranged.books.length} Books</span>
          <span>•</span>
          <span className="text-emerald-800 font-bold">{arranged.totalParts} Parts Arranged</span>
          <span>•</span>
          <span>{arranged.totalItems} Materials</span>
        </div>
      </div>

      {/* Book & Part Auto-Arrangement Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3 rounded-xl border border-gray-200 shadow-xs">
        {/* Book Selector */}
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto min-w-0">
          <BookMarked className="w-4 h-4 text-emerald-700 flex-shrink-0" />
          <span className="text-xs font-bold text-gray-700">Book / Curriculum:</span>
          <select
            value={selectedBookId}
            onChange={(e) => setSelectedBookId(e.target.value)}
            className="border border-gray-300 rounded-lg px-2.5 py-1 text-xs font-semibold bg-white text-gray-800 focus:ring-1 focus:ring-emerald-600 w-full sm:w-auto max-w-full min-w-0"
          >
            <option value="ALL">All Student Books ({arranged.books.length})</option>
            {arranged.books.map((b) => (
              <option key={b.bookId} value={String(b.bookId)}>
                {b.bookTitle} ({b.parts.length} Parts)
              </option>
            ))}
          </select>
        </div>

        {/* Part Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
          <span className="text-[11px] font-bold text-gray-400 uppercase mr-1">Parts:</span>
          <button
            onClick={() => setSelectedPartNumber('ALL')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all ${
              selectedPartNumber === 'ALL'
                ? 'bg-emerald-700 text-white font-bold shadow-xs'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            All Parts ({arranged.totalParts})
          </button>
          {availablePartNumbers.map((num) => (
            <button
              key={num}
              onClick={() => setSelectedPartNumber(String(num))}
              className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
                String(selectedPartNumber) === String(num)
                  ? 'bg-emerald-700 text-white font-bold shadow-xs'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Part {num}
            </button>
          ))}
        </div>
      </div>

      {downloadError && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium flex items-center gap-2">
          <Lock className="w-4 h-4 text-amber-600 flex-shrink-0" />
          <span>{downloadError}</span>
        </div>
      )}

      {/* Auto-Arranged Books & Parts in Card Format */}
      {loading ? (
        <div className="space-y-6">
          {[1, 2].map((n) => (
            <Card key={n} className="p-6 bg-white border-gray-200 animate-pulse space-y-4">
              <div className="h-6 w-1/3 bg-gray-200 rounded"></div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[1, 2, 3].map((m) => (
                  <div key={m} className="h-40 bg-gray-100 rounded-xl"></div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : displayBooks.length === 0 ? (
        <Card className="p-12 text-center text-gray-500 bg-white border-dashed border-gray-300">
          <BookOpen className="w-12 h-12 text-gray-400 mx-auto mb-3 opacity-60" />
          <h3 className="text-base font-bold text-gray-900">No Book Materials Found</h3>
          <p className="text-xs text-gray-500 mt-1 max-w-md mx-auto">
            {searchTerm
              ? 'No books or chapter parts match your search query.'
              : `Your instructors have not published materials for ${studentClass} yet.`}
          </p>
          {(searchTerm || selectedBookId !== 'ALL' || selectedPartNumber !== 'ALL') && (
            <div className="mt-4">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearchTerm('');
                  setSelectedBookId('ALL');
                  setSelectedPartNumber('ALL');
                }}
              >
                Reset Filters
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <div className="space-y-8">
          {displayBooks.map((book) => (
            <div key={book.bookId} className="space-y-4">
              {/* Book Header Banner */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b-2 border-emerald-700/20">
                <div className="flex items-center gap-2.5">
                  <span className="w-8 h-8 rounded-lg bg-emerald-800 text-white flex items-center justify-center font-extrabold text-xs shadow-xs">
                    {book.bookCode.slice(0, 3)}
                  </span>
                  <div>
                    <h2 className="text-lg font-extrabold text-gray-900 tracking-tight">
                      {book.bookTitle}
                    </h2>
                    <span className="text-[11px] text-gray-500">
                      Standard Student Textbook Curriculum • {book.parts.length} Arranged Part(s)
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

              {/* Arranged Parts Cards for This Book */}
              <div className="grid grid-cols-1 gap-6">
                {book.parts.map((part) => (
                  <Card
                    key={part.partId}
                    className={`border-2 ${part.theme.accentBorder} bg-white shadow-xs overflow-hidden transition-all hover:shadow-md`}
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
                          {part.itemCount} {part.itemCount === 1 ? 'Book / Note' : 'Books / Notes'} • {part.totalSizeFormatted}
                        </span>
                      </div>
                    </div>

                    {/* Part Card Body: Embedded Book & Material Cards */}
                    <div className="p-4 sm:p-6 bg-gray-50/50">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {part.items.map((m) => (
                          <div
                            key={m.id}
                            className="bg-white rounded-xl p-4 border border-gray-200 flex flex-col justify-between shadow-xs hover:border-emerald-600 transition-all group"
                          >
                            <div>
                              {/* Top Bar inside Item Card */}
                              <div className="flex items-center justify-between mb-2.5">
                                <Badge variant="info" size="sm">
                                  {m.type || 'PDF'}
                                </Badge>
                                <span className="text-[10px] font-mono text-gray-400">
                                  {m.fileSize
                                    ? `${(m.fileSize / 1024 / 1024).toFixed(1)} MB`
                                    : 'Digital Resource'}
                                </span>
                              </div>

                              <h4 className="text-xs font-bold text-gray-900 group-hover:text-emerald-800 transition-colors line-clamp-2 leading-snug mb-1.5">
                                {m.title}
                              </h4>
                              <p className="text-[11px] text-gray-500 line-clamp-3 mb-3 leading-relaxed">
                                {m.description ||
                                  'Curriculum reference material and notes from Learn Study Center faculty.'}
                              </p>

                              <div className="p-2 bg-gray-50 rounded-lg text-[10px] space-y-1 mb-3 border border-gray-100 text-gray-600">
                                <div className="flex justify-between">
                                  <span className="text-gray-400">Curriculum:</span>
                                  <span className="font-semibold text-gray-800">{m.classLevel || studentClass}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-400">Downloads:</span>
                                  <span className={`font-bold ${m.isDownloadable ? 'text-emerald-700' : 'text-gray-500'}`}>
                                    {m.isDownloadable ? 'Allowed' : 'Online View'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Card Action Buttons */}
                            <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="flex-1 text-[11px] py-1.5"
                                  onClick={() => setPreviewMaterial(m)}
                                >
                                  <Eye className="w-3 h-3 mr-1" />
                                  Open Window
                                </Button>
                              <Button
                                variant="primary"
                                size="sm"
                                className="flex-1 text-[11px] py-1.5"
                                onClick={() => handleDownload(m)}
                              >
                                <Download className="w-3 h-3 mr-1" />
                                Download
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Small Window Viewer Modal for PDF, Image, and Links */}
      <MaterialPreviewModal
        isOpen={!!previewMaterial}
        onClose={() => setPreviewMaterial(null)}
        material={previewMaterial}
        onDownload={handleDownload}
      />
    </div>
  );
}
