// ============================================================
// LSC ExamHub - Comprehensive OMR Controller
// Complete lifecycle: Templates, Versions, Answer Keys, Sheets,
// Processing Pipeline, Manual Review, Scoring, Result Publishing, Analytics & Settings
// ============================================================

const prisma = require('../../config/database');
const path = require('path');
const fs = require('fs');
const { calculateOMRScore } = require('./scoring.service');
const { processOMRScan, DEFAULT_CONFIG } = require('./imageProcessing.service');
const { calculateSheetLayout } = require('./omrEngine');
const { generateOMRSheetCode } = require('../../utils/idGenerator');
const { recordAudit } = require('../../services/auditService');

// ------------------------------------------------------------
// 1. OMR TEMPLATES & IMMUTABLE VERSIONS
// ------------------------------------------------------------

/**
 * Get all OMR templates with version and usage details
 */
async function getAllTemplates(req, res, next) {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const userBranchId = req.user?.branchId || (req.user?.adminProfile?.branchId);
    let where = {};
    if (!isSuperAdmin && userBranchId) {
      where = {
        OR: [
          { branchId: null },
          { branchId: userBranchId },
        ],
      };
    } else if (isSuperAdmin && req.query.branchId) {
      where = { branchId: parseInt(req.query.branchId, 10) };
    }

    const templates = await prisma.oMRTemplate.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        exam: { select: { id: true, title: true, examCode: true } },
        versions: { orderBy: { versionNumber: 'desc' }, take: 1 },
        _count: { select: { omrSheets: true, answerKeys: true, results: true } },
      },
    });

    return res.status(200).json({ success: true, data: templates });
  } catch (error) {
    next(error);
  }
}

function checkOmrBranchAccess(req, branchId, actionLabel = 'access') {
  const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user?.role);
  if (isSuperOrGlobalAdmin) return null;
  const userBranchId = req.user?.branchId || req.user?.adminProfile?.branchId || req.user?.teacherProfile?.branchId;
  if (!userBranchId || (branchId !== null && branchId !== undefined && Number(branchId) !== Number(userBranchId))) {
    return {
      status: 403,
      body: {
        success: false,
        message: `Access denied. You cannot ${actionLabel} OMR resources belonging to another branch.`,
        code: 'CROSS_BRANCH_DENIED',
      },
    };
  }
  return null;
}

/**
 * Get single template by ID with all versions and question coordinates
 */
async function getTemplateById(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid OMR Template ID.' });
    }
    const template = await prisma.oMRTemplate.findUnique({
      where: { id },
      include: {
        exam: true,
        versions: {
          orderBy: { versionNumber: 'desc' },
          include: {
            questions: {
              orderBy: { questionNumber: 'asc' },
              include: { options: { orderBy: { optionLabel: 'asc' } } },
            },
          },
        },
        _count: { select: { omrSheets: true, answerKeys: true } },
      },
    });

    if (!template) {
      return res.status(404).json({ success: false, message: 'OMR Template not found.' });
    }

    const branchErr = checkOmrBranchAccess(req, template.branchId, 'view');
    if (branchErr) {
      return res.status(branchErr.status).json(branchErr.body);
    }

    return res.status(200).json({ success: true, data: template });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a new custom OMR template and its initial Version 1
 */
