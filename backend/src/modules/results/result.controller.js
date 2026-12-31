// ============================================================
// LSC ExamHub - Results & Evaluation Controller
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');

/**
 * Shared RBAC + Branch + Staff/Controller Assignment Guard for Result records
 * Returns null if permitted, or an error descriptor `{ status, code, message }`.
 */
async function verifyStaffResultAccess({ req, targetBranchId, studentId, examId }) {
  const role = req.user.role;
  if (['SUPER_ADMIN', 'ADMIN'].includes(role)) return null;

  const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || req.user.teacherProfile?.branchId;
  if (!userBranchId || (targetBranchId && targetBranchId !== userBranchId)) {
    return {
      status: 403,
      code: 'CROSS_BRANCH_DENIED',
      message: 'Access denied. This result belongs to another branch.',
    };
  }

  if (['TEACHER', 'EXAM_CONTROLLER'].includes(role)) {
    const assignedStudent = studentId
      ? await prisma.staffStudentAssignment.findUnique({
          where: { staffId_studentId: { staffId: req.user.id, studentId } },
        })
      : null;
    const assignedExam = role === 'EXAM_CONTROLLER' && examId
      ? await prisma.examControllerAssignment.findUnique({
          where: { controllerId_examId: { controllerId: req.user.id, examId } },
        })
      : null;
    if (!assignedStudent && !assignedExam) {
      return {
        status: 403,
        code: 'STUDENT_NOT_ASSIGNED',
        message: 'Access denied. You are not assigned to manage this student or examination result.',
      };
    }
  }
  return null;
}

/**
 * Get results with role-based filtering
 */
async function getAllResults(req, res, next) {
  try {
    const isStudent = req.user.role === 'STUDENT';
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const isBranchAdmin = req.user.role === 'BRANCH_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId) || (req.user.teacherProfile?.branchId);
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
    const examId = req.query.examId ? parseInt(req.query.examId, 10) : undefined;
    const visibilityFilter =
      req.query.isPublished === 'true' ? true : req.query.isPublished === 'false' ? false : undefined;
    const skip = (page - 1) * limit;

    let where = {};
    if (isStudent && req.student) {
      where = {
        studentId: req.student.id,
        isPublished: true,
      };
    } else if (isBranchAdmin && userBranchId) {
      where = {
        student: { branchId: userBranchId },
        ...(examId ? { examId } : {}),
        ...(visibilityFilter !== undefined ? { isPublished: visibilityFilter } : {}),
      };
    } else if (['TEACHER', 'EXAM_CONTROLLER'].includes(req.user.role)) {
      where = {
        AND: [
          {
            OR: [
              {
                student: {
                  staffAssignments: {
                    some: { staffId: req.user.id },
                  },
                },
              },
              ...(req.user.role === 'EXAM_CONTROLLER'
                ? [
                    {
                      exam: {
                        controllerAssignments: {
                          some: { controllerId: req.user.id },
                        },
                      },
                    },
                  ]
                : []),
            ],
          },
          ...(userBranchId ? [{ student: { branchId: userBranchId } }] : []),
        ],
        ...(examId ? { examId } : {}),
        ...(visibilityFilter !== undefined ? { isPublished: visibilityFilter } : {}),
      };
    } else {
      if (examId) where.examId = examId;
      if (visibilityFilter !== undefined) where.isPublished = visibilityFilter;
      if (isSuperAdmin && req.query.branchId) {
        where.student = { branchId: parseInt(req.query.branchId, 10) };
      }
    }

    const [total, results, pendingReviews] = await Promise.all([
      prisma.result.count({ where }),
      prisma.result.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          exam: { select: { id: true, title: true, examCode: true, totalMarks: true, passMarks: true, showImmediateResult: true } },
          student: {
            select: {
              id: true,
              studentId: true,
              fullName: true,
              branch: { select: { id: true, name: true } },
            },
          },
          attempt: { select: { attemptNumber: true, submissionReason: true, startedAt: true, submittedAt: true } },
        },
      }),
      isStudent && req.student
        ? prisma.result.findMany({
            where: { studentId: req.student.id, isPublished: false },
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              createdAt: true,
              exam: { select: { id: true, title: true, examCode: true } },
              attempt: { select: { submittedAt: true, submissionReason: true } },
            },
          })
        : Promise.resolve([]),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Results retrieved successfully.',
      data: results,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        ...(isStudent ? { pendingReviews } : {}),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get detailed result breakdown with answers and explanations
 * IDOR Protected: Students can only view their own result!
 */
