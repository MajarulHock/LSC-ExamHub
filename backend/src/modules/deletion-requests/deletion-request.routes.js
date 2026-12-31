// ============================================================
// LSC ExamHub - Deletion Request Routes
// Multi-Tier Review: Staff Submit, Admin Approve / Reject
// ============================================================

const express = require('express');
const router = express.Router();
const deletionController = require('./deletion-request.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

// All deletion request operations require authentication
router.use(authenticate);

// Staff and admins can submit deletion requests
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  deletionController.createDeletionRequest
);

// List deletion requests (Admin sees all; Teachers & Exam Controllers see their own)
router.get(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  deletionController.getAllDeletionRequests
);

// Admin / Super Admin review actions (support both POST and PATCH)
router.post(
  '/:id/approve',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  deletionController.approveDeletionRequest
);
router.patch(
  '/:id/approve',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  deletionController.approveDeletionRequest
);

router.post(
  '/:id/reject',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  deletionController.rejectDeletionRequest
);
router.patch(
  '/:id/reject',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  deletionController.rejectDeletionRequest
);

module.exports = router;
