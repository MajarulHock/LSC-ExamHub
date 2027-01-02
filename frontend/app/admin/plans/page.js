// ============================================================
// LSC ExamHub - Admin Subscription Plans Management (CRUD)
// ============================================================

'use client';

import React, { useState, useEffect, useMemo } from 'react';
import notify from '../../../lib/notify';
import Link from 'next/link';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkUploadModal from '../../../components/ui/BulkUploadModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import PriceDisplay from '../../../components/ui/PriceDisplay';
import PricingFieldsGroup from '../../../components/admin/PricingFieldsGroup';
import { getInitialPricingFields, buildPricingPayload } from '../../../lib/pricing';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  CheckCircle,
  AlertCircle,
  Clock,
  BookOpen,
  Users,
  ExternalLink,
  ShieldCheck,
  Check,
  X,
  CreditCard,
  Layers,
  Eye,
  Power,
  UploadCloud,
} from 'lucide-react';

function formatDuration(days) {
  if (!days) return 'Custom';
  if (days === 30) return '1 Month (30 Days)';
  if (days === 60) return '2 Months (60 Days)';
  if (days === 90) return '3 Months (90 Days)';
  if (days === 180) return '6 Months (180 Days)';
  if (days === 365) return '1 Year (365 Days)';
  if (days % 30 === 0) return `${Math.round(days / 30)} Months (${days} Days)`;
  return `${days} Days`;
}

