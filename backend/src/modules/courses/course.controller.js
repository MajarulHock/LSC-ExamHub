// ============================================================
// LSC ExamHub - Course & Academic Management Controller
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { generatePaymentReference } = require('../../utils/idGenerator');
const { ensureCompressedDocument, deleteUploadedFileIfLocal, isImageFile } = require('../../utils/imageCompressor');
const { withTransactionIdLock, assertUniqueTransactionId } = require('../../utils/paymentSecurity');
const {
  ensureCouponSchema,
  validateCouponForCourse,
  redeemCouponAtomic,
} = require('../coupons/coupon.service');
const {
  ensurePricingSchema,
  parseExtendedPricing,
} = require('../../utils/pricingHelper');
const { ensureBatchSchema } = require('./batch.service');
const {
  ensureBranchCourseSchema,
  buildBranchConductedCoursesWhere,
  isCourseAllowedForBranch,
} = require('../branches/branchCourse.service');
const { getOrSet, invalidateNamespace } = require('../../utils/cacheService');
const {
  getGlobalPaymentSettings,
  resolveBranchPaymentCoordinates,
} = require('../../utils/paymentRouting');

/**
 * Get all courses
 */
async function getAllCourses(req, res, next) {
  try {
    await Promise.all([ensurePricingSchema(), ensureBranchCourseSchema(), ensureBatchSchema()]);
    const search = req.query.search ? req.query.search.trim() : '';
    const status = req.query.status || (req.user?.role === 'STUDENT' ? 'ACTIVE' : undefined);
    const classLevel = req.query.classLevel ? req.query.classLevel.trim() : '';
    const activeBatchBranchId = (() => {
      if (req.query.conductedByBranchId && !isNaN(parseInt(req.query.conductedByBranchId, 10))) {
        return parseInt(req.query.conductedByBranchId, 10);
      }
      if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        return parseInt(req.query.branchId, 10);
      }
      if (req.user && !['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
        return req.user.branchId || req.user.studentProfile?.branchId || req.user.teacherProfile?.branchId || null;
      }
      return null;
    })();
    const batchOnlyActive = !req.user || req.user.role === 'STUDENT';
    const batchWhere = {
      ...(batchOnlyActive ? { status: 'ACTIVE' } : {}),
      ...(activeBatchBranchId
        ? { OR: [{ branchId: activeBatchBranchId }, { branchId: null }] }
        : {}),
    };

    let branchFilter = {};
    if (req.query.scope) {
      if (req.query.scope.toUpperCase() === 'GLOBAL') {
        branchFilter = {
          OR: [{ scope: 'GLOBAL' }, { branchId: null }],
        };
      } else {
        branchFilter = { scope: req.query.scope.toUpperCase() };
      }
    } else if (req.query.superAdminOnly === 'true') {
      branchFilter = {
        OR: [{ scope: 'GLOBAL' }, { branchId: null }],
      };
    } else if (req.user?.role === 'SUPER_ADMIN' || req.user?.role === 'ADMIN') {
      if (req.query.conductedByBranchId && !isNaN(parseInt(req.query.conductedByBranchId, 10))) {
        const scoped = await buildBranchConductedCoursesWhere(prisma, parseInt(req.query.conductedByBranchId, 10));
        branchFilter = scoped.prismaWhere;
      } else if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        branchFilter = { branchId: parseInt(req.query.branchId, 10) };
      }
    } else if (req.user) {
      const userBranchId = req.user.branchId || req.user.studentProfile?.branchId || req.user.teacherProfile?.branchId;
      if (userBranchId) {
        const scoped = await buildBranchConductedCoursesWhere(prisma, userBranchId);
        branchFilter = scoped.prismaWhere;
      } else {
        branchFilter = { scope: 'GLOBAL' };
      }
    } else {
      // Unauthenticated / public (e.g., student admission registration catalog when a branch is selected)
      if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        const scoped = await buildBranchConductedCoursesWhere(prisma, parseInt(req.query.branchId, 10));
        branchFilter = scoped.prismaWhere;
      } else {
        // Return active courses for public catalog showcase
        branchFilter = {};
      }
    }

    const where = {
      ...branchFilter,
      ...(status ? { status } : {}),
      ...(classLevel
        ? {
            OR: [
              { classLevel: classLevel },
              { classLevel: 'ALL' },
              { classLevel: null },
              { subjects: { some: { classLevel } } },
            ],
          }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { code: { contains: search } },
              { description: { contains: search } },
            ],
          }
        : {}),
    };

    const hasPagination = req.query.page !== undefined || req.query.limit !== undefined;
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit || '100', 10) || 100));
    const skip = (page - 1) * limit;

    const cacheKey = `list:u${req.user?.role || 'PUB'}:b${
      req.query.conductedByBranchId ||
      req.query.branchId ||
      req.user?.branchId ||
      req.user?.studentProfile?.branchId ||
      'ALL'
    }:sc${req.query.scope || 'ANY'}:st${status || 'ANY'}:cl${classLevel || 'ANY'}:p${hasPagination ? page : 'ALL'}:l${hasPagination ? limit : 'ALL'}:q${search.toLowerCase()}`;

    const { totalCourses, courses } = await getOrSet('courses', cacheKey, 20, async () => {
      const [cnt, rows] = await Promise.all([
        hasPagination ? prisma.course.count({ where }) : Promise.resolve(null),
        prisma.course.findMany({
          where,
          ...(hasPagination ? { skip, take: limit } : {}),
          orderBy: { createdAt: 'desc' },
          include: {
            branch: {
              select: {
                id: true,
                name: true,
                branchCode: true,
                paymentUpiId: true,
                paymentAccountName: true,
                paymentBankName: true,
                paymentBankBranch: true,
                paymentAccountNumber: true,
                paymentIfscCode: true,
                paymentQrCodeUrl: true,
                paymentDynamicQrEnabled: true,
                bundleDiscountPercent: true,
              },
            },
            subjects: {
              select: { id: true, name: true, code: true, _count: { select: { chapters: true } } },
            },
            batches: {
              where: batchWhere,
              orderBy: [{ branchId: 'desc' }, { createdAt: 'desc' }],
              select: {
                id: true,
                name: true,
                code: true,
                branchId: true,
                classLevel: true,
                startTime: true,
                endTime: true,
                daysOfWeek: true,
                schedule: true,
                instructor: true,
                startDate: true,
                endDate: true,
                status: true,
                branch: { select: { id: true, name: true, branchCode: true } },
              },
            },
            branchGlobalCourses: {
              select: { branchId: true },
            },
            _count: {
              select: { students: true, enrollments: true, materials: true, exams: true },
            },
          },
        }),
      ]);
      return { totalCourses: cnt, courses: rows };
    });

    return res.status(200).json({
      success: true,
      message: 'Courses retrieved successfully.',
      data: courses,
      ...(hasPagination
        ? {
            meta: {
              page,
              limit,
              total: totalCourses,
              totalPages: Math.ceil(totalCourses / limit),
            },
          }
        : {}),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get single course with curriculum hierarchy
 */
async function getCourseById(req, res, next) {
  try {
    await Promise.all([ensurePricingSchema(), ensureBatchSchema()]);
    const courseId = parseInt(req.params.id, 10);
    const detailBranchId =
      req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))
        ? parseInt(req.query.branchId, 10)
        : req.user && !['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)
        ? req.user.branchId || req.user.studentProfile?.branchId || null
        : null;

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        subjects: {
          include: {
            chapters: {
              include: {
                materials: {
                  where: { status: 'ACTIVE' },
                  select: {
                    id: true,
                    title: true,
                    type: true,
                    fileSize: true,
                    isDownloadable: true,
                    publishedAt: true,
                  },
                },
              },
            },
          },
        },
        modules: { orderBy: { sortOrder: 'asc' } },
        batches: {
          where: {
            ...(!req.user || req.user.role === 'STUDENT' ? { status: 'ACTIVE' } : {}),
            ...(detailBranchId ? { OR: [{ branchId: detailBranchId }, { branchId: null }] } : {}),
          },
          orderBy: [{ branchId: 'desc' }, { createdAt: 'desc' }],
          include: { branch: { select: { id: true, name: true, branchCode: true } } },
        },
        _count: {
          select: { students: true, materials: true, exams: true },
        },
      },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found.',
        code: 'COURSE_NOT_FOUND',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Course details retrieved.',
      data: course,
    });
  } catch (error) {
    next(error);
  }
}

