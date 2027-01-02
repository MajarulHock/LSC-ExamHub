// ============================================================
// LSC ExamHub - Subscription & Payment Routes
// ============================================================

const express = require('express');
const router = express.Router();
const subController = require('./subscription.controller');
const { authenticate, optionalAuth } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

// Publicly viewable plans (with optional auth to detect admin query)
router.get('/plans', optionalAuth, subController.getSubscriptionPlans);

// Automated Payment Gateway Webhook Reconciliation (HMAC-SHA256 authenticated)
router.post('/payments/webhook', subController.handlePaymentWebhook);
router.post('/payments/webhook/:provider', subController.handlePaymentWebhook);
router.post('/webhook', subController.handlePaymentWebhook);
router.post('/webhook/:provider', subController.handlePaymentWebhook);

// Protected routes
router.use(authenticate);

// Admin & Branch Admin Subscription Plan CRUD routes
router.post('/plans', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), subController.createSubscriptionPlan);
router.put('/plans/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), subController.updateSubscriptionPlan);
router.delete('/plans/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), subController.deleteSubscriptionPlan);

// Student payment submission and status
router.post('/payments', upload.single('paymentProof'), subController.submitPayment);
router.get('/payments/my', subController.getMyPayments);
router.get('/my-subscription', subController.getMySubscription);
router.post('/:id/cancel', subController.cancelSubscription);

// Tamper-evident Receipt Retrieval & Verification
router.get('/payments/:id/receipt', subController.getPaymentReceipt);
router.post('/payments/verify-receipt', subController.verifyReceiptIntegrity);

// Admin review & verification routes
router.get('/payments', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), subController.getAllPayments);
router.post('/payments/:id/verify', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), subController.verifyPayment);
router.post('/payments/:id/reject', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), subController.rejectPayment);

module.exports = router;
