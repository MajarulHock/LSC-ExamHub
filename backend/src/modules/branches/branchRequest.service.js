const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const {
  generateBranchTrackingId,
  generateBranchRegistrationId,
} = require('../../utils/idGenerator');

function createHttpError(message, statusCode = 400, code = 'VALIDATION_ERROR') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-');
}

async function generateUniqueSlug(tx, baseName) {
  let slug = slugify(baseName).slice(0, 8);
  if (!slug || slug.length < 3) {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    slug = '';
    for (let i = 0; i < 8; i++) {
      slug += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  }
  let uniqueSlug = slug;
  let counter = 1;
  while (await tx.branch.findUnique({ where: { slug: uniqueSlug } })) {
    const suffix = String(counter++);
    uniqueSlug = `${slug.slice(0, 8 - suffix.length)}${suffix}`;
  }
  return uniqueSlug;
}

async function generateUniqueBranchCode(tx, requestedCode) {
  let branchCode = '';
  if (requestedCode && String(requestedCode).trim()) {
    branchCode = String(requestedCode).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8);
  }
  if (!branchCode) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    branchCode = 'BR';
    for (let i = 0; i < 6; i++) {
      branchCode += chars.charAt(Math.floor(Math.random() * chars.length));
    }
  }
  let candidate = branchCode;
  let counter = 1;
  while (await tx.branch.findUnique({ where: { branchCode: candidate } })) {
    const suffix = String(counter++);
    candidate = `${branchCode.slice(0, 8 - suffix.length)}${suffix}`;
  }
  return candidate;
}

/**
 * Public: Submit a request for a Physical or Virtual branch from the footer form
 */
async function submitPublicBranchRequest(data, req = null) {
  const applicantName = (data.applicantName || data.name || '').toString().trim();
  const email = (data.email || '').toString().trim().toLowerCase();
  const rawMobile = (data.mobile || '').toString().trim().replace(/\D/g, '');
  const branchOption = (data.branchOption || data.branchType || '').toString().trim().toUpperCase();

  if (!applicantName) {
    throw createHttpError('Applicant full name is required.');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createHttpError('Please enter a valid Email ID.');
  }
  if (!/^\d{10}$/.test(rawMobile)) {
    throw createHttpError('Mobile number must be exactly 10 digits.');
  }
  if (!['PHYSICAL', 'VIRTUAL'].includes(branchOption)) {
    throw createHttpError('Please select whether you want a Physical Branch or a Virtual Branch.');
  }

  const trackingId = await generateBranchTrackingId();

  const requestRecord = await prisma.branchRequest.create({
    data: {
      trackingId,
      applicantName,
      email,
      mobile: rawMobile,
      branchOption,
      status: 'PENDING',
    },
  });

  // Notify Super Admins
  const superAdmins = await prisma.user.findMany({
    where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
    select: { id: true },
  });

  if (superAdmins.length > 0) {
    await prisma.notification.createMany({
      data: superAdmins.map((sa) => ({
        userId: sa.id,
        title: `New ${branchOption === 'PHYSICAL' ? 'Physical' : 'Virtual'} Branch Request`,
        message: `${applicantName} (${email} / ${rawMobile}) applied for a ${branchOption.toLowerCase()} branch. Tracking ID: ${trackingId}`,
        type: 'INFO',
        link: '/super-admin/branches?tab=requests',
      })),
    });
  }

  await recordAudit({
    actorName: applicantName,
    actorRole: 'PUBLIC_APPLICANT',
    action: 'BRANCH_REQUEST_SUBMITTED',
    entityType: 'BRANCH_REQUEST',
    entityId: trackingId,
    afterState: {
      trackingId,
      applicantName,
      email,
      mobile: rawMobile,
      branchOption,
      status: 'PENDING',
    },
    req,
  });

  return requestRecord;
}

/**
 * Public: Track branch request status by Temporary Tracking ID
 */
