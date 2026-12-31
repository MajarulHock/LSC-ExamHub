// ============================================================
// LSC ExamHub - User Management & RBAC Routes
// Super Admin Direct Operations + Admin Creation Requests
// ============================================================

const express = require('express');
const router = express.Router();
const userController = require('./user.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

const studentUploadFields = upload.fields([
  { name: 'documentFile', maxCount: 1 },
  { name: 'profileImage', maxCount: 1 },
  { name: 'paymentProof', maxCount: 1 },
]);

// All user management routes require valid authentication
router.use(authenticate);

// ============================================================
// 1. User Directory & Direct Management
// ============================================================

// View users (Super Admin sees all; Branch Admin sees only their branch's users)
router.get('/', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), userController.getAllUsers);

// Create user (Super Admin / Admin can create any; Branch Admin can create TEACHER, EXAM_CONTROLLER, BRANCH_STAFF, STUDENT for their branch)
router.post('/', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentUploadFields, userController.createUser);

// Edit user's information
router.put('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), studentUploadFields, userController.updateUser);

// Delete user account
router.delete('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), userController.deleteUser);

// ============================================================
// 2. User Creation Request Workflow
// ============================================================

// Submit a user creation request (Admin requests creation; Super Admin role excluded)
router.post('/requests', authorize(['SUPER_ADMIN', 'ADMIN']), userController.requestUserCreation);

// View user creation requests (Super Admin sees all, Admin sees own)
router.get('/requests', authorize(['SUPER_ADMIN', 'ADMIN']), userController.getAllUserRequests);

// Super Admin approves request & auto-provisions user account
router.put('/requests/:id/approve', authorize(['SUPER_ADMIN']), userController.approveUserRequest);

// Super Admin rejects request with reason
router.put('/requests/:id/reject', authorize(['SUPER_ADMIN']), userController.rejectUserRequest);

module.exports = router;
