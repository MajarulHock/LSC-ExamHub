// ============================================================
// LSC ExamHub - Admin Manual Payment Verification Queue
// Verification, Proof Inspection, and Payment QR Configuration
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import api, { resolveBackendAssetUrl } from '../../../lib/api';
import notify from '../../../lib/notify';
import { useAuth } from '../../../context/AuthContext';
import UpiQrCode from '../../../components/ui/UpiQrCode';
import { buildUpiPaymentUri } from '../../../lib/upiQr';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import {
  CreditCard,
  CheckCircle,
  XCircle,
  Eye,
  FileText,
  Search,
  QrCode,
  Upload,
  EyeOff,
  Building,
  Save,
  Check,
  AlertCircle,
  ShieldCheck,
  Printer,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export default function AdminPaymentsPage() {
  const { user } = useAuth();
  const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const [payments, setPayments] = useState([]);
  const [branches, setBranches] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [branchRecord, setBranchRecord] = useState(null);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [statusFilter, setStatusFilter] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('status') || '';
    }
    return '';
  });
  const [loading, setLoading] = useState(true);
  const [actionModal, setActionModal] = useState({ open: false, type: '', payment: null });
  const [processing, setProcessing] = useState(false);
  const [reason, setReason] = useState('');
  const [previewProof, setPreviewProof] = useState(null);

  // QR Code & Payment Coordinates Configuration State
  const [showQrModal, setShowQrModal] = useState(false);
  const [qrSettings, setQrSettings] = useState({
    payment_qr_code_url: '',
    payment_qr_code_enabled: 'true',
    payment_dynamic_qr_enabled: 'true',
    payment_upi_id: 'learnstudycenter@oksbi',
    payment_account_name: 'Learn Study Center',
    payment_bank_name: 'HDFC Bank',
    payment_branch: 'College Street Branch',
    payment_account_number: '50200012345678',
    payment_ifsc_code: 'HDFC0001234',
  });
  const [previewAmount, setPreviewAmount] = useState('999');
  const [selectedQrFile, setSelectedQrFile] = useState(null);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState('');
  const [receiptModal, setReceiptModal] = useState({ open: false, loading: false, data: null });

  const handleOpenSignedReceipt = async (paymentId) => {
    setReceiptModal({ open: true, loading: true, data: null });
    try {
      const res = await api.get(`/payments/${paymentId}/receipt`);
      if (res?.success && res?.data) {
        setReceiptModal({ open: true, loading: false, data: res.data });
      } else {
        setReceiptModal({ open: false, loading: false, data: null });
        notify.error(res?.message || 'Unable to load verified receipt.');
      }
    } catch (err) {
      setReceiptModal({ open: false, loading: false, data: null });
      notify.error(err?.message || 'Failed to load verified payment receipt.');
    }
  };

  const loadPayments = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('page', String(targetPage));
      params.set('limit', '25');
      if (statusFilter) params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (isSuperOrGlobalAdmin && branchFilter) params.set('branchId', branchFilter);

      const res = await api.get(`/payments?${params.toString()}`);
      if (res.success && Array.isArray(res.data)) {
        setPayments(res.data);
        if (res.meta) {
          setMeta({
            page: res.meta.page || targetPage,
            limit: res.meta.limit || 25,
            total: res.meta.total ?? res.data.length,
            totalPages: Math.max(1, res.meta.totalPages || 1),
          });
        }
      }
    } catch (err) {
      console.error('Failed to load payments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSuperOrGlobalAdmin) {
      api
        .get('/branches?limit=500')
        .then((res) => {
          if (res?.success) {
            const list = Array.isArray(res.data) ? res.data : (res.data?.items || res.data?.branches || []);
            setBranches(list);
          }
        })
        .catch(() => {});
    }
  }, [isSuperOrGlobalAdmin]);

  const loadQrSettings = async () => {
    try {
      const [settingsRes, branchRes] = await Promise.all([
        api.get('/settings', {}, { bypassCache: true }).catch(() => ({ data: {} })),
        !isSuperOrGlobalAdmin
          ? api.get('/branches/current', {}, { bypassCache: true }).catch(() => ({ data: {} }))
          : Promise.resolve(null),
      ]);

      const s = settingsRes?.data || {};
      const br = branchRes?.data?.branch || null;
      if (br) setBranchRecord(br);

      if (!isSuperOrGlobalAdmin && br) {
        setQrSettings((prev) => ({
          ...prev,
          payment_qr_code_url: br.paymentQrCodeUrl || prev.payment_qr_code_url,
          payment_qr_code_enabled: 'true',
          payment_dynamic_qr_enabled: br.paymentDynamicQrEnabled !== false ? 'true' : 'false',
          payment_upi_id: br.paymentUpiId || '',
          payment_account_name: br.paymentAccountName || br.name || '',
          payment_bank_name: br.paymentBankName || '',
          payment_branch: br.paymentBankBranch || br.city || '',
          payment_account_number: br.paymentAccountNumber || '',
          payment_ifsc_code: br.paymentIfscCode || '',
        }));
      } else if (settingsRes?.success && settingsRes.data) {
        setQrSettings(prev => ({
          ...prev,
          payment_qr_code_url: s.payment_qr_code_url || prev.payment_qr_code_url,
          payment_qr_code_enabled: s.payment_qr_code_enabled !== undefined ? String(s.payment_qr_code_enabled) : 'true',
          payment_dynamic_qr_enabled: s.payment_dynamic_qr_enabled !== undefined ? String(s.payment_dynamic_qr_enabled) : 'true',
          payment_upi_id: s.payment_upi_id || s.upi_id || prev.payment_upi_id,
          payment_account_name: s.payment_account_name || s.upi_account_name || prev.payment_account_name,
          payment_bank_name: s.payment_bank_name || prev.payment_bank_name,
          payment_branch: s.payment_branch || prev.payment_branch,
          payment_account_number: s.payment_account_number || prev.payment_account_number,
          payment_ifsc_code: s.payment_ifsc_code || prev.payment_ifsc_code,
        }));
      }
    } catch (err) {
      console.error('Failed to load QR settings:', err);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      loadPayments(page);
    }, searchQuery ? 250 : 0);
    return () => clearTimeout(timer);
  }, [statusFilter, branchFilter, page, searchQuery, isSuperOrGlobalAdmin]);

  const handleAction = async () => {
    if (!actionModal.payment) return;
    setProcessing(true);

    try {
      const id = actionModal.payment.id;
      if (actionModal.type === 'VERIFY') {
        await api.post(`/payments/${id}/verify`, {
          internalNotes: 'Verified against bank/UPI credit entry.',
        });
      } else if (actionModal.type === 'REJECT') {
        await api.post(`/payments/${id}/reject`, {
          rejectionReason: reason || 'Transaction ID not recognized in institutional account.',
        });
      }

      setActionModal({ open: false, type: '', payment: null });
      setReason('');
      notify.success(`Payment ${actionModal.type === 'VERIFY' ? 'verified' : 'rejected'} successfully.`);
      loadPayments();
    } catch (err) {
      notify.error(err.message || 'Payment action failed.');
    } finally {
      setProcessing(false);
    }
  };

  const handleUploadQrImage = async () => {
    if (!selectedQrFile) {
      notify.warning('Please select a QR code image file (PNG, JPG, WebP) first.');
      return;
    }
    setUploadingQr(true);
    setSettingsNotice('');

    try {
      const formData = new FormData();
      formData.append('qrImage', selectedQrFile);

      const res = await api.post('/settings/payment-qr', formData);
      if (res.success && res.data) {
        setQrSettings(prev => ({
          ...prev,
          payment_qr_code_url: res.data.url,
        }));
        setSelectedQrFile(null);
        setSettingsNotice('QR Code image uploaded and linked successfully!');
        notify.success('QR Code image uploaded and linked successfully!');
      }
    } catch (err) {
      notify.error(err.message || 'Failed to upload QR Code image.');
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e?.preventDefault();
    setSavingSettings(true);
    setSettingsNotice('');

    try {
      if (!isSuperOrGlobalAdmin && branchRecord?.id) {
        const branchPayload = {
          paymentUpiId: qrSettings.payment_upi_id.trim(),
          paymentAccountName: qrSettings.payment_account_name.trim(),
          paymentBankName: qrSettings.payment_bank_name.trim(),
          paymentBankBranch: qrSettings.payment_branch.trim(),
          paymentAccountNumber: qrSettings.payment_account_number.trim(),
          paymentIfscCode: qrSettings.payment_ifsc_code.trim().toUpperCase(),
          paymentQrCodeUrl: qrSettings.payment_qr_code_url,
          paymentDynamicQrEnabled: qrSettings.payment_dynamic_qr_enabled === 'true',
        };
        const res = await api.patch(`/branches/${branchRecord.id}`, branchPayload);
        if (res.success) {
          setSettingsNotice('Branch UPI & bank payment details saved! Blank UPI falls back automatically to Global UPI.');
          notify.success('Branch payment settings updated.');
          setTimeout(() => setSettingsNotice(''), 4000);
        }
        return;
      }

      const payload = {
        ...qrSettings,
        upi_id: qrSettings.payment_upi_id,
        upi_account_name: qrSettings.payment_account_name,
      };
      const res = await api.put('/settings', { settings: payload });
      if (res.success) {
        setSettingsNotice('Payment configuration updated! Changes are live on the student portal.');
        notify.success('Payment configuration saved and live.');
        setTimeout(() => setSettingsNotice(''), 4000);
      }
    } catch (err) {
      notify.error(err.message || 'Failed to save payment settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleQrVisibility = async () => {
    if (!isSuperOrGlobalAdmin) return;
    const nextState = qrSettings.payment_qr_code_enabled === 'true' ? 'false' : 'true';
    setQrSettings(prev => ({ ...prev, payment_qr_code_enabled: nextState }));
    try {
      const res = await api.put('/settings', {
        settings: { payment_qr_code_enabled: nextState },
      });
      if (res.success) {
        setSettingsNotice(
          nextState === 'true'
            ? 'Payment QR visibility turned ON.'
            : 'Payment QR visibility turned OFF.'
        );
      }
    } catch (err) {
      setQrSettings(prev => ({ ...prev, payment_qr_code_enabled: nextState === 'true' ? 'false' : 'true' }));
      notify.error(err.message || 'Failed to update QR visibility.');
    }
  };

  const toggleDynamicQr = async () => {
    const nextState = qrSettings.payment_dynamic_qr_enabled === 'true' ? 'false' : 'true';
    setQrSettings(prev => ({ ...prev, payment_dynamic_qr_enabled: nextState }));
    try {
      if (!isSuperOrGlobalAdmin && branchRecord?.id) {
        await api.patch(`/branches/${branchRecord.id}`, {
          paymentDynamicQrEnabled: nextState === 'true',
        });
        setSettingsNotice(
          nextState === 'true'
            ? 'Branch Dynamic Auto-Amount UPI QR turned ON.'
            : 'Branch Dynamic QR turned OFF.'
        );
        return;
      }
      const res = await api.put('/settings', {
        settings: { payment_dynamic_qr_enabled: nextState },
      });
      if (res.success) {
        setSettingsNotice(
          nextState === 'true'
            ? 'Dynamic Auto-Amount UPI QR turned ON. QR codes will now pre-fill the selected course/subscription amount.'
            : 'Dynamic QR turned OFF. Student checkout will display your static uploaded QR image.'
        );
      }
    } catch (err) {
      setQrSettings(prev => ({ ...prev, payment_dynamic_qr_enabled: nextState === 'true' ? 'false' : 'true' }));
      notify.error(err.message || 'Failed to update Dynamic QR setting.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Manual Payment Verification</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Verify offline fee submissions, review receipt screenshots, and manage institutional payment QR codes
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            size="sm"
            onClick={() => {
              setShowQrModal(true);
              loadQrSettings();
            }}
            className="bg-emerald-800 hover:bg-emerald-900 text-white"
          >
            <QrCode className="w-4 h-4 mr-1.5" />
            Payment QR & Coordinates
          </Button>
        </div>
      </div>

      {/* Filter Badges, Search & Branch Scope */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-gray-100 p-1 rounded-lg border border-gray-200 text-xs w-full sm:w-fit">
          {[
            { label: 'All Payments', value: '' },
            { label: 'Pending Verification', value: 'PENDING' },
            { label: 'Verified', value: 'VERIFIED' },
            { label: 'Rejected', value: 'REJECTED' },
          ].map((f) => (
            <button
              key={f.value}
              onClick={() => {
                setStatusFilter(f.value);
                setPage(1);
              }}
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

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search Payment Ref, Student ID or UTR..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-gray-300 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
            />
          </div>
          {isSuperOrGlobalAdmin && branches.length > 0 && (
            <select
              value={branchFilter}
              onChange={(e) => {
                setBranchFilter(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-gray-300 text-xs bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            >
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={String(b.id)}>
                  {b.name} ({b.branchCode})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Mobile Payment Verification Cards + Desktop Table */}
      <Card className="p-0 border-gray-200 bg-white overflow-hidden">
        {payments.length === 0 ? (
          <div className="md:hidden px-5 py-8 text-center text-xs text-gray-500">
            No payment submissions found matching filter.
          </div>
        ) : (
          <div className="md:hidden divide-y divide-gray-100 admin-touch-row">
            {payments.map((p) => (
              <div key={p.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-xs text-emerald-800 block">{p.paymentReference}</span>
                    <p className="font-bold text-sm text-gray-900 truncate">{p.student?.fullName}</p>
                    <p className="text-[11px] text-gray-500 font-mono">{p.student?.studentId}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="font-black text-base text-gray-900">₹{p.amount}</p>
                    <Badge variant={p.status} size="sm">{p.status}</Badge>
                  </div>
                </div>

                <div className="bg-gray-50 rounded-lg p-2.5 border border-gray-100 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-emerald-800 truncate">
                      {p.plan?.name || (p.course ? `Course: ${p.course.name}` : 'Fee Payment')}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border flex-shrink-0 ${
                        p.recipientScope === 'BRANCH'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-blue-50 text-blue-800 border-blue-200'
                      }`}
                    >
                      {p.recipientScope === 'BRANCH' ? 'BRANCH UPI' : 'GLOBAL UPI'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-gray-600">
                    <span>{p.paymentMethod} • UTR: <strong className="font-mono">{p.transactionId || 'N/A'}</strong></span>
                    {p.student?.branch && <span className="font-semibold text-purple-800">{p.student.branch.name}</span>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {(p.proofFile || p.paymentProofUrl) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setPreviewProof(resolveBackendAssetUrl(p.proofFile || p.paymentProofUrl))}
                      className="text-gray-700"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" /> Proof
                    </Button>
                  )}
                  {p.status === 'VERIFIED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleOpenSignedReceipt(p.id)}
                      className="border-emerald-300 text-emerald-800"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 mr-1" /> Receipt
                    </Button>
                  )}
                  {p.status === 'PENDING' && (
                    <>
                      <Button
                        size="sm"
                        variant="success"
                        onClick={() => setActionModal({ open: true, type: 'VERIFY', payment: p })}
                        className="flex-1 justify-center"
                      >
                        <CheckCircle className="w-3.5 h-3.5 mr-1" /> Verify
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => setActionModal({ open: true, type: 'REJECT', payment: p })}
                        className="flex-1 justify-center"
                      >
                        <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="hidden md:block overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-xs">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Payment Ref
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Student Name & ID
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Plan & Amount
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Payment Method & UTR
                </th>
                <th className="px-5 py-3 text-left font-bold text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-5 py-3 text-right font-bold text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-100">
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                    No payment submissions found matching filter.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-5 py-3.5 whitespace-nowrap font-mono font-bold text-emerald-800">
                      {p.paymentReference}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-bold text-gray-900">{p.student?.fullName}</p>
                      <p className="text-[11px] text-gray-400 font-mono">{p.student?.studentId}</p>
                      {p.student?.branch && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                          {p.student.branch.name}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-bold text-gray-900">₹{p.amount}</p>
                      <p className="text-[11px] text-emerald-700 font-medium">
                        {p.plan?.name || (p.course ? `Course: ${p.course.name}` : 'Fee Payment')}
                      </p>
                      {p.couponCode && (
                        <p className="text-[10px] font-mono text-purple-700 bg-purple-50 border border-purple-200 px-1.5 py-0.5 rounded inline-block mt-0.5">
                          Coupon: {p.couponCode} (-₹{p.discountAmount || 0})
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-gray-800">{p.paymentMethod}</p>
                      <p className="text-[11px] font-mono text-gray-500">{p.transactionId || 'N/A'}</p>
                      <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${
                            p.recipientScope === 'BRANCH'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-blue-50 text-blue-800 border-blue-200'
                          }`}
                        >
                          {p.recipientScope === 'BRANCH' ? 'BRANCH UPI' : 'GLOBAL UPI'}
                        </span>
                        {p.recipientUpiId && (
                          <span className="text-[10px] font-mono text-gray-500">{p.recipientUpiId}</span>
                        )}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <Badge variant={p.status} size="sm">
                        {p.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-right space-x-1.5">
                      {(p.proofFile || p.paymentProofUrl) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setPreviewProof(resolveBackendAssetUrl(p.proofFile || p.paymentProofUrl))}
                          className="text-gray-600 hover:bg-gray-50"
                        >
                          <Eye className="w-3.5 h-3.5 mr-1" />
                          Proof
                        </Button>
                      )}

                      {p.status === 'VERIFIED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleOpenSignedReceipt(p.id)}
                          className="border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 mr-1" />
                          Verified Receipt
                        </Button>
                      )}

                      {p.status === 'PENDING' && (
                        <>
                          <Button
                            size="sm"
                            variant="success"
                            onClick={() => setActionModal({ open: true, type: 'VERIFY', payment: p })}
                          >
                            <CheckCircle className="w-3.5 h-3.5 mr-1" />
                            Verify
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setActionModal({ open: true, type: 'REJECT', payment: p })}
                          >
                            <XCircle className="w-3.5 h-3.5 mr-1" />
                            Reject
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {meta.total > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 px-5 py-3 bg-gray-50/80 border-t border-gray-200 text-xs">
            <span className="text-gray-600">
              Showing page <strong className="text-gray-900">{meta.page}</strong> of{' '}
              <strong className="text-gray-900">{meta.totalPages}</strong> ({meta.total.toLocaleString()} total submissions)
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={meta.page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="w-3.5 h-3.5 mr-1" />
                Prev
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={meta.page >= meta.totalPages || loading}
                onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
              >
                Next
                <ChevronRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Payment QR Code & Coordinates Configuration Modal */}
      {showQrModal && (
        <Modal
          isOpen={showQrModal}
          onClose={() => setShowQrModal(false)}
          title="Payment QR Code & Banking Configuration"
          maxWidth="max-w-3xl"
        >
          <div className="space-y-6 text-xs">
            {settingsNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl font-medium flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>{settingsNotice}</span>
              </div>
            )}

            {/* QR Code Visibility Toggle Card */}
            <div className="p-4 bg-gradient-to-r from-emerald-950 to-gray-900 text-white rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block mb-1">
                  Payment QR Code Visibility Control
                </span>
                <h3 className="text-base font-extrabold text-white">
                  {qrSettings.payment_qr_code_enabled === 'true'
                    ? 'QR Code is Currently SHOWN on Student Payment Page'
                    : 'QR Code is Currently HIDDEN on Student Payment Page'}
                </h3>
                <p className="text-xs text-gray-300 mt-1 max-w-md">
                  {qrSettings.payment_qr_code_enabled === 'true'
                    ? 'Students will see the official QR image to scan and pay directly via any UPI app.'
                    : 'The QR image is hidden. Students are automatically directed to use alternative bank transfer / UPI coordinates.'}
                </p>
              </div>

              <div className="flex-shrink-0">
                <button
                  type="button"
                  onClick={toggleQrVisibility}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm ${
                    qrSettings.payment_qr_code_enabled === 'true'
                      ? 'bg-emerald-500 hover:bg-emerald-400 text-gray-950 font-extrabold'
                      : 'bg-amber-500 hover:bg-amber-400 text-gray-950 font-extrabold'
                  }`}
                >
                  {qrSettings.payment_qr_code_enabled === 'true' ? (
                    <>
                      <Eye className="w-4 h-4" />
                      <span>Shown (Click to Hide)</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-4 h-4" />
                      <span>Hidden (Click to Show)</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Dynamic UPI QR Mode Toggle Card */}
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1 mb-1">
                  <QrCode className="w-3.5 h-3.5" />
                  Dynamic vs Static QR Mode
                </span>
                <h3 className="text-sm font-extrabold text-gray-900">
                  {qrSettings.payment_dynamic_qr_enabled === 'true'
                    ? 'Dynamic UPI QR is ON (Auto-Fills Exact Amount)'
                    : 'Dynamic UPI QR is OFF (Uses Static Uploaded QR)'}
                </h3>
                <p className="text-xs text-gray-600 mt-1 max-w-md">
                  {qrSettings.payment_dynamic_qr_enabled === 'true'
                    ? 'Automatically generates a scannable UPI QR from your Official UPI ID with the exact course & subscription amount pre-filled.'
                    : 'Uses the static QR code image uploaded below. Turn Dynamic QR ON anytime to auto-fill exact amounts.'}
                </p>
              </div>

              <div className="flex-shrink-0">
                <button
                  type="button"
                  onClick={toggleDynamicQr}
                  className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all shadow-sm ${
                    qrSettings.payment_dynamic_qr_enabled === 'true'
                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                      : 'bg-gray-800 hover:bg-gray-900 text-white'
                  }`}
                >
                  <QrCode className="w-4 h-4" />
                  <span>
                    {qrSettings.payment_dynamic_qr_enabled === 'true'
                      ? 'Dynamic ON (Switch to Static)'
                      : 'Static Mode (Turn Dynamic ON)'}
                  </span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Left Column: Dynamic / Static QR Code Preview & Static Upload */}
              <div className="md:col-span-5 space-y-4 bg-gray-50 p-4 rounded-xl border border-gray-200 text-center">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-gray-800 text-left flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-emerald-700" />
                    <span>
                      {qrSettings.payment_dynamic_qr_enabled === 'true'
                        ? 'Live Dynamic QR Preview'
                        : 'Static Uploaded QR'}
                    </span>
                  </h4>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    qrSettings.payment_dynamic_qr_enabled === 'true'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-gray-200 text-gray-700'
                  }`}>
                    {qrSettings.payment_dynamic_qr_enabled === 'true' ? 'Dynamic' : 'Static'}
                  </span>
                </div>

                <div className="mx-auto w-44 h-44 border-2 border-dashed border-gray-300 rounded-xl bg-white p-2 flex items-center justify-center overflow-hidden shadow-inner">
                  {qrSettings.payment_dynamic_qr_enabled === 'true' && qrSettings.payment_upi_id ? (
                    <UpiQrCode
                      upiId={qrSettings.payment_upi_id}
                      payeeName={qrSettings.payment_account_name}
                      amount={previewAmount}
                      note="Preview Payment"
                      size={168}
                    />
                  ) : qrSettings.payment_qr_code_url ? (
                    <img
                      src={resolveBackendAssetUrl(qrSettings.payment_qr_code_url)}
                      alt="Payment QR Code"
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <div className="text-gray-400 text-center p-3">
                      <QrCode className="w-10 h-10 mx-auto mb-1 opacity-40" />
                      <p className="text-[11px]">No static QR uploaded yet</p>
                    </div>
                  )}
                </div>

                {qrSettings.payment_dynamic_qr_enabled === 'true' && (
                  <div className="text-left bg-white p-2.5 rounded-lg border border-emerald-200 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[10px] font-bold text-gray-600 uppercase">
                        Sample Preview Amount (₹)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={previewAmount}
                        onChange={(e) => setPreviewAmount(e.target.value)}
                        className="w-24 px-2 py-1 border border-gray-300 rounded text-xs font-mono font-bold text-right"
                      />
                    </div>
                    <p className="text-[10px] text-emerald-700 font-medium break-all font-mono">
                      {buildUpiPaymentUri({
                        upiId: qrSettings.payment_upi_id,
                        payeeName: qrSettings.payment_account_name,
                        amount: previewAmount,
                        note: 'Fee Payment',
                      })}
                    </p>
                  </div>
                )}

                <div className="space-y-2 text-left pt-2 border-t border-gray-200">
                  <label className="block text-[11px] font-bold text-gray-700">
                    Upload Static Fallback QR Image:
                  </label>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    onChange={(e) => setSelectedQrFile(e.target.files?.[0] || null)}
                    className="block w-full text-[11px] text-gray-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 border border-gray-300 rounded-lg p-1 bg-white"
                  />
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    variant="outline"
                    loading={uploadingQr}
                    onClick={handleUploadQrImage}
                    disabled={!selectedQrFile}
                  >
                    <Upload className="w-3.5 h-3.5 mr-1" />
                    Upload Static QR Image
                  </Button>
                </div>
              </div>

              {/* Right Column: Alternative Bank & UPI Coordinates */}
              <div className="md:col-span-7 space-y-3">
                <h4 className="font-bold text-gray-800 flex items-center gap-1.5">
                  <Building className="w-4 h-4 text-emerald-700" />
                  <span>Alternative Banking & UPI Coordinates (Always Available / Fallback)</span>
                </h4>

                <Input
                  label="Official UPI ID"
                  value={qrSettings.payment_upi_id}
                  onChange={(e) => setQrSettings({ ...qrSettings, payment_upi_id: e.target.value })}
                  placeholder="e.g. learnstudycenter@icici"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    label="Account Holder Name"
                    value={qrSettings.payment_account_name}
                    onChange={(e) => setQrSettings({ ...qrSettings, payment_account_name: e.target.value })}
                    placeholder="Learn Study Center"
                  />
                  <Input
                    label="Bank Name"
                    value={qrSettings.payment_bank_name}
                    onChange={(e) => setQrSettings({ ...qrSettings, payment_bank_name: e.target.value })}
                    placeholder="HDFC Bank"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <Input
                    label="Bank Branch"
                    value={qrSettings.payment_branch}
                    onChange={(e) => setQrSettings({ ...qrSettings, payment_branch: e.target.value })}
                    placeholder="College Street Branch"
                  />
                  <Input
                    label="Account Number"
                    value={qrSettings.payment_account_number}
                    onChange={(e) => setQrSettings({ ...qrSettings, payment_account_number: e.target.value })}
                    placeholder="50200012345678"
                  />
                </div>

                <Input
                  label="IFSC Code"
                  value={qrSettings.payment_ifsc_code}
                  onChange={(e) => setQrSettings({ ...qrSettings, payment_ifsc_code: e.target.value })}
                  placeholder="HDFC0001234"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-gray-100">
              <span className="text-[11px] text-gray-500">
                Visibility: <strong>{qrSettings.payment_qr_code_enabled === 'true' ? 'SHOWN' : 'HIDDEN'}</strong>
                {' • '}
                Mode: <strong>{qrSettings.payment_dynamic_qr_enabled === 'true' ? 'DYNAMIC UPI QR' : 'STATIC QR'}</strong>
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowQrModal(false)}>
                  Close
                </Button>
                <Button size="sm" loading={savingSettings} onClick={handleSaveSettings}>
                  <Save className="w-4 h-4 mr-1.5" />
                  Save Payment Configuration
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Proof Preview Modal */}
      {previewProof && (
        <Modal
          isOpen={!!previewProof}
          onClose={() => setPreviewProof(null)}
          title="Payment Proof Document / Screenshot"
          maxWidth="max-w-2xl"
        >
          <div className="p-2 bg-gray-50 rounded-xl flex items-center justify-center">
            {previewProof.endsWith('.pdf') ? (
              <iframe src={previewProof} className="w-full h-96 rounded-lg" />
            ) : (
              <img
                src={previewProof}
                alt="Payment proof"
                className="max-h-[70vh] object-contain rounded-lg shadow-sm"
              />
            )}
          </div>
        </Modal>
      )}

      {/* Verification / Rejection Action Modal */}
      {actionModal.open && (
        <Modal
          isOpen={actionModal.open}
          onClose={() => setActionModal({ open: false, type: '', payment: null })}
          title={`Confirm ${actionModal.type === 'VERIFY' ? 'Payment Verification & Subscription' : 'Rejection'}`}
        >
          <div className="space-y-4 text-xs">
            <p className="text-gray-700">
              Are you sure you want to <strong>{actionModal.type}</strong> payment{' '}
              <span className="font-mono font-bold text-emerald-800">{actionModal.payment?.paymentReference}</span> of{' '}
              <strong>₹{actionModal.payment?.amount}</strong>?
            </p>

            {actionModal.type === 'VERIFY' ? (
              <div className="p-3.5 bg-emerald-50 rounded-xl border border-emerald-100 text-emerald-900 space-y-1">
                <p className="font-bold">Automatic Activation:</p>
                <p>
                  {actionModal.payment?.course
                    ? `Approving this payment will activate enrollment in "${actionModal.payment.course.name}" for student ${actionModal.payment?.student?.fullName}.`
                    : `Approving this payment will automatically activate the ${actionModal.payment?.plan?.name || 'selected plan'} for student ${actionModal.payment?.student?.fullName} for the designated duration.`}
                </p>
              </div>
            ) : (
              <div>
                <label className="block text-gray-700 font-bold mb-1">Reason for Rejection:</label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explain why payment could not be verified (e.g. UTR mismatch)..."
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActionModal({ open: false, type: '', payment: null })}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant={actionModal.type === 'VERIFY' ? 'success' : 'danger'}
                loading={processing}
                onClick={handleAction}
              >
                Confirm {actionModal.type}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Signed Official Payment Receipt Modal */}
      {receiptModal.open && (
        <Modal
          isOpen={receiptModal.open}
          onClose={() => setReceiptModal({ open: false, loading: false, data: null })}
          title="Official Verified Payment Receipt"
          maxWidth="max-w-lg"
        >
          {receiptModal.loading ? (
            <div className="py-10 text-center text-xs text-gray-500">Generating signed receipt...</div>
          ) : receiptModal.data?.payment ? (
            <div className="space-y-4 text-xs">
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    Cryptographically Verified Receipt
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-700 text-white font-mono text-[10px] font-bold">
                    {receiptModal.data.verificationCode}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800">
                  Reference: <strong className="font-mono">{receiptModal.data.payment.paymentReference}</strong>
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl border border-gray-200 bg-white">
                <div>
                  <span className="text-[10px] uppercase text-gray-400 font-bold block">Student</span>
                  <span className="font-bold text-gray-900">{receiptModal.data.payment.student?.fullName}</span>
                  <span className="block font-mono text-[11px] text-gray-500">{receiptModal.data.payment.student?.studentId}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-gray-400 font-bold block">Amount Paid</span>
                  <span className="text-base font-extrabold text-emerald-800">₹{receiptModal.data.payment.amount}</span>
                  <span className="block text-[11px] text-gray-500">{receiptModal.data.payment.paymentMethod}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-gray-400 font-bold block">UTR / Reference</span>
                  <span className="font-mono font-bold text-gray-800">{receiptModal.data.payment.transactionId || 'DIRECT'}</span>
                </div>
                <div>
                  <span className="text-[10px] uppercase text-gray-400 font-bold block">Verified Timestamp</span>
                  <span className="font-medium text-gray-800">
                    {receiptModal.data.verifiedAt ? new Date(receiptModal.data.verifiedAt).toLocaleString() : 'N/A'}
                  </span>
                </div>
              </div>

              <div className="p-2.5 rounded-lg bg-gray-50 border border-gray-200">
                <span className="text-[10px] font-bold uppercase text-gray-500 block mb-1">HMAC-SHA256 Digest</span>
                <code className="block text-[10px] font-mono text-gray-700 break-all">
                  {receiptModal.data.verificationDigest}
                </code>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setReceiptModal({ open: false, loading: false, data: null })}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => typeof window !== 'undefined' && window.print()}
                  className="bg-emerald-700 hover:bg-emerald-800 text-white"
                >
                  <Printer className="w-3.5 h-3.5 mr-1.5" />
                  Print Receipt
                </Button>
              </div>
            </div>
          ) : null}
        </Modal>
      )}
    </div>
  );
}