export default function AdminPlansPage() {
  const { user } = useAuth();
  const isGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role);
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';
  const [plans, setPlans] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ACTIVE' | 'INACTIVE'
  const [scopeFilter, setScopeFilter] = useState('ALL'); // 'ALL' | 'GLOBAL' | 'BRANCH'

  // Modal States
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const [editingPlan, setEditingPlan] = useState(null);
  const [updating, setUpdating] = useState(false);

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [planToDelete, setPlanToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [selectedPlanIds, setSelectedPlanIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Form State
  const initialForm = {
    name: '',
    code: '',
    badge: '',
    scope: isBranchAdmin ? 'BRANCH' : 'GLOBAL',
    branchId: '',
    ...getInitialPricingFields(null, '999'),
    durationDays: '90',
    maxExams: '50',
    hasNotesAccess: true,
    description: '',
    features: 'Standard Notes & Media\nUp to 50 Examination Attempts\nAutomated Computerized Evaluation\nEmail & Academic Support',
    status: 'ACTIVE',
  };

  const [form, setForm] = useState(initialForm);

  const loadPlans = async () => {
    setLoading(true);
    try {
      const res = await api.get('/subscription-plans?all=true', {}, { bypassCache: true });
      if (res.success && res.data) {
        setPlans(res.data);
      }
    } catch (err) {
      console.error('Failed to load subscription plans:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
    if (isGlobalAdmin) {
      api.get('/branches?limit=200').then((res) => {
        if (res?.success) {
          const list = Array.isArray(res.data) ? res.data : (res.data?.items || res.data?.branches || []);
          setBranches(list);
        }
      }).catch(() => {});
    }
  }, [isGlobalAdmin]);

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.code && p.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.badge && p.badge.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesStatus =
        statusFilter === 'ALL' || p.status === statusFilter;

      const matchesScope =
        scopeFilter === 'ALL' ||
        (scopeFilter === 'GLOBAL' ? p.scope !== 'BRANCH' : p.scope === 'BRANCH');

      return matchesSearch && matchesStatus && matchesScope;
    });
  }, [plans, searchQuery, statusFilter, scopeFilter]);

  const stats = useMemo(() => {
    const total = plans.length;
    const active = plans.filter((p) => p.status === 'ACTIVE').length;
    const totalSubs = plans.reduce((acc, p) => acc + (p._count?.subscriptions || 0), 0);
    return { total, active, totalSubs };
  }, [plans]);

  const handleCreatePlan = async (e) => {
    e.preventDefault();
    const pricingCheck = buildPricingPayload(form);
    if (pricingCheck.error) {
      notify(pricingCheck.error);
      return;
    }
    setCreating(true);

    try {
      const res = await api.post('/subscription-plans', {
        name: form.name.trim(),
        code: form.code && form.code.trim() ? form.code.trim() : undefined,
        badge: form.badge && form.badge.trim() ? form.badge.trim() : null,
        scope: isBranchAdmin ? 'BRANCH' : (form.scope || 'GLOBAL'),
        ...(isGlobalAdmin && form.scope === 'BRANCH' && form.branchId ? { branchId: parseInt(form.branchId, 10) } : {}),
        ...pricingCheck.payload,
        price: parseFloat(form.price) || 0,
        durationDays: parseInt(form.durationDays, 10) || 30,
        maxExams: parseInt(form.maxExams, 10) || 100,
        hasNotesAccess: Boolean(form.hasNotesAccess),
        description: form.description ? form.description.trim() : '',
        features: form.features,
        status: form.status,
      });

      if (res.success) {
        setShowCreateModal(false);
        setForm(initialForm);
        await loadPlans();
      }
    } catch (err) {
      notify(err.message || 'Failed to create subscription plan.');
    } finally {
      setCreating(false);
    }
  };

  const handleOpenEdit = (plan) => {
    let rawFeatures = plan.features || '';
    if (rawFeatures.startsWith('[') && rawFeatures.endsWith(']')) {
      try {
        rawFeatures = JSON.parse(rawFeatures).join('\n');
      } catch (e) {
        // fallback
      }
    }

    setEditingPlan({
      id: plan.id,
      name: plan.name,
      code: plan.code || '',
      badge: plan.badge || '',
      ...getInitialPricingFields(plan, '0'),
      durationDays: String(plan.durationDays || '30'),
      maxExams: String(plan.maxExams || '50'),
      hasNotesAccess: Boolean(plan.hasNotesAccess),
      description: plan.description || '',
      features: rawFeatures,
      status: plan.status || 'ACTIVE',
    });
  };

  const handleUpdatePlan = async (e) => {
    e.preventDefault();
    if (!editingPlan) return;
    const pricingCheck = buildPricingPayload(editingPlan);
    if (pricingCheck.error) {
      notify(pricingCheck.error);
      return;
    }
    setUpdating(true);

    try {
      const res = await api.put(`/subscription-plans/${editingPlan.id}`, {
        name: editingPlan.name.trim(),
        code: editingPlan.code && editingPlan.code.trim() ? editingPlan.code.trim() : undefined,
        badge: editingPlan.badge && editingPlan.badge.trim() ? editingPlan.badge.trim() : null,
        ...pricingCheck.payload,
        price: parseFloat(editingPlan.price) || 0,
        durationDays: parseInt(editingPlan.durationDays, 10) || 30,
        maxExams: parseInt(editingPlan.maxExams, 10) || 100,
        hasNotesAccess: Boolean(editingPlan.hasNotesAccess),
        description: editingPlan.description ? editingPlan.description.trim() : '',
        features: editingPlan.features,
        status: editingPlan.status,
      });

      if (res.success) {
        setEditingPlan(null);
        await loadPlans();
      }
    } catch (err) {
      notify(err.message || 'Failed to update subscription plan.');
    } finally {
      setUpdating(false);
    }
  };

  const handleToggleStatus = async (plan) => {
    setTogglingId(plan.id);
    try {
      const nextStatus = plan.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      const res = await api.put(`/subscription-plans/${plan.id}`, { status: nextStatus });
      if (res.success) {
        await loadPlans();
      }
    } catch (err) {
      notify(err.message || 'Failed to toggle plan status.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeletePlanClick = (plan) => {
    setPlanToDelete(plan);
    setDeleteModalOpen(true);
  };

  const handleConfirmDeletePlan = async ({ timeOption, scheduledAt, reason }) => {
    if (!planToDelete) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete(`/subscription-plans/${planToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
        force: true,
      });
      if (res.success) {
        setDeleteModalOpen(false);
        setPlanToDelete(null);
        await loadPlans();
      } else {
        notify(res.message || 'Failed to delete subscription plan.');
      }
    } catch (err) {
      notify(err.message || 'Failed to delete subscription plan.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleBulkDeletePlans = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedPlanIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'plans',
        ids: selectedPlanIds,
        timeOption,
        scheduledAt,
        reason,
        force: true,
      });
      if (res?.success) {
        notify(res.message || 'Selected subscription plans processed.');
        setBulkDeleteOpen(false);
        setSelectedPlanIds([]);
        await loadPlans();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Failed to bulk delete subscription plans.');
    } finally {
      setBulkDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-emerald-700" />
            Subscription Plans Management
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Add, edit, toggle, and configure institutional membership plans, exam quotas, pricing, and study privileges shown on the website.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Link href="/pricing" target="_blank">
            <Button variant="outline" size="sm" className="flex items-center gap-1.5 text-xs">
              <ExternalLink className="w-3.5 h-3.5" />
              View Live /pricing
            </Button>
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setBulkUploadOpen(true)}
            className="flex items-center gap-1.5 text-xs"
          >
            <UploadCloud className="w-4 h-4 text-emerald-700" />
            Bulk Upload (Excel / CSV)
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setForm(initialForm);
              setShowCreateModal(true);
            }}
            className="flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Create Subscription Plan
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-white border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Plans</p>
              <p className="text-2xl font-black text-gray-900 mt-1">{stats.total}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
              <Layers className="w-5 h-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-white border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Active on Website</p>
              <p className="text-2xl font-black text-emerald-700 mt-1">{stats.active}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-700">
              <CheckCircle className="w-5 h-5" />
            </div>
          </div>
        </Card>

        <Card className="p-4 bg-white border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Student Enrolled</p>
              <p className="text-2xl font-black text-blue-700 mt-1">{stats.totalSubs}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-700">
              <Users className="w-5 h-5" />
            </div>
          </div>
        </Card>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-xl border border-gray-200">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search plans by name or code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-gray-200 text-xs focus:ring-1 focus:ring-emerald-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-1 text-xs bg-gray-50 p-1 rounded-lg border border-gray-200">
            {[
              { label: 'All Scopes', val: 'ALL' },
              { label: 'Global', val: 'GLOBAL' },
              { label: 'Branch Plans', val: 'BRANCH' },
            ].map((item) => (
              <button
                key={item.val}
                type="button"
                onClick={() => setScopeFilter(item.val)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                  scopeFilter === item.val
                    ? 'bg-purple-700 text-white shadow-xs'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs bg-gray-50 p-1 rounded-lg border border-gray-200">
            {[
              { label: 'All Plans', val: 'ALL' },
              { label: 'Active', val: 'ACTIVE' },
              { label: 'Inactive', val: 'INACTIVE' },
            ].map((item) => (
              <button
                key={item.val}
                type="button"
                onClick={() => setStatusFilter(item.val)}
                className={`px-3 py-1 rounded-md font-semibold transition-all ${
                  statusFilter === item.val
                    ? 'bg-white text-emerald-800 shadow-xs border border-gray-200'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Plans Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-2xl border border-gray-200 p-6 h-80 animate-pulse space-y-4">
              <div className="h-6 bg-gray-200 rounded w-1/2"></div>
              <div className="h-4 bg-gray-100 rounded w-3/4"></div>
              <div className="h-10 bg-gray-200 rounded w-1/3 mt-4"></div>
              <div className="space-y-2 pt-4">
                <div className="h-4 bg-gray-100 rounded"></div>
                <div className="h-4 bg-gray-100 rounded"></div>
              </div>
            </div>
          ))}
        </div>
      ) : filteredPlans.length === 0 ? (
        <Card className="p-12 text-center bg-white border-dashed border-2 border-gray-200">
          <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
            <CreditCard className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-gray-900 text-base">No Subscription Plans Found</h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto mt-1 mb-5">
            {searchQuery || statusFilter !== 'ALL'
              ? 'Try changing your search keywords or filter criteria.'
              : 'Get started by creating your first subscription membership plan for students.'}
          </p>
          <Button
            size="sm"
            onClick={() => {
              setForm(initialForm);
              setShowCreateModal(true);
            }}
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Create First Subscription Plan
          </Button>
        </Card>
      ) : (
        <div className="space-y-4">
          {(() => {
            const visiblePlanIds = filteredPlans.map((p) => p.id);
            return (
              <BulkActionBar
                totalCount={visiblePlanIds.length}
                selectedCount={selectedPlanIds.filter((id) => visiblePlanIds.includes(id)).length}
                allSelected={
                  visiblePlanIds.length > 0 && visiblePlanIds.every((id) => selectedPlanIds.includes(id))
                }
                onToggleSelectAll={() =>
                  setSelectedPlanIds((prev) => toggleAllInList(prev, visiblePlanIds))
                }
                onClearSelection={() => setSelectedPlanIds([])}
                onDeleteSelected={() => setBulkDeleteOpen(true)}
                itemLabel="subscription plan"
                loading={bulkDeleting}
              />
            );
          })()}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
          {filteredPlans.map((plan) => {
            let featureItems = [];
            if (plan.features) {
              if (plan.features.startsWith('[') && plan.features.endsWith(']')) {
                try {
                  featureItems = JSON.parse(plan.features);
                } catch (e) {
                  featureItems = plan.features.split('\n').filter(Boolean);
                }
              } else if (plan.features.includes('\n')) {
                featureItems = plan.features.split('\n').map((s) => s.trim()).filter(Boolean);
              } else if (plan.features.includes(',')) {
                featureItems = plan.features.split(',').map((s) => s.trim()).filter(Boolean);
              } else {
                featureItems = [plan.features.trim()];
              }
            }

            const isActive = plan.status === 'ACTIVE';
            const isPlanSelected = selectedPlanIds.includes(plan.id);

            return (
              <Card
                key={plan.id}
                className={`flex flex-col justify-between relative p-6 bg-white border transition-all duration-200 hover:shadow-md ${
                  isPlanSelected
                    ? 'ring-2 ring-red-400 border-red-300'
                    : isActive
                    ? 'border-gray-200'
                    : 'border-gray-300 bg-gray-50/50 opacity-80'
                }`}
              >
                <div>
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <input
                        type="checkbox"
                        checked={isPlanSelected}
                        onChange={() =>
                          setSelectedPlanIds((prev) => toggleIdInList(prev, plan.id))
                        }
                        aria-label={`Select plan ${plan.name}`}
                        className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                      />
                      <span className="font-mono text-[10px] font-bold text-gray-500 bg-gray-100 px-2 py-0.5 rounded border border-gray-200">
                        {plan.code}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          plan.scope === 'BRANCH'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {plan.scope === 'BRANCH' ? (plan.branch?.name ? `Branch: ${plan.branch.name}` : 'Branch Plan') : 'Global Plan'}
                      </span>
                      {plan.badge && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded-full shadow-xs">
                          {plan.badge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(plan)}
                        disabled={togglingId === plan.id}
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border cursor-pointer transition-all ${
                          isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
                        }`}
                        title="Click to toggle Active/Inactive"
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-600' : 'bg-gray-400'}`}></span>
                        {isActive ? 'Active (Live)' : 'Inactive'}
                      </button>
                    </div>
                  </div>

                  {/* Plan Name & Price */}
                  <h3 className="text-base font-bold text-gray-900 tracking-tight">{plan.name}</h3>
                  <p className="text-xs text-gray-500 mt-1 line-clamp-2 leading-relaxed">
                    {plan.description || 'No description provided.'}
                  </p>

                  <div className="my-4 p-3.5 bg-gray-50 rounded-xl border border-gray-100">
                    <PriceDisplay
                      item={plan}
                      suffix="/ term"
                      size="xl"
                      priceClassName="text-gray-950"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-emerald-800 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-emerald-700" />
                        {formatDuration(plan.durationDays)}
                      </span>
                      <span className="text-gray-300">•</span>
                      <span className="text-gray-600">
                        Up to <strong>{plan.maxExams}</strong> exams
                      </span>
                    </div>
                  </div>

                  {/* Badges */}
                  <div className="flex flex-wrap gap-1.5 mb-4 text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium ${
                        plan.hasNotesAccess
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                          : 'bg-amber-50 text-amber-700 border border-amber-100'
                      }`}
                    >
                      <BookOpen className="w-3 h-3" />
                      {plan.hasNotesAccess ? 'Notes Access' : 'No Notes'}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100 font-medium">
                      <Users className="w-3 h-3" />
                      {plan._count?.subscriptions || 0} Subscribed
                    </span>
                  </div>

                  {/* Features List */}
                  {featureItems.length > 0 && (
                    <div className="border-t border-gray-100 pt-3 space-y-2 text-xs">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Features Included:</p>
                      {featureItems.slice(0, 5).map((feat, fIdx) => (
                        <div key={fIdx} className="flex items-start gap-2 text-gray-600">
                          <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 mt-0.5" />
                          <span className="line-clamp-1">{feat}</span>
                        </div>
                      ))}
                      {featureItems.length > 5 && (
                        <p className="text-[11px] text-gray-400 italic">+{featureItems.length - 5} more privileges</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="pt-5 mt-4 border-t border-gray-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(plan)}
                    disabled={togglingId === plan.id}
                    className="p-2 rounded-lg text-gray-600 hover:text-emerald-700 hover:bg-emerald-50 border border-gray-200 transition-all text-xs flex items-center gap-1"
                    title={isActive ? 'Deactivate Plan' : 'Activate Plan'}
                  >
                    <Power className={`w-3.5 h-3.5 ${isActive ? 'text-emerald-600' : 'text-gray-400'}`} />
                    <span className="text-[11px] font-medium">{isActive ? 'Disable' : 'Enable'}</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenEdit(plan)}
                      className="text-xs flex items-center gap-1 px-2.5 py-1.5"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-gray-600" />
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleDeletePlanClick(plan)}
                      className="text-xs p-1.5"
                      title="Delete Plan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL: CREATE SUBSCRIPTION PLAN */}
      {/* ============================================================ */}
      <Modal
        isOpen={showCreateModal}
        open={showCreateModal}
        onClose={() => !creating && setShowCreateModal(false)}
        title="Create New Subscription Plan"
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreatePlan} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-gray-700 mb-1">
                Plan Scope
              </label>
              {isBranchAdmin ? (
                <div className="p-2.5 rounded-lg border border-purple-200 bg-purple-50 text-purple-900 font-semibold">
                  Branch Exclusive Plan (Your Branch Only)
                </div>
              ) : (
                <select
                  value={form.scope || 'GLOBAL'}
                  onChange={(e) => setForm({ ...form, scope: e.target.value, branchId: '' })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-semibold"
                >
                  <option value="GLOBAL">GLOBAL (Available across platform)</option>
                  <option value="BRANCH">BRANCH (Specific Branch Only)</option>
                </select>
              )}
            </div>

            {isGlobalAdmin && form.scope === 'BRANCH' && (
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Target Branch <span className="text-red-500">*</span>
                </label>
                <select
                  required
                  value={form.branchId}
                  onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-semibold"
                >
                  <option value="" disabled>Select Branch...</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name} ({b.branchCode})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block font-bold text-gray-700 mb-1">
                Plan Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Standard Academic Plan"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600 font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">
                Plan Code (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. PLAN-STANDARD (auto-generated if empty)"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-gray-700 mb-1 flex items-center justify-between">
                <span>Plan Badge / Tag Label (Optional)</span>
                <span className="text-[11px] font-normal text-emerald-800">Shows on live /pricing and plan cards</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder="e.g. Most Valuable, Most Popular, Best Value, Recommended..."
                  value={form.badge}
                  onChange={(e) => setForm({ ...form, badge: e.target.value })}
                  className="flex-1 p-2.5 rounded-lg border border-gray-300 text-xs font-semibold focus:ring-1 focus:ring-emerald-600"
                />
                {form.badge && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, badge: '' })}
                    className="px-2.5 py-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg border border-gray-200 transition-colors"
                  >
                    Clear Tag
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                <span className="text-[10px] text-gray-400 font-medium">Quick Suggestions:</span>
                {['Most Valuable', 'Most Popular', 'Best Value', 'Recommended', 'Bestseller', 'Top Choice'].map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setForm({ ...form, badge: tag })}
                    className={`text-[11px] px-2.5 py-0.5 rounded-full border transition-all ${
                      form.badge === tag
                        ? 'bg-emerald-700 text-white border-emerald-700 font-bold shadow-xs'
                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100 hover:text-gray-900'
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-2">
              <PricingFieldsGroup
                values={form}
                onChange={setForm}
                priceLabel="Plan Selling Price (₹ INR)"
                priceRequired
                suffix="/ term"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-gray-700 mb-1">
                Max Exam Attempts Allowed
              </label>
              <input
                type="number"
                min="1"
                placeholder="50"
                value={form.maxExams}
                onChange={(e) => setForm({ ...form, maxExams: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-medium"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-gray-700 mb-1">
                Duration (Days) <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  required
                  min="1"
                  placeholder="90"
                  value={form.durationDays}
                  onChange={(e) => setForm({ ...form, durationDays: e.target.value })}
                  className="w-32 p-2.5 rounded-lg border border-gray-300 text-xs font-bold text-center"
                />
                <div className="flex flex-wrap gap-1.5 flex-1">
                  {[
                    { label: '30 Days (1 Mo)', val: '30' },
                    { label: '90 Days (3 Mo)', val: '90' },
                    { label: '180 Days (6 Mo)', val: '180' },
                    { label: '365 Days (1 Yr)', val: '365' },
                  ].map((preset) => (
                    <button
                      key={preset.val}
                      type="button"
                      onClick={() => setForm({ ...form, durationDays: preset.val })}
                      className={`px-2.5 py-1.5 rounded-md border text-xs font-medium transition-all ${
                        form.durationDays === preset.val
                          ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="md:col-span-2 flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-200">
              <div>
                <p className="font-bold text-gray-800 text-xs">LMS Notes & Study Materials Access</p>
                <p className="text-[11px] text-gray-500">Allow enrolled students with this plan to download PDF notes.</p>
              </div>
              <input
                type="checkbox"
                checked={form.hasNotesAccess}
                onChange={(e) => setForm({ ...form, hasNotesAccess: e.target.checked })}
                className="w-5 h-5 text-emerald-600 rounded border-gray-300 cursor-pointer"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-gray-700 mb-1">
                Plan Description
              </label>
              <textarea
                rows={2}
                placeholder="Brief summary explaining who this subscription tier is intended for..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-bold text-gray-700 mb-1">
                Plan Highlights & Privileges (One per line)
              </label>
              <textarea
                rows={4}
                placeholder="Full Course Notes Access&#10;Up to 50 Online Exams&#10;Computerized Automatic Evaluation&#10;Faculty Assistance"
                value={form.features}
                onChange={(e) => setForm({ ...form, features: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
              />
              <p className="text-[10px] text-gray-400 mt-1">Each line is displayed with a green checkmark on the public pricing page.</p>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Initial Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-medium"
              >
                <option value="ACTIVE">ACTIVE (Visible on Website)</option>
                <option value="INACTIVE">INACTIVE (Hidden Draft)</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              type="button"
              disabled={creating}
              onClick={() => setShowCreateModal(false)}
            >
              Cancel
            </Button>
            <Button size="sm" type="submit" loading={creating}>
              Create & Publish Plan
            </Button>
          </div>
        </form>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL: EDIT SUBSCRIPTION PLAN */}
      {/* ============================================================ */}
      <Modal
        isOpen={Boolean(editingPlan)}
        open={Boolean(editingPlan)}
        onClose={() => !updating && setEditingPlan(null)}
        title={`Edit Plan: ${editingPlan?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        {editingPlan && (
          <form onSubmit={handleUpdatePlan} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Plan Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={editingPlan.name}
                  onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Plan Code
                </label>
                <input
                  type="text"
                  value={editingPlan.code}
                  onChange={(e) => setEditingPlan({ ...editingPlan, code: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-gray-700 mb-1 flex items-center justify-between">
                  <span>Plan Badge / Tag Label (Optional)</span>
                  <span className="text-[11px] font-normal text-emerald-800">Shows on live /pricing and plan cards</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Most Valuable, Most Popular, Best Value, Recommended..."
                    value={editingPlan.badge}
                    onChange={(e) => setEditingPlan({ ...editingPlan, badge: e.target.value })}
                    className="flex-1 p-2.5 rounded-lg border border-gray-300 text-xs font-semibold focus:ring-1 focus:ring-emerald-600"
                  />
                  {editingPlan.badge && (
                    <button
                      type="button"
                      onClick={() => setEditingPlan({ ...editingPlan, badge: '' })}
                      className="px-2.5 py-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg border border-gray-200 transition-colors"
                    >
                      Clear Tag
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                  <span className="text-[10px] text-gray-400 font-medium">Quick Suggestions:</span>
                  {['Most Valuable', 'Most Popular', 'Best Value', 'Recommended', 'Bestseller', 'Top Choice'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setEditingPlan({ ...editingPlan, badge: tag })}
                      className={`text-[11px] px-2.5 py-0.5 rounded-full border transition-all ${
                        editingPlan.badge === tag
                          ? 'bg-emerald-700 text-white border-emerald-700 font-bold shadow-xs'
                          : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100 hover:text-gray-900'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <PricingFieldsGroup
                  values={editingPlan}
                  onChange={setEditingPlan}
                  priceLabel="Plan Selling Price (₹ INR)"
                  priceRequired
                  suffix="/ term"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-gray-700 mb-1">
                  Max Exam Attempts Allowed
                </label>
                <input
                  type="number"
                  min="1"
                  value={editingPlan.maxExams}
                  onChange={(e) => setEditingPlan({ ...editingPlan, maxExams: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-medium"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-gray-700 mb-1">
                  Duration (Days) <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    required
                    min="1"
                    value={editingPlan.durationDays}
                    onChange={(e) => setEditingPlan({ ...editingPlan, durationDays: e.target.value })}
                    className="w-32 p-2.5 rounded-lg border border-gray-300 text-xs font-bold text-center"
                  />
                  <div className="flex flex-wrap gap-1.5 flex-1">
                    {[
                      { label: '30 Days (1 Mo)', val: '30' },
                      { label: '90 Days (3 Mo)', val: '90' },
                      { label: '180 Days (6 Mo)', val: '180' },
                      { label: '365 Days (1 Yr)', val: '365' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => setEditingPlan({ ...editingPlan, durationDays: preset.val })}
                        className={`px-2.5 py-1.5 rounded-md border text-xs font-medium transition-all ${
                          editingPlan.durationDays === preset.val
                            ? 'bg-emerald-700 text-white border-emerald-700 shadow-xs'
                            : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="md:col-span-2 flex items-center justify-between p-3.5 bg-gray-50 rounded-xl border border-gray-200">
                <div>
                  <p className="font-bold text-gray-800 text-xs">LMS Notes & Study Materials Access</p>
                  <p className="text-[11px] text-gray-500">Allow enrolled students with this plan to download PDF notes.</p>
                </div>
                <input
                  type="checkbox"
                  checked={editingPlan.hasNotesAccess}
                  onChange={(e) => setEditingPlan({ ...editingPlan, hasNotesAccess: e.target.checked })}
                  className="w-5 h-5 text-emerald-600 rounded border-gray-300 cursor-pointer"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-gray-700 mb-1">
                  Plan Description
                </label>
                <textarea
                  rows={2}
                  value={editingPlan.description}
                  onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-gray-700 mb-1">
                  Plan Highlights & Privileges (One per line)
                </label>
                <textarea
                  rows={4}
                  value={editingPlan.features}
                  onChange={(e) => setEditingPlan({ ...editingPlan, features: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs font-mono focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Status</label>
                <select
                  value={editingPlan.status}
                  onChange={(e) => setEditingPlan({ ...editingPlan, status: e.target.value })}
                  className="w-full p-2.5 rounded-lg border border-gray-300 text-xs bg-white font-medium"
                >
                  <option value="ACTIVE">ACTIVE (Visible on Website)</option>
                  <option value="INACTIVE">INACTIVE (Hidden Draft)</option>
                </select>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                disabled={updating}
                onClick={() => setEditingPlan(null)}
              >
                Cancel
              </Button>
              <Button size="sm" type="submit" loading={updating}>
                Save Plan Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* BULK PLAN DELETION MODAL */}
      {bulkDeleteOpen && (
        <DeleteConfirmModal
          isOpen={bulkDeleteOpen}
          onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
          onConfirm={handleBulkDeletePlans}
          title={`Bulk Delete ${selectedPlanIds.length} Subscription Plan${selectedPlanIds.length === 1 ? '' : 's'}`}
          itemName={`${selectedPlanIds.length} selected subscription plan(s)`}
          itemType="subscription plans"
          warningText={`Deleting ${selectedPlanIds.length} selected subscription plan(s) will remove or archive them according to institutional retention rules.`}
          loading={bulkDeleting}
        />
      )}

      {/* PLAN DELETION MODAL WITH TIME OPTION */}
      {deleteModalOpen && planToDelete && (
        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          onClose={() => {
            setDeleteModalOpen(false);
            setPlanToDelete(null);
          }}
          onConfirm={handleConfirmDeletePlan}
          title="Delete Subscription Tier"
          itemName={`${planToDelete.name} (${planToDelete.code || 'Plan'})`}
          itemType="plan"
          warningText="Deleting this plan will remove or archive it according to institutional retention rules."
          loading={deleteLoading}
        />
      )}

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType="plans"
        title="Bulk Upload Subscription Plans (Excel / CSV)"
        existingCount={plans.length}
        itemLabel="plans"
        onSuccess={loadPlans}
      />
    </div>
  );
}
