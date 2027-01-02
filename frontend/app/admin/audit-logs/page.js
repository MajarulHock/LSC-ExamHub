// ============================================================
// LSC ExamHub - Admin Immutable Audit Logs Inspector
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import {
  ShieldAlert,
  Search,
  ChevronLeft,
  ChevronRight,
  Code,
  Globe,
  User,
  Activity,
  Filter,
} from 'lucide-react';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [inspectModal, setInspectModal] = useState(null);

  const loadLogs = async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append('page', page);
      params.append('limit', 25);
      if (search) params.append('search', search);
      if (actionFilter) params.append('action', actionFilter);

      const res = await api.get(`/audit-logs?${params.toString()}`);
      if (res.success && res.data) {
        setLogs(res.data);
        if (res.meta) setMeta(res.meta);
      }
    } catch (err) {
      console.error('Failed to load audit logs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLogs(1);
  }, [actionFilter]);

  const handleSearch = (e) => {
    e.preventDefault();
    loadLogs(1);
  };

  const getActionBadgeColor = (action) => {
    if (action.includes('REJECT') || action.includes('DELETE') || action.includes('TERMINATE')) {
      return 'bg-red-50 text-red-700 border-red-200';
    }
    if (action.includes('APPROVE') || action.includes('VERIF') || action.includes('SUCCESS')) {
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    }
    if (action.includes('LOGIN') || action.includes('START') || action.includes('CREATE')) {
      return 'bg-blue-50 text-blue-700 border-blue-200';
    }
    return 'bg-gray-100 text-gray-700 border-gray-200';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-emerald-700" />
            Security Audit Trail
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Immutable, append-only chronological log of all administrative actions, logins, and exam lifecycle events
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs bg-emerald-50 text-emerald-900 px-3 py-1.5 rounded-xl border border-emerald-100">
          <Activity className="w-4 h-4 text-emerald-700" />
          <span>Tamper-Resistant Ledger Active</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="p-4 bg-white border-gray-200">
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by actor email, action code, or entity ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-xs focus:ring-1 focus:ring-emerald-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="p-2 border border-gray-200 rounded-lg text-xs text-gray-700 focus:ring-1 focus:ring-emerald-600"
            >
              <option value="">All Actions</option>
              <option value="USER_LOGIN">User Logins</option>
              <option value="PAYMENT_VERIFIED">Payment Approvals</option>
              <option value="PAYMENT_REJECTED">Payment Rejections</option>
              <option value="EXAM_SUBMITTED">Exam Submissions</option>
              <option value="RETAKE_APPROVED">Retake Approvals</option>
              <option value="OMR_PROCESSED">OMR Scans Processed</option>
              <option value="OMR_MANUAL_VERIFIED">OMR Manual Verifications</option>
              <option value="SYSTEM_SETTING_UPDATED">System Settings Changed</option>
            </select>

            <Button size="sm" type="submit">
              Search
            </Button>
          </div>
        </form>
      </Card>

      {/* Mobile Audit Cards + Desktop Table */}
      <Card className="p-0 border-gray-200 bg-white overflow-hidden shadow-xs">
        <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
          {loading ? (
            <div className="px-5 py-8 text-center text-xs text-gray-500">Loading security audit trail...</div>
          ) : logs.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-gray-500">No audit records matching query.</div>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${getActionBadgeColor(
                      log.action
                    )}`}
                  >
                    {log.action}
                  </span>
                  <span className="font-mono text-[10px] text-gray-500">
                    {new Date(log.createdAt).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-gray-900 truncate">{log.actorName || 'System'}</p>
                    <p className="text-[10px] text-gray-500 font-mono">{log.actorRole} • {log.entityType}{log.entityId ? ` #${log.entityId}` : ''}</p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => setInspectModal(log)}>
                    <Code className="w-3.5 h-3.5 mr-1" /> Inspect
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Timestamp
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Action
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Actor (User)
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Target Entity
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Origin (IP)
                </th>
                <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">
                  Inspection
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                    Loading security audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                    No audit records matching query.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap text-gray-500 font-mono text-[11px]">
                      {new Date(log.createdAt).toLocaleString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-md text-[11px] font-bold border ${getActionBadgeColor(
                          log.action
                        )}`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-gray-400" />
                        <div>
                          <p className="font-bold text-gray-900">{log.actorName || 'System'}</p>
                          <span className="text-[10px] text-gray-400 font-mono">{log.actorRole}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="font-semibold text-gray-800">{log.entityType}</span>
                      {log.entityId && (
                        <span className="font-mono text-gray-400 text-[10px] ml-1">
                          #{log.entityId}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono text-[11px] text-gray-500">
                      {log.ipAddress || '127.0.0.1'}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setInspectModal(log)}
                        className="flex items-center gap-1 ml-auto"
                      >
                        <Code className="w-3 h-3" />
                        Inspect State
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        <div className="p-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600">
          <span>
            Showing Page <strong>{meta.page}</strong> of <strong>{meta.totalPages}</strong> ({meta.total} records)
          </span>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={meta.page <= 1}
              onClick={() => loadLogs(meta.page - 1)}
            >
              <ChevronLeft className="w-3.5 h-3.5 mr-1" />
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={meta.page >= meta.totalPages}
              onClick={() => loadLogs(meta.page + 1)}
            >
              Next
              <ChevronRight className="w-3.5 h-3.5 ml-1" />
            </Button>
          </div>
        </div>
      </Card>

      {/* JSON State Inspector Modal */}
      {inspectModal && (
        <Modal
          isOpen={!!inspectModal}
          onClose={() => setInspectModal(null)}
          title={`Audit Record #${inspectModal.id}: ${inspectModal.action}`}
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-gray-50 rounded-xl">
              <div>
                <p className="text-gray-500 font-medium">Actor:</p>
                <p className="font-bold text-gray-900">{inspectModal.actorName} ({inspectModal.actorRole})</p>
              </div>
              <div>
                <p className="text-gray-500 font-medium">Entity:</p>
                <p className="font-bold text-gray-900">{inspectModal.entityType} #{inspectModal.entityId}</p>
              </div>
              <div>
                <p className="text-gray-500 font-medium">IP Address:</p>
                <p className="font-mono text-gray-900">{inspectModal.ipAddress || '127.0.0.1'}</p>
              </div>
              <div>
                <p className="text-gray-500 font-medium">Recorded At:</p>
                <p className="font-mono text-gray-900">{new Date(inspectModal.createdAt).toISOString()}</p>
              </div>
            </div>

            {inspectModal.userAgent && (
              <div>
                <p className="font-bold text-gray-700 mb-1">User Agent:</p>
                <p className="font-mono text-[11px] bg-gray-100 p-2 rounded text-gray-600 break-all">
                  {inspectModal.userAgent}
                </p>
              </div>
            )}

            {/* Before vs After State Diffs */}
            <div className="space-y-3">
              {inspectModal.beforeState && (
                <div>
                  <p className="font-bold text-gray-700 mb-1">Before State Snapshot:</p>
                  <pre className="bg-gray-900 text-amber-400 p-3 rounded-lg font-mono text-[11px] overflow-auto max-h-40">
                    {(() => {
                      try {
                        return JSON.stringify(JSON.parse(inspectModal.beforeState), null, 2);
                      } catch (_) {
                        return String(inspectModal.beforeState);
                      }
                    })()}
                  </pre>
                </div>
              )}

              {inspectModal.afterState && (
                <div>
                  <p className="font-bold text-gray-700 mb-1">After State Snapshot:</p>
                  <pre className="bg-gray-900 text-emerald-400 p-3 rounded-lg font-mono text-[11px] overflow-auto max-h-40">
                    {(() => {
                      try {
                        return JSON.stringify(JSON.parse(inspectModal.afterState), null, 2);
                      } catch (_) {
                        return String(inspectModal.afterState);
                      }
                    })()}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-gray-100">
              <Button size="sm" onClick={() => setInspectModal(null)}>
                Close Inspector
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
