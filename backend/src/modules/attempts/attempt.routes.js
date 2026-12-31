// ============================================================
// LSC ExamHub - Exam Engine Attempt Routes
// ============================================================

const express = require('express');
const router = express.Router();
const attemptController = require('./attempt.controller');
const { authenticate } = require('../../middleware/auth');

// Start an exam attempt for an exam
router.post('/exams/:id/start', authenticate, attemptController.startExam);

// Realtime exam actions on the active attempt
router.post('/attempts/:id/answers', authenticate, attemptController.saveAnswer);
router.post('/attempts/:id/events', authenticate, attemptController.recordSecurityEvent);
router.post('/attempts/:id/submit', authenticate, attemptController.submitExam);

module.exports = router;
