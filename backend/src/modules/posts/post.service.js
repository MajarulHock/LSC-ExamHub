// ============================================================
// LSC ExamHub - Branch & Global Posts Service
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { assertSafeLink, extractUrlsFromText, isSafeLinkForUse } = require('../../utils/linkFilter');

const VALID_STAFF_ROLES = ['BRANCH_STAFF', 'EXAM_CONTROLLER'];
const BRANCH_TARGET_ROLES = ['ALL', 'BRANCH_ADMIN', 'STUDENT', 'TEACHER', 'STAFF', 'BRANCH_STAFF', 'EXAM_CONTROLLER'];
const GLOBAL_TARGET_ROLES = ['ALL', 'PUBLIC', 'SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'STUDENT', 'TEACHER', 'STAFF', 'BRANCH_STAFF', 'EXAM_CONTROLLER'];

function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-');
}

function createHttpError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function parseTargetRoles(raw) {
  if (!raw) return ['ALL'];
  if (Array.isArray(raw)) {
    const clean = raw.map((r) => String(r).trim().toUpperCase()).filter(Boolean);
    return clean.length > 0 ? Array.from(new Set(clean)) : ['ALL'];
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return ['ALL'];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const clean = parsed.map((r) => String(r).trim().toUpperCase()).filter(Boolean);
        return clean.length > 0 ? Array.from(new Set(clean)) : ['ALL'];
      }
    } catch (e) {
      // Fallback to comma-separated format
    }
    const split = trimmed.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean);
    return split.length > 0 ? Array.from(new Set(split)) : ['ALL'];
  }
  return ['ALL'];
}

function normalizeTargetRolesInput(rawRoles, { allowGlobalRoles = false } = {}) {
  const parsed = parseTargetRoles(rawRoles);
  const allowed = allowGlobalRoles ? GLOBAL_TARGET_ROLES : BRANCH_TARGET_ROLES;
  const filtered = parsed.filter((r) => allowed.includes(r));
  if (filtered.length === 0 || filtered.includes('ALL')) {
    return ['ALL'];
  }
  return Array.from(new Set(filtered));
}

function doesRoleMatchTarget(userRole, targetRoles = ['ALL']) {
  const role = String(userRole || '').trim().toUpperCase();
  const normalized = parseTargetRoles(targetRoles);
  if (normalized.includes('ALL')) return true;
  if (!role) return normalized.includes('PUBLIC');
  if (normalized.includes(role)) return true;
  if (normalized.includes('STAFF') && VALID_STAFF_ROLES.includes(role)) return true;
  if (role === 'SUPER_ADMIN' && normalized.includes('ADMIN')) return true;
  return false;
}

async function getUserBranchIds(user) {
  if (!user) return [];
  const ids = new Set();
  [
    user.branchId,
    user.studentProfile?.branchId,
    user.teacherProfile?.branchId,
    user.staffProfile?.branchId,
  ].forEach((b) => {
    if (b) ids.add(Number(b));
  });

  if (user.teacherProfile?.id) {
    const assignments = await prisma.teacherBranchAssignment.findMany({
      where: { teacherId: user.teacherProfile.id },
      select: { branchId: true },
    });
    assignments.forEach((a) => {
      if (a.branchId) ids.add(Number(a.branchId));
    });
  }
  return Array.from(ids);
}

function formatPostRecord(post) {
  if (!post) return null;
  const parsedRoles = parseTargetRoles(post.targetRoles);
  const authorName =
    post.author?.adminProfile?.fullName ||
    post.author?.teacherProfile?.fullName ||
    post.author?.staffProfile?.fullName ||
    post.author?.email ||
    'Administrator';

  const safeFeaturedImage =
    post.featuredImage && !post.featuredImage.startsWith('/uploads/') && !isSafeLinkForUse(post.featuredImage)
      ? null
      : post.featuredImage;

  let safeContent = post.content || '';
  for (const candidateUrl of extractUrlsFromText(safeContent)) {
    if (!isSafeLinkForUse(candidateUrl)) {
      safeContent = safeContent.split(candidateUrl).join('#blocked-unsafe-link');
    }
  }

  return {
    ...post,
    featuredImage: safeFeaturedImage,
    content: safeContent,
    targetRoles: parsedRoles,
    author: post.author
      ? {
          ...post.author,
          name: authorName,
        }
      : undefined,
  };
}

