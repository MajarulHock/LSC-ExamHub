// ============================================================
// LSC ExamHub - Performance Analytics Routes
// ============================================================

const express = require('express');
const router = express.Router();
const perfController = require('./performance.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

router.use(authenticate);

// Student own performance analytics
router.get('/student', perfController.getStudentPerformance);

// Admin & Staff role-scoped performance and KPIs
router.get('/admin', authorize(['SUPER_ADMIN', 'ADMIN', 'EXAM_CONTROLLER', 'TEACHER', 'BRANCH_STAFF']), perfController.getAdminPerformanceOverview);

module.exports = router;
