// ============================================================
// LSC ExamHub - Student Management Controller
// ============================================================

const bcrypt = require('bcryptjs');
const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { generatePaymentReference } = require('../../utils/idGenerator');
const { ensureCompressedDocument, deleteUploadedFileIfLocal } = require('../../utils/imageCompressor');
const { syncStudentSubscriptions, createOrQueueSubscription } = require('../subscriptions/subscription.service');
const {
  ensureCouponSchema,
  validateCouponForCourse,
  redeemCouponAtomic,
} = require('../coupons/coupon.service');
const { isCourseAllowedForBranch } = require('../branches/branchCourse.service');

/**
 * Get paginated list of students with filtering and search
 */
async function getAllStudents(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(5000, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
    const compact = req.query.compact === '1' || req.query.compact === 'true';
    const search = req.query.search ? req.query.search.trim() : '';
    const status = req.query.status || undefined;
    const courseId = req.query.courseId ? parseInt(req.query.courseId, 10) : undefined;
    const batchId = req.query.batchId ? parseInt(req.query.batchId, 10) : undefined;
    const classLevel = req.query.classLevel || undefined;

    const skip = (page - 1) * limit;

    const isStaff = ['TEACHER', 'EXAM_CONTROLLER'].includes(req.user.role);

    // Branch scoping: Super Admin has global access (with branch filter), Branch Admin / Staff is strictly scoped
    let branchFilter = {};
    if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN') {
      if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        branchFilter = { branchId: parseInt(req.query.branchId, 10) };
      }
    } else {
      const userBranchId = req.user.branchId || req.user.studentProfile?.branchId || req.user.teacherProfile?.branchId || req.user.staffProfile?.branchId;
      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Account is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      branchFilter = { branchId: userBranchId };
    }

    const andClauses = [];
    if (courseId) {
      andClauses.push({
        OR: [
          { courseId },
          { enrollments: { some: { courseId, status: 'ACTIVE' } } },
        ],
      });
    }
    if (batchId) {
      andClauses.push({
        OR: [
          { batchId },
          { enrollments: { some: { batchId, status: 'ACTIVE' } } },
        ],
      });
    }
    if (search) {
      andClauses.push({
        OR: [
          { fullName: { contains: search } },
          { studentId: { contains: search } },
          { mobile: { contains: search } },
          { aadhaarNo: { contains: search } },
          { user: { email: { contains: search } } },
        ],
      });
    }

    const where = {
      ...branchFilter,
      ...(status ? { approvalStatus: status } : {}),
      ...(classLevel ? { classLevel } : {}),
      ...(isStaff
        ? {
            staffAssignments: {
              some: {
                staffId: req.user.id,
              },
            },
          }
        : {}),
      ...(andClauses.length > 0 ? { AND: andClauses } : {}),
    };

    const includeConfig = compact
      ? {
          user: { select: { id: true, email: true, status: true } },
          branch: { select: { id: true, name: true, branchCode: true } },
          course: { select: { id: true, name: true, code: true } },
          batch: { select: { id: true, name: true, code: true, schedule: true, startTime: true, endTime: true, daysOfWeek: true, branchId: true } },
          enrollments: {
            where: { status: 'ACTIVE' },
            select: {
              courseId: true,
              batchId: true,
              course: { select: { id: true, name: true, code: true } },
            },
          },
        }
      : {
          user: {
            select: {
              id: true,
              email: true,
              status: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
          branch: {
            select: { id: true, name: true, branchCode: true },
          },
          course: {
            select: { id: true, name: true, code: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true },
          },
          batch: {
            select: { id: true, name: true, code: true, schedule: true, startTime: true, endTime: true, daysOfWeek: true, instructor: true, branchId: true },
          },
          subscriptions: {
            where: { status: { in: ['ACTIVE', 'QUEUED', 'PENDING', 'EXPIRED'] } },
            include: { plan: { select: { id: true, name: true, code: true, durationDays: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true } }, payment: true },
            orderBy: { startDate: 'asc' },
          },
          enrollments: {
            where: { status: 'ACTIVE' },
            include: {
              course: { select: { id: true, name: true, code: true } },
              batch: { select: { id: true, name: true, code: true, schedule: true, startTime: true, endTime: true, daysOfWeek: true, branchId: true } },
            },
          },
          payments: {
            include: { plan: { select: { id: true, name: true, code: true } } },
            orderBy: { createdAt: 'desc' },
          },
          certificates: {
            include: {
              course: { select: { id: true, name: true, code: true } },
              branch: { select: { id: true, name: true, branchCode: true, city: true } },
            },
            orderBy: { issuedAt: 'desc' },
          },
          staffAssignments: {
            include: {
              assignedBy: {
                select: {
                  id: true,
                  email: true,
                  role: true,
                  adminProfile: { select: { fullName: true } },
                },
              },
              staff: {
                select: {
                  id: true,
                  email: true,
                  role: true,
                },
              },
            },
          },
        };

    const [total, rawStudents] = await Promise.all([
      prisma.studentProfile.count({ where }),
      prisma.studentProfile.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: includeConfig,
      }),
    ]);

    const nowSync = new Date();
    const studentsNeedingSync = compact
      ? []
      : rawStudents.filter((s) =>
          (s.subscriptions || []).some(
            (sub) =>
              (sub.status === 'ACTIVE' && new Date(sub.endDate) < nowSync) ||
              (sub.status === 'QUEUED' && new Date(sub.startDate) <= nowSync)
          )
        );

    if (studentsNeedingSync.length > 0) {
      await Promise.all(studentsNeedingSync.map((s) => syncStudentSubscriptions(prisma, s.id)));
    }

    const students =
      studentsNeedingSync.length > 0
        ? await prisma.studentProfile.findMany({
            where,
            skip,
            take: limit,
            orderBy: { createdAt: 'desc' },
            include: includeConfig,
          })
        : rawStudents;

    // Sanitize student data: strip securityAnswerHash and enforce Exam Controller financial isolation
    const safeStudents = students.map((s) => {
      const sanitized = { ...s };
      delete sanitized.securityAnswerHash;
      if (req.user.role === 'EXAM_CONTROLLER') {
        delete sanitized.subscriptions;
        delete sanitized.payments;
      }
      return sanitized;
    });

    return res.status(200).json({
      success: true,
      message: 'Students retrieved successfully.',
      data: safeStudents,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get pending registrations specifically
 */
async function getPendingStudents(req, res, next) {
  try {
    let branchFilter = {};
    if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN') {
      if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        branchFilter = { branchId: parseInt(req.query.branchId, 10) };
      }
    } else {
      const userBranchId = req.user.branchId || req.user.studentProfile?.branchId || req.user.teacherProfile?.branchId || req.user.staffProfile?.branchId;
      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Account is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      branchFilter = { branchId: userBranchId };
    }

    const pendingLimit = Math.min(1000, Math.max(1, parseInt(req.query.limit || '200', 10) || 200));
    const pendingPage = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const pendingSkip = (pendingPage - 1) * pendingLimit;
    const [pendingTotal, rawStudents] = await Promise.all([
      prisma.studentProfile.count({ where: { approvalStatus: 'PENDING', ...branchFilter } }),
      prisma.studentProfile.findMany({
        where: { approvalStatus: 'PENDING', ...branchFilter },
        orderBy: { createdAt: 'desc' },
        skip: pendingSkip,
        take: pendingLimit,
        include: {
          user: { select: { id: true, email: true, status: true, createdAt: true } },
          course: { select: { id: true, name: true, code: true } },
          batch: { select: { id: true, name: true } },
          branch: { select: { id: true, name: true, branchCode: true } },
          enrollments: {
            include: {
              course: { select: { id: true, name: true, code: true } },
              batch: { select: { id: true, name: true } },
            },
          },
          payments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, paymentReference: true, amount: true, status: true, transactionId: true },
          },
        },
      }),
    ]);

    const students = rawStudents.map(({ securityAnswerHash, ...safe }) => safe);

    return res.status(200).json({
      success: true,
      message: 'Pending student registrations retrieved.',
      data: students,
      meta: { total: pendingTotal, page: pendingPage, limit: pendingLimit },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get student details by ID (IDOR protected)
 */
async function getStudentById(req, res, next) {
  try {
    const studentIdParam = parseInt(req.params.id, 10);
    if (!studentIdParam || isNaN(studentIdParam)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    // IDOR Protection: Students can only view their own record
    if (req.user.role === 'STUDENT') {
      if (!req.student || req.student.id !== studentIdParam) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only access your own profile.',
          code: 'FORBIDDEN_RESOURCE',
        });
      }
    }

    // Staff Protection: Teachers and Exam Controllers can only view assigned students
    if (['TEACHER', 'EXAM_CONTROLLER'].includes(req.user.role)) {
      const assignment = await prisma.staffStudentAssignment.findUnique({
        where: {
          staffId_studentId: {
            staffId: req.user.id,
            studentId: studentIdParam,
          },
        },
      });

      if (!assignment) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You are not assigned to this student.',
          code: 'STUDENT_NOT_ASSIGNED',
        });
      }
    }

    if (!isNaN(studentIdParam)) {
      await syncStudentSubscriptions(prisma, studentIdParam);
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentIdParam },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            status: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
        branch: true,
        course: true,
        batch: true,
        enrollments: {
          include: { course: true, batch: true },
          orderBy: { enrolledAt: 'desc' },
        },
        certificates: {
          include: {
            course: { select: { id: true, name: true, code: true } },
            branch: { select: { id: true, name: true, branchCode: true, city: true } },
          },
          orderBy: { issuedAt: 'desc' },
        },
        subscriptions: {
          include: { plan: true, payment: true },
          orderBy: { startDate: 'asc' },
        },
        payments: {
          include: {
            plan: true,
            course: { select: { id: true, name: true, code: true } },
            coupon: { select: { id: true, code: true, discountType: true, discountValue: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
        examAttempts: {
          include: { exam: true, results: true },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        staffAssignments: {
          include: {
            assignedBy: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
            staff: {
              select: {
                id: true,
                email: true,
                role: true,
              },
            },
          },
        },
      },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found.',
        code: 'STUDENT_NOT_FOUND',
      });
    }

    // Cross-Branch IDOR Protection: Branch Admin / Staff cannot view students outside their assigned branch
    if (req.user.role !== 'SUPER_ADMIN' && req.user.role !== 'ADMIN') {
      const userBranchId = req.user.branchId || req.user.studentProfile?.branchId || req.user.teacherProfile?.branchId || req.user.staffProfile?.branchId;
      if (student.branchId && userBranchId && student.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Student belongs to another institution branch.',
          code: 'CROSS_BRANCH_DENIED',
          errors: ['You do not have administrative authorization for this branch student.'],
        });
      }
    }

    // Never return hashed security answers
    const safeStudent = { ...student };
    delete safeStudent.securityAnswerHash;

    // Financial isolation: Exam Controllers are strictly prohibited from viewing payment details
    if (req.user.role === 'EXAM_CONTROLLER') {
      delete safeStudent.subscriptions;
      delete safeStudent.payments;
    }

    return res.status(200).json({
      success: true,
      message: 'Student profile retrieved.',
      data: safeStudent,
    });
  } catch (error) {
    next(error);
  }
}

