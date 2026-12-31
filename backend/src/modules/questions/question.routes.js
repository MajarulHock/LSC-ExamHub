// ============================================================
// LSC ExamHub - Question Bank Routes
// ============================================================

const express = require('express');
const multer = require('multer');
const router = express.Router();
const questionController = require('./question.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const acceptImportFiles = csvUpload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'csvFile', maxCount: 1 },
]);

// All question bank routes require authentication
router.use(authenticate);

// View list and detail (accessible by staff and enrolled students)
router.get('/', questionController.getAllQuestions);
router.get('/:id', questionController.getQuestionById);

// Staff-only modifications
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  upload.single('questionImage'),
  questionController.createQuestion
);
router.put(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  upload.single('questionImage'),
  questionController.updateQuestion
);
router.post(
  '/import',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  acceptImportFiles,
  questionController.bulkImportQuestions
);

// Direct Delete: Super Admin and Admin ONLY
router.delete(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  questionController.deleteQuestion
);

module.exports = router;
