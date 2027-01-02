// ============================================================
// LSC ExamHub - Global & Branch Announcements Management
// Supports Global Frontend, Branch & Role Targeting, Schedules,
// Announcement Image Upload/URL, and Rich Text Formatting
// ============================================================

'use client';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import notify from '../../../lib/notify';
import {
  Plus,
  Search,
  Globe,
  Building2,
  Edit,
  Trash2,
  Loader2,
  RefreshCw,
  Eye,
  Megaphone,
  Check,
  ShieldAlert,
  Clock,
  LogIn,
  Users,
  Image as ImageIcon,
  Upload,
  X,
} from 'lucide-react';
import api from '../../../lib/api';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import DeleteConfirmModal from '../../../components/ui/DeleteConfirmModal';
import BulkActionBar from '../../../components/ui/BulkActionBar';
import { toggleIdInList, toggleAllInList, executeBulkDelete } from '../../../lib/bulkDelete';
import AnnouncementRichContent, {
  resolveAnnouncementImageUrl,
} from '../../../components/ui/AnnouncementRichContent';
import { analyzeLinkSafety, inspectTextForVulgarLinks } from '../../../lib/linkSafety';
import { useAuth } from '../../../context/AuthContext';

const BulkUploadModal = dynamic(() => import('../../../components/ui/BulkUploadModal'), { ssr: false });
const AnnouncementRichEditor = dynamic(() => import('../../../components/ui/AnnouncementRichEditor'), {
  ssr: false,
  loading: () => <div className="h-44 w-full rounded-xl bg-gray-100 animate-pulse border border-gray-200" />,
});

const POST_CATEGORIES = [
  'ANNOUNCEMENT',
  'NOTICE',
  'EVENT',
  'EXAM_ANNOUNCEMENT',
  'COURSE_ANNOUNCEMENT',
  'STUDENT_NOTICE',
  'EDUCATIONAL_POST',
  'BRANCH_NEWS',
];

const SUPER_ADMIN_ROLE_OPTIONS = [
  { key: 'BRANCH_ADMIN', label: 'Branch Admin' },
  { key: 'STUDENT', label: 'Student' },
  { key: 'TEACHER', label: 'Teacher' },
  { key: 'STAFF', label: 'Staff' },
];

const BRANCH_ADMIN_ROLE_OPTIONS = [
  { key: 'STUDENT', label: 'Students' },
  { key: 'TEACHER', label: 'Teachers' },
  { key: 'STAFF', label: 'Staff' },
];

function convertMinutesToFriendlyUnit(mins) {
  const num = parseInt(mins, 10);
  if (isNaN(num) || num < 1) return { intervalValue: '30', intervalUnit: 'MINUTES' };
  if (num % 1440 === 0) return { intervalValue: String(num / 1440), intervalUnit: 'DAYS' };
  if (num % 60 === 0) return { intervalValue: String(num / 60), intervalUnit: 'HOURS' };
  return { intervalValue: String(num), intervalUnit: 'MINUTES' };
}

function convertFriendlyUnitToMinutes(val, unit) {
  const num = parseInt(val, 10);
  if (isNaN(num) || num < 1) return null;
  if (unit === 'DAYS') return num * 1440;
  if (unit === 'HOURS') return num * 60;
  return num;
}

function formatIntervalLabel(mins) {
  const { intervalValue, intervalUnit } = convertMinutesToFriendlyUnit(mins);
  const unitLabel =
    intervalUnit === 'DAYS'
      ? Number(intervalValue) === 1
        ? 'day'
        : 'days'
      : intervalUnit === 'HOURS'
      ? Number(intervalValue) === 1
        ? 'hour'
        : 'hours'
      : Number(intervalValue) === 1
      ? 'minute'
      : 'minutes';
  return `Every ${intervalValue} ${unitLabel}`;
}

function formatTargetRoleLabels(roles = [], scope = 'BRANCH') {
  if (!Array.isArray(roles) || roles.length === 0 || roles.includes('ALL')) {
    return scope === 'GLOBAL' ? 'Everyone (All Roles)' : 'All Branch Members';
  }
  const map = {
    PUBLIC: 'Public Frontend',
    BRANCH_ADMIN: 'Branch Admin',
    STUDENT: 'Students',
    TEACHER: 'Teachers',
    STAFF: 'Staff',
    BRANCH_STAFF: 'Staff',
    EXAM_CONTROLLER: 'Exam Controllers',
    ADMIN: 'Admins',
    SUPER_ADMIN: 'Super Admin',
  };
  return roles.map((r) => map[r] || r).join(', ');
}

