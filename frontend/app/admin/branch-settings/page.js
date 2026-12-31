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
  });

  const loadBranch = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/branches/current');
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
