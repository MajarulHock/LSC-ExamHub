// ============================================================
// LSC ExamHub - Authentication Routes
// ============================================================

const express = require('express');
const router = express.Router();
const authController = require('./auth.controller');
const { authenticate } = require('../../middleware/auth');
const { authLimiter } = require('../../middleware/rateLimiter');
const upload = require('../../middleware/upload');

// Public authentication routes
router.post(
  '/register',
  authLimiter,
  upload.fields([
    { name: 'paymentProof', maxCount: 1 },
    { name: 'documentFile', maxCount: 1 },
    { name: 'profileImage', maxCount: 1 },
  ]),
  authController.register
);
router.post('/login', authLimiter, authController.login);
router.post('/refresh', authController.refreshToken);
router.post('/logout', authController.logout);
router.get('/track', authLimiter, authController.trackAdmission);
router.post('/track', authLimiter, authController.trackAdmission);

// Security questions password recovery
router.post('/forgot-password', authLimiter, authController.forgotPassword);
router.post('/verify-security', authLimiter, authController.verifySecurityAnswer);
router.post('/reset-password', authLimiter, authController.resetPassword);

// Protected user profile
router.get('/me', authenticate, authController.getMe);

module.exports = router;
