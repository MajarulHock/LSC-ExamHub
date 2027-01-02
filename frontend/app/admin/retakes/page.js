// ============================================================
// LSC ExamHub - Admin Retake Management Portal
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import notify from '../../../lib/notify';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import {
  RotateCcw,
  CheckCircle,
  XCircle,
  Clock,
  Search,
  AlertCircle,
  User,
  BookOpen,
  Calendar,
} from 'lucide-react';

export default function AdminRetakesPage() {
  const [retakes, setRetakes] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [actionModal, setActionModal] = useState({ open: false, type: '', retake: null });
  const [processing, setProcessing] = useState(false);
  const [adminComment, setAdminComment] = useState('');
  const [extraTimeMinutes, setExtraTimeMinutes] = useState(0);

  const loadRetakes = async () => {
    setLoading(true);
    try {
      const query = statusFilter ? `?status=${statusFilter}` : '';
      const res = await api.get(`/retakes${query}`);
      if (res.success && res.data) {
        setRetakes(res.data);
      }
    } catch (err) {
      console.error('Failed to load retake requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRetakes();
  }, [statusFilter]);

  const handleAction = async () => {
    if (!actionModal.retake) return;
    setProcessing(true);

    try {
      const id = actionModal.retake.id;
      if (actionModal.type === 'APPROVE') {
        await api.post(`/retakes/${id}/approve`, {
          adminComment: adminComment.trim() || 'Approved for another examination attempt.',
          extraTimeMinutes: parseInt(extraTimeMinutes, 10) || 0,
        });
      } else if (actionModal.type === 'REJECT') {
        await api.post(`/retakes/${id}/reject`, {
          adminComment: adminComment.trim() || 'Retake request declined according to exam policy.',
        });
      }

      setActionModal({ open: false, type: '', retake: null });
      setAdminComment('');
      setExtraTimeMinutes(0);
      loadRetakes();
    } catch (err) {
      notify(err.message || 'Action failed.');
    } finally {
      setProcessing(false);
    }
  };

  const filteredRetakes = retakes.filter((r) => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      r.student?.fullName?.toLowerCase().includes(term) ||
      r.student?.studentId?.toLowerCase().includes(term) ||
      r.exam?.title?.toLowerCase().includes(term) ||
      r.exam?.examCode?.toLowerCase().includes(term) ||
      r.reason?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <RotateCcw className="w-6 h-6 text-emerald-700" />
            Retake Requests Review
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Review student appeals for examination retakes, allocate compensatory time, and manage re-attempts
          </p>
        </div>

        {/* Filter Badges */}
        <div className="flex flex-wrap items-center gap-1.5 bg-gray-100 p-1 rounded-lg border border-gray-200 text-xs">
          {[
            { label: 'All Requests', value: '' },
            { label: 'Pending Review', value: 'PENDING' },
            { label: 'Approved', value: 'APPROVED' },
            { label: 'Rejected', value: 'REJECTED' },
          ].map((f) => (
            <button
              key={f.value}
              onClick={() => setStatusFilter(f.value)}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all ${
                statusFilter === f.value
                  ? 'bg-emerald-700 text-white font-bold shadow-xs'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Search and Summary */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by student, ID, or exam..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-emerald-600 focus:outline-none"
          />
        </div>
        <span className="text-xs text-gray-500">
          Showing {filteredRetakes.length} of {retakes.length} requests
        </span>
      </div>

      {/* Retake Cards (Mobile) + Table (Desktop) */}
      <Card className="p-0 border-gray-200 bg-white overflow-hidden shadow-xs">
        <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
          {loading ? (
            <div className="px-5 py-8 text-center text-xs text-gray-500">Loading retake requests...</div>
          ) : filteredRetakes.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-gray-500">No retake requests found matching criteria.</div>
          ) : (
            filteredRetakes.map((r) => (
              <div key={r.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-gray-900 truncate">{r.student?.fullName}</p>
                    <p className="font-mono text-xs text-emerald-800 font-semibold">{r.student?.studentId}</p>
                  </div>
                  <Badge variant={r.status} size="sm">{r.status}</Badge>
                </div>
                <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 space-y-1 text-xs">
                  <p className="font-semibold text-gray-900">{r.exam?.title} <span className="font-mono text-[10px] text-gray-400">({r.exam?.examCode})</span></p>
                  {r.attempt && (
                    <p className="text-[11px] text-gray-600">
                      Previous Score: <strong>{r.attempt.score} pts ({r.attempt.percentage}%)</strong>
                    </p>
                  )}
                  <p className="text-gray-700 text-xs">{r.reason}</p>
                </div>
                {r.status === 'PENDING' ? (
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="success"
                      className="flex-1 justify-center"
                      onClick={() => {
                        setActionModal({ open: true, type: 'APPROVE', retake: r });
                        setAdminComment('');
                        setExtraTimeMinutes(0);
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      className="flex-1 justify-center"
                      onClick={() => {
                        setActionModal({ open: true, type: 'REJECT', retake: r });
                        setAdminComment('');
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                ) : (
                  <p className="text-[11px] text-gray-400 italic">
                    {r.reviewedAt ? `Reviewed on ${new Date(r.reviewedAt).toLocaleDateString()}` : 'Resolved'}
                  </p>
                )}
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Student
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Examination
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Previous Score
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Reason for Appeal
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-gray-500">
                    Loading retake requests...
                  </td>
                </tr>
              ) : filteredRetakes.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-gray-500">
                    No retake requests found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredRetakes.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-xs">
                          {r.student?.fullName?.charAt(0) || 'S'}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{r.student?.fullName}</p>
                          <span className="font-mono text-[11px] text-emerald-800 font-semibold">
                            {r.student?.studentId}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-semibold text-gray-900">{r.exam?.title}</p>
                      <span className="font-mono text-[10px] text-gray-400">
                        {r.exam?.examCode} • {r.exam?.durationMinutes}m
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {r.attempt ? (
                        <div>
                          <span className="font-extrabold text-gray-900 text-xs">
                            {r.attempt.score} pts
                          </span>
                          <span className="text-[11px] text-gray-500 ml-1">
                            ({r.attempt.percentage}%)
                          </span>
                          <p className="text-[10px] text-gray-400">Attempt #{r.attempt.attemptNumber}</p>
                        </div>
                      ) : (
                        <span className="text-gray-400 text-xs italic">No attempt recorded</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 max-w-xs">
                      <p className="text-gray-800 text-xs line-clamp-2" title={r.reason}>
                        {r.reason}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge variant={r.status} size="sm">
                        {r.status}
                      </Badge>
                      {r.extraTimeMinutes > 0 && (
                        <span className="block text-[10px] text-emerald-700 font-semibold mt-0.5">
                          +{r.extraTimeMinutes} min added
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-gray-500 text-[11px]">
                      {new Date(r.requestedAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-right space-x-1.5">
                      {r.status === 'PENDING' ? (
                        <>
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => {
                              setActionModal({ open: true, type: 'APPROVE', retake: r });
                              setAdminComment('');
                              setExtraTimeMinutes(0);
                            }}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => {
                              setActionModal({ open: true, type: 'REJECT', retake: r });
                              setAdminComment('');
                            }}
                          >
                            Reject
                          </Button>
                        </>
                      ) : (
                        <span className="text-[11px] text-gray-400 italic">
                          {r.reviewedAt ? `Reviewed on ${new Date(r.reviewedAt).toLocaleDateString()}` : 'Resolved'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Action Confirmation Modal */}
      {actionModal.open && (
        <Modal
          isOpen={actionModal.open}
          onClose={() => setActionModal({ open: false, type: '', retake: null })}
          title={`Confirm Retake ${actionModal.type === 'APPROVE' ? 'Approval' : 'Rejection'}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 bg-gray-50 rounded-lg space-y-1">
              <p>Student: <strong>{actionModal.retake?.student?.fullName}</strong> ({actionModal.retake?.student?.studentId})</p>
              <p>Exam: <strong>{actionModal.retake?.exam?.title}</strong></p>
              <p className="text-gray-600 italic">" {actionModal.retake?.reason} "</p>
            </div>

            {actionModal.type === 'APPROVE' ? (
              <div className="space-y-3">
                <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-100 text-emerald-900 text-xs">
                  <p className="font-bold">Approval Effect:</p>
                  <p>
                    The student will be granted a new exam attempt and notified immediately.
                  </p>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">
                    Compensatory Extra Time (Minutes):
                  </label>
                  <select
                    value={extraTimeMinutes}
                    onChange={(e) => setExtraTimeMinutes(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value={0}>No Extra Time (Standard Duration)</option>
                    <option value={10}>+10 Minutes Compensatory</option>
                    <option value={15}>+15 Minutes Compensatory</option>
                    <option value={20}>+20 Minutes Compensatory</option>
                    <option value={30}>+30 Minutes Compensatory</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-700 font-bold mb-1">
                    Approval Note / Instructions (Visible to student):
                  </label>
                  <textarea
                    rows={3}
                    value={adminComment}
                    onChange={(e) => setAdminComment(e.target.value)}
                    placeholder="e.g., Retake approved due to verified network disconnection. Complete before Sunday."
                    className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-gray-700 font-bold mb-1">
                  Reason for Rejection (Required for student notification):
                </label>
                <textarea
                  rows={3}
                  value={adminComment}
                  onChange={(e) => setAdminComment(e.target.value)}
                  placeholder="Explain why the retake appeal cannot be granted..."
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActionModal({ open: false, type: '', retake: null })}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant={actionModal.type === 'APPROVE' ? 'success' : 'danger'}
                loading={processing}
                onClick={handleAction}
              >
                Confirm {actionModal.type === 'APPROVE' ? 'Approval' : 'Rejection'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
