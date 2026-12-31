// ============================================================
// LSC ExamHub - Staff & Controller Assignment Routes
// ============================================================

const express = require('express');
const router = express.Router();
const assignmentController = require('./assignment.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

// All assignment routes require authentication
router.use(authenticate);

// ============================================================
// 1. Staff Assigned Data (Teachers & Exam Controllers)
// ============================================================
// Returns assigned students and/or assigned exams for the logged in staff member
// including who assigned them (Admin / Super Admin attribution)
router.get(
  '/my-assignments',
  authorize(['TEACHER', 'EXAM_CONTROLLER', 'ADMIN', 'SUPER_ADMIN']),
  assignmentController.getMyAssignments
);

// ============================================================
// 2. Staff to Student Assignments (Admin, Super Admin, Branch Admin)
// ============================================================
router.post(
  '/staff-students',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  assignmentController.assignStaffToStudents
);

router.get(
  '/staff-students',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  assignmentController.getStaffStudentAssignments
);

router.delete(
  '/staff-students/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  assignmentController.removeStaffStudentAssignment
);

// ============================================================
// 3. Exam Controller to Exam Assignments (Admin, Super Admin, Branch Admin)
// ============================================================
router.post(
  '/controller-exams',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  assignmentController.assignControllerToExams
);

router.get(
  '/controller-exams',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  assignmentController.getExamControllerAssignments
);

router.delete(
  '/controller-exams/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  assignmentController.removeExamControllerAssignment
);

module.exports = router;