function validateAnnouncementBody({ title, content, featuredImage, displayMode, displayIntervalMinutes }) {
  if (!title || !String(title).trim()) {
    throw createHttpError('Announcement title is required.', 400);
  }
  assertSafeLink(title, 'Announcement title', false);
  if (featuredImage) {
    assertSafeLink(featuredImage, 'Announcement image URL');
  }
  if (content) {
    assertSafeLink(content, 'Announcement content', false);
  }
  const plainContent = String(content || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|\u200B/g, '')
    .trim();
  const hasImage = Boolean(featuredImage && String(featuredImage).trim());
  if (!plainContent && !hasImage) {
    throw createHttpError('Please enter announcement text or upload/attach an announcement image.', 400);
  }

  const mode = String(displayMode || 'EVERY_LOGIN').toUpperCase() === 'TIME_INTERVAL' ? 'TIME_INTERVAL' : 'EVERY_LOGIN';
  let intervalMins = null;
  if (mode === 'TIME_INTERVAL') {
    intervalMins = parseInt(displayIntervalMinutes, 10);
    if (isNaN(intervalMins) || intervalMins < 1) {
      throw createHttpError('Please specify a valid display interval (at least 1 minute).', 400);
    }
  }
  return { mode, intervalMins };
}

/**
 * List active announcements applicable to the current visitor/user for instant/scheduled popups
 */
async function listActiveAnnouncements(user = null) {
  const activePosts = await prisma.post.findMany({
    where: { status: 'ACTIVE' },
    orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    include: {
      branch: {
        select: { id: true, name: true, branchCode: true },
      },
    },
  });

  if (!user) {
    return activePosts
      .filter((p) => {
        if (p.scope !== 'GLOBAL' || !p.showOnPublicFrontend) return false;
        const roles = parseTargetRoles(p.targetRoles);
        return roles.includes('ALL') || roles.includes('PUBLIC');
      })
      .map(formatPostRecord);
  }

  const userBranchIds = await getUserBranchIds(user);

  const visible = activePosts.filter((p) => {
    const roles = parseTargetRoles(p.targetRoles);
    if (p.scope === 'GLOBAL') {
      return doesRoleMatchTarget(user.role, roles);
    }
    // Branch-scoped announcement
    if (!p.branchId || !userBranchIds.includes(Number(p.branchId))) {
      return false;
    }
    return doesRoleMatchTarget(user.role, roles);
  });

  return visible.map(formatPostRecord);
}

/**
 * List posts visible to user:
 * Public / Students / Teachers / Staff: matching GLOBAL + own branch + role-targeted posts
 * Branch Admin: GLOBAL + own branch posts (all branch posts for management)
 * Super Admin / Admin: All posts (with branch filter support)
 */
