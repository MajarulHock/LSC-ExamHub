// ============================================================
// LSC ExamHub - Authoritative Examination Engine Controller
// Server Authoritative Timing, Autosave, Anti-Cheat, Evaluation
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { syncStudentSubscriptions } = require('../subscriptions/subscription.service');
const { syncExamLifecycle } = require('../exams/exam.lifecycle');
const { generateTempSubscriptionId } = require('../../utils/idGenerator');

/**
 * Start Examination Attempt
 * Validates eligibility, computes authoritative expiration time,
 * randomizes questions/options, and strictly protects answer keys.
 */
async function startExam(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (!examId || isNaN(examId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid examination ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (!req.student) {
      return res.status(403).json({
        success: false,
        message: 'Only registered students can attempt examinations.',
        code: 'STUDENT_REQUIRED',
      });
    }

    if (req.student.approvalStatus !== 'ACTIVE') {
      return res.status(403).json({
        success: false,
        message: 'Your account is pending administrator approval.',
        code: 'REGISTRATION_PENDING',
      });
    }

    // Verify student has an active subscription for online examinations (promoting queued subscriptions if prior expired)
    await syncStudentSubscriptions(prisma, req.student.id);
    const nowCheck = new Date();
    const activeSubs = await prisma.subscription.findMany({
      where: {
        studentId: req.student.id,
        status: 'ACTIVE',
        endDate: { gte: nowCheck },
      },
      select: { id: true, planId: true },
    });
    const activeSub = activeSubs[0] || null;

    if (!activeSub) {
      // Check if student has an expired subscription or pending subscription
      const latestSub = await prisma.subscription.findFirst({
        where: { studentId: req.student.id },
        orderBy: { createdAt: 'desc' },
      });

      if (latestSub && (latestSub.status === 'EXPIRED' || (latestSub.endDate && latestSub.endDate < nowCheck))) {
        return res.status(403).json({
          success: false,
          message: 'Your online examination subscription has expired. Please renew your subscription to access exams.',
          code: 'SUBSCRIPTION_EXPIRED',
        });
      } else if (latestSub && latestSub.status === 'PENDING') {
        return res.status(403).json({
          success: false,
          message: 'Your exam subscription payment is pending administrator verification.',
          code: 'SUBSCRIPTION_PENDING',
          tempSubscriptionId: generateTempSubscriptionId(latestSub.id),
        });
      } else {
        return res.status(403).json({
          success: false,
          message: 'An active examination subscription is required to attempt online exams. You can subscribe from your dashboard.',
          code: 'SUBSCRIPTION_REQUIRED',
        });
      }
    }

    await syncExamLifecycle(prisma);

    // Fetch exam with security settings, assignments, and questions
    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        securitySetting: true,
        assignments: {
          select: { studentId: true, batchId: true },
        },
        examQuestions: {
          include: {
            question: {
              include: {
                options: {
                  orderBy: { sortOrder: 'asc' },
                },
              },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });

    if (!exam || exam.status === 'ARCHIVED') {
      return res.status(404).json({
        success: false,
        message: 'Examination not found or unavailable.',
        code: 'EXAM_NOT_FOUND',
      });
    }

    if (!['LIVE', 'SCHEDULED'].includes(exam.status)) {
      return res.status(403).json({
        success: false,
        message: 'This examination is not currently published for candidates.',
        code: 'EXAM_NOT_ACTIVE',
      });
    }

    // Strict Branch Isolation: branch-scoped exams may only be started by students of that branch
    if (exam.scope === 'BRANCH' && exam.branchId && req.student.branchId !== exam.branchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You cannot attempt an examination belonging to another branch.',
        code: 'CROSS_BRANCH_DENIED',
      });
    }

    // Strict Candidate Eligibility Validation (matches exam visibility rules)
    const activeEnrollments = await prisma.studentEnrollment.findMany({
      where: { studentId: req.student.id, status: 'ACTIVE' },
      select: { courseId: true },
    });
    const enrolledCourseIds = [
      ...new Set([
        ...(req.student.courseId ? [req.student.courseId] : []),
        ...activeEnrollments.map((e) => e.courseId),
      ]),
    ];
    const activePlanIds = activeSubs.map((s) => s.planId);
    const hasStudentAssignment = (exam.assignments || []).some((a) => a.studentId === req.student.id);
    const hasBatchAssignment = Boolean(
      req.student.batchId &&
      exam.candidateMode === 'COURSE' &&
      (exam.assignments || []).some((a) => a.batchId === req.student.batchId)
    );
    const matchesCourse =
      exam.candidateMode === 'COURSE' &&
      (!exam.courseId || enrolledCourseIds.includes(exam.courseId));
    const matchesPlan =
      exam.candidateMode === 'SUBSCRIPTION' &&
      (!exam.targetPlanId || activePlanIds.includes(exam.targetPlanId));

    if (!hasStudentAssignment && !hasBatchAssignment && !matchesCourse && !matchesPlan) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You are not assigned or enrolled for this examination.',
        code: 'EXAM_NOT_ASSIGNED',
      });
    }

    if (!exam.examQuestions || exam.examQuestions.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'This examination has no questions attached yet. Please ask your administrator to add questions.',
        code: 'EXAM_NO_QUESTIONS',
      });
    }

    const now = new Date();

    // Verify exam scheduling window
    if (exam.startAt && now < new Date(exam.startAt)) {
      return res.status(400).json({
        success: false,
        message: `This examination has not started yet. Starts at ${new Date(exam.startAt).toLocaleString()}`,
        code: 'EXAM_NOT_STARTED',
      });
    }

    if (exam.endAt && now > new Date(exam.endAt)) {
      return res.status(400).json({
        success: false,
        message: 'This examination window has ended.',
        code: 'EXAM_WINDOW_CLOSED',
      });
    }

    // Check existing attempts
    const existingAttempts = await prisma.examAttempt.findMany({
      where: {
        examId,
        studentId: req.student.id,
      },
      orderBy: { attemptNumber: 'desc' },
      include: { results: true },
    });

    // Check if there is an attempt currently in progress
    const activeAttempt = existingAttempts.find(a => a.status === 'IN_PROGRESS');
    if (activeAttempt) {
      // If within time limit, allow resume
      if (now < new Date(activeAttempt.expiresAt)) {
        return resumeAttemptResponse(activeAttempt, exam, req, res);
      } else {
        // Expired in progress attempt -> auto-finalize it
        await autoSubmitAttempt(activeAttempt.id, 'TIME_EXPIRED');
      }
    }

    // Check attempt limits & retake authorization
    if (existingAttempts.length >= exam.allowedAttempts) {
      // Check for an approved retake request
      const approvedRetake = await prisma.retakeRequest.findFirst({
        where: {
          examId,
          studentId: req.student.id,
          status: 'APPROVED',
        },
      });

      if (!approvedRetake) {
        return res.status(403).json({
          success: false,
          message: `Maximum attempt limit (${exam.allowedAttempts}) reached for this examination. You may request a retake.`,
          code: 'MAX_ATTEMPTS_EXCEEDED',
        });
      }

      // Mark retake as used
      await prisma.retakeRequest.update({
        where: { id: approvedRetake.id },
        data: { status: 'USED' },
      });
    }

    // Authoritative Server Timing Calculation
    const startedAt = new Date();
    const durationMs = exam.durationMinutes * 60 * 1000;
    const expiresAt = new Date(startedAt.getTime() + durationMs);

    const attemptNumber = existingAttempts.length + 1;
    const ipAddress = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    // Create Attempt
    const attempt = await prisma.examAttempt.create({
      data: {
        examId,
        studentId: req.student.id,
        attemptNumber,
        startedAt,
        expiresAt,
        status: 'IN_PROGRESS',
        totalMarks: exam.totalMarks,
        ipAddress: Array.isArray(ipAddress) ? ipAddress[0] : String(ipAddress),
        userAgent: String(userAgent).substring(0, 500),
      },
    });

    // Log start event
    await prisma.examEvent.create({
      data: {
        attemptId: attempt.id,
        studentId: req.student.id,
        eventType: 'EXAM_STARTED',
        metadata: JSON.stringify({ attemptNumber, startedAt, expiresAt }),
      },
    });

    return resumeAttemptResponse(attempt, exam, req, res);
  } catch (error) {
    next(error);
  }
}