async function trackBranchRequest(rawTrackingId) {
  const trackingId = (rawTrackingId || '').toString().trim().toUpperCase();
  if (!trackingId) {
    throw createHttpError('Please enter your Temporary Tracking ID.');
  }

  const record = await prisma.branchRequest.findUnique({
    where: { trackingId },
    include: {
      branch: {
        select: {
          id: true,
          branchCode: true,
          registrationId: true,
          branchType: true,
          name: true,
          city: true,
          district: true,
          state: true,
          postalCode: true,
          address: true,
          workingHours: true,
          openingDate: true,
          status: true,
        },
      },
    },
  });

  if (!record) {
    throw createHttpError(
      `No branch application found with Tracking ID "${trackingId}". Please verify the code and try again.`,
      404,
      'TRACKING_NOT_FOUND'
    );
  }

  return {
    trackingId: record.trackingId,
    applicantName: record.applicantName,
    email: record.email,
    mobile: record.mobile,
    branchOption: record.branchOption,
    status: record.status,
    registrationId: record.registrationId || record.branch?.registrationId || null,
    processedByName: record.processedByName || null,
    processedAt: record.processedAt,
    reviewNotes: record.reviewNotes,
    rejectionReason: record.rejectionReason,
    createdAt: record.createdAt,
    branch: record.branch,
  };
}

/**
 * Super Admin: List all branch requests with status counts
 */
async function listBranchRequests(query = {}) {
  const status = query.status ? query.status.toUpperCase() : undefined;
  const search = query.search ? query.search.trim() : '';

  const where = {
    ...(status && status !== 'ALL' ? { status } : {}),
    ...(search
      ? {
          OR: [
            { trackingId: { contains: search } },
            { applicantName: { contains: search } },
            { email: { contains: search } },
            { mobile: { contains: search } },
            { registrationId: { contains: search } },
          ],
        }
      : {}),
  };

  const [items, total, pendingCount, underReviewCount, approvedCount, rejectedCount] = await Promise.all([
    prisma.branchRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        branch: {
          include: {
            creator: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
          },
        },
        processedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
      },
    }),
    prisma.branchRequest.count({ where }),
    prisma.branchRequest.count({ where: { status: 'PENDING' } }),
    prisma.branchRequest.count({ where: { status: 'UNDER_REVIEW' } }),
    prisma.branchRequest.count({ where: { status: 'APPROVED' } }),
    prisma.branchRequest.count({ where: { status: 'REJECTED' } }),
  ]);

  return {
    items,
    meta: {
      total,
      pendingCount,
      underReviewCount,
      approvedCount,
      rejectedCount,
    },
  };
}

/**
 * Super Admin: Process a branch request, fill in full branch details,
 * create/activate the Branch with a Unique Registration ID, and enable Certificate download.
 */
