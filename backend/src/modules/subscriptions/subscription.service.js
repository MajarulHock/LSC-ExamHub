/**
 * Synchronizes a student's subscription lifecycle:
 * 1. Marks past-due ACTIVE subscriptions as EXPIRED.
 * 2. Promotes the next scheduled QUEUED subscription to ACTIVE once no ACTIVE subscription remains.
 */
async function syncStudentSubscriptions(tx, studentId) {
  if (!studentId) return { activeSubscription: null, queuedSubscriptions: [] };

  const now = new Date();

  await tx.subscription.updateMany({
    where: {
      studentId,
      status: 'ACTIVE',
      endDate: { lt: now },
    },
    data: { status: 'EXPIRED' },
  });

  let currentActive = await tx.subscription.findFirst({
    where: {
      studentId,
      status: 'ACTIVE',
      endDate: { gte: now },
    },
    include: { plan: true },
    orderBy: { endDate: 'desc' },
  });

  if (!currentActive) {
    // Walk through queued plans in schedule order; expire any stale queued windows and activate the current one
    while (true) {
      const nextQueued = await tx.subscription.findFirst({
        where: {
          studentId,
          status: 'QUEUED',
        },
        include: { plan: true },
        orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
      });

      if (!nextQueued) break;

      if (new Date(nextQueued.endDate) < now) {
        await tx.subscription.update({
          where: { id: nextQueued.id },
          data: { status: 'EXPIRED' },
        });
        continue;
      }

      if (new Date(nextQueued.startDate) <= now) {
        currentActive = await tx.subscription.update({
          where: { id: nextQueued.id },
          data: {
            status: 'ACTIVE',
            activatedAt: nextQueued.activatedAt || now,
          },
          include: { plan: true },
        });
      }
      break;
    }
  }

  const queuedSubscriptions = await tx.subscription.findMany({
    where: {
      studentId,
      status: 'QUEUED',
    },
    include: { plan: true },
    orderBy: [{ startDate: 'asc' }, { id: 'asc' }],
  });

  return {
    activeSubscription: currentActive,
    queuedSubscriptions,
  };
}

/**
 * Adds a subscription for a student.
 * If an ACTIVE or QUEUED subscription is currently running, the new subscription is saved as QUEUED
 * with startDate equal to the latest active/queued endDate, and activates automatically after it ends.
 */
async function createOrQueueSubscription(tx, {
  studentId,
  branchId = null,
  planId,
  durationDays,
  paymentId = null,
  activatedBy = null,
}) {
  await syncStudentSubscriptions(tx, studentId);

  const now = new Date();
  const days = Math.max(1, Number(durationDays) || 30);
  const durationMs = days * 24 * 60 * 60 * 1000;

  const latestOngoing = await tx.subscription.findFirst({
    where: {
      studentId,
      status: { in: ['ACTIVE', 'QUEUED'] },
      endDate: { gt: now },
    },
    orderBy: { endDate: 'desc' },
  });

  const isQueued = Boolean(latestOngoing);
  const startDate = isQueued ? new Date(latestOngoing.endDate) : now;
  const endDate = new Date(startDate.getTime() + durationMs);
  const status = isQueued ? 'QUEUED' : 'ACTIVE';

  const subscription = await tx.subscription.create({
    data: {
      studentId,
      branchId: branchId || null,
      planId,
      startDate,
      endDate,
      status,
      paymentId: paymentId || null,
      activatedBy: activatedBy || null,
      activatedAt: status === 'ACTIVE' ? now : null,
    },
    include: { plan: true },
  });

  return {
    subscription,
    isQueued,
  };
}

module.exports = {
  syncStudentSubscriptions,
  createOrQueueSubscription,
};
