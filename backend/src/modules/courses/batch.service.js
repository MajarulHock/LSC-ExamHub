// ============================================================
// LSC ExamHub - Branch-Scoped Batch & Class Timing Service
// Supports Branch Admin & Super Admin Batch Creation, Class Times & Editing
// ============================================================

const crypto = require('crypto');
const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { isCourseAllowedForBranch } = require('../branches/branchCourse.service');
const { invalidateNamespace } = require('../../utils/cacheService');

let batchSchemaPromise = null;

async function ensureBatchSchema(db = prisma) {
  if (batchSchemaPromise) return batchSchemaPromise;
  batchSchemaPromise = (async () => {
    try {
      const cols = await db.$queryRawUnsafe(`
        SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'batches'
      `);
      const existing = new Set((cols || []).map((r) => String(r.COLUMN_NAME).toLowerCase()));
      const alters = [];
      if (!existing.has('branchid')) alters.push('ADD COLUMN `branchId` INT NULL');
      if (!existing.has('classlevel')) alters.push('ADD COLUMN `classLevel` VARCHAR(191) NULL');
      if (!existing.has('starttime')) alters.push('ADD COLUMN `startTime` VARCHAR(191) NULL');
      if (!existing.has('endtime')) alters.push('ADD COLUMN `endTime` VARCHAR(191) NULL');
      if (!existing.has('daysofweek')) alters.push('ADD COLUMN `daysOfWeek` VARCHAR(191) NULL');

      if (alters.length > 0) {
        await db.$executeRawUnsafe(`ALTER TABLE \`batches\` ${alters.join(', ')}`);
      }
    } catch (err) {
      batchSchemaPromise = null;
      throw err;
    }
  })();
  return batchSchemaPromise;
}

function formatTimeDisplay(timeStr) {
  if (!timeStr) return '';
  const trimmed = String(timeStr).trim();
  const match24 = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match24) return trimmed;
  let hh = parseInt(match24[1], 10);
  const mm = match24[2];
  if (hh < 0 || hh > 23) return trimmed;
  const meridiem = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return `${String(hh).padStart(2, '0')}:${mm} ${meridiem}`;
}

function composeBatchSchedule({ daysOfWeek, startTime, endTime, schedule }) {
  const cleanDays = daysOfWeek ? String(daysOfWeek).trim() : '';
  const startDisp = formatTimeDisplay(startTime);
  const endDisp = formatTimeDisplay(endTime);
  const timeRange =
    startDisp && endDisp
      ? `${startDisp} - ${endDisp}`
      : startDisp
      ? `Starts ${startDisp}`
      : endDisp
      ? `Until ${endDisp}`
      : '';

  if (cleanDays && timeRange) {
    return `${cleanDays} • ${timeRange}`;
  }
  if (timeRange) {
    return timeRange;
  }
  if (cleanDays) {
    return cleanDays;
  }
  return schedule ? String(schedule).trim() : null;
}

