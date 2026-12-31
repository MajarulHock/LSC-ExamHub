// ============================================================
// LSC ExamHub - Branch Security & Scope Authorization Middleware
// Enforces Server-Side Branch Isolation & IDOR Protection
// ============================================================

const prisma = require('../config/database');

/**
 * Role Permission Matrix for Multi-Branch System
 */
const ROLE_PERMISSIONS = {
  SUPER_ADMIN: ['*'], // Unrestricted organization-wide access
  ADMIN: [
    // Legacy system admin has broad permissions across institutional resources
    'branch.view_all',
    'branch.view',
    'branch.student.view',
    'branch.student.create',
    'branch.student.update',
    'branch.student.approve',
    'branch.teacher.view',
    'branch.teacher.assign',
    'branch.exam_controller.view',
    'branch.exam_controller.assign',
    'branch.staff.view',
    'branch.staff.create',
    'branch.course.view',
    'branch.course.create',
    'branch.course.update',
    'branch.course.archive',
    'branch.exam.view',
    'branch.exam.create',
    'branch.exam.update',
    'branch.exam.publish',
    'branch.result.view',
    'branch.payment.view',
    'branch.payment.verify',
    'branch.subscription.view',
    'branch.subscription.activate',
    'branch.omr.view',
    'branch.omr.generate',
    'branch.omr.upload',
    'branch.omr.process',
    'branch.omr.review',
    'branch.post.view',
    'branch.post.create',
    'branch.post.update',
    'branch.post.publish',
    'branch.report.view',
    'audit.global_view',
  ],
  BRANCH_ADMIN: [
    'branch.view',
    'branch.update',
    'branch.student.view',
    'branch.student.create',
    'branch.student.update',
    'branch.student.approve',
    'branch.teacher.view',
    'branch.teacher.assign',
    'branch.exam_controller.view',
    'branch.exam_controller.assign',
    'branch.staff.view',
    'branch.staff.create',
    'branch.course.view',
    'branch.course.create',
    'branch.course.update',
    'branch.course.archive',
    'branch.exam.view',
    'branch.exam.create',
    'branch.exam.update',
    'branch.exam.publish',
    'branch.result.view',
    'branch.payment.view',
    'branch.payment.verify',
    'branch.subscription.view',
    'branch.subscription.activate',
    'branch.omr.view',
    'branch.omr.generate',
    'branch.omr.upload',
    'branch.omr.process',
    'branch.omr.review',
    'branch.post.view',
    'branch.post.create',
    'branch.post.update',
    'branch.post.publish',
    'branch.report.view',
  ],
  BRANCH_STAFF: [
    'branch.view',
    'branch.student.view',
    'branch.student.create',
    'branch.student.update',
    'branch.course.view',
    'branch.exam.view',
    'branch.omr.view',
    'branch.omr.upload',
    'branch.post.view',
    'branch.post.create',
    'branch.report.view',
  ],
  EXAM_CONTROLLER: [
    'branch.view',
    'branch.exam.view',
    'branch.exam.create',
    'branch.exam.update',
    'branch.exam.publish',
    'branch.result.view',
    'branch.omr.view',
    'branch.omr.generate',
    'branch.omr.upload',
    'branch.omr.process',
    'branch.omr.review',
  ],
  TEACHER: [
    'branch.view',
    'branch.course.view',
    'branch.exam.view',
    'branch.result.view',
    'branch.post.view',
  ],
  STUDENT: [
    'branch.post.view',
  ],
};

/**
 * Check if a user possesses a specific permission
 */
function hasPermission(user, requiredPermission) {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;

  const userPerms = ROLE_PERMISSIONS[user.role] || [];
  if (userPerms.includes('*') || userPerms.includes(requiredPermission)) {
    return true;
  }

  // Check custom staff permissions if user is BRANCH_STAFF
  if (user.role === 'BRANCH_STAFF' && user.staffProfile && user.staffProfile.permissionsJson) {
    try {
      const customPerms = JSON.parse(user.staffProfile.permissionsJson);
      if (Array.isArray(customPerms) && customPerms.includes(requiredPermission)) {
        return true;
      }
    } catch (e) {
      // JSON parse error ignored
    }
  }

  return false;
}

/**
 * Extract authoritative branch ID for the current authenticated user context.
 * NEVER trust branchId supplied in req.body, req.query, or req.params.
 */
function getAuthoritativeBranchId(user) {
  if (!user) return null;
  if (user.branchId) return user.branchId;
  if (user.studentProfile?.branchId) return user.studentProfile.branchId;
  if (user.teacherProfile?.branchId) return user.teacherProfile.branchId;
  if (user.staffProfile?.branchId) return user.staffProfile.branchId;
  return null;
}

/**
 * Middleware: branchScope
 * 1. Identifies authenticated user.
 * 2. Identifies user role.
 * 3. Determines assigned branch.
 * 4. Verifies branch active status.
 * 5. Sanitizes client inputs to enforce server-side branch authority.
 */
