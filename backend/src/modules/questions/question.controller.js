// ============================================================
// LSC ExamHub - Question Bank Controller
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { parseCsvToRows } = require('../../utils/csvParser');
const bulkImportService = require('../bulk/bulkImport.service');
const { generateQuestionCode } = require('../../utils/idGenerator');
const { syncExamLifecycle, getStudentExamEligibility } = require('../exams/exam.lifecycle');

let questionSchemaReady = null;
async function ensureQuestionSchema() {
  if (!questionSchemaReady) {
    questionSchemaReady = (async () => {
      try {
        const rows = await prisma.$queryRaw`
          SELECT COUNT(*) AS cnt
          FROM information_schema.COLUMNS
          WHERE TABLE_SCHEMA = DATABASE()
            AND TABLE_NAME = 'questions'
            AND COLUMN_NAME = 'examOnly'
        `;
        const count = Number(rows?.[0]?.cnt || 0);
        if (count === 0) {
          await prisma.$executeRawUnsafe(
            'ALTER TABLE `questions` ADD COLUMN `examOnly` TINYINT(1) NOT NULL DEFAULT 0'
          );
        }
      } catch (err) {
        questionSchemaReady = null;
        throw err;
      }
    })();
  }
  return questionSchemaReady;
}

/**
 * Builds strict student visibility filter for the Question Bank:
 * 1) Never expose questions currently linked to any DRAFT, SCHEDULED, or LIVE exam
 * 2) Never expose examOnly questions until at least one linked exam has ENDED (or PUBLISHED)
 * 3) Once ended, release exam questions only to students belonging to that exam's branch and cohort
 */
async function buildStudentQuestionVisibilityFilter(student) {
  await syncExamLifecycle(prisma);
  const { activePlanIds, enrolledCourseIds } = await getStudentExamEligibility(student, prisma);

  const notAttachedToActiveExam = {
    NOT: {
      examQuestions: {
        some: {
          exam: {
            status: { in: ['DRAFT', 'SCHEDULED', 'LIVE'] },
          },
        },
      },
    },
  };

  const practiceAndClauses = [{ examOnly: false }, notAttachedToActiveExam];
  if (student.classLevel) {
    practiceAndClauses.push({ OR: [{ classLevel: student.classLevel }, { classLevel: null }] });
  }
  if (enrolledCourseIds.length > 0) {
    practiceAndClauses.push({ OR: [{ courseId: { in: enrolledCourseIds } }, { courseId: null }] });
  }

  const endedExamEligibilityOr = [
    { assignments: { some: { studentId: student.id } } },
    { attempts: { some: { studentId: student.id } } },
    {
      candidateMode: 'COURSE',
      OR: [
        { courseId: null },
        ...(enrolledCourseIds.length > 0 ? [{ courseId: { in: enrolledCourseIds } }] : []),
      ],
    },
    ...(student.batchId
      ? [{ candidateMode: 'COURSE', assignments: { some: { batchId: student.batchId } } }]
      : []),
    ...(activePlanIds.length > 0
      ? [{ candidateMode: 'SUBSCRIPTION', OR: [{ targetPlanId: null }, { targetPlanId: { in: activePlanIds } }] }]
      : []),
  ];

  const releasedFromEndedExam = {
    AND: [
      notAttachedToActiveExam,
      {
        examQuestions: {
          some: {
            exam: {
              status: { in: ['ENDED', 'PUBLISHED'] },
              ...(student.branchId
                ? { OR: [{ scope: 'GLOBAL' }, { branchId: student.branchId }] }
                : {}),
              AND: [{ OR: endedExamEligibilityOr }],
            },
          },
        },
      },
    ],
  };

  return {
    OR: [
      { AND: practiceAndClauses },
      releasedFromEndedExam,
    ],
  };
}

/**
 * Helper: find question IDs belonging to any active IN_PROGRESS exam attempt for this student
 */
