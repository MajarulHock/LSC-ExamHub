// ============================================================
// LSC ExamHub - Posts Routes
// ============================================================

const express = require('express');
const postController = require('./post.controller');
const { authenticate, optionalAuth } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const { branchScope } = require('../../middleware/branchScope');
const upload = require('../../middleware/upload');

const router = express.Router();

// Active announcements feed (for public global frontend & logged-in popup schedule)
router.get('/active', optionalAuth, postController.listActiveAnnouncements);

// Public / Authenticated reading of posts
router.get('/', optionalAuth, postController.listPosts);
router.get('/:id', optionalAuth, postController.getPost);

// Management routes
router.use(authenticate);

// Upload announcement image file
router.post(
  '/upload-image',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF']),
  branchScope('branch.post.create'),
  upload.single('announcementImage'),
  postController.uploadAnnouncementImage
);

// Create post (Super Admin can create GLOBAL or BRANCH posts; Branch Admin can create BRANCH posts)
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF']),
  branchScope('branch.post.create'),
  postController.createPost
);

// Update post
router.patch(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchScope('branch.post.update'),
  postController.updatePost
);

// Delete post
router.delete(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']),
  branchScope('branch.post.update'),
  postController.deletePost
);

module.exports = router;
