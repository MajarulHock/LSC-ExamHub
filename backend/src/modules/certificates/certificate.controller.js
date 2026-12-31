// ============================================================
// LSC ExamHub - Course Completion Certificates Controller
// Supports Direct Image Upload, External Link URL, & Student Preview
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { assertSafeLink, isSafeLinkForUse } = require('../../utils/linkFilter');
const { generateCertificateCode } = require('../../utils/idGenerator');
const {
  sendEmail,
  sendWhatsAppWebhook,
  getMessagingCapabilities,
} = require('../../services/mailService');

/**
 * Get certificates (Student sees own; Admin sees all; Branch Admin sees branch-scoped)
 */
async function getCertificates(req, res, next) {
  try {
    const where = {};

    if (req.user.role === 'STUDENT') {
      if (!req.student) {
        return res.status(403).json({ success: false, message: 'Student profile required.' });
      }
      where.studentId = req.student.id;
    } else if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId) {
        return res.status(403).json({ success: false, message: 'Branch assignment required.' });
      }
      where.OR = [{ branchId: userBranchId }, { student: { branchId: userBranchId } }];
    } else if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
      where.branchId = parseInt(req.query.branchId, 10);
    }

    if (req.query.studentId && !isNaN(parseInt(req.query.studentId, 10)) && req.user.role !== 'STUDENT') {
      where.studentId = parseInt(req.query.studentId, 10);
    }

    const certificates = await prisma.certificate.findMany({
      where,
      orderBy: { issuedAt: 'desc' },
      include: {
        student: {
          select: {
            id: true,
            studentId: true,
            fullName: true,
            mobile: true,
            classLevel: true,
            branchId: true,
            user: { select: { email: true } },
          },
        },
        course: {
          select: { id: true, name: true, code: true },
        },
        branch: {
          select: { id: true, name: true, branchCode: true, city: true },
        },
      },
    });

    const safeCertificates = certificates.map((cert) => {
      if (cert.certificateUrl && !cert.certificateUrl.startsWith('/uploads/') && !isSafeLinkForUse(cert.certificateUrl)) {
        return { ...cert, certificateUrl: null, blockedUnsafeLink: true };
      }
      return cert;
    });

    return res.status(200).json({
      success: true,
      message: 'Certificates retrieved successfully.',
      data: safeCertificates,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Issue a Final Course Completion Certificate (Image Upload or Link)
 */
async function issueCertificate(req, res, next) {
  try {
    const { studentId, courseId, title, remarks, certificateUrl, sourceType } = req.body;

    if (!studentId) {
      return res.status(400).json({
        success: false,
        message: 'Student ID is required to issue a certificate.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedStudentId = parseInt(studentId, 10);
    const student = await prisma.studentProfile.findUnique({
      where: { id: parsedStudentId },
      include: { user: true, course: true, branch: true },
    });

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'Student profile not found.',
        code: 'STUDENT_NOT_FOUND',
      });
    }

    // Branch isolation check
    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (student.branchId && userBranchId && student.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You cannot issue certificates to students of another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    let resolvedUrl = null;
    let resolvedSourceType = sourceType === 'LINK' ? 'LINK' : 'UPLOAD';

    if (req.file) {
      resolvedUrl = `/uploads/certificates/${req.file.filename}`;
      resolvedSourceType = 'UPLOAD';
    } else if (certificateUrl && certificateUrl.trim()) {
      assertSafeLink(certificateUrl.trim(), 'Certificate link URL');
      resolvedUrl = certificateUrl.trim();
      resolvedSourceType = 'LINK';
    }

    if (!resolvedUrl) {
      return res.status(400).json({
        success: false,
        message: 'Please upload a certificate image or provide a certificate URL/link.',
        code: 'CERTIFICATE_FILE_OR_LINK_REQUIRED',
      });
    }

    let validCourseId = student.courseId || null;
    if (courseId && !isNaN(parseInt(courseId, 10))) {
      const c = await prisma.course.findUnique({ where: { id: parseInt(courseId, 10) } });
      if (c) validCourseId = c.id;
    }

    const certificateCode = await generateCertificateCode();

    const certificate = await prisma.certificate.create({
      data: {
        certificateCode,
        studentId: student.id,
        courseId: validCourseId,
        branchId: student.branchId || req.user.branchId || null,
        title: (title && title.trim()) || 'Course Completion Certificate',
        sourceType: resolvedSourceType,
        certificateUrl: resolvedUrl,
        remarks: remarks ? remarks.trim() : null,
        issuedById: req.user.id,
      },
      include: {
        student: {
          select: {
            id: true,
            studentId: true,
            fullName: true,
            mobile: true,
            user: { select: { email: true } },
          },
        },
        course: {
          select: { id: true, name: true, code: true },
        },
        branch: {
          select: { id: true, name: true, branchCode: true, city: true },
        },
      },
    });

    // Notify student
    await prisma.notification.create({
      data: {
        userId: student.userId,
        branchId: student.branchId,
        title: 'Course Completion Certificate Issued!',
        message: `Congratulations! Your '${certificate.title}' (${certificateCode}) has been issued. You can preview and download it inside the portal.`,
        type: 'SUCCESS',
        link: '/student/courses',
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: student.branchId || undefined,
      action: 'CERTIFICATE_ISSUED',
      entityType: 'CERTIFICATE',
      entityId: certificateCode,
      afterState: { studentId: student.studentId, title: certificate.title, sourceType: resolvedSourceType },
      req,
    });

    const courseLabel = certificate.course?.name || student.course?.name || 'Registered Course';
    const branchLabel = certificate.branch?.name || student.branch?.name || 'Head Campus / Authorized Center';

    return res.status(201).json({
      success: true,
      message: `Certificate (${certificateCode}) issued successfully to ${student.fullName}.`,
      data: {
        ...certificate,
        shareMeta: {
          recipientEmail: student.user?.email || '',
          recipientMobile: student.mobile || '',
          courseName: courseLabel,
          branchName: branchLabel,
          mailSubject: `Course Completion Certificate - ${courseLabel} (${branchLabel}) [${certificateCode}]`,
          mailBody:
            `Dear ${student.fullName},\n\n` +
            `Congratulations on successfully completing the course "${courseLabel}"${certificate.course?.code ? ` (${certificate.course.code})` : ''} from our ${branchLabel} branch!\n\n` +
            `Your official ${certificate.title} (${certificateCode}) has been issued.\n` +
            `Student ID: ${student.studentId}\n` +
            `Completed Course: ${courseLabel}\n` +
            `Completed Branch: ${branchLabel}\n` +
            (certificate.remarks ? `Remarks: ${certificate.remarks}\n` : '') +
            `\nPlease view or download your certificate using the link below:\n${certificate.certificateUrl}\n\n` +
            `Best regards,\nLearn Study Center (LSC ExamHub)\n${branchLabel}`,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Record an audit log when admin dispatches a certificate via Email or WhatsApp
 */
async function logCertificateShare(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const channel = String(req.body?.channel || '').trim().toUpperCase();
    const recipient = String(req.body?.recipient || '').trim();

    if (!['EMAIL', 'WHATSAPP'].includes(channel)) {
      return res.status(400).json({
        success: false,
        message: "Channel must be 'EMAIL' or 'WHATSAPP'.",
      });
    }

    const existing = await prisma.certificate.findUnique({
      where: { id },
      include: { student: true },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Certificate not found.' });
    }

    if (
      existing.certificateUrl &&
      !existing.certificateUrl.startsWith('/uploads/') &&
      !isSafeLinkForUse(existing.certificateUrl)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Sharing blocked: certificate link was flagged for vulgar or inappropriate content.',
        code: 'VULGAR_LINK_REJECTED',
      });
    }

    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      const certBranch = existing.branchId || existing.student?.branchId;
      if (certBranch && userBranchId && certBranch !== userBranchId) {
        return res.status(403).json({ success: false, message: 'Cross-branch access denied.' });
      }
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId || existing.student?.branchId || undefined,
      action: channel === 'EMAIL' ? 'CERTIFICATE_SHARED_EMAIL' : 'CERTIFICATE_SHARED_WHATSAPP',
      entityType: 'CERTIFICATE',
      entityId: existing.certificateCode,
      afterState: {
        channel,
        recipient: recipient || null,
        studentId: existing.student?.studentId,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Certificate delivery via ${channel} logged.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Return server messaging capability flags (SMTP & WhatsApp Webhook) without exposing secrets
 */
async function getCertificateMessagingCapabilities(req, res, next) {
  try {
    const caps = await getMessagingCapabilities();
    return res.status(200).json({
      success: true,
      data: caps,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Dispatch a certificate via configured Server SMTP Email or WhatsApp Webhook,
 * returning structured CLIENT_FALLBACK metadata when external server credentials aren't set.
 */
async function dispatchCertificate(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const channel = String(req.body?.channel || '').trim().toUpperCase();
    const recipient = String(req.body?.recipient || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!['EMAIL', 'WHATSAPP'].includes(channel)) {
      return res.status(400).json({
        success: false,
        message: "Channel must be 'EMAIL' or 'WHATSAPP'.",
      });
    }

    const existing = await prisma.certificate.findUnique({
      where: { id },
      include: {
        student: { include: { user: { select: { email: true } }, branch: true } },
        course: true,
        branch: true,
      },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Certificate not found.' });
    }

    if (
      existing.certificateUrl &&
      !existing.certificateUrl.startsWith('/uploads/') &&
      !isSafeLinkForUse(existing.certificateUrl)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Sharing blocked: certificate link failed safety verification.',
        code: 'VULGAR_LINK_REJECTED',
      });
    }

    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      const certBranch = existing.branchId || existing.student?.branchId;
      if (certBranch && userBranchId && certBranch !== userBranchId) {
        return res.status(403).json({ success: false, message: 'Cross-branch access denied.' });
      }
    }

    const targetEmail = recipient || existing.student?.user?.email || '';
    const targetMobile = recipient || existing.student?.mobile || '';
    const resolvedSubject =
      subject ||
      `Course Completion Certificate - ${existing.course?.name || 'Program'} (${existing.branch?.name || existing.student?.branch?.name || 'Center'}) [${existing.certificateCode}]`;
    const resolvedBody =
      message ||
      `Congratulations ${existing.student?.fullName || 'Student'}! Your certificate (${existing.certificateCode}) is ready: ${existing.certificateUrl}`;

    let result;
    if (channel === 'EMAIL') {
      if (!targetEmail) {
        return res.status(400).json({
          success: false,
          message: 'Recipient email address is required.',
          code: 'VALIDATION_ERROR',
        });
      }
      result = await sendEmail({
        to: targetEmail,
        subject: resolvedSubject,
        text: resolvedBody,
      });
    } else {
      if (!targetMobile) {
        return res.status(400).json({
          success: false,
          message: 'Recipient mobile number is required.',
          code: 'VALIDATION_ERROR',
        });
      }
      result = await sendWhatsAppWebhook({
        mobile: targetMobile,
        message: resolvedBody,
        mediaUrl: existing.certificateUrl,
        meta: {
          certificateCode: existing.certificateCode,
          studentId: existing.student?.studentId,
          courseName: existing.course?.name,
          branchName: existing.branch?.name,
        },
      });
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId || existing.student?.branchId || undefined,
      action: channel === 'EMAIL' ? 'CERTIFICATE_SHARED_EMAIL' : 'CERTIFICATE_SHARED_WHATSAPP',
      entityType: 'CERTIFICATE',
      entityId: existing.certificateCode,
      afterState: {
        channel,
        recipient: channel === 'EMAIL' ? targetEmail : targetMobile,
        delivered: Boolean(result?.delivered),
        mode: result?.delivered ? result.mode : 'CLIENT_FALLBACK',
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: result?.delivered
        ? `Certificate dispatched directly via ${result.mode}.`
        : 'Server messaging credentials are not configured; use client app link.',
      data: {
        delivered: Boolean(result?.delivered),
        mode: result?.delivered ? result.mode : 'CLIENT_FALLBACK',
        reason: result?.reason || null,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a certificate
 */
async function deleteCertificate(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await prisma.certificate.findUnique({
      where: { id },
      include: { student: true },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Certificate not found.' });
    }

    if (
      existing.certificateUrl &&
      !existing.certificateUrl.startsWith('/uploads/') &&
      !isSafeLinkForUse(existing.certificateUrl)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Sharing blocked: certificate link was flagged for vulgar or inappropriate content.',
        code: 'VULGAR_LINK_REJECTED',
      });
    }

    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      const certBranch = existing.branchId || existing.student?.branchId;
      if (certBranch && userBranchId && certBranch !== userBranchId) {
        return res.status(403).json({ success: false, message: 'Cross-branch deletion denied.' });
      }
    }

    await prisma.certificate.delete({ where: { id } });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId || undefined,
      action: 'CERTIFICATE_DELETED',
      entityType: 'CERTIFICATE',
      entityId: existing.certificateCode,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Certificate removed successfully.',
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCertificates,
  issueCertificate,
  deleteCertificate,
  logCertificateShare,
  dispatchCertificate,
  getCertificateMessagingCapabilities,
};
