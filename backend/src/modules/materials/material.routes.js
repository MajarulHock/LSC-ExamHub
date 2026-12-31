// ============================================================
// LSC ExamHub - Study Materials Routes
// ============================================================

const express = require('express');
const multer = require('multer');
const router = express.Router();
const materialController = require('./material.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');
const upload = require('../../middleware/upload');

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const acceptBulkMaterialFiles = csvUpload.fields([
  { name: 'file', maxCount: 1 },
  { name: 'csvFile', maxCount: 1 },
]);

// All material operations require authentication
router.use(authenticate);

// View list of materials (students and staff)
router.get('/', materialController.getAllMaterials);

// Secure file download / access
router.get('/:id/download', materialController.downloadMaterial);

// View single material details
router.get('/:id', materialController.getMaterialById);

// Bulk Excel / CSV Upload materials
router.post(
  '/bulk-csv',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  acceptBulkMaterialFiles,
  materialController.bulkUploadMaterials
);

// Upload material (Admin, Branch Admin, Teacher & Exam Controller)
router.post(
  '/',
  authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']),
  upload.single('materialFile'),
  materialController.uploadMaterial
);

// Direct delete / archive material: Super Admin, Admin, and Branch Admin
router.delete('/:id', authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN']), materialController.deleteMaterial);

module.exports = router;
