// ============================================================
// LSC ExamHub - Study Materials & Notes Controller
// ============================================================

const path = require('path');
const fs = require('fs');
const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { parseCsvToRows } = require('../../utils/csvParser');
const { parseSpreadsheetUpload } = require('../../utils/spreadsheetEngine');
const { syncStudentSubscriptions } = require('../subscriptions/subscription.service');
const { analyzeLinkSafety, assertSafeLink, inspectValueForVulgarLinks, isSafeLinkForUse } = require('../../utils/linkFilter');
const { buildBranchConductedCoursesWhere, isCourseAllowedForBranch } = require('../branches/branchCourse.service');

const MAX_MATERIAL_PDF_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_MATERIAL_IMAGE_BYTES = 1 * 1024 * 1024; // 1 MB

let materialSchemaPromise = null;
async function ensureMaterialBranchSchema() {
  if (materialSchemaPromise) return materialSchemaPromise;
  materialSchemaPromise = (async () => {
    try {
      const cols = await prisma.$queryRawUnsafe(`SHOW COLUMNS FROM course_materials`);
      const colNames = new Set((cols || []).map((c) => String(c.Field || '').toLowerCase()));
      let altered = false;
      if (!colNames.has('branchid')) {
        await dbAddMaterialBranchColumn();
        altered = true;
      }
      if (!colNames.has('scope')) {
        await prisma.$executeRawUnsafe(
          `ALTER TABLE course_materials ADD COLUMN scope ENUM('GLOBAL','BRANCH') NOT NULL DEFAULT 'GLOBAL'`
        );
        altered = true;
      }
      if (altered) {
        await prisma.$executeRawUnsafe(`
          UPDATE course_materials cm
          INNER JOIN courses c ON c.id = cm.courseId
          SET cm.branchId = c.branchId, cm.scope = c.scope
          WHERE cm.branchId IS NULL AND c.branchId IS NOT NULL
        `).catch(() => {});
      }
    } catch (err) {
      materialSchemaPromise = null;
      throw err;
    }
  })();
  return materialSchemaPromise;
}

async function dbAddMaterialBranchColumn() {
  await prisma.$executeRawUnsafe(`ALTER TABLE course_materials ADD COLUMN branchId INT NULL`);
  await prisma.$executeRawUnsafe(
    `ALTER TABLE course_materials ADD INDEX course_materials_scope_branchId_status_idx (scope, branchId, status)`
  ).catch(() => {});
  await prisma.$executeRawUnsafe(
    `ALTER TABLE course_materials ADD CONSTRAINT course_materials_branchId_fkey FOREIGN KEY (branchId) REFERENCES branches(id) ON DELETE SET NULL ON UPDATE CASCADE`
  ).catch(() => {});
}

function resolveActorBranchId(user) {
  if (!user) return null;
  return (
    user.branchId ||
    user.studentProfile?.branchId ||
    user.teacherProfile?.branchId ||
    user.staffProfile?.branchId ||
    user.adminProfile?.branchId ||
    null
  );
}

function removeUploadedTempFile(filePath) {
  if (!filePath) return;
  fs.promises.unlink(filePath).catch(() => {});
}

/**
 * List materials with filtering by course, class, topic, subject, chapter, or type
 */