export default function AdminPostsPage() {
  const { user } = useAuth();
  const isSuperAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const isBranchAdmin = user?.role === 'BRANCH_ADMIN';

  const [posts, setPosts] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [selectedPostIds, setSelectedPostIds] = useState([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [bulkUploadOpen, setBulkUploadOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [previewPost, setPreviewPost] = useState(null);
  const [selectedPost, setSelectedPost] = useState(null);

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [postToDelete, setPostToDelete] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Form states
  const [formLoading, setFormLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const buildInitialForm = useCallback(
    () => ({
      title: '',
      slug: '',
      content: '',
      featuredImage: '',
      category: 'ANNOUNCEMENT',
      status: 'ACTIVE',
      // Audience configuration
      audienceMode: isSuperAdmin ? 'GLOBAL_FRONTEND' : 'BRANCH_TARGETED', // GLOBAL_FRONTEND | BRANCH_TARGETED
      branchId: '', // '' or 'ALL_BRANCHES' or numeric branch id
      targetAllMembers: true,
      targetRoles: isSuperAdmin ? ['BRANCH_ADMIN', 'STUDENT', 'TEACHER', 'STAFF'] : ['STUDENT', 'TEACHER', 'STAFF'],
      // Schedule configuration
      displayMode: 'EVERY_LOGIN', // EVERY_LOGIN | TIME_INTERVAL
      intervalValue: '30',
      intervalUnit: 'MINUTES',
    }),
    [isSuperAdmin]
  );

  const [formData, setFormData] = useState(buildInitialForm);

  const loadPostsAndBranches = useCallback(async () => {
    try {
      setLoading(true);
      const requests = [api.get('/posts?limit=100')];
      if (isSuperAdmin) {
        requests.push(api.get('/branches?limit=500').catch(() => ({ data: [] })));
      }
      const [postsRes, branchesRes] = await Promise.all(requests);
      if (postsRes?.success) {
        const postItems = Array.isArray(postsRes.data)
          ? postsRes.data
          : Array.isArray(postsRes.data?.items)
          ? postsRes.data.items
          : [];
        setPosts(postItems);
      }
      if (branchesRes?.success) {
        const branchItems = Array.isArray(branchesRes.data)
          ? branchesRes.data
          : Array.isArray(branchesRes.data?.items)
          ? branchesRes.data.items
          : [];
        setBranches(branchItems.filter((b) => b.status === 'ACTIVE'));
      }
    } catch (err) {
      console.error('Failed to load announcements:', err);
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    loadPostsAndBranches();
  }, [loadPostsAndBranches]);

  const handleTitleChange = (e) => {
    const val = e.target.value;
    const generatedSlug = val
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');

    setFormData((prev) => ({
      ...prev,
      title: val,
      slug: generatedSlug,
    }));
  };

  const openCreateModal = () => {
    setFormData(buildInitialForm());
    setFormError('');
    setFormSuccess('');
    setCreateModalOpen(true);
  };

  const openEditModal = (post) => {
    setSelectedPost(post);
    const parsedRoles = Array.isArray(post.targetRoles) && post.targetRoles.length > 0 ? post.targetRoles : ['ALL'];
    const isAll = parsedRoles.includes('ALL');
    const roleOptions = isSuperAdmin ? SUPER_ADMIN_ROLE_OPTIONS : BRANCH_ADMIN_ROLE_OPTIONS;
    const resolvedRoles = isAll ? roleOptions.map((o) => o.key) : parsedRoles;
    const { intervalValue, intervalUnit } = convertMinutesToFriendlyUnit(post.displayIntervalMinutes || 30);

    let audienceMode = 'BRANCH_TARGETED';
    let branchVal = post.branchId ? String(post.branchId) : '';
    if (isSuperAdmin && post.scope === 'GLOBAL') {
      if (post.showOnPublicFrontend) {
        audienceMode = 'GLOBAL_FRONTEND';
        branchVal = '';
      } else {
        audienceMode = 'BRANCH_TARGETED';
        branchVal = 'ALL_BRANCHES';
      }
    }

    setFormData({
      title: post.title || '',
      slug: post.slug || '',
      content: post.content || '',
      featuredImage: post.featuredImage || '',
      category: post.category || 'ANNOUNCEMENT',
      status: post.status === 'PUBLISHED' ? 'ACTIVE' : post.status || 'ACTIVE',
      audienceMode,
      branchId: branchVal,
      targetAllMembers: isAll,
      targetRoles: resolvedRoles,
      displayMode: post.displayMode === 'TIME_INTERVAL' ? 'TIME_INTERVAL' : 'EVERY_LOGIN',
      intervalValue,
      intervalUnit,
    });
    setFormError('');
    setFormSuccess('');
    setEditModalOpen(true);
  };

  const handleImageFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    setFormError('');
    try {
      const fd = new FormData();
      fd.append('announcementImage', file);
      const res = await api.post('/posts/upload-image', fd);
      if (res?.success && res?.data?.url) {
        setFormData((prev) => ({ ...prev, featuredImage: res.data.url }));
      } else {
        setFormError(res?.message || 'Image upload failed.');
      }
    } catch (err) {
      setFormError(err.message || 'Failed to upload image.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const toggleRoleOption = (roleKey) => {
    const roleOptions = isSuperAdmin ? SUPER_ADMIN_ROLE_OPTIONS : BRANCH_ADMIN_ROLE_OPTIONS;
    setFormData((prev) => {
      const current = prev.targetRoles || [];
      const exists = current.includes(roleKey);
      const updated = exists ? current.filter((r) => r !== roleKey) : [...current, roleKey];
      const allChecked = roleOptions.every((opt) => updated.includes(opt.key));
      return {
        ...prev,
        targetRoles: updated,
        targetAllMembers: allChecked,
      };
    });
  };

  const toggleAllMembers = (checked) => {
    const roleOptions = isSuperAdmin ? SUPER_ADMIN_ROLE_OPTIONS : BRANCH_ADMIN_ROLE_OPTIONS;
    setFormData((prev) => ({
      ...prev,
      targetAllMembers: checked,
      targetRoles: checked ? roleOptions.map((o) => o.key) : [],
    }));
  };

  const buildSubmissionPayload = () => {
    const plainContent = String(formData.content || '')
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;|\u200B/g, '')
      .trim();
    const hasImage = Boolean(formData.featuredImage && formData.featuredImage.trim());

    if (!formData.title.trim()) {
      throw new Error('Please enter an announcement title.');
    }
    if (!plainContent && !hasImage) {
      throw new Error('Please write formatted announcement text OR upload/attach an image.');
    }
    if (hasImage) {
      const imgSafety = analyzeLinkSafety(formData.featuredImage.trim());
      if (!imgSafety.safe) {
        throw new Error(imgSafety.reason || 'Vulgar or inappropriate image link automatically rejected.');
      }
    }
    const contentSafety = inspectTextForVulgarLinks(`${formData.title || ''} ${formData.content || ''}`);
    if (!contentSafety.safe) {
      throw new Error(contentSafety.reason || 'Vulgar or inappropriate link inside announcement content automatically rejected.');
    }

    let intervalMinutes = null;
    if (formData.displayMode === 'TIME_INTERVAL') {
      intervalMinutes = convertFriendlyUnitToMinutes(formData.intervalValue, formData.intervalUnit);
      if (!intervalMinutes || intervalMinutes < 1) {
        throw new Error('Please enter a valid positive time interval.');
      }
    }

    let scope = 'BRANCH';
    let branchId = null;
    let showOnPublicFrontend = false;
    let targetRolesPayload = ['ALL'];

    if (isSuperAdmin) {
      if (formData.audienceMode === 'GLOBAL_FRONTEND') {
        scope = 'GLOBAL';
        branchId = null;
        showOnPublicFrontend = true;
        targetRolesPayload = ['ALL'];
      } else {
        if (!formData.targetAllMembers && (!formData.targetRoles || formData.targetRoles.length === 0)) {
          throw new Error('Please select at least one target member role or "All Members".');
        }
        targetRolesPayload = formData.targetAllMembers ? ['ALL'] : formData.targetRoles;

        if (formData.branchId === 'ALL_BRANCHES') {
          scope = 'GLOBAL';
          branchId = null;
          showOnPublicFrontend = false;
        } else {
          if (!formData.branchId) {
            throw new Error('Please select a target branch or choose "All Branches".');
          }
          scope = 'BRANCH';
          branchId = parseInt(formData.branchId, 10);
          showOnPublicFrontend = false;
        }
      }
    } else {
      scope = 'BRANCH';
      showOnPublicFrontend = false;
      if (!formData.targetAllMembers && (!formData.targetRoles || formData.targetRoles.length === 0)) {
        throw new Error('Please select Students, Staff, Teachers, or All Members of your branch.');
      }
      targetRolesPayload = formData.targetAllMembers ? ['ALL'] : formData.targetRoles;
    }

    return {
      title: formData.title.trim(),
      slug: formData.slug,
      content: formData.content || '',
      featuredImage: formData.featuredImage ? formData.featuredImage.trim() : null,
      category: formData.category,
      status: formData.status,
      scope,
      branchId,
      showOnPublicFrontend,
      targetRoles: targetRolesPayload,
      displayMode: formData.displayMode,
      displayIntervalMinutes: intervalMinutes,
    };
  };

  const handleCreatePost = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormLoading(true);

    try {
      const payload = buildSubmissionPayload();
      const res = await api.post('/posts', payload);
      if (res?.success) {
        if (res.data) {
          setPosts((prev) => [res.data, ...prev.filter((p) => p.id !== res.data.id)]);
        }
        setFormSuccess('Announcement published successfully!');
        setCreateModalOpen(false);
        await loadPostsAndBranches();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('lsc:announcements-updated'));
        }
      } else {
        setFormError(res?.message || 'Failed to publish announcement.');
      }
    } catch (err) {
      setFormError(err.message || 'Error publishing announcement.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleUpdatePost = async (e) => {
    e.preventDefault();
    if (!selectedPost) return;
    setFormError('');
    setFormLoading(true);

    try {
      const payload = buildSubmissionPayload();
      const res = await api.patch(`/posts/${selectedPost.id}`, payload);
      if (res?.success) {
        if (res.data) {
          setPosts((prev) => prev.map((p) => (p.id === res.data.id ? res.data : p)));
        }
        setFormSuccess('Announcement updated successfully!');
        setEditModalOpen(false);
        await loadPostsAndBranches();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('lsc:announcements-updated'));
        }
      } else {
        setFormError(res?.message || 'Failed to update announcement.');
      }
    } catch (err) {
      setFormError(err.message || 'Error updating announcement.');
    } finally {
      setFormLoading(false);
    }
  };

  const handleDeletePostClick = (post) => {
    setPostToDelete(post);
    setDeleteModalOpen(true);
  };

  const handleConfirmDeletePost = async ({ timeOption, scheduledAt, reason }) => {
    if (!postToDelete) return;
    setDeleteLoading(true);
    try {
      const res = await api.delete(`/posts/${postToDelete.id}`, {
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        setDeleteModalOpen(false);
        setPostToDelete(null);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('lsc:announcements-updated'));
        }
        loadPostsAndBranches();
      } else {
        notify(res?.message || 'Failed to delete announcement.');
      }
    } catch (err) {
      notify(err.message || 'Error deleting announcement.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const filteredPosts = posts.filter((p) => {
    const plain = String(p.content || '').replace(/<[^>]*>/g, ' ').toLowerCase();
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      plain.includes(searchQuery.toLowerCase());
    const matchesCategory = categoryFilter === 'ALL' || p.category === categoryFilter;
    const matchesScope = scopeFilter === 'ALL' || p.scope === scopeFilter;
    return matchesSearch && matchesCategory && matchesScope;
  });

  const canBulkDeletePosts = isSuperAdmin || isBranchAdmin;
  const selectablePostIds = canBulkDeletePosts
    ? filteredPosts
        .filter((p) => isSuperAdmin || (p.scope !== 'GLOBAL' && Number(p.branchId) === Number(user?.branchId)))
        .map((p) => p.id)
    : [];

  const handleBulkDeletePosts = async ({ timeOption, scheduledAt, reason }) => {
    if (selectedPostIds.length === 0) return;
    setBulkDeleting(true);
    try {
      const res = await executeBulkDelete({
        entityType: 'posts',
        ids: selectedPostIds,
        timeOption,
        scheduledAt,
        reason,
      });
      if (res?.success) {
        notify(res.message || 'Selected announcements deleted.');
        setBulkDeleteOpen(false);
        setSelectedPostIds([]);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('lsc:announcements-updated'));
        }
        loadPostsAndBranches();
      } else {
        notify(res?.message || 'Bulk deletion failed.');
      }
    } catch (err) {
      notify(err.message || 'Error deleting selected announcements.');
    } finally {
      setBulkDeleting(false);
    }
  };

  const renderFormFields = (isEditMode) => {
    const roleOptions = isSuperAdmin ? SUPER_ADMIN_ROLE_OPTIONS : BRANCH_ADMIN_ROLE_OPTIONS;

    return (
      <>
        {formError && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 flex-shrink-0" />
            <span>{formError}</span>
          </div>
        )}
        {formSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-2">
            <Check className="w-4 h-4 flex-shrink-0" />
            <span>{formSuccess}</span>
          </div>
        )}

        {/* Title & Category */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block font-semibold text-gray-700 mb-1">Announcement Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Important Schedule / Exam Notice"
              value={formData.title}
              onChange={isEditMode ? (e) => setFormData({ ...formData, title: e.target.value }) : handleTitleChange}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-emerald-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block font-semibold text-gray-700 mb-1">Category</label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-1 focus:ring-emerald-600 bg-white"
            >
              {POST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Audience Targeting Section */}
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-gray-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-emerald-700" />
              Target Audience &amp; Scope
            </span>
            {isBranchAdmin && user?.branch && (
              <Badge variant="success" size="sm">
                Branch: {user.branch.name}
              </Badge>
            )}
          </div>

          {isSuperAdmin ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, audienceMode: 'GLOBAL_FRONTEND', branchId: '' }))}
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    formData.audienceMode === 'GLOBAL_FRONTEND'
                      ? 'bg-purple-50 border-purple-400 ring-1 ring-purple-400 text-purple-950'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <p className="font-bold flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-purple-700" />
                    Global on Frontend
                  </p>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    Visible across the public frontend &amp; all logged-in users.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      audienceMode: 'BRANCH_TARGETED',
                      branchId: prev.branchId || (branches[0]?.id ? String(branches[0].id) : 'ALL_BRANCHES'),
                    }))
                  }
                  className={`p-2.5 rounded-lg border text-left transition-all ${
                    formData.audienceMode === 'BRANCH_TARGETED'
                      ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 text-emerald-950'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <p className="font-bold flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                    Selected Branch / Roles
                  </p>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    Target Branch Admin, Student, Teacher, Staff or all branch members.
                  </p>
                </button>
              </div>

              {formData.audienceMode === 'BRANCH_TARGETED' && (
                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block font-semibold text-gray-700 mb-1">Select Branch *</label>
                    <select
                      value={formData.branchId}
                      onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs focus:ring-1 focus:ring-emerald-600"
                    >
                      <option value="" disabled>-- Choose Branch --</option>
                      <option value="ALL_BRANCHES">All Branches (Filter by Selected Roles)</option>
                      {branches.map((b) => (
                        <option key={b.id} value={String(b.id)}>
                          {b.name} ({b.branchCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-semibold text-gray-700">Select Target Members *</span>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full">
                        <input
                          type="checkbox"
                          checked={formData.targetAllMembers}
                          onChange={(e) => toggleAllMembers(e.target.checked)}
                          className="rounded text-emerald-700 focus:ring-emerald-600"
                        />
                        All Members (Branch Admin, Student, Teacher, Staff)
                      </label>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {roleOptions.map((opt) => (
                        <label
                          key={opt.key}
                          className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-xs transition-all ${
                            formData.targetRoles.includes(opt.key)
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                              : 'bg-white border-gray-200 text-gray-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={formData.targetRoles.includes(opt.key)}
                            onChange={() => toggleRoleOption(opt.key)}
                            className="rounded text-emerald-700 focus:ring-emerald-600"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-semibold text-gray-700">Select Branch Members *</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2.5 py-1 rounded-full">
                  <input
                    type="checkbox"
                    checked={formData.targetAllMembers}
                    onChange={(e) => toggleAllMembers(e.target.checked)}
                    className="rounded text-emerald-700 focus:ring-emerald-600"
                  />
                  All Members of My Branch
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {roleOptions.map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-xs transition-all ${
                      formData.targetRoles.includes(opt.key)
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                        : 'bg-white border-gray-200 text-gray-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={formData.targetRoles.includes(opt.key)}
                      onChange={() => toggleRoleOption(opt.key)}
                      className="rounded text-emerald-700 focus:ring-emerald-600"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Display Frequency Schedule */}
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
          <span className="font-bold text-gray-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-emerald-700" />
            Display Timing Schedule
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setFormData({ ...formData, displayMode: 'EVERY_LOGIN' })}
              className={`p-2.5 rounded-lg border text-left transition-all ${
                formData.displayMode === 'EVERY_LOGIN'
                  ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500 text-emerald-950'
                  : 'bg-white border-gray-200 text-gray-700'
              }`}
            >
              <p className="font-bold flex items-center gap-1.5">
                <LogIn className="w-3.5 h-3.5 text-emerald-700" />
                Show at Every Login
              </p>
              <p className="text-[11px] text-gray-600 mt-0.5">
                Displays automatically each time a targeted user logs in.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFormData({ ...formData, displayMode: 'TIME_INTERVAL' })}
              className={`p-2.5 rounded-lg border text-left transition-all ${
                formData.displayMode === 'TIME_INTERVAL'
                  ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500 text-blue-950'
                  : 'bg-white border-gray-200 text-gray-700'
              }`}
            >
              <p className="font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-700" />
                Show at Time Interval
              </p>
              <p className="text-[11px] text-gray-600 mt-0.5">
                Re-displays after a custom repeating interval (minutes/hours/days).
              </p>
            </button>
          </div>

          {formData.displayMode === 'TIME_INTERVAL' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 bg-white p-2.5 rounded-lg border border-blue-200">
              <span className="font-semibold text-gray-700">Show every:</span>
              <input
                type="number"
                min="1"
                value={formData.intervalValue}
                onChange={(e) => setFormData({ ...formData, intervalValue: e.target.value })}
                className="w-24 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs font-bold focus:ring-1 focus:ring-blue-600"
              />
              <select
                value={formData.intervalUnit}
                onChange={(e) => setFormData({ ...formData, intervalUnit: e.target.value })}
                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs font-semibold bg-white"
              >
                <option value="MINUTES">Minute(s)</option>
                <option value="HOURS">Hour(s)</option>
                <option value="DAYS">Day(s)</option>
              </select>
            </div>
          )}
        </div>

        {/* Optional Announcement Image */}
        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-bold text-gray-900 flex items-center gap-1.5">
              <ImageIcon className="w-4 h-4 text-emerald-700" />
              Announcement Image (Optional — Image-only or Image + Text)
            </span>
            {formData.featuredImage && (
              <button
                type="button"
                onClick={() => setFormData({ ...formData, featuredImage: '' })}
                className="text-[11px] font-semibold text-red-600 hover:underline flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                Remove Image
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
            <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-dashed border-emerald-400 bg-white hover:bg-emerald-50 text-emerald-800 font-semibold cursor-pointer transition-colors">
              {uploadingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              <span>{uploadingImage ? 'Uploading Image...' : 'Upload Image File (.png, .jpg, .webp)'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageFileUpload}
                className="hidden"
              />
            </label>

            <input
              type="text"
              placeholder="Or paste direct image URL (https://...)"
              value={formData.featuredImage}
              onChange={(e) => setFormData({ ...formData, featuredImage: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
            />
          </div>

          {formData.featuredImage && (
            <div className="p-2 bg-white rounded-lg border border-gray-200 flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveAnnouncementImageUrl(formData.featuredImage)}
                alt="Announcement Preview"
                className="max-h-40 rounded-lg object-contain"
              />
            </div>
          )}
        </div>

        {/* Rich Text Formatting Body */}
        <div>
          <label className="block font-semibold text-gray-700 mb-1">
            Formatted Announcement Text {formData.featuredImage ? '(Optional when image uploaded)' : '*'}
          </label>
          <AnnouncementRichEditor
            value={formData.content}
            onChange={(html) => setFormData((prev) => ({ ...prev, content: html }))}
          />
        </div>

        {/* Status selector */}
        {isEditMode && (
          <div>
            <label className="block font-semibold text-gray-700 mb-1">Publish Status</label>
            <select
              value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              className="w-full sm:w-56 px-3 py-2 border border-gray-300 rounded-lg bg-white text-xs"
            >
              <option value="ACTIVE">ACTIVE / PUBLISHED</option>
              <option value="DRAFT">DRAFT</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </div>
        )}
      </>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black text-gray-950 tracking-tight">
              Posts &amp; Announcements
            </h1>
            {isBranchAdmin && user?.branch && (
              <Badge variant="success" size="sm">
                {user.branch.name.toUpperCase()} SCOPE
              </Badge>
            )}
            {isSuperAdmin && <Badge variant="purple" size="sm">GLOBAL &amp; BRANCH SCOPE</Badge>}
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {isBranchAdmin
              ? `Publish scheduled popups and rich notices to Students, Staff, Teachers, or all members of ${user?.branch?.name || 'your branch'}.`
              : 'Publish global frontend announcements or targeted branch/role popups with custom intervals, images, and rich text.'}
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="outline" size="sm" onClick={loadPostsAndBranches} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={() => setBulkUploadOpen(true)}>
            <Upload className="w-3.5 h-3.5 mr-1.5 text-emerald-700" />
            Bulk Upload (Excel / CSV)
          </Button>
          <Button size="sm" onClick={openCreateModal}>
            <Plus className="w-4 h-4 mr-1.5" />
            Create Announcement
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <Card className="bg-white border-gray-200 shadow-xs p-4">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search announcements by title or content..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-3 flex-wrap w-full md:w-auto">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-semibold text-gray-500">Scope:</span>
              {['ALL', 'GLOBAL', 'BRANCH'].map((s) => (
                <button
                  key={s}
                  onClick={() => setScopeFilter(s)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    scopeFilter === s
                      ? 'bg-gray-900 text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 bg-white focus:ring-1 focus:ring-emerald-500"
            >
              <option value="ALL">All Categories</option>
              {POST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {/* Bulk Action Bar */}
      {canBulkDeletePosts && selectablePostIds.length > 0 && (
        <BulkActionBar
          totalCount={selectablePostIds.length}
          selectedCount={selectedPostIds.filter((id) => selectablePostIds.includes(id)).length}
          allSelected={selectablePostIds.length > 0 && selectablePostIds.every((id) => selectedPostIds.includes(id))}
          onToggleSelectAll={() => setSelectedPostIds((prev) => toggleAllInList(prev, selectablePostIds))}
          onClearSelection={() => setSelectedPostIds([])}
          onDeleteSelected={() => setBulkDeleteOpen(true)}
          itemLabel="announcement"
          loading={bulkDeleting}
        />
      )}

      {/* Posts List */}
      <div className="space-y-3">
        {loading ? (
          <div className="p-12 text-center text-gray-400 bg-white rounded-xl border border-gray-200">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            Loading announcements...
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="p-12 text-center text-gray-400 bg-white rounded-xl border border-gray-200">
            <Megaphone className="w-8 h-8 mx-auto mb-2 text-gray-300" />
            No announcements found for the selected scope and filters.
          </div>
        ) : (
          filteredPosts.map((post) => {
            const isGlobal = post.scope === 'GLOBAL';
            const canModify = isSuperAdmin || (!isGlobal && Number(post.branchId) === Number(user?.branchId));
            const isSelected = selectedPostIds.includes(post.id);
            return (
              <Card
                key={post.id}
                className={`bg-white border-gray-200 shadow-xs hover:border-gray-300 transition-all p-5 ${
                  isSelected ? 'ring-2 ring-red-400 border-red-300' : ''
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  {canModify && (
                    <div className="pt-1 flex-shrink-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => setSelectedPostIds((prev) => toggleIdInList(prev, post.id))}
                        aria-label={`Select announcement ${post.title}`}
                        className="w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-500 cursor-pointer"
                      />
                    </div>
                  )}
                  {post.featuredImage && (
                    <div className="w-full md:w-28 h-20 flex-shrink-0 rounded-lg overflow-hidden border border-gray-200 bg-gray-50 flex items-center justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={resolveAnnouncementImageUrl(post.featuredImage)}
                        alt={post.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-gray-900">{post.title}</h3>
                      <Badge
                        variant={isGlobal ? 'purple' : 'info'}
                        size="sm"
                        className="flex items-center gap-1"
                      >
                        {isGlobal ? <Globe className="w-3 h-3" /> : <Building2 className="w-3 h-3" />}
                        {isGlobal && post.showOnPublicFrontend ? 'GLOBAL FRONTEND' : post.scope}
                      </Badge>
                      {post.branch && (
                        <span className="text-[11px] font-semibold text-gray-700 bg-gray-100 px-2 py-0.5 rounded">
                          {post.branch.name}
                        </span>
                      )}
                      <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        {formatTargetRoleLabels(post.targetRoles, post.scope)}
                      </span>
                      <span className="text-[11px] font-semibold text-blue-800 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded flex items-center gap-1">
                        {post.displayMode === 'TIME_INTERVAL' ? (
                          <>
                            <Clock className="w-3 h-3" />
                            {formatIntervalLabel(post.displayIntervalMinutes)}
                          </>
                        ) : (
                          <>
                            <LogIn className="w-3 h-3" />
                            Every Login
                          </>
                        )}
                      </span>
                      <Badge
                        variant={
                          post.status === 'ACTIVE' || post.status === 'PUBLISHED'
                            ? 'success'
                            : 'warning'
                        }
                        size="sm"
                      >
                        {post.status}
                      </Badge>
                    </div>

                    {post.content ? (
                      <div className="text-xs text-gray-700">
                        <AnnouncementRichContent html={post.content} clamp />
                      </div>
                    ) : (
                      <p className="text-xs italic text-gray-400">Image announcement</p>
                    )}

                    <div className="flex items-center gap-4 text-[11px] text-gray-400 pt-1">
                      <span>Published: {new Date(post.createdAt).toLocaleDateString()}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-start border-t md:border-t-0 pt-3 md:pt-0">
                    <button
                      onClick={() => setPreviewPost(post)}
                      className="p-2 text-gray-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                      title="Preview Popup"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {canModify && (
                      <>
                        <button
                          onClick={() => openEditModal(post)}
                          className="p-2 text-gray-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
                          title="Edit Announcement"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeletePostClick(post)}
                          className="p-2 text-gray-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete Announcement"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* CREATE POST MODAL */}
      <Modal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create Institutional Announcement"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleCreatePost} className="space-y-4 text-xs">
          {renderFormFields(false)}
          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={formLoading || uploadingImage}>
              {formLoading ? 'Publishing...' : 'Publish Announcement'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* EDIT POST MODAL */}
      <Modal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Edit Announcement"
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleUpdatePost} className="space-y-4 text-xs">
          {renderFormFields(true)}
          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" type="button" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={formLoading || uploadingImage}>
              {formLoading ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* PREVIEW ANNOUNCEMENT POPUP MODAL */}
      {previewPost && (
        <Modal
          isOpen={!!previewPost}
          onClose={() => setPreviewPost(null)}
          title={previewPost.title}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={previewPost.scope === 'GLOBAL' ? 'purple' : 'info'} size="sm">
                {previewPost.scope === 'GLOBAL' && previewPost.showOnPublicFrontend
                  ? 'GLOBAL FRONTEND'
                  : previewPost.branch?.name || previewPost.scope}
              </Badge>
              <Badge variant="success" size="sm">
                {formatTargetRoleLabels(previewPost.targetRoles, previewPost.scope)}
              </Badge>
              <Badge variant="default" size="sm">
                {previewPost.displayMode === 'TIME_INTERVAL'
                  ? formatIntervalLabel(previewPost.displayIntervalMinutes)
                  : 'Every Login'}
              </Badge>
            </div>

            {previewPost.featuredImage && (
              <div className="rounded-xl overflow-hidden border border-gray-200 bg-gray-50 flex justify-center p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveAnnouncementImageUrl(previewPost.featuredImage)}
                  alt={previewPost.title}
                  className="max-h-[45vh] object-contain rounded-lg"
                />
              </div>
            )}

            {previewPost.content && (
              <div className="p-3.5 rounded-xl bg-gray-50/70 border border-gray-200">
                <AnnouncementRichContent html={previewPost.content} />
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <Button size="sm" onClick={() => setPreviewPost(null)}>
                Close Preview
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* BULK POST DELETION MODAL */}
      {bulkDeleteOpen && (
        <DeleteConfirmModal
          isOpen={bulkDeleteOpen}
          onClose={() => !bulkDeleting && setBulkDeleteOpen(false)}
          onConfirm={handleBulkDeletePosts}
          title={`Bulk Delete ${selectedPostIds.length} Announcement${selectedPostIds.length === 1 ? '' : 's'}`}
          itemName={`${selectedPostIds.length} selected announcement(s)`}
          itemType="announcements"
          warningText={`Deleting ${selectedPostIds.length} selected announcement(s) will remove them from active popups and notice boards.`}
          loading={bulkDeleting}
        />
      )}

      {/* POST DELETION MODAL */}
      {deleteModalOpen && postToDelete && (
        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          onClose={() => {
            setDeleteModalOpen(false);
            setPostToDelete(null);
          }}
          onConfirm={handleConfirmDeletePost}
          title="Delete Institutional Announcement"
          itemName={`${postToDelete.title} (${postToDelete.category})`}
          itemType="announcement"
          warningText="Deleting this announcement will remove it from active popups and notice boards."
          loading={deleteLoading}
        />
      )}

      <BulkUploadModal
        isOpen={bulkUploadOpen}
        onClose={() => setBulkUploadOpen(false)}
        entityType="posts"
        title="Bulk Upload Posts & Announcements (Excel / CSV)"
        existingCount={posts.length}
        itemLabel="posts"
        contextOptions={{ branches }}
        onSuccess={loadPostsAndBranches}
      />
    </div>
  );
}
