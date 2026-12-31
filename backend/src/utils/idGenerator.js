// ============================================================
// LSC ExamHub - Authoritative Concurrency-Safe ID Generator
// Serializes prefix allocation per process and tracks monotonic tails
// to prevent parallel P2002 collisions across bursts & transactions.
// ============================================================

const prisma = require('../config/database');

const prefixLocks = new Map();
const issuedTailByPrefix = new Map();

/**
 * Serialize sequential ID allocation per prefix and remember the latest
 * in-memory tail so simultaneous async requests never draw duplicate IDs.
 */
async function allocateNextSerial({
  lockKey,
  prefix,
  padWidth,
  getDbMaxSerial,
  existsInDb,
}) {
  const previousLock = prefixLocks.get(lockKey) || Promise.resolve();
  let releaseLock;
  const currentGate = new Promise((resolve) => {
    releaseLock = resolve;
  });
  prefixLocks.set(lockKey, currentGate);

  try {
    await previousLock;

    const dbMax = await getDbMaxSerial();
    const memTail = issuedTailByPrefix.get(lockKey) || 0;
    let nextSerial = Math.max(dbMax, memTail) + 1;
    let candidate = `${prefix}${String(nextSerial).padStart(padWidth, '0')}`;

    while (await existsInDb(candidate)) {
      nextSerial++;
      candidate = `${prefix}${String(nextSerial).padStart(padWidth, '0')}`;
    }

    issuedTailByPrefix.set(lockKey, nextSerial);
    return candidate;
  } finally {
    releaseLock();
  }
}

