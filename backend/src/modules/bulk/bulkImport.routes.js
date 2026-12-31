// ============================================================
// LSC ExamHub - Unified Bulk Upload & Template Routes
// ============================================================

const express = require('express');
const multer = require('multer');
const router = express.Router();
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const bulkImportController = require('./bulkImport.controller');

const ALL_STAFF_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'BRANCH_ADMIN',
  'EXAM_CONTROLLER',
  'TEACHER',
  'BRANCH_STAFF',
];

const spreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const acceptFileFields = spreadsheetUpload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'csvFile', maxCount: 1 },
]);

router.use(authenticate);
router.use(authorize(ALL_STAFF_ROLES));

router.get('/sections', bulkImportController.listBulkSections);
router.get('/templates/:entityType', bulkImportController.downloadTemplate);
router.post('/preview', acceptFileFields, bulkImportController.previewImport);
router.post('/import/:entityType', acceptFileFields, bulkImportController.importSection);

module.exports = router;
