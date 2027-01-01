// ============================================================
// LSC ExamHub - Branch Management Routes
// Strict Role-Based and Server-Authoritative Branch Routing
// ============================================================

const express = require('express');
const branchController = require('./branch.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const { branchScope } = require('../../middleware/branchScope');

const router = express.Router();

// Public endpoint: List active branches for registration and branch selector
router.get('/public', branchController.getPublicBranches);

// Public branch application submission & tracking endpoints (from footer form)
router.post('/requests/public', branchController.submitBranchRequest);
router.get('/requests/track', branchController.trackBranchRequest);

// Authenticated routes
router.use(authenticate);

// Super Admin: View & process incoming public branch requests
router.get(
  '/requests',
  authorize(['SUPER_ADMIN']),
  branchController.listBranchRequests
);
router.patch(
  '/requests/:requestId/process',
  authorize(['SUPER_ADMIN']),
  branchController.processBranchRequest
);
router.put(
  '/requests/:requestId/process',
  authorize(['SUPER_ADMIN']),
  branchController.processBranchRequest
);

// Current branch shortcuts (for logged-in Branch Admin)
router.get(
  '/current',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER']),
  branchController.getCurrentBranch
);

router.get(
  '/current/dashboard',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER']),
  branchController.getBranchDashboard
);

router.get(
  '/current/reports',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.getBranchReports
);

router.get(
  '/current/global-courses',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.getBranchGlobalCourses
);

router.put(
  '/current/global-courses',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.updateBranchGlobalCourses
);

// List all branches
router.get(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.listBranches
);

// Super Admin / Admin: Create a branch
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  branchController.createBranch
);

// Super Admin / Assigned Branch Admin: Deep branch overview
router.get(
  '/:id/overview',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.getBranchOverview
);

// Branch Dashboard metrics
router.get(
  '/:id/dashboard',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER']),
  branchController.getBranchDashboard
);

router.get(
  '/:id/metrics',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER']),
  branchController.getBranchDashboard
);

// Branch-scoped reports
router.get(
  '/:id/reports',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.getBranchReports
);

// Super Admin / Admin: Status change (Activate / Suspend / Archive)
router.patch(
  '/:id/status',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  branchController.updateBranchStatus
);

// Super Admin: Assign or reassign Branch Admin (Super Admin exclusive)
router.post(
  '/:id/assign-admin',
  authorize(['SUPER_ADMIN']),
  branchController.assignBranchAdmin
);

// Branch-specific Global Course selection & controls
router.get(
  '/:id/global-courses',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.getBranchGlobalCourses
);

router.put(
  '/:id/global-courses',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.updateBranchGlobalCourses
);

// View branch details
router.get(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF']),
  branchController.getBranch
);

// Update branch details (Super Admin can update all; Branch Admin can update permitted settings)
router.patch(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchController.updateBranch
);

// Super Admin / Admin: Delete branch with time option
router.delete(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN']),
  branchController.deleteBranch
);

module.exports = router;