function checkStudentBranchAccess(req, student, actionLabel) {
  if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN') {
    return null;
  }
  const userBranchId = req.user.branchId;
  if (!userBranchId || !student.branchId || student.branchId !== userBranchId) {
    return {
      status: 403,
      body: {
        success: false,
        message: `Access denied. You cannot ${actionLabel} students belonging to another branch.`,
        code: 'CROSS_BRANCH_DENIED',
      },
    };
  }
  return null;
}

/**
 * Approve pending student registration
 */
async function approveStudent(req, res, next) {
  try {
    const studentIdParam = parseInt(req.params.id, 10);

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentIdParam },
      include: { user: true },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.',
        code: 'STUDENT_NOT_FOUND',
      });
    }

    const branchErr = checkStudentBranchAccess(req, student, 'approve');
    if (branchErr) {
      return res.status(branchErr.status).json(branchErr.body);
    }

    const beforeState = {
      status: student.approvalStatus,
      userStatus: student.user.status,
    };

    // Update student and user status
    const updated = await prisma.$transaction(async (tx) => {
      const updatedProfile = await tx.studentProfile.update({
        where: { id: studentIdParam },
        data: {
          approvalStatus: 'ACTIVE',
          approvedBy: req.user.id,
          approvedAt: new Date(),
        },
      });

      await tx.user.update({
        where: { id: student.userId },
        data: { status: 'ACTIVE' },
      });

      // Send notification to student
      await tx.notification.create({
        data: {
          userId: student.userId,
          branchId: student.branchId,
          title: 'Registration Approved!',
          message: `Congratulations! Your registration for Learn Study Center has been approved. Your Student ID is ${student.studentId}.`,
          type: 'SUCCESS',
          link: '/student/dashboard',
        },
      });

      return updatedProfile;
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: student.branchId,
      action: student.branchId ? 'BRANCH_STUDENT_APPROVED' : 'STUDENT_APPROVED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      beforeState,
      afterState: { approvalStatus: 'ACTIVE', userStatus: 'ACTIVE' },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Student ${student.studentId} approved and activated successfully.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Reject student registration
 */
async function rejectStudent(req, res, next) {
  try {
    const studentIdParam = parseInt(req.params.id, 10);
    const { reason } = req.body;

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentIdParam },
      include: { user: true },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.',
        code: 'STUDENT_NOT_FOUND',
      });
    }

    const rejectBranchErr = checkStudentBranchAccess(req, student, 'reject');
    if (rejectBranchErr) {
      return res.status(rejectBranchErr.status).json(rejectBranchErr.body);
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentProfile.update({
        where: { id: studentIdParam },
        data: {
          approvalStatus: 'BLOCKED',
          rejectionReason: reason || 'Application did not meet admission criteria.',
        },
      });

      await tx.user.update({
        where: { id: student.userId },
        data: { status: 'BLOCKED' },
      });
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      action: 'STUDENT_REJECTED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      afterState: { status: 'REJECTED', reason },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Registration for ${student.studentId} has been rejected.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Suspend student account
 */
async function suspendStudent(req, res, next) {
  try {
    const studentIdParam = parseInt(req.params.id, 10);

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentIdParam },
      include: { user: true },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.',
        code: 'STUDENT_NOT_FOUND',
      });
    }

    const suspendBranchErr = checkStudentBranchAccess(req, student, 'suspend');
    if (suspendBranchErr) {
      return res.status(suspendBranchErr.status).json(suspendBranchErr.body);
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentProfile.update({
        where: { id: studentIdParam },
        data: { approvalStatus: 'SUSPENDED' },
      });
      await tx.user.update({
        where: { id: student.userId },
        data: { status: 'SUSPENDED' },
      });
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      action: 'STUDENT_SUSPENDED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Student account ${student.studentId} has been suspended.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Re-activate student account
 */
async function activateStudent(req, res, next) {
  try {
    const studentIdParam = parseInt(req.params.id, 10);

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentIdParam },
      include: { user: true },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student not found.',
        code: 'STUDENT_NOT_FOUND',
      });
    }

    const activateBranchErr = checkStudentBranchAccess(req, student, 'reactivate');
    if (activateBranchErr) {
      return res.status(activateBranchErr.status).json(activateBranchErr.body);
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentProfile.update({
        where: { id: studentIdParam },
        data: { approvalStatus: 'ACTIVE' },
      });
      await tx.user.update({
        where: { id: student.userId },
        data: { status: 'ACTIVE' },
      });
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      action: 'STUDENT_REACTIVATED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Student account ${student.studentId} has been reactivated.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Super Admin: Assign/reassign student primary branch
 */
async function assignStudentBranch(req, res, next) {
  try {
    const studentIdParam = parseInt(req.params.id, 10);
    const { branchId } = req.body;

    if (!branchId) {
      return res.status(400).json({
        success: false,
        message: 'branchId is required.',
      });
    }

    const bId = parseInt(branchId, 10);
    const branch = await prisma.branch.findUnique({ where: { id: bId } });
    if (!branch) {
      return res.status(404).json({
        success: false,
        message: 'Branch not found.',
      });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentIdParam },
      include: { user: true },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found.',
      });
    }

    await prisma.$transaction([
      prisma.studentProfile.update({
        where: { id: studentIdParam },
        data: { branchId: bId },
      }),
      prisma.user.update({
        where: { id: student.userId },
        data: { branchId: bId },
      }),
    ]);

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      branchId: bId,
      action: 'STUDENT_BRANCH_ASSIGNED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      beforeState: { branchId: student.branchId },
      afterState: { branchId: bId, branchCode: branch.branchCode },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Student ${student.studentId} assigned to branch '${branch.name}'.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete student account and profile
 * Accessible by SUPER_ADMIN, ADMIN, and BRANCH_ADMIN (scoped)
 */