function branchScope(requiredPermission = null) {
  return async (req, res, next) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({
          success: false,
          message: 'Authentication required.',
          code: 'AUTH_UNAUTHORIZED',
        });
      }

      // Check required permission if specified
      if (requiredPermission && !hasPermission(user, requiredPermission)) {
        return res.status(403).json({
          success: false,
          message: `Forbidden. Missing required permission: ${requiredPermission}`,
          code: 'PERMISSION_DENIED',
          errors: ['You do not have the required branch administrative permission.'],
        });
      }

      // SUPER_ADMIN has global scope
      if (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN') {
        req.isSuperAdmin = user.role === 'SUPER_ADMIN';
        req.isGlobalAdmin = true;

        // If Super Admin requested a specific branch context (via query or header)
        const contextBranchId = req.query.branchId || req.headers['x-branch-context'];
        if (contextBranchId && !isNaN(parseInt(contextBranchId, 10))) {
          req.branchContextId = parseInt(contextBranchId, 10);
        }
        return next();
      }

      // Non-super-admin: Determine authoritative branch
      const branchId = getAuthoritativeBranchId(user);
      if (!branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Your account is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
          errors: ['Please contact Learn Study Center super administration to assign a branch.'],
        });
      }

      // Verify branch status
      let branch = user.branch;
      if (!branch) {
        branch = await prisma.branch.findUnique({ where: { id: branchId } });
      }

      if (!branch) {
        return res.status(403).json({
          success: false,
          message: 'Assigned branch record not found.',
          code: 'BRANCH_NOT_FOUND',
        });
      }

      if (branch.status === 'SUSPENDED') {
        // Suspended branches cannot perform mutations; historical view may be allowed for some endpoints
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
          return res.status(403).json({
            success: false,
            message: `Branch '${branch.name}' is currently SUSPENDED. All administrative write operations are blocked.`,
            code: 'BRANCH_SUSPENDED',
            errors: ['Administrative operations are blocked while branch is suspended.'],
          });
        }
      } else if (branch.status === 'ARCHIVED' || branch.status === 'INACTIVE') {
        if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
          return res.status(403).json({
            success: false,
            message: `Branch '${branch.name}' is currently ${branch.status}. New modifications cannot be made.`,
            code: 'BRANCH_INACTIVE',
          });
        }
      }

      // Set authoritative context on request
      req.userBranchId = branchId;
      req.branch = branch;

      // CRITICAL SECURITY REQUIREMENT:
      // Strip/overwrite any client-supplied branchId with the authoritative branch ID
      if (req.body && typeof req.body === 'object') {
        req.body.branchId = branchId;
      }
      if (req.query) {
        req.query.branchId = branchId;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

/**
 * Helper to construct a Prisma WHERE clause scoped to the user's branch
 * Supports resources with scope='GLOBAL' | 'BRANCH'
 */
function buildBranchWhere(req, options = {}) {
  const {
    scopeField = false, // If true, includes { OR: [{ scope: 'GLOBAL' }, { branchId: userBranchId }] }
    branchFieldName = 'branchId',
  } = options;

  // Super Admin / Global Admin
  if (req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN') {
    if (req.branchContextId) {
      return { [branchFieldName]: req.branchContextId };
    }
    // If a specific branch query is passed by Super Admin
    if (req.query?.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
      return { [branchFieldName]: parseInt(req.query.branchId, 10) };
    }
    return {}; // No branch filter: organization-wide
  }

  // Branch-scoped user
  const branchId = req.userBranchId || getAuthoritativeBranchId(req.user);
  if (!branchId) {
    return { id: -1 }; // Impossible match if not assigned
  }

  if (scopeField) {
    return {
      OR: [
        { scope: 'GLOBAL' },
        { [branchFieldName]: branchId },
      ],
    };
  }

  return { [branchFieldName]: branchId };
}

/**
 * Middleware: enforceBranchOwnership
 * Enforces server-side IDOR check on single entity operations (e.g. /students/:id, /exams/:id).
 * Checks that the requested record belongs to the user's branch before allowing access.
 */
function enforceBranchOwnership(modelName, idParam = 'id', options = {}) {
  return async (req, res, next) => {
    try {
      const user = req.user;
      if (!user) {
        return res.status(401).json({ success: false, message: 'Authentication required.' });
      }

      // Super Admin bypasses single-branch restriction
      if (user.role === 'SUPER_ADMIN') {
        return next();
      }

      const rawId = req.params[idParam];
      const recordId = isNaN(parseInt(rawId, 10)) ? rawId : parseInt(rawId, 10);
      const userBranchId = req.userBranchId || getAuthoritativeBranchId(user);

      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Account is not assigned to a branch.',
          code: 'FORBIDDEN_BRANCH',
        });
      }

      // Fetch the entity to verify branch ownership
      const delegate = prisma[modelName];
      if (!delegate || typeof delegate.findUnique !== 'function') {
        return next();
      }

      const include = options.include || {};
      const record = await delegate.findUnique({
        where: { id: recordId },
        include,
      });

      if (!record) {
        return res.status(404).json({
          success: false,
          message: `${modelName} record not found.`,
          code: 'NOT_FOUND',
        });
      }

      // Check scope for GLOBAL resources
      if (record.scope === 'GLOBAL' && req.method === 'GET') {
        req.scopedRecord = record;
        return next();
      }

      // Determine entity's branch
      let entityBranchId = record.branchId;
      if (entityBranchId === undefined && record.student) {
        entityBranchId = record.student.branchId;
      }
      if (entityBranchId === undefined && record.exam) {
        entityBranchId = record.exam.branchId;
      }

      // Strict branch match
      if (entityBranchId !== null && entityBranchId !== undefined && entityBranchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Resource belongs to another institution branch.',
          code: 'CROSS_BRANCH_DENIED',
          errors: ['You do not have administrative authorization for this branch resource.'],
        });
      }

      req.scopedRecord = record;
      next();
    } catch (error) {
      next(error);
    }
  };
}

module.exports = {
  branchScope,
  buildBranchWhere,
  enforceBranchOwnership,
  getAuthoritativeBranchId,
  hasPermission,
  ROLE_PERMISSIONS,
};