function normalizeCourseFeaturesInput(rawFeatures, rawHighlights) {
  const candidate = rawFeatures !== undefined ? rawFeatures : rawHighlights;
  if (candidate === undefined) return undefined;
  if (candidate === null) return null;
  if (Array.isArray(candidate)) {
    const joined = candidate.map((v) => String(v || '').trim()).filter(Boolean).join('\n');
    return joined || null;
  }
  const text = String(candidate).trim();
  return text || null;
}

/**
 * Create a new course
 */
async function createCourse(req, res, next) {
  try {
    await ensurePricingSchema();
    const { name, code, description, features, highlights, duration, price, thumbnail, modules, scope, branchId, status, classLevel } = req.body;

    if (!name || !code) {
      return res.status(400).json({
        success: false,
        message: 'Course name and course code are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const trimmedCode = code.trim().toUpperCase();

    // Check if code is already used
    const existingCode = await prisma.course.findUnique({
      where: { code: trimmedCode },
    });
    if (existingCode) {
      return res.status(400).json({
        success: false,
        message: `Course code "${trimmedCode}" is already in use. Please choose a unique code.`,
        code: 'CODE_EXISTS',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';

    let courseScope = 'GLOBAL';
    let targetBranchId = null;

    if (isSuperAdmin) {
      courseScope = scope === 'BRANCH' ? 'BRANCH' : 'GLOBAL';
      targetBranchId = courseScope === 'BRANCH' && branchId ? parseInt(branchId, 10) : null;
    } else {
      // Branch Admin creates BRANCH courses only
      courseScope = 'BRANCH';
      targetBranchId = req.user.branchId;
      if (!targetBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Branch Admin is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
    }

    let parsedPrice = 0.00;
    if (price !== undefined && price !== null && price !== '') {
      const p = parseFloat(price);
      if (isNaN(p) || p < 0) {
        return res.status(400).json({
          success: false,
          message: 'Course fee must be a valid non-negative number.',
          code: 'VALIDATION_ERROR',
        });
      }
      parsedPrice = p;
    }

    const extPricing = parseExtendedPricing(req.body);
    if (extPricing.error) {
      return res.status(400).json({
        success: false,
        message: extPricing.error,
        code: 'VALIDATION_ERROR',
      });
    }

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const normalizedFeatures = normalizeCourseFeaturesInput(features, highlights);

    const course = await prisma.course.create({
      data: {
        code: trimmedCode,
        name: name.trim(),
        slug: `${slug}-${Date.now().toString().slice(-4)}`,
        description: description || null,
        features: normalizedFeatures !== undefined ? normalizedFeatures : null,
        duration: duration || null,
        price: parsedPrice,
        ...extPricing.data,
        thumbnail: thumbnail || '/logo/logo.png',
        classLevel: classLevel && classLevel.trim() ? classLevel.trim() : null,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        scope: courseScope,
        branchId: targetBranchId,
        createdBy: req.user.id,
        modules: modules && Array.isArray(modules) ? {
          create: modules.map((m, idx) => ({
            title: m.title || `Module ${idx + 1}`,
            description: m.description || null,
            sortOrder: idx + 1,
          })),
        } : undefined,
      },
      include: { branch: true },
    });

    const auditAction = req.user.role === 'BRANCH_ADMIN' ? 'BRANCH_COURSE_CREATED' : 'COURSE_CREATED';

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: targetBranchId,
      action: auditAction,
      entityType: 'COURSE',
      entityId: course.code,
      afterState: course,
      req,
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    return res.status(201).json({
      success: true,
      message: 'Course created successfully.',
      data: course,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update course
 */
async function updateCourse(req, res, next) {
  try {
    await ensurePricingSchema();
    const courseId = parseInt(req.params.id, 10);
    const existing = await prisma.course.findUnique({ where: { id: courseId } });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Course not found.',
        code: 'COURSE_NOT_FOUND',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';

    // Branch Admin can manage only BRANCH courses belonging to their branch
    if (!isSuperAdmin) {
      if (existing.scope === 'GLOBAL' || existing.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Branch Admins can only manage courses belonging to their assigned branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const { name, code, description, features, highlights, duration, price, status, thumbnail, scope, branchId, classLevel } = req.body;
    const normalizedFeatures = normalizeCourseFeaturesInput(features, highlights);

    const trimmedCode = code ? code.trim().toUpperCase() : undefined;
    if (trimmedCode && trimmedCode !== existing.code) {
      const codeTaken = await prisma.course.findUnique({ where: { code: trimmedCode } });
      if (codeTaken) {
        return res.status(400).json({
          success: false,
          message: `Course code "${trimmedCode}" is already in use by another course.`,
          code: 'CODE_EXISTS',
        });
      }
    }

    let parsedPrice = undefined;
    if (price !== undefined && price !== null && price !== '') {
      const p = parseFloat(price);
      if (isNaN(p) || p < 0) {
        return res.status(400).json({
          success: false,
          message: 'Course fee must be a valid non-negative number.',
          code: 'VALIDATION_ERROR',
        });
      }
      parsedPrice = p;
    } else if (price === '') {
      parsedPrice = 0.00;
    }

    const extPricing = parseExtendedPricing(req.body, existing);
    if (extPricing.error) {
      return res.status(400).json({
        success: false,
        message: extPricing.error,
        code: 'VALIDATION_ERROR',
      });
    }

    let targetScope = undefined;
    let targetBranchId = undefined;
    if (isSuperAdmin) {
      if (scope !== undefined) {
        targetScope = scope === 'BRANCH' ? 'BRANCH' : 'GLOBAL';
        targetBranchId = targetScope === 'BRANCH' && branchId ? parseInt(branchId, 10) : null;
      } else if (branchId !== undefined) {
        targetBranchId = existing.scope === 'BRANCH' && branchId ? parseInt(branchId, 10) : null;
      }
    }

    const course = await prisma.course.update({
      where: { id: courseId },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(trimmedCode ? { code: trimmedCode } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(normalizedFeatures !== undefined ? { features: normalizedFeatures } : {}),
        ...(duration !== undefined ? { duration } : {}),
        ...(parsedPrice !== undefined ? { price: parsedPrice } : {}),
        ...extPricing.data,
        ...(status ? { status } : {}),
        ...(thumbnail ? { thumbnail } : {}),
        ...(classLevel !== undefined ? { classLevel: classLevel && classLevel.trim() ? classLevel.trim() : null } : {}),
        ...(targetScope !== undefined ? { scope: targetScope } : {}),
        ...(targetBranchId !== undefined ? { branchId: targetBranchId } : {}),
      },
      include: { branch: true },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: course.branchId,
      action: 'COURSE_UPDATED',
      entityType: 'COURSE',
      entityId: course.code,
      afterState: course,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Course updated successfully.',
      data: course,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete course
 * Super Admin can delete any course. Branch Admin can delete only their branch courses.
 * Supports timeOption: IMMEDIATE, IN_1_HOUR, IN_24_HOURS, IN_7_DAYS, CUSTOM
 */
async function deleteCourse(req, res, next) {
  try {
    const courseId = parseInt(req.params.id, 10);
    if (!courseId || isNaN(courseId)) {
      return res.status(400).json({ success: false, message: 'Invalid course ID.' });
    }

    const existing = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        _count: {
          select: { students: true, exams: true },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Course not found.',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';
    if (!isSuperAdmin) {
      if (req.user.role !== 'BRANCH_ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Only administrators can delete courses.',
          code: 'FORBIDDEN_ROLE',
        });
      }
      if (existing.scope === 'GLOBAL' || !existing.branchId || existing.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only delete courses belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    // Time option handling
    const timeOption = req.body?.timeOption || req.query?.timeOption || 'IMMEDIATE';
    const scheduledAt = req.body?.scheduledAt || req.query?.scheduledAt || null;
    const deletionReason = req.body?.reason || req.query?.reason || 'Administrative course deletion';

    if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
      await prisma.course.update({
        where: { id: courseId },
        data: { status: 'INACTIVE' },
      });

      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.adminProfile?.fullName || req.user.email,
        actorRole: req.user.role,
        branchId: existing.branchId,
        action: 'COURSE_DELETION_SCHEDULED',
        entityType: 'COURSE',
        entityId: existing.code,
        beforeState: { ...existing, timeOption, scheduledAt, deletionReason },
        afterState: { status: 'INACTIVE (SCHEDULED_FOR_DELETION)', scheduledAt, timeOption },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Course "${existing.name}" (${existing.code}) has been set to inactive and scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
        data: {
          id: courseId,
          timeOption,
          scheduledAt,
          isScheduled: true,
        },
      });
    }

    // Immediate deletion: clean up related relations in atomic transaction
    await prisma.$transaction(async (tx) => {
      // 1. Unlink student profiles from this course
      await tx.studentProfile.updateMany({
        where: { courseId },
        data: { courseId: null, batchId: null },
      });

      // 2. Clean up batches and related batch assignments/enrollments
      const batches = await tx.batch.findMany({
        where: { courseId },
        select: { id: true },
      });
      const batchIds = batches.map((b) => b.id);
      if (batchIds.length > 0) {
        await tx.studentProfile.updateMany({
          where: { batchId: { in: batchIds } },
          data: { batchId: null },
        });
        await tx.examAssignment.updateMany({
          where: { batchId: { in: batchIds } },
          data: { batchId: null },
        });
        await tx.studentEnrollment.deleteMany({
          where: { batchId: { in: batchIds } },
        });
        await tx.batch.deleteMany({
          where: { courseId },
        });
      }

      // 3. Unlink exams
      await tx.exam.updateMany({
        where: { courseId },
        data: { courseId: null },
      });

      // 4. Unlink questions
      await tx.question.updateMany({
        where: { courseId },
        data: { courseId: null },
      });

      // 5. Clean up course materials
      await tx.courseMaterial.deleteMany({
        where: { courseId },
      });

      // 6. Clean up course enrollments & coupons, unlink payments
      await tx.studentEnrollment.deleteMany({
        where: { courseId },
      });
      await tx.coupon.deleteMany({
        where: { courseId },
      }).catch(() => {});
      await tx.payment.updateMany({
        where: { courseId },
        data: { courseId: null },
      }).catch(() => {});

      // 7. Clean up course modules
      await tx.courseModule.deleteMany({
        where: { courseId },
      });

      // 8. Clean up chapters & subjects
      const subjects = await tx.subject.findMany({
        where: { courseId },
        select: { id: true },
      });
      const subjectIds = subjects.map((s) => s.id);
      if (subjectIds.length > 0) {
        await tx.chapter.deleteMany({
          where: { subjectId: { in: subjectIds } },
        });
        await tx.subject.deleteMany({
          where: { courseId },
        });
      }

      // 9. Delete course
      await tx.course.delete({ where: { id: courseId } });
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId,
      action: 'COURSE_DELETED',
      entityType: 'COURSE',
      entityId: existing.code,
      beforeState: existing,
      afterState: { deleted: true, deletedAt: new Date().toISOString() },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Course "${existing.name}" (${existing.code}) deleted successfully.`,
      data: { id: courseId, deletedAt: new Date().toISOString() },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a subject under a course
 */
async function createSubject(req, res, next) {
  try {
    const { courseId, name, code, description, sortOrder } = req.body;
    if (!courseId || !name) {
      return res.status(400).json({
        success: false,
        message: 'Course ID and subject name are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const subject = await prisma.subject.create({
      data: {
        courseId: parseInt(courseId, 10),
        name: name.trim(),
        code: code ? code.trim().toUpperCase() : null,
        description,
        sortOrder: sortOrder ? parseInt(sortOrder, 10) : 0,
        status: 'ACTIVE',
      },
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    return res.status(201).json({
      success: true,
      message: 'Subject added successfully.',
      data: subject,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a chapter under a subject
 */
async function createChapter(req, res, next) {
  try {
    const { subjectId, title, description, sortOrder } = req.body;
    if (!subjectId || !title) {
      return res.status(400).json({
        success: false,
        message: 'Subject ID and chapter title are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const chapter = await prisma.chapter.create({
      data: {
        subjectId: parseInt(subjectId, 10),
        title: title.trim(),
        description,
        sortOrder: sortOrder ? parseInt(sortOrder, 10) : 0,
        status: 'ACTIVE',
      },
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    return res.status(201).json({
      success: true,
      message: 'Chapter created successfully.',
      data: chapter,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a batch under a course
 */
async function createBatch(req, res, next) {
  try {
    const { courseId, name, code, startDate, endDate, schedule, instructor } = req.body;
    if (!courseId || !name || !code) {
      return res.status(400).json({
        success: false,
        message: 'Course ID, batch name, and batch code are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const batch = await prisma.batch.create({
      data: {
        courseId: parseInt(courseId, 10),
        name: name.trim(),
        code: code.trim().toUpperCase(),
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
        schedule,
        instructor,
        status: 'ACTIVE',
      },
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    return res.status(201).json({
      success: true,
      message: 'Batch created successfully.',
      data: batch,
    });
  } catch (error) {
    next(error);
  }
}


/**
 * Student enrolls in or purchases a course
 * Grants full access to course materials
 */
async function enrollCourse(req, res, next) {
  try {
    const courseId = parseInt(req.params.id, 10);
    if (!courseId || isNaN(courseId)) {
      return res.status(400).json({ success: false, message: 'Invalid course ID.' });
    }

    if (!req.student) {
      return res.status(403).json({
        success: false,
        message: 'Only registered students can enroll in courses.',
        code: 'STUDENT_REQUIRED',
      });
    }

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: { branch: true },
    });

    if (!course || course.status !== 'ACTIVE') {
      return res.status(404).json({
        success: false,
        message: 'Course not found or currently unavailable for enrollment.',
        code: 'COURSE_NOT_FOUND',
      });
    }

    if (course.scope === 'BRANCH' && course.branchId && req.student.branchId !== course.branchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. This course is exclusive to another branch.',
        code: 'CROSS_BRANCH_DENIED',
      });
    }

    if (req.student.branchId) {
      const branchCourseCheck = await isCourseAllowedForBranch(prisma, req.student.branchId, course);
      if (!branchCourseCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: branchCourseCheck.reason || 'This global course is not offered by your branch.',
          code: 'COURSE_NOT_OFFERED_BY_BRANCH',
        });
      }
    }

    await ensureCouponSchema();

    const {
      batchId,
      couponCode,
      paymentMethod = 'UPI',
      transactionId,
      amount,
    } = req.body || {};

    const existingEnrollment = await prisma.studentEnrollment.findUnique({
      where: {
        studentId_courseId: {
          studentId: req.student.id,
          courseId,
        },
      },
      include: { course: true, batch: true },
    });

    if (existingEnrollment && existingEnrollment.status === 'ACTIVE') {
      return res.status(200).json({
        success: true,
        message: `You are already enrolled in "${course.name}". Study materials are accessible immediately.`,
        data: {
          enrollment: existingEnrollment,
          course,
          alreadyEnrolled: true,
          hasExamAccess: false,
        },
      });
    }

    const originalPrice = Math.max(0, Math.round((parseFloat(course.price || 0) || 0) * 100) / 100);
    const trimmedCoupon = couponCode ? String(couponCode).trim().toUpperCase() : '';
    const isCheckoutAttempt =
      Boolean(trimmedCoupon) ||
      Boolean(transactionId && String(transactionId).trim()) ||
      Boolean(req.file) ||
      amount !== undefined;

    let validatedCouponInfo = null;
    if (trimmedCoupon) {
      try {
        validatedCouponInfo = await validateCouponForCourse({
          code: trimmedCoupon,
          courseId,
          studentId: req.student.id,
          studentBranchId: req.student.branchId || req.user.branchId || null,
        });
      } catch (couponErr) {
        return res.status(couponErr.status || 400).json({
          success: false,
          message: couponErr.message,
          code: couponErr.code || 'COUPON_INVALID',
        });
      }
    }

    const discountAmount = validatedCouponInfo ? validatedCouponInfo.discountAmount : 0;
    const finalPayable = validatedCouponInfo ? validatedCouponInfo.finalAmount : originalPrice;

    // Paid course checkout from student profile/courses requires payment proof/UTR unless discounted to zero
    if (originalPrice > 0 && finalPayable > 0 && isCheckoutAttempt) {
      let cleanTxn = transactionId ? String(transactionId).trim() : '';
      if (!cleanTxn) {
        return res.status(400).json({
          success: false,
          message: `Please enter the UPI / Transaction reference ID for ₹${finalPayable.toFixed(2)}.`,
          code: 'VALIDATION_ERROR',
        });
      }

      try {
        cleanTxn = (await assertUniqueTransactionId(prisma, cleanTxn)) || cleanTxn;
      } catch (dupErr) {
        return res.status(dupErr.status || 409).json({
          success: false,
          message: dupErr.message,
          code: dupErr.code || 'DUPLICATE_TRANSACTION_ID',
        });
      }

      if (amount !== undefined && amount !== '') {
        const submittedAmount = parseFloat(amount);
        if (!Number.isFinite(submittedAmount) || submittedAmount < finalPayable - 0.01) {
          return res.status(400).json({
            success: false,
            message: `Minimum payable amount after discount is ₹${finalPayable.toFixed(2)}.`,
            code: 'INVALID_PAYMENT_AMOUNT',
          });
        }
      }

      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'Payment receipt / screenshot image is mandatory.',
          code: 'PAYMENT_PROOF_REQUIRED',
        });
      }
      if (!isImageFile(req.file)) {
        return res.status(400).json({
          success: false,
          message: 'Payment receipt / screenshot must be an image file (JPG, PNG, or WebP).',
          code: 'INVALID_PROOF_FILE_TYPE',
        });
      }

      let proofFile = null;
      if (req.file) {
        const compressedProof = await ensureCompressedDocument(req.file, '/uploads/payment-proofs');
        proofFile = compressedProof?.urlPath || null;
      }

      const studentBranchId = course.scope === 'BRANCH' && course.branchId ? course.branchId : (req.student.branchId || req.user.branchId || null);
      const globalSettings = await getGlobalPaymentSettings(prisma);
      const branchForPayment =
        course.scope === 'BRANCH'
          ? course.branch || (studentBranchId ? await prisma.branch.findUnique({ where: { id: studentBranchId } }) : null)
          : studentBranchId
          ? await prisma.branch.findUnique({ where: { id: studentBranchId } })
          : null;
      const resolvedPayment = resolveBranchPaymentCoordinates(branchForPayment, globalSettings);

      let createdPayment;
      try {
        createdPayment = await withTransactionIdLock(cleanTxn, async (lockedTxn) => {
          const finalTxn = lockedTxn
            ? (await assertUniqueTransactionId(prisma, lockedTxn)) || lockedTxn
            : cleanTxn;
          const paymentReference = await generatePaymentReference();

          return prisma.$transaction(async (tx) => {
            // Lock coupon row (X-lock via FOR UPDATE) BEFORE inserting payments row
            // (which takes S-lock on coupons FK) to prevent MySQL InnoDB 1213 deadlocks.
            let redemptionRecord = null;
            if (validatedCouponInfo) {
              const redeemed = await redeemCouponAtomic(tx, {
                coupon: validatedCouponInfo.coupon,
                studentId: req.student.id,
                courseId: course.id,
                paymentId: null,
                discountApplied: discountAmount,
                finalPaidAmount: finalPayable,
              });
              redemptionRecord = redeemed.redemption;
            }

            const noteParts = [`Course Purchase (${resolvedPayment.recipientScope} UPI): ${course.name} (${course.code})`];
            if (validatedCouponInfo) {
              noteParts.push(
                `Coupon ${validatedCouponInfo.coupon.code} applied (-₹${discountAmount.toFixed(2)} off ₹${originalPrice.toFixed(2)})`
              );
            }

            const pmt = await tx.payment.create({
              data: {
                paymentReference,
                studentId: req.student.id,
                branchId: studentBranchId,
                courseId: course.id,
                couponId: validatedCouponInfo ? validatedCouponInfo.coupon.id : null,
                couponCode: validatedCouponInfo ? validatedCouponInfo.coupon.code : null,
                originalAmount: originalPrice,
                discountAmount,
                amount: finalPayable,
                paymentMethod: String(paymentMethod || 'UPI').trim(),
                transactionId: finalTxn,
                recipientScope: resolvedPayment.recipientScope,
                recipientUpiId: resolvedPayment.payment_upi_id || null,
                paymentDate: new Date(),
                proofFile,
                status: 'PENDING',
                internalNotes: noteParts.join(' | '),
              },
              include: { course: true, coupon: true },
            });

            if (redemptionRecord) {
              await tx.couponRedemption.update({
                where: { id: redemptionRecord.id },
                data: { paymentId: pmt.id },
              });
            }

            return pmt;
          }, { maxWait: 15000, timeout: 30000 });
        });
      } catch (txErr) {
        if (proofFile) deleteUploadedFileIfLocal(proofFile);
        throw txErr;
      }
      const paymentReference = createdPayment.paymentReference;

      // Notify Super Admin / Admin and Branch Admins for verification
      const adminTargets = await prisma.user.findMany({
        where: {
          OR: [
            { role: { in: ['SUPER_ADMIN', 'ADMIN'] } },
            ...(studentBranchId ? [{ role: 'BRANCH_ADMIN', branchId: studentBranchId }] : []),
          ],
          status: 'ACTIVE',
        },
        select: { id: true },
      });

      if (adminTargets.length > 0) {
        await prisma.notification.createMany({
          data: adminTargets.map((admin) => ({
            userId: admin.id,
            branchId: studentBranchId,
            title: 'New Course Purchase Pending Verification',
            message: `Student ${req.student.fullName} (${req.student.studentId}) purchased "${course.name}" for ₹${finalPayable.toFixed(2)}${validatedCouponInfo ? ` using coupon ${validatedCouponInfo.coupon.code}` : ''} (Ref: ${paymentReference}).`,
            type: 'INFO',
            link: '/admin/payments',
          })),
        });
      }

      await recordAudit({
        actorId: req.user.id,
        actorName: req.student.fullName || req.user.email,
        actorRole: 'STUDENT',
        branchId: studentBranchId,
        action: 'COURSE_PURCHASE_SUBMITTED',
        entityType: 'PAYMENT',
        entityId: paymentReference,
        afterState: {
          courseId: course.id,
          originalPrice,
          discountAmount,
          finalPayable,
          couponCode: validatedCouponInfo?.coupon?.code || null,
        },
        req,
      });

      await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

      return res.status(201).json({
        success: true,
        message: `Course payment (${paymentReference}) submitted for ₹${finalPayable.toFixed(2)}. Your enrollment will unlock as soon as an administrator verifies the payment.`,
        data: {
          payment: createdPayment,
          course,
          paymentStatus: 'PENDING',
          couponApplied: validatedCouponInfo
            ? {
                code: validatedCouponInfo.coupon.code,
                discountAmount,
                finalPayable,
              }
            : null,
        },
      });
    }

    // Free course OR 100% / Full-discount coupon -> Instant enrollment!
    const rawBatchId = batchId ? parseInt(batchId, 10) : null;
    let parsedBatchId = null;
    if (rawBatchId && !isNaN(rawBatchId)) {
      const bRow = await prisma.batch.findUnique({ where: { id: rawBatchId } });
      if (
        bRow &&
        bRow.courseId === course.id &&
        (!bRow.branchId || !req.student.branchId || bRow.branchId === req.student.branchId)
      ) {
        parsedBatchId = bRow.id;
      }
    }
    const txData = await prisma.$transaction(async (tx) => {
      let paymentRecord = null;
      if (validatedCouponInfo) {
        const redeemed = await redeemCouponAtomic(tx, {
          coupon: validatedCouponInfo.coupon,
          studentId: req.student.id,
          courseId: course.id,
          paymentId: null,
          discountApplied: discountAmount,
          finalPaidAmount: 0,
        });

        const paymentReference = await generatePaymentReference();
        paymentRecord = await tx.payment.create({
          data: {
            paymentReference,
            studentId: req.student.id,
            branchId: req.student.branchId || req.user.branchId || null,
            courseId: course.id,
            couponId: validatedCouponInfo.coupon.id,
            couponCode: validatedCouponInfo.coupon.code,
            originalAmount: originalPrice,
            discountAmount,
            amount: 0,
            paymentMethod: 'COUPON_100',
            transactionId: validatedCouponInfo.coupon.code,
            paymentDate: new Date(),
            status: 'VERIFIED',
            verifiedAt: new Date(),
            internalNotes: `100% Covered by Coupon ${validatedCouponInfo.coupon.code} (-₹${discountAmount.toFixed(2)})`,
          },
        });

        if (redeemed?.redemption?.id) {
          await tx.couponRedemption.update({
            where: { id: redeemed.redemption.id },
            data: { paymentId: paymentRecord.id },
          });
        }
      }

      const enrollment = await tx.studentEnrollment.upsert({
        where: {
          studentId_courseId: {
            studentId: req.student.id,
            courseId,
          },
        },
        update: {
          status: 'ACTIVE',
          ...(parsedBatchId ? { batchId: parsedBatchId } : {}),
        },
        create: {
          studentId: req.student.id,
          courseId,
          batchId: parsedBatchId || null,
          status: 'ACTIVE',
        },
      });

      if (!req.student.courseId) {
        await tx.studentProfile.update({
          where: { id: req.student.id },
          data: {
            courseId,
            ...(parsedBatchId ? { batchId: parsedBatchId } : {}),
          },
        });
      }

      return { enrollment, paymentRecord };
    }, { maxWait: 15000, timeout: 30000 });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.student.fullName || req.user.email,
      actorRole: 'STUDENT',
      branchId: req.student.branchId,
      action: 'COURSE_ENROLLED',
      entityType: 'COURSE',
      entityId: course.code,
      afterState: {
        courseId,
        studentId: req.student.id,
        couponCode: validatedCouponInfo?.coupon?.code || null,
        discountAmount,
      },
      req,
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    return res.status(200).json({
      success: true,
      message: validatedCouponInfo
        ? `Coupon ${validatedCouponInfo.coupon.code} covered 100% of the fee! You are now enrolled in "${course.name}".`
        : `Successfully enrolled in "${course.name}". All course study materials are now accessible. To access online examinations, an active subscription plan is required.`,
      data: {
        enrollment: txData.enrollment,
        payment: txData.paymentRecord,
        course,
        paymentStatus: 'VERIFIED',
        hasExamAccess: false,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Student cancels their own active course enrollment
 */
async function cancelCourseEnrollment(req, res, next) {
  try {
    const courseId = parseInt(req.params.id, 10);
    if (!courseId || isNaN(courseId)) {
      return res.status(400).json({ success: false, message: 'Invalid course ID.' });
    }
    if (!req.student) {
      return res.status(403).json({ success: false, message: 'Student profile is required.' });
    }

    const existingEnrollment = await prisma.studentEnrollment.findUnique({
      where: {
        studentId_courseId: { studentId: req.student.id, courseId },
      },
      include: { course: true },
    });

    const isPrimaryOnly = req.student.courseId === courseId && (!existingEnrollment || existingEnrollment.status === 'ACTIVE');
    if ((!existingEnrollment || existingEnrollment.status !== 'ACTIVE') && !isPrimaryOnly) {
      return res.status(404).json({
        success: false,
        message: 'You do not have an active enrollment in this course.',
        code: 'ENROLLMENT_NOT_FOUND',
      });
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentEnrollment.upsert({
        where: { studentId_courseId: { studentId: req.student.id, courseId } },
        update: { status: 'INACTIVE' },
        create: { studentId: req.student.id, courseId, status: 'INACTIVE' },
      });

      if (req.student.courseId === courseId) {
        const nextActive = await tx.studentEnrollment.findFirst({
          where: { studentId: req.student.id, status: 'ACTIVE', courseId: { not: courseId } },
          orderBy: { enrolledAt: 'desc' },
        });
        await tx.studentProfile.update({
          where: { id: req.student.id },
          data: {
            courseId: nextActive ? nextActive.courseId : null,
            batchId: nextActive ? nextActive.batchId : null,
          },
        });
      }
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.student.fullName || req.user.email,
      actorRole: 'STUDENT',
      branchId: req.student.branchId,
      action: 'STUDENT_COURSE_CANCELLED',
      entityType: 'COURSE',
      entityId: existingEnrollment?.course?.code || String(courseId),
      afterState: { studentId: req.student.id, courseId, status: 'INACTIVE' },
      req,
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    return res.status(200).json({
      success: true,
      message: 'Course enrollment cancelled successfully.',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse,
  createSubject,
  createChapter,
  createBatch,
  enrollCourse,
  cancelCourseEnrollment,
};