async function listPosts(query = {}, user = null) {
  const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(query.limit || '50', 10) || 50));
  const skip = (page - 1) * limit;
  const category = query.category || undefined;
  const status = query.status || (user && ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(user.role) ? undefined : 'ACTIVE');
  const search = query.search ? query.search.trim() : '';

  let branchFilter = {};
  const isSuperAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const isBranchManager = user?.role === 'BRANCH_ADMIN' || user?.role === 'BRANCH_STAFF';

  if (isSuperAdmin) {
    if (query.branchId && !isNaN(parseInt(query.branchId, 10))) {
      branchFilter = { branchId: parseInt(query.branchId, 10) };
    }
  } else if (user) {
    const userBranchIds = await getUserBranchIds(user);
    if (userBranchIds.length > 0) {
      branchFilter = {
        OR: [{ scope: 'GLOBAL' }, { branchId: { in: userBranchIds } }],
      };
    } else {
      branchFilter = { scope: 'GLOBAL' };
    }
  } else {
    branchFilter = { scope: 'GLOBAL', showOnPublicFrontend: true };
  }

  const where = {
    ...branchFilter,
    ...(status ? { status } : {}),
    ...(category ? { category } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search } },
            { content: { contains: search } },
          ],
        }
      : {}),
  };

  let posts = await prisma.post.findMany({
    where,
    orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
    include: {
      author: {
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true } },
          teacherProfile: { select: { fullName: true } },
          staffProfile: { select: { fullName: true } },
        },
      },
      branch: {
        select: { id: true, name: true, branchCode: true },
      },
    },
  });

  // For end-users (Student, Teacher, Exam Controller) or public guests, enforce targetRoles filtering
  if (!isSuperAdmin && !isBranchManager) {
    if (!user) {
      posts = posts.filter((p) => {
        const roles = parseTargetRoles(p.targetRoles);
        return p.scope === 'GLOBAL' && p.showOnPublicFrontend && (roles.includes('ALL') || roles.includes('PUBLIC'));
      });
    } else {
      posts = posts.filter((p) => doesRoleMatchTarget(user.role, p.targetRoles));
    }
  }

  const total = posts.length;
  const paginated = posts.slice(skip, skip + limit).map(formatPostRecord);

  return {
    items: paginated,
    posts: paginated,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Create a new post / announcement
 * Super Admin: Global in Frontend, All Branches by role, or Specific Branch (Branch Admin, Student, Teacher, Staff / All Members)
 * Branch Admin: Locked to assigned branch; can target Students, Staff, Teachers, or All Members of branch
 */
async function createPost(data, author, req = null) {
  let {
    title,
    slug,
    content = '',
    featuredImage = null,
    category = 'ANNOUNCEMENT',
    status = 'ACTIVE',
    scope,
    branchId,
    showOnPublicFrontend,
    targetRoles,
    displayMode = 'EVERY_LOGIN',
    displayIntervalMinutes = null,
  } = data;

  const { mode, intervalMins } = validateAnnouncementBody({
    title,
    content,
    featuredImage,
    displayMode,
    displayIntervalMinutes,
  });

  const isSuperAdmin = author.role === 'SUPER_ADMIN' || author.role === 'ADMIN';

  let postScope = 'BRANCH';
  let targetBranchId = author.branchId || author.staffProfile?.branchId || req?.userBranchId || null;
  let finalShowOnPublic = false;
  let finalTargetRoles = ['ALL'];

  if (isSuperAdmin) {
    postScope = scope === 'BRANCH' ? 'BRANCH' : 'GLOBAL';
    if (postScope === 'BRANCH') {
      if (!branchId || isNaN(parseInt(branchId, 10))) {
        throw createHttpError('Please select a branch for branch-targeted announcements.', 400);
      }
      targetBranchId = parseInt(branchId, 10);
      finalShowOnPublic = false;
      finalTargetRoles = normalizeTargetRolesInput(targetRoles, { allowGlobalRoles: false });
    } else {
      targetBranchId = null;
      finalShowOnPublic = showOnPublicFrontend === false || showOnPublicFrontend === 'false' ? false : true;
      finalTargetRoles = normalizeTargetRolesInput(targetRoles, { allowGlobalRoles: true });
    }
  } else {
    postScope = 'BRANCH';
    if (!targetBranchId) {
      throw createHttpError('User is not assigned to a branch.', 403);
    }
    finalShowOnPublic = false;
    finalTargetRoles = normalizeTargetRolesInput(targetRoles, { allowGlobalRoles: false });
  }

  if (!slug) {
    slug = slugify(title);
  } else {
    slug = slugify(slug);
  }
  if (!slug) {
    slug = `announcement-${Date.now()}`;
  }

  let uniqueSlug = slug;
  let counter = 1;
  while (await prisma.post.findUnique({ where: { slug: uniqueSlug } })) {
    uniqueSlug = `${slug}-${counter++}`;
  }
  slug = uniqueSlug;

  let mappedStatus = 'ACTIVE';
  if (status) {
    mappedStatus = status.toUpperCase() === 'PUBLISHED' ? 'ACTIVE' : status.toUpperCase();
  }

  const post = await prisma.post.create({
    data: {
      title: String(title).trim(),
      slug,
      content: String(content || ''),
      featuredImage: featuredImage ? String(featuredImage).trim() : null,
      category,
      status: mappedStatus,
      scope: postScope,
      branchId: targetBranchId,
      showOnPublicFrontend: finalShowOnPublic,
      targetRoles: JSON.stringify(finalTargetRoles),
      displayMode: mode,
      displayIntervalMinutes: intervalMins,
      authorId: author.id,
      publishedAt: mappedStatus === 'ACTIVE' ? new Date() : null,
    },
    include: {
      branch: true,
      author: {
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true } },
          teacherProfile: { select: { fullName: true } },
          staffProfile: { select: { fullName: true } },
        },
      },
    },
  });

  await recordAudit({
    actorId: author.id,
    actorName: author.name || author.email,
    actorRole: author.role,
    branchId: targetBranchId,
    action: 'BRANCH_POST_CREATED',
    entityType: 'POST',
    entityId: String(post.id),
    afterState: post,
    req,
  });

  return formatPostRecord(post);
}