async function getActiveExamQuestionIdsForStudent(studentProfileId) {
  if (!studentProfileId) return new Set();
  const activeAttempts = await prisma.examAttempt.findMany({
    where: {
      studentId: studentProfileId,
      status: 'IN_PROGRESS',
      expiresAt: { gt: new Date() },
    },
    select: {
      exam: {
        select: {
          examQuestions: { select: { questionId: true } },
        },
      },
    },
  });
  const blocked = new Set();
  for (const att of activeAttempts) {
    for (const eq of att.exam?.examQuestions || []) {
      blocked.add(eq.questionId);
    }
  }
  return blocked;
}

/**
 * Get questions with filtering by subject, chapter, type, difficulty, search
 */
async function getAllQuestions(req, res, next) {
  try {
    await ensureQuestionSchema();
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
    const subjectId = req.query.subjectId ? parseInt(req.query.subjectId, 10) : undefined;
    const chapterId = req.query.chapterId ? parseInt(req.query.chapterId, 10) : undefined;
    const courseId = req.query.courseId ? parseInt(req.query.courseId, 10) : undefined;
    const classLevel = req.query.classLevel || undefined;
    const topic = req.query.topic || undefined;
    const questionType = req.query.questionType || undefined;
    const difficulty = req.query.difficulty || undefined;
    const search = req.query.search ? req.query.search.trim() : '';

    const skip = (page - 1) * limit;

    const where = {
      status: 'ACTIVE',
      ...(subjectId ? { subjectId } : {}),
      ...(chapterId ? { chapterId } : {}),
      ...(courseId ? { courseId } : {}),
      ...(classLevel ? { classLevel } : {}),
      ...(topic ? { topic } : {}),
      ...(questionType ? { questionType } : {}),
      ...(difficulty ? { difficulty } : {}),
      ...(search
        ? {
          OR: [
            { questionText: { contains: search } },
            { questionCode: { contains: search } },
            { topic: { contains: search } },
          ],
        }
        : {}),
    };

    // Data Scoping: Students never see un-ended exam questions; once an exam ends,
    // its questions are released only for that exam's branch and assigned course/student cohort
    if (req.user.role === 'STUDENT' && req.student) {
      const visibilityFilter = await buildStudentQuestionVisibilityFilter(req.student);
      where.AND = [visibilityFilter];
    }

    const [total, questions] = await Promise.all([
      prisma.question.count({ where }),
      prisma.question.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          options: { orderBy: { sortOrder: 'asc' } },
          subject: { select: { id: true, name: true } },
          chapter: { select: { id: true, title: true } },
          course: { select: { id: true, name: true, code: true } },
        },
      }),
    ]);

    // Populate creator attribution details for all questions
    const creatorIds = [...new Set(questions.map((q) => q.createdBy).filter(Boolean))];
    const creators = creatorIds.length > 0
      ? await prisma.user.findMany({
        where: { id: { in: creatorIds } },
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true, roleTitle: true } },
          teacherProfile: { select: { fullName: true, designation: true } },
        },
      })
      : [];

    const creatorMap = new Map();
    creators.forEach((u) => {
      creatorMap.set(u.id, {
        id: u.id,
        email: u.email,
        role: u.role,
        fullName: u.adminProfile?.fullName || u.teacherProfile?.fullName || u.email.split('@')[0],
        designation: u.adminProfile?.roleTitle || u.teacherProfile?.designation || u.role.replace('_', ' '),
      });
    });

    let blockedQuestionIds = new Set();
    if (req.user.role === 'STUDENT' && req.student) {
      blockedQuestionIds = await getActiveExamQuestionIdsForStudent(req.student.id);
    }

    const labeledQuestions = questions.map((q) => {
      const isProtectedDuringActiveExam = blockedQuestionIds.has(q.id);
      const safeOptions = isProtectedDuringActiveExam && Array.isArray(q.options)
        ? q.options.map(({ isCorrect, ...opt }) => opt)
        : q.options;
      return {
        ...q,
        options: safeOptions,
        ...(isProtectedDuringActiveExam ? { explanation: null } : {}),
        creator: q.createdBy ? creatorMap.get(q.createdBy) || null : null,
      };
    });

    return res.status(200).json({
      success: true,
      message: 'Questions retrieved.',
      data: labeledQuestions,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get question by ID
 */
async function getQuestionById(req, res, next) {
  try {
    await ensureQuestionSchema();
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid question ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    let question = null;
    if (req.user.role === 'STUDENT' && req.student) {
      const blocked = await getActiveExamQuestionIdsForStudent(req.student.id);
      if (blocked.has(id)) {
        return res.status(403).json({
          success: false,
          message: 'Question details and answer explanations are restricted during an active examination.',
          code: 'EXAM_IN_PROGRESS_RESTRICTED',
        });
      }
      const visibilityFilter = await buildStudentQuestionVisibilityFilter(req.student);
      question = await prisma.question.findFirst({
        where: { id, status: 'ACTIVE', AND: [visibilityFilter] },
        include: {
          options: { orderBy: { sortOrder: 'asc' } },
          versions: { orderBy: { version: 'desc' } },
          subject: true,
          chapter: true,
          course: true,
        },
      });
      if (!question) {
        return res.status(403).json({
          success: false,
          message: 'This question is locked until the associated examination ends.',
          code: 'QUESTION_LOCKED_UNTIL_EXAM_ENDS',
        });
      }
    } else {
      question = await prisma.question.findUnique({
        where: { id },
        include: {
          options: { orderBy: { sortOrder: 'asc' } },
          versions: { orderBy: { version: 'desc' } },
          subject: true,
          chapter: true,
          course: true,
        },
      });
    }

    if (!question) {
      return res.status(404).json({
        success: false,
        message: 'Question not found.',
        code: 'QUESTION_NOT_FOUND',
      });
    }

    let creator = null;
    if (question.createdBy) {
      const u = await prisma.user.findUnique({
        where: { id: question.createdBy },
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true, roleTitle: true } },
          teacherProfile: { select: { fullName: true, designation: true } },
        },
      });
      if (u) {
        creator = {
          id: u.id,
          email: u.email,
          role: u.role,
          fullName: u.adminProfile?.fullName || u.teacherProfile?.fullName || u.email.split('@')[0],
          designation: u.adminProfile?.roleTitle || u.teacherProfile?.designation || u.role.replace('_', ' '),
        };
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        ...question,
        creator,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a new question with options
 */
async function createQuestion(req, res, next) {
  try {
    await ensureQuestionSchema();
    const {
      subjectId,
      chapterId,
      courseId,
      classLevel,
      topic,
      questionType,
      questionText,
      marks,
      negativeMarks,
      difficulty,
      explanation,
      examOnly,
      options,
    } = req.body;

    const VALID_QUESTION_TYPES = ['MCQ_SINGLE', 'MCQ_MULTIPLE', 'TRUE_FALSE', 'SHORT_ANSWER', 'LONG_ANSWER', 'IMAGE_BASED'];
    const VALID_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];

    if (!questionText) {
      return res.status(400).json({
        success: false,
        message: 'Question text is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (questionType && !VALID_QUESTION_TYPES.includes(questionType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid questionType '${questionType}'. Allowed values: ${VALID_QUESTION_TYPES.join(', ')}.`,
        code: 'VALIDATION_ERROR',
      });
    }

    if (difficulty && !VALID_DIFFICULTIES.includes(difficulty)) {
      return res.status(400).json({
        success: false,
        message: `Invalid difficulty '${difficulty}'. Allowed values: ${VALID_DIFFICULTIES.join(', ')}.`,
        code: 'VALIDATION_ERROR',
      });
    }

    let questionImage = null;
    if (req.file) {
      questionImage = `/uploads/questions/${req.file.filename}`;
    }

    const newQuestion = await prisma.$transaction(async (tx) => {
      const questionCode = await generateQuestionCode(tx);

      // Validate foreign keys safely to prevent constraint errors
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

      let validChapterId = null;
      if (chapterId && !isNaN(parseInt(chapterId, 10))) {
        const ch = await tx.chapter.findUnique({ where: { id: parseInt(chapterId, 10) } });
        if (ch) validChapterId = ch.id;
      }

      // Safely parse and sanitize options
      let parsedOptions = options;
      if (typeof options === 'string') {
        try {
          parsedOptions = JSON.parse(options);
        } catch (e) {
          parsedOptions = [];
        }
      }

      const cleanOptions = Array.isArray(parsedOptions)
        ? parsedOptions.filter(o => o && o.optionText && String(o.optionText).trim() !== '')
        : [];
      const hasOptions = cleanOptions.length > 0;

      const q = await tx.question.create({
        data: {
          questionCode,
          courseId: validCourseId,
          classLevel: classLevel ? classLevel.trim() : null,
          topic: topic ? topic.trim() : null,
          subjectId: validSubjectId,
          chapterId: validChapterId,
          questionType: questionType || 'MCQ_SINGLE',
          questionText: questionText.trim(),
          questionImage,
          marks: marks ? parseFloat(marks) : 1.00,
          negativeMarks: negativeMarks ? parseFloat(negativeMarks) : 0.00,
          difficulty: difficulty || 'MEDIUM',
          explanation: explanation || null,
          examOnly: examOnly === true || examOnly === 'true' || examOnly === 1,
          status: 'ACTIVE',
          version: 1,
          createdBy: req.user.id,
          options: hasOptions ? {
            create: cleanOptions.map((opt, idx) => ({
              optionKey: opt.optionKey || String.fromCharCode(65 + idx),
              optionText: String(opt.optionText).trim(),
              isCorrect: opt.isCorrect === true || opt.isCorrect === 'true' || opt.isCorrect === 1,
              sortOrder: idx + 1,
            })),
          } : undefined,
        },
        include: {
          options: true,
          course: true,
        },
      });

      // Snapshot version 1
      const safeOptions = q.options || [];
      await tx.questionVersion.create({
        data: {
          questionId: q.id,
          version: 1,
          questionText: q.questionText,
          optionsJson: JSON.stringify(safeOptions),
          correctAnswersJson: JSON.stringify(safeOptions.filter(o => o.isCorrect).map(o => o.optionKey)),
          marks: q.marks,
          negativeMarks: q.negativeMarks,
        },
      });

      return q;
    });

    try {
      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.email,
        actorRole: req.user.role,
        action: 'QUESTION_CREATED',
        entityType: 'QUESTION',
        entityId: newQuestion.questionCode,
        afterState: { id: newQuestion.id, code: newQuestion.questionCode },
        req,
      });
    } catch (auditErr) {
      console.warn('Audit log warning for question creation:', auditErr.message);
    }

    const authorName = req.user.adminProfile?.fullName || req.user.teacherProfile?.fullName || req.user.email.split('@')[0];
    const authorDesignation = req.user.adminProfile?.roleTitle || req.user.teacherProfile?.designation || req.user.role.replace('_', ' ');

    return res.status(201).json({
      success: true,
      message: 'Question created successfully.',
      data: {
        ...newQuestion,
        creator: {
          id: req.user.id,
          email: req.user.email,
          role: req.user.role,
          fullName: authorName,
          designation: authorDesignation,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update question with automatic version snapshotting
 */
async function updateQuestion(req, res, next) {
  try {
    await ensureQuestionSchema();
    const id = parseInt(req.params.id, 10);
    const {
      questionText,
      courseId,
      classLevel,
      topic,
      marks,
      negativeMarks,
      difficulty,
      explanation,
      examOnly,
      options,
      status,
    } = req.body;

    const existing = await prisma.question.findUnique({
      where: { id },
      include: { options: true },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Question not found.',
        code: 'QUESTION_NOT_FOUND',
      });
    }

    const VALID_QUESTION_TYPES = ['MCQ_SINGLE', 'MCQ_MULTIPLE', 'TRUE_FALSE', 'SHORT_ANSWER', 'LONG_ANSWER', 'IMAGE_BASED'];
    const VALID_DIFFICULTIES = ['EASY', 'MEDIUM', 'HARD'];
    if (req.body.questionType && !VALID_QUESTION_TYPES.includes(req.body.questionType)) {
      return res.status(400).json({
        success: false,
        message: `Invalid questionType '${req.body.questionType}'. Allowed values: ${VALID_QUESTION_TYPES.join(', ')}.`,
        code: 'VALIDATION_ERROR',
      });
    }
    if (difficulty && !VALID_DIFFICULTIES.includes(difficulty)) {
      return res.status(400).json({
        success: false,
        message: `Invalid difficulty '${difficulty}'. Allowed values: ${VALID_DIFFICULTIES.join(', ')}.`,
        code: 'VALIDATION_ERROR',
      });
    }

    const nextVersion = existing.version + 1;

    const updated = await prisma.$transaction(async (tx) => {
      // Safely validate course foreign key
      let validCourseId = null;
      if (courseId && !isNaN(parseInt(courseId, 10))) {
        const c = await tx.course.findUnique({ where: { id: parseInt(courseId, 10) } });
        if (c) validCourseId = c.id;
      }

      // If options are provided, recreate them safely
      if (options && Array.isArray(options)) {
        const cleanOpts = options.filter(o => o && o.optionText && String(o.optionText).trim() !== '');
        await tx.questionOption.deleteMany({ where: { questionId: id } });
        if (cleanOpts.length > 0) {
          await tx.questionOption.createMany({
            data: cleanOpts.map((opt, idx) => ({
              questionId: id,
              optionKey: opt.optionKey || String.fromCharCode(65 + idx),
              optionText: String(opt.optionText).trim(),
              isCorrect: opt.isCorrect === true || opt.isCorrect === 'true' || opt.isCorrect === 1,
              sortOrder: idx + 1,
            })),
          });
        }
      }

      const q = await tx.question.update({
        where: { id },
        data: {
          ...(questionText ? { questionText: questionText.trim() } : {}),
          ...(req.body.questionType ? { questionType: req.body.questionType } : {}),
          ...(courseId !== undefined ? { courseId: validCourseId } : {}),
          ...(classLevel !== undefined ? { classLevel: classLevel ? classLevel.trim() : null } : {}),
          ...(topic !== undefined ? { topic: topic ? topic.trim() : null } : {}),
          ...(marks !== undefined ? { marks: parseFloat(marks) } : {}),
          ...(negativeMarks !== undefined ? { negativeMarks: parseFloat(negativeMarks) } : {}),
          ...(difficulty ? { difficulty } : {}),
          ...(explanation !== undefined ? { explanation } : {}),
          ...(examOnly !== undefined ? { examOnly: examOnly === true || examOnly === 'true' || examOnly === 1 } : {}),
          ...(req.file ? { questionImage: `/uploads/questions/${req.file.filename}` } : {}),
          ...(status ? { status } : {}),
          version: nextVersion,
          updatedBy: req.user.id,
        },
        include: { options: true, course: true },
      });

      // Create snapshot version for audit and exam integrity
      const safeOptions = q.options || [];
      await tx.questionVersion.create({
        data: {
          questionId: q.id,
          version: nextVersion,
          questionText: q.questionText,
          optionsJson: JSON.stringify(safeOptions),
          correctAnswersJson: JSON.stringify(safeOptions.filter(o => o.isCorrect).map(o => o.optionKey)),
          marks: q.marks,
          negativeMarks: q.negativeMarks,
        },
      });

      return q;
    });

    try {
      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.email,
        actorRole: req.user.role,
        action: 'QUESTION_UPDATED',
        entityType: 'QUESTION',
        entityId: updated.questionCode,
        afterState: { id: updated.id, version: nextVersion },
        req,
      });
    } catch (auditErr) {
      console.warn('Audit log warning for question update:', auditErr.message);
    }

    return res.status(200).json({
      success: true,
      message: 'Question updated and version snapshotted.',
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk Import Questions (Supports Excel .xlsx/.xls, CSV file/text, or JSON array)
 * Optional examId attaches every newly imported question directly to the target Examination.
 */
async function bulkImportQuestions(req, res, next) {
  try {
    await ensureQuestionSchema();

    const uploadedFile = req.file || req.files?.file?.[0] || req.files?.csvFile?.[0] || null;
    const rawCsv = req.body?.csvText;
    const hasSpreadsheetInput = Boolean(uploadedFile) || Boolean(rawCsv && typeof rawCsv === 'string' && rawCsv.trim());

    if (hasSpreadsheetInput) {
      const result = await bulkImportService.executeBulkImport({
        entityType: 'questions',
        buffer: uploadedFile?.buffer || null,
        fileName: uploadedFile?.originalname || '',
        fallbackText: rawCsv || '',
        defaults: req.body || {},
        user: req.user,
        req,
      });

      return res.status(201).json({
        success: true,
        message: `Successfully uploaded ${result.importedCount} question(s)${
          result.examAttachmentCount > 0 ? ' and attached them to the examination' : ''
        }${result.skippedCount > 0 ? ` (${result.skippedCount} skipped)` : ''}.`,
        data: {
          totalRows: result.totalRows,
          importedCount: result.importedCount,
          skippedCount: result.skippedCount,
          importedIds: result.createdIds,
          importedQuestions: result.importedQuestions,
          examAttachmentCount: result.examAttachmentCount,
          errors: result.errors,
        },
      });
    }

    const defaultCourseId = req.body?.courseId && !isNaN(parseInt(req.body.courseId, 10))
      ? parseInt(req.body.courseId, 10)
      : null;
    const defaultClassLevel = req.body?.classLevel ? String(req.body.classLevel).trim() : null;
    const defaultTopic = req.body?.topic ? String(req.body.topic).trim() : null;
    const targetExamId = req.body?.examId && !isNaN(parseInt(req.body.examId, 10))
      ? parseInt(req.body.examId, 10)
      : null;

    let { questions } = req.body;
    if (typeof questions === 'string') {
      try {
        questions = JSON.parse(questions);
      } catch (_) {}
    }

    if (!questions || !Array.isArray(questions) || questions.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid Excel (.xlsx), CSV file/text, or JSON questions array is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    let targetExam = null;
    let nextQuestionNumber = 0;
    if (targetExamId) {
      targetExam = await prisma.exam.findUnique({
        where: { id: targetExamId },
        include: { examQuestions: { select: { questionNumber: true } } },
      });
      if (!targetExam) {
        return res.status(404).json({ success: false, message: 'Target examination not found.' });
      }
      if (req.user.role === 'BRANCH_ADMIN' && targetExam.branchId !== req.user.branchId) {
        return res.status(403).json({ success: false, message: 'Access denied for this examination.' });
      }
      nextQuestionNumber = targetExam.examQuestions.reduce((m, eq) => Math.max(m, eq.questionNumber || 0), 0);
    }

    let importedCount = 0;
    let skippedCount = 0;
    const errors = [];
    const importedIds = [];
    const importedQuestions = [];

    for (let i = 0; i < questions.length; i++) {
      const item = questions[i];
      if (!item || !item.questionText || !String(item.questionText).trim()) {
        skippedCount++;
        errors.push({ row: i + 1, message: `Item #${i + 1}: Missing questionText.` });
        continue;
      }

      const questionCode = await generateQuestionCode(prisma);
      const created = await prisma.question.create({
        data: {
          questionCode,
          courseId: item.courseId ? parseInt(item.courseId, 10) : (defaultCourseId || targetExam?.courseId || null),
          classLevel: item.classLevel ? String(item.classLevel).trim() : defaultClassLevel,
          topic: item.topic ? String(item.topic).trim() : defaultTopic,
          subjectId: item.subjectId ? parseInt(item.subjectId, 10) : null,
          chapterId: item.chapterId ? parseInt(item.chapterId, 10) : null,
          questionType: item.questionType || 'MCQ_SINGLE',
          questionText: String(item.questionText).trim(),
          marks: item.marks !== undefined && !isNaN(parseFloat(item.marks)) ? parseFloat(item.marks) : 1.0,
          negativeMarks: item.negativeMarks !== undefined && !isNaN(parseFloat(item.negativeMarks)) ? parseFloat(item.negativeMarks) : 0.0,
          difficulty: item.difficulty || 'MEDIUM',
          explanation: item.explanation || null,
          examOnly: req.body.examOnly === true || req.body.examOnly === 'true' || item.examOnly === true || Boolean(targetExam),
          status: 'ACTIVE',
          createdBy: req.user.id,
          options: item.options && Array.isArray(item.options) && item.options.length > 0 ? {
            create: item.options.map((opt, idx) => ({
              optionKey: opt.optionKey || String.fromCharCode(65 + idx),
              optionText: opt.optionText || '',
              isCorrect: opt.isCorrect === true || opt.isCorrect === 'true',
              sortOrder: idx + 1,
            })),
          } : undefined,
        },
        include: {
          options: true,
          course: { select: { id: true, name: true, code: true } },
        },
      });

      if (targetExam) {
        nextQuestionNumber++;
        await prisma.examQuestion.create({
          data: {
            examId: targetExam.id,
            questionId: created.id,
            questionNumber: nextQuestionNumber,
            marks: created.marks,
            negativeMarks: created.negativeMarks,
            sortOrder: nextQuestionNumber,
          },
        });
      }

      importedIds.push(created.id);
      importedQuestions.push(created);
      importedCount++;
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'QUESTIONS_BULK_IMPORTED',
      entityType: 'QUESTION_BANK',
      afterState: { importedCount, skippedCount, mode: 'JSON', examId: targetExam?.id || null },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Successfully uploaded ${importedCount} question(s)${
        targetExam ? ' and attached them to the examination' : ''
      }.`,
      data: {
        totalRows: questions.length,
        importedCount,
        skippedCount,
        importedIds,
        importedQuestions,
        examAttachmentCount: targetExam ? importedCount : 0,
        errors,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Direct delete question
 * Accessible ONLY by SUPER_ADMIN and ADMIN
 */
async function deleteQuestion(req, res, next) {
  try {
    const questionId = parseInt(req.params.id, 10);

    const existing = await prisma.question.findUnique({
      where: { id: questionId },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Question not found.',
        code: 'NOT_FOUND',
      });
    }

    const timeOption = req.body?.timeOption || req.query?.timeOption || 'IMMEDIATE';
    const scheduledAt = req.body?.scheduledAt || req.query?.scheduledAt || null;
    const deletionReason = req.body?.reason || req.query?.reason || 'Administrative question deletion';

    if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
      await prisma.question.update({
        where: { id: questionId },
        data: { status: 'INACTIVE' },
      });

      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.email,
        actorRole: req.user.role,
        action: 'QUESTION_DELETION_SCHEDULED',
        entityType: 'QUESTION',
        entityId: existing.questionCode,
        beforeState: {
          id: questionId,
          questionCode: existing.questionCode,
          timeOption,
          scheduledAt,
          deletionReason,
        },
        afterState: {
          status: 'INACTIVE (SCHEDULED_FOR_DELETION)',
          scheduledAt,
          timeOption,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `Question ${existing.questionCode} scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
        data: { id: questionId, timeOption, scheduledAt, isScheduled: true },
      });
    }

    await prisma.$transaction(async (tx) => {
      // 1. Permanently delete the question (cascades to options, versions, examQuestions, studentAnswers)
      await tx.question.delete({
        where: { id: questionId },
      });

      // 2. Mark any pending deletion request for this question as APPROVED
      await tx.contentDeletionRequest.updateMany({
        where: {
          contentType: 'QUESTION',
          contentId: questionId,
          status: 'PENDING',
        },
        data: {
          status: 'APPROVED',
          reviewedById: req.user.id,
          reviewedAt: new Date(),
          reviewNotes: 'Permanently deleted by Administrator direct action.',
        },
      });
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'QUESTION_DELETED_BY_ADMIN',
      entityType: 'QUESTION',
      entityId: existing.questionCode,
      afterState: { id: questionId, questionCode: existing.questionCode, deleted: true, deletedAt: new Date().toISOString() },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Question ${existing.questionCode} deleted successfully.`,
      data: { id: questionId, deletedAt: new Date().toISOString() },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllQuestions,
  getQuestionById,
  createQuestion,
  updateQuestion,
  bulkImportQuestions,
  deleteQuestion,
};
