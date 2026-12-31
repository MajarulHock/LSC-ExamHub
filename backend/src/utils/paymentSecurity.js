// ============================================================
// LSC ExamHub - Payment Integrity, Duplicate UTR Guard & Webhooks
// Provides anti-fraud duplicate UTR rejection, tamper-evident
// HMAC-SHA256 payment receipts, and gateway webhook settlement.
// ============================================================

const crypto = require('crypto');
const env = require('../config/env');
const { syncStudentSubscriptions } = require('../modules/subscriptions/subscription.service');

const EXEMPT_TXN_MARKERS = new Set(['FREE', 'CASH', 'WAIVED', 'ADMIN', 'NONE', 'N/A', 'NA']);
const txnIdLocks = new Map();

function normalizeTransactionId(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

/**
 * Serialize concurrent submissions sharing the exact same normalized UTR so
 * parallel duplicate requests cannot both pass uniqueness checks before DB commit.
 */
async function withTransactionIdLock(transactionId, workerFn) {
  const normalized = normalizeTransactionId(transactionId);
  if (!normalized || normalized.length < 4 || EXEMPT_TXN_MARKERS.has(normalized)) {
    return workerFn(normalized || null);
  }

  const prev = txnIdLocks.get(normalized) || Promise.resolve();
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  txnIdLocks.set(normalized, gate);

  try {
    await prev;
    return await workerFn(normalized);
  } finally {
    release();
    if (txnIdLocks.get(normalized) === gate) {
      txnIdLocks.delete(normalized);
    }
  }
}

/**
 * Prevents UTR / Transaction Reference ID reuse across non-rejected payments.
 */
async function assertUniqueTransactionId(txOrPrisma, transactionId, { excludePaymentId = null } = {}) {
  const normalized = normalizeTransactionId(transactionId);
  if (!normalized || normalized.length < 4 || EXEMPT_TXN_MARKERS.has(normalized)) {
    return normalized || null;
  }

  const existing = await txOrPrisma.payment.findFirst({
    where: {
      transactionId: normalized,
      status: { not: 'REJECTED' },
      ...(excludePaymentId ? { id: { not: excludePaymentId } } : {}),
    },
    select: { id: true, paymentReference: true, status: true },
  });

  if (existing) {
    const err = new Error(
      `Duplicate UTR / Transaction Reference "${normalized}" has already been submitted (${existing.paymentReference}).`
    );
    err.status = 409;
    err.statusCode = 409;
    err.code = 'DUPLICATE_TRANSACTION_ID';
    throw err;
  }

  return normalized;
}

/**
 * Builds canonical payload string & HMAC-SHA256 receipt signature.
 */
function buildReceiptCanonical(payment) {
  const amt = Number(payment.amount || 0).toFixed(2);
  const vAt = payment.verifiedAt ? new Date(payment.verifiedAt).toISOString() : '';
  return [
    String(payment.id || ''),
    String(payment.paymentReference || ''),
    String(payment.studentId || ''),
    amt,
    normalizeTransactionId(payment.transactionId || 'DIRECT'),
    String(payment.status || ''),
    vAt,
  ].join('|');
}

function getReceiptSigningKey() {
  return `${env.jwt.refreshSecret}::receipt_hmac_v1`;
}

function computePaymentReceiptHash(payment) {
  const canonical = buildReceiptCanonical(payment);
  return crypto
    .createHmac('sha256', getReceiptSigningKey())
    .update(canonical)
    .digest('hex');
}

function getShortReceiptCode(fullDigest) {
  return `LSC-VRF-${String(fullDigest || '').slice(0, 12).toUpperCase()}`;
}

function verifyPaymentReceiptHash(payment, providedDigest) {
  if (!payment || !providedDigest || payment.status !== 'VERIFIED') return false;
  const expected = computePaymentReceiptHash(payment);
  const provided = String(providedDigest).trim().toLowerCase();
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies payment gateway webhook HMAC-SHA256 signature (supports raw hex or sha256=<hex>).
 */
function verifyWebhookHmac(rawBodyBufferOrString, signatureHeader, secret) {
  if (!secret || !signatureHeader) return false;
  const rawProvided = String(signatureHeader).trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(rawProvided)) return false;

  const expected = crypto
    .createHmac('sha256', String(secret))
    .update(Buffer.isBuffer(rawBodyBufferOrString) ? rawBodyBufferOrString : String(rawBodyBufferOrString || ''))
    .digest('hex');

  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(rawProvided, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Shared atomic payment verification transaction used by both Admin review & Gateway Webhooks.
 */
async function activateVerifiedPaymentTx(tx, { payment, verifiedById = null, internalNotes }) {
  const updatedPayment = await tx.payment.update({
    where: { id: payment.id },
    data: {
      status: 'VERIFIED',
      verifiedBy: verifiedById,
      verifiedAt: new Date(),
      internalNotes: internalNotes || 'Verified and approved.',
    },
  });

  let subscription = null;
  let isQueued = false;

  if (payment.planId && payment.plan) {
    await syncStudentSubscriptions(tx, payment.studentId);
    const now = new Date();
    const latestOngoing = await tx.subscription.findFirst({
      where: {
        studentId: payment.studentId,
        status: { in: ['ACTIVE', 'QUEUED'] },
        endDate: { gt: now },
      },
      orderBy: { endDate: 'desc' },
    });

    isQueued = Boolean(latestOngoing);
    const startDate = isQueued ? new Date(latestOngoing.endDate) : now;
    const durationDays = Math.max(1, Number(payment.plan.durationDays) || 30);
    const endDate = new Date(startDate.getTime() + durationDays * 24 * 60 * 60 * 1000);
    const targetSubStatus = isQueued ? 'QUEUED' : 'ACTIVE';

    const existingSub = await tx.subscription.findFirst({
      where: {
        studentId: payment.studentId,
        OR: [{ paymentId: payment.id }, { status: 'PENDING' }],
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existingSub) {
      subscription = await tx.subscription.update({
        where: { id: existingSub.id },
        data: {
          planId: payment.planId,
          startDate,
          endDate,
          status: targetSubStatus,
          paymentId: payment.id,
          activatedBy: verifiedById,
          activatedAt: isQueued ? null : now,
        },
        include: { plan: true },
      });
    } else {
      subscription = await tx.subscription.create({
        data: {
          studentId: payment.studentId,
          branchId: payment.branchId || payment.student?.branchId || null,
          planId: payment.planId,
          startDate,
          endDate,
          status: targetSubStatus,
          paymentId: payment.id,
          activatedBy: verifiedById,
          activatedAt: isQueued ? null : now,
        },
        include: { plan: true },
      });
    }

    if (payment.student?.userId) {
      const planName = payment.plan.name || 'Subscription Plan';
      await tx.notification.create({
        data: {
          userId: payment.student.userId,
          title: isQueued
            ? 'Renewal Subscription Queued Successfully'
            : 'Subscription & Examination Privileges Activated!',
          message: isQueued
            ? `Your payment of ₹${payment.amount} has been verified. Plan '${planName}' is queued and will activate automatically on ${startDate.toLocaleDateString()} until ${endDate.toLocaleDateString()} right after your current subscription ends.`
            : `Your payment of ₹${payment.amount} has been verified. Plan '${planName}' is now active until ${endDate.toLocaleDateString()}. Online examinations are now unlocked!`,
          type: 'SUCCESS',
          link: '/student/exams',
        },
      });
    }
  }

  let courseEnrollment = null;
  if (payment.courseId) {
    courseEnrollment = await tx.studentEnrollment.upsert({
      where: {
        studentId_courseId: {
          studentId: payment.studentId,
          courseId: payment.courseId,
        },
      },
      update: { status: 'ACTIVE' },
      create: {
        studentId: payment.studentId,
        courseId: payment.courseId,
        status: 'ACTIVE',
      },
    });

    if (!payment.student?.courseId) {
      await tx.studentProfile.update({
        where: { id: payment.studentId },
        data: { courseId: payment.courseId },
      });
    }
  }

  if (!payment.planId && payment.student?.userId) {
    await tx.notification.create({
      data: {
        userId: payment.student.userId,
        title: payment.courseId ? 'Course Purchase Verified!' : 'Payment Verified!',
        message: payment.courseId
          ? `Your payment (${payment.paymentReference}) of ₹${payment.amount} for "${payment.course?.name || 'Course'}" has been verified. Study materials are now unlocked!`
          : `Your payment (${payment.paymentReference}) of ₹${payment.amount} has been verified successfully.`,
        type: 'SUCCESS',
        link: '/student/courses',
      },
    });
  }

  await tx.studentProfile.update({
    where: { id: payment.studentId },
    data: { approvalStatus: 'ACTIVE' },
  });

  if (payment.student?.userId) {
    await tx.user.update({
      where: { id: payment.student.userId },
      data: { status: 'ACTIVE' },
    });
  }

  return {
    updatedPayment,
    subscription,
    courseEnrollment,
    receiptDigest: computePaymentReceiptHash(updatedPayment),
  };
}

module.exports = {
  normalizeTransactionId,
  withTransactionIdLock,
  assertUniqueTransactionId,
  computePaymentReceiptHash,
  getShortReceiptCode,
  verifyPaymentReceiptHash,
  verifyWebhookHmac,
  activateVerifiedPaymentTx,
};