/**
 * Get post by ID or slug with branch scope check
 */
async function getPostByIdOrSlug(identifier, user = null) {
  const isNumeric = /^\d+$/.test(String(identifier));
  const post = await prisma.post.findFirst({
    where: isNumeric ? { id: parseInt(identifier, 10) } : { slug: identifier },
    include: {
      branch: true,
      author: {
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true } },
          teacherProfile: { select: { fullName: true } },
          staffProfile: { select: { fullName: true } },
        },
      },
    },
  });

  if (!post) {
    return null;
  }

  // Cross-branch isolation check
  if (post.scope === 'BRANCH') {
    if (user && user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
      const userBranchIds = await getUserBranchIds(user);
      if (!userBranchIds.includes(Number(post.branchId))) {
        throw createHttpError('Access denied. This announcement belongs to another branch.', 403);
      }
    }
  } else if (!user && !post.showOnPublicFrontend) {
    throw createHttpError('Authentication required to view this announcement.', 401);
  }

  return formatPostRecord(post);
}

/**
 * Update post
 */
async function updatePost(id, data, user, req = null) {
  const postId = parseInt(id, 10);
  const existing = await prisma.post.findUnique({ where: { id: postId } });
  if (!existing) {
    throw createHttpError('Announcement not found.', 404);
  }

  const isSuperAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  const userBranchId = user.branchId || user.staffProfile?.branchId || req?.userBranchId || null;

  if (!isSuperAdmin && (existing.scope === 'GLOBAL' || existing.branchId !== userBranchId)) {
    throw createHttpError('Access denied. You can only modify announcements belonging to your branch.', 403);
  }

  const nextTitle = data.title !== undefined ? data.title : existing.title;
  const nextContent = data.content !== undefined ? data.content : existing.content;
  const nextImage = data.featuredImage !== undefined ? data.featuredImage : existing.featuredImage;
  const nextDisplayMode = data.displayMode !== undefined ? data.displayMode : existing.displayMode;
  const nextInterval = data.displayIntervalMinutes !== undefined ? data.displayIntervalMinutes : existing.displayIntervalMinutes;

  const { mode, intervalMins } = validateAnnouncementBody({
    title: nextTitle,
    content: nextContent,
    featuredImage: nextImage,
    displayMode: nextDisplayMode,
    displayIntervalMinutes: nextInterval,
  });

  let nextScope = existing.scope;
  let nextBranchId = existing.branchId;
  let nextShowOnPublic = existing.showOnPublicFrontend;
  let nextTargetRoles = parseTargetRoles(existing.targetRoles);

  if (isSuperAdmin) {
    if (data.scope) {
      nextScope = data.scope === 'BRANCH' ? 'BRANCH' : 'GLOBAL';
    }
    if (nextScope === 'BRANCH') {
      if (data.branchId !== undefined) {
        if (!data.branchId || isNaN(parseInt(data.branchId, 10))) {
          throw createHttpError('Please select a valid branch.', 400);
        }
        nextBranchId = parseInt(data.branchId, 10);
      } else if (!nextBranchId) {
        throw createHttpError('Please select a branch for branch-targeted announcements.', 400);
      }
      nextShowOnPublic = false;
      if (data.targetRoles !== undefined) {
        nextTargetRoles = normalizeTargetRolesInput(data.targetRoles, { allowGlobalRoles: false });
      }
    } else {
      nextBranchId = null;
      if (data.showOnPublicFrontend !== undefined) {
        nextShowOnPublic = data.showOnPublicFrontend === true || data.showOnPublicFrontend === 'true';
      }
      if (data.targetRoles !== undefined) {
        nextTargetRoles = normalizeTargetRolesInput(data.targetRoles, { allowGlobalRoles: true });
      }
    }
  } else {
    nextScope = 'BRANCH';
    nextBranchId = userBranchId;
    nextShowOnPublic = false;
    if (data.targetRoles !== undefined) {
      nextTargetRoles = normalizeTargetRolesInput(data.targetRoles, { allowGlobalRoles: false });
    }
  }

  let mappedStatus = existing.status;
  if (data.status) {
    mappedStatus = data.status.toUpperCase() === 'PUBLISHED' ? 'ACTIVE' : data.status.toUpperCase();
  }

  const updated = await prisma.post.update({
    where: { id: postId },
    data: {
      title: String(nextTitle).trim(),
      content: String(nextContent || ''),
      featuredImage: nextImage ? String(nextImage).trim() : null,
      category: data.category || existing.category,
      status: mappedStatus,
      scope: nextScope,
      branchId: nextBranchId,
      showOnPublicFrontend: nextShowOnPublic,
      targetRoles: JSON.stringify(nextTargetRoles),
      displayMode: mode,
      displayIntervalMinutes: intervalMins,
    },
    include: {
      branch: true,
      author: {
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true } },
          teacherProfile: { select: { fullName: true } },
          staffProfile: { select: { fullName: true } },
        },
      },
    },
  });

  await recordAudit({
    actorId: user.id,
    actorName: user.name || user.email,
    actorRole: user.role,
    branchId: updated.branchId,
    action: 'POST_UPDATED',
    entityType: 'POST',
    entityId: String(updated.id),
    beforeState: existing,
    afterState: updated,
    req,
  });

  return formatPostRecord(updated);
}

