// ============================================================
// LSC ExamHub - Course Management Routes
// ============================================================

const express = require('express');
const router = express.Router();
const courseController = require('./course.controller');
const { authenticate, optionalAuth } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

// Publicly readable or student readable courses (with optional auth to detect Super Admin or Branch Admin)
router.get('/', optionalAuth, courseController.getAllCourses);
router.get('/:id', optionalAuth, courseController.getCourseById);

// Student enrollment / purchase / cancellation routes (supports optional couponCode and paymentProof upload)
router.post('/:id/enroll', authenticate, upload.single('paymentProof'), courseController.enrollCourse);
router.post('/:id/purchase', authenticate, upload.single('paymentProof'), courseController.enrollCourse);
router.post('/:id/cancel', authenticate, courseController.cancelCourseEnrollment);

// Admin & Faculty creation routes
router.post('/', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER']), courseController.createCourse);
router.put('/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), courseController.updateCourse);
router.delete('/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), courseController.deleteCourse);
router.post('/subjects', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER']), courseController.createSubject);
router.post('/chapters', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER']), courseController.createChapter);
router.post('/batches', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), courseController.createBatch);

module.exports = router;
