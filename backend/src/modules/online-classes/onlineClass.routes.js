// ============================================================
// LSC ExamHub - Online Live Classes Routes
// ============================================================

const express = require('express');
const router = express.Router();
const onlineClassController = require('./onlineClass.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

router.use(authenticate);

router.get('/', onlineClassController.getOnlineClasses);

router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER']),
  onlineClassController.createOnlineClass
);

router.put(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER']),
  onlineClassController.updateOnlineClass
);

router.delete(
  '/:id',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER']),
  onlineClassController.deleteOnlineClass
);

module.exports = router;
