// ============================================================
// LSC ExamHub - Public Contact Inquiries Controller
// ============================================================

const crypto = require('crypto');
const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { assertSafeLink } = require('../../utils/linkFilter');

let tableEnsured = false;

async function ensureInquiriesTable() {
  if (tableEnsured) return;
  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS \`contact_inquiries\` (
      \`id\` INT NOT NULL AUTO_INCREMENT,
      \`inquiryCode\` VARCHAR(191) NOT NULL,
      \`fullName\` VARCHAR(191) NOT NULL,
      \`email\` VARCHAR(191) NOT NULL,
      \`mobile\` VARCHAR(191) NOT NULL,
      \`subject\` VARCHAR(191) NOT NULL,
      \`message\` TEXT NOT NULL,
      \`status\` VARCHAR(191) NOT NULL DEFAULT 'NEW',
      \`adminNote\` TEXT NULL,
      \`resolvedByName\` VARCHAR(191) NULL,
      \`resolvedAt\` DATETIME(3) NULL,
      \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      PRIMARY KEY (\`id\`),
      UNIQUE INDEX \`contact_inquiries_inquiryCode_key\`(\`inquiryCode\`),
      INDEX \`contact_inquiries_status_createdAt_idx\`(\`status\`, \`createdAt\`)
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
  `);
  tableEnsured = true;
}

const VALID_STATUSES = new Set(['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']);

function generateInquiryCode() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INQ-${year}-${suffix}`;
}

/**
 * Submit a public customer/student contact inquiry
 * Route: POST /api/v1/inquiries
 */
async function submitInquiry(req, res, next) {
  try {
    await ensureInquiriesTable();

    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const mobile = String(req.body?.mobile || '').replace(/\D/g, '');
    const subject = String(req.body?.subject || '').trim();
    const message = String(req.body?.message || '').trim();

    if (!fullName || !email || !mobile || !subject || !message) {
      return res.status(400).json({
        success: false,
        message: 'Full name, email, mobile number, subject, and message are all required.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.',
        code: 'INVALID_EMAIL',
      });
    }

    if (mobile.length < 10 || mobile.length > 15) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit mobile number.',
        code: 'INVALID_MOBILE',
      });
    }

    assertSafeLink(subject, 'Subject', false);
    assertSafeLink(message, 'Message', false);

    const inquiry = await prisma.contactInquiry.create({
      data: {
        inquiryCode: generateInquiryCode(),
        fullName: fullName.slice(0, 180),
        email: email.slice(0, 180),
        mobile: mobile.slice(0, 20),
        subject: subject.slice(0, 180),
        message,
        status: 'NEW',
      },
    });

    await recordAudit({
      actorName: fullName,
      actorRole: 'PUBLIC_VISITOR',
      action: 'CONTACT_INQUIRY_SUBMITTED',
      entityType: 'INQUIRY',
      entityId: inquiry.inquiryCode,
      afterState: { inquiryCode: inquiry.inquiryCode, email: inquiry.email, subject: inquiry.subject },
      req,
    });

    return res.status(201).json({
      success: true,
      message: 'Your inquiry has been submitted successfully.',
      data: inquiry,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List all contact inquiries (Super Admin & Admin)
 * Route: GET /api/v1/inquiries
 */
async function listInquiries(req, res, next) {
  try {
    await ensureInquiriesTable();

    const status = String(req.query?.status || '').trim().toUpperCase();
    const search = String(req.query?.search || '').trim();

    const where = {};
    if (status && VALID_STATUSES.has(status)) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { inquiryCode: { contains: search } },
        { fullName: { contains: search } },
        { email: { contains: search } },
        { mobile: { contains: search } },
        { subject: { contains: search } },
        { message: { contains: search } },
      ];
    }

    const [inquiries, totalCount, newCount, inProgressCount, resolvedCount] = await Promise.all([
      prisma.contactInquiry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
      }),
      prisma.contactInquiry.count(),
      prisma.contactInquiry.count({ where: { status: 'NEW' } }),
      prisma.contactInquiry.count({ where: { status: 'IN_PROGRESS' } }),
      prisma.contactInquiry.count({ where: { status: { in: ['RESOLVED', 'CLOSED'] } } }),
    ]);

    return res.status(200).json({
      success: true,
      data: inquiries,
      counts: {
        total: totalCount,
        newCount,
        inProgressCount,
        resolvedCount,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update contact inquiry status or admin note
 * Route: PATCH /api/v1/inquiries/:id
 */
async function updateInquiry(req, res, next) {
  try {
    await ensureInquiriesTable();
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid inquiry ID.' });
    }

    const existing = await prisma.contactInquiry.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Inquiry not found.' });
    }

    const updateData = {};
    if (req.body?.status !== undefined) {
      const nextStatus = String(req.body.status).trim().toUpperCase();
      if (!VALID_STATUSES.has(nextStatus)) {
        return res.status(400).json({ success: false, message: 'Invalid inquiry status.' });
      }
      updateData.status = nextStatus;
      if (['RESOLVED', 'CLOSED'].includes(nextStatus)) {
        updateData.resolvedByName = req.user.name || req.user.email || 'Admin';
        updateData.resolvedAt = new Date();
      } else {
        updateData.resolvedByName = null;
        updateData.resolvedAt = null;
      }
    }

    if (req.body?.adminNote !== undefined) {
      updateData.adminNote = String(req.body.adminNote || '').trim();
    }

    const updated = await prisma.contactInquiry.update({
      where: { id },
      data: updateData,
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'CONTACT_INQUIRY_UPDATED',
      entityType: 'INQUIRY',
      entityId: updated.inquiryCode,
      afterState: { status: updated.status, adminNote: updated.adminNote },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Inquiry updated successfully.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a single inquiry
 * Route: DELETE /api/v1/inquiries/:id
 */
async function deleteInquiry(req, res, next) {
  try {
    await ensureInquiriesTable();
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid inquiry ID.' });
    }

    const existing = await prisma.contactInquiry.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Inquiry not found.' });
    }

    await prisma.contactInquiry.delete({ where: { id } });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'CONTACT_INQUIRY_DELETED',
      entityType: 'INQUIRY',
      entityId: existing.inquiryCode,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Inquiry deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk delete selected inquiries
 * Route: POST /api/v1/inquiries/bulk-delete
 */
async function bulkDeleteInquiries(req, res, next) {
  try {
    await ensureInquiriesTable();
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = rawIds.map((v) => parseInt(v, 10)).filter((v) => Number.isInteger(v) && v > 0);
    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'No inquiry IDs provided.' });
    }

    const deleted = await prisma.contactInquiry.deleteMany({
      where: { id: { in: ids } },
    });

    return res.status(200).json({
      success: true,
      message: `Deleted ${deleted.count} inquiry record(s).`,
      deletedCount: deleted.count,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  ensureInquiriesTable,
  submitInquiry,
  listInquiries,
  updateInquiry,
  deleteInquiry,
  bulkDeleteInquiries,
};
