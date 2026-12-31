// ============================================================
// LSC ExamHub - OMR Subsystem Routes
// Full REST API with Authentication & Role-Based Access Control
// ============================================================

const express = require('express');
const router = express.Router();
const omrController = require('./omr.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

router.use(authenticate);
router.use(authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']));

// --- 1. Templates & Versions ---
router.get('/templates', omrController.getAllTemplates);
router.post('/templates', omrController.createTemplate);
router.get('/templates/:id', omrController.getTemplateById);
router.put('/templates/:id', omrController.updateTemplate);
router.delete('/templates/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), omrController.deleteTemplate);
router.post('/templates/:id/versions', omrController.createTemplateVersion);
router.get('/templates/:id/versions', omrController.getTemplateVersions);

// --- 2. Answer Keys ---
router.get('/answer-keys', omrController.getAnswerKeys);
router.post('/answer-keys', omrController.createAnswerKey);
router.delete('/answer-keys/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), omrController.deleteAnswerKey);

// --- 3. Sheet Generation & Deletion ---
router.post('/generate', omrController.generateSheet);
router.post('/sheets/generate', omrController.generateSheet);
router.post('/sheets/bulk-generate', omrController.bulkGenerateSheets);
router.get('/sheets', omrController.getAllSheets);
router.delete('/sheets/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), omrController.deleteSheet);

// --- 4. Uploads & Processing Queue ---
router.post('/upload', upload.single('omrScan'), omrController.uploadAndProcessOMR);
router.get('/processing/queue', omrController.getProcessingQueue);
router.delete('/scans/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), omrController.deleteScan);

// --- 5. Manual Reviews & Corrections ---
router.get('/scans', omrController.getAllScans);
router.get('/scans/:id', omrController.getScanDetailsForReview);
router.post('/scans/:id/verify', omrController.verifyScanAnswers);

// --- 6. Authoritative Results & Publishing ---
router.get('/results', omrController.getResults);
router.post('/results/:id/publish', omrController.publishResult);
router.delete('/results/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), omrController.deleteOMRResult);

// --- 7. Analytics ---
router.get('/analytics', omrController.getOMRAnalytics);

// --- 8. Settings ---
router.get('/settings', omrController.getOMRSettings);
router.put('/settings', authorize(['SUPER_ADMIN', 'ADMIN']), omrController.updateOMRSettings);

module.exports = router;
