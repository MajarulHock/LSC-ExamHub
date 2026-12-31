// ============================================================
// LSC ExamHub - Online Live Classes Controller
// Supports Scheduled Link + Configurable Pre-Class Click Unlock
// (Defaults to 5 minutes before start, or manual admin setting)
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { assertSafeLink, isSafeLinkForUse } = require('../../utils/linkFilter');

/**
 * Compute authoritative timing metadata for an online class
 */
function enrichOnlineClassTiming(cls, isStudent = false) {
  const now = new Date();
  const scheduled = new Date(cls.scheduledAt);
  const durationMins = cls.durationMinutes || 60;
  const unlockBeforeMins = cls.unlockBeforeMinutes !== null && cls.unlockBeforeMinutes !== undefined
    ? Number(cls.unlockBeforeMinutes)
    : 5;

  const unlockAt = new Date(scheduled.getTime() - unlockBeforeMins * 60 * 1000);
  const endAt = new Date(scheduled.getTime() + durationMins * 60 * 1000);

  const isEnded = cls.status === 'COMPLETED' || now > endAt;
  const isCancelled = cls.status === 'CANCELLED';
  const canJoin = cls.status === 'SCHEDULED' && now >= unlockAt && now <= endAt;
  const isLiveNow = cls.status === 'SCHEDULED' && now >= scheduled && now <= endAt;
  const secondsUntilUnlock = Math.max(0, Math.ceil((unlockAt.getTime() - now.getTime()) / 1000));
  const secondsUntilStart = Math.max(0, Math.ceil((scheduled.getTime() - now.getTime()) / 1000));

  const isSafeMeetingLink = isSafeLinkForUse(cls.meetingLink);

  return {
    ...cls,
    // Hide raw meetingLink from students until inside unlock window, and always block unsafe/vulgar links
    meetingLink: !isSafeMeetingLink || (isStudent && !canJoin) ? null : cls.meetingLink,
    meetingLinkBlocked: Boolean(cls.meetingLink && !isSafeMeetingLink),
    unlockAt: unlockAt.toISOString(),
    endAt: endAt.toISOString(),
    serverNow: now.toISOString(),
    canJoin,
    isLiveNow,
    isEnded,
    isCancelled,
    secondsUntilUnlock,
    secondsUntilStart,
  };
}

/**
 * Get all online classes (scoped for student or branch staff/admin)
 */
