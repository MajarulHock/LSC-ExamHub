// ============================================================
// LSC ExamHub - Branch Institutional Settings
// Permitted Local Profile, Working Hours & Contact Customizations
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Settings,
  Building2,
  Phone,
  Mail,
  MapPin,
  Clock,
  Shield,
  Save,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Image as ImageIcon,
  Lock,
  CreditCard,
  Percent,
} from 'lucide-react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import { useAuth } from '../../../context/AuthContext';

export default function BranchSettingsPage() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [branch, setBranch] = useState(null);
  const [globalFallbackUpi, setGlobalFallbackUpi] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    email: '',
    phone: '',
    alternatePhone: '',
    address: '',
    city: '',
    district: '',
    state: '',
    postalCode: '',
    workingHours: '',
    logo: '',
    coverImage: '',
    paymentUpiId: '',
    paymentAccountName: '',
    paymentBankName: '',
    paymentBankBranch: '',
    paymentAccountNumber: '',
    paymentIfscCode: '',
    paymentDynamicQrEnabled: true,
    bundleDiscountPercent: '10',
  });

  const loadBranch = useCallback(async () => {
    try {
      setLoading(true);
      const [res, settingsRes] = await Promise.all([
        api.get('/branches/current', {}, { bypassCache: true }),
        api.get('/settings', {}, { bypassCache: true }).catch(() => ({ data: {} })),
      ]);
      const gSettings = settingsRes?.data || {};
      const fallbackUpi = gSettings.payment_upi_id || gSettings.upi_id || 'learnstudycenter@oksbi';
      setGlobalFallbackUpi(fallbackUpi);

      if (res?.success && res?.data?.branch) {
        const b = res.data.branch;
        setBranch(b);
        setFormData({
          name: b.name || '',
          description: b.description || '',
          email: b.email || '',
          phone: b.phone || '',
          alternatePhone: b.alternatePhone || '',
          address: b.address || '',
          city: b.city || '',
          district: b.district || '',
          state: b.state || '',
          postalCode: b.postalCode || '',
          workingHours: b.workingHours || '',
          logo: b.logo || '',
          coverImage: b.coverImage || '',
          paymentUpiId: b.paymentUpiId || '',
          paymentAccountName: b.paymentAccountName || '',
          paymentBankName: b.paymentBankName || '',
          paymentBankBranch: b.paymentBankBranch || '',
          paymentAccountNumber: b.paymentAccountNumber || '',
          paymentIfscCode: b.paymentIfscCode || '',
          paymentDynamicQrEnabled: b.paymentDynamicQrEnabled !== false,
          bundleDiscountPercent:
            b.bundleDiscountPercent !== undefined && b.bundleDiscountPercent !== null
              ? String(Number(b.bundleDiscountPercent))
              : '10',
        });
      }
    } catch (err) {
      console.error('Failed to load branch settings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBranch();
  }, [loadBranch]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!branch) return;
    setSaving(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const res = await api.patch(`/branches/${branch.id}`, formData);
      if (res?.success) {
        setSuccessMsg('Branch profile and local settings updated successfully!');
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(res?.message || 'Failed to update branch settings');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Error saving settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center text-gray-500">
        <Loader2 className="w-8 h-8 animate-spin text-emerald-600 mb-2" />
        <p className="text-xs font-semibold tracking-wide uppercase">
          Loading Branch Institutional Profile...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-gray-950 tracking-tight">Branch Settings</h1>
            <Badge variant="success" size="sm">
              {branch?.name?.toUpperCase() || 'LOCAL BRANCH'}
            </Badge>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Configure permitted branch-level contact information, operational hours, and public profile details.
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={loadBranch} disabled={saving}>
          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
          Reload
        </Button>
      </div>

      {/* Security Boundary Notice (Requirement 26) */}
      <div className="p-4 bg-gray-900 text-gray-200 rounded-xl text-xs flex items-start gap-3 border border-gray-800">
        <Shield className="w-5 h-5 text-emerald-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-bold text-white text-xs">Branch Administrative Boundary</p>
          <p className="text-gray-400 mt-0.5 leading-relaxed">
            As a Branch Administrator, you can update local contact details, operating schedules, and branch descriptions.
            Structural settings such as <strong>Branch Code ({branch?.branchCode})</strong>, activation status, and global user roles are strictly governed by the Super Administration.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Core Identity */}
        <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700 border-b pb-2 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600" />
            Branch Identity & Public Profile
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Name *</label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-gray-700 mb-1 flex items-center justify-between">
                <span>Branch Code</span>
                <span className="text-[10px] text-gray-400 flex items-center gap-0.5">
                  <Lock className="w-3 h-3" /> System Locked
                </span>
              </label>
              <input
                type="text"
                disabled
                value={branch?.branchCode || ''}
                className="w-full px-3 py-2 border bg-gray-100 font-mono text-gray-500 rounded-lg cursor-not-allowed"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-gray-700 mb-1">Branch Description & Facilities</label>
            <textarea
              rows={3}
              placeholder="Overview of coaching batches, computer labs, library hours..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </Card>

        {/* Contact & Hours */}
        <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700 border-b pb-2 flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600" />
            Contact Information & Operating Hours
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Contact Email</label>
              <input
                type="email"
                placeholder="branch@learnstudycenter.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Primary Telephone</label>
              <input
                type="text"
                placeholder="+91 9876543210"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Alternate Phone</label>
              <input
                type="text"
                placeholder="+91 9876543211"
                value={formData.alternatePhone}
                onChange={(e) => setFormData({ ...formData, alternatePhone: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="block font-semibold text-gray-700 mb-1">Working & Operating Hours</label>
            <input
              type="text"
              placeholder="e.g. Monday - Saturday: 8:00 AM - 8:00 PM | Sunday: Closed"
              value={formData.workingHours}
              onChange={(e) => setFormData({ ...formData, workingHours: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>
        </Card>

        {/* Physical Location */}
        <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700 border-b pb-2 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" />
            Branch Physical Address
          </h2>

          <div className="text-xs">
            <label className="block font-semibold text-gray-700 mb-1">Street Address</label>
            <input
              type="text"
              placeholder="e.g. Near Bus Stand, Hospital Road"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">City</label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">District</label>
              <input
                type="text"
                value={formData.district}
                onChange={(e) => setFormData({ ...formData, district: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">State</label>
              <input
                type="text"
                value={formData.state}
                onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Postal Code</label>
              <input
                type="text"
                value={formData.postalCode}
                onChange={(e) => setFormData({ ...formData, postalCode: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>
        </Card>

        {/* Media Assets */}
        <Card className="bg-white border-gray-200 shadow-xs p-5 space-y-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700 border-b pb-2 flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-purple-600" />
            Branch Branding & Visual Media
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Logo URL</label>
              <input
                type="url"
                placeholder="https://.../branch-logo.png"
                value={formData.logo}
                onChange={(e) => setFormData({ ...formData, logo: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Cover Image URL</label>
              <input
                type="url"
                placeholder="https://.../branch-facade.jpg"
                value={formData.coverImage}
                onChange={(e) => setFormData({ ...formData, coverImage: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>
        </Card>

        {/* Branch UPI, Bank Account & Instant Discount */}
        <Card className="bg-white border-emerald-200 shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-gray-800 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-700" />
              Branch Payment UPI, Bank Account &amp; Instant Discount
            </h2>
            <Badge variant={formData.paymentUpiId.trim() ? 'success' : 'warning'} size="sm">
              {formData.paymentUpiId.trim() ? 'Branch UPI Active' : 'Using Global UPI Fallback'}
            </Badge>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-900 leading-relaxed">
            {formData.paymentUpiId.trim() ? (
              <span>
                Students enrolling in <strong>{branch?.name || 'this branch'}</strong> or paying branch course/subscription fees will pay{' '}
                <strong>strictly to your branch UPI (<span className="font-mono">{formData.paymentUpiId.trim()}</span>)</strong>.
              </span>
            ) : (
              <span>
                No branch-specific UPI is set yet. By default, student fee payments route to the{' '}
                <strong>Global UPI (<span className="font-mono">{globalFallbackUpi || 'learnstudycenter@oksbi'}</span>)</strong>. Enter your branch UPI ID below to receive payments directly in your branch account.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Branch Official UPI ID</label>
              <input
                type="text"
                placeholder="e.g. mybranch@okaxis (Leave blank to use Global UPI)"
                value={formData.paymentUpiId}
                onChange={(e) => setFormData({ ...formData, paymentUpiId: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg font-mono focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Payee / Account Holder Name</label>
              <input
                type="text"
                placeholder="e.g. Amtala Study Center Trust"
                value={formData.paymentAccountName}
                onChange={(e) => setFormData({ ...formData, paymentAccountName: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Bank Name</label>
              <input
                type="text"
                placeholder="e.g. State Bank of India"
                value={formData.paymentBankName}
                onChange={(e) => setFormData({ ...formData, paymentBankName: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Bank Branch</label>
              <input
                type="text"
                placeholder="e.g. Amtala Branch"
                value={formData.paymentBankBranch}
                onChange={(e) => setFormData({ ...formData, paymentBankBranch: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">Bank Account Number</label>
              <input
                type="text"
                placeholder="e.g. 50200012345678"
                value={formData.paymentAccountNumber}
                onChange={(e) => setFormData({ ...formData, paymentAccountNumber: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg font-mono focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 mb-1">IFSC Code</label>
              <input
                type="text"
                placeholder="e.g. SBIN0001234"
                value={formData.paymentIfscCode}
                onChange={(e) => setFormData({ ...formData, paymentIfscCode: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border rounded-lg font-mono uppercase focus:ring-1 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100 text-xs items-center">
            <div>
              <label className="block font-semibold text-gray-700 mb-1 flex items-center gap-1.5">
                <Percent className="w-3.5 h-3.5 text-emerald-700" />
                Instant Discount % (Course + Subscription Bundle)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={formData.bundleDiscountPercent}
                onChange={(e) => setFormData({ ...formData, bundleDiscountPercent: e.target.value })}
                className="w-full sm:w-44 px-3 py-2 border rounded-lg font-bold focus:ring-1 focus:ring-emerald-500"
              />
              <p className="text-[11px] text-gray-500 mt-1">
                Default is <strong>10%</strong> instant discount when students select Full Admission (Course + Subscription). Set to 0 to disable.
              </p>
            </div>

            <label className="flex items-start gap-2.5 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.paymentDynamicQrEnabled}
                onChange={(e) => setFormData({ ...formData, paymentDynamicQrEnabled: e.target.checked })}
                className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-gray-300"
              />
              <span>
                <span className="font-bold text-gray-900 block">Enable Dynamic UPI QR</span>
                <span className="text-[11px] text-gray-500">Auto-fills exact payable fee amount in student UPI apps.</span>
              </span>
            </label>
          </div>
        </Card>

        {/* Save Actions */}
        <div className="flex justify-end gap-3 pt-2">
          <Button type="submit" disabled={saving}>
            <Save className="w-4 h-4 mr-1.5" />
            {saving ? 'Saving...' : 'Save Branch Settings'}
          </Button>
        </div>
      </form>
    </div>
  );
}