/**
 * Helper to prepare sanitized questions and attempt payload
 * GUARANTEE: Never exposes isCorrect, explanation, or correct answers to student!
 */
async function resumeAttemptResponse(attempt, exam, req, res) {
  // Fetch existing answers for resume
  const existingAnswers = await prisma.studentAnswer.findMany({
    where: { attemptId: attempt.id },
  });

  const answersMap = {};
  existingAnswers.forEach((ans) => {
    answersMap[ans.questionId] = {
      selectedOptionId: ans.selectedOptionId,
      selectedOptionKey: ans.selectedOptionKey,
      answerText: ans.answerText,
      isMarkedForReview: ans.isMarkedForReview,
    };
  });

  // Prepare questions
  let rawQuestions = exam.examQuestions.map((eq) => eq.question);

  // Randomize questions if configured
  if (exam.questionRandomization) {
    rawQuestions = shuffleArray([...rawQuestions]);
  }

  // Sanitize each question strictly
  const sanitizedQuestions = rawQuestions.map((q, idx) => {
    let options = q.options.map((opt) => ({
      id: opt.id,
      optionKey: opt.optionKey,
      optionText: opt.optionText,
      optionImage: opt.optionImage,
      // ABSOLUTELY NO isCorrect HERE!
    }));

    if (exam.optionRandomization && q.questionType.startsWith('MCQ')) {
      options = shuffleArray(options);
    }

    return {
      id: q.id,
      questionNumber: idx + 1,
      questionCode: q.questionCode,
      questionType: q.questionType,
      questionText: q.questionText,
      questionImage: q.questionImage,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      options,
      currentAnswer: answersMap[q.id] || null,
    };
  });

  const now = new Date();
  const serverRemainingSeconds = Math.max(0, Math.floor((new Date(attempt.expiresAt) - now) / 1000));

  return res.status(200).json({
    success: true,
    message: 'Examination session initialized.',
    data: {
      attemptId: attempt.id,
      exam: {
        id: exam.id,
        title: exam.title,
        examCode: exam.examCode,
        durationMinutes: exam.durationMinutes,
        totalMarks: exam.totalMarks,
        instructions: exam.instructions,
      },
      timing: {
        startedAt: attempt.startedAt,
        expiresAt: attempt.expiresAt,
        serverRemainingSeconds,
      },
      security: exam.securitySetting || {
        fullscreenRequired: true,
        maxViolations: 3,
        autoSubmitOnViolation: true,
      },
      currentViolations: attempt.violationCount,
      questions: sanitizedQuestions,
    },
  });
}

