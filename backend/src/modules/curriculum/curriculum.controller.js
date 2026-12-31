// ============================================================
// LSC ExamHub - Academic Targets & Curriculum Controller
// Manages Target Classes/Grade Levels, Topics/Subjects, and Chapters
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');

const DEFAULT_CLASSES = [
  { name: 'Class 1', code: 'CLS-01', sortOrder: 1, description: 'Primary Grade 1 Level' },
  { name: 'Class 2', code: 'CLS-02', sortOrder: 2, description: 'Primary Grade 2 Level' },
  { name: 'Class 3', code: 'CLS-03', sortOrder: 3, description: 'Primary Grade 3 Level' },
  { name: 'Class 4', code: 'CLS-04', sortOrder: 4, description: 'Primary Grade 4 Level' },
  { name: 'Class 5', code: 'CLS-05', sortOrder: 5, description: 'Upper Primary Grade 5 Level' },
  { name: 'Class 6', code: 'CLS-06', sortOrder: 6, description: 'Middle School Grade 6 Level' },
  { name: 'Class 7', code: 'CLS-07', sortOrder: 7, description: 'Middle School Grade 7 Level' },
  { name: 'Class 8', code: 'CLS-08', sortOrder: 8, description: 'Middle School Grade 8 Level' },
  { name: 'Class 9', code: 'CLS-09', sortOrder: 9, description: 'Secondary Grade 9 Level' },
  { name: 'Class 10', code: 'CLS-10', sortOrder: 10, description: 'Secondary Board Exam Grade 10 Level' },
  { name: 'Class 11', code: 'CLS-11', sortOrder: 11, description: 'Higher Secondary Grade 11 Level' },
  { name: 'Class 12', code: 'CLS-12', sortOrder: 12, description: 'Senior Secondary Board Exam Grade 12 Level' },
  { name: 'Undergraduate', code: 'UG-GEN', sortOrder: 13, description: 'Collegiate & Bachelor Degree Level' },
  { name: 'Competitive', code: 'COMP-ALL', sortOrder: 14, description: 'Government & National Competitive Examinations' },
];

/**
 * 1. Target Classes / Grade Levels Management
 */

async function getAcademicClasses(req, res, next) {
  try {
    let classes = await prisma.academicClass.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });

    // Auto-seed if empty
    if (classes.length === 0) {
      for (const item of DEFAULT_CLASSES) {
        await prisma.academicClass.upsert({
          where: { name: item.name },
          update: {},
          create: item,
        });
      }
      classes = await prisma.academicClass.findMany({
        orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Academic classes retrieved successfully.',
      data: classes,
    });
  } catch (error) {
    next(error);
  }
}

