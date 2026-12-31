// ============================================================
// LSC ExamHub - Notification Routes
// ============================================================

const express = require('express');
const router = express.Router();
const notifController = require('./notification.controller');
const { authenticate } = require('../../middleware/auth');

router.use(authenticate);

router.get('/', notifController.getMyNotifications);
router.post('/read-all', notifController.markAllAsRead);
router.post('/:id/read', notifController.markAsRead);

module.exports = router;
