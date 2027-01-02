// ============================================================
// LSC ExamHub - Subscription & Manual Payment Controller
// ============================================================

const prisma = require('../../config/database');
const env = require('../../config/env');
const { generatePaymentReference, generateTempSubscriptionId } = require('../../utils/idGenerator');
const { recordAudit } = require('../../services/auditService');
const { syncStudentSubscriptions } = require('./subscription.service');
const { ensureCompressedDocument, deleteUploadedFileIfLocal, isImageFile } = require('../../utils/imageCompressor');
const { ensureCouponSchema, releaseCouponOnRejection } = require('../coupons/coupon.service');
const {
  withTransactionIdLock,
  assertUniqueTransactionId,
  computePaymentReceiptHash,
  getShortReceiptCode,
  verifyPaymentReceiptHash,
  verifyWebhookHmac,
  activateVerifiedPaymentTx,
} = require('../../utils/paymentSecurity');
const {
  ensurePricingSchema,
  parseExtendedPricing,
} = require('../../utils/pricingHelper');
const { ensureFullSchemaSync } = require('../../utils/schemaSync');
const {
  getGlobalPaymentSettings,
  resolveBranchPaymentCoordinates,
} = require('../../utils/paymentRouting');
const { invalidateNamespace } = require('../../utils/cacheService');

/**
 * Get all available subscription plans (supports ?branchId=<id>&scope=BRANCH|GLOBAL)
 */
