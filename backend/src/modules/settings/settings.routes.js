// ============================================================
// LSC ExamHub - System Settings Routes
// ============================================================

const express = require('express');
const router = express.Router();
const settingsController = require('./settings.controller');
const { authenticate, optionalAuth } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

router.get('/', optionalAuth, settingsController.getSettings);
router.put('/', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), settingsController.updateSetting);
router.post(
  '/payment-qr',
  authenticate,
  authorize(['SUPER_ADMIN', 'ADMIN']),
  upload.single('qrImage'),
  settingsController.uploadPaymentQr
);
router.post(
  '/upload-logo',
  authenticate,
  authorize(['SUPER_ADMIN', 'ADMIN']),
  upload.single('logoImage'),
  settingsController.uploadLogo
);

module.exports = router;