async function deleteStudent(req, res, next) {
  try {
    const rawParam = req.params.aadhaarNo || req.params.id || req.body?.aadhaarNo || req.query?.aadhaarNo;
    if (!rawParam) {
      return res.status(400).json({
        success: false,
        message: 'Student identifier (ID or Aadhaar Card Number) is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const cleanInput = String(rawParam).trim();
    const cleanAadhaar = cleanInput.replace(/\D/g, '');
    const isAadhaar = cleanAadhaar.length === 12;
    const isNumericId = !isNaN(parseInt(cleanInput, 10)) && /^\d{1,8}$/.test(cleanInput);

    const student = await prisma.studentProfile.findFirst({
      where: {
        OR: [
          ...(isNumericId ? [{ id: parseInt(cleanInput, 10) }, { userId: parseInt(cleanInput, 10) }] : []),
          { studentId: cleanInput },
          ...(isAadhaar ? [{ aadhaarNo: cleanAadhaar }] : []),
        ],
      },
      include: {
        user: true,
        branch: true,
        payments: { select: { proofFile: true } },
      },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student record not found.',
        code: 'NOT_FOUND',
      });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    if (!isSuperAdmin) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (student.branchId && student.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only delete students belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const timeOption = req.body?.timeOption || req.query?.timeOption || 'IMMEDIATE';
    const scheduledAt = req.body?.scheduledAt || req.query?.scheduledAt || null;
    const deletionReason = req.body?.reason || req.query?.reason || 'Administrative student deletion';

    if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
      await prisma.$transaction([
        prisma.studentProfile.update({
          where: { id: student.id },
          data: { approvalStatus: 'SUSPENDED' },
        }),
        prisma.user.update({
          where: { id: student.userId },
          data: { status: 'SUSPENDED' },
        }),
      ]);

      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.name || req.user.email,
        actorRole: req.user.role,
        action: 'STUDENT_DELETION_SCHEDULED',
        entityType: 'STUDENT',
        entityId: student.studentId,
        branchId: student.branchId,
        beforeState: {
          id: student.id,
          studentId: student.studentId,
          name: student.fullName,
          email: student.user?.email,
          timeOption,
          scheduledAt,
          deletionReason,
        },
        afterState: {
          approvalStatus: 'SUSPENDED (SCHEDULED_FOR_DELETION)',
          scheduledAt,
          timeOption,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Student '${student.fullName}' (${student.studentId}) suspended and scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
        data: {
          id: student.id,
          timeOption,
          scheduledAt,
          isScheduled: true,
        },
      });
    }

    // Immediate deletion in transaction
    await prisma.$transaction(async (tx) => {
      const spId = student.id;
      const uId = student.userId;

      // 1. Attempts and child answers/events/evaluations
      const attempts = await tx.examAttempt.findMany({ where: { studentId: spId }, select: { id: true } });
      const aIds = attempts.map((a) => a.id);
      if (aIds.length > 0) {
        await tx.studentAnswer.deleteMany({ where: { attemptId: { in: aIds } } });
        await tx.examEvent.deleteMany({ where: { attemptId: { in: aIds } } });
        await tx.subjectiveEvaluation.deleteMany({ where: { attemptId: { in: aIds } } });
        await tx.examAttempt.deleteMany({ where: { id: { in: aIds } } });
      }

      // 2. Results, retakes, payments, subscriptions, enrollments, assignments, omr
      await tx.result.deleteMany({ where: { studentId: spId } });
      await tx.retakeRequest.deleteMany({ where: { studentId: spId } });
      await tx.payment.deleteMany({ where: { studentId: spId } });
      await tx.subscription.deleteMany({ where: { studentId: spId } });
      await tx.studentEnrollment.deleteMany({ where: { studentId: spId } });
      await tx.examAssignment.deleteMany({ where: { studentId: spId } });
      await tx.oMRResult.deleteMany({ where: { studentId: spId } });
      await tx.oMRSheet.deleteMany({ where: { studentId: spId } });
      await tx.staffStudentAssignment.deleteMany({ where: { studentId: spId } });
      await tx.certificate.deleteMany({ where: { studentId: spId } });

      // 3. Delete student profile
      await tx.studentProfile.delete({ where: { id: spId } });

      // 4. Notifications, posts, user requests
      await tx.notification.deleteMany({ where: { userId: uId } });
      await tx.post.deleteMany({ where: { authorId: uId } });
      await tx.userCreationRequest.deleteMany({
        where: { OR: [{ requestedById: uId }, { reviewedById: uId }, { createdUserId: uId }] },
      });

      // 5. Unbind audit logs
      await tx.auditLog.updateMany({
        where: { actorId: uId },
        data: { actorId: null },
      });

      // 6. Delete user account
      await tx.user.delete({ where: { id: uId } });
    });

    // Clean up locally stored student documents/images
    deleteUploadedFileIfLocal(student.documentFile);
    deleteUploadedFileIfLocal(student.profileImage);
    for (const p of student.payments || []) {
      deleteUploadedFileIfLocal(p.proofFile);
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      action: 'STUDENT_DELETED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      branchId: student.branchId,
      beforeState: {
        id: student.id,
        studentId: student.studentId,
        fullName: student.fullName,
        email: student.user?.email,
        branch: student.branch?.name,
        timeOption,
        deletionReason,
      },
      afterState: { deleted: true, deletedAt: new Date().toISOString() },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Student '${student.fullName}' (${student.studentId}) deleted successfully.`,
      data: { id: student.id, deletedAt: new Date().toISOString() },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Internal Student Edit (SUPER_ADMIN, ADMIN, BRANCH_ADMIN) or self profile update (STUDENT)
 */
async function updateStudent(req, res, next) {
  let newDocumentFilePath;
  let newProfileImagePath;
  try {
    const targetId = parseInt(req.params.id, 10);
    if (!targetId || isNaN(targetId)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const existing = await prisma.studentProfile.findUnique({
      where: { id: targetId },
      include: { user: true, branch: true },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Student profile not found.' });
    }

    const isStudentSelf = req.user.role === 'STUDENT';
    if (isStudentSelf && (!req.student || req.student.id !== targetId)) {
      return res.status(403).json({ success: false, message: 'You can only update your own profile.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    if (!isStudentSelf && !isSuperOrGlobalAdmin) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId || existing.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only edit students assigned to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const documentFileObj = req.files?.documentFile?.[0] || null;
    const profileImageObj = req.files?.profileImage?.[0] || null;
    if (documentFileObj) {
      const compressedDoc = await ensureCompressedDocument(documentFileObj, '/uploads/student-documents');
      newDocumentFilePath = compressedDoc?.urlPath;
    }
    if (profileImageObj) {
      const compressedPhoto = await ensureCompressedDocument(profileImageObj, '/uploads/profiles');
      newProfileImagePath = compressedPhoto?.urlPath;
    }

    const body = req.body || {};

    if (isStudentSelf) {
      const cleanMobile = body.mobile !== undefined ? body.mobile.toString().trim().replace(/\D/g, '') : undefined;
      if (cleanMobile && !/^\d{10}$/.test(cleanMobile)) {
        deleteUploadedFileIfLocal(newDocumentFilePath);
        deleteUploadedFileIfLocal(newProfileImagePath);
        return res.status(400).json({ success: false, message: 'Mobile number must be exactly 10 digits.' });
      }
      const updated = await prisma.studentProfile.update({
        where: { id: targetId },
        data: {
          ...(cleanMobile !== undefined ? { mobile: cleanMobile } : {}),
          ...(body.address !== undefined ? { address: body.address ? body.address.trim() : null } : {}),
          ...(newDocumentFilePath ? { documentFile: newDocumentFilePath } : {}),
          ...(newProfileImagePath ? { profileImage: newProfileImagePath } : {}),
        },
        include: { user: { select: { id: true, email: true, status: true } }, branch: true, course: true, batch: true },
      });
      if (newDocumentFilePath && existing.documentFile && existing.documentFile !== newDocumentFilePath) {
        deleteUploadedFileIfLocal(existing.documentFile);
      }
      if (newProfileImagePath && existing.profileImage && existing.profileImage !== newProfileImagePath) {
        deleteUploadedFileIfLocal(existing.profileImage);
      }
      return res.status(200).json({ success: true, message: 'Profile updated successfully.', data: updated });
    }

    // Admin / Branch Admin internal editing of student details
    const {
      fullName,
      fatherName,
      motherName,
      email,
      mobile,
      dateOfBirth,
      gender,
      address,
      aadhaarNo,
      classLevel,
      studentId,
      branchId,
      courseId,
      batchId,
      approvalStatus,
      password,
      securityQuestion,
      securityAnswer,
    } = body;

    let cleanMobile = existing.mobile;
    if (mobile !== undefined) {
      cleanMobile = mobile.toString().trim().replace(/\D/g, '');
      if (cleanMobile && !/^\d{10}$/.test(cleanMobile)) {
        deleteUploadedFileIfLocal(newDocumentFilePath);
        deleteUploadedFileIfLocal(newProfileImagePath);
        return res.status(400).json({ success: false, message: 'Mobile number must be exactly 10 digits.' });
      }
    }

    let cleanAadhaar = existing.aadhaarNo;
    if (aadhaarNo !== undefined) {
      const stripped = aadhaarNo ? aadhaarNo.toString().trim().replace(/\D/g, '') : '';
      if (stripped && !/^\d{12}$/.test(stripped)) {
        deleteUploadedFileIfLocal(newDocumentFilePath);
        deleteUploadedFileIfLocal(newProfileImagePath);
        return res.status(400).json({ success: false, message: 'Aadhaar number must be exactly 12 digits.' });
      }
      cleanAadhaar = stripped || null;
    }

    const nextBranchId = isSuperOrGlobalAdmin && branchId !== undefined && branchId !== ''
      ? parseInt(branchId, 10)
      : existing.branchId;

    if (cleanAadhaar && nextBranchId) {
      const dupAadhaar = await prisma.studentProfile.findFirst({
        where: { aadhaarNo: cleanAadhaar, branchId: nextBranchId, id: { not: targetId } },
      });
      if (dupAadhaar) {
        deleteUploadedFileIfLocal(newDocumentFilePath);
        deleteUploadedFileIfLocal(newProfileImagePath);
        return res.status(409).json({
          success: false,
          message: `Aadhaar number ${cleanAadhaar} is already registered to another student at this branch.`,
        });
      }
    }

    const userUpdateData = {};
    if (email && email.trim().toLowerCase() !== existing.user.email.toLowerCase()) {
      const cleanEmail = email.trim().toLowerCase();
      const emailTaken = await prisma.user.findFirst({
        where: { email: cleanEmail, id: { not: existing.userId } },
      });
      if (emailTaken) {
        deleteUploadedFileIfLocal(newDocumentFilePath);
        deleteUploadedFileIfLocal(newProfileImagePath);
        return res.status(409).json({ success: false, message: `Email '${cleanEmail}' is already in use.` });
      }
      userUpdateData.email = cleanEmail;
    }

    if (password && password.trim().length > 0) {
      if (password.trim().length < 6) {
        deleteUploadedFileIfLocal(newDocumentFilePath);
        deleteUploadedFileIfLocal(newProfileImagePath);
        return res.status(400).json({ success: false, message: 'Password must be at least 6 characters.' });
      }
      const salt = await bcrypt.genSalt(10);
      userUpdateData.passwordHash = await bcrypt.hash(password.trim(), salt);
    }

    if (nextBranchId !== existing.branchId) {
      userUpdateData.branchId = nextBranchId;
    }

    const nextStatus = approvalStatus && ['ACTIVE', 'PENDING', 'SUSPENDED', 'BLOCKED'].includes(approvalStatus)
      ? approvalStatus
      : existing.approvalStatus;
    userUpdateData.status = nextStatus;

    let securityAnswerHashUpdate = undefined;
    if (securityAnswer && securityAnswer.trim()) {
      const salt = await bcrypt.genSalt(10);
      securityAnswerHashUpdate = await bcrypt.hash(securityAnswer.trim().toLowerCase(), salt);
    }

    const nextCourseId = courseId !== undefined ? (courseId ? parseInt(courseId, 10) : null) : existing.courseId;
    const nextBatchId = batchId !== undefined ? (batchId ? parseInt(batchId, 10) : null) : existing.batchId;

    const updatedStudent = await prisma.$transaction(async (tx) => {
      if (Object.keys(userUpdateData).length > 0) {
        await tx.user.update({ where: { id: existing.userId }, data: userUpdateData });
      }

      const sp = await tx.studentProfile.update({
        where: { id: targetId },
        data: {
          fullName: fullName !== undefined && fullName.trim() ? fullName.trim() : existing.fullName,
          fatherName: fatherName !== undefined ? (fatherName ? fatherName.trim() : null) : existing.fatherName,
          motherName: motherName !== undefined ? (motherName ? motherName.trim() : null) : existing.motherName,
          mobile: cleanMobile,
          dateOfBirth: dateOfBirth !== undefined ? (dateOfBirth ? new Date(dateOfBirth) : null) : existing.dateOfBirth,
          gender: gender !== undefined ? (gender || null) : existing.gender,
          address: address !== undefined ? (address ? address.trim() : null) : existing.address,
          aadhaarNo: cleanAadhaar,
          classLevel: classLevel !== undefined ? (classLevel ? classLevel.trim() : null) : existing.classLevel,
          studentId: studentId && studentId.trim() ? studentId.trim().toUpperCase() : existing.studentId,
          branchId: nextBranchId,
          courseId: nextCourseId,
          batchId: nextBatchId,
          approvalStatus: nextStatus,
          ...(securityQuestion !== undefined ? { securityQuestion: securityQuestion.trim() || existing.securityQuestion } : {}),
          ...(securityAnswerHashUpdate ? { securityAnswerHash: securityAnswerHashUpdate } : {}),
          ...(newDocumentFilePath ? { documentFile: newDocumentFilePath } : {}),
          ...(newProfileImagePath ? { profileImage: newProfileImagePath } : {}),
        },
        include: {
          user: { select: { id: true, email: true, status: true } },
          branch: { select: { id: true, name: true, branchCode: true } },
          course: { select: { id: true, name: true, code: true } },
          batch: { select: { id: true, name: true, code: true, schedule: true, startTime: true, endTime: true, daysOfWeek: true, branchId: true } },
        },
      });

      if (nextCourseId) {
        await tx.studentEnrollment.upsert({
          where: { studentId_courseId: { studentId: targetId, courseId: nextCourseId } },
          update: { batchId: nextBatchId, status: 'ACTIVE' },
          create: { studentId: targetId, courseId: nextCourseId, batchId: nextBatchId, status: 'ACTIVE' },
        });
      }

      return sp;
    });

    if (newDocumentFilePath && existing.documentFile && existing.documentFile !== newDocumentFilePath) {
      deleteUploadedFileIfLocal(existing.documentFile);
    }
    if (newProfileImagePath && existing.profileImage && existing.profileImage !== newProfileImagePath) {
      deleteUploadedFileIfLocal(existing.profileImage);
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      action: 'STUDENT_INFO_UPDATED',
      entityType: 'STUDENT',
      entityId: updatedStudent.studentId,
      branchId: updatedStudent.branchId,
      beforeState: {
        fullName: existing.fullName,
        email: existing.user.email,
        mobile: existing.mobile,
        courseId: existing.courseId,
        approvalStatus: existing.approvalStatus,
      },
      afterState: {
        fullName: updatedStudent.fullName,
        email: updatedStudent.user.email,
        mobile: updatedStudent.mobile,
        courseId: updatedStudent.courseId,
        approvalStatus: updatedStudent.approvalStatus,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Student '${updatedStudent.fullName}' updated successfully.`,
      data: updatedStudent,
    });
  } catch (error) {
    deleteUploadedFileIfLocal(newDocumentFilePath);
    deleteUploadedFileIfLocal(newProfileImagePath);
    next(error);
  }
}

/**
 * Assign a Course and/or Subscription Plan (Free or Paid) internally to a Student.
 * If an ACTIVE subscription is already running, the newly added subscription is QUEUED
 * and automatically activates when the current subscription ends.
 */
async function assignCourseOrSubscription(req, res, next) {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (!targetId || isNaN(targetId)) {
      return res.status(400).json({ success: false, message: 'Invalid student ID.' });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: targetId },
      include: { user: true, branch: true },
    });

    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    if (!isSuperOrGlobalAdmin) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId || student.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only manage students in your own branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const {
      courseId,
      batchId,
      setPrimaryCourse = false,
      courseBillingType = 'FREE',
      courseAmount,
      couponCode,
      planId,
      planBillingType = 'FREE',
      planAmount,
      paymentMethod = 'CASH',
      transactionId,
      notes,
    } = req.body;

    const parsedCourseId = courseId ? parseInt(courseId, 10) : null;
    const parsedBatchId = batchId ? parseInt(batchId, 10) : null;
    const parsedPlanId = planId ? parseInt(planId, 10) : null;

    if (!parsedCourseId && !parsedPlanId) {
      return res.status(400).json({
        success: false,
        message: 'Select at least a Course or a Subscription Plan to assign.',
        code: 'VALIDATION_ERROR',
      });
    }

    const courseObj = parsedCourseId
      ? await prisma.course.findUnique({ where: { id: parsedCourseId } })
      : null;
    if (parsedCourseId && !courseObj) {
      return res.status(404).json({ success: false, message: 'Selected course not found.' });
    }
    if (courseObj && !isSuperOrGlobalAdmin && student.branchId) {
      const branchCheck = await isCourseAllowedForBranch(prisma, student.branchId, courseObj);
      if (!branchCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: branchCheck.reason || 'Selected course is not offered by this branch.',
          code: 'COURSE_NOT_OFFERED_BY_BRANCH',
        });
      }
    }

    const batchObj = parsedBatchId
      ? await prisma.batch.findUnique({ where: { id: parsedBatchId } })
      : null;

    const planObj = parsedPlanId
      ? await prisma.subscriptionPlan.findUnique({ where: { id: parsedPlanId } })
      : null;
    if (parsedPlanId && !planObj) {
      return res.status(404).json({ success: false, message: 'Selected subscription plan not found.' });
    }

    const isCourseFree = courseBillingType !== 'PAY';
    const isPlanFree = planBillingType !== 'PAY';

    // Strict Duplicate Course & Subscription Guard
    // Branch Admin, Admin, or Super Admin cannot assign a duplicate active course or ongoing subscription
    // unless the previous enrollment / subscription has been cancelled first.
    if (courseObj) {
      const existingActiveEnrollment = await prisma.studentEnrollment.findFirst({
        where: {
          studentId: student.id,
          courseId: courseObj.id,
          status: 'ACTIVE',
        },
      });
      const existingAnyEnrollmentRow = existingActiveEnrollment
        ? existingActiveEnrollment
        : await prisma.studentEnrollment.findUnique({
            where: {
              studentId_courseId: { studentId: student.id, courseId: courseObj.id },
            },
          });
      const hasPrimaryOnlyCourse =
        student.courseId === courseObj.id &&
        (!existingAnyEnrollmentRow || existingAnyEnrollmentRow.status === 'ACTIVE');

      if (existingActiveEnrollment || hasPrimaryOnlyCourse) {
        return res.status(409).json({
          success: false,
          message: `Cannot assign duplicate course '${courseObj.name}'. This student is already actively enrolled — the student must cancel the existing enrollment first.`,
          code: 'DUPLICATE_COURSE_ASSIGNMENT',
        });
      }
    }

    if (planObj) {
      await syncStudentSubscriptions(prisma, student.id);
      const nowSub = new Date();
      const duplicateOngoingSub = await prisma.subscription.findFirst({
        where: {
          studentId: student.id,
          planId: planObj.id,
          OR: [
            { status: 'PENDING' },
            { status: { in: ['ACTIVE', 'QUEUED'] }, endDate: { gt: nowSub } },
          ],
        },
      });
      if (duplicateOngoingSub) {
        return res.status(409).json({
          success: false,
          message: `Cannot assign duplicate subscription plan '${planObj.name}'. This student already has a ${duplicateOngoingSub.status} subscription for this plan — the student must cancel it first.`,
          code: 'DUPLICATE_SUBSCRIPTION_ASSIGNMENT',
        });
      }
    }

    await ensureCouponSchema();

    let validatedCouponInfo = null;
    const cleanCouponCode = couponCode ? String(couponCode).trim().toUpperCase() : '';
    if (cleanCouponCode) {
      if (!courseObj || isCourseFree) {
        return res.status(400).json({
          success: false,
          message: 'Coupons can only be applied to a paid course selection.',
          code: 'COUPON_COURSE_REQUIRED',
        });
      }
      try {
        validatedCouponInfo = await validateCouponForCourse({
          code: cleanCouponCode,
          courseId: courseObj.id,
          studentId: student.id,
          studentBranchId: student.branchId || null,
        });
      } catch (couponErr) {
        return res.status(couponErr.status || 400).json({
          success: false,
          message: couponErr.message,
          code: couponErr.code || 'COUPON_INVALID',
        });
      }
    }

    const originalCourseFee = courseObj ? (parseFloat(courseObj.price || 0) || 0) : 0;
    const courseDiscountAmount = validatedCouponInfo ? validatedCouponInfo.discountAmount : 0;
    const resolvedCourseFee = courseObj && !isCourseFree
      ? (validatedCouponInfo
          ? validatedCouponInfo.finalAmount
          : (courseAmount !== undefined && courseAmount !== '' ? Math.max(0, parseFloat(courseAmount) || 0) : originalCourseFee))
      : 0;
    const resolvedPlanFee = planObj && !isPlanFree
      ? (planAmount !== undefined && planAmount !== '' ? Math.max(0, parseFloat(planAmount) || 0) : parseFloat(planObj.price || 0))
      : 0;

    const totalPaid = resolvedCourseFee + resolvedPlanFee;

    const txResult = await prisma.$transaction(async (tx) => {
      let enrollment = null;
      if (courseObj) {
        enrollment = await tx.studentEnrollment.upsert({
          where: { studentId_courseId: { studentId: student.id, courseId: courseObj.id } },
          update: {
            batchId: batchObj ? batchObj.id : undefined,
            status: 'ACTIVE',
          },
          create: {
            studentId: student.id,
            courseId: courseObj.id,
            batchId: batchObj ? batchObj.id : null,
            status: 'ACTIVE',
          },
          include: { course: true, batch: true },
        });

        if (!student.courseId || setPrimaryCourse) {
          await tx.studentProfile.update({
            where: { id: student.id },
            data: {
              courseId: courseObj.id,
              ...(batchObj ? { batchId: batchObj.id } : {}),
            },
          });
        }
      }

      let payment = null;
      if (totalPaid > 0 || validatedCouponInfo) {
        const paymentReference = await generatePaymentReference();
        const noteSegments = [`Admin Assignment (${req.user.role})`];
        if (courseObj) {
          noteSegments.push(
            validatedCouponInfo
              ? `Course '${courseObj.name}': PAID (₹${resolvedCourseFee}, Coupon ${validatedCouponInfo.coupon.code} -₹${courseDiscountAmount})`
              : `Course '${courseObj.name}': PAID (₹${resolvedCourseFee})`
          );
        }
        if (planObj) noteSegments.push(`Plan '${planObj.name}': PAID (₹${resolvedPlanFee})`);
        if (notes && notes.trim()) noteSegments.push(notes.trim());

        payment = await tx.payment.create({
          data: {
            paymentReference,
            studentId: student.id,
            branchId: student.branchId,
            planId: planObj ? planObj.id : null,
            courseId: courseObj ? courseObj.id : null,
            couponId: validatedCouponInfo ? validatedCouponInfo.coupon.id : null,
            couponCode: validatedCouponInfo ? validatedCouponInfo.coupon.code : null,
            originalAmount: courseObj ? originalCourseFee : null,
            discountAmount: validatedCouponInfo ? courseDiscountAmount : null,
            amount: totalPaid,
            paymentMethod: (paymentMethod || 'CASH').trim(),
            transactionId: transactionId ? transactionId.trim() : (validatedCouponInfo ? validatedCouponInfo.coupon.code : null),
            paymentDate: new Date(),
            status: 'VERIFIED',
            verifiedBy: req.user.id,
            verifiedAt: new Date(),
            internalNotes: noteSegments.join(' | '),
          },
        });

        if (validatedCouponInfo) {
          await redeemCouponAtomic(tx, {
            coupon: validatedCouponInfo.coupon,
            studentId: student.id,
            courseId: courseObj.id,
            paymentId: payment.id,
            discountApplied: courseDiscountAmount,
            finalPaidAmount: resolvedCourseFee,
          });
        }
      }

      let createdSub = null;
      let isQueued = false;
      if (planObj) {
        const subResult = await createOrQueueSubscription(tx, {
          studentId: student.id,
          branchId: student.branchId,
          planId: planObj.id,
          durationDays: planObj.durationDays,
          paymentId: payment ? payment.id : null,
          activatedBy: req.user.id,
        });
        createdSub = subResult.subscription;
        isQueued = subResult.isQueued;
      }

      if (student.approvalStatus === 'PENDING') {
        await tx.studentProfile.update({
          where: { id: student.id },
          data: { approvalStatus: 'ACTIVE', approvedBy: req.user.id, approvedAt: new Date() },
        });
        await tx.user.update({
          where: { id: student.userId },
          data: { status: 'ACTIVE' },
        });
      }

      const notifParts = [];
      if (courseObj) notifParts.push(`Course '${courseObj.name}' (${isCourseFree ? 'Free' : `Paid ₹${resolvedCourseFee}`})`);
      if (createdSub) {
        notifParts.push(
          isQueued
            ? `Subscription '${planObj.name}' (${isPlanFree ? 'Free' : `Paid ₹${resolvedPlanFee}`}) queued and set to activate automatically on ${new Date(createdSub.startDate).toLocaleDateString()} after your running plan ends`
            : `Subscription '${planObj.name}' (${isPlanFree ? 'Free' : `Paid ₹${resolvedPlanFee}`}) activated immediately until ${new Date(createdSub.endDate).toLocaleDateString()}`
        );
      }

      await tx.notification.create({
        data: {
          userId: student.userId,
          branchId: student.branchId,
          title: 'New Course / Subscription Added',
          message: `${notifParts.join(' & ')}.`,
          type: 'SUCCESS',
          link: planObj ? '/student/subscription' : '/student/materials',
        },
      });

      return { enrollment, subscription: createdSub, isQueued, payment };
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      action: 'STUDENT_COURSE_SUBSCRIPTION_ASSIGNED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      branchId: student.branchId,
      afterState: {
        courseId: courseObj?.id || null,
        courseBilling: courseObj ? (isCourseFree ? 'FREE' : 'PAY') : null,
        planId: planObj?.id || null,
        planBilling: planObj ? (isPlanFree ? 'FREE' : 'PAY') : null,
        queued: txResult.isQueued,
        totalPaid,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: txResult.isQueued
        ? `Added successfully. Subscription '${planObj.name}' is queued to start automatically on ${new Date(txResult.subscription.startDate).toLocaleDateString()} after the current subscription ends.`
        : 'Course / subscription assigned successfully.',
      data: txResult,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Cancel an active course enrollment for a student (Admin / Branch Admin)
 */
async function cancelStudentEnrollment(req, res, next) {
  try {
    const studentProfileId = parseInt(req.params.id, 10);
    const courseId = parseInt(req.params.courseId, 10);
    if (!studentProfileId || isNaN(studentProfileId) || !courseId || isNaN(courseId)) {
      return res.status(400).json({ success: false, message: 'Valid student ID and course ID are required.' });
    }

    const student = await prisma.studentProfile.findUnique({
      where: { id: studentProfileId },
      include: { enrollments: { where: { status: 'ACTIVE' } } },
    });
    if (!student) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    if (!isSuperOrGlobalAdmin) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId || student.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only manage students in your own branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentEnrollment.upsert({
        where: { studentId_courseId: { studentId: student.id, courseId } },
        update: { status: 'INACTIVE' },
        create: { studentId: student.id, courseId, status: 'INACTIVE' },
      });

      if (student.courseId === courseId) {
        const nextActive = await tx.studentEnrollment.findFirst({
          where: { studentId: student.id, status: 'ACTIVE', courseId: { not: courseId } },
          orderBy: { enrolledAt: 'desc' },
        });
        await tx.studentProfile.update({
          where: { id: student.id },
          data: {
            courseId: nextActive ? nextActive.courseId : null,
            batchId: nextActive ? nextActive.batchId : null,
          },
        });
      }
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      action: 'STUDENT_ENROLLMENT_CANCELLED',
      entityType: 'STUDENT',
      entityId: student.studentId,
      branchId: student.branchId,
      afterState: { studentId: student.id, courseId, status: 'INACTIVE' },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Course enrollment cancelled successfully.',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllStudents,
  getPendingStudents,
  getStudentById,
  updateStudent,
  assignCourseOrSubscription,
  cancelStudentEnrollment,
  approveStudent,
  rejectStudent,
  suspendStudent,
  activateStudent,
  assignStudentBranch,
  deleteStudent,
};
