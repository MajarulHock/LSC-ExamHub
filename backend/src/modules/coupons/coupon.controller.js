// ============================================================
// LSC ExamHub - Course Discount Coupons Controller
// One auto-generated coupon per discount per course with remaining
// total quota (maxUses - usedCount) and per-user frequency limits.
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const {
  ensureCouponSchema,
  generateUniqueCouponCode,
  validateCouponForCourse,
} = require('./coupon.service');

/**
 * Create ONE auto-generated coupon for a selected course & discount rate
 * with configurable total uses (maxUses) and per-student frequency (maxUsesPerUser).
 * POST /api/v1/coupons
 */
async function createCoupons(req, res, next) {
  try {
    await ensureCouponSchema();

    const {
      courseId,
      totalUses,
      maxUses,
      quantity,
      maxUsesPerUser = 1,
      discountType = 'PERCENTAGE',
      discountValue,
      expiresAt,
      note,
    } = req.body || {};

    const parsedCourseId = parseInt(courseId, 10);
    if (!parsedCourseId || isNaN(parsedCourseId)) {
      return res.status(400).json({
        success: false,
        message: 'Please select a target course.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedMaxUses = parseInt(totalUses ?? maxUses ?? quantity ?? 1, 10);
    if (!parsedMaxUses || isNaN(parsedMaxUses) || parsedMaxUses < 1 || parsedMaxUses > 10000) {
      return res.status(400).json({
        success: false,
        message: 'Total coupon uses must be between 1 and 10,000.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedPerUserLimit = parseInt(maxUsesPerUser ?? 1, 10);
    if (!parsedPerUserLimit || isNaN(parsedPerUserLimit) || parsedPerUserLimit < 1 || parsedPerUserLimit > 100) {
      return res.status(400).json({
        success: false,
        message: 'Per-student frequency limit must be between 1 and 100.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (parsedPerUserLimit > parsedMaxUses) {
      return res.status(400).json({
        success: false,
        message: 'Per-student frequency limit cannot exceed total coupon uses.',
        code: 'VALIDATION_ERROR',
      });
    }

    const normalizedDiscountType = String(discountType || 'PERCENTAGE').trim().toUpperCase();
    if (!['PERCENTAGE', 'FIXED'].includes(normalizedDiscountType)) {
      return res.status(400).json({
        success: false,
        message: 'Discount type must be PERCENTAGE or FIXED.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedValue = Math.round((parseFloat(discountValue) || 0) * 100) / 100;
    if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Discount amount must be greater than 0.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (normalizedDiscountType === 'PERCENTAGE' && parsedValue > 100) {
      return res.status(400).json({
        success: false,
        message: 'Percentage discount cannot exceed 100%.',
        code: 'VALIDATION_ERROR',
      });
    }

    let parsedExpiry = null;
    if (expiresAt) {
      const dt = new Date(expiresAt);
      if (isNaN(dt.getTime())) {
        return res.status(400).json({
          success: false,
          message: 'Invalid expiry date provided.',
          code: 'VALIDATION_ERROR',
        });
      }
      dt.setHours(23, 59, 59, 999);
      parsedExpiry = dt;
    }

    const course = await prisma.course.findUnique({
      where: { id: parsedCourseId },
      include: { branch: { select: { id: true, name: true, branchCode: true } } },
    });

    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Selected course not found.',
        code: 'COURSE_NOT_FOUND',
      });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;

    let couponScope = 'GLOBAL';
    let targetBranchId = null;

    if (!isSuperOrGlobalAdmin) {
      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Branch Admin account is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      if (course.scope === 'GLOBAL' || !course.branchId || course.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Branch Admins can only create coupons for courses belonging to their own branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      couponScope = 'BRANCH';
      targetBranchId = userBranchId;
    } else if (course.scope === 'BRANCH' && course.branchId) {
      couponScope = 'BRANCH';
      targetBranchId = course.branchId;
    }

    // Keep one active/paused coupon per (course, branch, discountType, discountValue)
    const duplicate = await prisma.coupon.findFirst({
      where: {
        courseId: course.id,
        scope: couponScope,
        branchId: targetBranchId,
        discountType: normalizedDiscountType,
        discountValue: parsedValue,
        status: { in: ['ACTIVE', 'INACTIVE'] },
      },
    });

    if (duplicate) {
      const label = normalizedDiscountType === 'PERCENTAGE' ? `${parsedValue}%` : `₹${parsedValue}`;
      return res.status(409).json({
        success: false,
        message: `Coupon "${duplicate.code}" already exists for "${course.name}" with a ${label} discount (${Math.max(0, duplicate.maxUses - duplicate.usedCount)} remaining). Edit its quota or frequency instead of creating another coupon.`,
        code: 'DUPLICATE_COUPON',
        existingCoupon: duplicate,
      });
    }

    const code = await generateUniqueCouponCode(course.code);

    const createdCoupon = await prisma.coupon.create({
      data: {
        code,
        courseId: course.id,
        branchId: targetBranchId,
        scope: couponScope,
        discountType: normalizedDiscountType,
        discountValue: parsedValue,
        maxUses: parsedMaxUses,
        usedCount: 0,
        maxUsesPerUser: parsedPerUserLimit,
        status: 'ACTIVE',
        expiresAt: parsedExpiry,
        note: note ? String(note).trim().slice(0, 180) : null,
        createdById: req.user.id,
        createdByRole: req.user.role,
      },
      include: {
        course: { select: { id: true, name: true, code: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, scope: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      branchId: targetBranchId,
      action: couponScope === 'BRANCH' ? 'BRANCH_COUPON_CREATED' : 'COUPON_CREATED',
      entityType: 'COUPON',
      entityId: createdCoupon.code,
      afterState: {
        courseId: course.id,
        courseCode: course.code,
        maxUses: parsedMaxUses,
        maxUsesPerUser: parsedPerUserLimit,
        discountType: normalizedDiscountType,
        discountValue: parsedValue,
        scope: couponScope,
      },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Coupon "${createdCoupon.code}" created for "${course.name}" (${parsedMaxUses} uses, max ${parsedPerUserLimit} per student).`,
      data: createdCoupon,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update a coupon's total usage quota, per-user frequency, expiry, or note.
 * PATCH /api/v1/coupons/:id
 */
async function updateCoupon(req, res, next) {
  try {
    await ensureCouponSchema();

    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid coupon ID.' });
    }

    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Coupon not found.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;

    if (!isSuperOrGlobalAdmin) {
      if (!userBranchId || existing.branchId !== userBranchId || existing.scope !== 'BRANCH') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only update coupons belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    const { maxUses, totalUses, maxUsesPerUser, expiresAt, note, status } = req.body || {};
    const updateData = {};

    const nextMaxUses = maxUses !== undefined || totalUses !== undefined
      ? parseInt(maxUses ?? totalUses, 10)
      : existing.maxUses;

    if (isNaN(nextMaxUses) || nextMaxUses < 1 || nextMaxUses > 10000) {
      return res.status(400).json({ success: false, message: 'Total coupon uses must be between 1 and 10,000.' });
    }
    if (nextMaxUses < existing.usedCount) {
      return res.status(400).json({
        success: false,
        message: `Total uses cannot be less than already redeemed count (${existing.usedCount}).`,
      });
    }
    updateData.maxUses = nextMaxUses;

    const nextPerUser = maxUsesPerUser !== undefined
      ? parseInt(maxUsesPerUser, 10)
      : existing.maxUsesPerUser;
    if (isNaN(nextPerUser) || nextPerUser < 1 || nextPerUser > 100) {
      return res.status(400).json({ success: false, message: 'Per-student frequency limit must be between 1 and 100.' });
    }
    if (nextPerUser > nextMaxUses) {
      return res.status(400).json({ success: false, message: 'Per-student frequency cannot exceed total uses.' });
    }
    updateData.maxUsesPerUser = nextPerUser;

    if (expiresAt !== undefined) {
      if (!expiresAt) {
        updateData.expiresAt = null;
      } else {
        const dt = new Date(expiresAt);
        if (isNaN(dt.getTime())) {
          return res.status(400).json({ success: false, message: 'Invalid expiry date.' });
        }
        dt.setHours(23, 59, 59, 999);
        updateData.expiresAt = dt;
      }
    }

    if (note !== undefined) {
      updateData.note = note ? String(note).trim().slice(0, 180) : null;
    }

    const effectiveExpiry = updateData.expiresAt !== undefined ? updateData.expiresAt : existing.expiresAt;
    const isExpired = Boolean(effectiveExpiry && new Date(effectiveExpiry) < new Date());
    if (status && ['ACTIVE', 'INACTIVE'].includes(String(status).toUpperCase())) {
      const reqStatus = String(status).toUpperCase();
      updateData.status = isExpired ? 'EXPIRED' : (existing.usedCount >= nextMaxUses ? 'USED' : reqStatus);
    } else if (!isExpired) {
      if (existing.usedCount >= nextMaxUses) {
        updateData.status = 'USED';
      } else if (existing.status === 'USED' || existing.status === 'EXPIRED') {
        updateData.status = 'ACTIVE';
      }
    } else {
      updateData.status = 'EXPIRED';
    }

    const updated = await prisma.coupon.update({
      where: { id },
      data: updateData,
      include: {
        course: { select: { id: true, name: true, code: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, scope: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId,
      action: 'COUPON_UPDATED',
      entityType: 'COUPON',
      entityId: updated.code,
      afterState: {
        maxUses: updated.maxUses,
        usedCount: updated.usedCount,
        maxUsesPerUser: updated.maxUsesPerUser,
        status: updated.status,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Coupon "${updated.code}" updated successfully.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * List coupons + per-course quota summary + aggregate metrics.
 * GET /api/v1/coupons
 */
async function getCoupons(req, res, next) {
  try {
    await ensureCouponSchema();

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;

    if (!isSuperOrGlobalAdmin && !userBranchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Account is not assigned to any branch.',
        code: 'NO_BRANCH_ASSIGNMENT',
      });
    }

    await prisma.coupon.updateMany({
      where: {
        status: 'ACTIVE',
        expiresAt: { lt: new Date() },
      },
      data: { status: 'EXPIRED' },
    }).catch(() => {});

    const courseIdFilter = req.query.courseId ? parseInt(req.query.courseId, 10) : null;
    const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : '';
    const scopeFilter = req.query.scope ? String(req.query.scope).trim().toUpperCase() : '';
    const branchIdFilter = req.query.branchId ? parseInt(req.query.branchId, 10) : null;
    const search = req.query.search ? String(req.query.search).trim() : '';

    const where = {};

    if (!isSuperOrGlobalAdmin) {
      where.branchId = userBranchId;
      where.scope = 'BRANCH';
    } else {
      if (scopeFilter === 'GLOBAL' || scopeFilter === 'BRANCH') {
        where.scope = scopeFilter;
      }
      if (branchIdFilter && !isNaN(branchIdFilter)) {
        where.branchId = branchIdFilter;
      }
    }

    if (courseIdFilter && !isNaN(courseIdFilter)) {
      where.courseId = courseIdFilter;
    }

    if (['ACTIVE', 'USED', 'INACTIVE', 'EXPIRED'].includes(statusFilter)) {
      where.status = statusFilter;
    }

    if (search) {
      where.OR = [
        { code: { contains: search } },
        { note: { contains: search } },
        { course: { name: { contains: search } } },
        { course: { code: { contains: search } } },
      ];
    }

    const coupons = await prisma.coupon.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        course: {
          select: { id: true, name: true, code: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, scope: true, branchId: true },
        },
        branch: {
          select: { id: true, name: true, branchCode: true },
        },
        redeemedByStudent: {
          select: { id: true, fullName: true, studentId: true },
        },
        redemptions: {
          where: { status: 'APPLIED' },
          orderBy: { redeemedAt: 'desc' },
          take: 25,
          include: {
            student: { select: { id: true, fullName: true, studentId: true } },
            payment: { select: { paymentReference: true, status: true } },
          },
        },
      },
    });

    const summaryWhere = !isSuperOrGlobalAdmin ? { branchId: userBranchId, scope: 'BRANCH' } : {};
    const allScopedCoupons = search || statusFilter || courseIdFilter || scopeFilter || branchIdFilter
      ? await prisma.coupon.findMany({
          where: summaryWhere,
          include: {
            course: { select: { id: true, name: true, code: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, scope: true } },
            branch: { select: { id: true, name: true, branchCode: true } },
          },
        })
      : coupons;

    const courseSummary = allScopedCoupons.map((c) => {
      const remaining = Math.max(0, (c.maxUses || 0) - (c.usedCount || 0));
      return {
        id: c.id,
        code: c.code,
        courseId: c.courseId,
        course: c.course,
        scope: c.scope,
        branchId: c.branchId,
        branch: c.branch,
        discountType: c.discountType,
        discountValue: Number(c.discountValue),
        maxUses: c.maxUses,
        usedCount: c.usedCount,
        remainingUses: remaining,
        maxUsesPerUser: c.maxUsesPerUser || 1,
        status: c.status,
      };
    });

    const stats = allScopedCoupons.reduce(
      (acc, c) => {
        const rem = Math.max(0, (c.maxUses || 0) - (c.usedCount || 0));
        acc.totalCoupons += 1;
        acc.totalQuota += c.maxUses || 0;
        acc.totalUsed += c.usedCount || 0;
        acc.totalRemaining += c.status === 'ACTIVE' ? rem : 0;
        if (c.status === 'ACTIVE') acc.active += 1;
        return acc;
      },
      { totalCoupons: 0, active: 0, totalQuota: 0, totalUsed: 0, totalRemaining: 0 }
    );

    return res.status(200).json({
      success: true,
      message: 'Coupons retrieved successfully.',
      data: coupons,
      courseSummary,
      stats,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Preview & validate a coupon code for a specific course checkout.
 * POST /api/v1/coupons/validate
 */
async function validateCoupon(req, res, next) {
  try {
    const { code, courseId, studentId } = req.body || {};

    let targetStudentId = req.student?.id || null;
    let studentBranchId = req.student?.branchId || req.user?.branchId || null;

    if (studentId && ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(req.user.role)) {
      const targetStudent = await prisma.studentProfile.findUnique({
        where: { id: parseInt(studentId, 10) },
        select: { id: true, branchId: true },
      });
      if (!targetStudent) {
        return res.status(404).json({ success: false, message: 'Student not found.' });
      }
      if (req.user.role === 'BRANCH_ADMIN') {
        const adminBranchId = req.user.branchId || req.user.adminProfile?.branchId;
        if (!adminBranchId || targetStudent.branchId !== adminBranchId) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. You can only validate coupons for students in your own branch.',
          });
        }
      }
      targetStudentId = targetStudent.id;
      studentBranchId = targetStudent.branchId;
    }

    const result = await validateCouponForCourse({
      code,
      courseId,
      studentId: targetStudentId,
      studentBranchId,
    });

    return res.status(200).json({
      success: true,
      message: `Coupon "${result.coupon.code}" applied! You save ₹${result.discountAmount.toFixed(2)}.`,
      data: {
        couponId: result.coupon.id,
        code: result.coupon.code,
        courseId: result.coupon.courseId,
        courseName: result.coupon.course?.name,
        scope: result.coupon.scope,
        branchId: result.coupon.branchId,
        branchName: result.coupon.branch?.name || null,
        discountType: result.coupon.discountType,
        discountValue: Number(result.coupon.discountValue),
        originalPrice: result.originalPrice,
        discountAmount: result.discountAmount,
        finalAmount: result.finalAmount,
        maxUses: result.maxUses,
        usedCount: result.usedCount,
        remainingUses: result.remainingUses,
        maxUsesPerUser: result.maxUsesPerUser,
        studentUsedCount: result.studentUsedCount,
        studentRemainingUses: result.studentRemainingUses,
      },
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        code: error.code || 'COUPON_INVALID',
      });
    }
    next(error);
  }
}

/**
 * Toggle coupon status between ACTIVE and INACTIVE (if quota remains).
 * PATCH /api/v1/coupons/:id/status
 */
async function toggleCouponStatus(req, res, next) {
  try {
    await ensureCouponSchema();

    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid coupon ID.' });
    }

    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Coupon not found.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;

    if (!isSuperOrGlobalAdmin) {
      if (!userBranchId || existing.branchId !== userBranchId || existing.scope !== 'BRANCH') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only manage coupons belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    if (existing.status === 'USED' || existing.usedCount >= existing.maxUses) {
      return res.status(400).json({
        success: false,
        message: 'Exhausted coupons cannot be reactivated unless total uses quota is increased.',
        code: 'COUPON_EXHAUSTED',
      });
    }

    const requested = req.body?.status ? String(req.body.status).trim().toUpperCase() : null;
    const nextStatus = requested && ['ACTIVE', 'INACTIVE'].includes(requested)
      ? requested
      : (existing.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');

    if (nextStatus === 'ACTIVE' && existing.expiresAt && new Date(existing.expiresAt) < new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot activate an expired coupon.',
        code: 'COUPON_EXPIRED',
      });
    }

    const updated = await prisma.coupon.update({
      where: { id },
      data: { status: nextStatus },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId,
      action: 'COUPON_STATUS_UPDATED',
      entityType: 'COUPON',
      entityId: existing.code,
      afterState: { status: updated.status },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Coupon "${updated.code}" marked as ${updated.status}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a single coupon.
 * DELETE /api/v1/coupons/:id
 */
async function deleteCoupon(req, res, next) {
  try {
    await ensureCouponSchema();

    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid coupon ID.' });
    }

    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Coupon not found.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;

    if (!isSuperOrGlobalAdmin) {
      if (!userBranchId || existing.branchId !== userBranchId || existing.scope !== 'BRANCH') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only delete coupons belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.coupon.delete({ where: { id } });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      branchId: existing.branchId,
      action: 'COUPON_DELETED',
      entityType: 'COUPON',
      entityId: existing.code,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Coupon "${existing.code}" deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk delete selected coupons.
 * POST /api/v1/coupons/bulk-delete
 */
async function bulkDeleteCoupons(req, res, next) {
  try {
    await ensureCouponSchema();

    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = rawIds.map((v) => parseInt(v, 10)).filter((v) => Number.isInteger(v) && v > 0);
    if (ids.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one coupon to delete.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || null;

    if (!isSuperOrGlobalAdmin && !userBranchId) {
      return res.status(403).json({ success: false, message: 'No branch assigned to account.' });
    }

    const where = {
      id: { in: ids },
      ...(!isSuperOrGlobalAdmin ? { branchId: userBranchId, scope: 'BRANCH' } : {}),
    };

    const result = await prisma.coupon.deleteMany({ where });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      branchId: !isSuperOrGlobalAdmin ? userBranchId : null,
      action: 'COUPONS_BULK_DELETED',
      entityType: 'COUPON',
      entityId: `${result.count} deleted`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Deleted ${result.count} coupon(s) successfully.`,
      data: { deletedCount: result.count },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createCoupons,
  updateCoupon,
  getCoupons,
  validateCoupon,
  toggleCouponStatus,
  deleteCoupon,
  bulkDeleteCoupons,
};
