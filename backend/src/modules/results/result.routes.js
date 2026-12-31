// ============================================================
// LSC ExamHub - Results Management Routes
// ============================================================

const express = require('express');
const router = express.Router();
const resultController = require('./result.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

router.use(authenticate);

// View list of results (students view own, staff view all)
router.get('/', resultController.getAllResults);

// Detailed result view with question-by-question breakdown (IDOR protected)
router.get('/:id', resultController.getResultById);

// Staff actions
router.post('/evaluate-subjective', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']), resultController.evaluateSubjectiveAnswer);
router.post('/:id/publish', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']), resultController.setResultVisibility);
router.post('/:id/unpublish', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']), resultController.setResultVisibility);
router.patch('/:id/visibility', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']), resultController.setResultVisibility);
router.post('/exam/:examId/visibility', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']), resultController.setExamResultsVisibility);
router.delete('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), resultController.deleteResult);

module.exports = router;
