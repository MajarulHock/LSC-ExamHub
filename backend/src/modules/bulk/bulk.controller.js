// ============================================================
// LSC ExamHub - Unified Bulk Multi-Delete Controller
// Dispatches per-item to each module's authoritative delete
// handler so RBAC, branch isolation, file cleanup, scheduling,
// and audit logs are preserved consistently.
// ============================================================

const userController = require('../users/user.controller');
const studentController = require('../students/student.controller');
const branchController = require('../branches/branch.controller');
const courseController = require('../courses/course.controller');
const examController = require('../exams/exam.controller');
const questionController = require('../questions/question.controller');
const resultController = require('../results/result.controller');
const materialController = require('../materials/material.controller');
const onlineClassController = require('../online-classes/onlineClass.controller');
const postController = require('../posts/post.controller');
const subscriptionController = require('../subscriptions/subscription.controller');
const assignmentController = require('../assignments/assignment.controller');
const omrController = require('../omr/omr.controller');
const curriculumController = require('../curriculum/curriculum.controller');

const BULK_DELETE_REGISTRY = {
  users: {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: userController.deleteUser,
  },
  students: {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: studentController.deleteStudent,
  },
  branches: {
    roles: ['SUPER_ADMIN', 'ADMIN'],
    handler: branchController.deleteBranch,
  },
  courses: {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: courseController.deleteCourse,
  },
  exams: {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: examController.deleteExam,
  },
  questions: {
    roles: ['SUPER_ADMIN', 'ADMIN'],
    handler: questionController.deleteQuestion,
  },
  results: {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: resultController.deleteResult,
  },
  materials: {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: materialController.deleteMaterial,
  },
  'online-classes': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER'],
    handler: onlineClassController.deleteOnlineClass,
  },
  posts: {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: postController.deletePost,
  },
  plans: {
    roles: ['SUPER_ADMIN', 'ADMIN'],
    handler: subscriptionController.deleteSubscriptionPlan,
  },
  'staff-assignments': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: assignmentController.removeStaffStudentAssignment,
  },
  'controller-assignments': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: assignmentController.removeExamControllerAssignment,
  },
  'omr-templates': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: omrController.deleteTemplate,
  },
  'omr-answer-keys': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: omrController.deleteAnswerKey,
  },
  'omr-sheets': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: omrController.deleteSheet,
  },
  'omr-scans': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: omrController.deleteScan,
  },
  'omr-results': {
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    handler: omrController.deleteOMRResult,
  },
  'curriculum-classes': {
    roles: ['SUPER_ADMIN', 'ADMIN'],
    handler: curriculumController.deleteAcademicClass,
  },
  'curriculum-subjects': {
    roles: ['SUPER_ADMIN', 'ADMIN'],
    handler: curriculumController.deleteCurriculumSubject,
  },
  'curriculum-chapters': {
    roles: ['SUPER_ADMIN', 'ADMIN'],
    handler: curriculumController.deleteCurriculumChapter,
  },
};

function invokeDeleteHandler(handler, req, id, bodyOptions, queryOptions) {
  return new Promise((resolve) => {
    let statusCode = 200;
    let settled = false;

    const finish = (code, payload) => {
      if (settled) return;
      settled = true;
      resolve({
        id,
        ok: code >= 200 && code < 300 && payload?.success !== false,
        status: code,
        message: payload?.message || (code < 300 ? 'Deleted' : 'Failed to delete item.'),
        code: payload?.code || null,
      });
    };

    const subReq = {
      ...req,
      params: { ...req.params, id: String(id) },
      body: { ...bodyOptions },
      query: { ...queryOptions },
    };

    const subRes = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        finish(statusCode, payload);
        return this;
      },
      send(payload) {
        finish(statusCode, typeof payload === 'object' ? payload : { message: String(payload || '') });
        return this;
      },
    };

    const subNext = (err) => {
      if (!err) return finish(statusCode, { message: 'No response' });
      const code = err.statusCode || 500;
      finish(code, { success: false, message: err.message || 'Deletion error', code: err.code || 'SERVER_ERROR' });
    };

    Promise.resolve(handler(subReq, subRes, subNext)).catch(subNext);
  });
}

async function bulkDelete(req, res, next) {
  try {
    const { entityType, ids, timeOption = 'IMMEDIATE', scheduledAt = null, reason = '', force = false } = req.body || {};
    const entry = BULK_DELETE_REGISTRY[String(entityType || '').trim()];

    if (!entry) {
      return res.status(400).json({
        success: false,
        message: `Unsupported bulk delete entityType '${entityType}'.`,
        code: 'INVALID_ENTITY_TYPE',
      });
    }

    if (req.user.role !== 'SUPER_ADMIN' && !entry.roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden. Role '${req.user.role}' cannot bulk delete '${entityType}'.`,
        code: 'FORBIDDEN_ROLE',
      });
    }

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select at least one item to delete.',
        code: 'NO_IDS_PROVIDED',
      });
    }

    const uniqueIds = [...new Set(ids.map((v) => String(v).trim()).filter(Boolean))];
    if (uniqueIds.length > 200) {
      return res.status(400).json({
        success: false,
        message: 'Maximum 200 items can be deleted in a single batch.',
        code: 'BATCH_LIMIT_EXCEEDED',
      });
    }

    const bodyOptions = {
      timeOption,
      ...(scheduledAt ? { scheduledAt } : {}),
      ...(reason ? { reason } : {}),
    };
    const queryOptions = {
      ...bodyOptions,
      ...(force ? { force: 'true' } : {}),
    };

    const results = [];
    for (const itemId of uniqueIds) {
      const outcome = await invokeDeleteHandler(entry.handler, req, itemId, bodyOptions, queryOptions);
      results.push(outcome);
    }

    const deletedCount = results.filter((r) => r.ok).length;
    const failedResults = results.filter((r) => !r.ok);

    if (deletedCount === 0 && failedResults.length > 0) {
      const firstStatus = failedResults[0].status || 400;
      return res.status(firstStatus >= 400 && firstStatus < 500 ? firstStatus : 400).json({
        success: false,
        message: failedResults[0].message || 'None of the selected items could be deleted.',
        data: {
          entityType,
          requested: uniqueIds.length,
          deletedCount: 0,
          failedCount: failedResults.length,
          results,
        },
      });
    }

    const summaryMsg =
      failedResults.length > 0
        ? `Processed ${deletedCount} of ${uniqueIds.length} ${entityType}; ${failedResults.length} skipped (${failedResults[0].message}).`
        : `Successfully processed deletion for ${deletedCount} ${entityType} item(s).`;

    return res.status(200).json({
      success: true,
      message: summaryMsg,
      data: {
        entityType,
        requested: uniqueIds.length,
        deletedCount,
        failedCount: failedResults.length,
        results,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { bulkDelete, BULK_DELETE_REGISTRY };
