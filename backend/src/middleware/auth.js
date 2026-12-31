// ============================================================
// LSC ExamHub - Authentication Middleware
// ============================================================

const { verifyAccessToken, verifyRefreshToken, generateTokens } = require('../utils/jwt');
const prisma = require('../config/database');

const AUTH_USER_SELECT = {
  id: true,
  email: true,
  role: true,
  status: true,
  branchId: true,
  branch: {
    select: {
      id: true,
      name: true,
      branchCode: true,
      branchType: true,
      status: true,
    },
  },
  studentProfile: {
    select: {
      id: true,
      userId: true,
      studentId: true,
      fullName: true,
      mobile: true,
      approvalStatus: true,
      classLevel: true,
      branchId: true,
      courseId: true,
      batchId: true,
    },
  },
  teacherProfile: {
    select: {
      id: true,
      userId: true,
      branchId: true,
      fullName: true,
      mobile: true,
      designation: true,
      department: true,
    },
  },
  adminProfile: {
    select: {
      id: true,
      userId: true,
      fullName: true,
      mobile: true,
      roleTitle: true,
    },
  },
  staffProfile: {
    select: {
      id: true,
      userId: true,
      branchId: true,
      fullName: true,
      mobile: true,
      department: true,
      designation: true,
    },
  },
};

async function authenticate(req, res, next) {
  try {
    let token = null;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    let decoded = token ? verifyAccessToken(token) : null;

    // Fallback: If access token is expired/invalid, try falling back to valid refresh token
    if (!decoded || !decoded.userId) {
      const rToken = req.cookies?.refreshToken || req.headers['x-refresh-token'];
      if (rToken) {
        const rDecoded = verifyRefreshToken(rToken);
        if (rDecoded && rDecoded.userId) {
          decoded = rDecoded;
          try {
            const newTokens = generateTokens({
              userId: rDecoded.userId,
              role: rDecoded.role,
              email: rDecoded.email,
              studentId: rDecoded.studentId || null,
            });
            res.setHeader('X-New-Access-Token', newTokens.accessToken);
          } catch (e) {}
        }
      }
    }

    if (!decoded || !decoded.userId) {
      if (!token && !req.cookies?.refreshToken) {
        return res.status(401).json({
          success: false,
          message: 'Authentication token missing or invalid.',
          code: 'AUTH_UNAUTHORIZED',
          errors: ['Please login to access this resource.'],
        });
      }
      return res.status(401).json({
        success: false,
        message: 'Access token has expired or is invalid.',
        code: 'AUTH_TOKEN_EXPIRED',
        errors: ['Session expired. Please login again.'],
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: AUTH_USER_SELECT,
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'User account not found.',
        code: 'USER_NOT_FOUND',
        errors: ['User record no longer exists.'],
      });
    }

    if (user.status === 'SUSPENDED') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended by administration.',
        code: 'ACCOUNT_SUSPENDED',
        errors: ['Please contact Learn Study Center administration.'],
      });
    }

    if (user.status === 'BLOCKED') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been permanently blocked.',
        code: 'ACCOUNT_BLOCKED',
        errors: ['Access denied.'],
      });
    }

    req.user = user;
    if (user.studentProfile) {
      req.student = user.studentProfile;
    }

    next();
  } catch (error) {
    next(error);
  }
}

async function optionalAuth(req, res, next) {
  try {
    let token = null;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && req.cookies.accessToken) {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return next();
    }

    const decoded = verifyAccessToken(token);
    if (!decoded || !decoded.userId) {
      return next();
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: AUTH_USER_SELECT,
    });

    if (user && user.status !== 'SUSPENDED' && user.status !== 'BLOCKED') {
      req.user = user;
      if (user.studentProfile) {
        req.student = user.studentProfile;
      }
    }

    return next();
  } catch (err) {
    return next();
  }
}

module.exports = {
  authenticate,
  optionalAuth,
};