async function processBranchRequest(requestId, data, actor, req = null) {
  const id = parseInt(requestId, 10);
  if (!id || isNaN(id)) {
    throw createHttpError('Invalid branch request ID.');
  }

  const existing = await prisma.branchRequest.findUnique({
    where: { id },
    include: { branch: true },
  });

  if (!existing) {
    throw createHttpError('Branch request not found.', 404, 'REQUEST_NOT_FOUND');
  }

  const actorUser = await prisma.user.findUnique({
    where: { id: actor.id },
    include: { adminProfile: { select: { fullName: true } } },
  });
  const actorName = actorUser?.adminProfile?.fullName || actor.name || actor.email || 'Super Admin';
  const actorEmail = actorUser?.email || actor.email || '';

  const targetAction = (data.action || data.status || 'APPROVED').toString().trim().toUpperCase();
  const normalizedStatus =
    targetAction === 'REJECT' || targetAction === 'REJECTED'
      ? 'REJECTED'
      : targetAction === 'UNDER_REVIEW'
      ? 'UNDER_REVIEW'
      : 'APPROVED';

  if (normalizedStatus === 'REJECTED') {
    const rejectionReason = (data.rejectionReason || data.reviewNotes || '').toString().trim();
    if (!rejectionReason) {
      throw createHttpError('Please provide a reason for rejecting this branch request.');
    }

    const updated = await prisma.branchRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        rejectionReason,
        reviewNotes: data.reviewNotes ? String(data.reviewNotes).trim() : null,
        processedById: actor.id,
        processedByName: actorName,
        processedByEmail: actorEmail,
        processedAt: new Date(),
      },
      include: { branch: true, processedBy: { select: { id: true, email: true, role: true, adminProfile: { select: { fullName: true } } } } },
    });

    await recordAudit({
      actorId: actor.id,
      actorName,
      actorRole: actor.role,
      action: 'BRANCH_REQUEST_REJECTED',
      entityType: 'BRANCH_REQUEST',
      entityId: existing.trackingId,
      afterState: { status: 'REJECTED', rejectionReason },
      req,
    });

    return updated;
  }

  if (normalizedStatus === 'UNDER_REVIEW') {
    const updated = await prisma.branchRequest.update({
      where: { id },
      data: {
        status: 'UNDER_REVIEW',
        reviewNotes: data.reviewNotes ? String(data.reviewNotes).trim() : 'Application is under administrative review.',
        processedById: actor.id,
        processedByName: actorName,
        processedByEmail: actorEmail,
        processedAt: new Date(),
      },
      include: { branch: true, processedBy: { select: { id: true, email: true, role: true, adminProfile: { select: { fullName: true } } } } },
    });

    return updated;
  }

  // APPROVED: Validate all remaining branch information filled by Super Admin
  const name = (data.name || '').toString().trim();
  const branchType = (data.branchType || existing.branchOption || 'PHYSICAL').toString().trim().toUpperCase();
  const email = (data.email || existing.email || '').toString().trim();
  const phone = (data.phone || existing.mobile || '').toString().trim();
  const alternatePhone = data.alternatePhone ? String(data.alternatePhone).trim() : null;
  const address = (data.address || '').toString().trim();
  const city = (data.city || '').toString().trim();
  const district = (data.district || '').toString().trim();
  const state = (data.state || '').toString().trim();
  const country = (data.country || 'India').toString().trim() || 'India';
  const postalCode = (data.postalCode || '').toString().trim();
  const workingHours = (data.workingHours || 'Mon - Sat: 9:00 AM - 6:00 PM').toString().trim();
  const description = data.description ? String(data.description).trim() : null;
  const openingDate = data.openingDate ? new Date(data.openingDate) : new Date();
  const reviewNotes = data.reviewNotes ? String(data.reviewNotes).trim() : null;

  if (!name) throw createHttpError('Branch Name is required.');
  if (!['PHYSICAL', 'VIRTUAL'].includes(branchType)) {
    throw createHttpError('Branch Type must be PHYSICAL or VIRTUAL.');
  }
  if (!email) throw createHttpError('Branch Official Email is required.');
  if (!phone) throw createHttpError('Branch Contact Phone is required.');
  if (!address) throw createHttpError('Branch Street Address is required.');
  if (!city) throw createHttpError('City is required.');
  if (!district) throw createHttpError('District is required.');
  if (!state) throw createHttpError('State is required.');
  if (!postalCode) throw createHttpError('Postal / PIN Code is required.');

  const registrationId =
    existing.registrationId ||
    existing.branch?.registrationId ||
    (await generateBranchRegistrationId());

  const result = await prisma.$transaction(async (tx) => {
    let branchRecord;
    if (existing.branchId) {
      branchRecord = await tx.branch.update({
        where: { id: existing.branchId },
        data: {
          name,
          branchType,
          registrationId,
          email,
          phone,
          alternatePhone,
          address,
          city,
          district,
          state,
          country,
          postalCode,
          workingHours,
          description,
          openingDate,
          status: 'ACTIVE',
        },
      });
    } else {
      const branchCode = await generateUniqueBranchCode(tx, data.branchCode);
      const slug = await generateUniqueSlug(tx, data.slug || name);
      branchRecord = await tx.branch.create({
        data: {
          branchCode,
          registrationId,
          branchType,
          name,
          slug,
          email,
          phone,
          alternatePhone,
          address,
          city,
          district,
          state,
          country,
          postalCode,
          workingHours,
          description,
          openingDate,
          status: 'ACTIVE',
          createdBy: actor.id,
        },
      });
    }

    const updatedRequest = await tx.branchRequest.update({
      where: { id },
      data: {
        status: 'APPROVED',
        branchOption: branchType,
        registrationId,
        branchId: branchRecord.id,
        processedById: actor.id,
        processedByName: actorName,
        processedByEmail: actorEmail,
        reviewNotes,
        rejectionReason: null,
        processedAt: existing.processedAt || new Date(),
      },
      include: {
        branch: {
          include: {
            creator: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
          },
        },
        processedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
      },
    });

    return updatedRequest;
  });

  await recordAudit({
    actorId: actor.id,
    actorName,
    actorRole: actor.role,
    branchId: result.branchId,
    action: 'BRANCH_REQUEST_APPROVED',
    entityType: 'BRANCH_REQUEST',
    entityId: existing.trackingId,
    afterState: {
      trackingId: existing.trackingId,
      registrationId,
      branchId: result.branchId,
      branchCode: result.branch?.branchCode,
      branchName: result.branch?.name,
      branchType,
    },
    req,
  });

  return result;
}

module.exports = {
  submitPublicBranchRequest,
  trackBranchRequest,
  listBranchRequests,
  processBranchRequest,
};