async function createTemplate(req, res, next) {
  try {
    const {
      name,
      code,
      description,
      pageSize = 'A4',
      orientation = 'PORTRAIT',
      questionsCount = 50,
      optionsCount = 4,
      studentIdEnabled = true,
      studentNameEnabled = true,
      rollNumberEnabled = true,
      batchEnabled = true,
      dateEnabled = true,
      setsEnabled = true,
      availableSets = 'A,B,C,D',
      examId,
    } = req.body;

    if (!name || !questionsCount) {
      return res.status(400).json({
        success: false,
        message: 'Template name and question count are required.',
      });
    }

    const qCount = parseInt(questionsCount, 10);
    const optCount = optionsCount ? parseInt(optionsCount, 10) : 4;
    const tplCode = code ? code.trim().toUpperCase() : `TPL-${Date.now().toString(36).toUpperCase()}-${qCount}Q`;
    const layout = calculateSheetLayout(qCount, optCount);

    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const userBranchId = req.user?.branchId || (req.user?.adminProfile?.branchId);
    const branchId = isSuperAdmin ? (req.body.branchId ? parseInt(req.body.branchId, 10) : null) : (userBranchId || null);

    const template = await prisma.oMRTemplate.create({
      data: {
        name: name.trim(),
        code: tplCode,
        description: description || null,
        pageSize,
        orientation,
        questionsCount: qCount,
        optionsCount: optCount,
        studentIdEnabled: Boolean(studentIdEnabled),
        studentNameEnabled: Boolean(studentNameEnabled),
        rollNumberEnabled: Boolean(rollNumberEnabled),
        batchEnabled: Boolean(batchEnabled),
        dateEnabled: Boolean(dateEnabled),
        setsEnabled: Boolean(setsEnabled),
        availableSets,
        status: 'ACTIVE',
        branchId,
        examId: examId ? parseInt(examId, 10) : null,
        layoutConfig: JSON.stringify(layout),
        createdBy: req.user.id,
        versions: {
          create: {
            versionNumber: 1,
            layoutDefinition: JSON.stringify(layout),
            status: 'ACTIVE',
            createdBy: req.user.id,
          },
        },
      },
      include: {
        versions: true,
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_TEMPLATE_CREATED',
      entityType: 'OMR_TEMPLATE',
      entityId: String(template.id),
      afterState: { id: template.id, name: template.name, code: template.code, questionsCount: qCount },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `OMR Template "${template.name}" created successfully with Version 1.`,
      data: template,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Update template metadata
 */
async function updateTemplate(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, description, status, examId } = req.body;

    const updated = await prisma.oMRTemplate.update({
      where: { id },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(description !== undefined ? { description } : {}),
        ...(status ? { status } : {}),
        ...(examId !== undefined ? { examId: examId ? parseInt(examId, 10) : null } : {}),
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_TEMPLATE_UPDATED',
      entityType: 'OMR_TEMPLATE',
      entityId: String(id),
      afterState: updated,
      req,
    });

    return res.status(200).json({ success: true, message: 'Template updated successfully.', data: updated });
  } catch (error) {
    next(error);
  }
}

/**
 * Create a new immutable template version (V2, V3...)
 */
async function createTemplateVersion(req, res, next) {
  try {
    const templateId = parseInt(req.params.id, 10);
    const { layoutDefinition, questionLayout, optionLayout, markerLayout } = req.body;

    const template = await prisma.oMRTemplate.findUnique({
      where: { id: templateId },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    });

    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found.' });
    }

    const nextVersionNum = (template.versions[0]?.versionNumber || 0) + 1;
    const finalLayout = layoutDefinition || template.layoutConfig || JSON.stringify(calculateSheetLayout(template.questionsCount, template.optionsCount));

    const newVersion = await prisma.oMRTemplateVersion.create({
      data: {
        templateId,
        versionNumber: nextVersionNum,
        layoutDefinition: typeof finalLayout === 'string' ? finalLayout : JSON.stringify(finalLayout),
        questionLayout: questionLayout ? JSON.stringify(questionLayout) : null,
        optionLayout: optionLayout ? JSON.stringify(optionLayout) : null,
        markerLayout: markerLayout ? JSON.stringify(markerLayout) : null,
        status: 'ACTIVE',
        createdBy: req.user.id,
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_TEMPLATE_VERSION_CREATED',
      entityType: 'OMR_TEMPLATE_VERSION',
      entityId: String(newVersion.id),
      afterState: { templateId, versionNumber: nextVersionNum },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Template Version ${nextVersionNum} published successfully.`,
      data: newVersion,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all versions for a template
 */
async function getTemplateVersions(req, res, next) {
  try {
    const templateId = parseInt(req.params.id, 10);
    const versions = await prisma.oMRTemplateVersion.findMany({
      where: { templateId },
      orderBy: { versionNumber: 'desc' },
      include: {
        _count: { select: { sheets: true, results: true } },
      },
    });

    return res.status(200).json({ success: true, data: versions });
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------
// 2. OMR ANSWER KEYS MANAGEMENT
// ------------------------------------------------------------

/**
 * Get answer keys filtered by examId or templateId
 */
async function getAnswerKeys(req, res, next) {
  try {
    const { examId, templateId, questionSet } = req.query;

    const where = {};
    if (examId) where.examId = parseInt(examId, 10);
    if (templateId) where.templateId = parseInt(templateId, 10);
    if (questionSet) where.questionSet = questionSet.toUpperCase();

    const answerKeys = await prisma.oMRAnswerKey.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        exam: { select: { id: true, title: true, examCode: true } },
        template: { select: { id: true, name: true, code: true, questionsCount: true } },
        templateVersion: { select: { id: true, versionNumber: true } },
        items: { orderBy: { questionNumber: 'asc' } },
      },
    });

    return res.status(200).json({ success: true, data: answerKeys });
  } catch (error) {
    next(error);
  }
}

/**
 * Create or replace an answer key for an Exam/Template/Question Set
 */
async function createAnswerKey(req, res, next) {
  try {
    const { examId, templateId, templateVersionId, questionSet = 'A', name, items = [] } = req.body;

    if (!templateId || !name) {
      return res.status(400).json({ success: false, message: 'Template ID and Answer Key Name are required.' });
    }

    const tId = parseInt(templateId, 10);
    const eId = examId ? parseInt(examId, 10) : null;
    const vId = templateVersionId ? parseInt(templateVersionId, 10) : null;
    const qSet = (questionSet || 'A').toUpperCase().trim();

    // Check if an existing answer key exists for this exam + template + set
    const existing = await prisma.oMRAnswerKey.findFirst({
      where: {
        templateId: tId,
        examId: eId,
        questionSet: qSet,
      },
    });

    let answerKeyRecord;
    if (existing) {
      // Update existing key
      answerKeyRecord = await prisma.$transaction(async (tx) => {
        await tx.oMRAnswerKeyItem.deleteMany({ where: { answerKeyId: existing.id } });
        if (items.length > 0) {
          await tx.oMRAnswerKeyItem.createMany({
            data: items.map(item => ({
              answerKeyId: existing.id,
              questionNumber: parseInt(item.questionNumber, 10),
              correctOption: (item.correctOption || 'A').toUpperCase().trim(),
              marks: item.marks !== undefined ? Number(item.marks) : 1.0,
              negativeMarks: item.negativeMarks !== undefined ? Number(item.negativeMarks) : 0.25,
            })),
          });
        }
        return tx.oMRAnswerKey.update({
          where: { id: existing.id },
          data: { name, updatedAt: new Date() },
          include: { items: { orderBy: { questionNumber: 'asc' } } },
        });
      });
    } else {
      // Create new answer key
      answerKeyRecord = await prisma.$transaction(async (tx) => {
        const ak = await tx.oMRAnswerKey.create({
          data: {
            name,
            examId: eId,
            templateId: tId,
            templateVersionId: vId,
            questionSet: qSet,
            createdBy: req.user.id,
          },
        });

        if (items.length > 0) {
          await tx.oMRAnswerKeyItem.createMany({
            data: items.map(item => ({
              answerKeyId: ak.id,
              questionNumber: parseInt(item.questionNumber, 10),
              correctOption: (item.correctOption || 'A').toUpperCase().trim(),
              marks: item.marks !== undefined ? Number(item.marks) : 1.0,
              negativeMarks: item.negativeMarks !== undefined ? Number(item.negativeMarks) : 0.25,
            })),
          });
        }

        return tx.oMRAnswerKey.findUnique({
          where: { id: ak.id },
          include: { items: { orderBy: { questionNumber: 'asc' } } },
        });
      });
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_ANSWER_KEY_CONFIGURED',
      entityType: 'OMR_ANSWER_KEY',
      entityId: String(answerKeyRecord.id),
      afterState: { id: answerKeyRecord.id, name, questionSet: qSet, itemsCount: items.length },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Answer Key for Set ${qSet} saved with ${items.length} questions.`,
      data: answerKeyRecord,
    });
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------
// 3. OMR SHEET GENERATOR (SINGLE & BULK)
// ------------------------------------------------------------

/**
 * Generate a single printable OMR Sheet
 */
async function generateSheet(req, res, next) {
  try {
    const { templateId, examId, studentId, questionSet = 'A' } = req.body;

    let template = null;
    if (templateId) {
      template = await prisma.oMRTemplate.findUnique({
        where: { id: parseInt(templateId, 10) },
        include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
      });
    }

    if (!template) {
      template = await prisma.oMRTemplate.findFirst({
        orderBy: { id: 'asc' },
        include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
      });
    }

    if (!template) {
      return res.status(404).json({
        success: false,
        message: 'No active OMR template found. Please create an OMR template first.',
        code: 'OMR_TEMPLATE_NOT_FOUND',
      });
    }

    const sheetCode = await generateOMRSheetCode();
    const resolvedExamId = examId && examId !== 'none' && examId !== 'blank' ? parseInt(examId, 10) : null;
    const resolvedStudentId = studentId ? parseInt(studentId, 10) : null;
    const resolvedVersionId = template?.versions[0]?.id || null;

    const sheet = await prisma.oMRSheet.create({
      data: {
        templateId: template.id,
        templateVersionId: resolvedVersionId,
        examId: resolvedExamId,
        studentId: resolvedStudentId,
        questionSet: (questionSet || 'A').toUpperCase(),
        sheetCode,
        status: 'GENERATED',
        createdBy: req.user.id,
      },
      include: {
        template: true,
        templateVersion: true,
        exam: { select: { id: true, title: true, examCode: true } },
        student: { select: { id: true, fullName: true, studentId: true } },
      },
    });

    let layoutObj = {};
    try {
      layoutObj = JSON.parse(sheet.templateVersion?.layoutDefinition || template.layoutConfig || '{}');
    } catch (_) {
      layoutObj = calculateSheetLayout(template.questionsCount, template.optionsCount);
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_SHEET_GENERATED',
      entityType: 'OMR_SHEET',
      entityId: String(sheet.id),
      afterState: { sheetCode, templateId: template.id, examId: resolvedExamId },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Printable OMR sheet created (${sheetCode}).`,
      data: { sheet, layout: layoutObj },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk generate OMR sheets for a course or batch of students
 */
async function bulkGenerateSheets(req, res, next) {
  try {
    const { templateId, examId, count = 10, batchId, courseId, questionSet = 'A' } = req.body;

    const tplId = parseInt(templateId, 10);
    const template = await prisma.oMRTemplate.findUnique({
      where: { id: tplId },
      include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
    });

    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found.' });
    }

    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const userBranchId = req.user?.branchId || (req.user?.adminProfile?.branchId);

    let students = [];
    if (batchId || courseId) {
      const studentWhere = {};
      if (batchId) studentWhere.batchId = parseInt(batchId, 10);
      if (courseId) studentWhere.courseId = parseInt(courseId, 10);
      if (!isSuperAdmin && userBranchId) {
        studentWhere.branchId = userBranchId;
      }
      students = await prisma.studentProfile.findMany({
        where: studentWhere,
        take: 150,
      });
    }

    const totalToGenerate = students.length > 0 ? students.length : Math.min(parseInt(count, 10) || 10, 100);
    const sets = ['A', 'B', 'C', 'D'];
    const sheetPayloads = [];

    for (let i = 0; i < totalToGenerate; i++) {
      const sheetCode = await generateOMRSheetCode();
      const student = students[i] || null;
      const assignedSet = questionSet === 'BALANCED' ? sets[i % sets.length] : (questionSet || 'A');

      sheetPayloads.push({
        templateId: template.id,
        templateVersionId: template.versions[0]?.id || null,
        examId: examId ? parseInt(examId, 10) : null,
        studentId: student ? student.id : null,
        questionSet: assignedSet,
        sheetCode,
        status: 'GENERATED',
        createdBy: req.user.id,
      });
    }

    const createdSheets = await prisma.$transaction(
      sheetPayloads.map((data) => prisma.oMRSheet.create({ data }))
    );

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_BULK_GENERATED',
      entityType: 'OMR_SHEET',
      entityId: `BULK_${createdSheets.length}`,
      afterState: { count: createdSheets.length, templateId: template.id },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Successfully generated ${createdSheets.length} OMR printable sheets.`,
      data: { count: createdSheets.length, sheets: createdSheets },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all generated printable sheets for history
 */
async function getAllSheets(req, res, next) {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const userBranchId = req.user?.branchId || (req.user?.adminProfile?.branchId);
    let where = {};
    if (!isSuperAdmin && userBranchId) {
      where = {
        OR: [
          { exam: { branchId: userBranchId } },
          { student: { branchId: userBranchId } },
          { template: { branchId: userBranchId } },
        ],
      };
    }

    const sheets = await prisma.oMRSheet.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 60,
      include: {
        template: { select: { id: true, name: true, code: true, questionsCount: true, pageSize: true } },
        templateVersion: { select: { id: true, versionNumber: true } },
        exam: { select: { id: true, title: true, examCode: true } },
        student: { select: { id: true, fullName: true, studentId: true } },
        _count: { select: { scans: true } },
      },
    });

    return res.status(200).json({ success: true, data: sheets });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a generated printable OMR sheet (ADMIN and SUPER_ADMIN only)
 */
async function deleteSheet(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid sheet ID.' });
    }

    const sheet = await prisma.oMRSheet.findUnique({
      where: { id },
      include: { template: true },
    });

    if (!sheet) {
      return res.status(404).json({ success: false, message: 'OMR Sheet not found.' });
    }

    const sheetDetail = await prisma.oMRSheet.findUnique({
      where: { id },
      select: { exam: { select: { branchId: true } }, student: { select: { branchId: true } }, template: { select: { branchId: true } } },
    });
    const sheetBranchId = sheetDetail?.exam?.branchId || sheetDetail?.student?.branchId || sheetDetail?.template?.branchId;
    const sheetErr = checkOmrBranchAccess(req, sheetBranchId, 'delete');
    if (sheetErr) return res.status(sheetErr.status).json(sheetErr.body);

    // Unlink any scans associated with this sheet
    await prisma.oMRScanUpload.updateMany({
      where: { omrSheetId: id },
      data: { omrSheetId: null },
    });

    await prisma.oMRSheet.delete({
      where: { id },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_SHEET_DELETED',
      entityType: 'OMR_SHEET',
      entityId: String(id),
      beforeState: { sheetCode: sheet.sheetCode, templateId: sheet.templateId },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `OMR sheet ${sheet.sheetCode} deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------
// 4. OMR SCAN UPLOAD & PROCESSING PIPELINE
// ------------------------------------------------------------

/**
 * Upload and process single scanned OMR sheet
 */
async function uploadAndProcessOMR(req, res, next) {
  try {
    const { omrSheetId, examId, studentId, questionSet = 'A' } = req.body;

    let uploadedFile = '/uploads/omr-scans/sample_omr_scan.png';
    let filePath = null;
    let originalFileName = 'sample_omr_scan.png';
    let mimeType = 'image/png';
    let fileSize = 102400;

    if (req.file) {
      uploadedFile = `/uploads/omr-scans/${req.file.filename}`;
      filePath = req.file.path;
      originalFileName = req.file.originalname;
      mimeType = req.file.mimetype;
      fileSize = req.file.size;
    }

    // Resolve template, question count, and answer key
    let questionsCount = 50;
    let optionsCount = 4;
    let answerKeyMap = {};
    const parsedExamId = examId && examId !== 'none' && examId !== 'blank' ? parseInt(examId, 10) : NaN;
    const parsedSheetId = omrSheetId && omrSheetId !== 'none' ? parseInt(omrSheetId, 10) : NaN;
    let resolvedExamId = !Number.isNaN(parsedExamId) ? parsedExamId : null;
    let resolvedSheetId = !Number.isNaN(parsedSheetId) ? parsedSheetId : null;

    let resolvedStudentProfile = null;
    if (studentId && studentId !== 'none' && String(studentId).trim()) {
      const trimmedStudent = String(studentId).trim();
      const numericStudentId = parseInt(trimmedStudent, 10);
      resolvedStudentProfile = await prisma.studentProfile.findFirst({
        where: !Number.isNaN(numericStudentId) && String(numericStudentId) === trimmedStudent
          ? { id: numericStudentId }
          : { studentId: trimmedStudent },
        select: { id: true, studentId: true },
      });
    }

    if (resolvedSheetId) {
      const sheet = await prisma.oMRSheet.findUnique({
        where: { id: resolvedSheetId },
        include: { template: true, student: { select: { id: true, studentId: true } } },
      });
      if (sheet) {
        questionsCount = sheet.template.questionsCount;
        optionsCount = sheet.template.optionsCount;
        if (!resolvedExamId) resolvedExamId = sheet.examId;
        if (!resolvedStudentProfile && sheet.student) resolvedStudentProfile = sheet.student;
      }
    }

    let autoTemplate = null;
    if (!resolvedSheetId && (resolvedExamId || resolvedStudentProfile)) {
      if (resolvedExamId) {
        const akForTemplate = await prisma.oMRAnswerKey.findFirst({
          where: { examId: resolvedExamId, isActive: true },
          orderBy: { updatedAt: 'desc' },
          include: {
            template: {
              include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
            },
          },
        });
        autoTemplate = akForTemplate?.template || null;
      }
      if (!autoTemplate) {
        autoTemplate = await prisma.oMRTemplate.findFirst({
          orderBy: { id: 'asc' },
          include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
        });
      }
      if (autoTemplate) {
        questionsCount = autoTemplate.questionsCount;
        optionsCount = autoTemplate.optionsCount;
      }
    }

    // Fetch answer key if exam linked
    if (resolvedExamId) {
      const ak = await prisma.oMRAnswerKey.findFirst({
        where: {
          examId: resolvedExamId,
          questionSet: (questionSet || 'A').toUpperCase(),
        },
        include: { items: true },
      });

      if (ak && ak.items.length > 0) {
        questionsCount = ak.items.length;
        ak.items.forEach(it => {
          answerKeyMap[it.questionNumber] = it.correctOption;
        });
      } else {
        // Fallback to exam MCQ questions
        const exam = await prisma.exam.findUnique({
          where: { id: resolvedExamId },
          include: {
            examQuestions: {
              include: { question: { include: { options: true } } },
              orderBy: { sortOrder: 'asc' },
            },
          },
        });
        if (exam && exam.examQuestions.length > 0) {
          questionsCount = exam.examQuestions.length;
          exam.examQuestions.forEach((eq, idx) => {
            const correct = eq.question.options.find(o => o.isCorrect);
            if (correct) answerKeyMap[idx + 1] = correct.optionKey;
          });
        }
      }
    }

    // Execute pure JavaScript Image Processing via Jimp
    const detectionResult = await processOMRScan({
      imageInput: filePath,
      questionsCount,
      optionsCount,
      answerKey: answerKeyMap,
    });

    // Score authoritatively
    const scoreResult = calculateOMRScore({
      answerKey: answerKeyMap,
      detectedAnswers: detectionResult.detectedAnswers,
    });

    const autoSheetCode = (!resolvedSheetId && autoTemplate && (resolvedExamId || resolvedStudentProfile))
      ? await generateOMRSheetCode()
      : null;

    const scan = await prisma.$transaction(async (tx) => {
      let effectiveSheetId = resolvedSheetId;
      if (!effectiveSheetId && autoTemplate && autoSheetCode) {
        const autoSheet = await tx.oMRSheet.create({
          data: {
            templateId: autoTemplate.id,
            templateVersionId: autoTemplate.versions?.[0]?.id || null,
            examId: resolvedExamId,
            studentId: resolvedStudentProfile?.id || null,
            questionSet: (questionSet || detectionResult.detectedQuestionSet || 'A').toUpperCase(),
            sheetCode: autoSheetCode,
            status: 'SCANNED',
            createdBy: req.user.id,
          },
        });
        effectiveSheetId = autoSheet.id;
      }

      const detectedStudentCode = resolvedStudentProfile?.studentId
        || (studentId && studentId !== 'none' ? String(studentId).trim() : '')
        || detectionResult.detectedRollNumber
        || '202601';

      const s = await tx.oMRScanUpload.create({
        data: {
          omrSheetId: effectiveSheetId,
          studentIdDetected: detectedStudentCode,
          questionSetDetected: questionSet || detectionResult.detectedQuestionSet || 'A',
          uploadedFile,
          filePath,
          originalFileName,
          mimeType,
          fileSize,
          processingStatus: detectionResult.requiresReview ? 'REVIEW_REQUIRED' : 'PROCESSED',
          confidenceScore: detectionResult.averageConfidence,
          rawDetectionsJson: JSON.stringify({ detectionResult, scoreResult }),
          uploadedBy: req.user.id,
        },
      });

      // Save answer records
      await tx.oMRAnswer.createMany({
        data: detectionResult.detectedAnswers.map(da => ({
          scanId: s.id,
          questionNumber: da.questionNumber,
          detectedOption: da.detectedOption,
          confidence: da.confidence,
          markIntensity: da.markIntensity,
          status: da.status,
          isBlank: da.isBlank,
          isMultiple: da.isMultiple,
          isManualVerified: !da.isFlaggedForReview,
          verifiedOption: da.detectedOption,
        })),
      });

      return s;
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_UPLOADED_AND_PROCESSED',
      entityType: 'OMR_SCAN',
      entityId: String(scan.id),
      afterState: {
        scanId: scan.id,
        confidence: detectionResult.averageConfidence,
        requiresReview: detectionResult.requiresReview,
        finalScore: scoreResult.finalMarks,
      },
      req,
    });

    return res.status(201).json({
      success: true,
      message: detectionResult.requiresReview
        ? 'OMR processed. Low-confidence bubbles detected — sent to Manual Review queue.'
        : 'OMR processed successfully with high confidence.',
      data: {
        scanId: scan.id,
        status: scan.processingStatus,
        confidence: detectionResult.averageConfidence,
        scoreResult,
        requiresReview: detectionResult.requiresReview,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get processing queue status and breakdown
 */
async function getProcessingQueue(req, res, next) {
  try {
    const [total, queued, processing, processed, reviewRequired, failed, recent] = await Promise.all([
      prisma.oMRScanUpload.count(),
      prisma.oMRScanUpload.count({ where: { processingStatus: 'QUEUED' } }),
      prisma.oMRScanUpload.count({ where: { processingStatus: 'PROCESSING' } }),
      prisma.oMRScanUpload.count({ where: { processingStatus: 'PROCESSED' } }),
      prisma.oMRScanUpload.count({ where: { processingStatus: 'REVIEW_REQUIRED' } }),
      prisma.oMRScanUpload.count({ where: { processingStatus: 'FAILED' } }),
      prisma.oMRScanUpload.findMany({
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          omrSheetId: true,
          uploadedFile: true,
          originalFileName: true,
          studentIdDetected: true,
          questionSetDetected: true,
          processingStatus: true,
          confidenceScore: true,
          errorMessage: true,
          createdAt: true,
          omrSheet: { select: { id: true, sheetCode: true } },
        },
      }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        summary: { total, queued, processing, processed, reviewRequired, failed },
        recent,
      },
    });
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------
// 5. OMR MANUAL REVIEW & CORRECTION STUDIO
// ------------------------------------------------------------

/**
 * Get all scans for review queue
 */
async function getAllScans(req, res, next) {
  try {
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const userBranchId = req.user?.branchId || (req.user?.adminProfile?.branchId);
    let where = {};
    if (!isSuperAdmin && userBranchId) {
      where = {
        omrSheet: {
          OR: [
            { exam: { branchId: userBranchId } },
            { student: { branchId: userBranchId } },
            { template: { branchId: userBranchId } },
          ],
        },
      };
    }

    const scans = await prisma.oMRScanUpload.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        omrSheetId: true,
        uploadedFile: true,
        originalFileName: true,
        mimeType: true,
        fileSize: true,
        pageNumber: true,
        studentIdDetected: true,
        questionSetDetected: true,
        processingStatus: true,
        confidenceScore: true,
        errorMessage: true,
        createdAt: true,
        updatedAt: true,
        omrSheet: {
          include: {
            exam: { select: { id: true, title: true, examCode: true } },
            template: { select: { id: true, name: true, questionsCount: true } },
          },
        },
        _count: { select: { answers: true, reviews: true } },
      },
    });

    return res.status(200).json({ success: true, data: scans });
  } catch (error) {
    next(error);
  }
}

/**
 * Get full review details for a scan: original image, detected answers, confidence
 */
async function getScanDetailsForReview(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid scan ID.' });
    }
    const scan = await prisma.oMRScanUpload.findUnique({
      where: { id },
      include: {
        omrSheet: {
          include: {
            template: true,
            exam: { select: { id: true, title: true, examCode: true, branchId: true } },
            student: { select: { id: true, fullName: true, studentId: true, branchId: true } },
          },
        },
        answers: { orderBy: { questionNumber: 'asc' } },
        reviews: {
          orderBy: { createdAt: 'desc' },
          include: {
            reviewer: { select: { id: true, email: true } },
            corrections: { orderBy: { questionNumber: 'asc' } },
          },
        },
      },
    });

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan record not found.' });
    }

    let scanBranchId = scan.omrSheet?.exam?.branchId || scan.omrSheet?.student?.branchId || scan.omrSheet?.template?.branchId;
    if (!scanBranchId && scan.studentIdDetected) {
      const st = await prisma.studentProfile.findFirst({ where: { studentId: scan.studentIdDetected }, select: { branchId: true } });
      scanBranchId = st?.branchId || null;
    }
    const scanViewErr = checkOmrBranchAccess(req, scanBranchId, 'view');
    if (scanViewErr) return res.status(scanViewErr.status).json(scanViewErr.body);

    return res.status(200).json({ success: true, data: scan });
  } catch (error) {
    next(error);
  }
}

/**
 * Save manual review corrections and lock verification
 */
async function verifyScanAnswers(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid scan ID.' });
    }
    const { corrections = [], reviewNote = '' } = req.body;

    const scan = await prisma.oMRScanUpload.findUnique({
      where: { id },
      include: {
        answers: true,
        omrSheet: {
          include: {
            exam: { select: { branchId: true } },
            student: { select: { branchId: true } },
            template: { select: { branchId: true } },
          },
        },
      },
    });

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan not found.' });
    }

    let verifyBranchId = scan.omrSheet?.exam?.branchId || scan.omrSheet?.student?.branchId || scan.omrSheet?.template?.branchId;
    if (!verifyBranchId && scan.studentIdDetected) {
      const st = await prisma.studentProfile.findFirst({ where: { studentId: scan.studentIdDetected }, select: { branchId: true } });
      verifyBranchId = st?.branchId || null;
    }
    const verifyErr = checkOmrBranchAccess(req, verifyBranchId, 'verify');
    if (verifyErr) return res.status(verifyErr.status).json(verifyErr.body);

    await prisma.$transaction(async (tx) => {
      // Create Review Entry
      const review = await tx.oMRReview.create({
        data: {
          scanId: id,
          reviewerId: req.user.id,
          status: 'APPROVED',
          reviewNote: reviewNote || 'Verified and updated by administrator.',
          reviewedAt: new Date(),
        },
      });

      // Apply each correction cleanly in parallel inside transaction
      const nowVerified = new Date();
      await Promise.all(
        corrections.map(async (corr) => {
          const existingAns = scan.answers.find((a) => a.questionNumber === corr.questionNumber);
          const originalAnswer = existingAns ? existingAns.detectedOption : null;
          const correctedAnswer = (corr.verifiedOption || corr.correctedAnswer || '').toUpperCase().trim() || null;

          await tx.oMRAnswer.updateMany({
            where: {
              scanId: id,
              questionNumber: corr.questionNumber,
            },
            data: {
              verifiedOption: correctedAnswer,
              isManualVerified: true,
              isBlank: !correctedAnswer,
              isMultiple: false,
              status: 'VALID',
              verifiedBy: req.user.id,
              verifiedAt: nowVerified,
            },
          });

          await tx.oMRCorrection.create({
            data: {
              reviewId: review.id,
              questionNumber: corr.questionNumber,
              originalAnswer,
              correctedAnswer,
              reason: corr.reason || 'Manual correction applied by reviewer.',
              correctedBy: req.user.id,
            },
          });
        })
      );

      // Update scan status
      await tx.oMRScanUpload.update({
        where: { id },
        data: {
          processingStatus: 'VERIFIED',
          updatedAt: new Date(),
        },
      });
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_ANSWER_CORRECTED',
      entityType: 'OMR_SCAN',
      entityId: String(id),
      afterState: { correctionsCount: corrections.length, scanId: id },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Verified and saved ${corrections.length} answer corrections.`,
    });
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------
// 6. OMR AUTHORITATIVE RESULTS & STUDENT PUBLISHING
// ------------------------------------------------------------

/**
 * List all OMR results
 */
async function getResults(req, res, next) {
  try {
    const { examId, status } = req.query;
    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const userBranchId = req.user?.branchId || (req.user?.adminProfile?.branchId);

    const andConditions = [];
    if (examId) andConditions.push({ examId: parseInt(examId, 10) });
    if (status) andConditions.push({ status: status.toUpperCase() });

    if (!isSuperAdmin && userBranchId) {
      andConditions.push({
        OR: [
          { exam: { branchId: userBranchId } },
          { student: { branchId: userBranchId } },
          { template: { branchId: userBranchId } },
        ],
      });
    } else if (isSuperAdmin && req.query.branchId) {
      const bId = parseInt(req.query.branchId, 10);
      andConditions.push({
        OR: [
          { exam: { branchId: bId } },
          { student: { branchId: bId } },
          { template: { branchId: bId } },
        ],
      });
    }

    const where = andConditions.length > 0 ? { AND: andConditions } : {};

    const results = await prisma.oMRResult.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        exam: { select: { id: true, title: true, examCode: true } },
        student: { select: { id: true, fullName: true, studentId: true } },
        omrSheet: { select: { id: true, sheetCode: true } },
        template: { select: { id: true, name: true, code: true } },
      },
    });

    return res.status(200).json({ success: true, data: results });
  } catch (error) {
    next(error);
  }
}

/**
 * Publish OMR Result into the official Learn Study Center student Result portal!
 */
async function publishResult(req, res, next) {
  try {
    const scanId = parseInt(req.params.id, 10);
    if (!scanId || isNaN(scanId)) {
      return res.status(400).json({ success: false, message: 'Invalid scan ID.' });
    }

    const scan = await prisma.oMRScanUpload.findUnique({
      where: { id: scanId },
      include: {
        answers: { orderBy: { questionNumber: 'asc' } },
        omrSheet: {
          include: {
            template: true,
            templateVersion: true,
            exam: {
              include: {
                examQuestions: {
                  include: { question: { include: { options: true } } },
                  orderBy: { sortOrder: 'asc' },
                },
              },
            },
            student: true,
          },
        },
      },
    });

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan record not found.' });
    }

    if (!scan.omrSheet?.examId) {
      return res.status(400).json({ success: false, message: 'Cannot publish result: sheet is not linked to an exam.' });
    }

    const exam = scan.omrSheet.exam;
    let student = scan.omrSheet.student;

    // If student not directly linked, search student by studentIdDetected
    if (!student && scan.studentIdDetected) {
      student = await prisma.studentProfile.findFirst({
        where: { studentId: scan.studentIdDetected },
      });
    }

    if (!student) {
      return res.status(400).json({
        success: false,
        message: 'No matching student found or detected for this OMR scan. Please link the sheet to a student before publishing.',
        code: 'OMR_STUDENT_NOT_LINKED',
      });
    }

    const pubBranchId = exam?.branchId || student?.branchId || scan.omrSheet?.template?.branchId;
    const pubErr = checkOmrBranchAccess(req, pubBranchId, 'publish');
    if (pubErr) return res.status(pubErr.status).json(pubErr.body);

    // Build answer key map
    const answerKeyMap = {};
    const ak = await prisma.oMRAnswerKey.findFirst({
      where: { examId: exam.id, questionSet: scan.questionSetDetected || 'A' },
      include: { items: true },
    });

    if (ak && ak.items.length > 0) {
      ak.items.forEach(it => { answerKeyMap[it.questionNumber] = it.correctOption; });
    } else {
      exam.examQuestions.forEach((eq, idx) => {
        const correct = eq.question.options.find(o => o.isCorrect);
        if (correct) answerKeyMap[idx + 1] = correct.optionKey;
      });
    }

    // Authoritative calculation
    const score = calculateOMRScore({
      answerKey: answerKeyMap,
      detectedAnswers: scan.answers,
    });

    const grade = score.percentage >= 80 ? 'A+' : score.percentage >= 60 ? 'A' : score.percentage >= 40 ? 'B' : 'F';

    // Transactionally create ExamAttempt + Official Result + OMRResult
    const publishedData = await prisma.$transaction(async (tx) => {
      // Find or create ExamAttempt
      let attempt = await tx.examAttempt.findFirst({
        where: { examId: exam.id, studentId: student.id },
      });

      if (!attempt) {
        attempt = await tx.examAttempt.create({
          data: {
            examId: exam.id,
            studentId: student.id,
            status: 'SUBMITTED',
            submissionReason: 'OMR',
            startedAt: new Date(),
            expiresAt: new Date(),
            submittedAt: new Date(),
            score: score.finalMarks,
            totalMarks: score.maxPossibleMarks,
            percentage: score.percentage,
            correctCount: score.correctAnswers,
            wrongCount: score.wrongAnswers,
            unansweredCount: score.unanswered,
          },
        });
      } else {
        attempt = await tx.examAttempt.update({
          where: { id: attempt.id },
          data: {
            score: score.finalMarks,
            totalMarks: score.maxPossibleMarks,
            percentage: score.percentage,
            correctCount: score.correctAnswers,
            wrongCount: score.wrongAnswers,
            unansweredCount: score.unanswered,
            status: 'SUBMITTED',
            submissionReason: 'OMR',
            submittedAt: new Date(),
          },
        });
      }

      // Upsert official Result
      const officialResult = await tx.result.upsert({
        where: { attemptId: attempt.id },
        create: {
          attemptId: attempt.id,
          studentId: student.id,
          examId: exam.id,
          totalMarks: score.maxPossibleMarks,
          obtainedMarks: score.finalMarks,
          percentage: score.percentage,
          correctCount: score.correctAnswers,
          wrongCount: score.wrongAnswers,
          unansweredCount: score.unanswered,
          negativeMarks: score.negativeMarks,
          finalScore: score.finalMarks,
          grade,
          resultStatus: score.percentage >= 40 ? 'PASSED' : 'FAILED',
          isPublished: true,
          publishedAt: new Date(),
        },
        update: {
          totalMarks: score.maxPossibleMarks,
          obtainedMarks: score.finalMarks,
          percentage: score.percentage,
          correctCount: score.correctAnswers,
          wrongCount: score.wrongAnswers,
          unansweredCount: score.unanswered,
          negativeMarks: score.negativeMarks,
          finalScore: score.finalMarks,
          grade,
          resultStatus: score.percentage >= 40 ? 'PASSED' : 'FAILED',
          isPublished: true,
          publishedAt: new Date(),
        },
      });

      // Update existing OMRResult for this sheet/exam/student or create a new one
      const existingOmrResult = scan.omrSheetId
        ? await tx.oMRResult.findFirst({
            where: {
              omrSheetId: scan.omrSheetId,
              examId: exam.id,
              studentId: student.id,
            },
          })
        : null;

      const omrResultPayload = {
        omrSheetId: scan.omrSheetId,
        examId: exam.id,
        studentId: student.id,
        templateId: scan.omrSheet?.templateId || null,
        templateVersionId: scan.omrSheet?.templateVersionId || null,
        questionSet: scan.questionSetDetected || 'A',
        totalQuestions: score.totalQuestions,
        correctAnswers: score.correctAnswers,
        wrongAnswers: score.wrongAnswers,
        unanswered: score.unanswered,
        multipleMarks: score.multipleMarks,
        invalidAnswers: score.invalidAnswers,
        positiveMarks: score.positiveMarks,
        negativeMarks: score.negativeMarks,
        finalMarks: score.finalMarks,
        percentage: score.percentage,
        status: 'PUBLISHED',
        resultId: officialResult.id,
        reviewedBy: req.user.id,
        reviewedAt: new Date(),
        publishedAt: new Date(),
      };

      const omrResult = existingOmrResult
        ? await tx.oMRResult.update({
            where: { id: existingOmrResult.id },
            data: omrResultPayload,
          })
        : await tx.oMRResult.create({ data: omrResultPayload });

      return { officialResult, omrResult, attempt };
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_RESULT_PUBLISHED',
      entityType: 'OMR_RESULT',
      entityId: String(publishedData.omrResult.id),
      afterState: {
        resultId: publishedData.officialResult.id,
        score: score.finalMarks,
        studentId: student.id,
        examId: exam.id,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `OMR Result for ${student.fullName} published successfully! Visible in student portal.`,
      data: publishedData,
    });
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------
// 7. OMR ANALYTICS & QUESTION-LEVEL METRICS
// ------------------------------------------------------------

/**
 * Get aggregate batch analytics + question-level difficulty breakdown
 */
async function getOMRAnalytics(req, res, next) {
  try {
    const { examId } = req.query;
    const where = {};
    if (examId) where.examId = parseInt(examId, 10);

    const omrResults = await prisma.oMRResult.findMany({
      where,
      include: {
        student: { select: { id: true, fullName: true, studentId: true } },
      },
    });

    const totalResults = omrResults.length;
    let avgScore = 0;
    let highestScore = 0;
    let lowestScore = 100;
    let totalBlanks = 0;
    let totalMultiples = 0;

    if (totalResults > 0) {
      let sum = 0;
      highestScore = Number(omrResults[0].finalMarks);
      lowestScore = Number(omrResults[0].finalMarks);

      omrResults.forEach(r => {
        const marks = Number(r.finalMarks);
        sum += marks;
        if (marks > highestScore) highestScore = marks;
        if (marks < lowestScore) lowestScore = marks;
        totalBlanks += r.unanswered;
        totalMultiples += r.multipleMarks;
      });
      avgScore = Number((sum / totalResults).toFixed(2));
    } else {
      lowestScore = 0;
    }

    // Question-level analytics from answers
    const allAnswers = await prisma.oMRAnswer.findMany({
      take: 1500,
    });

    const qStats = {};
    allAnswers.forEach(ans => {
      const q = ans.questionNumber;
      if (!qStats[q]) qStats[q] = { total: 0, valid: 0, blank: 0, multiple: 0, verified: 0 };
      qStats[q].total++;
      if (ans.isBlank) qStats[q].blank++;
      else if (ans.isMultiple) qStats[q].multiple++;
      else qStats[q].valid++;
      if (ans.isManualVerified) qStats[q].verified++;
    });

    const questionAnalysis = Object.keys(qStats)
      .map(qNum => {
        const item = qStats[qNum];
        return {
          questionNumber: parseInt(qNum, 10),
          totalAttempts: item.total,
          correctRate: item.total ? Math.round((item.valid / item.total) * 100) : 0,
          blankRate: item.total ? Math.round((item.blank / item.total) * 100) : 0,
          multipleRate: item.total ? Math.round((item.multiple / item.total) * 100) : 0,
          reviewRate: item.total ? Math.round((item.verified / item.total) * 100) : 0,
        };
      })
      .sort((a, b) => a.questionNumber - b.questionNumber);

    return res.status(200).json({
      success: true,
      data: {
        summary: {
          totalSheets: totalResults,
          averageScore: avgScore,
          highestScore,
          lowestScore,
          totalBlanks,
          totalMultiples,
        },
        questionAnalysis,
      },
    });
  } catch (error) {
    next(error);
  }
}

// ------------------------------------------------------------
// 8. OMR SETTINGS & THRESHOLDS
// ------------------------------------------------------------

/**
 * Get OMR detection thresholds and processing options
 */
async function getOMRSettings(req, res, next) {
  try {
    const settings = await prisma.oMRSetting.findMany();
    const config = { ...DEFAULT_CONFIG };

    settings.forEach(s => {
      try {
        config[s.key] = JSON.parse(s.value);
      } catch (_) {
        config[s.key] = s.value;
      }
    });

    return res.status(200).json({ success: true, data: config });
  } catch (error) {
    next(error);
  }
}

/**
 * Update OMR detection thresholds and processing options
 */
async function updateOMRSettings(req, res, next) {
  try {
    const entries = Object.entries(req.body || {});
    if (entries.length > 0) {
      await prisma.$transaction(
        entries.map(([key, value]) =>
          prisma.oMRSetting.upsert({
            where: { key },
            create: {
              key,
              value: typeof value === 'object' ? JSON.stringify(value) : String(value),
              category: 'DETECTION',
            },
            update: {
              value: typeof value === 'object' ? JSON.stringify(value) : String(value),
              updatedAt: new Date(),
            },
          })
        )
      );
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_SETTINGS_UPDATED',
      entityType: 'OMR_SETTINGS',
      entityId: 'SYSTEM',
      afterState: req.body,
      req,
    });

    return res.status(200).json({ success: true, message: 'OMR configuration updated successfully.' });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete an OMR Template (ADMIN and SUPER_ADMIN only)
 */
async function deleteTemplate(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid template ID.' });
    }

    const template = await prisma.oMRTemplate.findUnique({
      where: { id },
      include: { _count: { select: { omrSheets: true, answerKeys: true, results: true } } },
    });

    if (!template) {
      return res.status(404).json({ success: false, message: 'OMR Template not found.' });
    }

    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user?.role)) {
      const userBranchId = req.user?.branchId || req.user?.adminProfile?.branchId;
      if (!template.branchId || !userBranchId || template.branchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Only Super Admins may delete global or other branches\' OMR templates.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    // Unlink any scans associated with sheets of this template
    const sheetIds = (await prisma.oMRSheet.findMany({ where: { templateId: id }, select: { id: true } })).map(s => s.id);
    if (sheetIds.length > 0) {
      await prisma.oMRScanUpload.updateMany({ where: { omrSheetId: { in: sheetIds } }, data: { omrSheetId: null } });
      await prisma.oMRResult.deleteMany({ where: { omrSheetId: { in: sheetIds } } });
      await prisma.oMRSheet.deleteMany({ where: { id: { in: sheetIds } } });
    }

    await prisma.oMRAnswerKey.deleteMany({ where: { templateId: id } });
    await prisma.oMRResult.deleteMany({ where: { templateId: id } });
    await prisma.oMRTemplate.delete({ where: { id } });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_TEMPLATE_DELETED',
      entityType: 'OMR_TEMPLATE',
      entityId: String(id),
      beforeState: { name: template.name, code: template.code },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `OMR Template "${template.name}" deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete an Answer Key (ADMIN and SUPER_ADMIN only)
 */
async function deleteAnswerKey(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid answer key ID.' });
    }

    const ak = await prisma.oMRAnswerKey.findUnique({
      where: { id },
      include: {
        exam: { select: { branchId: true } },
        template: { select: { branchId: true } },
      },
    });

    if (!ak) {
      return res.status(404).json({ success: false, message: 'Answer key not found.' });
    }

    const akBranchId = ak.exam?.branchId || ak.template?.branchId;
    if (!['SUPER_ADMIN', 'ADMIN'].includes(req.user?.role)) {
      const userBranchId = req.user?.branchId || req.user?.adminProfile?.branchId;
      if (!akBranchId || !userBranchId || akBranchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Cannot delete global or other branch answer keys.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.oMRAnswerKeyItem.deleteMany({ where: { answerKeyId: id } });
    await prisma.oMRAnswerKey.delete({ where: { id } });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_ANSWER_KEY_DELETED',
      entityType: 'OMR_ANSWER_KEY',
      entityId: String(id),
      beforeState: { name: ak.name, questionSet: ak.questionSet },
      req,
    });

    return res.status(200).json({ success: true, message: `Answer Key "${ak.name}" deleted successfully.` });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete an OMR scan record (ADMIN and SUPER_ADMIN only)
 */
async function deleteScan(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid scan ID.' });
    }

    const scan = await prisma.oMRScanUpload.findUnique({
      where: { id },
      include: {
        omrSheet: {
          include: {
            exam: { select: { branchId: true } },
            student: { select: { branchId: true } },
            template: { select: { branchId: true } },
          },
        },
      },
    });

    if (!scan) {
      return res.status(404).json({ success: false, message: 'Scan not found.' });
    }

    const delScanBranchId = scan.omrSheet?.exam?.branchId || scan.omrSheet?.student?.branchId || scan.omrSheet?.template?.branchId;
    const delScanErr = checkOmrBranchAccess(req, delScanBranchId, 'delete');
    if (delScanErr) return res.status(delScanErr.status).json(delScanErr.body);

    // Delete review corrections first
    const reviews = await prisma.oMRReview.findMany({ where: { scanId: id }, select: { id: true } });
    if (reviews.length > 0) {
      await prisma.oMRCorrection.deleteMany({ where: { reviewId: { in: reviews.map(r => r.id) } } });
      await prisma.oMRReview.deleteMany({ where: { scanId: id } });
    }

    await prisma.oMRAnswer.deleteMany({ where: { scanId: id } });
    await prisma.oMRScanUpload.delete({ where: { id } });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_SCAN_DELETED',
      entityType: 'OMR_SCAN',
      entityId: String(id),
      beforeState: { studentId: scan.studentIdDetected, sheetId: scan.omrSheetId },
      req,
    });

    return res.status(200).json({ success: true, message: `Scan SCAN-${id} deleted successfully.` });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete an evaluated OMR Result (ADMIN and SUPER_ADMIN only)
 */
async function deleteOMRResult(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({ success: false, message: 'Invalid OMR result ID.' });
    }

    const omrResult = await prisma.oMRResult.findUnique({
      where: { id },
      include: {
        student: { select: { fullName: true, studentId: true, branchId: true } },
        exam: { select: { title: true, branchId: true } },
      },
    });

    if (!omrResult) {
      return res.status(404).json({ success: false, message: 'OMR Result not found.' });
    }

    const isSuperAdmin = req.user?.role === 'SUPER_ADMIN';
    const userBranchId = req.user?.branchId || (req.user?.adminProfile?.branchId);
    if (!isSuperAdmin && userBranchId) {
      const resultBranchId = omrResult.student?.branchId || omrResult.exam?.branchId;
      if (resultBranchId && resultBranchId !== userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You cannot delete OMR results from another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.oMRResult.delete({ where: { id } });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'OMR_RESULT_DELETED',
      entityType: 'OMR_RESULT',
      entityId: String(id),
      beforeState: {
        student: omrResult.student?.fullName,
        exam: omrResult.exam?.title,
        finalScore: omrResult.finalMarks,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `OMR Result for ${omrResult.student?.fullName || 'student'} deleted successfully.`,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  // Templates
  getAllTemplates,
  getTemplateById,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  createTemplateVersion,
  getTemplateVersions,
  // Answer Keys
  getAnswerKeys,
  createAnswerKey,
  deleteAnswerKey,
  // Sheets
  generateSheet,
  bulkGenerateSheets,
  getAllSheets,
  deleteSheet,
  // Uploads & Processing Queue
  uploadAndProcessOMR,
  getProcessingQueue,
  deleteScan,
  // Reviews & Corrections
  getAllScans,
  getScanDetailsForReview,
  verifyScanAnswers,
  // Results
  getResults,
  publishResult,
  deleteOMRResult,
  // Analytics
  getOMRAnalytics,
  // Settings
  getOMRSettings,
  updateOMRSettings,
};
