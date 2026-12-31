// ============================================================
// LSC ExamHub - Audit Logs Controller
// ============================================================

const prisma = require('../../config/database');

async function getAuditLogs(req, res, next) {
  try {
    const page = parseInt(req.query.page || '1', 10);
    const limit = parseInt(req.query.limit || '25', 10);
    const action = req.query.action || undefined;
    const entityType = req.query.entityType || undefined;
    const search = req.query.search ? req.query.search.trim() : '';

    const skip = (page - 1) * limit;

    const where = {
      ...(action ? { action } : {}),
      ...(entityType ? { entityType } : {}),
      ...(search
        ? {
            OR: [
              { actorName: { contains: search } },
              { action: { contains: search } },
              { entityId: { contains: search } },
            ],
          }
        : {}),
    };

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: logs,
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

module.exports = {
  getAuditLogs,
};