function parseTailSerial(value, prefix) {
  if (!value || typeof value !== 'string') return 0;
  const rawPart = value.startsWith(prefix) ? value.slice(prefix.length) : value.split('-').pop();
  const num = parseInt(rawPart, 10);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

/**
 * Generate a sequential, unique Student ID
 * Format: LSC + YEAR + - + 6-digit zero padded number (e.g. LSC2026-000125)
 */
async function generateStudentId(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `LSC${year}-`;

  return allocateNextSerial({
    lockKey: `student:${prefix}`,
    prefix,
    padWidth: 6,
    getDbMaxSerial: async () => {
      const profiles = await tx.studentProfile.findMany({
        where: { studentId: { startsWith: prefix } },
        select: { studentId: true },
        orderBy: { id: 'desc' },
        take: 50,
      });
      let maxSerial = 0;
      for (const p of profiles) {
        const n = parseTailSerial(p.studentId, prefix);
        if (n > maxSerial) maxSerial = n;
      }
      return maxSerial;
    },
    existsInDb: (candidate) =>
      tx.studentProfile.findUnique({ where: { studentId: candidate }, select: { id: true } }),
  });
}

/**
 * Generate a sequential Payment Reference
 * Format: PAY-YEAR-5-digit serial (e.g. PAY-2026-00101)
 */
async function generatePaymentReference(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `PAY-${year}-`;

  return allocateNextSerial({
    lockKey: `payment:${prefix}`,
    prefix,
    padWidth: 5,
    getDbMaxSerial: async () => {
      const payments = await tx.payment.findMany({
        where: { paymentReference: { startsWith: prefix } },
        select: { paymentReference: true },
        orderBy: { id: 'desc' },
        take: 50,
      });
      let maxSerial = 0;
      for (const p of payments) {
        const n = parseTailSerial(p.paymentReference, prefix);
        if (n > maxSerial) maxSerial = n;
      }
      return maxSerial;
    },
    existsInDb: (candidate) =>
      tx.payment.findUnique({ where: { paymentReference: candidate }, select: { id: true } }),
  });
}

/**
 * Generate a unique OMR Sheet Barcode Code
 * Format: OMR-YEAR-6-digit serial
 */
async function generateOMRSheetCode(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `OMR-${year}-`;

  return allocateNextSerial({
    lockKey: `omr:${prefix}`,
    prefix,
    padWidth: 6,
    getDbMaxSerial: async () => {
      const sheets = await tx.oMRSheet.findMany({
        where: { sheetCode: { startsWith: prefix } },
        select: { sheetCode: true },
        orderBy: { id: 'desc' },
        take: 50,
      });
      let maxSerial = 0;
      for (const s of sheets) {
        const n = parseTailSerial(s.sheetCode, prefix);
        if (n > maxSerial) maxSerial = n;
      }
      return maxSerial;
    },
    existsInDb: (candidate) =>
      tx.oMRSheet.findUnique({ where: { sheetCode: candidate }, select: { id: true } }),
  });
}

/**
 * Generate a sequential Temporary Subscription ID
 * Format: SUB-TEMP-YEAR-6-digit serial (e.g. SUB-TEMP-2026-000012)
 */
async function generateTempSubscriptionId(seq) {
  const year = new Date().getFullYear();
  const prefix = `SUB-TEMP-${year}-`;

  if (seq) {
    return `${prefix}${String(seq).padStart(6, '0')}`;
  }

  return allocateNextSerial({
    lockKey: `tempsub:${prefix}`,
    prefix,
    padWidth: 6,
    getDbMaxSerial: async () => {
      const latestSub = await prisma.subscription.findFirst({
        orderBy: { id: 'desc' },
        select: { id: true },
      });
      return latestSub?.id || 0;
    },
    existsInDb: () => Promise.resolve(false),
  });
}

/**
 * Generate a sequential Temporary Branch Request Tracking ID
 * Format: BRREQ-YEAR-6-digit serial (e.g. BRREQ-2026-000001)
 */
async function generateBranchTrackingId(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `BRREQ-${year}-`;

  return allocateNextSerial({
    lockKey: `brreq:${prefix}`,
    prefix,
    padWidth: 6,
    getDbMaxSerial: async () => {
      const requests = await tx.branchRequest.findMany({
        where: { trackingId: { startsWith: prefix } },
        select: { trackingId: true },
        orderBy: { id: 'desc' },
        take: 50,
      });
      let maxSerial = 0;
      for (const r of requests) {
        const n = parseTailSerial(r.trackingId, prefix);
        if (n > maxSerial) maxSerial = n;
      }
      return maxSerial;
    },
    existsInDb: (candidate) =>
      tx.branchRequest.findUnique({ where: { trackingId: candidate }, select: { id: true } }),
  });
}

/**
 * Generate a unique official Branch Registration Certificate ID
 * Format: BR-REG-YEAR-5-digit serial (e.g. BR-REG-2026-00001)
 */
async function generateBranchRegistrationId(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `BR-REG-${year}-`;

  return allocateNextSerial({
    lockKey: `brreg:${prefix}`,
    prefix,
    padWidth: 5,
    getDbMaxSerial: async () => {
      const [branches, reqs] = await Promise.all([
        tx.branch.findMany({
          where: { registrationId: { startsWith: prefix } },
          select: { registrationId: true },
          orderBy: { id: 'desc' },
          take: 50,
        }),
        tx.branchRequest.findMany({
          where: { registrationId: { startsWith: prefix } },
          select: { registrationId: true },
          orderBy: { id: 'desc' },
          take: 50,
        }),
      ]);
      let maxSerial = 0;
      for (const row of [...branches, ...reqs]) {
        if (row.registrationId) {
          const n = parseTailSerial(row.registrationId, prefix);
          if (n > maxSerial) maxSerial = n;
        }
      }
      return maxSerial;
    },
    existsInDb: async (candidate) => {
      const [b, r] = await Promise.all([
        tx.branch.findUnique({ where: { registrationId: candidate }, select: { id: true } }),
        tx.branchRequest.findUnique({ where: { registrationId: candidate }, select: { id: true } }),
      ]);
      return Boolean(b || r);
    },
  });
}

/**
 * Generate a unique sequential Certificate Code: CERT-YEAR-0001
 */
async function generateCertificateCode(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `CERT-${year}-`;

  return allocateNextSerial({
    lockKey: `cert:${prefix}`,
    prefix,
    padWidth: 4,
    getDbMaxSerial: async () => {
      const existing = await tx.certificate.findMany({
        where: { certificateCode: { startsWith: prefix } },
        select: { certificateCode: true },
        orderBy: { id: 'desc' },
        take: 50,
      });
      let maxSerial = 0;
      for (const c of existing) {
        const n = parseTailSerial(c.certificateCode, prefix);
        if (n > maxSerial) maxSerial = n;
      }
      return maxSerial;
    },
    existsInDb: (candidate) =>
      tx.certificate.findUnique({ where: { certificateCode: candidate }, select: { id: true } }),
  });
}

/**
 * Generate a unique sequential Exam Code: EXAM-YEAR-001
 */
async function generateExamCode(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `EXAM-${year}-`;

  return allocateNextSerial({
    lockKey: `exam:${prefix}`,
    prefix,
    padWidth: 3,
    getDbMaxSerial: async () => {
      const existing = await tx.exam.findMany({
        where: { examCode: { startsWith: prefix } },
        select: { examCode: true },
        orderBy: { id: 'desc' },
        take: 50,
      });
      let maxSerial = 0;
      for (const e of existing) {
        const n = parseTailSerial(e.examCode, prefix);
        if (n > maxSerial) maxSerial = n;
      }
      return maxSerial;
    },
    existsInDb: (candidate) =>
      tx.exam.findUnique({ where: { examCode: candidate }, select: { id: true } }),
  });
}

/**
 * Generate a unique sequential Question Code: Q-YEAR-0001
 */
async function generateQuestionCode(tx = prisma) {
  const year = new Date().getFullYear();
  const prefix = `Q-${year}-`;

  return allocateNextSerial({
    lockKey: `question:${prefix}`,
    prefix,
    padWidth: 4,
    getDbMaxSerial: async () => {
      const existing = await tx.question.findMany({
        where: { questionCode: { startsWith: prefix } },
        select: { questionCode: true },
        orderBy: { id: 'desc' },
        take: 50,
      });
      let maxSerial = 0;
      for (const q of existing) {
        const n = parseTailSerial(q.questionCode, prefix);
        if (n > maxSerial) maxSerial = n;
      }
      return maxSerial;
    },
    existsInDb: (candidate) =>
      tx.question.findUnique({ where: { questionCode: candidate }, select: { id: true } }),
  });
}

module.exports = {
  generateStudentId,
  generatePaymentReference,
  generateOMRSheetCode,
  generateTempSubscriptionId,
  generateBranchTrackingId,
  generateBranchRegistrationId,
  generateCertificateCode,
  generateExamCode,
  generateQuestionCode,
};
