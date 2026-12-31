// ============================================================
// LSC ExamHub - Immutable Audit Log Service
// ============================================================

const prisma = require('../config/database');

/**
 * Log sensitive administrative or academic actions to the audit trail
 */
async function recordAudit({
  actorId = null,
  actorName = 'System',
  actorRole = 'SYSTEM',
  branchId = null,
  action,
  entityType,
  entityId = null,
  beforeState = null,
  afterState = null,
  req = null,
}) {
  try {
    let ipAddress = '127.0.0.1';
    let userAgent = 'Direct Server Action';

    if (req) {
      ipAddress = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
      userAgent = req.headers['user-agent'] || 'Unknown User Agent';
      if (!branchId && req.userBranchId) {
        branchId = req.userBranchId;
      } else if (!branchId && req.user?.branchId) {
        branchId = req.user.branchId;
      }
    }

    // Sanitize state representations to ensure no sensitive credentials exist
    const sanitize = (obj) => {
      if (!obj) return null;
      if (typeof obj === 'string') return obj;
      const copy = { ...obj };
      delete copy.password;
      delete copy.passwordHash;
      delete copy.securityAnswer;
      delete copy.securityAnswerHash;
      delete copy.token;
      return JSON.stringify(copy);
    };

    return await prisma.auditLog.create({
      data: {
        actorId,
        actorName,
        actorRole,
        branchId: branchId ? parseInt(branchId, 10) : null,
        action,
        entityType,
        entityId: entityId ? String(entityId) : null,
        beforeState: sanitize(beforeState),
        afterState: sanitize(afterState),
        ipAddress: Array.isArray(ipAddress) ? ipAddress[0] : String(ipAddress),
        userAgent: String(userAgent).substring(0, 500),
      },
    });
  } catch (error) {
    console.error('⚠️ Audit log recording failed:', error.message);
    // Audit log failure should not crash the primary operational transaction
    return null;
  }
}

module.exports = {
  recordAudit,
};