async function getAllMaterials(req, res, next) {
  try {
    await ensureMaterialBranchSchema();
    const courseId = req.query.courseId ? parseInt(req.query.courseId, 10) : undefined;
    const classLevel = req.query.classLevel || undefined;
    const topic = req.query.topic || undefined;
    const subjectId = req.query.subjectId ? parseInt(req.query.subjectId, 10) : undefined;
    const chapterId = req.query.chapterId ? parseInt(req.query.chapterId, 10) : undefined;
    const type = req.query.type || undefined;
    const search = req.query.search ? req.query.search.trim() : '';

    const andConditions = [];
    const where = {
      status: 'ACTIVE',
      ...(courseId ? { courseId } : {}),
      ...(classLevel ? { classLevel } : {}),
      ...(topic ? { topic } : {}),
      ...(subjectId ? { subjectId } : {}),
      ...(chapterId ? { chapterId } : {}),
      ...(type ? { type } : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search } },
              { description: { contains: search } },
              { topic: { contains: search } },
            ],
          }
        : {}),
    };

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = resolveActorBranchId(req.user);

    if (isSuperOrGlobalAdmin) {
      if (req.query.branchId === 'GLOBAL') {
        andConditions.push({ scope: 'GLOBAL', branchId: null });
      } else if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        andConditions.push({ branchId: parseInt(req.query.branchId, 10) });
      }
    } else if (req.user.role === 'STUDENT' && req.student) {
      const studentClass = req.student.classLevel;
      const enrollmentRows = await prisma.studentEnrollment.findMany({
        where: { studentId: req.student.id, status: 'ACTIVE' },
        select: { courseId: true },
      });
      const enrolledCourseIds = Array.from(
        new Set([
          ...(req.student.courseId ? [req.student.courseId] : []),
          ...enrollmentRows.map((e) => e.courseId),
        ])
      );

      if (studentClass) {
        andConditions.push({ OR: [{ classLevel: studentClass }, { classLevel: null }] });
      }
      if (enrolledCourseIds.length > 0) {
        andConditions.push({ courseId: { in: enrolledCourseIds } });
      } else {
        andConditions.push({ id: -1 });
      }

      if (req.student.branchId) {
        const branchScope = await buildBranchConductedCoursesWhere(prisma, req.student.branchId);
        andConditions.push({
          OR: [
            { branchId: req.student.branchId },
            ...(branchScope.isRestricted
              ? (branchScope.assignedGlobalCourseIds.length > 0
                  ? [{ scope: 'GLOBAL', branchId: null, courseId: { in: branchScope.assignedGlobalCourseIds } }]
                  : [])
              : [{ scope: 'GLOBAL', branchId: null }]),
          ],
        });
      }
    } else {
      // Branch Admin, Teacher, Exam Controller, Branch Staff: strict branch scoping
      if (!userBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. Account is not assigned to any institution branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      const branchScope = await buildBranchConductedCoursesWhere(prisma, userBranchId);
      andConditions.push({
        OR: [
          { branchId: userBranchId },
          ...(branchScope.isRestricted
            ? (branchScope.assignedGlobalCourseIds.length > 0
                ? [{ scope: 'GLOBAL', branchId: null, courseId: { in: branchScope.assignedGlobalCourseIds } }]
                : [])
            : [{ scope: 'GLOBAL', branchId: null }]),
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const materials = await prisma.courseMaterial.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, name: true, code: true, scope: true, branchId: true } },
        branch: { select: { id: true, name: true, branchCode: true } },
        subject: { select: { id: true, name: true } },
        chapter: { select: { id: true, title: true } },
      },
    });

    const safeMaterials = materials.map((m) => {
      if (m.filePath && !m.filePath.startsWith('/uploads/') && !isSafeLinkForUse(m.filePath)) {
        return { ...m, filePath: null, blockedUnsafeLink: true };
      }
      return m;
    });

    return res.status(200).json({
      success: true,
      message: 'Materials retrieved successfully.',
      data: safeMaterials,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Upload new study material / notes
 */
async function uploadMaterial(req, res, next) {
  try {
    await ensureMaterialBranchSchema();
    const { courseId, classLevel, topic, subjectId, chapterId, title, description, type, isDownloadable } = req.body;

    if (!courseId || !title) {
      if (req.file?.path) removeUploadedTempFile(req.file.path);
      return res.status(400).json({
        success: false,
        message: 'Course ID and title are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedCourseId = parseInt(courseId, 10);
    const targetCourse = await prisma.course.findUnique({
      where: { id: parsedCourseId },
    });
    if (!targetCourse) {
      if (req.file?.path) removeUploadedTempFile(req.file.path);
      return res.status(404).json({ success: false, message: 'Selected course not found.' });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = resolveActorBranchId(req.user);

    let materialScope = 'GLOBAL';
    let materialBranchId = null;

    if (!isSuperOrGlobalAdmin) {
      if (!userBranchId) {
        if (req.file?.path) removeUploadedTempFile(req.file.path);
        return res.status(403).json({
          success: false,
          message: 'Access denied. Account is not assigned to any branch.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
      const allowedCheck = await isCourseAllowedForBranch(prisma, userBranchId, targetCourse);
      if (!allowedCheck.allowed) {
        if (req.file?.path) removeUploadedTempFile(req.file.path);
        return res.status(403).json({
          success: false,
          message: allowedCheck.reason || 'Access denied. You can only add study material to courses offered by your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      // Always tag branch-created notes with their own branch so other branches never see or get them
      materialScope = 'BRANCH';
      materialBranchId = userBranchId;
    } else if (targetCourse.scope === 'BRANCH' && targetCourse.branchId) {
      materialScope = 'BRANCH';
      materialBranchId = targetCourse.branchId;
    } else if (req.body.branchId && !isNaN(parseInt(req.body.branchId, 10))) {
      materialScope = 'BRANCH';
      materialBranchId = parseInt(req.body.branchId, 10);
    }

    const requestedType = (type || '').toString().trim().toUpperCase();
    const rawLinkUrl = (req.body.linkUrl || '').toString().trim();

    let resolvedType = requestedType || 'PDF';
    let filePath = null;
    let fileSize = null;
    let mimeType = null;

    if (req.file) {
      const ext = path.extname(req.file.originalname || req.file.filename || '').toLowerCase();
      const mime = (req.file.mimetype || '').toLowerCase();
      const isPdf = mime === 'application/pdf' || ext === '.pdf';
      const isImage = mime.startsWith('image/') || ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);

      if (!isPdf && !isImage) {
        removeUploadedTempFile(req.file.path);
        return res.status(400).json({
          success: false,
          message: 'Only PDF notes (max 10 MB) or Image files (max 1 MB) are permitted for upload, or provide a direct PDF/Image link.',
          code: 'INVALID_MATERIAL_FORMAT',
        });
      }

      if (isPdf && req.file.size > MAX_MATERIAL_PDF_BYTES) {
        removeUploadedTempFile(req.file.path);
        return res.status(400).json({
          success: false,
          message: 'PDF file exceeds the maximum allowed size of 10 MB.',
          code: 'PDF_SIZE_LIMIT_EXCEEDED',
        });
      }

      if (isImage && req.file.size > MAX_MATERIAL_IMAGE_BYTES) {
        removeUploadedTempFile(req.file.path);
        return res.status(400).json({
          success: false,
          message: 'Image file exceeds the maximum allowed size of 1 MB.',
          code: 'IMAGE_SIZE_LIMIT_EXCEEDED',
        });
      }

      resolvedType = isImage ? 'IMAGE' : 'PDF';
      filePath = `/uploads/materials/${req.file.filename}`;
      fileSize = req.file.size;
      mimeType = req.file.mimetype;
    } else if (rawLinkUrl) {
      assertSafeLink(rawLinkUrl, 'Material link URL');
      let parsedUrl;
      try {
        parsedUrl = new URL(rawLinkUrl);
      } catch (_) {
        return res.status(400).json({
          success: false,
          message: 'Please enter a valid http:// or https:// URL containing a PDF or image.',
          code: 'INVALID_LINK_URL',
        });
      }
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        return res.status(400).json({
          success: false,
          message: 'Link URL must start with http:// or https://.',
          code: 'INVALID_LINK_PROTOCOL',
        });
      }
      filePath = rawLinkUrl;
      const lowerUrl = parsedUrl.pathname.toLowerCase();
      if (['IMAGE', 'PDF', 'LINK'].includes(requestedType)) {
        resolvedType = requestedType;
      } else if (/\.(png|jpe?g|webp|gif|bmp|svg)$/.test(lowerUrl)) {
        resolvedType = 'IMAGE';
      } else if (/\.pdf$/.test(lowerUrl)) {
        resolvedType = 'PDF';
      } else {
        resolvedType = 'LINK';
      }
    } else {
      return res.status(400).json({
        success: false,
        message: 'Please upload a PDF/Image file or provide a PDF/Image URL.',
        code: 'MISSING_MATERIAL_SOURCE',
      });
    }

    if (title) assertSafeLink(title, 'Material title', false);
    if (description) assertSafeLink(description, 'Material description', false);

    const material = await prisma.courseMaterial.create({
      data: {
        courseId: parsedCourseId,
        branchId: materialBranchId,
        scope: materialScope,
        classLevel: classLevel ? classLevel.trim() : null,
        topic: topic ? topic.trim() : null,
        subjectId: subjectId ? parseInt(subjectId, 10) : null,
        chapterId: chapterId ? parseInt(chapterId, 10) : null,
        title: title.trim(),
        description,
        type: resolvedType,
        filePath,
        fileSize,
        mimeType,
        isDownloadable: isDownloadable === 'true' || isDownloadable === true,
        status: 'ACTIVE',
        uploadedBy: req.user.id,
        publishedAt: new Date(),
      },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.adminProfile?.fullName || req.user.teacherProfile?.fullName || req.user.email,
      actorRole: req.user.role,
      action: 'MATERIAL_UPLOADED',
      entityType: 'MATERIAL',
      entityId: String(material.id),
      afterState: { id: material.id, title: material.title },
      req,
    });

    return res.status(201).json({
      success: true,
      message: 'Material uploaded and published successfully.',
      data: material,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Authorized download endpoint protecting notes from public guessing
 */
async function downloadMaterial(req, res, next) {
  try {
    await ensureMaterialBranchSchema();
    const materialId = parseInt(req.params.id, 10);
    if (!materialId || isNaN(materialId)) {
      return res.status(400).json({ success: false, message: 'Invalid material ID.' });
    }

    const material = await prisma.courseMaterial.findUnique({
      where: { id: materialId },
      include: { course: true },
    });

    if (!material) {
      return res.status(404).json({
        success: false,
        message: 'Material not found.',
        code: 'MATERIAL_NOT_FOUND',
      });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const actorBranchId = resolveActorBranchId(req.user);

    if (!isSuperOrGlobalAdmin && req.user.role !== 'STUDENT') {
      if (material.branchId && material.branchId !== actorBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. This study material belongs to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (!material.branchId && material.course && actorBranchId) {
        const allowedCheck = await isCourseAllowedForBranch(prisma, actorBranchId, material.course);
        if (!allowedCheck.allowed) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. This study material is not enabled for your branch.',
            code: 'CROSS_BRANCH_DENIED',
          });
        }
      }
    }

    // Check authorization for students
    if (req.user.role === 'STUDENT') {
      if (!req.student) {
        return res.status(403).json({
          success: false,
          message: 'Student profile not active.',
          code: 'AUTH_FORBIDDEN',
        });
      }

      // Enforce branch & course enrollment check before granting access
      if (material.branchId && req.student.branchId !== material.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. This material belongs to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (material.course?.scope === 'BRANCH' && material.course.branchId && req.student.branchId !== material.course.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. This material belongs to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (!material.branchId && material.course && req.student.branchId) {
        const allowedCheck = await isCourseAllowedForBranch(prisma, req.student.branchId, material.course);
        if (!allowedCheck.allowed) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. This material is not offered by your branch.',
            code: 'CROSS_BRANCH_DENIED',
          });
        }
      }

      const enrollmentRows = await prisma.studentEnrollment.findMany({
        where: { studentId: req.student.id, status: 'ACTIVE' },
        select: { courseId: true },
      });
      const enrolledCourseIds = new Set([
        ...(req.student.courseId ? [req.student.courseId] : []),
        ...enrollmentRows.map((e) => e.courseId),
      ]);
      if (material.courseId && !enrolledCourseIds.has(material.courseId)) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You must be enrolled in this course to access its materials.',
          code: 'COURSE_ENROLLMENT_REQUIRED',
        });
      }

      // Sync and check active subscription
      await syncStudentSubscriptions(prisma, req.student.id);
      const activeSubscription = await prisma.subscription.findFirst({
        where: {
          studentId: req.student.id,
          status: 'ACTIVE',
          endDate: { gte: new Date() },
        },
      });

      if (!activeSubscription) {
        return res.status(403).json({
          success: false,
          message: 'An active subscription plan is required to open or download this study material.',
          code: 'SUBSCRIPTION_REQUIRED',
        });
      }

      const previewMode = req.query.mode === 'preview' || req.query.preview === '1';
      if (!material.isDownloadable && !previewMode) {
        return res.status(403).json({
          success: false,
          message: 'Download is disabled for this material. You can preview it inside the portal.',
          code: 'DOWNLOAD_RESTRICTED',
        });
      }
    }

    // Handle local file transmission (inline for small window viewer, attachment for download)
    if (material.filePath && material.filePath.startsWith('/uploads/')) {
      const uploadsRoot = path.resolve(__dirname, '../../../uploads');
      const relativePath = material.filePath.replace(/^\/uploads\//, '');
      const absolutePath = path.resolve(uploadsRoot, relativePath);

      if (absolutePath.startsWith(uploadsRoot + path.sep)) {
        try {
          await fs.promises.access(absolutePath);
          const previewMode = req.query.mode === 'preview' || req.query.preview === '1';
          if (previewMode) {
            return res.sendFile(absolutePath);
          }
          return res.download(absolutePath, `${material.title}${path.extname(absolutePath)}`);
        } catch (_) {}
      }
    }

    // Always verify external link safety right before serving/using it
    if (material.filePath && !material.filePath.startsWith('/uploads/') && !isSafeLinkForUse(material.filePath)) {
      return res.status(403).json({
        success: false,
        message: 'Access blocked: this link was flagged for vulgar or inappropriate content.',
        code: 'VULGAR_LINK_BLOCKED',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Material access granted.',
      data: { url: material.filePath },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get single material by ID
 */
async function getMaterialById(req, res, next) {
  try {
    await ensureMaterialBranchSchema();
    const id = parseInt(req.params.id, 10);
    const material = await prisma.courseMaterial.findUnique({
      where: { id },
      include: {
        course: true,
        branch: { select: { id: true, name: true, branchCode: true } },
        subject: true,
        chapter: true,
      },
    });

    if (!material || material.status !== 'ACTIVE') {
      return res.status(404).json({
        success: false,
        message: 'Material not found or inactive.',
        code: 'MATERIAL_NOT_FOUND',
      });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const actorBranchId = resolveActorBranchId(req.user);
    if (!isSuperOrGlobalAdmin) {
      if (material.branchId && material.branchId !== actorBranchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. This material belongs to another branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (!material.branchId && material.course && actorBranchId) {
        const allowedCheck = await isCourseAllowedForBranch(prisma, actorBranchId, material.course);
        if (!allowedCheck.allowed) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. This material is not offered by your branch.',
            code: 'CROSS_BRANCH_DENIED',
          });
        }
      }
    }

    const safeMaterial =
      material.filePath && !material.filePath.startsWith('/uploads/') && !isSafeLinkForUse(material.filePath)
        ? { ...material, filePath: null, blockedUnsafeLink: true }
        : material;

    return res.status(200).json({
      success: true,
      data: safeMaterial,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete / Archive material
 */
async function deleteMaterial(req, res, next) {
  try {
    await ensureMaterialBranchSchema();
    const materialId = parseInt(req.params.id, 10);

    if (req.user.role === 'BRANCH_ADMIN') {
      const existing = await prisma.courseMaterial.findUnique({
        where: { id: materialId },
        include: { course: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Material not found.' });
      }
      const ownerBranchId = existing.branchId || existing.course?.branchId || null;
      if (ownerBranchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only delete materials belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    }

    await prisma.courseMaterial.update({
      where: { id: materialId },
      data: { status: 'ARCHIVED' },
    });

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'MATERIAL_ARCHIVED',
      entityType: 'MATERIAL',
      entityId: String(materialId),
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Material archived.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Bulk Upload Study Materials from CSV file or text
 */
async function bulkUploadMaterials(req, res, next) {
  try {
    await ensureMaterialBranchSchema();
    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    const userBranchId = resolveActorBranchId(req.user);
    if (!isSuperOrGlobalAdmin && !userBranchId) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Account is not assigned to any branch.',
        code: 'NO_BRANCH_ASSIGNMENT',
      });
    }
    const defaultCourseId = req.body?.courseId && !isNaN(parseInt(req.body.courseId, 10))
      ? parseInt(req.body.courseId, 10)
      : null;
    const defaultClassLevel = req.body?.classLevel ? String(req.body.classLevel).trim() : null;
    const defaultTopic = req.body?.topic ? String(req.body.topic).trim() : null;

    const uploadedFile = req.file || req.files?.file?.[0] || req.files?.csvFile?.[0] || null;
    const rawCsv = req.body?.csvText;
    let rowsToProcess = [];

    if (uploadedFile || (rawCsv && typeof rawCsv === 'string' && rawCsv.trim())) {
      const parsed = parseSpreadsheetUpload({
        buffer: uploadedFile?.buffer || null,
        fileName: uploadedFile?.originalname || '',
        fallbackText: rawCsv || '',
      });
      rowsToProcess = parsed.rows;
    } else if (Array.isArray(req.body?.materials)) {
      rowsToProcess = req.body.materials;
    }

    if (!rowsToProcess || rowsToProcess.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Valid Excel (.xlsx) / CSV file or rows with course materials are required.',
        code: 'EMPTY_CSV',
      });
    }

    const allCourses = await prisma.course.findMany({
      select: { id: true, code: true, name: true, branchId: true, scope: true },
    });

    const resolveCourse = (val) => {
      if (val) {
        const clean = String(val).trim().toLowerCase();
        const found = allCourses.find(
          (c) => c.code?.toLowerCase() === clean || c.name?.toLowerCase() === clean || String(c.id) === clean
        );
        if (found) return found;
      }
      if (defaultCourseId) {
        return allCourses.find((c) => c.id === defaultCourseId) || null;
      }
      return null;
    };

    const validTypes = ['PDF', 'IMAGE', 'VIDEO', 'DOCUMENT', 'LINK', 'TEXT'];
    let importedCount = 0;
    let skippedCount = 0;
    const errors = [];

    for (let idx = 0; idx < rowsToProcess.length; idx++) {
      const row = rowsToProcess[idx];
      const title = (row.title || row.materialtitle || row.name || '').trim();
      if (!title) {
        skippedCount++;
        errors.push(`Row ${idx + 1}: Missing material title.`);
        continue;
      }

      const courseObj = resolveCourse(row.coursecode || row.coursename || row.courseid);
      if (!courseObj) {
        skippedCount++;
        errors.push(`Row ${idx + 1} ('${title}'): Course not found and no default course selected.`);
        continue;
      }

      const isAllowed = isSuperOrGlobalAdmin
        ? { allowed: true }
        : await isCourseAllowedForBranch(prisma, userBranchId, courseObj);
      if (!isAllowed.allowed) {
        skippedCount++;
        errors.push(`Row ${idx + 1} ('${title}'): ${isAllowed.reason || 'Access denied for course outside your branch.'}`);
        continue;
      }

      const rawType = (row.type || row.materialtype || 'LINK').toUpperCase().trim();
      const matType = validTypes.includes(rawType) ? rawType : 'LINK';
      const fileUrl = (row.fileurl || row.linkurl || row.url || row.filepath || row.link || '').trim() || null;
      const notesText = (row.description || row.notes || '').trim();
      const urlCheck = fileUrl ? analyzeLinkSafety(fileUrl) : { safe: true };
      const textCheck = inspectValueForVulgarLinks(`${title} ${notesText}`, false);
      if (!urlCheck.safe || textCheck) {
        skippedCount++;
        errors.push(`Row ${idx + 1} ('${title}'): Automatically rejected — vulgar or inappropriate link detected.`);
        continue;
      }
      const dlRaw = (row.isdownloadable !== undefined ? String(row.isdownloadable) : 'true').toLowerCase().trim();
      const isDownloadable = !['false', '0', 'no'].includes(dlRaw);

      const matScope = !isSuperOrGlobalAdmin
        ? 'BRANCH'
        : (courseObj.scope === 'BRANCH' && courseObj.branchId ? 'BRANCH' : 'GLOBAL');
      const matBranchId = !isSuperOrGlobalAdmin
        ? userBranchId
        : (courseObj.scope === 'BRANCH' && courseObj.branchId ? courseObj.branchId : null);

      await prisma.courseMaterial.create({
        data: {
          courseId: courseObj.id,
          branchId: matBranchId,
          scope: matScope,
          classLevel: (row.classlevel || row.class || defaultClassLevel || '').trim() || null,
          topic: (row.topic || row.subject || defaultTopic || '').trim() || null,
          title,
          description: (row.description || row.notes || '').trim() || null,
          type: matType,
          filePath: fileUrl,
          isDownloadable,
          status: 'ACTIVE',
          uploadedBy: req.user.id,
          publishedAt: new Date(),
        },
      });
      importedCount++;
    }

    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.email,
      actorRole: req.user.role,
      action: 'MATERIALS_BULK_CSV_IMPORTED',
      entityType: 'MATERIAL',
      afterState: { importedCount, skippedCount },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Successfully uploaded ${importedCount} course material(s)${skippedCount > 0 ? ` (${skippedCount} skipped)` : ''}.`,
      data: { importedCount, skippedCount, errors },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  ensureMaterialBranchSchema,
  getAllMaterials,
  getMaterialById,
  uploadMaterial,
  bulkUploadMaterials,
  downloadMaterial,
  deleteMaterial,
};
