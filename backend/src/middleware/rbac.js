// ============================================================
// LSC ExamHub - Role-Based Access Control (RBAC) Middleware
// ============================================================

/**
 * Authorize specified roles to access an endpoint
 * Example: authorize(['SUPER_ADMIN', 'ADMIN'])
 */
function authorize(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
        code: 'AUTH_UNAUTHORIZED',
        errors: ['User is not authenticated.'],
      });
    }

    // SUPER_ADMIN has master access to all operations
    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden. Role '${req.user.role}' is not authorized to access this resource.`,
        code: 'FORBIDDEN_ROLE',
        errors: ['You do not have administrative privileges for this resource.'],
      });
    }

    next();
  };
}

/**
 * Ensure active student with approved status
 */
function requireActiveStudent(req, res, next) {
  if (!req.user || req.user.role !== 'STUDENT') {
    return res.status(403).json({
      success: false,
      message: 'Student account required.',
      code: 'STUDENT_REQUIRED',
      errors: ['This portal is for students only.'],
    });
  }

  if (!req.student || req.student.approvalStatus !== 'ACTIVE') {
    return res.status(403).json({
      success: false,
      message: 'Your registration is pending administrator approval.',
      code: 'REGISTRATION_PENDING',
      errors: ['Your account has not been activated yet. Please await admin verification.'],
    });
  }

  next();
}

module.exports = {
  authorize,
  requireActiveStudent,
};
