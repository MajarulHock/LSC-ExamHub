// ============================================================
// LSC ExamHub - Question & Study Material Deletion Requests
// Multi-Tier Review Workflow: Staff Request -> Admin Review -> Execution
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');

/**
 * Submit a request to delete a Question or Study Material
 * Accessible by TEACHER, EXAM_CONTROLLER, ADMIN, SUPER_ADMIN
 */
async function createDeletionRequest(req, res, next) {
  try {
    const { contentType, contentId, reason } = req.body;

    if (!contentType || !['QUESTION', 'MATERIAL'].includes(contentType)) {
      return res.status(400).json({
        success: false,
        message: "Content type must be either 'QUESTION' or 'MATERIAL'.",
        code: 'VALIDATION_ERROR',
      });
    }

    if (!contentId || isNaN(parseInt(contentId, 10))) {
      return res.status(400).json({
        success: false,
        message: 'Valid content ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        message: 'An explanatory reason is required for submitting a deletion request.',
        code: 'VALIDATION_ERROR',
      });
    }

    const targetId = parseInt(contentId, 10);
    let itemTitle = '';
    let itemDetails = {};

    if (contentType === 'QUESTION') {
      const question = await prisma.question.findUnique({
        where: { id: targetId },
        include: { course: true },
      });

      if (!question) {
        return res.status(404).json({
          success: false,
          message: `Question with ID ${targetId} not found.`,
          code: 'QUESTION_NOT_FOUND',
        });
      }

      itemTitle = question.questionText ? question.questionText.slice(0, 160) : `Question ${question.questionCode}`;
      itemDetails = {
        questionCode: question.questionCode,
        classLevel: question.classLevel,
        topic: question.topic,
        courseName: question.course?.name || null,
        marks: question.marks,
        difficulty: question.difficulty,
      };
    } else if (contentType === 'MATERIAL') {
      const material = await prisma.courseMaterial.findUnique({
        where: { id: targetId },
        include: { course: true },
      });

      if (!material) {
        return res.status(404).json({
          success: false,
          message: `Study material with ID ${targetId} not found.`,
          code: 'MATERIAL_NOT_FOUND',
        });
      }

      itemTitle = material.title;
      itemDetails = {
        title: material.title,
        classLevel: material.classLevel,
        topic: material.topic,
        courseName: material.course?.name || null,
        type: material.type,
      };
    }

    // Check if duplicate pending request exists
    const existing = await prisma.contentDeletionRequest.findFirst({
      where: {
        contentType,
        contentId: targetId,
        status: 'PENDING',
      },
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: 'A pending deletion request for this item has already been submitted and is awaiting administrator review.',
        code: 'DUPLICATE_REQUEST',
      });
    }

    const deletionRequest = await prisma.contentDeletionRequest.create({
      data: {
        contentType,
        contentId: targetId,
        itemTitle,
        itemDetails: JSON.stringify(itemDetails),
        reason: reason.trim(),
        status: 'PENDING',
        requestedById: req.user.id,
      },
      include: {
        requestedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            teacherProfile: { select: { fullName: true } },
            adminProfile: { select: { fullName: true } },
          },
        },
      },
    });

    // Notify all Admins and Super Admins
    const admins = await prisma.user.findMany({
      where: {
        role: { in: ['SUPER_ADMIN', 'ADMIN'] },
        status: 'ACTIVE',
      },
      select: { id: true },
    });

    const requesterName =
      deletionRequest.requestedBy.teacherProfile?.fullName ||
      deletionRequest.requestedBy.adminProfile?.fullName ||
      deletionRequest.requestedBy.email;

    await prisma.notification.createMany({
      data: admins.map(admin => ({
        userId: admin.id,
        title: `Deletion Request: ${contentType}`,
        message: `${requesterName} (${req.user.role}) requested deletion of ${contentType.toLowerCase()}: "${itemTitle.slice(0, 50)}..."`,
        type: 'WARNING',
        link: contentType === 'QUESTION' ? '/admin/questions' : '/admin/materials',
      })),
    });

    // Audit log
    await recordAudit({
      actorId: req.user.id,
      actorName: requesterName,
      actorRole: req.user.role,
      action: 'DELETION_REQUEST_SUBMITTED',
      entityType: contentType,
      entityId: String(targetId),
      afterState: { requestId: deletionRequest.id, reason: reason.trim() },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Deletion request for ${contentType.toLowerCase()} submitted successfully. Awaiting administrator review.`,
      data: deletionRequest,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get list of deletion requests
 * Admins/Super Admins see all; Teachers/Exam Controllers see only their own
 */
async function getAllDeletionRequests(req, res, next) {
  try {
    const status = req.query.status || undefined;
    const contentType = req.query.contentType || undefined;
    const page = parseInt(req.query.page || '1', 10);
    const limit = parseInt(req.query.limit || '50', 10);
    const skip = (page - 1) * limit;

    const isStaff = ['TEACHER', 'EXAM_CONTROLLER'].includes(req.user.role);

    const where = {
      ...(status && status !== 'ALL' ? { status } : {}),
      ...(contentType && contentType !== 'ALL' ? { contentType } : {}),
      ...(isStaff ? { requestedById: req.user.id } : {}),
    };

    const [total, requests] = await Promise.all([
      prisma.contentDeletionRequest.count({ where }),
      prisma.contentDeletionRequest.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          requestedBy: {
            select: {
              id: true,
              email: true,
              role: true,
              teacherProfile: { select: { fullName: true } },
              adminProfile: { select: { fullName: true } },
            },
          },
          reviewedBy: {
            select: {
              id: true,
              email: true,
              role: true,
              adminProfile: { select: { fullName: true } },
            },
          },
        },
      }),
    ]);

    const formatted = requests.map(r => {
      let parsedDetails = null;
      try {
        if (r.itemDetails) parsedDetails = JSON.parse(r.itemDetails);
      } catch (e) {
        parsedDetails = null;
      }

      return {
        id: r.id,
        contentType: r.contentType,
        contentId: r.contentId,
        itemTitle: r.itemTitle,
        itemDetails: parsedDetails,
        reason: r.reason,
        status: r.status,
        requestedById: r.requestedById,
        reviewedById: r.reviewedById,
        createdAt: r.createdAt,
        reviewedAt: r.reviewedAt,
        reviewNotes: r.reviewNotes,
        requestedBy: {
          id: r.requestedBy.id,
          email: r.requestedBy.email,
          role: r.requestedBy.role,
          name: r.requestedBy.teacherProfile?.fullName || r.requestedBy.adminProfile?.fullName || r.requestedBy.email,
        },
        reviewedBy: r.reviewedBy
          ? {
              id: r.reviewedBy.id,
              email: r.reviewedBy.email,
              role: r.reviewedBy.role,
              name: r.reviewedBy.adminProfile?.fullName || r.reviewedBy.email,
            }
          : null,
      };
    });

    return res.status(200).json({
      success: true,
      data: formatted,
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
 * Approve deletion request and execute item deletion
 * Accessible only by SUPER_ADMIN and ADMIN
 */
async function approveDeletionRequest(req, res, next) {
  try {
    const requestId = parseInt(req.params.id, 10);
    const { reviewNotes } = req.body || {};

    const deletionReq = await prisma.contentDeletionRequest.findUnique({
      where: { id: requestId },
      include: { requestedBy: true },
    });

    if (!deletionReq) {
      return res.status(404).json({
        success: false,
        message: 'Deletion request not found.',
        code: 'NOT_FOUND',
      });
    }

    if (deletionReq.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `This request has already been ${deletionReq.status.toLowerCase()}.`,
        code: 'ALREADY_PROCESSED',
      });
    }

    // Execute deletion based on content type in a transaction
    await prisma.$transaction(async (tx) => {
      if (deletionReq.contentType === 'QUESTION') {
        const questionExists = await tx.question.findUnique({
          where: { id: deletionReq.contentId },
        });
        if (questionExists) {
          await tx.question.delete({
            where: { id: deletionReq.contentId },
          });
        }
      } else if (deletionReq.contentType === 'MATERIAL') {
        const materialExists = await tx.courseMaterial.findUnique({
          where: { id: deletionReq.contentId },
        });
        if (materialExists) {
          await tx.courseMaterial.delete({
            where: { id: deletionReq.contentId },
          });
        }
      }

      // Mark request as approved
      await tx.contentDeletionRequest.update({
        where: { id: requestId },
        data: {
          status: 'APPROVED',
          reviewedById: req.user.id,
          reviewedAt: new Date(),
          reviewNotes: reviewNotes || 'Approved and executed by Administrator.',
        },
      });
    });

    // Notify requesting staff member
    await prisma.notification.create({
      data: {
        userId: deletionReq.requestedById,
        title: 'Deletion Request Approved',
        message: `Your request to delete ${deletionReq.contentType.toLowerCase()} "${deletionReq.itemTitle}" has been approved and permanently removed by administration.`,
        type: 'SUCCESS',
        link: deletionReq.contentType === 'QUESTION' ? '/admin/questions' : '/admin/materials',
      },
    });

    // Record audit log
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'DELETION_REQUEST_APPROVED_AND_EXECUTED',
      entityType: deletionReq.contentType,
      entityId: String(deletionReq.contentId),
      afterState: { requestId, reviewNotes },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `${deletionReq.contentType} deletion approved and executed successfully.`,
      data: { id: requestId, status: 'APPROVED' },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Reject deletion request with reason
 * Accessible only by SUPER_ADMIN and ADMIN
 */
async function rejectDeletionRequest(req, res, next) {
  try {
    const requestId = parseInt(req.params.id, 10);
    const { rejectionReason, reviewNotes } = req.body || {};

    const deletionReq = await prisma.contentDeletionRequest.findUnique({
      where: { id: requestId },
      include: { requestedBy: true },
    });

    if (!deletionReq) {
      return res.status(404).json({
        success: false,
        message: 'Deletion request not found.',
        code: 'NOT_FOUND',
      });
    }

    if (deletionReq.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `This request has already been ${deletionReq.status.toLowerCase()}.`,
        code: 'ALREADY_PROCESSED',
      });
    }

    const reasonText = rejectionReason || reviewNotes || 'Item must remain active in the academic curriculum.';

    await prisma.contentDeletionRequest.update({
      where: { id: requestId },
      data: {
        status: 'REJECTED',
        reviewedById: req.user.id,
        reviewedAt: new Date(),
        reviewNotes: reasonText,
      },
    });

    // Notify requesting staff member
    await prisma.notification.create({
      data: {
        userId: deletionReq.requestedById,
        title: 'Deletion Request Not Approved',
        message: `Your request to delete ${deletionReq.contentType.toLowerCase()} "${deletionReq.itemTitle}" was rejected: ${reasonText}`,
        type: 'ERROR',
        link: deletionReq.contentType === 'QUESTION' ? '/admin/questions' : '/admin/materials',
      },
    });

    // Record audit log
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'DELETION_REQUEST_REJECTED',
      entityType: deletionReq.contentType,
      entityId: String(deletionReq.contentId),
      afterState: { requestId, reasonText },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Deletion request has been rejected.`,
      data: { id: requestId, status: 'REJECTED' },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createDeletionRequest,
  getAllDeletionRequests,
  approveDeletionRequest,
  rejectDeletionRequest,
};
