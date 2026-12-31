// ============================================================
// LSC ExamHub - Retake Management Controller
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');

/**
 * Student submits retake request
 */
async function requestRetake(req, res, next) {
  try {
    const { examId, attemptId, reason } = req.body;

    if (!req.student) {
      return res.status(403).json({ success: false, message: 'Student profile required.' });
    }

    if (!examId || !reason) {
      return res.status(400).json({
        success: false,
        message: 'Exam ID and reason for retake are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedExamId = parseInt(examId, 10);
    if (!parsedExamId || isNaN(parsedExamId)) {
      return res.status(400).json({ success: false, message: 'Valid Exam ID is required.', code: 'VALIDATION_ERROR' });
    }

    const targetExam = await prisma.exam.findUnique({ where: { id: parsedExamId } });
    if (!targetExam) {
      return res.status(404).json({ success: false, message: 'Examination not found.', code: 'EXAM_NOT_FOUND' });
    }
    if (targetExam.scope === 'BRANCH' && targetExam.branchId && req.student.branchId !== targetExam.branchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Cannot request retake for an examination belonging to another branch.',
        code: 'CROSS_BRANCH_DENIED',
      });
    }

    // Check if there is already a pending retake request
    const existing = await prisma.retakeRequest.findFirst({
      where: {
        studentId: req.student.id,
        examId: parsedExamId,
        status: 'PENDING',
      },
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'You already have a pending retake request for this examination.',
        code: 'DUPLICATE_REQUEST',
      });
    }

    const retake = await prisma.retakeRequest.create({
      data: {
        studentId: req.student.id,
        examId: parsedExamId,
        attemptId: attemptId ? parseInt(attemptId, 10) : null,
        reason: reason.trim(),
        status: 'PENDING',
      },
      include: {
        exam: { select: { title: true, examCode: true } },
      },
    });

    // Notify global admins plus only controllers/branch admins of the student's branch
    const studentBranchId = req.student.branchId || null;
    const controllers = await prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        OR: [
          { role: { in: ['SUPER_ADMIN', 'ADMIN'] } },
          ...(studentBranchId
            ? [{ role: { in: ['BRANCH_ADMIN', 'EXAM_CONTROLLER'] }, branchId: studentBranchId }]
            : []),
        ],
      },
      select: { id: true },
    });

    await prisma.notification.createMany({
      data: controllers.map((u) => ({
        userId: u.id,
        title: 'New Retake Request',
        message: `Student ${req.student.fullName} requested a retake for '${retake.exam.title}'. Reason: ${reason}`,
        type: 'INFO',
        link: '/admin/retakes',
      })),
    });

    return res.status(201).json({
      success: true,
      message: 'Retake request submitted successfully. Awaiting approval.',
      data: retake,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all retake requests (Admin / Exam Controller)
 */
async function getAllRetakes(req, res, next) {
  try {
    const isStudent = req.user.role === 'STUDENT';
    const status = req.query.status || undefined;

    let where = {};
    if (isStudent && req.student) {
      where = { studentId: req.student.id };
    } else {
      if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
        const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
        if (!userBranchId) {
          return res.status(403).json({ success: false, message: 'Branch assignment required.' });
        }
        where.student = { branchId: userBranchId };
      }
      if (status) {
        where.status = status;
      }
    }

    const retakes = await prisma.retakeRequest.findMany({
      where,
      orderBy: { requestedAt: 'desc' },
      include: {
        student: { select: { id: true, studentId: true, fullName: true, mobile: true } },
        exam: { select: { id: true, title: true, examCode: true, durationMinutes: true } },
        attempt: { select: { id: true, attemptNumber: true, score: true, percentage: true } },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Retake requests retrieved.',
      data: retakes,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Approve retake request
 */
async function approveRetake(req, res, next) {
  try {
    const retakeId = parseInt(req.params.id, 10);
    if (!retakeId || isNaN(retakeId)) {
      return res.status(400).json({ success: false, message: 'Invalid retake ID.' });
    }
    const { adminComment, extraTimeMinutes } = req.body;

    const retake = await prisma.retakeRequest.findUnique({
      where: { id: retakeId },
      include: { student: true, exam: true },
    });

    if (!retake) {
      return res.status(404).json({ success: false, message: 'Retake request not found.' });
    }

    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId || retake.student?.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You cannot approve retake requests from another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const approved = await tx.retakeRequest.update({
        where: { id: retakeId },
        data: {
          status: 'APPROVED',
          reviewedBy: req.user.id,
          reviewedAt: new Date(),
          adminComment: adminComment || 'Approved for another examination attempt.',
          extraTimeMinutes: extraTimeMinutes ? parseInt(extraTimeMinutes, 10) : 0,
        },
      });

      // Send student notification
      await tx.notification.create({
        data: {
          userId: retake.student.userId,
          title: 'Retake Request Approved!',
          message: `Your retake request for '${retake.exam.title}' has been approved. You may now attempt the examination again.`,
          type: 'SUCCESS',
          link: `/student/exams/${retake.exam.id}`,
        },
      });

      return approved;
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'RETAKE_APPROVED',
      entityType: 'RETAKE_REQUEST',
      entityId: String(retake.id),
      afterState: { status: 'APPROVED', extraTimeMinutes },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Retake approved for student ${retake.student.studentId}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Reject retake request
 */
async function rejectRetake(req, res, next) {
  try {
    const retakeId = parseInt(req.params.id, 10);
    if (!retakeId || isNaN(retakeId)) {
      return res.status(400).json({ success: false, message: 'Invalid retake ID.' });
    }
    const { adminComment } = req.body;

    const retake = await prisma.retakeRequest.findUnique({
      where: { id: retakeId },
      include: { student: true, exam: true },
    });

    if (!retake) {
      return res.status(404).json({ success: false, message: 'Retake request not found.' });
    }

    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId || retake.student?.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You cannot reject retake requests from another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const rejected = await tx.retakeRequest.update({
        where: { id: retakeId },
        data: {
          status: 'REJECTED',
          reviewedBy: req.user.id,
          reviewedAt: new Date(),
          adminComment: adminComment || 'Retake request rejected according to academic policy.',
        },
      });

      await tx.notification.create({
        data: {
          userId: retake.student.userId,
          title: 'Retake Request Declined',
          message: `Your retake request for '${retake.exam.title}' was declined: ${adminComment || 'Policy limit reached.'}`,
          type: 'WARNING',
          link: `/student/exams`,
        },
      });

      return rejected;
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'RETAKE_REJECTED',
      entityType: 'RETAKE_REQUEST',
      entityId: String(retake.id),
      afterState: { status: 'REJECTED', adminComment },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Retake request rejected.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  requestRetake,
  getAllRetakes,
  approveRetake,
  rejectRetake,
};
