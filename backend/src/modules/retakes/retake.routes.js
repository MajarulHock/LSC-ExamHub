// ============================================================
// LSC ExamHub - Retake Management Routes
// ============================================================

const express = require('express');
const router = express.Router();
const retakeController = require('./retake.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

router.use(authenticate);

// Student request retake
router.post('/request', retakeController.requestRetake);

// View list of requests (Student views own, staff views all)
router.get('/', retakeController.getAllRetakes);

// Staff review actions
router.post('/:id/approve', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), retakeController.approveRetake);
router.post('/:id/reject', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), retakeController.rejectRetake);

module.exports = router;
