// ============================================================
// LSC ExamHub - Audit Logs Routes
// ============================================================

const express = require('express');
const router = express.Router();
const auditController = require('./audit.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

router.use(authenticate);
router.use(authorize(['SUPER_ADMIN', 'ADMIN']));

router.get('/', auditController.getAuditLogs);

module.exports = router;
