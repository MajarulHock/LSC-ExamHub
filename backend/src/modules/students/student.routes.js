// ============================================================
// LSC ExamHub - Student Management Routes
// ============================================================

const express = require('express');
const router = express.Router();
const studentController = require('./student.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

const studentDocFields = upload.fields([
  { name: 'documentFile', maxCount: 1 },
  { name: 'profileImage', maxCount: 1 },
]);

// All student management routes require authentication
router.use(authenticate);

// Admin & Staff routes
router.get('/', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER', 'TEACHER']), studentController.getAllStudents);
router.get('/pending', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.getPendingStudents);
router.post('/:id/approve', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.approveStudent);
router.post('/:id/reject', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.rejectStudent);
router.post('/:id/suspend', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.suspendStudent);
router.post('/:id/activate', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.activateStudent);
router.patch('/:id/branch', authorize(['SUPER_ADMIN', 'ADMIN']), studentController.assignStudentBranch);
router.put('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'STUDENT']), studentDocFields, studentController.updateStudent);
router.post('/:id/assign-access', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.assignCourseOrSubscription);
router.post('/:id/enrollments/:courseId/cancel', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.cancelStudentEnrollment);
router.delete('/by-aadhaar/:aadhaarNo', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.deleteStudent);
router.delete('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentController.deleteStudent);

// Student profile details (IDOR protected: Admin/Branch Admin can view within authorized branch scope, Student can only view own)
router.get('/:id', studentController.getStudentById);

module.exports = router;
