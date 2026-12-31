const express = require('express');
const router = express.Router();
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const bulkController = require('./bulk.controller');

router.use(authenticate);
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER']),
  bulkController.bulkDelete
);

module.exports = router;
