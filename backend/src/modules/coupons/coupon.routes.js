// ============================================================
// LSC ExamHub - Course Discount Coupons Routes
// ============================================================

const express = require('express');
const router = express.Router();
const couponController = require('./coupon.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

router.use(authenticate);

// Student & Admin live coupon validation during course checkout
router.post('/validate', authorize(['STUDENT', 'SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), couponController.validateCoupon);

// Super Admin, Admin & Branch Admin coupon management
router.get('/', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), couponController.getCoupons);
router.post('/', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), couponController.createCoupons);
router.patch('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), couponController.updateCoupon);
router.patch('/:id/status', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), couponController.toggleCouponStatus);
router.post('/bulk-delete', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), couponController.bulkDeleteCoupons);
router.delete('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), couponController.deleteCoupon);

module.exports = router;