/**
 * Delete / Archive post
 * Supports timeOption: IMMEDIATE, IN_1_HOUR, IN_24_HOURS, IN_7_DAYS, CUSTOM
 */
async function deletePost(id, user, req = null) {
  const postId = parseInt(id, 10);
  const existing = await prisma.post.findUnique({ where: { id: postId } });
  if (!existing) {
    throw createHttpError('Post not found.', 404);
  }

  const isSuperAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN';
  const userBranchId = user.branchId || user.staffProfile?.branchId || req?.userBranchId || null;
  if (!isSuperAdmin && (existing.scope === 'GLOBAL' || existing.branchId !== userBranchId)) {
    throw createHttpError('Access denied. You can only delete posts belonging to your branch.', 403);
  }

  const timeOption = req?.body?.timeOption || req?.query?.timeOption || 'IMMEDIATE';
  const scheduledAt = req?.body?.scheduledAt || req?.query?.scheduledAt || null;
  const deletionReason = req?.body?.reason || req?.query?.reason || 'Administrative post deletion';

  if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
    await prisma.post.update({
      where: { id: postId },
      data: { status: 'ARCHIVED' },
    });

    await recordAudit({
      actorId: user.id,
      actorName: user.name || user.email,
      actorRole: user.role,
      branchId: existing.branchId,
      action: 'POST_DELETION_SCHEDULED',
      entityType: 'POST',
      entityId: String(postId),
      beforeState: { ...existing, timeOption, scheduledAt, deletionReason },
      afterState: { status: 'ARCHIVED (SCHEDULED_FOR_DELETION)', scheduledAt, timeOption },
      req,
    });

    return {
      success: true,
      message: `Post "${existing.title}" has been archived and scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
      data: { id: postId, timeOption, scheduledAt, isScheduled: true },
    };
  }

  await prisma.post.delete({ where: { id: postId } });

  await recordAudit({
    actorId: user.id,
    actorName: user.name || user.email,
    actorRole: user.role,
    branchId: existing.branchId,
    action: 'POST_DELETED',
    entityType: 'POST',
    entityId: String(postId),
    beforeState: existing,
    afterState: { deleted: true, deletedAt: new Date().toISOString() },
    req,
  });

  return { success: true, message: `Post "${existing.title}" deleted successfully.` };
}

module.exports = {
  listActiveAnnouncements,
  listPosts,
  createPost,
  getPostByIdOrSlug,
  updatePost,
  deletePost,
};
