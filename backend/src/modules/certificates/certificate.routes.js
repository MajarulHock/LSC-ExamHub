// ============================================================
// LSC ExamHub - Course Completion Certificates Routes
// ============================================================

const express = require('express');
const router = express.Router();
const certificateController = require('./certificate.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

router.use(authenticate);

// List messaging capabilities (SMTP / WhatsApp Webhook readiness)
router.get(
  '/capabilities',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  certificateController.getCertificateMessagingCapabilities
);

// List certificates (Admin sees all/branch; Student sees own)
router.get('/', certificateController.getCertificates);

// Issue new certificate (Image upload OR URL link)
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  upload.single('certificateImage'),
  certificateController.issueCertificate
);

// Automated server dispatch (SMTP / WhatsApp webhook) with safe client fallback
router.post(
  '/:id/dispatch',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  certificateController.dispatchCertificate
);

// Log sharing a certificate via Email or WhatsApp
router.post(
  '/:id/share-log',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  certificateController.logCertificateShare
);

// Delete certificate
router.delete(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  certificateController.deleteCertificate
);

module.exports = router;
