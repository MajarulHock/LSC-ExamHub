// ============================================================
// LSC ExamHub - Admin Contact Inquiries Inbox
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import notify from '../../../lib/notify';
import {
  Mail,
  Phone,
  Search,
  RefreshCw,
  CheckCircle,
  Clock,
  Eye,
  Trash2,
  MessageSquare,
  AlertCircle,
} from 'lucide-react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Badge from '../../../components/ui/Badge';
import Modal from '../../../components/ui/Modal';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList } from '../../../lib/bulkDelete';

const STATUS_BADGE_MAP = {
  NEW: { label: 'New', variant: 'info' },
  IN_PROGRESS: { label: 'In Progress', variant: 'warning' },
  RESOLVED: { label: 'Resolved', variant: 'success' },
  CLOSED: { label: 'Closed', variant: 'default' },
};

export default function AdminInquiriesPage() {
  const [inquiries, setInquiries] = useState([]);
  const [counts, setCounts] = useState({ total: 0, newCount: 0, inProgressCount: 0, resolvedCount: 0 });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Delete',
    loading: false,
    onConfirm: null,
  });

  const [activeInquiry, setActiveInquiry] = useState(null);
  const [editStatus, setEditStatus] = useState('NEW');
  const [editNote, setEditNote] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  const loadInquiries = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      const query = params.toString() ? `?${params.toString()}` : '';
      const res = await api.request(`/inquiries${query}`, { method: 'GET', cache: 'no-store' });
      if (res?.success) {
        setInquiries(Array.isArray(res.data) ? res.data : []);
        if (res.counts) setCounts(res.counts);
      } else {
        setErrorMsg(res?.message || 'Unable to load contact inquiries.');
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Failed to load contact inquiries.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    loadInquiries();
  }, [loadInquiries]);

  const openInquiryModal = (item) => {
    setActiveInquiry(item);
    setEditStatus(item.status || 'NEW');
    setEditNote(item.adminNote || '');
  };

  const handleSaveUpdate = async (e) => {
    e.preventDefault();
    if (!activeInquiry) return;
    setSavingUpdate(true);
    try {
      const res = await api.patch(`/inquiries/${activeInquiry.id}`, {
        status: editStatus,
        adminNote: editNote,
      });
      if (res?.success) {
        setActiveInquiry(null);
        await loadInquiries();
      }
    } catch (err) {
      notify(err?.message || 'Failed to update inquiry.');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleQuickStatus = async (id, nextStatus) => {
    try {
      const res = await api.patch(`/inquiries/${id}`, { status: nextStatus });
      if (res?.success) {
        await loadInquiries();
      }
    } catch (err) {
      notify(err?.message || 'Failed to update status.');
    }
  };

  const handleDeleteSingle = (id) => {
    setConfirmDialog({
      open: true,
      title: 'Delete Customer Inquiry',
      message: 'Are you sure you want to delete this customer inquiry permanently?',
      confirmLabel: 'Delete Inquiry',
      loading: false,
      onConfirm: async () => {
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await api.delete(`/inquiries/${id}`);
          if (res?.success) {
            setSelectedIds((prev) => prev.filter((x) => x !== id));
            await loadInquiries();
          }
        } catch (err) {
          notify(err?.message || 'Failed to delete inquiry.');
        } finally {
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
        }
      },
    });
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    setConfirmDialog({
      open: true,
      title: 'Delete Selected Inquiries',
      message: `Are you sure you want to permanently delete ${selectedIds.length} selected inquiry record(s)?`,
      confirmLabel: `Delete (${selectedIds.length})`,
      loading: false,
      onConfirm: async () => {
        setBulkDeleting(true);
        setConfirmDialog((prev) => ({ ...prev, loading: true }));
        try {
          const res = await api.post('/inquiries/bulk-delete', { ids: selectedIds });
          if (res?.success) {
            setSelectedIds([]);
            await loadInquiries();
          }
        } catch (err) {
          notify(err?.message || 'Failed to bulk delete inquiries.');
        } finally {
          setBulkDeleting(false);
          setConfirmDialog((prev) => ({ ...prev, open: false, loading: false }));
        }
      },
    });
  };

  const visibleIds = inquiries.map((i) => i.id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <Mail className="w-6 h-6 text-emerald-700" />
            Customer Contact Inquiries
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            View and manage inquiries submitted through the public website Contact Us form.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={loadInquiries} loading={loading}>
          <RefreshCw className="w-4 h-4 mr-1.5" />
          Refresh Inbox
        </Button>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 bg-white border-gray-200">
          <p className="text-[11px] font-bold uppercase text-gray-500">Total Inquiries</p>
          <p className="text-2xl font-extrabold text-gray-900 mt-1">{counts.total}</p>
        </Card>
        <Card className="p-4 bg-white border-gray-200">
          <p className="text-[11px] font-bold uppercase text-blue-600">New / Unread</p>
          <p className="text-2xl font-extrabold text-blue-700 mt-1">{counts.newCount}</p>
        </Card>
        <Card className="p-4 bg-white border-gray-200">
          <p className="text-[11px] font-bold uppercase text-amber-600">In Progress</p>
          <p className="text-2xl font-extrabold text-amber-700 mt-1">{counts.inProgressCount}</p>
        </Card>
        <Card className="p-4 bg-white border-gray-200">
          <p className="text-[11px] font-bold uppercase text-emerald-600">Resolved / Closed</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{counts.resolvedCount}</p>
        </Card>
      </div>

      {/* Filters & Search */}
      <Card className="p-4 bg-white border-gray-200">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search by name, email, mobile, subject, or reference ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:ring-emerald-600"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-gray-300 bg-white font-medium"
          >
            <option value="">All Statuses</option>
            <option value="NEW">New</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </Card>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <BulkActionBar
        totalCount={inquiries.length}
        selectedCount={selectedIds.length}
        allSelected={allSelected}
        onToggleSelectAll={() => setSelectedIds((prev) => toggleAllInList(prev, visibleIds))}
        onClearSelection={() => setSelectedIds([])}
        onDeleteSelected={handleBulkDelete}
        itemLabel="inquiries"
        loading={bulkDeleting}
      />

      {/* Inquiries Table */}
      <Card className="bg-white border-gray-200 overflow-hidden p-0">
        {loading ? (
          <div className="p-10 text-center text-xs text-gray-500">Loading inquiries...</div>
        ) : inquiries.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <MessageSquare className="w-10 h-10 text-gray-300 mx-auto" />
            <p className="text-sm font-bold text-gray-900">No Contact Inquiries Found</p>
            <p className="text-xs text-gray-500">
              Customer submissions from the website Contact page will appear here immediately.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Inquiry Cards */}
            <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
              {inquiries.map((item) => {
                const statusMeta = STATUS_BADGE_MAP[item.status] || STATUS_BADGE_MAP.NEW;
                return (
                  <div key={item.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => setSelectedIds((prev) => toggleIdInList(prev, item.id))}
                          className="w-4 h-4 mt-1 rounded border-gray-300 text-emerald-700"
                          aria-label={`Select inquiry ${item.inquiryCode}`}
                        />
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-xs text-emerald-700 block">{item.inquiryCode}</span>
                          <p className="font-bold text-sm text-gray-900 truncate">{item.fullName}</p>
                          <p className="text-[11px] text-gray-500 truncate">{item.mobile} • {item.email}</p>
                        </div>
                      </div>
                      <Badge variant={statusMeta.variant} size="sm">{statusMeta.label}</Badge>
                    </div>

                    <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 text-xs space-y-1">
                      <p className="font-bold text-gray-900">{item.subject}</p>
                      <p className="text-gray-600 line-clamp-2">{item.message}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button size="sm" variant="outline" onClick={() => openInquiryModal(item)} className="flex-1 justify-center">
                        <Eye className="w-3.5 h-3.5 mr-1" /> View
                      </Button>
                      {item.status !== 'RESOLVED' && (
                        <Button size="sm" onClick={() => handleQuickStatus(item.id, 'RESOLVED')} className="flex-1 justify-center">
                          <CheckCircle className="w-3.5 h-3.5 mr-1" /> Resolve
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleDeleteSingle(item.id)}
                        className="text-red-600 border-red-200 hover:bg-red-50"
                        aria-label={`Delete inquiry ${item.inquiryCode}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 font-bold uppercase text-[10px]">
                  <th className="p-3 w-8">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      onChange={() => setSelectedIds((prev) => toggleAllInList(prev, visibleIds))}
                    />
                  </th>
                  <th className="p-3">Reference</th>
                  <th className="p-3">Customer</th>
                  <th className="p-3">Subject &amp; Message</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Submitted</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {inquiries.map((item) => {
                  const statusMeta = STATUS_BADGE_MAP[item.status] || STATUS_BADGE_MAP.NEW;
                  return (
                    <tr key={item.id} className="hover:bg-gray-50/70 align-top">
                      <td className="p-3">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => setSelectedIds((prev) => toggleIdInList(prev, item.id))}
                        />
                      </td>
                      <td className="p-3 font-mono font-bold text-emerald-700 whitespace-nowrap">
                        {item.inquiryCode}
                      </td>
                      <td className="p-3 space-y-0.5 min-w-[180px]">
                        <p className="font-bold text-gray-900">{item.fullName}</p>
                        <p className="text-gray-600 flex items-center gap-1">
                          <Mail className="w-3 h-3 text-gray-400" />
                          <a href={`mailto:${item.email}`} className="hover:underline break-all">
                            {item.email}
                          </a>
                        </p>
                        <p className="text-gray-600 flex items-center gap-1">
                          <Phone className="w-3 h-3 text-gray-400" />
                          <a href={`tel:${item.mobile}`} className="hover:underline">
                            {item.mobile}
                          </a>
                        </p>
                      </td>
                      <td className="p-3 max-w-md">
                        <p className="font-bold text-gray-900">{item.subject}</p>
                        <p className="text-gray-600 line-clamp-2 mt-0.5">{item.message}</p>
                        {item.adminNote && (
                          <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-100 rounded px-2 py-0.5 mt-1">
                            Note: {item.adminNote}
                          </p>
                        )}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <Badge variant={statusMeta.variant} size="sm">
                          {statusMeta.label}
                        </Badge>
                      </td>
                      <td className="p-3 text-gray-500 whitespace-nowrap">
                        {new Date(item.createdAt).toLocaleString()}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                        <Button size="sm" variant="outline" onClick={() => openInquiryModal(item)}>
                          <Eye className="w-3.5 h-3.5 mr-1" />
                          View
                        </Button>
                        {item.status !== 'RESOLVED' && (
                          <Button size="sm" onClick={() => handleQuickStatus(item.id, 'RESOLVED')}>
                            <CheckCircle className="w-3.5 h-3.5 mr-1" />
                            Resolve
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleDeleteSingle(item.id)}
                          className="text-red-600 border-red-200 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </Card>

      {/* View & Manage Inquiry Modal */}
      <Modal
        isOpen={Boolean(activeInquiry)}
        onClose={() => setActiveInquiry(null)}
        title={activeInquiry ? `Inquiry ${activeInquiry.inquiryCode}` : 'Inquiry Details'}
        size="md"
      >
        {activeInquiry && (
          <form onSubmit={handleSaveUpdate} className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-gray-400 block">Customer Name</span>
                  <span className="font-bold text-gray-900">{activeInquiry.fullName}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-gray-400 block">Mobile Number</span>
                  <span className="font-semibold text-gray-800">{activeInquiry.mobile}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-gray-400 block">Email Address</span>
                  <span className="font-semibold text-gray-800 break-all">{activeInquiry.email}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-bold text-gray-400 block">Submitted On</span>
                  <span className="text-gray-700">{new Date(activeInquiry.createdAt).toLocaleString()}</span>
                </div>
              </div>
              <div className="pt-2 border-t border-gray-200">
                <span className="text-[10px] uppercase font-bold text-gray-400 block">Subject</span>
                <p className="font-bold text-gray-900 mt-0.5">{activeInquiry.subject}</p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-gray-400 block">Message</span>
                <p className="text-gray-700 whitespace-pre-wrap mt-0.5 leading-relaxed">{activeInquiry.message}</p>
              </div>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Inquiry Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold"
              >
                <option value="NEW">New</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Internal Admin Note / Follow-Up Remarks</label>
              <textarea
                rows={3}
                placeholder="Record follow-up details or response notes..."
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
              <Button type="button" variant="outline" size="sm" onClick={() => setActiveInquiry(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={savingUpdate}>
                <Clock className="w-3.5 h-3.5 mr-1.5" />
                Save Inquiry Update
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmModal
        isOpen={confirmDialog.open}
        onClose={() => !confirmDialog.loading && setConfirmDialog((prev) => ({ ...prev, open: false }))}
        onConfirm={() => confirmDialog.onConfirm?.()}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        loading={confirmDialog.loading}
      />
    </div>
  );
}
