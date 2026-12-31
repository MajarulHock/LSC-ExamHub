// ============================================================
// LSC ExamHub - Academic Targets & Curriculum Routes
// ============================================================

const express = require('express');
const router = express.Router();
const curriculumController = require('./curriculum.controller');
const { authenticate } = require('../../middleware/auth');
const { authorize } = require('../../middleware/rbac');

// 1. Target Classes / Grade Levels
router.get('/classes', curriculumController.getAcademicClasses);
router.post('/classes', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), curriculumController.createAcademicClass);
router.put('/classes/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), curriculumController.updateAcademicClass);
router.delete('/classes/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), curriculumController.deleteAcademicClass);

// 2. Topics / Subjects
router.get('/subjects', curriculumController.getCurriculumSubjects);
router.post('/subjects', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER']), curriculumController.createCurriculumSubject);
router.put('/subjects/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'TEACHER']), curriculumController.updateCurriculumSubject);
router.delete('/subjects/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), curriculumController.deleteCurriculumSubject);

// 3. Chapters
router.get('/chapters', curriculumController.getCurriculumChapters);
router.post('/chapters', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'TEACHER']), curriculumController.createCurriculumChapter);
router.put('/chapters/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN', 'TEACHER']), curriculumController.updateCurriculumChapter);
router.delete('/chapters/:id', authenticate, authorize(['SUPER_ADMIN', 'ADMIN']), curriculumController.deleteCurriculumChapter);

// 4. Full Structured Hierarchy Tree
router.get('/hierarchy', curriculumController.getFullHierarchy);

module.exports = router;