/**
 * Debounced Autosave API
 */
async function saveAnswer(req, res, next) {
  try {
    const attemptId = parseInt(req.params.id, 10);
    if (!attemptId || isNaN(attemptId)) {
      return res.status(400).json({ success: false, message: 'Invalid attempt ID.', code: 'VALIDATION_ERROR' });
    }
    const { questionId, selectedOptionId, selectedOptionKey, answerText, isMarkedForReview } = req.body;

    const attempt = await prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: {
          include: {
            examQuestions: { select: { questionId: true } },
          },
        },
      },
    });

    if (!attempt || attempt.studentId !== req.student?.id) {
      return res.status(403).json({
        success: false,
        message: 'Invalid examination attempt.',
        code: 'INVALID_ATTEMPT',
      });
    }

    if (attempt.status !== 'IN_PROGRESS') {
      return res.status(400).json({
        success: false,
        message: 'This examination attempt is already closed.',
        code: 'ATTEMPT_CLOSED',
      });
    }

    // Authoritative Server Expiration Check
    const now = new Date();
    if (now > new Date(attempt.expiresAt)) {
      await autoSubmitAttempt(attemptId, 'TIME_EXPIRED');
      return res.status(400).json({
        success: false,
        message: 'Examination time has expired. Your attempt has been automatically submitted.',
        code: 'EXAM_EXPIRED',
        data: { autoSubmitted: true },
      });
    }

    const qId = parseInt(questionId, 10);
    const examQSet = new Set((attempt.exam?.examQuestions || []).map((eq) => eq.questionId));
    if (!qId || isNaN(qId) || !examQSet.has(qId)) {
      return res.status(400).json({
        success: false,
        message: 'The submitted question does not belong to this examination.',
        code: 'QUESTION_NOT_IN_EXAM',
      });
    }

    let resolvedOptionId = null;
    if (selectedOptionId !== undefined && selectedOptionId !== null && selectedOptionId !== '') {
      const optId = parseInt(selectedOptionId, 10);
      if (isNaN(optId) || optId <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid option ID.', code: 'INVALID_OPTION' });
      }
      const optionExists = await prisma.questionOption.findFirst({
        where: { id: optId, questionId: qId },
        select: { id: true },
      });
      if (!optionExists) {
        return res.status(400).json({
          success: false,
          message: 'Selected option does not belong to this question.',
          code: 'INVALID_OPTION',
        });
      }
      resolvedOptionId = optId;
    }

    const saved = await prisma.studentAnswer.upsert({
      where: {
        attemptId_questionId: {
          attemptId,
          questionId: qId,
        },
      },
      update: {
        selectedOptionId: resolvedOptionId,
        selectedOptionKey: selectedOptionKey || null,
        answerText: answerText !== undefined ? answerText : undefined,
        isMarkedForReview: isMarkedForReview === true,
        updatedAt: now,
      },
      create: {
        attemptId,
        questionId: qId,
        selectedOptionId: resolvedOptionId,
        selectedOptionKey: selectedOptionKey || null,
        answerText: answerText || null,
        isMarkedForReview: isMarkedForReview === true,
        answeredAt: now,
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Answer autosaved.',
      data: {
        questionId: saved.questionId,
        savedAt: saved.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Record Security Violation Signals (tab switch, window blur, fullscreen exit)
 */
async function recordSecurityEvent(req, res, next) {
  try {
    const attemptId = parseInt(req.params.id, 10);
    if (!attemptId || isNaN(attemptId)) {
      return res.status(400).json({ success: false, message: 'Invalid attempt ID.', code: 'VALIDATION_ERROR' });
    }
    const { eventType, metadata } = req.body;

    const attempt = await prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: { include: { securitySetting: true } },
      },
    });

    if (!attempt || attempt.studentId !== req.student.id) {
      return res.status(403).json({ success: false, message: 'Invalid attempt.' });
    }

    if (attempt.status !== 'IN_PROGRESS') {
      return res.status(200).json({ success: true, message: 'Attempt already closed.' });
    }

    const ipAddress = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '127.0.0.1';
    const userAgent = req.headers['user-agent'] || '';

    // Record violation event
    await prisma.examEvent.create({
      data: {
        attemptId,
        studentId: req.student.id,
        eventType: eventType || 'UNSPECIFIED_EVENT',
        metadata: typeof metadata === 'object' ? JSON.stringify(metadata) : metadata,
        ipAddress: Array.isArray(ipAddress) ? ipAddress[0] : String(ipAddress),
        userAgent: String(userAgent).substring(0, 500),
      },
    });

    const newViolationCount = attempt.violationCount + 1;
    const securitySetting = attempt.exam.securitySetting;
    const maxViolations = securitySetting?.maxViolations || 3;
    const autoSubmit = securitySetting?.autoSubmitOnViolation !== false;

    // Check if violation limit exceeded
    if (newViolationCount >= maxViolations && autoSubmit) {
      const autoOutput = await autoSubmitAttempt(attemptId, 'SECURITY_VIOLATION');

      return res.status(200).json({
        success: true,
        message: 'Security policy violation limit exceeded. Examination automatically submitted.',
        data: {
          autoSubmitted: true,
          violationCount: newViolationCount,
          reason: 'SECURITY_VIOLATION',
          resultPublished: Boolean(autoOutput?.result?.isPublished),
        },
      });
    }

    // Update violation count
    await prisma.examAttempt.update({
      where: { id: attemptId },
      data: { violationCount: newViolationCount },
    });

    return res.status(200).json({
      success: true,
      message: 'Security signal recorded.',
      data: {
        violationCount: newViolationCount,
        maxViolations,
        autoSubmitted: false,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Manual Student Exam Submission
 */
async function submitExam(req, res, next) {
  try {
    const attemptId = parseInt(req.params.id, 10);
    if (!attemptId || isNaN(attemptId)) {
      return res.status(400).json({ success: false, message: 'Invalid attempt ID.', code: 'VALIDATION_ERROR' });
    }

    const attempt = await prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: {
          include: {
            examQuestions: {
              include: {
                question: {
                  include: { options: true },
                },
              },
            },
          },
        },
      },
    });

    if (!attempt || attempt.studentId !== req.student.id) {
      return res.status(403).json({ success: false, message: 'Invalid attempt.' });
    }

    if (attempt.status !== 'IN_PROGRESS') {
      return res.status(400).json({
        success: false,
        message: 'Exam has already been submitted.',
        code: 'ALREADY_SUBMITTED',
      });
    }

    const evalOutput = await evaluateAndFinalizeAttempt(attempt, 'MANUAL');

    await recordAudit({
      actorId: req.user.id,
      actorName: req.student.fullName,
      actorRole: 'STUDENT',
      action: 'EXAM_SUBMITTED',
      entityType: 'EXAM_ATTEMPT',
      entityId: String(attempt.id),
      afterState: { score: evalOutput.score, percentage: evalOutput.percentage, resultPublished: evalOutput.resultPublished },
      req,
    });

    const isPublished = Boolean(evalOutput.result?.isPublished);
    const safePayload = isPublished
      ? evalOutput
      : {
          attempt: {
            id: evalOutput.attempt.id,
            examId: evalOutput.attempt.examId,
            attemptNumber: evalOutput.attempt.attemptNumber,
            startedAt: evalOutput.attempt.startedAt,
            submittedAt: evalOutput.attempt.submittedAt,
            status: evalOutput.attempt.status,
            submissionReason: evalOutput.attempt.submissionReason,
          },
          result: {
            id: evalOutput.result.id,
            isPublished: false,
            resultStatus: 'PENDING_REVIEW',
          },
          score: null,
          percentage: null,
          correctCount: null,
          wrongCount: null,
          unansweredCount: null,
          resultPublished: false,
          resultStatus: 'PENDING_REVIEW',
        };

    return res.status(200).json({
      success: true,
      message: isPublished
        ? 'Examination submitted and evaluated successfully.'
        : 'Examination submitted successfully. Results and marks are awaiting review by your Exam Controller or Teacher.',
      data: safePayload,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Authoritative Server-side Evaluation & Submission Routine
 */
async function autoSubmitAttempt(attemptId, reason) {
  const attempt = await prisma.examAttempt.findUnique({
    where: { id: attemptId },
    include: {
      exam: {
        include: {
          examQuestions: {
            include: {
              question: {
                include: { options: true },
              },
            },
          },
        },
      },
    },
  });

  if (!attempt || attempt.status !== 'IN_PROGRESS') {
    return null;
  }

  return await evaluateAndFinalizeAttempt(attempt, reason);
}

/**
 * Core Evaluation Algorithm
 */
async function evaluateAndFinalizeAttempt(attempt, submissionReason) {
  const now = new Date();
  const exam = attempt.exam;
  const answers = await prisma.studentAnswer.findMany({
    where: { attemptId: attempt.id },
  });

  const answersMap = {};
  answers.forEach(a => { answersMap[a.questionId] = a; });

  let correctCount = 0;
  let wrongCount = 0;
  let unansweredCount = 0;
  let totalScore = 0;
  let hasSubjective = false;
  const answerGradeUpdates = [];

  for (const eq of exam.examQuestions) {
    const question = eq.question;
    const studentAnswer = answersMap[question.id];

    if (question.questionType.startsWith('MCQ') || question.questionType === 'TRUE_FALSE') {
      if (!studentAnswer || !studentAnswer.selectedOptionId) {
        unansweredCount++;
      } else {
        const selectedOption = question.options.find(o => o.id === studentAnswer.selectedOptionId);
        if (selectedOption && selectedOption.isCorrect) {
          correctCount++;
          const marks = parseFloat(eq.marks);
          totalScore += marks;
          answerGradeUpdates.push({ id: studentAnswer.id, isCorrect: true, marksAwarded: marks });
        } else {
          wrongCount++;
          const negative = exam.negativeMarking ? parseFloat(eq.negativeMarks) : 0;
          totalScore -= negative;
          answerGradeUpdates.push({ id: studentAnswer.id, isCorrect: false, marksAwarded: -negative });
        }
      }
    } else {
      // Subjective question
      hasSubjective = true;
      if (!studentAnswer || !studentAnswer.answerText || studentAnswer.answerText.trim() === '') {
        unansweredCount++;
      }
    }
  }

  // Ensure score doesn't fall below 0
  const finalScore = Math.max(0, totalScore);
  const totalMarksNum = parseFloat(exam.totalMarks) || 1;
  const percentage = Math.min(100, Math.max(0, (finalScore / totalMarksNum) * 100));
  const passMarksNum = parseFloat(exam.passMarks) || 0;
  const resultStatus = finalScore >= passMarksNum ? 'PASSED' : 'FAILED';

  return await prisma.$transaction(async (tx) => {
    if (answerGradeUpdates.length > 0) {
      await Promise.all(
        answerGradeUpdates.map((u) =>
          tx.studentAnswer.update({
            where: { id: u.id },
            data: { isCorrect: u.isCorrect, marksAwarded: u.marksAwarded },
          })
        )
      );
    }
    // 1. Lock Attempt
    const updatedAttempt = await tx.examAttempt.update({
      where: { id: attempt.id },
      data: {
        status: submissionReason === 'MANUAL' ? 'SUBMITTED' : 'AUTO_SUBMITTED',
        submissionReason,
        submittedAt: now,
        score: finalScore,
        percentage,
        correctCount,
        wrongCount,
        unansweredCount,
      },
    });

    const allowImmediatePublish = exam.showImmediateResult !== false && !hasSubjective;

    // 2. Create or Upsert Result
    const result = await tx.result.upsert({
      where: { attemptId: attempt.id },
      update: {
        obtainedMarks: finalScore,
        totalMarks: exam.totalMarks,
        percentage,
        correctCount,
        wrongCount,
        unansweredCount,
        finalScore,
        resultStatus: hasSubjective ? 'UNDER_REVIEW' : resultStatus,
        isPublished: allowImmediatePublish,
        publishedAt: allowImmediatePublish ? now : null,
      },
      create: {
        attemptId: attempt.id,
        studentId: attempt.studentId,
        examId: exam.id,
        obtainedMarks: finalScore,
        totalMarks: exam.totalMarks,
        percentage,
        correctCount,
        wrongCount,
        unansweredCount,
        finalScore,
        resultStatus: hasSubjective ? 'UNDER_REVIEW' : resultStatus,
        isPublished: allowImmediatePublish,
        publishedAt: allowImmediatePublish ? now : null,
      },
    });

    // 3. Notify Student (never expose hidden marks if immediate result is disabled)
    const student = await tx.studentProfile.findUnique({
      where: { id: attempt.studentId },
      select: { userId: true },
    });

    if (student) {
      await tx.notification.create({
        data: {
          userId: student.userId,
          title: `Exam Submitted: ${exam.title}`,
          message: hasSubjective
            ? `Your exam has been submitted. Answers are undergoing evaluation by your faculty.`
            : allowImmediatePublish
            ? `Your result: ${finalScore}/${exam.totalMarks} (${percentage.toFixed(1)}%) - ${resultStatus}.`
            : `Your exam submission has been recorded. Marks will be visible once released by your Exam Controller or Teacher.`,
          type: allowImmediatePublish && resultStatus === 'PASSED' ? 'SUCCESS' : 'INFO',
          link: `/student/results`,
        },
      });
    }

    return {
      attempt: updatedAttempt,
      result,
      score: finalScore,
      percentage: Number(percentage.toFixed(2)),
      correctCount,
      wrongCount,
      unansweredCount,
      resultPublished: allowImmediatePublish,
      resultStatus: hasSubjective ? 'UNDER_REVIEW' : resultStatus,
    };
  });
}

// Utility: Fisher-Yates array shuffler
function shuffleArray(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

module.exports = {
  startExam,
  saveAnswer,
  recordSecurityEvent,
  submitExam,
};
