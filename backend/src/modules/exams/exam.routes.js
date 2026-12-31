// ============================================================
// LSC ExamHub - Examination Management Routes
// ============================================================

const express = require('express');
const multer = require('multer');
const router = express.Router();
const examController = require('./exam.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

const spreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});
const acceptExamQuestionFile = spreadsheetUpload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'csvFile', maxCount: 1 },
]);

router.use(authenticate);

// View list and detail
router.get('/', examController.getAllExams);

// Live examination telemetry & simulation routes (must precede /:id)
router.get('/live/active-overview', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), examController.getLiveActiveOverview);
router.post('/live-test/seed', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), examController.seedLiveTestSession);
router.post('/live-test/cleanup', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), examController.cleanupLiveTestSession);

router.get('/:id', examController.getExamById);

// Staff exam controls
router.post('/', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), examController.createExam);
router.put('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), examController.updateExam);
router.patch('/:id/status', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), examController.updateExamStatus);
router.post('/:id/assign', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), examController.assignExam);
router.post(
  '/:id/bulk-import-questions',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  acceptExamQuestionFile,
  examController.bulkImportExamQuestions
);
router.get('/:id/monitoring', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER']), examController.getLiveExamMonitoring);
router.delete('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), examController.deleteExam);

module.exports = router;
