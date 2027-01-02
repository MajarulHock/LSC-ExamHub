// ============================================================
// LSC ExamHub - Student Course Purchase & Coupon Checkout Modal
// Supports Dynamic/Static UPI QR, Coupon Application, & Compressed Proof
// ============================================================

'use client';

import React, { useState, useEffect } from 'react';
import api, { resolveBackendAssetUrl } from '../../lib/api';
import UpiQrCode from '../ui/UpiQrCode';
import UpiPayButton from '../ui/UpiPayButton';
import { compressDocumentFile, formatBytesCompact } from '../../lib/imageCompressor';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Input from '../ui/Input';
import Select from '../ui/Select';
import Badge from '../ui/Badge';
import PriceDisplay from '../ui/PriceDisplay';
import CourseHighlightsPanel from '../courses/CourseHighlightsPanel';
import { hasStrikethroughPrice, hasCustomPrice } from '../../lib/pricing';
import {
  Ticket,
  CheckCircle,
  AlertCircle,
  QrCode,
  Copy,
  Check,
  Upload,
  X,
  Building2,
} from 'lucide-react';

export default function CoursePurchaseModal({ isOpen, onClose, course, onSuccess }) {
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [couponMessage, setCouponMessage] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('UPI / Google Pay');
  const [transactionId, setTransactionId] = useState('');
  const [paymentProof, setPaymentProof] = useState(null);
  const [proofMeta, setProofMeta] = useState(null);
  const [selectedBatchId, setSelectedBatchId] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [showBankFallback, setShowBankFallback] = useState(false);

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

  useEffect(() => {
    if (!isOpen) return;
    setCouponInput('');
    setAppliedCoupon(null);
    setCouponError('');
    setCouponMessage('');
    setTransactionId('');
    setPaymentProof(null);
    setProofMeta(null);
    setSubmitError('');
    setShowBankFallback(false);
    const activeBatches = Array.isArray(course?.batches)
      ? course.batches.filter((b) => !b.status || b.status === 'ACTIVE')
      : [];
    setSelectedBatchId(activeBatches[0]?.id ? String(activeBatches[0].id) : '');

    Promise.all([
      api.get('/settings', {}, { bypassCache: true }).catch(() => ({ data: {} })),
      api.get('/branches/current', {}, { bypassCache: true }).catch(() => ({ data: null })),
    ])
      .then(([res, currentBranchRes]) => {
        const s = res?.data || {};
        const courseBranch = course?.branch?.paymentUpiId ? course.branch : null;
        const studentBranch = currentBranchRes?.data?.branch?.paymentUpiId ? currentBranchRes.data.branch : null;
        const effectiveBranch =
          course?.scope === 'BRANCH'
            ? course?.branch || studentBranch
            : studentBranch;
        const branchUpi = effectiveBranch?.paymentUpiId ? String(effectiveBranch.paymentUpiId).trim() : '';

        if (branchUpi) {
          setPaymentSettings({
            isBranchAccount: true,
            branchName: effectiveBranch.name || 'Branch Account',
            payment_qr_code_url: effectiveBranch.paymentQrCodeUrl || '',
            payment_qr_code_enabled: 'true',
            payment_dynamic_qr_enabled: effectiveBranch.paymentDynamicQrEnabled === false ? 'false' : 'true',
            payment_upi_id: branchUpi,
            payment_account_name: effectiveBranch.paymentAccountName || effectiveBranch.name || s.payment_account_name || '',
            payment_bank_name: effectiveBranch.paymentBankName || '',
            payment_branch: effectiveBranch.paymentBankBranch || effectiveBranch.city || '',
            payment_account_number: effectiveBranch.paymentAccountNumber || '',
            payment_ifsc_code: effectiveBranch.paymentIfscCode || '',
          });
        } else {
          setPaymentSettings((prev) => ({
            ...prev,
            isBranchAccount: false,
            branchName: '',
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
      })
      .catch(() => {});
  }, [isOpen, course?.id]);

  if (!isOpen || !course) return null;

  const originalPrice = Math.max(0, Math.round((Number(course.price) || 0) * 100) / 100);
  const discountAmount = appliedCoupon ? Number(appliedCoupon.discountAmount || 0) : 0;
  const finalPayable = appliedCoupon ? Number(appliedCoupon.finalAmount || 0) : originalPrice;

  const isQrVisible = paymentSettings.payment_qr_code_enabled !== 'false';
  const isDynamicQr =
    isQrVisible &&
    paymentSettings.payment_dynamic_qr_enabled === 'true' &&
    Boolean(paymentSettings.payment_upi_id) &&
    finalPayable > 0;
  const isStaticQr =
    isQrVisible && !isDynamicQr && Boolean(paymentSettings.payment_qr_code_url);

  const handleCopy = (val, key) => {
    if (!val) return;
    navigator.clipboard.writeText(val);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 2000);
  };

  const handleApplyCoupon = async () => {
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      setCouponError('Please enter a coupon code.');
      return;
    }
    setValidatingCoupon(true);
    setCouponError('');
    setCouponMessage('');
    try {
      const res = await api.post('/coupons/validate', {
        code: clean,
        courseId: course.id,
      });
      if (res?.success && res.data) {
        setAppliedCoupon(res.data);
        setCouponInput(res.data.code);
        setCouponMessage(res.message || 'Coupon applied!');
      }
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err.message || 'Unable to apply coupon code.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
    setCouponMessage('');
  };

  const handleCheckoutSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (finalPayable > 0 && !transactionId.trim()) {
      setSubmitError(`Please enter your UPI / Bank Transaction ID for ₹${finalPayable.toFixed(2)}.`);
      return;
    }

    if (finalPayable > 0 && !paymentProof) {
      setSubmitError('Please upload your payment receipt / screenshot image (auto-compressed ≤ 200 KB).');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      if (selectedBatchId) {
        fd.append('batchId', selectedBatchId);
      }
      if (appliedCoupon?.code) {
        fd.append('couponCode', appliedCoupon.code);
      }
      fd.append('amount', String(finalPayable));
      if (finalPayable > 0) {
        fd.append('paymentMethod', paymentMethod);
        fd.append('transactionId', transactionId.trim());
        if (paymentProof) {
          fd.append('paymentProof', paymentProof);
        }
      }

      const res = await api.post(`/courses/${course.id}/enroll`, fd);
      if (res?.success) {
        if (onSuccess) await onSuccess(res);
        onClose();
      }
    } catch (err) {
      setSubmitError(err.message || 'Course purchase submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      title={`Purchase Course — ${course.name}`}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={handleCheckoutSubmit} className="space-y-4 text-xs">
        {/* Course Summary Header */}
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                {course.code}
              </span>
              {course.scope === 'BRANCH' && course.branch ? (
                <Badge variant="purple" size="sm">{course.branch.name}</Badge>
              ) : (
                <Badge variant="success" size="sm">Global Course</Badge>
              )}
            </div>
            <h4 className="text-sm font-extrabold text-gray-900 mt-1">{course.name}</h4>
            {course.duration && <p className="text-[11px] text-gray-500">Duration: {course.duration}</p>}
          </div>
          <div className="text-right">
            <span className="text-[10px] font-bold text-gray-400 uppercase block">Standard Fee</span>
            <PriceDisplay
              item={course}
              size="lg"
              align="right"
              priceClassName="text-gray-900"
            />
          </div>
        </div>

        {course.features && (
          <CourseHighlightsPanel
            features={course.features}
            title="Course Highlights"
            maxItems={4}
          />
        )}

        {/* Branch-Scoped Batch & Class Timing Selector */}
        {(() => {
          const activeBatches = Array.isArray(course?.batches)
            ? course.batches.filter((b) => !b.status || b.status === 'ACTIVE')
            : [];
          if (activeBatches.length === 0) return null;
          return (
            <div className="p-3 rounded-xl border border-gray-200 bg-gray-50 space-y-1.5">
              <label htmlFor="purchase-batch-select" className="font-bold text-gray-900 block">
                Select Batch &amp; Class Timing
              </label>
              <select
                id="purchase-batch-select"
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                className="w-full px-3 py-2 min-h-[42px] md:min-h-[36px] text-base md:text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {activeBatches.map((b) => (
                  <option key={b.id} value={String(b.id)}>
                    {b.name} — {b.schedule || 'Regular Timing'}{b.instructor ? ` (${b.instructor})` : ''}
                  </option>
                ))}
              </select>
            </div>
          );
        })()}

        {/* Apply Coupon Code Section */}
        {originalPrice > 0 && (
          <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-2.5">
            <label htmlFor="student-coupon-code" className="font-bold text-gray-900 flex items-center gap-1.5">
              <Ticket className="w-4 h-4 text-emerald-700" />
              <span>Have a Course Coupon Code?</span>
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="student-coupon-code"
                type="text"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Enter auto-generated code (e.g. CPN-CS101-A7B9K2)"
                value={couponInput}
                disabled={Boolean(appliedCoupon)}
                onChange={(e) => {
                  setCouponError('');
                  setCouponInput(e.target.value.toUpperCase());
                }}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg bg-white font-mono text-xs uppercase disabled:bg-gray-100"
              />

              {appliedCoupon ? (
                <Button type="button" size="sm" variant="outline" onClick={handleRemoveCoupon} className="text-red-600 border-red-200">
                  <X className="w-3.5 h-3.5 mr-1" />
                  Remove
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  loading={validatingCoupon}
                  onClick={handleApplyCoupon}
                  disabled={!couponInput.trim()}
                >
                  Apply Coupon
                </Button>
              )}
            </div>

            {couponError && (
              <div role="alert" className="text-red-700 font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{couponError}</span>
              </div>
            )}

            {appliedCoupon && (
              <div role="status" aria-live="polite" className="p-2.5 rounded-lg bg-emerald-100/70 border border-emerald-300 text-emerald-900 font-semibold space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <CheckCircle className="w-4 h-4 text-emerald-700 flex-shrink-0" />
                  <span>
                    {couponMessage} ({appliedCoupon.discountType === 'PERCENTAGE'
                      ? `${appliedCoupon.discountValue}% discount`
                      : `₹${appliedCoupon.discountValue} flat off`})
                  </span>
                </div>
                <p className="text-[11px] text-emerald-800 pl-5">
                  Remaining coupon quota: {appliedCoupon.remainingUses} left • Your uses remaining: {appliedCoupon.studentRemainingUses} of {appliedCoupon.maxUsesPerUser}
                </p>
              </div>
            )}
          </div>
        )}

        {/* Fee Breakdown */}
        <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-white border border-gray-200 space-y-1.5">
          <div className="flex justify-between text-gray-600">
            <span>Course Price:</span>
            <span>
              {hasStrikethroughPrice(course) && (
                <del className="text-gray-400 mr-1.5">₹{Number(course.originalPrice).toFixed(2)}</del>
              )}
              ₹{originalPrice.toFixed(2)}
            </span>
          </div>
          {hasCustomPrice(course) && (
            <div className="flex justify-between text-gray-600 text-[11px]">
              <span>{course.customPriceLabel}:</span>
              <span className="font-semibold text-gray-800">₹{Number(course.customPriceAmount || 0).toFixed(2)}</span>
            </div>
          )}
          {appliedCoupon && (
            <div className="flex justify-between text-emerald-700 font-bold">
              <span>Coupon Discount ({appliedCoupon.code}):</span>
              <span>- ₹{discountAmount.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between items-center pt-1.5 border-t border-gray-200">
            <span className="font-extrabold text-gray-900 text-sm">Final Payable Amount:</span>
            <span className="font-extrabold text-emerald-800 text-lg">₹{finalPayable.toFixed(2)}</span>
          </div>
        </div>

        {/* Paid Checkout Section OR Instant Free/100% Section */}
        {finalPayable > 0 ? (
          <div className="space-y-4">
            {(isDynamicQr || isStaticQr) && !showBankFallback ? (
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-col sm:flex-row items-center gap-4">
                <div className="w-40 h-40 p-2 bg-white border-2 border-dashed border-emerald-300 rounded-xl flex items-center justify-center flex-shrink-0">
                  {isDynamicQr ? (
                    <UpiQrCode
                      upiId={paymentSettings.payment_upi_id}
                      payeeName={paymentSettings.payment_account_name}
                      amount={finalPayable}
                      note={`${course.code} Purchase`}
                      size={148}
                    />
                  ) : (
                    <img
                      src={resolveBackendAssetUrl(paymentSettings.payment_qr_code_url)}
                      alt="Institute Payment QR Code"
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  )}
                </div>

                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5">
                    <Badge variant="success" size="sm">
                      {isDynamicQr ? `Dynamic QR • ₹${finalPayable.toFixed(2)}` : 'Scan & Pay'}
                    </Badge>
                    <Badge variant={paymentSettings.isBranchAccount ? 'purple' : 'info'} size="sm">
                      {paymentSettings.isBranchAccount
                        ? `Branch UPI (${paymentSettings.branchName || 'Branch'})`
                        : 'Global Institute UPI'}
                    </Badge>
                  </div>
                  <p className="font-bold text-gray-900">
                    {isDynamicQr
                      ? `Scan with any UPI app — ₹${finalPayable.toFixed(2)} is pre-filled after your discount.`
                      : `Scan QR and pay ₹${finalPayable.toFixed(2)}`}
                  </p>
                  {paymentSettings.payment_upi_id && (
                    <div className="flex items-center justify-center sm:justify-start gap-2">
                      <code className="font-mono font-bold bg-white border border-emerald-200 px-2 py-0.5 rounded">
                        {paymentSettings.payment_upi_id}
                      </code>
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentSettings.payment_upi_id, 'upi')}
                        className="p-1 text-gray-500 hover:text-emerald-700"
                        title="Copy UPI ID"
                      >
                        {copiedKey === 'upi' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  )}
                  <div className="flex flex-wrap justify-center sm:justify-start items-center gap-3 pt-1">
                    {isDynamicQr && paymentSettings.payment_upi_id && (
                      <UpiPayButton
                        upiId={paymentSettings.payment_upi_id}
                        payeeName={paymentSettings.payment_account_name}
                        amount={finalPayable}
                        note={`${course.name} (${course.code})`}
                        label={`Pay ₹${finalPayable} in UPI App`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => setShowBankFallback(true)}
                      className="text-[11px] font-semibold text-emerald-800 underline"
                    >
                      Bank Transfer Details &rarr;
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-gray-900 text-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-emerald-400" />
                    <span>Bank / UPI Transfer Details</span>
                  </span>
                  {(isDynamicQr || isStaticQr) && (
                    <button
                      type="button"
                      onClick={() => setShowBankFallback(false)}
                      className="text-emerald-300 underline text-[11px]"
                    >
                      &larr; Show QR Code
                    </button>
                  )}
                </div>
                <p>UPI ID: <code className="font-mono font-bold text-emerald-300">{paymentSettings.payment_upi_id || 'Contact Branch'}</code></p>
                {paymentSettings.payment_account_number && (
                  <p className="text-gray-300">
                    {paymentSettings.payment_bank_name} ({paymentSettings.payment_branch}) • A/C: {paymentSettings.payment_account_number} • IFSC: {paymentSettings.payment_ifsc_code}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select
                label="Payment Method"
                required
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                options={[
                  { value: 'UPI / Google Pay', label: 'UPI / Google Pay' },
                  { value: 'PhonePe / Paytm', label: 'PhonePe / Paytm' },
                  { value: 'Bank Transfer (IMPS / NEFT)', label: 'Bank Transfer (IMPS / NEFT)' },
                  { value: 'Cash at Campus Counter', label: 'Cash at Campus Counter' },
                ]}
              />

              <Input
                label="UPI Ref / Transaction ID / UTR"
                required
                placeholder="Enter 12-digit UTR or Receipt No"
                value={transactionId}
                onChange={(e) => setTransactionId(e.target.value)}
              />
            </div>

            <div>
              <label htmlFor="course-payment-proof" className="block text-xs font-semibold text-gray-700 mb-1">
                Payment Receipt / Screenshot Image <span className="text-red-500">*</span> (Mandatory — Auto-compressed &le; 200 KB)
              </label>
              <input
                id="course-payment-proof"
                type="file"
                accept="image/*"
                required={finalPayable > 0}
                onChange={async (e) => {
                  const picked = e.target.files?.[0];
                  if (!picked) return;
                  setSubmitError('');
                  if (!picked.type.startsWith('image/')) {
                    setSubmitError('Please upload a payment receipt image (JPG, PNG, or WebP). It will be auto-compressed.');
                    e.target.value = '';
                    return;
                  }
                  try {
                    const compressed = await compressDocumentFile(picked);
                    setPaymentProof(compressed.file);
                    setProofMeta(compressed);
                  } catch (err) {
                    setSubmitError(err.message || 'Unable to compress payment proof image.');
                    e.target.value = '';
                  }
                }}
                className="block w-full text-xs text-gray-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 border border-gray-300 rounded-lg p-1.5"
              />
              {proofMeta ? (
                <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                  ✓ {paymentProof?.name} ({formatBytesCompact(proofMeta.finalSize)}
                  {proofMeta.wasCompressed ? ` compressed from ${formatBytesCompact(proofMeta.originalSize)}` : ''})
                </p>
              ) : (
                <p className="text-[11px] text-gray-500 mt-1">Upload a payment screenshot image (JPG, PNG, WebP) — automatically compressed to ≤ 200 KB.</p>
              )}
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
            {appliedCoupon
              ? `Your coupon ${appliedCoupon.code} gives 100% off this course. Click below to unlock instant access!`
              : 'This course is free to enroll. Click below to unlock instant study materials access!'}
          </div>
        )}

        {submitError && (
          <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 font-semibold">
            {submitError}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button type="submit" size="sm" loading={submitting}>
            {finalPayable > 0 ? (
              <>
                <Upload className="w-3.5 h-3.5 mr-1.5" />
                Pay ₹{finalPayable.toFixed(2)} & Submit
              </>
            ) : (
              <>
                <CheckCircle className="w-3.5 h-3.5 mr-1.5" />
                Complete Free Enrollment
              </>
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