function generateBatchCode(prefixHint = 'BAT') {
  const clean = String(prefixHint || 'BAT')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'BAT';
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${clean}-${rand}`;
}

function parseOptionalInt(val) {
  if (val === undefined || val === null || val === '' || val === 'GLOBAL' || val === 'ALL') return null;
  const n = parseInt(val, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function validateTimeOrdering(startTime, endTime) {
  if (!startTime || !endTime) return null;
  const m1 = /^(\d{1,2}):(\d{2})$/.exec(String(startTime).trim());
  const m2 = /^(\d{1,2}):(\d{2})$/.exec(String(endTime).trim());
  if (m1 && m2) {
    const mins1 = parseInt(m1[1], 10) * 60 + parseInt(m1[2], 10);
    const mins2 = parseInt(m2[1], 10) * 60 + parseInt(m2[2], 10);
    if (mins2 <= mins1) {
      return 'Batch class end time must be after start time.';
    }
  }
  return null;
}

/**
 * List batches with authoritative branch scoping
 */
async function getBatches(req, res, next) {
  try {
    await ensureBatchSchema();

    const search = req.query.search ? String(req.query.search).trim() : '';
    const courseIdParam = parseOptionalInt(req.query.courseId);
    const classLevelParam = req.query.classLevel ? String(req.query.classLevel).trim() : '';
    const statusParam = req.query.status ? String(req.query.status).trim().toUpperCase() : '';

    const isSuperOrAdmin = req.user && ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const isAuthenticatedBranchUser = Boolean(
      req.user &&
        !isSuperOrAdmin &&
        (req.user.branchId || req.user.studentProfile?.branchId || req.user.teacherProfile?.branchId)
    );
    const callerBranchId =
      req.user?.branchId || req.user?.studentProfile?.branchId || req.user?.teacherProfile?.branchId || null;

    const where = {};

    if (courseIdParam) {
      where.courseId = courseIdParam;
    }

    if (isSuperOrAdmin) {
      if (req.query.branchId === 'GLOBAL') {
        where.branchId = null;
      } else if (req.query.branchId && req.query.branchId !== 'ALL') {
        const bId = parseOptionalInt(req.query.branchId);
        if (bId) where.branchId = bId;
      }
      if (statusParam && statusParam !== 'ALL') {
        where.status = statusParam;
      }
    } else if (isAuthenticatedBranchUser) {
      if (req.query.includeGlobal === 'true') {
        where.OR = [{ branchId: callerBranchId }, { branchId: null }];
      } else {
        where.branchId = callerBranchId;
      }
      if (req.user.role === 'STUDENT') {
        where.status = 'ACTIVE';
      } else if (statusParam && statusParam !== 'ALL') {
        where.status = statusParam;
      }
    } else {
      // Public / unauthenticated lookup (e.g. /register or /courses)
      where.status = 'ACTIVE';
      const pubBranchId = parseOptionalInt(req.query.branchId);
      if (pubBranchId) {
        where.OR = [{ branchId: pubBranchId }, { branchId: null }];
      }
    }

    if (classLevelParam && classLevelParam !== 'ALL') {
      where.classLevel = classLevelParam;
    }

    if (search) {
      where.AND = [
        ...(where.AND || []),
        {
          OR: [
            { name: { contains: search } },
            { code: { contains: search } },
            { schedule: { contains: search } },
            { instructor: { contains: search } },
            { course: { name: { contains: search } } },
          ],
        },
      ];
    }

    const batches = await prisma.batch.findMany({
      where,
      orderBy: [{ branchId: 'desc' }, { createdAt: 'desc' }],
      include: {
        course: {
          select: {
            id: true,
            name: true,
            code: true,
            classLevel: true,
            scope: true,
            branchId: true,
          },
        },
        branch: {
          select: {
            id: true,
            name: true,
            branchCode: true,
          },
        },
        _count: {
          select: {
            students: true,
            enrollments: true,
            onlineClasses: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Batches retrieved successfully.',
      data: batches,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a batch scoped to a specific branch (Branch Admin or Super Admin)
 */
async function createBatch(req, res, next) {
  try {
    await ensureBatchSchema();

    const {
      courseId,
      branchId,
      name,
      code,
      classLevel,
      startDate,
      endDate,
      startTime,
      endTime,
      daysOfWeek,
      schedule,
      instructor,
      status = 'ACTIVE',
    } = req.body || {};

    const parsedCourseId = parseOptionalInt(courseId);
    if (!parsedCourseId || !name || !String(name).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Course and batch name are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const timeErr = validateTimeOrdering(startTime, endTime);
    if (timeErr) {
      return res.status(400).json({
        success: false,
        message: timeErr,
        code: 'INVALID_TIME_RANGE',
      });
    }

    const course = await prisma.course.findUnique({ where: { id: parsedCourseId } });
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Selected course does not exist.',
        code: 'COURSE_NOT_FOUND',
      });
    }

    const isSuperOrAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    let targetBranchId = null;

    if (req.user.role === 'BRANCH_ADMIN') {
      if (!req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Branch Admin account is not linked to any branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      targetBranchId = req.user.branchId;

      const courseCheck = await isCourseAllowedForBranch(prisma, targetBranchId, course);
      if (!courseCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: courseCheck.reason || 'Your branch is not authorized to conduct this course.',
          code: 'COURSE_NOT_OFFERED_BY_BRANCH',
        });
      }
    } else if (isSuperOrAdmin) {
      targetBranchId =
        branchId !== undefined
          ? parseOptionalInt(branchId)
          : course.scope === 'BRANCH' && course.branchId
          ? course.branchId
          : null;

      if (course.scope === 'BRANCH' && course.branchId && targetBranchId && course.branchId !== targetBranchId) {
        return res.status(400).json({
          success: false,
          message: 'A branch-specific course can only have batches under its owning branch.',
          code: 'COURSE_BRANCH_MISMATCH',
        });
      }
      if (targetBranchId) {
        const branchExists = await prisma.branch.findUnique({ where: { id: targetBranchId }, select: { id: true } });
        if (!branchExists) {
          return res.status(404).json({
            success: false,
            message: 'Selected branch was not found.',
            code: 'BRANCH_NOT_FOUND',
          });
        }
      }
    }

    const trimmedCode = code && String(code).trim() ? String(code).trim().toUpperCase() : generateBatchCode(course.code);
    const existingCode = await prisma.batch.findUnique({ where: { code: trimmedCode } });
    if (existingCode) {
      return res.status(409).json({
        success: false,
        message: `Batch code "${trimmedCode}" already exists. Please use a unique batch code.`,
        code: 'DUPLICATE_BATCH_CODE',
      });
    }

    const composedSchedule = composeBatchSchedule({ daysOfWeek, startTime, endTime, schedule });
    const parsedStartDate = startDate ? new Date(startDate) : null;
    const parsedEndDate = endDate ? new Date(endDate) : null;
    if (parsedStartDate && isNaN(parsedStartDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid start date format.', code: 'INVALID_DATE' });
    }
    if (parsedEndDate && isNaN(parsedEndDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid end date format.', code: 'INVALID_DATE' });
    }

    const batch = await prisma.batch.create({
      data: {
        courseId: parsedCourseId,
        branchId: targetBranchId,
        name: String(name).trim(),
        code: trimmedCode,
        classLevel: classLevel ? String(classLevel).trim() : course.classLevel || null,
        startDate: parsedStartDate,
        endDate: parsedEndDate,
        startTime: startTime ? String(startTime).trim() : null,
        endTime: endTime ? String(endTime).trim() : null,
        daysOfWeek: daysOfWeek ? String(daysOfWeek).trim() : null,
        schedule: composedSchedule,
        instructor: instructor ? String(instructor).trim() : null,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
      include: {
        course: { select: { id: true, name: true, code: true, classLevel: true, scope: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
      },
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      branchId: targetBranchId,
      action: 'BATCH_CREATED',
      entityType: 'BATCH',
      entityId: batch.code,
      afterState: { id: batch.id, name: batch.name, courseId: batch.courseId, branchId: batch.branchId, schedule: batch.schedule },
      req,
    });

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
 * Update an existing batch & its class timing
 */
async function updateBatch(req, res, next) {
  try {
    await ensureBatchSchema();

    const batchId = parseInt(req.params.batchId, 10);
    if (!batchId || isNaN(batchId)) {
      return res.status(400).json({ success: false, message: 'Invalid batch ID.', code: 'INVALID_ID' });
    }

    const existing = await prisma.batch.findUnique({
      where: { id: batchId },
      include: { course: true },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Batch not found.', code: 'BATCH_NOT_FOUND' });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      if (!req.user.branchId || existing.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Branch Admins can only update batches belonging to their own branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const {
      courseId,
      branchId,
      name,
      code,
      classLevel,
      startDate,
      endDate,
      startTime,
      endTime,
      daysOfWeek,
      schedule,
      instructor,
      status,
    } = req.body || {};

    const nextCourseId = courseId !== undefined ? parseOptionalInt(courseId) : existing.courseId;
    if (!nextCourseId) {
      return res.status(400).json({ success: false, message: 'Course ID is required.', code: 'VALIDATION_ERROR' });
    }

    const nextStartTime = startTime !== undefined ? startTime : existing.startTime;
    const nextEndTime = endTime !== undefined ? endTime : existing.endTime;
    const timeErr = validateTimeOrdering(nextStartTime, nextEndTime);
    if (timeErr) {
      return res.status(400).json({ success: false, message: timeErr, code: 'INVALID_TIME_RANGE' });
    }

    let nextBranchId = existing.branchId;
    if (['SUPER_ADMIN', 'ADMIN'].includes(req.user.role) && branchId !== undefined) {
      nextBranchId = parseOptionalInt(branchId);
    }

    const targetCourse = nextCourseId !== existing.courseId
      ? await prisma.course.findUnique({ where: { id: nextCourseId } })
      : existing.course;
    if (!targetCourse) {
      return res.status(404).json({ success: false, message: 'Selected course not found.', code: 'COURSE_NOT_FOUND' });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      const courseCheck = await isCourseAllowedForBranch(prisma, req.user.branchId, targetCourse);
      if (!courseCheck.allowed) {
        return res.status(403).json({
          success: false,
          message: courseCheck.reason || 'Your branch is not authorized to conduct this course.',
          code: 'COURSE_NOT_OFFERED_BY_BRANCH',
        });
      }
    }

    let nextCode = existing.code;
    if (code !== undefined && String(code).trim()) {
      nextCode = String(code).trim().toUpperCase();
      if (nextCode !== existing.code) {
        const dup = await prisma.batch.findUnique({ where: { code: nextCode } });
        if (dup) {
          return res.status(409).json({
            success: false,
            message: `Batch code "${nextCode}" is already taken.`,
            code: 'DUPLICATE_BATCH_CODE',
          });
        }
      }
    }

    const nextDays = daysOfWeek !== undefined ? daysOfWeek : existing.daysOfWeek;
    const composedSchedule = composeBatchSchedule({
      daysOfWeek: nextDays,
      startTime: nextStartTime,
      endTime: nextEndTime,
      schedule: schedule !== undefined ? schedule : existing.schedule,
    });

    const updated = await prisma.batch.update({
      where: { id: batchId },
      data: {
        courseId: nextCourseId,
        branchId: nextBranchId,
        name: name !== undefined ? String(name).trim() : existing.name,
        code: nextCode,
        classLevel: classLevel !== undefined ? (classLevel ? String(classLevel).trim() : null) : existing.classLevel,
        startDate: startDate !== undefined ? (startDate ? new Date(startDate) : null) : existing.startDate,
        endDate: endDate !== undefined ? (endDate ? new Date(endDate) : null) : existing.endDate,
        startTime: nextStartTime ? String(nextStartTime).trim() : null,
        endTime: nextEndTime ? String(nextEndTime).trim() : null,
        daysOfWeek: nextDays ? String(nextDays).trim() : null,
        schedule: composedSchedule,
        instructor: instructor !== undefined ? (instructor ? String(instructor).trim() : null) : existing.instructor,
        status: status === 'INACTIVE' ? 'INACTIVE' : status === 'ACTIVE' ? 'ACTIVE' : existing.status,
      },
      include: {
        course: { select: { id: true, name: true, code: true, classLevel: true, scope: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
      },
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      branchId: updated.branchId,
      action: 'BATCH_UPDATED',
      entityType: 'BATCH',
      entityId: updated.code,
      beforeState: { name: existing.name, schedule: existing.schedule, branchId: existing.branchId },
      afterState: { name: updated.name, schedule: updated.schedule, branchId: updated.branchId, status: updated.status },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Batch updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Safely delete a batch (unbinds student/enrollment/exam/online-class links cleanly)
 */
async function deleteBatch(req, res, next) {
  try {
    await ensureBatchSchema();

    const batchId = parseInt(req.params.batchId, 10);
    if (!batchId || isNaN(batchId)) {
      return res.status(400).json({ success: false, message: 'Invalid batch ID.', code: 'INVALID_ID' });
    }

    const existing = await prisma.batch.findUnique({ where: { id: batchId } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Batch not found.', code: 'BATCH_NOT_FOUND' });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      if (!req.user.branchId || existing.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Branch Admins can only delete batches belonging to their own branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.studentProfile.updateMany({ where: { batchId }, data: { batchId: null } });
      await tx.studentEnrollment.updateMany({ where: { batchId }, data: { batchId: null } });
      await tx.examAssignment.updateMany({ where: { batchId }, data: { batchId: null } });
      await tx.onlineClass.updateMany({ where: { batchId }, data: { batchId: null } });
      await tx.batch.delete({ where: { id: batchId } });
    });

    await Promise.allSettled([invalidateNamespace('courses'), invalidateNamespace('branches')]);

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId,
      action: 'BATCH_DELETED',
      entityType: 'BATCH',
      entityId: existing.code,
      beforeState: { id: existing.id, name: existing.name, courseId: existing.courseId, branchId: existing.branchId },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Batch "${existing.name}" deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  ensureBatchSchema,
  composeBatchSchedule,
  getBatches,
  createBatch,
  updateBatch,
  deleteBatch,
};