async function getOnlineClasses(req, res, next) {
  try {
    const isStudent = req.user.role === 'STUDENT';
    const isSuperAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || req.user.teacherProfile?.branchId;

    let where = {};

    if (isStudent && req.student) {
      const enrollments = await prisma.studentEnrollment.findMany({
        where: { studentId: req.student.id, status: 'ACTIVE' },
        select: { courseId: true, batchId: true },
      });
      const enrolledCourseIds = [
        ...new Set([
          ...(req.student.courseId ? [req.student.courseId] : []),
          ...enrollments.map((e) => e.courseId),
        ]),
      ];
      const enrolledBatchIds = [
        ...new Set([
          ...(req.student.batchId ? [req.student.batchId] : []),
          ...enrollments.map((e) => e.batchId).filter(Boolean),
        ]),
      ];

      const filteredConditions = [{ targetMode: 'FILTERED' }];

      if (req.student.branchId) {
        filteredConditions.push({
          OR: [{ branchId: null }, { branchId: req.student.branchId }],
        });
      }

      if (enrolledCourseIds.length > 0) {
        filteredConditions.push({
          OR: [{ courseId: null }, { courseId: { in: enrolledCourseIds } }],
        });
      } else {
        filteredConditions.push({ courseId: null });
      }

      if (enrolledBatchIds.length > 0) {
        filteredConditions.push({
          OR: [{ batchId: null }, { batchId: { in: enrolledBatchIds } }],
        });
      } else {
        filteredConditions.push({ batchId: null });
      }

      if (req.student.classLevel) {
        filteredConditions.push({
          OR: [{ classLevel: null }, { classLevel: '' }, { classLevel: req.student.classLevel }],
        });
      }

      where = {
        status: { in: ['SCHEDULED', 'COMPLETED'] },
        ...(req.student.branchId ? { OR: [{ branchId: null }, { branchId: req.student.branchId }] } : {}),
        AND: [
          {
            OR: [
              { targetStudents: { some: { studentId: req.student.id } } },
              { AND: filteredConditions },
            ],
          },
        ],
      };
    } else if (!isSuperAdmin && userBranchId) {
      where = {
        OR: [{ branchId: null }, { branchId: userBranchId }],
      };
    } else if (isSuperAdmin && req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
      where.branchId = parseInt(req.query.branchId, 10);
    }

    const classes = await prisma.onlineClass.findMany({
      where,
      orderBy: { scheduledAt: 'asc' },
      include: {
        course: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true, code: true, schedule: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
        ...(isStudent
          ? {}
          : {
              targetStudents: {
                select: {
                  studentId: true,
                  student: { select: { id: true, studentId: true, fullName: true, branchId: true } },
                },
              },
            }),
      },
    });

    const enriched = classes.map((c) => enrichOnlineClassTiming(c, isStudent));

    return res.status(200).json({
      success: true,
      message: 'Online classes retrieved successfully.',
      data: enriched,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Resolve & validate courseId, batchId, and selected studentIds with branch isolation
 */
async function resolveClassTargets({ courseId, batchId, studentIds, targetMode, branchId, isSuperAdmin }) {
  let validCourseId = null;
  if (courseId && !isNaN(parseInt(courseId, 10))) {
    const c = await prisma.course.findUnique({ where: { id: parseInt(courseId, 10) } });
    if (c) validCourseId = c.id;
  }

  let validBatchId = null;
  if (batchId && !isNaN(parseInt(batchId, 10))) {
    const b = await prisma.batch.findUnique({ where: { id: parseInt(batchId, 10) } });
    if (b) {
      validBatchId = b.id;
      if (!validCourseId && b.courseId) {
        validCourseId = b.courseId;
      }
    }
  }

  const rawIds = Array.isArray(studentIds)
    ? [...new Set(studentIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id) && id > 0))]
    : [];

  let validStudentIds = [];
  if (rawIds.length > 0) {
    const matched = await prisma.studentProfile.findMany({
      where: {
        id: { in: rawIds },
        ...(!isSuperAdmin && branchId ? { branchId } : {}),
        ...(isSuperAdmin && branchId ? { branchId } : {}),
      },
      select: { id: true },
    });
    validStudentIds = matched.map((s) => s.id);
  }

  const resolvedTargetMode =
    targetMode === 'SELECTED_STUDENTS' || (targetMode !== 'FILTERED' && validStudentIds.length > 0)
      ? 'SELECTED_STUDENTS'
      : 'FILTERED';

  return {
    validCourseId,
    validBatchId,
    validStudentIds: resolvedTargetMode === 'SELECTED_STUDENTS' ? validStudentIds : [],
    resolvedTargetMode,
  };
}

/**
 * Create a new scheduled online class
 */
async function createOnlineClass(req, res, next) {
  try {
    const {
      title,
      description,
      meetingLink,
      scheduledAt,
      durationMinutes = 60,
      unlockBeforeMinutes = 5,
      classLevel,
      courseId,
      batchId,
      branchId,
      targetMode,
      studentIds,
      instructorName,
    } = req.body;

    if (!title || !meetingLink || !scheduledAt) {
      return res.status(400).json({
        success: false,
        message: 'Class title, meeting link, and scheduled date/time are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    assertSafeLink(meetingLink, 'Meeting link');
    if (description) assertSafeLink(description, 'Class notes/agenda', false);

    const parsedSchedule = new Date(scheduledAt);
    if (isNaN(parsedSchedule.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid scheduled date/time format.',
        code: 'INVALID_DATE',
      });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const resolvedBranchId = isSuperAdmin
      ? (branchId && !isNaN(parseInt(branchId, 10)) ? parseInt(branchId, 10) : null)
      : (req.user.branchId || req.user.adminProfile?.branchId || req.user.teacherProfile?.branchId || null);

    const { validCourseId, validBatchId, validStudentIds, resolvedTargetMode } = await resolveClassTargets({
      courseId,
      batchId,
      studentIds,
      targetMode,
      branchId: resolvedBranchId,
      isSuperAdmin,
    });

    if (resolvedTargetMode === 'SELECTED_STUDENTS' && validStudentIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select at least one valid student in this branch/scope.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedUnlockMins = unlockBeforeMinutes !== '' && unlockBeforeMinutes !== undefined && unlockBeforeMinutes !== null
      ? Math.max(0, parseInt(unlockBeforeMinutes, 10) || 0)
      : 5;

    const parsedDuration = Math.max(10, parseInt(durationMinutes, 10) || 60);

    const onlineClass = await prisma.onlineClass.create({
      data: {
        title: title.trim(),
        description: description ? description.trim() : null,
        meetingLink: meetingLink.trim(),
        scheduledAt: parsedSchedule,
        durationMinutes: parsedDuration,
        unlockBeforeMinutes: parsedUnlockMins,
        classLevel: classLevel && classLevel.trim() ? classLevel.trim() : null,
        courseId: validCourseId,
        batchId: validBatchId,
        branchId: resolvedBranchId,
        targetMode: resolvedTargetMode,
        instructorName: instructorName ? instructorName.trim() : (req.user.adminProfile?.fullName || req.user.teacherProfile?.fullName || 'Faculty'),
        status: 'SCHEDULED',
        createdBy: req.user.id,
        ...(validStudentIds.length > 0
          ? { targetStudents: { create: validStudentIds.map((sid) => ({ studentId: sid })) } }
          : {}),
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true, code: true, schedule: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
        targetStudents: {
          select: {
            studentId: true,
            student: { select: { id: true, studentId: true, fullName: true } },
          },
        },
      },
    });

    // Notify targeted or eligible students
    try {
      const filterAndClauses = [];
      if (validCourseId) {
        filterAndClauses.push({
          OR: [
            { courseId: validCourseId },
            { enrollments: { some: { courseId: validCourseId, status: 'ACTIVE' } } },
          ],
        });
      }
      if (validBatchId) {
        filterAndClauses.push({
          OR: [
            { batchId: validBatchId },
            { enrollments: { some: { batchId: validBatchId, status: 'ACTIVE' } } },
          ],
        });
      }

      const studentWhere = resolvedTargetMode === 'SELECTED_STUDENTS'
        ? { id: { in: validStudentIds }, approvalStatus: 'ACTIVE' }
        : {
            approvalStatus: 'ACTIVE',
            ...(resolvedBranchId ? { branchId: resolvedBranchId } : {}),
            ...(classLevel && classLevel.trim() ? { classLevel: classLevel.trim() } : {}),
            ...(filterAndClauses.length > 0 ? { AND: filterAndClauses } : {}),
          };
      const eligibleStudents = await prisma.studentProfile.findMany({
        where: studentWhere,
        select: { userId: true, branchId: true },
        take: 250,
      });

      if (eligibleStudents.length > 0) {
        await prisma.notification.createMany({
          data: eligibleStudents.map((s) => ({
            userId: s.userId,
            branchId: s.branchId,
            title: `New Online Class Scheduled: ${onlineClass.title}`,
            message: `Scheduled for ${parsedSchedule.toLocaleString()}. Join link unlocks ${parsedUnlockMins} minute(s) before class starts.`,
            type: 'INFO',
            link: '/student/online-classes',
          })),
        });
      }
    } catch (_) {}

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      branchId: resolvedBranchId || undefined,
      action: 'ONLINE_CLASS_CREATED',
      entityType: 'ONLINE_CLASS',
      entityId: String(onlineClass.id),
      afterState: {
        title: onlineClass.title,
        scheduledAt: parsedSchedule,
        unlockBeforeMinutes: parsedUnlockMins,
        courseId: validCourseId,
        batchId: validBatchId,
        targetMode: resolvedTargetMode,
        selectedStudentsCount: validStudentIds.length,
      },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Online class '${onlineClass.title}' scheduled. Join link opens ${parsedUnlockMins} min before start.`,
      data: enrichOnlineClassTiming(onlineClass, false),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update an online class
 */
async function updateOnlineClass(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid online class ID.' });
    }
    const existing = await prisma.onlineClass.findUnique({ where: { id } });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Online class not found.' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || req.user.teacherProfile?.branchId;
    if (!isSuperAdmin && (!userBranchId || existing.branchId !== userBranchId)) {
      return res.status(403).json({ success: false, message: 'Cross-branch or global class modification denied.' });
    }

    const {
      title,
      description,
      meetingLink,
      scheduledAt,
      durationMinutes,
      unlockBeforeMinutes,
      classLevel,
      courseId,
      batchId,
      branchId,
      targetMode,
      studentIds,
      status,
      instructorName,
    } = req.body;

    if (meetingLink !== undefined && meetingLink) {
      assertSafeLink(meetingLink, 'Meeting link');
    }
    if (description) {
      assertSafeLink(description, 'Class notes/agenda', false);
    }

    const effectiveBranchId = isSuperAdmin && branchId !== undefined
      ? (branchId && !isNaN(parseInt(branchId, 10)) ? parseInt(branchId, 10) : null)
      : existing.branchId;

    const hasTargetUpdate = targetMode !== undefined || studentIds !== undefined || courseId !== undefined || batchId !== undefined;
    let targetUpdates = {};
    if (hasTargetUpdate) {
      const resolved = await resolveClassTargets({
        courseId: courseId !== undefined ? courseId : existing.courseId,
        batchId: batchId !== undefined ? batchId : existing.batchId,
        studentIds: studentIds !== undefined ? studentIds : [],
        targetMode: targetMode !== undefined ? targetMode : existing.targetMode,
        branchId: effectiveBranchId,
        isSuperAdmin,
      });
      if (targetMode === 'SELECTED_STUDENTS' && studentIds !== undefined && resolved.validStudentIds.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Please select at least one valid student.',
          code: 'VALIDATION_ERROR',
        });
      }
      targetUpdates = {
        ...(courseId !== undefined ? { courseId: resolved.validCourseId } : {}),
        ...(batchId !== undefined ? { batchId: resolved.validBatchId } : {}),
        ...(targetMode !== undefined ? { targetMode: resolved.resolvedTargetMode } : {}),
      };
      if (studentIds !== undefined || targetMode === 'FILTERED') {
        await prisma.onlineClassStudent.deleteMany({ where: { onlineClassId: id } });
        if (resolved.validStudentIds.length > 0 && (targetMode === 'SELECTED_STUDENTS' || resolved.resolvedTargetMode === 'SELECTED_STUDENTS')) {
          await prisma.onlineClassStudent.createMany({
            data: resolved.validStudentIds.map((sid) => ({ onlineClassId: id, studentId: sid })),
          });
        }
      }
    }

    const updated = await prisma.onlineClass.update({
      where: { id },
      data: {
        ...(title ? { title: title.trim() } : {}),
        ...(description !== undefined ? { description: description ? description.trim() : null } : {}),
        ...(meetingLink ? { meetingLink: meetingLink.trim() } : {}),
        ...(scheduledAt ? { scheduledAt: new Date(scheduledAt) } : {}),
        ...(durationMinutes !== undefined ? { durationMinutes: Math.max(10, parseInt(durationMinutes, 10) || 60) } : {}),
        ...(unlockBeforeMinutes !== undefined
          ? { unlockBeforeMinutes: Math.max(0, parseInt(unlockBeforeMinutes, 10) || 0) }
          : {}),
        ...(classLevel !== undefined ? { classLevel: classLevel ? classLevel.trim() : null } : {}),
        ...(isSuperAdmin && branchId !== undefined ? { branchId: effectiveBranchId } : {}),
        ...targetUpdates,
        ...(status && ['SCHEDULED', 'COMPLETED', 'CANCELLED'].includes(status) ? { status } : {}),
        ...(instructorName !== undefined ? { instructorName: instructorName ? instructorName.trim() : null } : {}),
      },
      include: {
        course: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true, code: true, schedule: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
        targetStudents: {
          select: {
            studentId: true,
            student: { select: { id: true, studentId: true, fullName: true } },
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Online class updated successfully.',
      data: enrichOnlineClassTiming(updated, false),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete an online class
 */
async function deleteOnlineClass(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid online class ID.' });
    }
    const existing = await prisma.onlineClass.findUnique({ where: { id } });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Online class not found.' });
    }

    const isSuperAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || req.user.teacherProfile?.branchId;
    if (!isSuperAdmin && (!userBranchId || existing.branchId !== userBranchId)) {
      return res.status(403).json({ success: false, message: 'Cross-branch or global class deletion denied.' });
    }

    await prisma.onlineClass.delete({ where: { id } });

    return res.status(200).json({
      success: true,
      message: 'Online class deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getOnlineClasses,
  createOnlineClass,
  updateOnlineClass,
  deleteOnlineClass,
};
