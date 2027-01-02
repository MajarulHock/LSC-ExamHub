// ============================================================
// LSC ExamHub - Student Subscription & Manual Payment Portal
// Full Lifecycle: Course-Only Upgrades, Expiration Renewals,
// and Temporary Subscription ID generation with verification tracking
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import api, { resolveBackendAssetUrl } from '../../../lib/api';
import UpiQrCode from '../../../components/ui/UpiQrCode';
import UpiPayButton from '../../../components/ui/UpiPayButton';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import ConfirmModal from '../../../components/ui/ConfirmModal';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import { formatPriceOptionText } from '../../../lib/pricing';
import { compressDocumentFile, formatBytesCompact } from '../../../lib/imageCompressor';
import {
  CreditCard,
  CheckCircle,
  Clock,
  Upload,
  AlertCircle,
  FileCheck,
  ShieldAlert,
  QrCode,
  Copy,
  Check,
  Building,
  EyeOff,
  Lock,
  RefreshCw,
  BookOpen,
} from 'lucide-react';

export default function StudentSubscriptionPage() {
  const [subscription, setSubscription] = useState(null);
  const [plans, setPlans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [successInfo, setSuccessInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [copiedTempId, setCopiedTempId] = useState(false);
  const [showBankDetailsOverride, setShowBankDetailsOverride] = useState(false);
  const [proofMeta, setProofMeta] = useState(null);
  const [cancelSubTarget, setCancelSubTarget] = useState(null);
  const [cancellingSub, setCancellingSub] = useState(false);

  const [paymentSettings, setPaymentSettings] = useState({
    payment_qr_code_url: '',
    payment_qr_code_enabled: 'true',
    payment_dynamic_qr_enabled: 'true',
    payment_upi_id: '',
    payment_account_name: '',
    payment_bank_name: '',
    payment_branch: '',
    payment_account_number: '',
    payment_ifsc_code: '',
  });

  const [paymentForm, setPaymentForm] = useState({
    planId: '',
    amount: '0',
    paymentMethod: 'UPI / Google Pay',
    transactionId: '',
    paymentProof: null,
  });

  const loadData = async () => {
    try {
      const [subRes, plansRes, paymentsRes, settingsRes] = await Promise.all([
        api.get('/subscriptions/my-subscription', {}, { bypassCache: true }).catch(() => ({ data: {} })),
        api.get('/subscriptions/plans', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/subscriptions/payments/my', {}, { bypassCache: true }).catch(() => ({ data: [] })),
        api.get('/settings', {}, { bypassCache: true }).catch(() => ({ data: {} })),
      ]);

      if (subRes.data) setSubscription(subRes.data);
      const fetchedPlans = plansRes.data || [];
      setPlans(fetchedPlans);
      if (paymentsRes.data) setPayments(paymentsRes.data);

      if (settingsRes.data) {
        const s = settingsRes.data;
        setPaymentSettings((prev) => ({
          ...prev,
          payment_qr_code_url: s.payment_qr_code_url || prev.payment_qr_code_url,
          payment_qr_code_enabled:
            s.payment_qr_code_enabled !== undefined ? String(s.payment_qr_code_enabled) : 'true',
          payment_dynamic_qr_enabled:
            s.payment_dynamic_qr_enabled !== undefined ? String(s.payment_dynamic_qr_enabled) : 'true',
          payment_upi_id: s.payment_upi_id || s.upi_id || prev.payment_upi_id,
          payment_account_name: s.payment_account_name || s.upi_account_name || prev.payment_account_name,
          payment_bank_name: s.payment_bank_name || prev.payment_bank_name,
          payment_branch: s.payment_branch || prev.payment_branch,
          payment_account_number: s.payment_account_number || prev.payment_account_number,
          payment_ifsc_code: s.payment_ifsc_code || prev.payment_ifsc_code,
        }));
      }

      // Auto-select plan from URL query param if present
      if (typeof window !== 'undefined' && fetchedPlans.length > 0) {
        const urlParams = new URLSearchParams(window.location.search);
        const requestedPlanId = urlParams.get('planId');
        if (requestedPlanId) {
          const foundPlan = fetchedPlans.find((p) => String(p.id) === String(requestedPlanId));
          if (foundPlan) {
            setPaymentForm((prev) => ({
              ...prev,
              planId: String(foundPlan.id),
              amount: String(foundPlan.price),
            }));
          }
        } else if (!fetchedPlans.some((p) => String(p.id) === paymentForm.planId)) {
          setPaymentForm((prev) => ({
            ...prev,
            planId: String(fetchedPlans[0].id),
            amount: String(fetchedPlans[0].price),
          }));
        }
      }
    } catch (err) {
      console.error('Failed to load subscription data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handlePlanSelect = (pId) => {
    const selected = plans.find((p) => String(p.id) === String(pId));
    setPaymentForm({
      ...paymentForm,
      planId: String(pId),
      amount: selected ? String(selected.price) : paymentForm.amount,
    });
  };

  const handleCopy = (text, key) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2500);
  };

  const copyTempId = (id) => {
    if (!id) return;
    navigator.clipboard.writeText(id);
    setCopiedTempId(true);
    setTimeout(() => setCopiedTempId(false), 3000);
  };

  const handlePaymentSubmit = async (e) => {
    e.preventDefault();
    setSuccessInfo(null);
    setErrorMsg('');

    if (Number(paymentForm.amount) > 0 && !paymentForm.paymentProof) {
      setErrorMsg('Please upload your payment receipt / screenshot image (auto-compressed ≤ 200 KB).');
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      formData.append('planId', paymentForm.planId);
      formData.append('amount', paymentForm.amount);
      formData.append('paymentMethod', paymentForm.paymentMethod);
      formData.append('transactionId', paymentForm.transactionId);
      if (paymentForm.paymentProof) {
        formData.append('paymentProof', paymentForm.paymentProof);
      }

      const res = await api.post('/subscriptions/payments', formData);
      if (res.success && res.data) {
        setSuccessInfo(res.data);
        setPaymentForm({
          ...paymentForm,
          transactionId: '',
          paymentProof: null,
        });
        setProofMeta(null);
        // Refresh subscription and payment status
        await loadData();
      }
    } catch (err) {
      setErrorMsg(err.message || 'Payment submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelSub = async () => {
    if (!cancelSubTarget?.id) return;
    setCancellingSub(true);
    setErrorMsg('');
    try {
      const res = await api.post(`/subscriptions/${cancelSubTarget.id}/cancel`);
      if (res?.success) {
        setCancelSubTarget(null);
        setSuccessInfo(null);
        await loadData();
      }
    } catch (err) {
      setErrorMsg(err?.message || 'Unable to cancel subscription.');
    } finally {
      setCancellingSub(false);
    }
  };

  const canAccessExams = subscription?.canAccessExams;
  const isPending = subscription?.isPending;
  const isExpired = subscription?.isExpired;
  const isCourseOnly = subscription?.isCourseOnly;
  const activeSub = subscription?.subscription;
  const queuedSubscriptions = subscription?.queuedSubscriptions || [];
  const selectedPlanObj = plans.find((p) => String(p.id) === String(paymentForm.planId)) || null;
  const activePaymentSettings = React.useMemo(() => {
    const resolved = selectedPlanObj?.resolvedPayment;
    if (resolved?.isBranchPaymentAccount && resolved?.payment_upi_id) {
      return {
        isBranchAccount: true,
        scopeLabel: `${resolved.branchName || 'Branch'} UPI`,
        payment_qr_code_url: resolved.payment_qr_code_url || '',
        payment_qr_code_enabled: resolved.payment_qr_code_enabled || 'true',
        payment_dynamic_qr_enabled: resolved.payment_dynamic_qr_enabled || 'true',
        payment_upi_id: resolved.payment_upi_id,
        payment_account_name: resolved.payment_account_name || resolved.branchName || paymentSettings.payment_account_name,
        payment_bank_name: resolved.payment_bank_name || '',
        payment_branch: resolved.payment_branch || '',
        payment_account_number: resolved.payment_account_number || '',
        payment_ifsc_code: resolved.payment_ifsc_code || '',
      };
    }
    return {
      isBranchAccount: false,
      scopeLabel: 'Global Institute UPI',
      ...paymentSettings,
    };
  }, [selectedPlanObj, paymentSettings]);

  const numericPayableAmount = Number(paymentForm.amount) || 0;
  const isQrVisibilityOn = activePaymentSettings.payment_qr_code_enabled !== 'false';
  const isDynamicQrEnabled =
    isQrVisibilityOn &&
    activePaymentSettings.payment_dynamic_qr_enabled === 'true' &&
    Boolean(activePaymentSettings.payment_upi_id) &&
    numericPayableAmount > 0;
  const isStaticQrEnabled =
    isQrVisibilityOn && !isDynamicQrEnabled && Boolean(activePaymentSettings.payment_qr_code_url);
  const isQrEnabled = isDynamicQrEnabled || isStaticQrEnabled;

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Subscription & Payment Verification</h1>
        <p className="text-xs text-gray-500 mt-0.5">
          Manage your examination access tier, renew expired memberships, or upgrade from course materials to online testing
        </p>
      </div>

      {/* Success Notification with Temporary Subscription ID */}
      {successInfo && (
        <Card className="p-6 bg-emerald-50 border-emerald-300 shadow-sm animate-fade-in space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle className="w-6 h-6 text-emerald-700 flex-shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h3 className="text-base font-bold text-emerald-950">
                Fee Payment Submitted Successfully!
              </h3>
              <p className="text-xs text-emerald-800 leading-relaxed">
                Your payment reference has been recorded. Our administrative team will verify your transaction shortly to activate your online examination access.
              </p>
            </div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                Temporary Subscription ID
              </span>
              <span className="text-lg font-mono font-extrabold text-emerald-950">
                {successInfo.tempSubscriptionId || 'SUB-TEMP-2026-PENDING'}
              </span>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Plan: <strong>{successInfo.planName}</strong> | Ref: {successInfo.paymentReference}
              </p>
            </div>
            <button
              onClick={() => copyTempId(successInfo.tempSubscriptionId)}
              className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-semibold hover:bg-emerald-200 transition-colors flex items-center gap-1.5 self-start sm:self-auto"
            >
              {copiedTempId ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              <span>{copiedTempId ? 'Copied' : 'Copy Temp ID'}</span>
            </button>
          </div>
        </Card>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {errorMsg}
        </div>
      )}

      {/* Dynamic Membership Status Banner */}
      <div
        className={`text-white rounded-2xl p-6 sm:p-8 shadow-card flex flex-col md:flex-row items-start md:items-center justify-between gap-6 ${
          canAccessExams
            ? 'bg-gradient-to-r from-emerald-900 via-emerald-800 to-gray-900'
            : isPending
            ? 'bg-gradient-to-r from-amber-900 via-amber-800 to-slate-900'
            : isExpired
            ? 'bg-gradient-to-r from-red-900 via-red-800 to-slate-900'
            : 'bg-gradient-to-r from-blue-900 via-indigo-900 to-slate-900'
        }`}
      >
        <div className="space-y-2.5">
          <Badge
            variant={canAccessExams ? 'glassSuccess' : isPending ? 'glassWarning' : isExpired ? 'glassDanger' : 'glassInfo'}
            size="sm"
          >
            {canAccessExams
              ? 'ACTIVE EXAMINATION MEMBERSHIP'
              : isPending
              ? 'PAYMENT PENDING VERIFICATION'
              : isExpired
              ? 'EXAMINATION ACCESS EXPIRED'
              : 'COURSE STUDY MATERIALS ONLY'}
          </Badge>

          <h2 className="text-2xl font-extrabold tracking-tight">
            {canAccessExams
              ? activeSub?.plan?.name || 'Standard Pro Plan'
              : isPending
              ? `Verification Pending (${subscription?.subscription?.plan?.name || 'Selected Plan'})`
              : isExpired
              ? 'Subscription Expired — Renewal Required'
              : 'Course Materials Only (Self-Paced)'}
          </h2>

          <p className="text-xs text-white/80 max-w-lg leading-relaxed">
            {canAccessExams
              ? 'Full access to curriculum modules, downloadable notes, server-timed examinations, and OMR results.'
              : isPending
              ? 'Your payment proof has been submitted. Administrative staff are verifying the transaction. Course notes are accessible immediately.'
              : isExpired
              ? 'Your exam subscription term has elapsed. You retain permanent access to course notes. Renew below to resume online test attempts.'
              : 'You have full access to all course syllabus lecture notes and reference files. Online examinations remain locked until upgraded.'}
          </p>

          <div className="text-xs text-white/90 pt-1 flex flex-wrap items-center gap-3">
            {canAccessExams && (
              <span>
                Valid until: <strong>{activeSub?.endDate ? new Date(activeSub.endDate).toLocaleDateString() : 'Active'}</strong>
              </span>
            )}
            {isPending && subscription?.tempSubscriptionId && (
              <span className="bg-black/30 px-2.5 py-1 rounded-lg border border-amber-300/40 flex items-center gap-2">
                <span>Temp Sub ID: <strong className="font-mono text-amber-200">{subscription.tempSubscriptionId}</strong></span>
                <button onClick={() => copyTempId(subscription.tempSubscriptionId)} title="Copy ID">
                  {copiedTempId ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5 text-amber-200" />}
                </button>
              </span>
            )}
            {isExpired && (
              <span className="text-red-200 font-semibold">
                Expired on: {activeSub?.endDate ? new Date(activeSub.endDate).toLocaleDateString() : 'Previous Term'}
              </span>
            )}
          </div>
        </div>

        {/* Access Metric Box */}
        <div className="p-5 bg-white/10 backdrop-blur rounded-xl border border-white/25 text-center min-w-[220px] w-full md:w-auto space-y-2">
          <span className="text-[11px] text-white/85 font-bold uppercase tracking-wider block">
            {canAccessExams ? 'Days Remaining' : isPending ? 'Review Status' : isExpired ? 'Status' : 'Exams Access'}
          </span>
          <span className="text-3xl font-extrabold text-white block leading-tight">
            {canAccessExams
              ? subscription?.daysRemaining || 0
              : isPending
              ? 'Pending'
              : isExpired
              ? 'Expired'
              : 'Locked'}
          </span>
          {canAccessExams ? (
            <>
              <span className="text-xs text-emerald-200 font-medium block">Days of Active Access</span>
              {activeSub?.id && (
                <button
                  type="button"
                  onClick={() => setCancelSubTarget(activeSub)}
                  className="mt-1 inline-flex items-center justify-center w-full px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-700 text-white text-[11px] font-bold transition-colors"
                >
                  Cancel Subscription
                </button>
              )}
            </>
          ) : isPending ? (
            <>
              <span className="text-xs text-amber-200 font-medium block">Verification in progress</span>
              {activeSub?.id && (
                <button
                  type="button"
                  onClick={() => setCancelSubTarget(activeSub)}
                  className="mt-1 inline-flex items-center justify-center w-full px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-700 text-white text-[11px] font-bold transition-colors"
                >
                  Cancel Pending Subscription
                </button>
              )}
            </>
          ) : (
            <a
              href="#payment-submission-card"
              className="mt-1 inline-flex items-center justify-center gap-1.5 w-full px-3.5 py-2 rounded-lg bg-white text-slate-900 hover:bg-blue-50 text-xs font-bold shadow-sm transition-colors"
            >
              {isExpired ? 'Renew Subscription Below' : 'Upgrade Plan Below'}
            </a>
          )}
        </div>
      </div>

      {queuedSubscriptions.length > 0 && (
        <Card className="p-4 bg-amber-50 border-amber-200 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900 uppercase tracking-wider">
            <Clock className="w-4 h-4 text-amber-700" />
            <span>Queued Upcoming Subscription Plan(s)</span>
          </div>
          <p className="text-xs text-amber-800">
            The following subscription plan(s) will activate automatically as soon as your current running subscription ends:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
            {queuedSubscriptions.map((q) => (
              <div key={q.id} className="p-3 bg-white rounded-xl border border-amber-200 text-xs flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-gray-900 block">{q.plan?.name || `Plan #${q.planId}`}</span>
                  <span className="text-[11px] text-gray-500">
                    Activates: {new Date(q.startDate).toLocaleDateString()} &rarr; Ends: {new Date(q.endDate).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge variant="warning" size="sm">QUEUED</Badge>
                  <button
                    type="button"
                    onClick={() => setCancelSubTarget(q)}
                    className="px-2 py-1 rounded border border-red-200 text-red-700 hover:bg-red-50 text-[11px] font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Manual Payment Submission Form */}
        <div id="payment-submission-card" className="lg:col-span-7 space-y-6 scroll-mt-6">
          <Card className="bg-white border-gray-200 p-6 sm:p-8">
            <h3 className="text-base font-bold text-gray-900 mb-1 flex items-center gap-2">
              <CreditCard className="w-5 h-5 text-emerald-700" />
              <span>
                {isExpired
                  ? 'Renew Examination Subscription'
                  : isCourseOnly
                  ? 'Upgrade to Online Examination Plan'
                  : 'Submit Subscription Fee Payment'}
              </span>
            </h3>
            <p className="text-xs text-gray-500 mb-6">
              Transfer your fee using the QR code or bank account details on the right, then submit your transaction reference below.
            </p>

            <form onSubmit={handlePaymentSubmit} className="space-y-5">
              {plans.length === 0 ? (
                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-600 text-center">
                  No subscription plans are currently available for online exam activation.
                </div>
              ) : (
              <>
              <Select
                label="Subscription Plan"
                required
                value={paymentForm.planId}
                onChange={(e) => handlePlanSelect(e.target.value)}
                options={plans.map((p) => ({
                  value: String(p.id),
                  label: `${p.name} [${p.scope === 'BRANCH' ? (p.branch?.name || 'Branch Plan') : 'Global Plan'}] (${formatPriceOptionText(p)} / ${p.durationDays} Days)`,
                }))}
              />

              {selectedPlanObj && (
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-gray-900">{selectedPlanObj.name}</span>
                      <Badge variant={selectedPlanObj.scope === 'BRANCH' ? 'purple' : 'info'} size="sm">
                        {selectedPlanObj.scope === 'BRANCH' ? 'Branch Plan' : 'Global Plan'}
                      </Badge>
                    </div>
                    <span className="text-[11px] text-gray-500 block mt-0.5">
                      {selectedPlanObj.durationDays} Days • Up to {selectedPlanObj.maxExams} exams
                    </span>
                  </div>
                  <PriceDisplay
                    item={selectedPlanObj}
                    suffix="/ term"
                    size="md"
                    align="right"
                    priceClassName="text-emerald-800"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Amount Paid (INR)"
                  required
                  type="number"
                  value={paymentForm.amount}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                />
                <Select
                  label="Payment Method"
                  required
                  value={paymentForm.paymentMethod}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                  options={[
                    { value: 'UPI / Google Pay', label: 'UPI / Google Pay' },
                    { value: 'PhonePe / Paytm', label: 'PhonePe / Paytm' },
                    { value: 'Bank Transfer (IMPS / NEFT)', label: 'Bank Transfer (IMPS / NEFT)' },
                    { value: 'Cash at Campus Counter', label: 'Cash at Campus Counter' },
                  ]}
                />
              </div>

              <Input
                label="UPI Ref / Bank Transaction ID / UTR"
                required
                placeholder="e.g. 12-digit UPI reference or bank transaction ID"
                value={paymentForm.transactionId}
                onChange={(e) => setPaymentForm({ ...paymentForm, transactionId: e.target.value })}
                helperText="Enter the official UTR / Ref No from your payment confirmation screen."
              />

              <div>
                <label htmlFor="sub-payment-proof" className="block text-sm font-medium text-gray-700 mb-1.5">
                  Upload Payment Screenshot / Receipt Image <span className="text-red-500">*</span> (Mandatory — Auto-compressed &le; 200 KB)
                </label>
                <input
                  id="sub-payment-proof"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  required={numericPayableAmount > 0}
                  onChange={async (e) => {
                    const picked = e.target.files?.[0];
                    if (!picked) return;
                    setErrorMsg('');
                    const name = (picked.name || '').toLowerCase();
                    const mime = (picked.type || '').toLowerCase();
                    const isSupportedImg =
                      ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime) ||
                      /\.(jpg|jpeg|png|webp)$/i.test(name);
                    if (!isSupportedImg) {
                      setErrorMsg('Unsupported file discarded. Please upload a JPG, PNG, or WebP payment receipt image.');
                      e.target.value = '';
                      setPaymentForm((prev) => ({ ...prev, paymentProof: null }));
                      setProofMeta(null);
                      return;
                    }
                    try {
                      const compressed = await compressDocumentFile(picked);
                      setPaymentForm({ ...paymentForm, paymentProof: compressed.file });
                      setProofMeta(compressed);
                    } catch (err) {
                      setErrorMsg(err.message || 'Unable to compress payment proof image under 200 KB.');
                      e.target.value = '';
                    }
                  }}
                  className="block w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 border border-gray-300 rounded-lg p-1.5"
                />
                {proofMeta ? (
                  <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                    ✓ {paymentForm.paymentProof?.name} ({formatBytesCompact(proofMeta.finalSize)}
                    {proofMeta.wasCompressed ? ` compressed from ${formatBytesCompact(proofMeta.originalSize)}` : ''})
                  </p>
                ) : (
                  <p className="text-[11px] text-gray-500 mt-1">Upload an image (JPG, PNG, WebP) — automatically compressed to ≤ 200 KB.</p>
                )}
              </div>

              <div className="pt-2">
                <Button type="submit" loading={submitting} className="w-full shadow-sm">
                  <Upload className="w-4 h-4 mr-2" />
                  {isExpired
                    ? 'Submit Renewal Payment for Verification'
                    : isCourseOnly
                    ? 'Submit Upgrade Payment for Verification'
                    : 'Submit Payment for Verification'}
                </Button>
              </div>
              </>
              )}
            </form>
          </Card>
        </div>

        {/* Right Column: Dynamic Payment QR Code & Bank Coordinates */}
        <div className="lg:col-span-5 space-y-6">
          {/* QR Code Card (When Enabled — Dynamic UPI QR or Static Uploaded QR) */}
          {isQrEnabled && !showBankDetailsOverride ? (
            <Card className="bg-white border-gray-200 p-6 shadow-sm text-center space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div className="text-left">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">
                    {activePaymentSettings.scopeLabel}
                  </span>
                  <h4 className="text-sm font-bold text-gray-900">
                    {isDynamicQrEnabled
                      ? `Scan to Pay ₹${numericPayableAmount.toLocaleString()}`
                      : 'Scan QR Code to Pay'}
                  </h4>
                </div>
                <Badge variant={activePaymentSettings.isBranchAccount ? 'purple' : 'success'} size="sm">
                  {activePaymentSettings.isBranchAccount ? 'Branch UPI' : isDynamicQrEnabled ? 'Dynamic UPI' : 'Static QR'}
                </Badge>
              </div>

              <div className="mx-auto w-52 h-52 p-2 border-2 border-dashed border-emerald-300 rounded-2xl bg-gray-50 flex items-center justify-center overflow-hidden shadow-inner">
                {isDynamicQrEnabled ? (
                  <UpiQrCode
                    upiId={activePaymentSettings.payment_upi_id}
                    payeeName={activePaymentSettings.payment_account_name}
                    amount={numericPayableAmount}
                    note={selectedPlanObj?.name || 'Subscription Plan Fee'}
                    size={196}
                  />
                ) : (
                  <img
                    src={resolveBackendAssetUrl(activePaymentSettings.payment_qr_code_url)}
                    alt="Payment QR Code"
                    className="w-full h-full object-contain rounded-xl"
                  />
                )}
              </div>

              {isDynamicQrEnabled && (
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
                    ₹{numericPayableAmount.toFixed(2)} for <strong>{selectedPlanObj?.name || 'Selected Plan'}</strong> will fill automatically in your UPI app.
                  </p>
                  {activePaymentSettings.payment_upi_id && (
                    <UpiPayButton
                      upiId={activePaymentSettings.payment_upi_id}
                      payeeName={activePaymentSettings.payment_account_name}
                      amount={numericPayableAmount}
                      note={selectedPlanObj?.name || 'Subscription Plan Fee'}
                      fullWidth
                      label={`Pay ₹${numericPayableAmount.toLocaleString()} in UPI App`}
                    />
                  )}
                </div>
              )}

              <div className="space-y-1">
                <span className="text-xs text-gray-500">
                  {activePaymentSettings.isBranchAccount ? 'Branch UPI ID:' : 'Global Institute UPI ID:'}
                </span>
                <div className="flex items-center justify-center gap-2">
                  <code className="text-xs font-mono font-bold bg-emerald-50 text-emerald-900 px-2 py-1 rounded border border-emerald-200">
                    {activePaymentSettings.payment_upi_id}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(activePaymentSettings.payment_upi_id, 'upi')}
                    className="p-1 rounded hover:bg-gray-100 text-gray-500 hover:text-emerald-700"
                    title="Copy UPI ID"
                  >
                    {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowBankDetailsOverride(true)}
                className="text-xs text-emerald-700 hover:underline font-semibold block mx-auto pt-2"
              >
                Prefer Direct Bank Transfer (NEFT/RTGS)? Click here →
              </button>
            </Card>
          ) : (
            /* Bank Coordinates Card */
            <Card className="bg-gradient-to-br from-gray-900 to-emerald-950 text-white border-emerald-900 p-6 shadow-card space-y-4">
              <div className="flex items-center justify-between border-b border-emerald-800/80 pb-3">
                <div>
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
                    {activePaymentSettings.scopeLabel}
                  </span>
                  <h4 className="text-sm font-bold text-white">Direct Bank Details</h4>
                </div>
                <Building className="w-5 h-5 text-emerald-400" />
              </div>

              <div className="space-y-3 text-xs">
                {/* UPI Box */}
                <div className="p-3 bg-emerald-900/60 rounded-xl border border-emerald-800 space-y-1">
                  <span className="text-[10px] text-emerald-400 font-bold uppercase block">
                    {activePaymentSettings.isBranchAccount ? 'Branch UPI Address' : 'Global Institute UPI Address'}
                  </span>
                  <div className="flex items-center justify-between">
                    <code className="font-mono font-bold text-white text-xs">
                      {activePaymentSettings.payment_upi_id}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopy(activePaymentSettings.payment_upi_id, 'upi_b')}
                      className="text-emerald-400 hover:text-white"
                      title="Copy UPI ID"
                    >
                      {copiedKey === 'upi_b' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Bank Account Details */}
                <div className="p-3 bg-emerald-900/60 rounded-xl border border-emerald-800 space-y-2">
                  <span className="text-[10px] text-emerald-400 font-bold uppercase block">
                    Bank Transfer (IMPS / NEFT / RTGS)
                  </span>

                  <div className="flex justify-between border-b border-emerald-800/80 pb-1">
                    <span className="text-gray-400">Account Name:</span>
                    <span className="font-semibold text-white">{activePaymentSettings.payment_account_name}</span>
                  </div>

                  <div className="flex justify-between border-b border-emerald-800/80 pb-1">
                    <span className="text-gray-400">Bank & Branch:</span>
                    <span className="font-semibold text-white">
                      {activePaymentSettings.payment_bank_name || 'N/A'}{' '}
                      {activePaymentSettings.payment_branch ? `(${activePaymentSettings.payment_branch})` : ''}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-b border-emerald-800/80 pb-1">
                    <span className="text-gray-400">Account Number:</span>
                    <div className="flex items-center gap-2">
                      <code className="font-mono font-bold text-white text-xs">
                        {activePaymentSettings.payment_account_number || 'Use UPI ID'}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(activePaymentSettings.payment_account_number, 'acct')}
                        className="text-emerald-400 hover:text-white"
                        title="Copy Account Number"
                      >
                        {copiedKey === 'acct' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-400">IFSC Code:</span>
                    <div className="flex items-center gap-2">
                      <code className="font-mono font-bold text-white text-xs">
                        {activePaymentSettings.payment_ifsc_code || 'N/A'}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(activePaymentSettings.payment_ifsc_code, 'ifsc')}
                        className="text-emerald-400 hover:text-white"
                        title="Copy IFSC Code"
                      >
                        {copiedKey === 'ifsc' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {isQrEnabled && (
                <button
                  type="button"
                  onClick={() => setShowBankDetailsOverride(false)}
                  className="text-xs text-emerald-300 hover:text-white underline font-medium block mx-auto pt-1"
                >
                  ← Back to QR Code Payment View
                </button>
              )}
            </Card>
          )}

          {/* Submitted Payments History */}
          <Card className="bg-white border-gray-200 p-6 shadow-sm">
            <h4 className="text-sm font-bold text-gray-900 mb-4">Your Payment Submissions</h4>

            {payments.length === 0 ? (
              <p className="text-xs text-gray-500 py-4 text-center">No payment submissions recorded.</p>
            ) : (
              <div className="space-y-3">
                {payments.map((p) => (
                  <div key={p.id} className="p-3 bg-gray-50 rounded-lg border border-gray-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-gray-900">{p.paymentReference}</span>
                      <Badge variant={p.status} size="sm">{p.status}</Badge>
                    </div>
                    <div className="flex justify-between text-gray-500 text-[11px]">
                      <span>Amount: ₹{p.amount} ({p.paymentMethod})</span>
                      <span>{new Date(p.paymentDate).toLocaleDateString()}</span>
                    </div>
                    {p.transactionId && (
                      <div className="text-[10px] text-gray-400 font-mono">
                        Ref: {p.transactionId}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
      <ConfirmModal
        isOpen={Boolean(cancelSubTarget)}
        onClose={() => !cancellingSub && setCancelSubTarget(null)}
        onConfirm={handleConfirmCancelSub}
        title="Cancel Subscription Plan"
        message={`Cancel your subscription "${cancelSubTarget?.plan?.name || ''}"? You can subscribe again or have a plan assigned once cancelled.`}
        confirmLabel="Confirm Cancellation"
        tone="danger"
        loading={cancellingSub}
      />
    </div>
  );
}
