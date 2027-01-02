// ============================================================
// LSC ExamHub - Examination Management Controller
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const bulkImportService = require('../bulk/bulkImport.service');
const { generateExamCode } = require('../../utils/idGenerator');
const {
  syncExamLifecycle,
  resolveInitialExamStatus,
  getStudentExamEligibility,
} = require('./exam.lifecycle');
const {
  buildBranchConductedCoursesWhere,
  isCourseAllowedForBranch,
} = require('../branches/branchCourse.service');
const { invalidateNamespace } = require('../../utils/cacheService');

function resolveActorBranchId(user) {
  if (!user) return null;
  return (
    user.branchId ||
    user.staffProfile?.branchId ||
    user.teacherProfile?.branchId ||
    user.studentProfile?.branchId ||
    user.adminProfile?.branchId ||
    null
  );
}

/**
 * Get all exams with role-based filtering
 */
async function getAllExams(req, res, next) {
  try {
    await syncExamLifecycle(prisma);
    const isStudent = req.user.role === 'STUDENT';
    const status = req.query.status || undefined;
    const isExamController = req.user.role === 'EXAM_CONTROLLER';
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const isGlobalAdmin = isSuperAdmin || req.user.role === 'ADMIN';
    const userBranchId = resolveActorBranchId(req.user);

    let where = {};

    const buildBranchExamVisibilityWhere = async (bId) => {
      const branchCourseScope = await buildBranchConductedCoursesWhere(prisma, bId);
      const orClauses = [{ branchId: bId }];
      if (!branchCourseScope.isRestricted) {
        orClauses.push({ scope: 'GLOBAL', branchId: null });
      } else if (branchCourseScope.assignedGlobalCourseIds.length > 0) {
        orClauses.push({
          scope: 'GLOBAL',
          branchId: null,
          courseId: { in: branchCourseScope.assignedGlobalCourseIds },
        });
      }
      return { OR: orClauses };
    };

    if (isStudent && req.student) {
      const { orConditions } = await getStudentExamEligibility(req.student, prisma);

      // Students only see published / live / ended exams matching their course, subscription model, or direct assignment
      where = {
        status: status && ['LIVE', 'SCHEDULED', 'ENDED'].includes(status)
          ? status
          : { in: ['LIVE', 'SCHEDULED', 'ENDED'] },
        OR: orConditions,
      };
      if (req.student.branchId) {
        where.AND = [await buildBranchExamVisibilityWhere(req.student.branchId)];
      }
    } else if (isExamController) {
      if (!userBranchId) {
        where = {
          controllerAssignments: {
            some: { controllerId: req.user.id },
          },
          ...(status ? { status } : {}),
        };
      } else {
        where = {
          controllerAssignments: {
            some: { controllerId: req.user.id },
          },
          ...(status ? { status } : {}),
          AND: [await buildBranchExamVisibilityWhere(userBranchId)],
        };
      }
    } else if (!isGlobalAdmin) {
      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Account is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      where = {
        ...(await buildBranchExamVisibilityWhere(userBranchId)),
        ...(status ? { status } : {}),
      };
    } else {
      if (status) where.status = status;
      if (req.query.branchId === 'GLOBAL') {
        where.scope = 'GLOBAL';
        where.branchId = null;
      } else if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        where.branchId = parseInt(req.query.branchId, 10);
      }
    }

    const exams = await prisma.exam.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, name: true, code: true } },
        subject: { select: { id: true, name: true, code: true } },
        securitySetting: true,
        controllerAssignments: {
          include: {
            assignedBy: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
            controller: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
          },
        },
        _count: {
          select: { examQuestions: true, attempts: true, assignments: true },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: 'Exams retrieved successfully.',
      data: exams,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get exam details (Safe for student: hides answer keys and questions before start)
 */
async function getExamById(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (!examId || isNaN(examId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid examination ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    // If Exam Controller, verify assignment
    if (req.user.role === 'EXAM_CONTROLLER') {
      const assignment = await prisma.examControllerAssignment.findUnique({
        where: {
          controllerId_examId: {
            controllerId: req.user.id,
            examId,
          },
        },
      });

      if (!assignment) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You are not assigned to this examination.',
          code: 'EXAM_NOT_ASSIGNED',
        });
      }
    }

    if (req.user.role === 'STUDENT' && req.student) {
      await syncExamLifecycle(prisma);
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        course: true,
        subject: true,
        securitySetting: true,
        controllerAssignments: {
          include: {
            assignedBy: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
            controller: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
          },
        },
        examQuestions: {
          include: {
            question: {
              select: {
                id: true,
                questionCode: true,
                questionType: true,
                questionText: true,
                marks: true,
                negativeMarks: true,
                // Do NOT include options or isCorrect in general detail endpoint
              },
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
        assignments: {
          select: {
            id: true,
            studentId: true,
            batchId: true,
            status: true,
          },
        },
        _count: {
          select: { attempts: true, assignments: true },
        },
      },
    });

    if (!exam) {
      return res.status(404).json({
        success: false,
        message: 'Examination not found.',
        code: 'EXAM_NOT_FOUND',
      });
    }

    // Branch Boundary & IDOR Check
    const isGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = resolveActorBranchId(req.user);
    if (!isGlobalAdmin) {
      if (exam.branchId && exam.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. This examination belongs to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (exam.scope === 'GLOBAL' && userBranchId) {
        if (!exam.course) {
          const branchScope = await buildBranchConductedCoursesWhere(prisma, userBranchId);
          if (branchScope.isRestricted) {
            return res.status(403).json({
              success: false,
              message: 'Access denied. This examination is not offered by your branch.',
              code: 'CROSS_BRANCH_DENIED',
            });
          }
        } else {
          const allowedCheck = await isCourseAllowedForBranch(prisma, userBranchId, exam.course);
          if (!allowedCheck.allowed) {
            return res.status(403).json({
              success: false,
              message: allowedCheck.reason || 'Access denied. This examination is not offered by your branch.',
              code: 'CROSS_BRANCH_DENIED',
            });
          }
        }
      }
    }

    // If student, verify exam is live/published, student is eligible, check attempts, and strip question stems & other students' assignments
    let studentAttemptInfo = null;
    let safeExam = exam;
    if (req.user.role === 'STUDENT' && req.student) {
      if (!['LIVE', 'SCHEDULED', 'ENDED'].includes(exam.status)) {
        return res.status(403).json({
          success: false,
          message: 'This examination is not currently available.',
          code: 'EXAM_NOT_ACTIVE',
        });
      }

      const [activeSubs, studentEnrollments] = await Promise.all([
        prisma.subscription.findMany({
          where: { studentId: req.student.id, status: 'ACTIVE', endDate: { gte: new Date() } },
          select: { planId: true },
        }),
        prisma.studentEnrollment.findMany({
          where: { studentId: req.student.id, status: 'ACTIVE' },
          select: { courseId: true },
        }),
      ]);
      const activePlanIds = activeSubs.map((s) => s.planId);
      const enrolledCourseIds = [
        ...new Set([
          ...(req.student.courseId ? [req.student.courseId] : []),
          ...studentEnrollments.map((e) => e.courseId),
        ]),
      ];

      const hasStudentAssignment = (exam.assignments || []).some((a) => a.studentId === req.student.id);
      const hasBatchAssignment = Boolean(
        req.student.batchId &&
        exam.candidateMode === 'COURSE' &&
        (exam.assignments || []).some((a) => a.batchId === req.student.batchId)
      );
      const matchesCourse = exam.candidateMode === 'COURSE' && (!exam.courseId || enrolledCourseIds.includes(exam.courseId));
      const matchesPlan = exam.candidateMode === 'SUBSCRIPTION' && (!exam.targetPlanId || activePlanIds.includes(exam.targetPlanId));

      if (!hasStudentAssignment && !hasBatchAssignment && !matchesCourse && !matchesPlan) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You are not assigned or enrolled for this examination.',
          code: 'EXAM_NOT_ASSIGNED',
        });
      }

      const attempts = await prisma.examAttempt.findMany({
        where: { examId, studentId: req.student.id },
        orderBy: { attemptNumber: 'desc' },
        include: { results: true },
      });
      const rawLastAttempt = attempts[0] || null;
      let safeLastAttempt = rawLastAttempt;
      if (rawLastAttempt) {
        const hasPublishedResult = Array.isArray(rawLastAttempt.results) && rawLastAttempt.results.some((r) => r.isPublished);
        if (!hasPublishedResult) {
          safeLastAttempt = {
            id: rawLastAttempt.id,
            examId: rawLastAttempt.examId,
            attemptNumber: rawLastAttempt.attemptNumber,
            startedAt: rawLastAttempt.startedAt,
            expiresAt: rawLastAttempt.expiresAt,
            submittedAt: rawLastAttempt.submittedAt,
            status: rawLastAttempt.status,
            submissionReason: rawLastAttempt.submissionReason,
            score: null,
            percentage: null,
            correctCount: null,
            wrongCount: null,
            unansweredCount: null,
            results: (rawLastAttempt.results || []).map((r) => ({
              id: r.id,
              isPublished: false,
              resultStatus: 'PENDING_REVIEW',
            })),
          };
        }
      }
      studentAttemptInfo = {
        totalAttempts: attempts.length,
        allowedAttempts: exam.allowedAttempts,
        canAttempt: attempts.length < exam.allowedAttempts,
        lastAttempt: safeLastAttempt,
      };

      // Do not expose raw questions or peer assignment IDs prior to attempt start
      const { examQuestions, assignments, controllerAssignments, ...publicExamFields } = exam;
      safeExam = publicExamFields;
    }

    return res.status(200).json({
      success: true,
      message: 'Exam details retrieved.',
      data: {
        exam: safeExam,
        studentAttemptInfo,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a new examination (Wizard: Basic info, Schedule, Rules, Security, Questions)
 */
async function createExam(req, res, next) {
  try {
    const {
      title,
      description,
      instructions,
      courseId,
      subjectId,
      durationMinutes,
      totalMarks,
      passMarks,
      negativeMarking,
      questionRandomization,
      optionRandomization,
      showImmediateResult,
      allowedAttempts,
      startAt,
      endAt,
      securitySetting,
      selectedQuestions,
      candidateMode = 'COURSE',
      targetPlanId,
      selectedStudentIds,
    } = req.body;

    const parsedDuration = parseInt(durationMinutes, 10);
    if (!title || !parsedDuration || isNaN(parsedDuration) || parsedDuration < 1) {
      return res.status(400).json({
        success: false,
        message: 'Exam title and positive duration in minutes are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedStartAt = startAt ? new Date(startAt) : null;
    const parsedEndAt = endAt ? new Date(endAt) : null;
    if (parsedStartAt && isNaN(parsedStartAt.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid window start date/time.',
        code: 'VALIDATION_ERROR',
      });
    }
    if (parsedEndAt && isNaN(parsedEndAt.getTime())) {
      return res.status(400).json({
        success: false,
        message: 'Invalid window expiration date/time.',
        code: 'VALIDATION_ERROR',
      });
    }
    if (parsedStartAt && parsedEndAt) {
      const minEndMs = parsedStartAt.getTime() + parsedDuration * 60 * 1000;
      if (parsedEndAt.getTime() < minEndMs) {
        return res.status(400).json({
          success: false,
          message: `Window expiration date/time cannot be less than the official duration (${parsedDuration} minutes after start date/time).`,
          code: 'VALIDATION_ERROR',
        });
      }
    }

    const isExamController = req.user.role === 'EXAM_CONTROLLER';
    const isGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const isBranchAdmin = req.user.role === 'BRANCH_ADMIN';
    const userBranchId = resolveActorBranchId(req.user);

    let scope = 'GLOBAL';
    let branchId = null;

    if (!isGlobalAdmin) {
      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Branch assignment is required to create an examination.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      scope = 'BRANCH';
      branchId = userBranchId;
    } else {
      scope = req.body.scope === 'BRANCH' ? 'BRANCH' : 'GLOBAL';
      branchId = scope === 'BRANCH' ? (req.body.branchId ? parseInt(req.body.branchId, 10) : null) : null;
    }

    if (courseId && !isNaN(parseInt(courseId, 10))) {
      const targetCourse = await prisma.course.findUnique({ where: { id: parseInt(courseId, 10) } });
      if (!targetCourse) {
        return res.status(404).json({ success: false, message: 'Selected course not found.', code: 'COURSE_NOT_FOUND' });
      }
      if (!isGlobalAdmin && userBranchId) {
        const allowedCheck = await isCourseAllowedForBranch(prisma, userBranchId, targetCourse);
        if (!allowedCheck.allowed) {
          return res.status(403).json({
            success: false,
            message: allowedCheck.reason || 'Access denied. You can only create exams for courses offered by your branch.',
            code: 'CROSS_BRANCH_DENIED',
          });
        }
      }
    }

    const newExam = await prisma.$transaction(async (tx) => {
      const examCode = await generateExamCode(tx);

      // Validate course and subject foreign keys safely
      let validCourseId = null;
      if (courseId && !isNaN(parseInt(courseId, 10))) {
        const c = await tx.course.findUnique({ where: { id: parseInt(courseId, 10) } });
        if (c) validCourseId = c.id;
      }

      let validSubjectId = null;
      if (subjectId && !isNaN(parseInt(subjectId, 10))) {
        const s = await tx.subject.findUnique({ where: { id: parseInt(subjectId, 10) } });
        if (s) validSubjectId = s.id;
      }

      // Deduplicate and validate question IDs to prevent unique constraint (examId, questionId) violations
      const validExamQuestions = [];
      if (selectedQuestions && Array.isArray(selectedQuestions) && selectedQuestions.length > 0) {
        const seenQIds = new Set();
        for (const item of selectedQuestions) {
          const qId = parseInt(item.questionId, 10);
          if (!isNaN(qId) && !seenQIds.has(qId)) {
            seenQIds.add(qId);
            validExamQuestions.push({
              questionId: qId,
              questionNumber: validExamQuestions.length + 1,
              marks: item.marks ? parseFloat(item.marks) : 1.00,
              negativeMarks: item.negativeMarks ? parseFloat(item.negativeMarks) : 0.00,
              sortOrder: validExamQuestions.length + 1,
            });
          }
        }
      }

      // Ensure passMarks is not greater than the total marks
      const resolvedTotalMarks = totalMarks ? parseFloat(totalMarks) : (validExamQuestions.length > 0 ? validExamQuestions.reduce((sum, q) => sum + (parseFloat(q.marks) || 1), 0) : 100.00);
      let resolvedPassMarks = passMarks ? parseFloat(passMarks) : 40.00;
      if (resolvedTotalMarks > 0 && resolvedPassMarks > resolvedTotalMarks) {
        resolvedPassMarks = resolvedTotalMarks;
      }

      const resolvedCandidateMode = ['COURSE', 'SUBSCRIPTION', 'SELECTED_STUDENTS'].includes(candidateMode)
        ? candidateMode
        : 'COURSE';
      const resolvedTargetPlanId = resolvedCandidateMode === 'SUBSCRIPTION' && targetPlanId && !isNaN(parseInt(targetPlanId, 10))
        ? parseInt(targetPlanId, 10)
        : null;

      // Validate explicit student assignments when candidateMode is SELECTED_STUDENTS
      const validStudentAssignments = [];
      if (resolvedCandidateMode === 'SELECTED_STUDENTS' && Array.isArray(selectedStudentIds) && selectedStudentIds.length > 0) {
        const uniqueSIds = [...new Set(selectedStudentIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id)))];
        if (uniqueSIds.length > 0) {
          const validStudents = await tx.studentProfile.findMany({
            where: {
              id: { in: uniqueSIds },
              ...(branchId ? { branchId } : {}),
            },
            select: { id: true },
          });
          for (const st of validStudents) {
            validStudentAssignments.push({
              studentId: st.id,
              status: 'ASSIGNED',
            });
          }
        }
      }

      const exam = await tx.exam.create({
        data: {
          examCode,
          title: title.trim(),
          description,
          instructions,
          scope,
          branchId,
          courseId: validCourseId,
          subjectId: validSubjectId,
          candidateMode: resolvedCandidateMode,
          targetPlanId: resolvedTargetPlanId,
          durationMinutes: parseInt(durationMinutes, 10),
          totalMarks: resolvedTotalMarks,
          passMarks: resolvedPassMarks,
          negativeMarking: negativeMarking === true || negativeMarking === 'true',
          questionRandomization: questionRandomization !== false,
          optionRandomization: optionRandomization !== false,
          showImmediateResult: showImmediateResult !== false && showImmediateResult !== 'false',
          allowedAttempts: allowedAttempts ? parseInt(allowedAttempts, 10) : 1,
          startAt: parsedStartAt,
          endAt: parsedEndAt,
          status: resolveInitialExamStatus({
            requestedStatus: req.body.status,
            startAt,
            endAt,
            isExamController,
          }),
          createdBy: req.user.id,
          securitySetting: {
            create: {
              fullscreenRequired: securitySetting?.fullscreenRequired !== false,
              tabSwitchDetection: securitySetting?.tabSwitchDetection !== false,
              windowBlurDetection: securitySetting?.windowBlurDetection !== false,
              copyDisabled: securitySetting?.copyDisabled !== false,
              pasteDisabled: securitySetting?.pasteDisabled !== false,
              contextMenuDisabled: securitySetting?.contextMenuDisabled !== false,
              maxViolations: securitySetting?.maxViolations ? parseInt(securitySetting.maxViolations, 10) : 3,
              autoSubmitOnViolation: securitySetting?.autoSubmitOnViolation !== false,
            },
          },
          examQuestions: validExamQuestions.length > 0 ? {
            create: validExamQuestions,
          } : undefined,
          assignments: validStudentAssignments.length > 0 ? {
            create: validStudentAssignments,
          } : undefined,
        },
        include: {
          securitySetting: true,
          examQuestions: true,
          assignments: true,
        },
      });

      return exam;
    });

    const creatorName = req.user.adminProfile?.fullName || req.user.email;

    if (isExamController) {
      // Notify Super Admins and Admins about the allocation request
      const adminUsers = await prisma.user.findMany({
        where: { role: { in: ['SUPER_ADMIN', 'ADMIN'] }, status: 'ACTIVE' },
        select: { id: true },
      });

      if (adminUsers.length > 0) {
        await prisma.notification.createMany({
          data: adminUsers.map((a) => ({
            userId: a.id,
            title: 'Exam Allocation Requested',
            message: `Exam Controller ${creatorName} prepared exam "${newExam.title}" with questions and requested allocation.`,
            type: 'INFO',
            link: '/admin/assignments',
          })),
        });
      }
    }

    const auditAction = (scope === 'BRANCH' || isBranchAdmin) ? 'BRANCH_EXAM_CREATED' : (isExamController ? 'EXAM_ALLOCATION_REQUESTED' : 'EXAM_CREATED');
    await recordAudit({
      actorId: req.user.id,
      actorName: creatorName,
      actorRole: req.user.role,
      action: auditAction,
      entityType: 'EXAM',
      entityId: newExam.examCode,
      branchId: branchId || undefined,
      afterState: { id: newExam.id, code: newExam.examCode, title: newExam.title, status: newExam.status, scope, branchId },
      req,
    });

    await invalidateNamespace('branches').catch(() => {});

    return res.status(201).json({
      success: true,
      message: isExamController
        ? 'Examination questions prepared. Allocation request submitted to administrators successfully.'
        : 'Examination created and scheduled successfully.',
      data: newExam,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update an existing examination (details, pass marks, rules, questions)
 */
async function updateExam(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (isNaN(examId)) {
      return res.status(400).json({ success: false, message: 'Invalid exam ID.' });
    }

    const {
      title,
      description,
      instructions,
      courseId,
      subjectId,
      durationMinutes,
      totalMarks,
      passMarks,
      negativeMarking,
      questionRandomization,
      optionRandomization,
      showImmediateResult,
      allowedAttempts,
      startAt,
      endAt,
      securitySetting,
      selectedQuestions,
      candidateMode,
      targetPlanId,
      selectedStudentIds,
    } = req.body;

    const existingExam = await prisma.exam.findUnique({
      where: { id: examId },
      include: { securitySetting: true, examQuestions: true },
    });

    if (!existingExam) {
      return res.status(404).json({
        success: false,
        message: 'Examination not found.',
        code: 'EXAM_NOT_FOUND',
      });
    }

    const effectiveDuration = durationMinutes !== undefined ? parseInt(durationMinutes, 10) : existingExam.durationMinutes;
    if (!effectiveDuration || isNaN(effectiveDuration) || effectiveDuration < 1) {
      return res.status(400).json({
        success: false,
        message: 'Duration in minutes must be at least 1.',
        code: 'VALIDATION_ERROR',
      });
    }
    const effectiveStartAt = startAt !== undefined ? (startAt ? new Date(startAt) : null) : existingExam.startAt;
    const effectiveEndAt = endAt !== undefined ? (endAt ? new Date(endAt) : null) : existingExam.endAt;
    if (effectiveStartAt && isNaN(new Date(effectiveStartAt).getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid window start date/time.', code: 'VALIDATION_ERROR' });
    }
    if (effectiveEndAt && isNaN(new Date(effectiveEndAt).getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid window expiration date/time.', code: 'VALIDATION_ERROR' });
    }
    if (effectiveStartAt && effectiveEndAt) {
      const minEndMs = new Date(effectiveStartAt).getTime() + effectiveDuration * 60 * 1000;
      if (new Date(effectiveEndAt).getTime() < minEndMs) {
        return res.status(400).json({
          success: false,
          message: `Window expiration date/time cannot be less than the official duration (${effectiveDuration} minutes after start date/time).`,
          code: 'VALIDATION_ERROR',
        });
      }
    }

    const isGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = resolveActorBranchId(req.user);
    if (!isGlobalAdmin) {
      if (existingExam.branchId && existingExam.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You cannot edit examinations belonging to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (existingExam.scope === 'GLOBAL') {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Branch users cannot modify global examinations.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (courseId !== undefined && courseId && !isNaN(parseInt(courseId, 10))) {
        const targetCourse = await prisma.course.findUnique({ where: { id: parseInt(courseId, 10) } });
        if (targetCourse && userBranchId) {
          const allowedCheck = await isCourseAllowedForBranch(prisma, userBranchId, targetCourse);
          if (!allowedCheck.allowed) {
            return res.status(403).json({
              success: false,
              message: allowedCheck.reason || 'Selected course is not offered by your branch.',
              code: 'CROSS_BRANCH_DENIED',
            });
          }
        }
      }
    }

    const updatedExam = await prisma.$transaction(async (tx) => {
      let validCourseId = undefined;
      if (courseId !== undefined) {
        if (courseId && !isNaN(parseInt(courseId, 10))) {
          const c = await tx.course.findUnique({ where: { id: parseInt(courseId, 10) } });
          validCourseId = c ? c.id : null;
        } else {
          validCourseId = null;
        }
      }

      let validSubjectId = undefined;
      if (subjectId !== undefined) {
        if (subjectId && !isNaN(parseInt(subjectId, 10))) {
          const s = await tx.subject.findUnique({ where: { id: parseInt(subjectId, 10) } });
          validSubjectId = s ? s.id : null;
        } else {
          validSubjectId = null;
        }
      }

      // Synchronize attached questions if selectedQuestions are sent
      if (selectedQuestions && Array.isArray(selectedQuestions)) {
        await tx.examQuestion.deleteMany({ where: { examId } });
        const validExamQuestions = [];
        const seenQIds = new Set();
        for (const item of selectedQuestions) {
          const qId = parseInt(item.questionId, 10);
          if (!isNaN(qId) && !seenQIds.has(qId)) {
            seenQIds.add(qId);
            validExamQuestions.push({
              examId,
              questionId: qId,
              questionNumber: validExamQuestions.length + 1,
              marks: item.marks ? parseFloat(item.marks) : 1.00,
              negativeMarks: item.negativeMarks ? parseFloat(item.negativeMarks) : 0.00,
              sortOrder: validExamQuestions.length + 1,
            });
          }
        }
        if (validExamQuestions.length > 0) {
          await tx.examQuestion.createMany({ data: validExamQuestions });
        }
      }

      // Upsert security settings
      if (securitySetting) {
        await tx.examSecuritySetting.upsert({
          where: { examId },
          update: {
            fullscreenRequired: securitySetting.fullscreenRequired !== false,
            tabSwitchDetection: securitySetting.tabSwitchDetection !== false,
            windowBlurDetection: securitySetting.windowBlurDetection !== false,
            copyDisabled: securitySetting.copyDisabled !== false,
            pasteDisabled: securitySetting.pasteDisabled !== false,
            contextMenuDisabled: securitySetting.contextMenuDisabled !== false,
            maxViolations: securitySetting.maxViolations ? parseInt(securitySetting.maxViolations, 10) : 3,
            autoSubmitOnViolation: securitySetting.autoSubmitOnViolation !== false,
          },
          create: {
            examId,
            fullscreenRequired: securitySetting.fullscreenRequired !== false,
            tabSwitchDetection: securitySetting.tabSwitchDetection !== false,
            windowBlurDetection: securitySetting.windowBlurDetection !== false,
            copyDisabled: securitySetting.copyDisabled !== false,
            pasteDisabled: securitySetting.pasteDisabled !== false,
            contextMenuDisabled: securitySetting.contextMenuDisabled !== false,
            maxViolations: securitySetting.maxViolations ? parseInt(securitySetting.maxViolations, 10) : 3,
            autoSubmitOnViolation: securitySetting.autoSubmitOnViolation !== false,
          },
        });
      }

      // Ensure passMarks is not greater than the total marks
      const resolvedTotalMarks = totalMarks !== undefined
        ? parseFloat(totalMarks)
        : (existingExam.totalMarks ? parseFloat(existingExam.totalMarks) : 100.00);
      let resolvedPassMarks = passMarks !== undefined ? parseFloat(passMarks) : undefined;
      if (resolvedPassMarks !== undefined && resolvedTotalMarks > 0 && resolvedPassMarks > resolvedTotalMarks) {
        resolvedPassMarks = resolvedTotalMarks;
      }

      // Synchronize candidate assignments if candidateMode is specified
      const resolvedCandidateMode = candidateMode && ['COURSE', 'SUBSCRIPTION', 'SELECTED_STUDENTS'].includes(candidateMode)
        ? candidateMode
        : undefined;
      const resolvedTargetPlanId = resolvedCandidateMode === 'SUBSCRIPTION'
        ? (targetPlanId && !isNaN(parseInt(targetPlanId, 10)) ? parseInt(targetPlanId, 10) : null)
        : (resolvedCandidateMode ? null : undefined);

      if (resolvedCandidateMode) {
        await tx.examAssignment.deleteMany({ where: { examId } });
        if (resolvedCandidateMode === 'SELECTED_STUDENTS' && Array.isArray(selectedStudentIds) && selectedStudentIds.length > 0) {
          const uniqueSIds = [...new Set(selectedStudentIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id)))];
          if (uniqueSIds.length > 0) {
            const validStudents = await tx.studentProfile.findMany({
              where: {
                id: { in: uniqueSIds },
                ...(existingExam.branchId ? { branchId: existingExam.branchId } : {}),
              },
              select: { id: true },
            });
            if (validStudents.length > 0) {
              await tx.examAssignment.createMany({
                data: validStudents.map((st) => ({
                  examId,
                  studentId: st.id,
                  status: 'ASSIGNED',
                })),
                skipDuplicates: true,
              });
            }
          }
        }
      }

      return tx.exam.update({
        where: { id: examId },
        data: {
          ...(title ? { title: title.trim() } : {}),
          ...(description !== undefined ? { description } : {}),
          ...(instructions !== undefined ? { instructions } : {}),
          ...(validCourseId !== undefined ? { courseId: validCourseId } : {}),
          ...(validSubjectId !== undefined ? { subjectId: validSubjectId } : {}),
          ...(resolvedCandidateMode !== undefined ? { candidateMode: resolvedCandidateMode } : {}),
          ...(resolvedTargetPlanId !== undefined ? { targetPlanId: resolvedTargetPlanId } : {}),
          ...(durationMinutes ? { durationMinutes: parseInt(durationMinutes, 10) } : {}),
          ...(totalMarks !== undefined ? { totalMarks: parseFloat(totalMarks) } : {}),
          ...(resolvedPassMarks !== undefined ? { passMarks: resolvedPassMarks } : {}),
          ...(negativeMarking !== undefined ? { negativeMarking: negativeMarking === true || negativeMarking === 'true' } : {}),
          ...(questionRandomization !== undefined ? { questionRandomization: questionRandomization !== false } : {}),
          ...(optionRandomization !== undefined ? { optionRandomization: optionRandomization !== false } : {}),
          ...(showImmediateResult !== undefined ? { showImmediateResult: showImmediateResult === true || showImmediateResult === 'true' } : {}),
          ...(allowedAttempts !== undefined ? { allowedAttempts: parseInt(allowedAttempts, 10) } : {}),
          ...(startAt !== undefined ? { startAt: startAt ? new Date(startAt) : null } : {}),
          ...(endAt !== undefined ? { endAt: endAt ? new Date(endAt) : null } : {}),
          ...(req.body.status &&
          req.user.role !== 'EXAM_CONTROLLER' &&
          ['DRAFT', 'SCHEDULED', 'LIVE', 'ENDED', 'PUBLISHED', 'ARCHIVED'].includes(req.body.status)
            ? { status: req.body.status }
            : {}),
        },
        include: {
          securitySetting: true,
          examQuestions: {
            include: { question: true },
            orderBy: { sortOrder: 'asc' },
          },
        },
      });
    });

    const actorName = req.user.adminProfile?.fullName || req.user.email;
    try {
      await recordAudit({
        actorId: req.user.id,
        actorName,
        actorRole: req.user.role,
        action: 'EXAM_UPDATED',
        entityType: 'EXAM',
        entityId: updatedExam.examCode,
        branchId: updatedExam.branchId || undefined,
        afterState: { id: updatedExam.id, code: updatedExam.examCode, title: updatedExam.title, passMarks: updatedExam.passMarks },
        req,
      });
    } catch (_) { }

    return res.status(200).json({
      success: true,
      message: 'Examination updated successfully.',
      data: updatedExam,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Assign exam to batch, course, or specific students
 */
async function assignExam(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (!examId || isNaN(examId)) {
      return res.status(400).json({ success: false, message: 'Invalid exam ID.' });
    }
    const { studentIds, batchIds, courseId } = req.body;

    if (req.user.role === 'STUDENT' && req.student) {
      await syncExamLifecycle(prisma);
    }

    const exam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!exam) {
      return res.status(404).json({ success: false, message: 'Exam not found.' });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId);

    // Cross-branch IDOR protection on Exam
    if (!isSuperAdmin && userBranchId && exam.scope === 'BRANCH' && exam.branchId && exam.branchId !== userBranchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You cannot assign an examination belonging to another branch.',
        code: 'CROSS_BRANCH_DENIED',
      });
    }

    // Verify Exam Controller is assigned to this exam
    if (req.user.role === 'EXAM_CONTROLLER') {
      const assignment = await prisma.examControllerAssignment.findUnique({
        where: {
          controllerId_examId: {
            controllerId: req.user.id,
            examId,
          },
        },
      });
      if (!assignment) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You are not assigned to manage this exam.',
          code: 'EXAM_NOT_ASSIGNED',
        });
      }
    }

    const assignments = [];
    const seenStudentIds = new Set();

    // Assign to individual students (single batched query)
    if (studentIds && Array.isArray(studentIds) && studentIds.length > 0) {
      const parsedStudentIds = [...new Set(studentIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id) && id > 0))];
      if (parsedStudentIds.length > 0) {
        const studentProfiles = await prisma.studentProfile.findMany({
          where: { id: { in: parsedStudentIds } },
          select: { id: true, branchId: true, batchId: true },
        });
        for (const studentProfile of studentProfiles) {
          if (!isSuperAdmin && userBranchId && studentProfile.branchId && studentProfile.branchId !== userBranchId) {
            continue;
          }
          if (!seenStudentIds.has(studentProfile.id)) {
            seenStudentIds.add(studentProfile.id);
            assignments.push({
              examId,
              studentId: studentProfile.id,
              batchId: studentProfile.batchId || null,
            });
          }
        }
      }
    }

    // Resolve enrolled/primary students for any assigned batches (studentId is required by ExamAssignment)
    if (batchIds && Array.isArray(batchIds) && batchIds.length > 0) {
      const parsedBatchIds = [...new Set(batchIds.map((id) => parseInt(id, 10)).filter((id) => !isNaN(id) && id > 0))];
      if (parsedBatchIds.length > 0) {
        const batchStudents = await prisma.studentProfile.findMany({
          where: {
            OR: [
              { batchId: { in: parsedBatchIds } },
              { enrollments: { some: { batchId: { in: parsedBatchIds }, status: 'ACTIVE' } } },
            ],
          },
          select: { id: true, branchId: true, batchId: true },
        });
        for (const studentProfile of batchStudents) {
          if (!isSuperAdmin && userBranchId && studentProfile.branchId && studentProfile.branchId !== userBranchId) {
            continue;
          }
          if (!seenStudentIds.has(studentProfile.id)) {
            seenStudentIds.add(studentProfile.id);
            assignments.push({
              examId,
              studentId: studentProfile.id,
              batchId: studentProfile.batchId && parsedBatchIds.includes(studentProfile.batchId) ? studentProfile.batchId : parsedBatchIds[0],
            });
          }
        }
      }
    }

    if (assignments.length > 0) {
      await prisma.examAssignment.createMany({
        data: assignments,
        skipDuplicates: true,
      });
    }

    return res.status(200).json({
      success: true,
      message: `Assigned exam to ${assignments.length} entities.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Live examination monitoring data for Admin/Controller
 * Strictly isolated: Exam Controller only sees candidates assigned to them
 */
async function getLiveExamMonitoring(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (!examId || isNaN(examId)) {
      return res.status(400).json({ success: false, message: 'Invalid exam ID.' });
    }
    const isController = req.user.role === 'EXAM_CONTROLLER';
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId);

    const examCheck = await prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, scope: true, branchId: true },
    });
    if (!examCheck) {
      return res.status(404).json({ success: false, message: 'Exam not found.' });
    }

    if (!isSuperAdmin && userBranchId && examCheck.scope === 'BRANCH' && examCheck.branchId && examCheck.branchId !== userBranchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You cannot monitor examinations belonging to another branch.',
        code: 'CROSS_BRANCH_DENIED',
      });
    }

    if (isController) {
      const assignment = await prisma.examControllerAssignment.findUnique({
        where: {
          controllerId_examId: {
            controllerId: req.user.id,
            examId,
          },
        },
      });
      if (!assignment) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You are not assigned to monitor this exam.',
          code: 'EXAM_NOT_ASSIGNED',
        });
      }
    }

    // Scoped filtering: Exam Controller only monitors their allocated students; Branch Admin monitors branch students
    let candidateFilter = {};
    if (isController) {
      candidateFilter = {
        student: {
          staffAssignments: {
            some: {
              staffId: req.user.id,
            },
          },
        },
      };
    } else if (!isSuperAdmin && userBranchId) {
      candidateFilter = {
        student: {
          branchId: userBranchId,
        },
      };
    }

    const [exam, attempts, assignmentsCount] = await Promise.all([
      prisma.exam.findUnique({
        where: { id: examId },
        include: {
          securitySetting: true,
          _count: { select: { examQuestions: true } },
        },
      }),
      prisma.examAttempt.findMany({
        where: {
          examId,
          ...candidateFilter,
        },
        include: {
          student: { select: { studentId: true, fullName: true, mobile: true } },
          events: { orderBy: { eventTime: 'desc' }, take: 5 },
          _count: { select: { answers: true } },
        },
        orderBy: { startedAt: 'desc' },
      }),
      prisma.examAssignment.count({
        where: {
          examId,
          ...candidateFilter,
        },
      }),
    ]);

    if (!exam) {
      return res.status(404).json({ success: false, message: 'Exam not found.' });
    }

    const inProgress = attempts.filter(a => a.status === 'IN_PROGRESS').length;
    const completed = attempts.filter(a => ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status)).length;

    return res.status(200).json({
      success: true,
      data: {
        exam,
        isControllerScoped: isController,
        stats: {
          totalAssigned: assignmentsCount,
          totalStarted: attempts.length,
          inProgress,
          completed,
        },
        attempts,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete an examination (Super Admin can delete any exam; Branch Admin can delete their branch exams)
 * Supports time options: IMMEDIATE, IN_1_HOUR, IN_24_HOURS, IN_7_DAYS, CUSTOM
 */
async function deleteExam(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (!examId || isNaN(examId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid exam ID.',
      });
    }

    if (req.user.role === 'STUDENT' && req.student) {
      await syncExamLifecycle(prisma);
    }

    const exam = await prisma.exam.findUnique({
      where: { id: examId },
      include: {
        _count: {
          select: { attempts: true, examQuestions: true, results: true, assignments: true },
        },
      },
    });

    if (!exam) {
      return res.status(404).json({
        success: false,
        message: 'Examination not found.',
      });
    }

    // Role verification:
    // SUPER_ADMIN and ADMIN can delete ANY exam
    // BRANCH_ADMIN can only delete their own branch's exams
    const isSuperAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    if (!isSuperAdmin) {
      if (req.user.role === 'BRANCH_ADMIN') {
        const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
        if (exam.scope !== 'BRANCH' || exam.branchId !== userBranchId) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. You can only delete exams belonging to your branch.',
          });
        }
      } else {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You do not have permission to delete examinations.',
        });
      }
    }

    // Extract time option from query or body
    const timeOption = req.body?.timeOption || req.query?.timeOption || 'IMMEDIATE';
    const scheduledAt = req.body?.scheduledAt || req.query?.scheduledAt || null;
    const deletionReason = req.body?.reason || req.query?.reason || 'Administrative deletion';

    // If scheduled for a future time:
    if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
      await prisma.exam.update({
        where: { id: examId },
        data: {
          status: 'ARCHIVED',
        },
      });

      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.name || 'Administrator',
        actorRole: req.user.role,
        action: 'EXAM_DELETION_SCHEDULED',
        entityType: 'EXAM',
        entityId: String(examId),
        branchId: exam.branchId,
        beforeState: {
          title: exam.title,
          examCode: exam.examCode,
          status: exam.status,
          timeOption,
          scheduledAt,
          deletionReason,
        },
        afterState: {
          status: 'ARCHIVED (SCHEDULED_FOR_DELETION)',
          scheduledAt,
          timeOption,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Examination '${exam.title}' has been scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
        data: {
          id: examId,
          timeOption,
          scheduledAt,
          isScheduled: true,
        },
      });
    }

    // Immediate deletion - clean up all related foreign key relations in a transaction:
    await prisma.$transaction(async (tx) => {
      // 1. OMR Results, Answer Keys, Sheets
      await tx.oMRResult.deleteMany({ where: { examId } });
      await tx.oMRAnswerKey.deleteMany({ where: { examId } });
      await tx.oMRSheet.deleteMany({ where: { examId } });
      await tx.oMRTemplate.updateMany({ where: { examId }, data: { examId: null } });

      // 2. Controller assignments
      await tx.examControllerAssignment.deleteMany({ where: { examId } });

      // 3. Retake requests
      await tx.retakeRequest.deleteMany({ where: { examId } });

      // 4. Results
      await tx.result.deleteMany({ where: { examId } });

      // 5. Exam attempts & child answers/events/evaluations
      const attempts = await tx.examAttempt.findMany({
        where: { examId },
        select: { id: true },
      });
      const attemptIds = attempts.map((a) => a.id);
      if (attemptIds.length > 0) {
        await tx.studentAnswer.deleteMany({ where: { attemptId: { in: attemptIds } } });
        await tx.examEvent.deleteMany({ where: { attemptId: { in: attemptIds } } });
        await tx.subjectiveEvaluation.deleteMany({ where: { attemptId: { in: attemptIds } } });
        await tx.examAttempt.deleteMany({ where: { id: { in: attemptIds } } });
      }

      // 6. Exam assignments, questions, security settings
      await tx.examAssignment.deleteMany({ where: { examId } });
      await tx.examQuestion.deleteMany({ where: { examId } });
      await tx.examSecuritySetting.deleteMany({ where: { examId } });

      // 7. Delete the exam itself
      await tx.exam.delete({ where: { id: examId } });
    });

    // Audit log
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Administrator',
      actorRole: req.user.role,
      action: 'EXAM_DELETED',
      entityType: 'EXAM',
      entityId: String(examId),
      branchId: exam.branchId,
      beforeState: {
        title: exam.title,
        examCode: exam.examCode,
        durationMinutes: exam.durationMinutes,
        totalMarks: exam.totalMarks,
        scope: exam.scope,
        timeOption: 'IMMEDIATE',
        deletedAt: new Date().toISOString(),
        deletionReason,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Examination '${exam.title}' (${exam.examCode}) has been permanently deleted.`,
      data: {
        id: examId,
        timeOption: 'IMMEDIATE',
        deletedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get active live examination overview for dashboard
 */
async function getLiveActiveOverview(req, res, next) {
  try {
    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const userBranchId = req.user.branchId || (req.user.adminProfile?.branchId);

    // Look for active/live exam
    let liveExam = await prisma.exam.findFirst({
      where: {
        status: 'LIVE',
        ...(isSuperAdmin ? {} : userBranchId ? { OR: [{ branchId: userBranchId }, { scope: 'GLOBAL' }] } : {}),
      },
      include: {
        course: { select: { name: true, code: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (!liveExam) {
      // Find latest published exam if no live exam
      liveExam = await prisma.exam.findFirst({
        where: {
          ...(isSuperAdmin ? {} : userBranchId ? { OR: [{ branchId: userBranchId }, { scope: 'GLOBAL' }] } : {}),
        },
        include: {
          course: { select: { name: true, code: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    const totalStudentsInSystem = await prisma.studentProfile.count();

    if (!liveExam) {
      return res.status(200).json({
        success: true,
        data: {
          hasActiveSession: false,
          exam: null,
          stats: { candidates: 0, inProgress: 0, completed: 0 },
          isSimulation: false,
          totalStudentsInSystem,
        },
      });
    }

    // Get attempts for this exam
    const attempts = await prisma.examAttempt.findMany({
      where: { examId: liveExam.id },
      include: {
        student: {
          select: {
            id: true,
            studentId: true,
            fullName: true,
            user: { select: { email: true } },
          },
        },
      },
    });

    const inProgress = attempts.filter((a) => a.status === 'IN_PROGRESS').length;
    const completed = attempts.filter((a) => ['SUBMITTED', 'AUTO_SUBMITTED'].includes(a.status)).length;
    const isSimulation = attempts.some((a) => a.student?.user?.email?.endsWith('@demo.examhub.in'));

    return res.status(200).json({
      success: true,
      data: {
        hasActiveSession: attempts.length > 0 || liveExam.status === 'LIVE',
        exam: {
          id: liveExam.id,
          title: liveExam.title,
          examCode: liveExam.examCode,
          durationMinutes: liveExam.durationMinutes,
          totalMarks: Number(liveExam.totalMarks || 100),
          status: liveExam.status,
          course: liveExam.course,
        },
        stats: {
          candidates: attempts.length,
          inProgress,
          completed,
        },
        isSimulation,
        totalStudentsInSystem,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Seed a live test session with demo candidates for testing without real students
 */
async function seedLiveTestSession(req, res, next) {
  try {
    const bcrypt = require('bcryptjs');
    const branchId = req.user.branchId || (req.user.adminProfile?.branchId) || 40;

    // 1. Find or create an active branch
    let branch = await prisma.branch.findFirst({ where: { status: 'ACTIVE' } });
    if (!branch) {
      branch = await prisma.branch.findFirst();
    }

    // 2. Find or create an active course
    let course = await prisma.course.findFirst({ where: { status: 'ACTIVE' } });

    // 3. Find or create a test exam
    let testExam = await prisma.exam.findFirst({
      where: { examCode: 'EXAM-TEST-LIVE01' },
    });

    if (!testExam) {
      testExam = await prisma.exam.create({
        data: {
          examCode: 'EXAM-TEST-LIVE01',
          title: 'Computer Applications Midterm (Live Demonstration)',
          description: 'Interactive examination for live-testing, candidate monitoring, and anti-cheat telemetry verification.',
          instructions: '1. Window focus lost is logged.\n2. Ensure webcam remains active.\n3. Submit before timer expires.',
          courseId: course?.id || null,
          durationMinutes: 60,
          totalMarks: 50.00,
          passMarks: 20.00,
          status: 'LIVE',
          scope: 'GLOBAL',
          branchId: branch?.id || null,
          createdBy: req.user.id,
        },
      });
    } else if (testExam.status !== 'LIVE') {
      testExam = await prisma.exam.update({
        where: { id: testExam.id },
        data: { status: 'LIVE' },
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash('DemoStudent@123', salt);
    const answerHash = await bcrypt.hash('demo', salt);

    const demoConfigs = [
      {
        email: 'test.aarav@demo.examhub.in',
        studentId: 'DEMO-2026-001',
        fullName: 'Aarav Sharma (Test Candidate)',
        mobile: '9800000001',
        status: 'IN_PROGRESS',
        violationCount: 0,
        score: null,
      },
      {
        email: 'test.priya@demo.examhub.in',
        studentId: 'DEMO-2026-002',
        fullName: 'Priya Sen (Test Candidate)',
        mobile: '9800000002',
        status: 'IN_PROGRESS',
        violationCount: 1,
        score: null,
      },
      {
        email: 'test.rahul@demo.examhub.in',
        studentId: 'DEMO-2026-003',
        fullName: 'Rahul Das (Test Candidate)',
        mobile: '9800000003',
        status: 'SUBMITTED',
        violationCount: 0,
        score: 42.00,
      },
    ];

    for (const cfg of demoConfigs) {
      let user = await prisma.user.findUnique({
        where: { email: cfg.email },
        include: { studentProfile: true },
      });

      if (!user) {
        user = await prisma.user.create({
          data: {
            email: cfg.email,
            passwordHash,
            role: 'STUDENT',
            status: 'ACTIVE',
            branchId: branch ? branch.id : null,
            studentProfile: {
              create: {
                studentId: cfg.studentId,
                fullName: cfg.fullName,
                mobile: cfg.mobile,
                securityQuestion: 'Primary Subject?',
                securityAnswerHash: answerHash,
                approvalStatus: 'ACTIVE',
                branchId: branch ? branch.id : null,
                courseId: course?.id || null,
              },
            },
          },
          include: { studentProfile: true },
        });
      }

      const profile = user.studentProfile;
      if (!profile) continue;

      await prisma.examAssignment.upsert({
        where: {
          examId_studentId: {
            examId: testExam.id,
            studentId: profile.id,
          },
        },
        update: { status: 'ASSIGNED' },
        create: {
          examId: testExam.id,
          studentId: profile.id,
          status: 'ASSIGNED',
        },
      });

      let attempt = await prisma.examAttempt.findFirst({
        where: { examId: testExam.id, studentId: profile.id },
      });

      if (!attempt) {
        const expiresAt = new Date(Date.now() + 45 * 60 * 1000);
        attempt = await prisma.examAttempt.create({
          data: {
            examId: testExam.id,
            studentId: profile.id,
            attemptNumber: 1,
            startedAt: new Date(Date.now() - 15 * 60 * 1000),
            expiresAt,
            submittedAt: cfg.status === 'SUBMITTED' ? new Date() : null,
            status: cfg.status,
            score: cfg.score,
            totalMarks: 50.00,
            percentage: cfg.score ? (cfg.score / 50.00) * 100 : null,
            violationCount: cfg.violationCount,
          },
        });
      } else {
        // Reset state so it's live
        attempt = await prisma.examAttempt.update({
          where: { id: attempt.id },
          data: {
            status: cfg.status,
            score: cfg.score,
            violationCount: cfg.violationCount,
            submittedAt: cfg.status === 'SUBMITTED' ? new Date() : null,
          },
        });
      }

      if (cfg.violationCount > 0) {
        const eventCount = await prisma.examEvent.count({ where: { attemptId: attempt.id } });
        if (eventCount === 0) {
          await prisma.examEvent.create({
            data: {
              attemptId: attempt.id,
              studentId: profile.id,
              eventType: 'TAB_SWITCH',
              metadata: JSON.stringify({ reason: 'Focus lost / Window blur detected (Telemetry Warning)' }),
              eventTime: new Date(Date.now() - 5 * 60 * 1000),
            },
          });
        }
      }
    }

    try {
      await recordAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'LIVE_TEST_SIMULATION_SEEDED',
        entityType: 'EXAM',
        entityId: testExam.id,
        details: {
          examTitle: testExam.title,
          candidatesCount: 3,
        },
        req,
      });
    } catch (_) { }

    return res.status(200).json({
      success: true,
      message: 'Live test examination session with 3 demo candidates generated successfully!',
      data: {
        examId: testExam.id,
        examTitle: testExam.title,
        examCode: testExam.examCode,
        candidatesCount: 3,
        inProgress: 2,
        completed: 1,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Clean up test simulation candidates and attempts
 */
async function cleanupLiveTestSession(req, res, next) {
  try {
    const demoUsers = await prisma.user.findMany({
      where: { email: { endsWith: '@demo.examhub.in' } },
      include: { studentProfile: true },
    });

    const studentIds = demoUsers.map((u) => u.studentProfile?.id).filter(Boolean);
    const userIds = demoUsers.map((u) => u.id);

    if (studentIds.length > 0) {
      await prisma.examEvent.deleteMany({ where: { studentId: { in: studentIds } } });
      await prisma.examAttempt.deleteMany({ where: { studentId: { in: studentIds } } });
      await prisma.examAssignment.deleteMany({ where: { studentId: { in: studentIds } } });
      await prisma.studentProfile.deleteMany({ where: { id: { in: studentIds } } });
    }
    if (userIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }

    try {
      await recordAudit({
        actorId: req.user.id,
        actorRole: req.user.role,
        action: 'LIVE_TEST_SIMULATION_CLEANED',
        entityType: 'EXAM',
        entityId: 0,
        details: { cleanedCandidates: studentIds.length },
        req,
      });
    } catch (_) { }

    return res.status(200).json({
      success: true,
      message: 'Live test simulation data and demo candidates cleared successfully.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Quick status update (Go Live / Schedule / End Exam / Archive)
 */
async function updateExamStatus(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (!examId || isNaN(examId)) {
      return res.status(400).json({ success: false, message: 'Invalid exam ID.' });
    }

    const { status } = req.body;
    const VALID_STATUSES = ['DRAFT', 'SCHEDULED', 'LIVE', 'ENDED', 'PUBLISHED', 'ARCHIVED'];
    if (!status || !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid exam status. Allowed values: ${VALID_STATUSES.join(', ')}.`,
        code: 'VALIDATION_ERROR',
      });
    }

    const existingExam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!existingExam) {
      return res.status(404).json({
        success: false,
        message: 'Examination not found.',
        code: 'EXAM_NOT_FOUND',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';
    const userBranchId = req.user.branchId || req.user.adminProfile?.branchId;
    if (!isSuperAdmin && userBranchId && existingExam.scope === 'BRANCH' && existingExam.branchId && existingExam.branchId !== userBranchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You cannot manage examinations belonging to another branch.',
      });
    }

    const now = new Date();
    const updateData = { status };

    if (status === 'LIVE') {
      // Ensure immediate live start and prevent immediate auto-END if previous endAt already passed
      if (existingExam.startAt && new Date(existingExam.startAt) > now) {
        updateData.startAt = now;
      }
      if (existingExam.endAt && new Date(existingExam.endAt) <= now) {
        updateData.endAt = null;
      }
    } else if (status === 'ENDED') {
      if (!existingExam.endAt || new Date(existingExam.endAt) > now) {
        updateData.endAt = now;
      }
    }

    const updated = await prisma.exam.update({
      where: { id: examId },
      data: updateData,
    });

    const actorName = req.user.adminProfile?.fullName || req.user.email;
    try {
      await recordAudit({
        actorId: req.user.id,
        actorName,
        actorRole: req.user.role,
        action: 'EXAM_STATUS_CHANGED',
        entityType: 'EXAM',
        entityId: updated.examCode,
        branchId: updated.branchId || undefined,
        beforeState: { status: existingExam.status },
        afterState: { status: updated.status },
        req,
      });
    } catch (_) {}

    return res.status(200).json({
      success: true,
      message: `Examination ${updated.examCode} is now ${updated.status}.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk Upload & Attach Questions directly into a specific Examination (Excel .xlsx / CSV)
 * POST /api/v1/exams/:id/bulk-import-questions
 */
async function bulkImportExamQuestions(req, res, next) {
  try {
    const examId = parseInt(req.params.id, 10);
    if (isNaN(examId)) {
      return res.status(400).json({ success: false, message: 'Invalid examination ID.' });
    }

    const uploadedFile = req.file || req.files?.file?.[0] || req.files?.csvFile?.[0] || null;
    const rawCsv = req.body?.csvText || '';

    const result = await bulkImportService.executeBulkImport({
      entityType: 'questions',
      buffer: uploadedFile?.buffer || null,
      fileName: uploadedFile?.originalname || '',
      fallbackText: rawCsv,
      defaults: {
        ...req.body,
        examId,
        examOnly: req.body?.examOnly !== 'false' && req.body?.examOnly !== false,
      },
      user: req.user,
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Uploaded ${result.importedCount} question(s) directly to examination${
        result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ''
      }.`,
      data: {
        examId,
        totalRows: result.totalRows,
        importedCount: result.importedCount,
        skippedCount: result.skippedCount,
        importedIds: result.createdIds,
        importedQuestions: result.importedQuestions,
        errors: result.errors,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllExams,
  getExamById,
  createExam,
  updateExam,
  updateExamStatus,
  assignExam,
  bulkImportExamQuestions,
  getLiveExamMonitoring,
  getLiveActiveOverview,
  seedLiveTestSession,
  cleanupLiveTestSession,
  deleteExam,
};