async function getResultById(req, res, next) {
  try {
    const resultId = parseInt(req.params.id, 10);
    if (!resultId || isNaN(resultId)) {
      return res.status(400).json({ success: false, message: 'Invalid result ID.', code: 'VALIDATION_ERROR' });
    }

    const result = await prisma.result.findUnique({
      where: { id: resultId },
      include: {
        exam: {
          include: {
            examQuestions: {
              include: {
                question: {
                  include: {
                    options: { orderBy: { sortOrder: 'asc' } },
                  },
                },
              },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
        student: { select: { id: true, studentId: true, fullName: true, mobile: true, branchId: true } },
        attempt: {
          include: {
            answers: true,
            events: true,
            evaluations: true,
          },
        },
      },
    });

    if (!result) {
      return res.status(404).json({
        success: false,
        message: 'Result record not found.',
        code: 'RESULT_NOT_FOUND',
      });
    }

    // IDOR Protection: Students can only view their own published result
    if (req.user.role === 'STUDENT' && (!req.student || result.studentId !== req.student.id)) {
      return res.status(403).json({
        success: false,
        message: 'Access forbidden. You cannot view another student\'s result.',
        code: 'FORBIDDEN_RESOURCE',
      });
    }

    if (req.user.role === 'STUDENT' && !result.isPublished) {
      return res.status(403).json({
        success: false,
        message: 'This examination result has not been published yet. Marks remain hidden until released by an Exam Controller or Teacher.',
        code: 'RESULT_NOT_PUBLISHED',
      });
    }

    if (req.user.role !== 'STUDENT') {
      const accessError = await verifyStaffResultAccess({
        req,
        targetBranchId: result.student?.branchId,
        studentId: result.studentId,
        examId: result.examId,
      });
      if (accessError) {
        return res.status(accessError.status).json({
          success: false,
          message: accessError.message,
          code: accessError.code,
        });
      }
    }

    // Build question-level breakdown
    const answersMap = {};
    result.attempt.answers.forEach(a => { answersMap[a.questionId] = a; });

    const breakdown = result.exam.examQuestions.map((eq) => {
      const q = eq.question;
      const studentAns = answersMap[q.id] || null;
      const correctOption = q.options.find(o => o.isCorrect);

      return {
        questionId: q.id,
        questionNumber: eq.questionNumber,
        questionText: q.questionText,
        questionType: q.questionType,
        marksAllocated: eq.marks,
        studentSelectedKey: studentAns ? studentAns.selectedOptionKey : null,
        studentAnswerText: studentAns ? studentAns.answerText : null,
        correctOptionKey: correctOption ? correctOption.optionKey : null,
        correctOptionText: correctOption ? correctOption.optionText : null,
        isCorrect: studentAns ? studentAns.isCorrect : false,
        marksAwarded: studentAns ? studentAns.marksAwarded : 0,
        explanation: q.explanation,
        options: q.options.map(o => ({
          id: o.id,
          optionKey: o.optionKey,
          optionText: o.optionText,
          isCorrect: o.isCorrect,
        })),
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          id: result.id,
          student: result.student,
          exam: {
            id: result.exam.id,
            title: result.exam.title,
            code: result.exam.examCode,
            totalMarks: result.totalMarks,
          },
          obtainedMarks: result.obtainedMarks,
          percentage: result.percentage,
          finalScore: result.finalScore,
          correctCount: result.correctCount,
          wrongCount: result.wrongCount,
          unansweredCount: result.unansweredCount,
          resultStatus: result.resultStatus,
          publishedAt: result.publishedAt,
          attempt: {
            attemptNumber: result.attempt.attemptNumber,
            startedAt: result.attempt.startedAt,
            submittedAt: result.attempt.submittedAt,
            submissionReason: result.attempt.submissionReason,
            violationCount: result.attempt.violationCount,
          },
        },
        breakdown,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Teacher/Admin: Grade subjective answers manually
 */
async function evaluateSubjectiveAnswer(req, res, next) {
  try {
    const { attemptId, questionId, studentAnswerId, feedback } = req.body;
    const rawAwarded = req.body.awardedMarks !== undefined ? req.body.awardedMarks : req.body.marksAwarded;

    const parsedAttemptId = parseInt(attemptId, 10);
    const parsedQuestionId = parseInt(questionId, 10);
    const marksNum = parseFloat(rawAwarded);

    if (!parsedAttemptId || isNaN(parsedAttemptId) || !parsedQuestionId || isNaN(parsedQuestionId) || rawAwarded === undefined || rawAwarded === null || isNaN(marksNum) || marksNum < 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid Attempt ID, Question ID, and non-negative awarded marks are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedStudentAnswerId = studentAnswerId ? parseInt(studentAnswerId, 10) : NaN;

    const resolvedAnswer = !isNaN(parsedStudentAnswerId) && parsedStudentAnswerId > 0
      ? await prisma.studentAnswer.findUnique({ where: { id: parsedStudentAnswerId } })
      : await prisma.studentAnswer.findFirst({
          where: { attemptId: parsedAttemptId, questionId: parsedQuestionId },
        });

    if (!resolvedAnswer || resolvedAnswer.attemptId !== parsedAttemptId || resolvedAnswer.questionId !== parsedQuestionId) {
      return res.status(404).json({
        success: false,
        message: 'Matching student answer record not found for this attempt and question.',
        code: 'STUDENT_ANSWER_NOT_FOUND',
      });
    }

    const attempt = await prisma.examAttempt.findUnique({
      where: { id: parsedAttemptId },
      include: {
        student: { select: { id: true, branchId: true } },
        exam: {
          include: {
            examQuestions: {
              where: { questionId: parsedQuestionId },
              select: { marks: true },
            },
          },
        },
      },
    });

    if (!attempt) {
      return res.status(404).json({ success: false, message: 'Exam attempt not found.', code: 'ATTEMPT_NOT_FOUND' });
    }

    // Branch & assignment authorization check
    const evalAccessError = await verifyStaffResultAccess({
      req,
      targetBranchId: attempt.student?.branchId,
      studentId: attempt.studentId,
      examId: attempt.examId,
    });
    if (evalAccessError) {
      return res.status(evalAccessError.status).json({
        success: false,
        message: evalAccessError.message,
        code: evalAccessError.code,
      });
    }

    const questionMeta = attempt.exam?.examQuestions?.[0] || await prisma.question.findUnique({
      where: { id: parsedQuestionId },
      select: { marks: true },
    });
    const maxMarks = parseFloat(questionMeta?.marks) || 10.00;
    if (marksNum > maxMarks) {
      return res.status(400).json({
        success: false,
        message: `Awarded marks (${marksNum}) cannot exceed maximum question marks (${maxMarks}).`,
        code: 'VALIDATION_ERROR',
      });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Update or create Subjective Evaluation
      const existingEval = await tx.subjectiveEvaluation.findFirst({
        where: { attemptId: parsedAttemptId, questionId: parsedQuestionId },
        orderBy: { id: 'desc' },
      });

      if (existingEval) {
        await tx.subjectiveEvaluation.update({
          where: { id: existingEval.id },
          data: {
            studentAnswerId: resolvedAnswer.id,
            maxMarks,
            awardedMarks: marksNum,
            feedback: feedback || null,
            evaluatedBy: req.user.id,
            evaluatedAt: new Date(),
          },
        });
      } else {
        await tx.subjectiveEvaluation.create({
          data: {
            attemptId: parsedAttemptId,
            questionId: parsedQuestionId,
            studentAnswerId: resolvedAnswer.id,
            maxMarks,
            awardedMarks: marksNum,
            feedback: feedback || null,
            evaluatedBy: req.user.id,
          },
        });
      }

      // 2. Update StudentAnswer record
      await tx.studentAnswer.update({
        where: { id: resolvedAnswer.id },
        data: { marksAwarded: marksNum },
      });

      // 3. Recalculate total result
      const allAnswers = await tx.studentAnswer.findMany({
        where: { attemptId: parsedAttemptId },
      });

      let updatedTotal = 0;
      allAnswers.forEach(a => {
        if (a.marksAwarded) updatedTotal += parseFloat(a.marksAwarded);
      });

      const totalMarks = parseFloat(attempt.totalMarks) || 100;
      const percentage = (updatedTotal / totalMarks) * 100;
      const passMarks = attempt.exam?.passMarks !== null && attempt.exam?.passMarks !== undefined
        ? parseFloat(attempt.exam.passMarks)
        : 40;

      const existingResult = await tx.result.findUnique({
        where: { attemptId: parsedAttemptId },
        select: { isPublished: true, publishedAt: true },
      });
      const explicitPublish = req.body.publishResult;
      const nextIsPublished = explicitPublish !== undefined
        ? (explicitPublish === true || explicitPublish === 'true')
        : (attempt.exam?.showImmediateResult !== false ? true : Boolean(existingResult?.isPublished));

      await tx.result.update({
        where: { attemptId: parsedAttemptId },
        data: {
          obtainedMarks: updatedTotal,
          finalScore: updatedTotal,
          percentage,
          resultStatus: updatedTotal >= passMarks ? 'PASSED' : 'FAILED',
          isPublished: nextIsPublished,
          publishedAt: nextIsPublished ? (existingResult?.publishedAt || new Date()) : null,
        },
      });
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'SUBJECTIVE_EVALUATED',
      entityType: 'EXAM_ATTEMPT',
      entityId: String(attemptId),
      afterState: { questionId, awardedMarks: marksNum },
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Subjective question evaluated and score recalculated.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Toggle Result Visibility (Publish / Show Marks or Unpublish / Hide Marks)
 * Accessible by SUPER_ADMIN, ADMIN, BRANCH_ADMIN, EXAM_CONTROLLER, and TEACHER (scoped)
 */
async function setResultVisibility(req, res, next) {
  try {
    const resultId = parseInt(req.params.id, 10);
    if (!resultId || isNaN(resultId)) {
      return res.status(400).json({ success: false, message: 'Invalid result ID.' });
    }

    const existing = await prisma.result.findUnique({
      where: { id: resultId },
      include: {
        student: { select: { id: true, userId: true, branchId: true, fullName: true } },
        exam: { select: { id: true, title: true } },
      },
    });
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Result not found.' });
    }

    const visAccessError = await verifyStaffResultAccess({
      req,
      targetBranchId: existing.student?.branchId,
      studentId: existing.studentId,
      examId: existing.examId,
    });
    if (visAccessError) {
      return res.status(visAccessError.status).json({
        success: false,
        message: visAccessError.message,
        code: visAccessError.code,
      });
    }

    const desiredPublish = req.path?.endsWith('/unpublish')
      ? false
      : req.path?.endsWith('/publish')
      ? true
      : req.body?.isPublished !== undefined
      ? (req.body.isPublished === true || req.body.isPublished === 'true')
      : !existing.isPublished;

    const updated = await prisma.result.update({
      where: { id: resultId },
      data: {
        isPublished: desiredPublish,
        publishedAt: desiredPublish ? new Date() : null,
      },
    });

    if (desiredPublish && !existing.isPublished && existing.student?.userId) {
      await prisma.notification.create({
        data: {
          userId: existing.student.userId,
          title: `Result Published: ${existing.exam?.title || 'Examination'}`,
          message: `Your marks for ${existing.exam?.title || 'your exam'} have been released by ${req.user.role.replace('_', ' ').toLowerCase()}.`,
          type: 'SUCCESS',
          link: '/student/results',
        },
      }).catch(() => {});
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: desiredPublish ? 'RESULT_PUBLISHED' : 'RESULT_HIDDEN',
      entityType: 'RESULT',
      entityId: String(resultId),
      branchId: existing.student?.branchId || undefined,
      afterState: { isPublished: desiredPublish },
      req,
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      message: desiredPublish
        ? 'Result published. Student can now view their marks.'
        : 'Result hidden. Student can no longer view their marks.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk Publish or Hide Marks for all Results of an Examination
 */
async function setExamResultsVisibility(req, res, next) {
  try {
    const examId = parseInt(req.params.examId, 10);
    if (!examId || isNaN(examId)) {
      return res.status(400).json({ success: false, message: 'Invalid exam ID.' });
    }
    const desiredPublish = req.body?.isPublished === true || req.body?.isPublished === 'true';

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, title: true, scope: true, branchId: true },
    });
    if (!exam) {
      return res.status(404).json({ success: false, message: 'Examination not found.' });
    }

    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId || req.user.teacherProfile?.branchId;
    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user.role)) {
      if (!userBranchId || (exam.scope === 'BRANCH' && exam.branchId && exam.branchId !== userBranchId)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Examination belongs to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    let where = { examId };
    if (req.user.role === 'BRANCH_ADMIN' && userBranchId) {
      where.student = { branchId: userBranchId };
    } else if (['TEACHER', 'EXAM_CONTROLLER'].includes(req.user.role)) {
      const assignedExam = req.user.role === 'EXAM_CONTROLLER'
        ? await prisma.examControllerAssignment.findUnique({
            where: { controllerId_examId: { controllerId: req.user.id, examId } },
          })
        : null;
      if (!assignedExam) {
        where.student = {
          staffAssignments: { some: { staffId: req.user.id } },
          ...(userBranchId ? { branchId: userBranchId } : {}),
        };
      } else if (userBranchId) {
        where.student = { branchId: userBranchId };
      }
    }

    const updateRes = await prisma.result.updateMany({
      where,
      data: {
        isPublished: desiredPublish,
        publishedAt: desiredPublish ? new Date() : null,
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: desiredPublish ? 'EXAM_RESULTS_PUBLISHED' : 'EXAM_RESULTS_HIDDEN',
      entityType: 'EXAM',
      entityId: String(examId),
      branchId: exam.branchId || undefined,
      afterState: { isPublished: desiredPublish, affectedCount: updateRes.count },
      req,
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      message: desiredPublish
        ? `Published marks for ${updateRes.count} candidate result(s).`
        : `Hidden marks for ${updateRes.count} candidate result(s).`,
      data: { count: updateRes.count, isPublished: desiredPublish },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a student exam result (ADMIN and SUPER_ADMIN only)
 */
async function deleteResult(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid result ID.' });
    }

    const existing = await prisma.result.findUnique({
      where: { id },
      include: {
        student: { select: { fullName: true, studentId: true, branchId: true } },
        exam: { select: { title: true, examCode: true } },
      },
    });

    if (!existing) {
      return res.status(404).json({ success: false, message: 'Result not found.' });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId);
    if (!isSuperAdmin && userBranchId && existing.student?.branchId && existing.student.branchId !== userBranchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You cannot delete results from another branch.',
        code: 'CROSS_BRANCH_DENIED',
      });
    }

    const timeOption = req.body?.timeOption || req.query?.timeOption || 'IMMEDIATE';
    const scheduledAt = req.body?.scheduledAt || req.query?.scheduledAt || null;
    const deletionReason = req.body?.reason || req.query?.reason || 'Administrative result deletion';

    if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.email,
        actorRole: req.user.role,
        action: 'RESULT_DELETION_SCHEDULED',
        entityType: 'RESULT',
        entityId: String(id),
        beforeState: {
          studentName: existing.student?.fullName,
          studentId: existing.student?.studentId,
          examTitle: existing.exam?.title,
          finalScore: existing.finalScore,
          timeOption,
          scheduledAt,
          deletionReason,
        },
        afterState: {
          status: 'SCHEDULED_FOR_DELETION',
          scheduledAt,
          timeOption,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Examination result for ${existing.student?.fullName || 'student'} scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
        data: { id, timeOption, scheduledAt, isScheduled: true },
      });
    }

    // Unlink any OMRResult referencing this resultId
    await prisma.oMRResult.updateMany({
      where: { resultId: id },
      data: { resultId: null },
    });

    await prisma.result.delete({
      where: { id },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'RESULT_DELETED',
      entityType: 'RESULT',
      entityId: String(id),
      beforeState: {
        studentName: existing.student?.fullName,
        studentId: existing.student?.studentId,
        examTitle: existing.exam?.title,
        finalScore: existing.finalScore,
        timeOption,
        deletionReason,
      },
      afterState: { deleted: true, deletedAt: new Date().toISOString() },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Result for ${existing.student?.fullName || 'student'} deleted successfully.`,
      data: { id, deletedAt: new Date().toISOString() },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllResults,
  getResultById,
  evaluateSubjectiveAnswer,
  publishResult: setResultVisibility,
  setResultVisibility,
  setExamResultsVisibility,
  deleteResult,
};
