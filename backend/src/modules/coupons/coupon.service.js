// ============================================================
// LSC ExamHub - Course Coupon Service & Atomic Redemption Helpers
// Supports single-code total usage quotas (auto-decrementing) and
// configurable per-user frequency limits via CouponRedemption ledger.
// ============================================================

const crypto = require('crypto');
const prisma = require('../../config/database');

const SAFE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let schemaReadyPromise = null;

/**
 * Ensure coupons, coupon_redemptions, and payment coupon columns exist on any MySQL DB.
 */
async function ensureCouponSchema() {
  if (schemaReadyPromise) return schemaReadyPromise;

  schemaReadyPromise = (async () => {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`coupons\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`code\` VARCHAR(191) NOT NULL,
        \`batchGroupCode\` VARCHAR(191) NULL,
        \`courseId\` INT NOT NULL,
        \`branchId\` INT NULL,
        \`scope\` ENUM('GLOBAL', 'BRANCH') NOT NULL DEFAULT 'GLOBAL',
        \`discountType\` ENUM('PERCENTAGE', 'FIXED') NOT NULL DEFAULT 'PERCENTAGE',
        \`discountValue\` DECIMAL(10, 2) NOT NULL,
        \`maxUses\` INT NOT NULL DEFAULT 1,
        \`usedCount\` INT NOT NULL DEFAULT 0,
        \`maxUsesPerUser\` INT NOT NULL DEFAULT 1,
        \`status\` ENUM('ACTIVE', 'USED', 'INACTIVE', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
        \`expiresAt\` DATETIME(3) NULL,
        \`note\` VARCHAR(191) NULL,
        \`createdById\` INT NULL,
        \`createdByRole\` VARCHAR(191) NULL,
        \`redeemedByStudentId\` INT NULL,
        \`redeemedAt\` DATETIME(3) NULL,
        \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        UNIQUE INDEX \`coupons_code_key\`(\`code\`),
        INDEX \`coupons_courseId_status_idx\`(\`courseId\`, \`status\`),
        INDEX \`coupons_branchId_status_idx\`(\`branchId\`, \`status\`),
        INDEX \`coupons_batchGroupCode_idx\`(\`batchGroupCode\`),
        CONSTRAINT \`coupons_courseId_fkey\` FOREIGN KEY (\`courseId\`) REFERENCES \`courses\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`coupons_branchId_fkey\` FOREIGN KEY (\`branchId\`) REFERENCES \`branches\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT \`coupons_createdById_fkey\` FOREIGN KEY (\`createdById\`) REFERENCES \`users\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE,
        CONSTRAINT \`coupons_redeemedByStudentId_fkey\` FOREIGN KEY (\`redeemedByStudentId\`) REFERENCES \`student_profiles\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);

    const couponCols = await prisma.$queryRawUnsafe(`
      SELECT COLUMN_NAME
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'coupons'
        AND COLUMN_NAME = 'maxUsesPerUser'
    `);
    if (!couponCols || couponCols.length === 0) {
      await prisma.$executeRawUnsafe(`ALTER TABLE \`coupons\` ADD COLUMN \`maxUsesPerUser\` INT NOT NULL DEFAULT 1`);
    }

    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS \`coupon_redemptions\` (
        \`id\` INT NOT NULL AUTO_INCREMENT,
        \`couponId\` INT NOT NULL,
        \`studentId\` INT NOT NULL,
        \`courseId\` INT NOT NULL,
        \`paymentId\` INT NULL,
        \`discountApplied\` DECIMAL(10, 2) NOT NULL,
        \`finalPaidAmount\` DECIMAL(10, 2) NOT NULL,
        \`status\` VARCHAR(191) NOT NULL DEFAULT 'APPLIED',
        \`redeemedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (\`id\`),
        INDEX \`coupon_redemptions_couponId_studentId_status_idx\`(\`couponId\`, \`studentId\`, \`status\`),
        INDEX \`coupon_redemptions_paymentId_idx\`(\`paymentId\`),
        CONSTRAINT \`coupon_redemptions_couponId_fkey\` FOREIGN KEY (\`couponId\`) REFERENCES \`coupons\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`coupon_redemptions_studentId_fkey\` FOREIGN KEY (\`studentId\`) REFERENCES \`student_profiles\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE,
        CONSTRAINT \`coupon_redemptions_paymentId_fkey\` FOREIGN KEY (\`paymentId\`) REFERENCES \`payments\`(\`id\`) ON DELETE SET NULL ON UPDATE CASCADE
      ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
    `);

    const existingCols = await prisma.$queryRawUnsafe(`
      SELECT COLUMN_NAME
      FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'payments'
        AND COLUMN_NAME IN ('courseId', 'couponId', 'couponCode', 'originalAmount', 'discountAmount')
    `);
    const colSet = new Set((existingCols || []).map((r) => r.COLUMN_NAME));

    if (!colSet.has('courseId')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE \`payments\` ADD COLUMN \`courseId\` INT NULL`);
    }
    if (!colSet.has('couponId')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE \`payments\` ADD COLUMN \`couponId\` INT NULL`);
    }
    if (!colSet.has('couponCode')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE \`payments\` ADD COLUMN \`couponCode\` VARCHAR(191) NULL`);
    }
    if (!colSet.has('originalAmount')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE \`payments\` ADD COLUMN \`originalAmount\` DECIMAL(10, 2) NULL`);
    }
    if (!colSet.has('discountAmount')) {
      await prisma.$executeRawUnsafe(`ALTER TABLE \`payments\` ADD COLUMN \`discountAmount\` DECIMAL(10, 2) NULL`);
    }
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}

