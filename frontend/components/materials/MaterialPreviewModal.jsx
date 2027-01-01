'use client';

import React, { useState, useEffect } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import api, { resolveBackendAssetUrl } from '../../lib/api';
import { isSafeUrlForUse } from '../../lib/linkSafety';
import { Download, ExternalLink, FileText, Image as ImageIcon, Link2, Loader2, AlertCircle } from 'lucide-react';

function isExternalUrl(pathStr) {
  return /^https?:\/\//i.test(pathStr || '');
}

function detectPreviewKind(material, mimeTypeFromBlob = '') {
  const type = (material?.type || '').toUpperCase();
  const pathStr = (material?.filePath || '').toLowerCase();
  const mime = (mimeTypeFromBlob || material?.mimeType || '').toLowerCase();

  if (type === 'IMAGE' || mime.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)(\?|#|$)/i.test(pathStr)) {
    return 'IMAGE';
  }
  if (type === 'PDF' || mime === 'application/pdf' || /\.pdf(\?|#|$)/i.test(pathStr)) {
    return 'PDF';
  }
  return 'LINK';
}

export default function MaterialPreviewModal({ material, isOpen, onClose, onDownload }) {
  const [viewerUrl, setViewerUrl] = useState('');
  const [blobMime, setBlobMime] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let activeObjectUrl = null;
    let cancelled = false;

    async function preparePreview() {
      if (!isOpen || !material) {
        setViewerUrl('');
        setBlobMime('');
        setLoadError('');
        return;
      }

      const rawPath = material.filePath || '';
      if (!rawPath) {
        setViewerUrl('');
        setLoadError('No file or link is attached to this study material.');
        return;
      }

      if (material.blockedUnsafeLink || (!rawPath.startsWith('/uploads/') && !isSafeUrlForUse(rawPath))) {
        setViewerUrl('');
        setLoadError('Access blocked: this link was flagged for vulgar or inappropriate content.');
        return;
      }

      if (isExternalUrl(rawPath)) {
        setViewerUrl(rawPath);
        setBlobMime('');
        setLoadError('');
        return;
      }

      setLoading(true);
      setLoadError('');
      try {
        const token = api.getToken();
        const endpoint = `${api.baseUrl}/materials/${material.id}/download?mode=preview`;
        const response = await fetch(endpoint, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: 'include',
        });

        if (!response.ok) {
          const errJson = await response.json().catch(() => ({}));
          throw new Error(errJson.message || 'Unable to load preview file.');
        }

        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const json = await response.json();
          const targetUrl = json?.data?.url || rawPath;
          if (!cancelled) {
            if (!targetUrl.startsWith('/uploads/') && !isSafeUrlForUse(targetUrl)) {
              setViewerUrl('');
              setLoadError('Access blocked: this link was flagged for vulgar or inappropriate content.');
            } else {
              setViewerUrl(resolveBackendAssetUrl(targetUrl));
            }
          }
        } else {
          const blob = await response.blob();
          activeObjectUrl = URL.createObjectURL(blob);
          if (!cancelled) {
            setBlobMime(blob.type || contentType);
            setViewerUrl(activeObjectUrl);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err.message || 'Failed to load material preview.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    preparePreview();

    return () => {
      cancelled = true;
      if (activeObjectUrl) {
        URL.revokeObjectURL(activeObjectUrl);
      }
    };
  }, [isOpen, material]);

  if (!isOpen || !material) return null;

  const previewKind = detectPreviewKind(material, blobMime);
  const directExternalHref = resolveBackendAssetUrl(material.filePath || '');

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Study Material Viewer — ${material.title}`}
      maxWidth="max-w-4xl"
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isExternalUrl(material.filePath) && isSafeUrlForUse(material.filePath) && (
            <a
              href={directExternalHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open Link
            </a>
          )}
          {onDownload && material.isDownloadable && (
            <Button size="sm" onClick={() => onDownload(material)}>
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Download File
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onClose}>
            Close Window
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 bg-gray-50 px-3.5 py-2.5 rounded-xl border border-gray-200">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="info" size="sm">
              {previewKind === 'IMAGE' ? (
                <span className="inline-flex items-center gap-1"><ImageIcon className="w-3 h-3" /> IMAGE</span>
              ) : previewKind === 'PDF' ? (
                <span className="inline-flex items-center gap-1"><FileText className="w-3 h-3" /> PDF</span>
              ) : (
                <span className="inline-flex items-center gap-1"><Link2 className="w-3 h-3" /> LINK</span>
              )}
            </Badge>
            <span className="font-semibold text-gray-800">{material.course?.name || 'Course Material'}</span>
            {material.classLevel && <span>• {material.classLevel}</span>}
            {material.topic && <span>• {material.topic}</span>}
          </div>
          {material.fileSize ? (
            <span className="font-mono text-[11px] text-gray-500">
              {material.fileSize >= 1024 * 1024
                ? `${(material.fileSize / (1024 * 1024)).toFixed(2)} MB`
                : `${Math.ceil(material.fileSize / 1024)} KB`}
            </span>
          ) : (
            <span className="font-mono text-[11px] text-emerald-700">External Resource Link</span>
          )}
        </div>

        {material.description && (
          <p className="text-xs text-gray-700 bg-emerald-50/60 border border-emerald-100 px-3.5 py-2.5 rounded-lg leading-relaxed">
            {material.description}
          </p>
        )}

        <div className="rounded-xl border border-gray-200 bg-gray-100/70 overflow-hidden min-h-[280px] flex items-center justify-center">
          {loading ? (
            <div className="py-16 text-center space-y-2">
              <Loader2 className="w-7 h-7 animate-spin text-emerald-700 mx-auto" />
              <p className="text-xs text-gray-500 font-medium">Loading document preview...</p>
            </div>
          ) : loadError ? (
            <div className="p-6 text-center space-y-2 max-w-md">
              <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
              <p className="text-xs font-semibold text-red-700">{loadError}</p>
            </div>
          ) : viewerUrl ? (
            previewKind === 'IMAGE' ? (
              <img
                src={viewerUrl}
                alt={material.title}
                loading="lazy"
                decoding="async"
                className="max-h-[58dvh] w-auto object-contain mx-auto p-2"
              />
            ) : (
              <iframe
                src={viewerUrl}
                title={material.title}
                className="w-full h-[58dvh] bg-white border-0"
              />
            )
          ) : (
            <div className="p-6 text-xs text-gray-500">No preview content available.</div>
          )}
        </div>

        {isExternalUrl(material.filePath) && isSafeUrlForUse(material.filePath) && (
          <p className="text-[11px] text-gray-500 flex items-center justify-between gap-2 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-200">
            <span className="truncate">Source URL: {material.filePath}</span>
            <a
              href={directExternalHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-emerald-700 hover:underline font-semibold inline-flex items-center gap-1 flex-shrink-0"
            >
              Open in New Tab <ExternalLink className="w-3 h-3" />
            </a>
          </p>
        )}
      </div>
    </Modal>
  );
}