async function createAcademicClass(req, res, next) {
  try {
    const { name, code, description, sortOrder, status } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Class / Grade Level name is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const trimmedName = name.trim();
    const existing = await prisma.academicClass.findUnique({
      where: { name: trimmedName },
    });

    if (existing) {
      return res.status(409).json({
        success: false,
        message: `Class / Grade Level '${trimmedName}' already exists.`,
        code: 'DUPLICATE_CLASS',
      });
    }

    const count = await prisma.academicClass.count();
    const parsedOrder = sortOrder !== undefined ? parseInt(sortOrder, 10) : count + 1;

    const newClass = await prisma.academicClass.create({
      data: {
        name: trimmedName,
        code: code && code.trim() ? code.trim().toUpperCase() : null,
        description: description ? description.trim() : null,
        sortOrder: isNaN(parsedOrder) ? count + 1 : parsedOrder,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
    });

    await recordAudit({
      actorId: req.user?.id || 1,
      actorName: req.user?.email || 'admin',
      actorRole: req.user?.role || 'ADMIN',
      action: 'ACADEMIC_CLASS_CREATED',
      entityType: 'ACADEMIC_CLASS',
      entityId: String(newClass.id),
      afterState: newClass,
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Academic target '${newClass.name}' created successfully.`,
      data: newClass,
    });
  } catch (error) {
    next(error);
  }
}

async function updateAcademicClass(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid class ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const existing = await prisma.academicClass.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Class / Grade Level not found.',
        code: 'NOT_FOUND',
      });
    }

    const { name, code, description, sortOrder, status } = req.body;
    const dataToUpdate = {};

    if (name !== undefined && name.trim()) {
      const trimmedName = name.trim();
      if (trimmedName !== existing.name) {
        const nameCheck = await prisma.academicClass.findUnique({ where: { name: trimmedName } });
        if (nameCheck && nameCheck.id !== id) {
          return res.status(409).json({
            success: false,
            message: `Another Class / Grade Level already has the name '${trimmedName}'.`,
            code: 'DUPLICATE_CLASS',
          });
        }
        dataToUpdate.name = trimmedName;
      }
    }

    if (code !== undefined) {
      dataToUpdate.code = code && code.trim() ? code.trim().toUpperCase() : null;
    }
    if (description !== undefined) {
      dataToUpdate.description = description ? description.trim() : null;
    }
    if (sortOrder !== undefined) {
      const order = parseInt(sortOrder, 10);
      if (!isNaN(order)) dataToUpdate.sortOrder = order;
    }
    if (status !== undefined) {
      dataToUpdate.status = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    }

    const updated = await prisma.academicClass.update({
      where: { id },
      data: dataToUpdate,
    });

    await recordAudit({
      actorId: req.user?.id || 1,
      actorName: req.user?.email || 'admin',
      actorRole: req.user?.role || 'ADMIN',
      action: 'ACADEMIC_CLASS_UPDATED',
      entityType: 'ACADEMIC_CLASS',
      entityId: String(id),
      beforeState: existing,
      afterState: updated,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Class '${updated.name}' updated successfully.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteAcademicClass(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid class ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const existing = await prisma.academicClass.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Class / Grade Level not found.',
        code: 'NOT_FOUND',
      });
    }

    // Check if questions or materials reference this classLevel
    const [qCount, mCount] = await Promise.all([
      prisma.question.count({ where: { classLevel: existing.name } }),
      prisma.courseMaterial.count({ where: { classLevel: existing.name } }),
    ]);

    if (qCount > 0 || mCount > 0) {
      // Soft-deactivate if in use
      const deactivated = await prisma.academicClass.update({
        where: { id },
        data: { status: 'INACTIVE' },
      });

      return res.status(200).json({
        success: true,
        message: `Class '${existing.name}' is referenced by ${qCount} questions and ${mCount} materials. It has been deactivated instead of deleted.`,
        data: deactivated,
        actionTaken: 'DEACTIVATED',
      });
    }

    await prisma.academicClass.delete({ where: { id } });

    await recordAudit({
      actorId: req.user?.id || 1,
      actorName: req.user?.email || 'admin',
      actorRole: req.user?.role || 'ADMIN',
      action: 'ACADEMIC_CLASS_DELETED',
      entityType: 'ACADEMIC_CLASS',
      entityId: String(id),
      beforeState: existing,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Class '${existing.name}' deleted successfully.`,
      data: { id },
      actionTaken: 'DELETED',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * 2. Topic / Subject Management
 */

async function getCurriculumSubjects(req, res, next) {
  try {
    const { classLevel, courseId, status } = req.query;
    const where = {};

    if (classLevel && classLevel !== 'ALL') {
      where.classLevel = classLevel;
    }
    if (courseId && courseId !== 'ALL') {
      where.courseId = parseInt(courseId, 10);
    }
    if (status && status !== 'ALL') {
      where.status = status;
    }

    const subjects = await prisma.subject.findMany({
      where,
      include: {
        chapters: {
          orderBy: { sortOrder: 'asc' },
        },
        course: {
          select: { id: true, name: true, code: true },
        },
        _count: {
          select: {
            chapters: true,
            questions: true,
            materials: true,
          },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });

    return res.status(200).json({
      success: true,
      message: 'Curriculum subjects retrieved successfully.',
      data: subjects,
    });
  } catch (error) {
    next(error);
  }
}

async function createCurriculumSubject(req, res, next) {
  try {
    const { name, code, classLevel, courseId, description, sortOrder, status } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Subject / Topic name is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const count = await prisma.subject.count();
    const parsedOrder = sortOrder !== undefined ? parseInt(sortOrder, 10) : count + 1;
    const parsedCourseId = courseId ? parseInt(courseId, 10) : null;

    const newSubject = await prisma.subject.create({
      data: {
        name: name.trim(),
        code: code && code.trim() ? code.trim().toUpperCase() : null,
        classLevel: classLevel && classLevel.trim() ? classLevel.trim() : null,
        courseId: !isNaN(parsedCourseId) ? parsedCourseId : null,
        description: description ? description.trim() : null,
        sortOrder: isNaN(parsedOrder) ? count + 1 : parsedOrder,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
      include: {
        chapters: true,
        course: true,
      },
    });

    await recordAudit({
      actorId: req.user?.id || 1,
      actorName: req.user?.email || 'admin',
      actorRole: req.user?.role || 'ADMIN',
      action: 'CURRICULUM_SUBJECT_CREATED',
      entityType: 'SUBJECT',
      entityId: String(newSubject.id),
      afterState: newSubject,
      req,
    });

    return res.status(201).json({
      success: true,
      message: `Subject '${newSubject.name}' created successfully.`,
      data: newSubject,
    });
  } catch (error) {
    next(error);
  }
}

async function updateCurriculumSubject(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid subject ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const existing = await prisma.subject.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found.',
        code: 'NOT_FOUND',
      });
    }

    const { name, code, classLevel, courseId, description, sortOrder, status } = req.body;
    const dataToUpdate = {};

    if (name !== undefined) dataToUpdate.name = name.trim();
    if (code !== undefined) dataToUpdate.code = code && code.trim() ? code.trim().toUpperCase() : null;
    if (classLevel !== undefined) dataToUpdate.classLevel = classLevel && classLevel.trim() ? classLevel.trim() : null;
    if (courseId !== undefined) {
      const parsedCourseId = parseInt(courseId, 10);
      dataToUpdate.courseId = !isNaN(parsedCourseId) ? parsedCourseId : null;
    }
    if (description !== undefined) dataToUpdate.description = description ? description.trim() : null;
    if (sortOrder !== undefined) {
      const order = parseInt(sortOrder, 10);
      if (!isNaN(order)) dataToUpdate.sortOrder = order;
    }
    if (status !== undefined) dataToUpdate.status = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const updated = await prisma.subject.update({
      where: { id },
      data: dataToUpdate,
      include: {
        chapters: true,
        course: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: `Subject '${updated.name}' updated successfully.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteCurriculumSubject(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid subject ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const existing = await prisma.subject.findUnique({
      where: { id },
      include: {
        _count: {
          select: { questions: true, materials: true, chapters: true },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Subject not found.',
        code: 'NOT_FOUND',
      });
    }

    if (existing._count.questions > 0 || existing._count.materials > 0) {
      const deactivated = await prisma.subject.update({
        where: { id },
        data: { status: 'INACTIVE' },
      });

      return res.status(200).json({
        success: true,
        message: `Subject '${existing.name}' has questions or materials attached. It has been deactivated.`,
        data: deactivated,
        actionTaken: 'DEACTIVATED',
      });
    }

    await prisma.subject.delete({ where: { id } });

    return res.status(200).json({
      success: true,
      message: `Subject '${existing.name}' and its chapters were deleted successfully.`,
      data: { id },
      actionTaken: 'DELETED',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * 3. Chapter Management
 */

async function getCurriculumChapters(req, res, next) {
  try {
    const { subjectId } = req.query;
    const where = {};
    if (subjectId) {
      where.subjectId = parseInt(subjectId, 10);
    }

    const chapters = await prisma.chapter.findMany({
      where,
      include: {
        subject: {
          select: { id: true, name: true, code: true, classLevel: true },
        },
        _count: {
          select: { questions: true, materials: true },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });

    return res.status(200).json({
      success: true,
      message: 'Chapters retrieved successfully.',
      data: chapters,
    });
  } catch (error) {
    next(error);
  }
}

async function createCurriculumChapter(req, res, next) {
  try {
    const { subjectId, title, description, sortOrder, status } = req.body;

    if (!subjectId || !title || !title.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Subject ID and Chapter Title are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const parsedSubjectId = parseInt(subjectId, 10);
    const subject = await prisma.subject.findUnique({ where: { id: parsedSubjectId } });

    if (!subject) {
      return res.status(404).json({
        success: false,
        message: 'Parent Subject not found.',
        code: 'SUBJECT_NOT_FOUND',
      });
    }

    const count = await prisma.chapter.count({ where: { subjectId: parsedSubjectId } });
    const parsedOrder = sortOrder !== undefined ? parseInt(sortOrder, 10) : count + 1;

    const newChapter = await prisma.chapter.create({
      data: {
        subjectId: parsedSubjectId,
        title: title.trim(),
        description: description ? description.trim() : null,
        sortOrder: isNaN(parsedOrder) ? count + 1 : parsedOrder,
        status: status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
      include: {
        subject: true,
      },
    });

    return res.status(201).json({
      success: true,
      message: `Chapter '${newChapter.title}' created successfully under '${subject.name}'.`,
      data: newChapter,
    });
  } catch (error) {
    next(error);
  }
}

async function updateCurriculumChapter(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid chapter ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const existing = await prisma.chapter.findUnique({ where: { id } });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Chapter not found.',
        code: 'NOT_FOUND',
      });
    }

    const { title, description, sortOrder, status } = req.body;
    const dataToUpdate = {};

    if (title !== undefined) dataToUpdate.title = title.trim();
    if (description !== undefined) dataToUpdate.description = description ? description.trim() : null;
    if (sortOrder !== undefined) {
      const order = parseInt(sortOrder, 10);
      if (!isNaN(order)) dataToUpdate.sortOrder = order;
    }
    if (status !== undefined) dataToUpdate.status = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';

    const updated = await prisma.chapter.update({
      where: { id },
      data: dataToUpdate,
      include: { subject: true },
    });

    return res.status(200).json({
      success: true,
      message: `Chapter '${updated.title}' updated successfully.`,
      data: updated,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteCurriculumChapter(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: 'Valid chapter ID is required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const existing = await prisma.chapter.findUnique({
      where: { id },
      include: {
        _count: {
          select: { questions: true, materials: true },
        },
      },
    });

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Chapter not found.',
        code: 'NOT_FOUND',
      });
    }

    if (existing._count.questions > 0 || existing._count.materials > 0) {
      const deactivated = await prisma.chapter.update({
        where: { id },
        data: { status: 'INACTIVE' },
      });

      return res.status(200).json({
        success: true,
        message: `Chapter '${existing.title}' has linked questions or materials. It has been deactivated.`,
        data: deactivated,
        actionTaken: 'DEACTIVATED',
      });
    }

    await prisma.chapter.delete({ where: { id } });

    return res.status(200).json({
      success: true,
      message: `Chapter '${existing.title}' deleted successfully.`,
      data: { id },
      actionTaken: 'DELETED',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * 4. Full Academic Hierarchy
 */
async function getFullHierarchy(req, res, next) {
  try {
    const [classes, subjects, courses] = await Promise.all([
      prisma.academicClass.findMany({
        where: { status: 'ACTIVE' },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.subject.findMany({
        where: { status: 'ACTIVE' },
        include: {
          chapters: {
            where: { status: 'ACTIVE' },
            orderBy: { sortOrder: 'asc' },
          },
          course: {
            select: { id: true, name: true, code: true },
          },
        },
        orderBy: { sortOrder: 'asc' },
      }),
      prisma.course.findMany({
        where: { status: 'ACTIVE' },
        select: { id: true, name: true, code: true, duration: true },
        orderBy: { name: 'asc' },
      }),
    ]);

    // Build hierarchical tree grouped by Class Level
    const hierarchy = classes.map((cls) => {
      const classSubjects = subjects.filter((s) => s.classLevel === cls.name);
      return {
        id: cls.id,
        name: cls.name,
        code: cls.code,
        sortOrder: cls.sortOrder,
        description: cls.description,
        subjects: classSubjects.map((s) => ({
          id: s.id,
          name: s.name,
          code: s.code,
          course: s.course,
          chapters: s.chapters.map((ch) => ({
            id: ch.id,
            title: ch.title,
            sortOrder: ch.sortOrder,
          })),
        })),
      };
    });

    // Also get subjects not bound to any specific class (course-bound or universal)
    const unassignedSubjects = subjects.filter((s) => !s.classLevel);

    return res.status(200).json({
      success: true,
      message: 'Full academic hierarchy retrieved.',
      data: {
        classes: hierarchy,
        unassignedSubjects,
        courses,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAcademicClasses,
  createAcademicClass,
  updateAcademicClass,
  deleteAcademicClass,
  getCurriculumSubjects,
  createCurriculumSubject,
  updateCurriculumSubject,
  deleteCurriculumSubject,
  getCurriculumChapters,
  createCurriculumChapter,
  updateCurriculumChapter,
  deleteCurriculumChapter,
  getFullHierarchy,
};