function randomToken(length = 6) {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += SAFE_ALPHABET[bytes[i] % SAFE_ALPHABET.length];
  }
  return out;
}

function sanitizeCoursePrefix(courseCode) {
  const cleaned = String(courseCode || 'CRS')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return (cleaned || 'CRS').slice(0, 6);
}

/**
 * Generate a unique auto-generated coupon code prefixed with CPN-<COURSE>-<RANDOM>.
 */
async function generateUniqueCouponCode(courseCode, db = prisma) {
  const prefix = sanitizeCoursePrefix(courseCode);
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const candidate = `CPN-${prefix}-${randomToken(6)}`;
    const existing = await db.coupon.findUnique({
      where: { code: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }
  return `CPN-${prefix}-${randomToken(8)}`;
}

function calculateCouponDiscount({ originalPrice, discountType, discountValue }) {
  const base = Math.max(0, Math.round((Number(originalPrice) || 0) * 100) / 100);
  const val = Math.max(0, Number(discountValue) || 0);
  let discountAmount = 0;

  if (discountType === 'PERCENTAGE') {
    const pct = Math.min(100, val);
    discountAmount = Math.round(((base * pct) / 100) * 100) / 100;
  } else {
    discountAmount = Math.min(base, Math.round(val * 100) / 100);
  }

  const finalAmount = Math.max(0, Math.round((base - discountAmount) * 100) / 100);
  return {
    originalPrice: base,
    discountAmount,
    finalAmount,
  };
}

function createCouponError(message, status = 400, code = 'COUPON_INVALID') {
  const err = new Error(message);
  err.status = status;
  err.statusCode = status;
  err.code = code;
  return err;
}

/**
 * Validate a coupon code against target course, branch ownership, total remaining uses,
 * and per-user frequency limit.
 */
async function validateCouponForCourse({ code, courseId, studentId = null, studentBranchId = null, tx = prisma }) {
  await ensureCouponSchema();

  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) {
    throw createCouponError('Please enter a coupon code.', 400, 'COUPON_REQUIRED');
  }

  const parsedCourseId = parseInt(courseId, 10);
  if (!parsedCourseId || isNaN(parsedCourseId)) {
    throw createCouponError('A valid target course is required.', 400, 'COURSE_REQUIRED');
  }

  const coupon = await tx.coupon.findUnique({
    where: { code: normalizedCode },
    include: {
      course: {
        select: { id: true, name: true, code: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, status: true, scope: true, branchId: true },
      },
      branch: {
        select: { id: true, name: true, branchCode: true },
      },
    },
  });

  if (!coupon) {
    throw createCouponError('Coupon code not found. Please verify the code and try again.', 404, 'COUPON_NOT_FOUND');
  }

  if (coupon.status === 'INACTIVE') {
    throw createCouponError('This coupon has been paused by an administrator.', 400, 'COUPON_INACTIVE');
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
    await tx.coupon.update({
      where: { id: coupon.id },
      data: { status: 'EXPIRED' },
    }).catch(() => {});
    throw createCouponError('This coupon code has expired.', 400, 'COUPON_EXPIRED');
  }

  if (coupon.status === 'EXPIRED') {
    throw createCouponError('This coupon code has expired.', 400, 'COUPON_EXPIRED');
  }

  const remainingUses = Math.max(0, coupon.maxUses - coupon.usedCount);
  if (coupon.status === 'USED' || remainingUses <= 0) {
    throw createCouponError('This coupon code has reached its total usage limit (0 remaining).', 400, 'COUPON_EXHAUSTED');
  }

  if (!coupon.course || coupon.course.status !== 'ACTIVE') {
    throw createCouponError('The course linked to this coupon is currently unavailable.', 400, 'COURSE_UNAVAILABLE');
  }

  // Strictly enforce selected course only
  if (coupon.courseId !== parsedCourseId) {
    throw createCouponError(
      `This coupon is only applicable for "${coupon.course.name}" (${coupon.course.code}).`,
      400,
      'COUPON_COURSE_MISMATCH'
    );
  }

  // Enforce branch scope: Branch Admin coupons work for their branch students & branch course only
  const normalizedBranchId = studentBranchId ? parseInt(studentBranchId, 10) : null;
  if (coupon.scope === 'BRANCH' || coupon.branchId !== null) {
    if (!normalizedBranchId || normalizedBranchId !== coupon.branchId) {
      throw createCouponError(
        `This coupon is restricted to ${coupon.branch?.name || 'its issuing branch'} students only.`,
        403,
        'COUPON_BRANCH_MISMATCH'
      );
    }
  }

  if (coupon.course.scope === 'BRANCH' && coupon.course.branchId) {
    if (!normalizedBranchId || normalizedBranchId !== coupon.course.branchId) {
      throw createCouponError(
        'This course and coupon are restricted to the assigned institution branch.',
        403,
        'COURSE_BRANCH_MISMATCH'
      );
    }
  }

  // Check per-student usage frequency limit
  const maxUsesPerUser = Math.max(1, coupon.maxUsesPerUser || 1);
  let studentUsedCount = 0;
  if (studentId) {
    studentUsedCount = await tx.couponRedemption.count({
      where: {
        couponId: coupon.id,
        studentId: parseInt(studentId, 10),
        status: 'APPLIED',
      },
    });
    if (studentUsedCount >= maxUsesPerUser) {
      throw createCouponError(
        `You have already used this coupon ${studentUsedCount} of ${maxUsesPerUser} allowed time${maxUsesPerUser === 1 ? '' : 's'} per student.`,
        400,
        'COUPON_USER_LIMIT_REACHED'
      );
    }
  }

  const pricing = calculateCouponDiscount({
    originalPrice: coupon.course.price,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
  });

  return {
    coupon,
    ...pricing,
    maxUses: coupon.maxUses,
    usedCount: coupon.usedCount,
    remainingUses,
    maxUsesPerUser,
    studentUsedCount,
    studentRemainingUses: Math.max(0, maxUsesPerUser - studentUsedCount),
  };
}

/**
 * Atomically decrement coupon remaining quota, check per-user frequency, and log redemption.
 */
async function redeemCouponAtomic(tx, {
  coupon,
  studentId,
  courseId = null,
  paymentId = null,
  discountApplied = 0,
  finalPaidAmount = 0,
}) {
  const parsedStudentId = parseInt(studentId, 10);

  // Acquire exclusive MySQL InnoDB row lock on the coupon row so concurrent
  // buyers consume remaining quota cleanly without spurious CAS conflicts or overselling.
  const lockedRows = await tx.$queryRawUnsafe(
    'SELECT id, courseId, maxUses, usedCount, maxUsesPerUser, status, expiresAt FROM coupons WHERE id = ? FOR UPDATE',
    coupon.id
  );
  const freshCoupon = Array.isArray(lockedRows) ? lockedRows[0] : null;

  if (!freshCoupon || freshCoupon.status !== 'ACTIVE') {
    throw createCouponError('This coupon has reached its total usage limit or is inactive.', 409, 'COUPON_EXHAUSTED');
  }

  if (freshCoupon.expiresAt && new Date(freshCoupon.expiresAt) < new Date()) {
    throw createCouponError('This coupon code has expired.', 400, 'COUPON_EXPIRED');
  }

  const maxUses = Number(freshCoupon.maxUses) || 1;
  const currentUsedCount = Number(freshCoupon.usedCount) || 0;
  if (currentUsedCount >= maxUses) {
    throw createCouponError('This coupon has reached its total usage limit.', 409, 'COUPON_EXHAUSTED');
  }

  const maxUsesPerUser = Math.max(1, Number(freshCoupon.maxUsesPerUser) || 1);
  const studentUsed = await tx.couponRedemption.count({
    where: {
      couponId: freshCoupon.id,
      studentId: parsedStudentId,
      status: 'APPLIED',
    },
  });

  if (studentUsed >= maxUsesPerUser) {
    throw createCouponError(
      `You have reached the per-student usage limit (${maxUsesPerUser}) for this coupon.`,
      400,
      'COUPON_USER_LIMIT_REACHED'
    );
  }

  const nextUsedCount = currentUsedCount + 1;
  const nextStatus = nextUsedCount >= maxUses ? 'USED' : 'ACTIVE';

  await tx.coupon.update({
    where: { id: freshCoupon.id },
    data: {
      usedCount: nextUsedCount,
      status: nextStatus,
      redeemedByStudentId: parsedStudentId || null,
      redeemedAt: new Date(),
    },
  });

  const redemption = await tx.couponRedemption.create({
    data: {
      couponId: freshCoupon.id,
      studentId: parsedStudentId,
      courseId: courseId || freshCoupon.courseId,
      paymentId: paymentId || null,
      discountApplied: Math.max(0, Number(discountApplied) || 0),
      finalPaidAmount: Math.max(0, Number(finalPaidAmount) || 0),
      status: 'APPLIED',
    },
  });

  return {
    nextUsedCount,
    remainingUses: Math.max(0, maxUses - nextUsedCount),
    nextStatus,
    redemption,
  };
}

/**
 * Restore coupon quota and release student's per-user usage count if a pending payment is rejected.
 */
async function releaseCouponOnRejection(tx, payment) {
  if (!payment?.couponId) return;
  const coupon = await tx.coupon.findUnique({ where: { id: payment.couponId } });
  if (!coupon) return;

  const releasedResult = await tx.couponRedemption.updateMany({
    where: {
      paymentId: payment.id,
      couponId: coupon.id,
      status: 'APPLIED',
    },
    data: { status: 'RELEASED' },
  });

  const releaseQty = releasedResult.count > 0 ? releasedResult.count : 1;
  const decremented = Math.max(0, coupon.usedCount - releaseQty);
  const isExpired = Boolean(coupon.expiresAt && new Date(coupon.expiresAt) < new Date());
  const nextStatus = coupon.status === 'INACTIVE'
    ? 'INACTIVE'
    : (isExpired ? 'EXPIRED' : (decremented < coupon.maxUses ? 'ACTIVE' : coupon.status));

  await tx.coupon.update({
    where: { id: coupon.id },
    data: {
      usedCount: decremented,
      status: nextStatus,
      ...(decremented === 0 ? { redeemedByStudentId: null, redeemedAt: null } : {}),
    },
  });
}

module.exports = {
  ensureCouponSchema,
  generateUniqueCouponCode,
  calculateCouponDiscount,
  validateCouponForCourse,
  redeemCouponAtomic,
  releaseCouponOnRejection,
};