async function getSubscriptionPlans(req, res, next) {
  try {
    await ensureFullSchemaSync(prisma);
    await ensurePricingSchema();
    const isGlobalAdmin = req.user && ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const isBranchAdmin = req.user && req.user.role === 'BRANCH_ADMIN';
    const userBranchId = req.user?.branchId || req.user?.adminProfile?.branchId || null;
    const includeInactive = req.query.all === 'true' || req.query.includeInactive === 'true';

    const requestedBranchId = req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))
      ? parseInt(req.query.branchId, 10)
      : null;
    const requestedScope = req.query.scope ? String(req.query.scope).toUpperCase() : null;

    const andFilters = [];
    if (!(isGlobalAdmin || isBranchAdmin) || !includeInactive) {
      andFilters.push({ status: 'ACTIVE' });
    }

    if (requestedScope === 'GLOBAL') {
      andFilters.push({ scope: 'GLOBAL' });
    } else if (requestedScope === 'BRANCH' && (requestedBranchId || userBranchId)) {
      andFilters.push({ scope: 'BRANCH', branchId: requestedBranchId || userBranchId });
    } else if (requestedBranchId) {
      andFilters.push({
        OR: [
          { scope: 'BRANCH', branchId: requestedBranchId },
          { scope: 'GLOBAL' },
        ],
      });
    } else if (isBranchAdmin && userBranchId && includeInactive) {
      andFilters.push({
        OR: [
          { scope: 'BRANCH', branchId: userBranchId },
          { scope: 'GLOBAL' },
        ],
      });
    } else if (req.user?.role === 'STUDENT' && req.student?.branchId) {
      andFilters.push({
        OR: [
          { scope: 'BRANCH', branchId: req.student.branchId },
          { scope: 'GLOBAL' },
        ],
      });
    }

    const where = andFilters.length > 0 ? { AND: andFilters } : {};

    const [plans, globalSettings] = await Promise.all([
      prisma.subscriptionPlan.findMany({
        where,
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
          _count: {
            select: {
              subscriptions: true,
              payments: true,
            },
          },
        },
        orderBy: [{ scope: 'asc' }, { price: 'asc' }],
      }),
      getGlobalPaymentSettings(prisma),
    ]);

    const enrichedPlans = plans.map((p) => ({
      ...p,
      resolvedPayment:
        p.scope === 'BRANCH' && p.branch
          ? resolveBranchPaymentCoordinates(p.branch, globalSettings)
          : resolveBranchPaymentCoordinates(null, globalSettings),
    }));

    return res.status(200).json({
      success: true,
      message: 'Subscription plans retrieved.',
      data: enrichedPlans,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Student submits manual payment proof and transaction reference
 * Generates Temporary Subscription ID and records PENDING subscription
 */
async function submitPayment(req, res, next) {
  try {
    const { planId, paymentMethod, transactionId, paymentDate, amount } = req.body;

    if (!req.student) {
      return res.status(403).json({
        success: false,
        message: 'Student profile required to submit payment.',
        code: 'STUDENT_REQUIRED',
      });
    }

    if (!planId || !paymentMethod || !amount) {
      return res.status(400).json({
        success: false,
        message: 'Plan ID, payment method, and amount are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id: parseInt(planId, 10) },
      include: { branch: true },
    });

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Subscription plan not found.',
        code: 'PLAN_NOT_FOUND',
      });
    }

    if (plan.scope === 'BRANCH' && plan.branchId && req.student.branchId && plan.branchId !== req.student.branchId) {
      return res.status(403).json({
        success: false,
        message: 'This subscription plan belongs exclusively to another branch.',
        code: 'CROSS_BRANCH_DENIED',
      });
    }

    const planPrice = parseFloat(plan.price) || 0;
    const parsedAmount = parseFloat(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0 || parsedAmount < planPrice - 0.01) {
      return res.status(400).json({
        success: false,
        message: `Invalid payment amount. Minimum required for '${plan.name}' is ₹${planPrice.toFixed(2)}.`,
        code: 'INVALID_PAYMENT_AMOUNT',
      });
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

    let normalizedTxn = transactionId ? transactionId.trim() : null;
    if (normalizedTxn) {
      try {
        normalizedTxn = await assertUniqueTransactionId(prisma, normalizedTxn);
      } catch (dupErr) {
        return res.status(dupErr.status || 409).json({
          success: false,
          message: dupErr.message,
          code: dupErr.code || 'DUPLICATE_TRANSACTION_ID',
        });
      }
    }

    let proofFile = null;
    if (req.file) {
      const compressedProof = await ensureCompressedDocument(req.file, '/uploads/payment-proofs');
      proofFile = compressedProof?.urlPath || null;
    }

    const studentBranchId = req.student.branchId || req.user.branchId || null;
    const targetBranchId = plan.scope === 'BRANCH' && plan.branchId ? plan.branchId : studentBranchId;
    const globalSettings = await getGlobalPaymentSettings(prisma);
    const branchObjForPayment =
      plan.scope === 'BRANCH'
        ? plan.branch || (targetBranchId ? await prisma.branch.findUnique({ where: { id: targetBranchId } }) : null)
        : null;
    const resolvedPayment = resolveBranchPaymentCoordinates(branchObjForPayment, globalSettings);

    // Serialize identical-UTR checks through atomic commit and enforce duplicate guard
    let payment;
    let tempSubscriptionId;
    try {
      const committed = await withTransactionIdLock(normalizedTxn, async (lockedTxn) => {
        const finalTxn = lockedTxn
          ? await assertUniqueTransactionId(prisma, lockedTxn)
          : normalizedTxn;
        const paymentReference = await generatePaymentReference();

        return prisma.$transaction(async (tx) => {
          const createdPayment = await tx.payment.create({
            data: {
              paymentReference,
              studentId: req.student.id,
              branchId: targetBranchId,
              planId: plan.id,
              amount: parsedAmount,
              paymentMethod: paymentMethod.trim(),
              transactionId: finalTxn,
              recipientScope: resolvedPayment.recipientScope,
              recipientUpiId: resolvedPayment.payment_upi_id || null,
              paymentDate: paymentDate ? new Date(paymentDate) : new Date(),
              proofFile,
              status: 'PENDING',
            },
            include: {
              plan: true,
            },
          });

          const startDate = new Date();
          const endDate = new Date();
          endDate.setDate(startDate.getDate() + plan.durationDays);

          const createdSub = await tx.subscription.create({
            data: {
              studentId: req.student.id,
              branchId: targetBranchId,
              planId: plan.id,
              startDate,
              endDate,
              status: 'PENDING',
              paymentId: createdPayment.id,
            },
          });

          const tempSubId = await generateTempSubscriptionId(createdSub.id);

          return {
            payment: createdPayment,
            subscription: createdSub,
            tempSubscriptionId: tempSubId,
          };
        }, { maxWait: 15000, timeout: 30000 });
      });
      payment = committed.payment;
      tempSubscriptionId = committed.tempSubscriptionId;
    } catch (txErr) {
      if (proofFile) deleteUploadedFileIfLocal(proofFile);
      throw txErr;
    }
    const paymentReference = payment.paymentReference;

    // Notify administrators (Global + Branch Admin)
    const admins = await prisma.user.findMany({
      where: {
        OR: [
          { role: { in: ['SUPER_ADMIN', 'ADMIN'] } },
          ...(targetBranchId ? [{ role: 'BRANCH_ADMIN', branchId: targetBranchId }] : []),
        ],
        status: 'ACTIVE',
      },
      select: { id: true },
    });

    await prisma.notification.createMany({
      data: admins.map((admin) => ({
        userId: admin.id,
        branchId: targetBranchId,
        title: 'New Subscription Payment Pending Verification',
        message: `Student ${req.student.fullName} (${req.student.studentId}) submitted payment ${paymentReference} of ₹${payment.amount} for plan ${plan.name} (UPI: ${resolvedPayment.payment_upi_id || 'N/A'}, Temp Sub: ${tempSubscriptionId}).`,
        type: 'INFO',
        link: '/admin/payments',
      })),
    });

    await invalidateNamespace('branches').catch(() => {});

    return res.status(201).json({
      success: true,
      message: 'Payment details submitted successfully. Temporary Subscription ID generated and pending administrative verification.',
      data: {
        payment,
        tempSubscriptionId,
        subscriptionStatus: 'PENDING',
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get student's own payment history
 */
async function getMyPayments(req, res, next) {
  try {
    if (!req.student) {
      return res.status(403).json({ success: false, message: 'Student required.' });
    }
    await ensureCouponSchema();

    const payments = await prisma.payment.findMany({
      where: { studentId: req.student.id },
      orderBy: { createdAt: 'desc' },
      include: {
        plan: true,
        course: { select: { id: true, name: true, code: true, scope: true } },
        coupon: { select: { id: true, code: true, discountType: true, discountValue: true } },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Payment history retrieved.',
      data: payments,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get student's own current subscription status & course enrollment details
 */
async function getMySubscription(req, res, next) {
  try {
    if (!req.student) {
      return res.status(403).json({ success: false, message: 'Student required.' });
    }

    const now = new Date();

    // Synchronize lifecycle (expire ended plans and promote queued plan if current ended)
    await syncStudentSubscriptions(prisma, req.student.id);

    // 1. Check for Active subscription (non-expired)
    const activeSub = await prisma.subscription.findFirst({
      where: {
        studentId: req.student.id,
        status: 'ACTIVE',
        endDate: { gte: now },
      },
      include: { plan: true, payment: true },
      orderBy: { endDate: 'desc' },
    });

    // 1b. Queued upcoming subscriptions (will activate automatically after current ends)
    const queuedSubscriptions = await prisma.subscription.findMany({
      where: {
        studentId: req.student.id,
        status: 'QUEUED',
      },
      include: { plan: true, payment: true },
      orderBy: { startDate: 'asc' },
    });

    // 2. If no active sub, check for latest Pending subscription awaiting admin verification
    const pendingSub = !activeSub
      ? await prisma.subscription.findFirst({
          where: {
            studentId: req.student.id,
            status: 'PENDING',
          },
          include: { plan: true, payment: true },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    // 3. If neither active nor pending, check for latest Expired subscription
    const expiredSub = !activeSub && !pendingSub
      ? await prisma.subscription.findFirst({
          where: {
            studentId: req.student.id,
            OR: [
              { status: 'EXPIRED' },
              { endDate: { lt: now } },
            ],
          },
          include: { plan: true, payment: true },
          orderBy: { endDate: 'desc' },
        })
      : null;

    // 4. Retrieve student's enrolled course
    let enrolledCourse = null;
    if (req.student.courseId) {
      enrolledCourse = await prisma.course.findUnique({
        where: { id: req.student.courseId },
        select: {
          id: true,
          name: true,
          code: true,
          duration: true,
          price: true,
          thumbnail: true,
        },
      });
    }

    let daysRemaining = 0;
    if (activeSub) {
      daysRemaining = Math.max(0, Math.ceil((new Date(activeSub.endDate) - now) / (1000 * 60 * 60 * 24)));
    }

    let tempSubscriptionId = null;
    if (pendingSub) {
      tempSubscriptionId = await generateTempSubscriptionId(pendingSub.id);
    }

    const currentSub = activeSub || pendingSub || expiredSub || null;
    const isActive = !!activeSub;
    const isPending = !activeSub && !!pendingSub;
    const isExpired = !activeSub && !pendingSub && !!expiredSub;
    const isCourseOnly = !activeSub && !pendingSub && !expiredSub;
    const canAccessExams = isActive;

    return res.status(200).json({
      success: true,
      message: 'Subscription status retrieved.',
      data: {
        subscription: currentSub,
        queuedSubscriptions,
        isActive,
        isPending,
        isExpired,
        isCourseOnly,
        canAccessExams,
        tempSubscriptionId,
        daysRemaining,
        enrolledCourse,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Get all submitted payments with filtering and pagination
 */
async function getAllPayments(req, res, next) {
  try {
    await ensureCouponSchema();
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
    const status = req.query.status || undefined;
    const search = req.query.search ? req.query.search.trim() : '';

    const skip = (page - 1) * limit;

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const isGlobalAdmin = isSuperAdmin || req.user.role === 'ADMIN';
    const isBranchAdmin = req.user.role === 'BRANCH_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId);

    const andConditions = [];
    if (status) andConditions.push({ status });
    if (search) {
      andConditions.push({
        OR: [
          { paymentReference: { contains: search } },
          { transactionId: { contains: search } },
          { student: { fullName: { contains: search } } },
          { student: { studentId: { contains: search } } },
        ],
      });
    }

    if (!isGlobalAdmin) {
      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Account is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      andConditions.push({
        OR: [
          { branchId: userBranchId },
          { student: { branchId: userBranchId } },
        ],
      });
    } else if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
      const bId = parseInt(req.query.branchId, 10);
      andConditions.push({
        OR: [
          { branchId: bId },
          { student: { branchId: bId } },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const [total, payments] = await Promise.all([
      prisma.payment.count({ where }),
      prisma.payment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          plan: true,
          course: { select: { id: true, name: true, code: true, scope: true } },
          coupon: { select: { id: true, code: true, discountType: true, discountValue: true } },
          student: {
            select: {
              id: true,
              studentId: true,
              fullName: true,
              mobile: true,
              branchId: true,
              branch: { select: { id: true, name: true, branchCode: true } },
              user: { select: { email: true } },
            },
          },
        },
      }),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Payments retrieved successfully.',
      data: payments,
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
 * Admin: Verify payment and activate student subscription in an atomic transaction
 */
async function verifyPayment(req, res, next) {
  try {
    const paymentId = parseInt(req.params.id, 10);
    if (isNaN(paymentId) || paymentId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID.' });
    }
    const { internalNotes } = req.body || {};

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        plan: true,
        course: true,
        coupon: true,
        student: { include: { user: true } },
      },
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment record not found.',
        code: 'PAYMENT_NOT_FOUND',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const isBranchAdmin = req.user.role === 'BRANCH_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId);
    if (!isSuperAdmin && userBranchId) {
      const paymentBranchId = payment.branchId || payment.student?.branchId;
      if (paymentBranchId && paymentBranchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You cannot verify payments belonging to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    if (payment.status === 'VERIFIED') {
      return res.status(400).json({
        success: false,
        message: 'Payment has already been verified.',
        code: 'PAYMENT_ALREADY_VERIFIED',
      });
    }

    // Database Transaction: Verify Payment + Activate or Queue Subscription & Issue Receipt Digest
    const result = await prisma.$transaction((tx) =>
      activateVerifiedPaymentTx(tx, {
        payment,
        verifiedById: req.user.id,
        internalNotes: internalNotes || 'Verified and approved by administrator.',
      })
    );

    const auditAction = (isBranchAdmin || userBranchId) ? 'BRANCH_PAYMENT_VERIFIED' : 'PAYMENT_VERIFIED';
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      action: auditAction,
      entityType: 'PAYMENT',
      entityId: payment.paymentReference,
      branchId: userBranchId || payment.branchId || payment.student?.branchId || undefined,
      afterState: {
        status: 'VERIFIED',
        subscriptionId: result.subscription?.id || null,
        amount: payment.amount,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Payment ${payment.paymentReference} verified and subscription activated.`,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Reject payment submission with explanation
 */
async function rejectPayment(req, res, next) {
  try {
    const paymentId = parseInt(req.params.id, 10);
    if (isNaN(paymentId) || paymentId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID.' });
    }
    const { rejectionReason } = req.body || {};

    if (!rejectionReason) {
      return res.status(400).json({
        success: false,
        message: 'A rejection reason is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { student: true },
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment record not found.',
        code: 'PAYMENT_NOT_FOUND',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const isBranchAdmin = req.user.role === 'BRANCH_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId);
    if (!isSuperAdmin && userBranchId) {
      const paymentBranchId = payment.branchId || payment.student?.branchId;
      if (paymentBranchId && paymentBranchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You cannot reject payments belonging to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const rejectedPayment = await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: 'REJECTED',
          verifiedBy: req.user.id,
          verifiedAt: new Date(),
          rejectionReason,
        },
      });

      await releaseCouponOnRejection(tx, payment);

      await tx.notification.create({
        data: {
          userId: payment.student.userId,
          title: 'Payment Verification Rejected',
          message: `Your payment submission ${payment.paymentReference} was not approved: ${rejectionReason}`,
          type: 'WARNING',
          link: '/student/subscription',
        },
      });

      return rejectedPayment;
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'PAYMENT_REJECTED',
      entityType: 'PAYMENT',
      entityId: payment.paymentReference,
      afterState: { status: 'REJECTED', reason: rejectionReason },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Payment ${payment.paymentReference} has been rejected.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Create a new subscription plan with full details
 */
async function createSubscriptionPlan(req, res, next) {
  try {
    await ensureFullSchemaSync(prisma);
    await ensurePricingSchema();
    const {
      name,
      code,
      badge,
      description,
      price,
      durationDays,
      hasNotesAccess,
      maxExams,
      features,
      status,
      scope,
      branchId,
    } = req.body;

    const isBranchAdmin = req.user.role === 'BRANCH_ADMIN';
    const actorBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;
    if (isBranchAdmin && !actorBranchId) {
      return res.status(403).json({
        success: false,
        message: 'Branch Admin account is not linked to any branch.',
        code: 'NO_BRANCH_ASSIGNMENT',
      });
    }

    const effectiveScope = isBranchAdmin
      ? 'BRANCH'
      : String(scope || 'GLOBAL').toUpperCase() === 'BRANCH'
      ? 'BRANCH'
      : 'GLOBAL';
    const effectiveBranchId = isBranchAdmin
      ? actorBranchId
      : effectiveScope === 'BRANCH' && branchId && !isNaN(parseInt(branchId, 10))
      ? parseInt(branchId, 10)
      : null;

    if (effectiveScope === 'BRANCH' && !effectiveBranchId) {
      return res.status(400).json({
        success: false,
        message: 'Branch ID is required for branch-scoped subscription plans.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (!name || price === undefined || !durationDays) {
      return res.status(400).json({
        success: false,
        message: 'Plan name, price, and duration in days are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const sanitizedPrice = parseFloat(price);
    const sanitizedDuration = parseInt(durationDays, 10);
    const sanitizedMaxExams = maxExams !== undefined ? parseInt(maxExams, 10) : 100;

    if (isNaN(sanitizedPrice) || sanitizedPrice < 0 || isNaN(sanitizedDuration) || sanitizedDuration <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid non-negative price and positive duration in days are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const extPricing = parseExtendedPricing(req.body);
    if (extPricing.error) {
      return res.status(400).json({
        success: false,
        message: extPricing.error,
        code: 'VALIDATION_ERROR',
      });
    }

    // Generate clean unique code if not provided
    const planCode = (code && code.trim())
      ? code.trim().toUpperCase()
      : `PLAN-${name.trim().toUpperCase().replace(/[^A-Z0-9]/g, '-').slice(0, 15)}-${Date.now().toString().slice(-4)}`;

    // Check code uniqueness
    const existing = await prisma.subscriptionPlan.findUnique({
      where: { code: planCode },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: `A subscription plan with code '${planCode}' already exists.`,
        code: 'DUPLICATE_CODE',
      });
    }

    // Format features if provided as an array
    let formattedFeatures = features;
    if (Array.isArray(features)) {
      formattedFeatures = features.join('\n');
    }

    const newPlan = await prisma.subscriptionPlan.create({
      data: {
        name: name.trim(),
        code: planCode,
        badge: badge && badge.trim() ? badge.trim() : null,
        description: description ? description.trim() : null,
        scope: effectiveScope,
        branchId: effectiveBranchId,
        price: sanitizedPrice,
        ...extPricing.data,
        durationDays: sanitizedDuration,
        hasNotesAccess: hasNotesAccess !== undefined ? Boolean(hasNotesAccess) : true,
        maxExams: isNaN(sanitizedMaxExams) ? 100 : sanitizedMaxExams,
        features: formattedFeatures ? formattedFeatures.trim() : null,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
      include: {
        branch: { select: { id: true, name: true, branchCode: true } },
      },
    });

    await invalidateNamespace('branches').catch(() => {});

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'SUBSCRIPTION_PLAN_CREATED',
      entityType: 'SUBSCRIPTION_PLAN',
      entityId: String(newPlan.id),
      afterState: newPlan,
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Subscription plan '${newPlan.name}' created successfully.`,
      data: newPlan,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Update subscription plan details
 */
async function updateSubscriptionPlan(req, res, next) {
  try {
    await ensurePricingSchema();
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid plan ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id },
    });

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Subscription plan not found.',
        code: 'NOT_FOUND',
      });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      const actorBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;
      if (plan.scope !== 'BRANCH' || !actorBranchId || plan.branchId !== actorBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only modify subscription plans created for your own branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const {
      name,
      code,
      badge,
      description,
      price,
      durationDays,
      hasNotesAccess,
      maxExams,
      features,
      status,
    } = req.body;

    const dataToUpdate = {};
    if (name !== undefined) dataToUpdate.name = name.trim();
    if (badge !== undefined) dataToUpdate.badge = badge && badge.trim() ? badge.trim() : null;

    if (code !== undefined && code.trim() && code.trim() !== plan.code) {
      const codeTrimmed = code.trim().toUpperCase();
      const codeCheck = await prisma.subscriptionPlan.findUnique({
        where: { code: codeTrimmed },
      });
      if (codeCheck && codeCheck.id !== id) {
        return res.status(409).json({
          success: false,
          message: `Code '${codeTrimmed}' is already used by another plan.`,
          code: 'DUPLICATE_CODE',
        });
      }
      dataToUpdate.code = codeTrimmed;
    }

    if (description !== undefined) dataToUpdate.description = description ? description.trim() : null;
    
    if (price !== undefined) {
      const p = parseFloat(price);
      if (isNaN(p) || p < 0) {
        return res.status(400).json({
          success: false,
          message: 'Price must be a valid non-negative number.',
          code: 'VALIDATION_ERROR',
        });
      }
      dataToUpdate.price = p;
    }

    const extPricing = parseExtendedPricing(req.body, plan);
    if (extPricing.error) {
      return res.status(400).json({
        success: false,
        message: extPricing.error,
        code: 'VALIDATION_ERROR',
      });
    }
    Object.assign(dataToUpdate, extPricing.data);
    
    if (durationDays !== undefined) {
      const d = parseInt(durationDays, 10);
      if (!isNaN(d)) dataToUpdate.durationDays = d;
    }

    if (hasNotesAccess !== undefined) dataToUpdate.hasNotesAccess = Boolean(hasNotesAccess);
    
    if (maxExams !== undefined) {
      const m = parseInt(maxExams, 10);
      if (!isNaN(m)) dataToUpdate.maxExams = m;
    }

    if (features !== undefined) {
      dataToUpdate.features = Array.isArray(features) ? features.join('\n') : (features ? features.trim() : null);
    }

    if (status !== undefined) {
      dataToUpdate.status = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    }

    const updatedPlan = await prisma.subscriptionPlan.update({
      where: { id },
      data: dataToUpdate,
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'SUBSCRIPTION_PLAN_UPDATED',
      entityType: 'SUBSCRIPTION_PLAN',
      entityId: String(id),
      beforeState: plan,
      afterState: updatedPlan,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Subscription plan '${updatedPlan.name}' updated successfully.`,
      data: updatedPlan,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Delete or deactivate subscription plan
 */
async function deleteSubscriptionPlan(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid plan ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const plan = await prisma.subscriptionPlan.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            subscriptions: true,
            payments: true,
          },
        },
      },
    });

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: 'Subscription plan not found.',
        code: 'NOT_FOUND',
      });
    }

    if (req.user.role === 'BRANCH_ADMIN') {
      const actorBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;
      if (plan.scope !== 'BRANCH' || !actorBranchId || plan.branchId !== actorBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only delete subscription plans created for your own branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const forceDelete = req.query.force === 'true' && req.user && ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);

    // If student subscriptions or payments are linked and force is NOT set, soft-deactivate instead of deleting
    if ((plan._count.subscriptions > 0 || plan._count.payments > 0) && !forceDelete) {
      const deactivated = await prisma.subscriptionPlan.update({
        where: { id },
        data: { status: 'INACTIVE' },
      });

      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.email,
        actorRole: req.user.role,
        action: 'SUBSCRIPTION_PLAN_DEACTIVATED',
        entityType: 'SUBSCRIPTION_PLAN',
        entityId: String(id),
        afterState: deactivated,
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Plan '${plan.name}' has student records attached. It has been deactivated and hidden from public display.`,
        data: deactivated,
        actionTaken: 'DEACTIVATED',
      });
    }

    // If force delete is explicitly requested and records exist, clean up subscriptions and payments first
    if (forceDelete && (plan._count.subscriptions > 0 || plan._count.payments > 0)) {
      await prisma.$transaction([
        prisma.subscription.deleteMany({ where: { planId: id } }),
        prisma.payment.deleteMany({ where: { planId: id } }),
        prisma.subscriptionPlan.delete({ where: { id } }),
      ]);
    } else {
      // Otherwise permanently remove
      await prisma.subscriptionPlan.delete({
        where: { id },
      });
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'SUBSCRIPTION_PLAN_DELETED',
      entityType: 'SUBSCRIPTION_PLAN',
      entityId: String(id),
      beforeState: plan,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Subscription plan '${plan.name}' deleted successfully.`,
      data: { id },
      actionTaken: 'DELETED',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieve cryptographically signed official receipt for a verified payment.
 */
async function getPaymentReceipt(req, res, next) {
  try {
    const paymentId = parseInt(req.params.id, 10);
    if (isNaN(paymentId) || paymentId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid payment ID.' });
    }

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        plan: { select: { id: true, name: true, code: true, durationDays: true } },
        course: { select: { id: true, name: true, code: true } },
        coupon: { select: { id: true, code: true, discountType: true, discountValue: true } },
        student: {
          select: {
            id: true,
            studentId: true,
            fullName: true,
            mobile: true,
            branchId: true,
            branch: { select: { id: true, name: true, branchCode: true } },
            user: { select: { id: true, email: true } },
          },
        },
      },
    });

    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment record not found.' });
    }

    const isStudent = req.user.role === 'STUDENT';
    if (isStudent && (!req.student || req.student.id !== payment.studentId)) {
      return res.status(403).json({ success: false, message: 'Access denied to another student receipt.' });
    }
    if (!isStudent && req.user.role === 'BRANCH_ADMIN') {
      const bId = req.user.branchId || req.user.adminProfile?.branchId;
      const paymentBranchId = payment.branchId || payment.student?.branchId;
      if (bId && paymentBranchId && paymentBranchId !== bId) {
        return res.status(403).json({ success: false, message: 'Cross-branch receipt access denied.' });
      }
    }

    if (payment.status !== 'VERIFIED') {
      return res.status(400).json({
        success: false,
        message: 'Official signed receipt is generated only after payment verification.',
        code: 'PAYMENT_NOT_VERIFIED',
      });
    }

    const verificationDigest = computePaymentReceiptHash(payment);
    return res.status(200).json({
      success: true,
      message: 'Verified payment receipt generated.',
      data: {
        payment,
        verificationDigest,
        verificationCode: getShortReceiptCode(verificationDigest),
        verifiedAt: payment.verifiedAt,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Verify cryptographic integrity of a signed payment receipt.
 */
async function verifyReceiptIntegrity(req, res, next) {
  try {
    const { paymentReference, digest } = req.body || {};
    if (!paymentReference || !digest) {
      return res.status(400).json({
        success: false,
        message: 'paymentReference and digest are required.',
      });
    }

    const payment = await prisma.payment.findUnique({
      where: { paymentReference: String(paymentReference).trim() },
      include: {
        student: { select: { id: true, studentId: true, fullName: true } },
      },
    });

    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment reference not found.' });
    }

    const valid = verifyPaymentReceiptHash(payment, digest);
    return res.status(200).json({
      success: true,
      message: valid ? 'Receipt signature is authentic.' : 'Receipt signature mismatch or tampered data.',
      data: {
        valid,
        paymentReference: payment.paymentReference,
        status: payment.status,
        amount: payment.amount,
        studentId: payment.student?.studentId || null,
        verificationCode: valid ? getShortReceiptCode(digest) : null,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Automated Gateway / UPI Webhook Reconciliation Endpoint.
 * Requires HMAC-SHA256 signature matching PAYMENT_WEBHOOK_SECRET.
 */
async function handlePaymentWebhook(req, res, next) {
  try {
    const secret = env.payment?.webhookSecret;
    if (!secret) {
      return res.status(503).json({
        success: false,
        message: 'Automated payment webhook is not configured on this server (PAYMENT_WEBHOOK_SECRET unset).',
        code: 'WEBHOOK_SECRET_NOT_CONFIGURED',
      });
    }

    const signatureHeader =
      req.header('x-payment-signature') ||
      req.header('x-razorpay-signature') ||
      req.header('x-webhook-signature') ||
      '';
    const rawPayload = req.rawBody || JSON.stringify(req.body || {});

    if (!verifyWebhookHmac(rawPayload, signatureHeader, secret)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid webhook HMAC signature.',
        code: 'INVALID_WEBHOOK_SIGNATURE',
      });
    }

    const body = req.body || {};
    const provider = String(req.params.provider || body.provider || 'GATEWAY').toUpperCase();
    const paymentReference = body.paymentReference || body.payload?.payment?.entity?.notes?.paymentReference || '';
    const gatewayTxnId = body.transactionId || body.gatewayPaymentId || body.payload?.payment?.entity?.id || '';
    const paidAmount = body.amount !== undefined ? parseFloat(body.amount) : null;
    const eventStatus = String(body.status || body.event || 'CAPTURED').toUpperCase();

    if (!['CAPTURED', 'PAID', 'SUCCESS', 'VERIFIED', 'PAYMENT.CAPTURED'].includes(eventStatus)) {
      return res.status(200).json({
        success: true,
        message: `Webhook event '${eventStatus}' acknowledged without settlement.`,
        data: { ignored: true },
      });
    }

    let payment = null;
    if (paymentReference) {
      payment = await prisma.payment.findUnique({
        where: { paymentReference: String(paymentReference).trim() },
        include: { plan: true, course: true, coupon: true, student: { include: { user: true } } },
      });
    } else if (gatewayTxnId) {
      payment = await prisma.payment.findFirst({
        where: { transactionId: String(gatewayTxnId).trim().toUpperCase() },
        include: { plan: true, course: true, coupon: true, student: { include: { user: true } } },
      });
    }

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Matching payment submission not found for webhook reconciliation.',
        code: 'PAYMENT_NOT_FOUND',
      });
    }

    if (paidAmount !== null && Number.isFinite(paidAmount) && paidAmount + 0.01 < parseFloat(payment.amount || 0)) {
      return res.status(400).json({
        success: false,
        message: `Webhook amount ₹${paidAmount} is below expected payment ₹${payment.amount}.`,
        code: 'WEBHOOK_AMOUNT_MISMATCH',
      });
    }

    if (payment.status === 'VERIFIED') {
      const existingDigest = computePaymentReceiptHash(payment);
      return res.status(200).json({
        success: true,
        message: `Payment ${payment.paymentReference} was already verified.`,
        data: {
          alreadyVerified: true,
          paymentReference: payment.paymentReference,
          receiptDigest: existingDigest,
          verificationCode: getShortReceiptCode(existingDigest),
        },
      });
    }

    const result = await prisma.$transaction((tx) =>
      activateVerifiedPaymentTx(tx, {
        payment,
        verifiedById: null,
        internalNotes: `Auto-verified via ${provider} HMAC webhook${gatewayTxnId ? ` (${gatewayTxnId})` : ''}.`,
      })
    );

    await recordAudit({
      actorId: null,
      actorName: `Webhook (${provider})`,
      actorRole: 'SYSTEM',
      action: 'PAYMENT_WEBHOOK_VERIFIED',
      entityType: 'PAYMENT',
      entityId: payment.paymentReference,
      branchId: payment.branchId || payment.student?.branchId || undefined,
      afterState: {
        status: 'VERIFIED',
        provider,
        gatewayTxnId: gatewayTxnId || null,
        verificationCode: getShortReceiptCode(result.receiptDigest),
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Payment ${payment.paymentReference} reconciled automatically via ${provider} webhook.`,
      data: {
        verified: true,
        paymentReference: payment.paymentReference,
        receiptDigest: result.receiptDigest,
        verificationCode: getShortReceiptCode(result.receiptDigest),
        subscriptionId: result.subscription?.id || null,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Cancel an ACTIVE, QUEUED, or PENDING subscription
 * Students can cancel their own subscription; Admins/Branch Admins can cancel within authorized scope
 */
async function cancelSubscription(req, res, next) {
  try {
    const subId = parseInt(req.params.id, 10);
    if (!subId || isNaN(subId)) {
      return res.status(400).json({ success: false, message: 'Invalid subscription ID.' });
    }

    const sub = await prisma.subscription.findUnique({
      where: { id: subId },
      include: { plan: true, student: true },
    });

    if (!sub) {
      return res.status(404).json({ success: false, message: 'Subscription not found.' });
    }

    if (req.user.role === 'STUDENT') {
      if (!req.student || sub.studentId !== req.student.id) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
    } else if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId || sub.student?.branchId !== userBranchId) {
        return res.status(403).json({ success: false, message: 'Access denied.' });
      }
    }

    if (!['ACTIVE', 'QUEUED', 'PENDING'].includes(sub.status)) {
      return res.status(400).json({
        success: false,
        message: `Subscription is already ${sub.status}.`,
      });
    }

    await prisma.subscription.update({
      where: { id: sub.id },
      data: { status: 'CANCELLED' },
    });

    await syncStudentSubscriptions(prisma, sub.studentId);

    await recordAudit({
      actorId: req.user.id,
      actorName: req.student?.fullName || req.user.name || req.user.email,
      actorRole: req.user.role,
      branchId: sub.branchId || sub.student?.branchId || undefined,
      action: 'SUBSCRIPTION_CANCELLED',
      entityType: 'SUBSCRIPTION',
      entityId: String(sub.id),
      beforeState: { status: sub.status, planId: sub.planId },
      afterState: { status: 'CANCELLED' },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Subscription '${sub.plan?.name || ''}' cancelled successfully.`,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getSubscriptionPlans,
  createSubscriptionPlan,
  updateSubscriptionPlan,
  deleteSubscriptionPlan,
  submitPayment,
  getMyPayments,
  getMySubscription,
  getAllPayments,
  verifyPayment,
  rejectPayment,
  getPaymentReceipt,
  verifyReceiptIntegrity,
  handlePaymentWebhook,
  cancelSubscription,
};
