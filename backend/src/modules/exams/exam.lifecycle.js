// ============================================================
// LSC ExamHub - Examination Lifecycle & Status Synchronization
// ============================================================

const prisma = require('../../config/database');

/**
 * Synchronizes time-windowed exam statuses against current server clock:
 * - SCHEDULED -> LIVE when startAt <= now and (endAt is null or endAt > now)
 * - SCHEDULED / LIVE -> ENDED when endAt <= now
 */
async function syncExamLifecycle(prismaClient = prisma) {
  const now = new Date();
  try {
    await prismaClient.$transaction([
      prismaClient.exam.updateMany({
        where: {
          status: 'SCHEDULED',
          startAt: { lte: now },
          OR: [{ endAt: null }, { endAt: { gt: now } }],
        },
        data: { status: 'LIVE' },
      }),
      prismaClient.exam.updateMany({
        where: {
          status: { in: ['SCHEDULED', 'LIVE'] },
          endAt: { lte: now },
        },
        data: { status: 'ENDED' },
      }),
    ]);
  } catch (err) {
    // Non-fatal lifecycle sync safeguard
  }
}

/**
 * Computes initial exam status when an exam is created or published.
 */
function resolveInitialExamStatus({ requestedStatus, startAt, endAt, isExamController }) {
  if (isExamController) return 'DRAFT';
  const now = new Date();
  const parsedEnd = endAt ? new Date(endAt) : null;
  if (parsedEnd && !isNaN(parsedEnd.getTime()) && parsedEnd <= now) {
    return 'ENDED';
  }
  const parsedStart = startAt ? new Date(startAt) : null;
  if (parsedStart && !isNaN(parsedStart.getTime()) && parsedStart > now) {
    return requestedStatus === 'DRAFT' ? 'DRAFT' : 'SCHEDULED';
  }
  if (requestedStatus && ['DRAFT', 'SCHEDULED', 'LIVE', 'ENDED', 'PUBLISHED'].includes(requestedStatus)) {
    return requestedStatus;
  }
  return 'LIVE';
}

/**
 * Builds Prisma eligibility condition for a student viewing or accessing exams.
 */
async function getStudentExamEligibility(student, prismaClient = prisma) {
  const now = new Date();
  const [activeSubs, studentEnrollments] = await Promise.all([
    prismaClient.subscription.findMany({
      where: {
        studentId: student.id,
        status: 'ACTIVE',
        endDate: { gte: now },
      },
      select: { planId: true },
    }),
    prismaClient.studentEnrollment.findMany({
      where: {
        studentId: student.id,
        status: 'ACTIVE',
      },
      select: { courseId: true },
    }),
  ]);

  const activePlanIds = activeSubs.map((s) => s.planId);
  const enrolledCourseIds = [
    ...new Set([
      ...(student.courseId ? [student.courseId] : []),
      ...studentEnrollments.map((e) => e.courseId),
    ]),
  ];

  const orConditions = [
    { assignments: { some: { studentId: student.id } } },
  ];

  if (student.batchId) {
    orConditions.push({
      candidateMode: 'COURSE',
      assignments: { some: { batchId: student.batchId } },
    });
  }

  orConditions.push({
    candidateMode: 'COURSE',
    OR: [
      { courseId: null },
      ...(enrolledCourseIds.length > 0 ? [{ courseId: { in: enrolledCourseIds } }] : []),
    ],
  });

  if (activePlanIds.length > 0) {
    orConditions.push({
      candidateMode: 'SUBSCRIPTION',
      OR: [{ targetPlanId: null }, { targetPlanId: { in: activePlanIds } }],
    });
  }

  return {
    activePlanIds,
    enrolledCourseIds,
    orConditions,
  };
}

module.exports = {
  syncExamLifecycle,
  resolveInitialExamStatus,
  getStudentExamEligibility,
};
