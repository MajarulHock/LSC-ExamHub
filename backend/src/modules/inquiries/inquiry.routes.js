// ============================================================
// LSC ExamHub - Contact Inquiries Routes
// ============================================================

const express = require('express');
const router = express.Router();
const inquiryController = require('./inquiry.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

// Public customer inquiry submission
router.post('/', inquiryController.submitInquiry);

// Admin / Super Admin inquiry management
router.get('/', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), inquiryController.listInquiries);
router.post('/bulk-delete', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), inquiryController.bulkDeleteInquiries);
router.patch('/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), inquiryController.updateInquiry);
router.delete('/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), inquiryController.deleteInquiry);

module.exports = router;
