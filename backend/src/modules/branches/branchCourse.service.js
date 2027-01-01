// ============================================================
// LSC ExamHub - Branch Global Course Control & Eligibility Service
// Enforces branch-specific Global Course selection by Super Admin
// and permitted Branch Admins, plus strict student registration filtering.
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { invalidateNamespace } = require('../../utils/cacheService');

let schemaSyncedPromise = null;

function createHttpError(message, statusCode = 400, code = 'BAD_REQUEST') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

/**
 * Safely ensure branch global-course columns and join table exist even on
 * legacy SQL imports where manual prisma db push hasn't been executed.
 */
async function ensureBranchCourseSchema(db = prisma) {
  if (schemaSyncedPromise) return schemaSyncedPromise;
  schemaSyncedPromise = (async () => {
    try {
      const cols = await db.$queryRawUnsafe(`SHOW COLUMNS FROM branches`);
      const colNames = new Set((cols || []).map((c) => String(c.Field || '').toLowerCase()));
      if (!colNames.has('restrictglobalcourses')) {
        await db.$executeRawUnsafe(
          `ALTER TABLE branches ADD COLUMN restrictGlobalCourses BOOLEAN NOT NULL DEFAULT TRUE`
        );
      }
      if (!colNames.has('allowglobalcourseselection')) {
        await db.$executeRawUnsafe(
          `ALTER TABLE branches ADD COLUMN allowGlobalCourseSelection BOOLEAN NOT NULL DEFAULT TRUE`
        );
      }
      await db.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS branch_global_courses (
          id INT NOT NULL AUTO_INCREMENT,
          branchId INT NOT NULL,
          courseId INT NOT NULL,
          addedById INT NULL,
          addedByRole VARCHAR(191) NULL,
          createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          PRIMARY KEY (id),
          UNIQUE INDEX branch_global_courses_branchId_courseId_key (branchId, courseId),
          INDEX branch_global_courses_branchId_idx (branchId),
          INDEX branch_global_courses_courseId_idx (courseId),
          CONSTRAINT branch_global_courses_branchId_fkey
            FOREIGN KEY (branchId) REFERENCES branches(id) ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT branch_global_courses_courseId_fkey
            FOREIGN KEY (courseId) REFERENCES courses(id) ON DELETE CASCADE ON UPDATE CASCADE
        ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
      `);
    } catch (err) {
      // Allow retry if initial query hits a transient issue
      schemaSyncedPromise = null;
      throw err;
    }
  })();
  return schemaSyncedPromise;
}

/**
 * Build Prisma course filter (`where`) for courses a specific branch actually conducts:
 *  - Own BRANCH courses (`scope === 'BRANCH' && branchId === bId`)
 *  - Plus GLOBAL courses ONLY if either `restrictGlobalCourses === false`
 *    or the Global Course is explicitly enabled in `branch_global_courses`.
 */
async function buildBranchConductedCoursesWhere(db, rawBranchId) {
  await ensureBranchCourseSchema(db);
  const bId = parseInt(rawBranchId, 10);
  if (!bId || isNaN(bId)) {
    return {
      branch: null,
      isRestricted: true,
      allowGlobalCourseSelection: false,
      assignedGlobalCourseIds: [],
      prismaWhere: { scope: 'GLOBAL' },
    };
  }

  const [branch, links] = await Promise.all([
    db.branch.findUnique({
      where: { id: bId },
      select: {
        id: true,
        name: true,
        branchCode: true,
        restrictGlobalCourses: true,
        allowGlobalCourseSelection: true,
      },
    }),
    db.branchGlobalCourse.findMany({
      where: { branchId: bId },
      select: { courseId: true },
    }),
  ]);

  if (!branch) {
    return {
      branch: null,
      isRestricted: true,
      allowGlobalCourseSelection: false,
      assignedGlobalCourseIds: [],
      prismaWhere: { id: -1 },
    };
  }

  const isRestricted = branch.restrictGlobalCourses !== false;
  const assignedGlobalCourseIds = links.map((l) => l.courseId);

  const orConditions = [{ scope: 'BRANCH', branchId: branch.id }];
  if (!isRestricted) {
    orConditions.push({ scope: 'GLOBAL' });
  } else if (assignedGlobalCourseIds.length > 0) {
    orConditions.push({ scope: 'GLOBAL', id: { in: assignedGlobalCourseIds } });
  }

  return {
    branch,
    isRestricted,
    allowGlobalCourseSelection: Boolean(branch.allowGlobalCourseSelection),
    assignedGlobalCourseIds,
    prismaWhere: { OR: orConditions },
  };
}

/**
 * Authoritative single-course eligibility guard for registration, checkout, and assignment.
 */
async function isCourseAllowedForBranch(db, rawBranchId, course) {
  await ensureBranchCourseSchema(db);
  if (!course) {
    return { allowed: false, reason: 'Selected course does not exist.' };
  }
  const bId = rawBranchId ? parseInt(rawBranchId, 10) : null;
  if (!bId || isNaN(bId)) {
    return course.scope === 'GLOBAL'
      ? { allowed: true }
      : { allowed: false, reason: 'Branch-specific course requires matching branch selection.' };
  }

  if (course.scope === 'BRANCH') {
    if (course.branchId !== bId) {
      return {
        allowed: false,
        reason: `Course "${course.name}" belongs exclusively to another branch.`,
      };
    }
    return { allowed: true };
  }

  // Global course check against branch settings
  const branch = await db.branch.findUnique({
    where: { id: bId },
    select: { id: true, name: true, restrictGlobalCourses: true },
  });
  if (!branch) {
    return { allowed: false, reason: 'Selected branch was not found.' };
  }

  if (branch.restrictGlobalCourses === false) {
    return { allowed: true };
  }

  const assigned = await db.branchGlobalCourse.findUnique({
    where: {
      branchId_courseId: {
        branchId: branch.id,
        courseId: course.id,
      },
    },
  });

  if (!assigned) {
    return {
      allowed: false,
      reason: `Course "${course.name}" is not offered by ${branch.name}. Please choose a course enabled for this branch.`,
    };
  }
  return { allowed: true };
}

/**
 * Return branch course controls + full Global course checklist for Super Admin or Branch Admin.
 */
async function getBranchGlobalCourseCatalog(rawBranchId, actor) {
  await ensureBranchCourseSchema(prisma);
  const branchId = parseInt(rawBranchId, 10);
  if (!branchId || isNaN(branchId)) {
    throw createHttpError('Valid branch ID is required.', 400, 'VALIDATION_ERROR');
  }

  const isSuperAdmin = actor?.role === 'SUPER_ADMIN' || actor?.role === 'ADMIN';
  if (!isSuperAdmin) {
    const actorBranchId = actor?.branchId || actor?.staffProfile?.branchId;
    if (!actorBranchId || actorBranchId !== branchId) {
      throw createHttpError(
        'Access denied. You can only manage courses for your assigned branch.',
        403,
        'CROSS_BRANCH_DENIED'
      );
    }
  }

  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: {
      id: true,
      name: true,
      branchCode: true,
      status: true,
      restrictGlobalCourses: true,
      allowGlobalCourseSelection: true,
    },
  });

  if (!branch) {
    throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  }

  const [globalCourses, links, branchOwnCourses] = await Promise.all([
    prisma.course.findMany({
      where: { scope: 'GLOBAL', status: { not: 'ARCHIVED' } },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        duration: true,
        classLevel: true,
        price: true,
        originalPrice: true,
        customPriceLabel: true,
        customPriceAmount: true,
        showCustomPrice: true,
        status: true,
      },
    }),
    prisma.branchGlobalCourse.findMany({
      where: { branchId: branch.id },
      select: { courseId: true, addedByRole: true, createdAt: true },
    }),
    prisma.course.findMany({
      where: { scope: 'BRANCH', branchId: branch.id, status: { not: 'ARCHIVED' } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        code: true,
        name: true,
        duration: true,
        classLevel: true,
        price: true,
        status: true,
      },
    }),
  ]);

  const linkMap = new Map(links.map((l) => [l.courseId, l]));

  return {
    branch,
    globalCourses: globalCourses.map((c) => {
      const link = linkMap.get(c.id);
      return {
        ...c,
        isAssigned: Boolean(link),
        addedByRole: link?.addedByRole || null,
        assignedAt: link?.createdAt || null,
      };
    }),
    branchOwnCourses,
    assignedCourseIds: links.map((l) => l.courseId),
  };
}

/**
 * Update branch's global course selections and/or permission switches.
 */
async function syncBranchGlobalCourses(rawBranchId, payload = {}, actor, req = null) {
  await ensureBranchCourseSchema(prisma);
  const branchId = parseInt(rawBranchId, 10);
  if (!branchId || isNaN(branchId)) {
    throw createHttpError('Valid branch ID is required.', 400, 'VALIDATION_ERROR');
  }

  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    select: {
      id: true,
      name: true,
      branchCode: true,
      restrictGlobalCourses: true,
      allowGlobalCourseSelection: true,
    },
  });

  if (!branch) {
    throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  }

  const isSuperAdmin = actor?.role === 'SUPER_ADMIN' || actor?.role === 'ADMIN';
  if (!isSuperAdmin) {
    const actorBranchId = actor?.branchId || actor?.staffProfile?.branchId;
    if (actor?.role !== 'BRANCH_ADMIN' || !actorBranchId || actorBranchId !== branch.id) {
      throw createHttpError(
        'Access denied. Only Super Admin or the assigned Branch Admin can configure courses.',
        403,
        'CROSS_BRANCH_DENIED'
      );
    }
    if (!branch.allowGlobalCourseSelection) {
      throw createHttpError(
        'Super Admin has disabled global course self-selection for this branch.',
        403,
        'GLOBAL_SELECTION_DISABLED'
      );
    }
  }

  const { courseIds, restrictGlobalCourses, allowGlobalCourseSelection } = payload;

  // Validate requested global course IDs belong strictly to GLOBAL scope
  let cleanCourseIds = null;
  if (Array.isArray(courseIds)) {
    const parsedIds = [...new Set(courseIds.map((v) => parseInt(v, 10)).filter((n) => Number.isInteger(n) && n > 0))];
    if (parsedIds.length > 0) {
      const validGlobals = await prisma.course.findMany({
        where: { id: { in: parsedIds }, scope: 'GLOBAL', status: { not: 'ARCHIVED' } },
        select: { id: true },
      });
      if (validGlobals.length !== parsedIds.length) {
        throw createHttpError(
          'One or more selected courses are not valid active Global courses.',
          400,
          'INVALID_GLOBAL_COURSE'
        );
      }
      cleanCourseIds = validGlobals.map((g) => g.id);
    } else {
      cleanCourseIds = [];
    }
  }

  await prisma.$transaction(async (tx) => {
    if (isSuperAdmin && (restrictGlobalCourses !== undefined || allowGlobalCourseSelection !== undefined)) {
      await tx.branch.update({
        where: { id: branch.id },
        data: {
          ...(restrictGlobalCourses !== undefined
            ? { restrictGlobalCourses: Boolean(restrictGlobalCourses) }
            : {}),
          ...(allowGlobalCourseSelection !== undefined
            ? { allowGlobalCourseSelection: Boolean(allowGlobalCourseSelection) }
            : {}),
        },
      });
    }

    if (cleanCourseIds !== null) {
      await tx.branchGlobalCourse.deleteMany({
        where: { branchId: branch.id },
      });
      if (cleanCourseIds.length > 0) {
        await tx.branchGlobalCourse.createMany({
          data: cleanCourseIds.map((courseId) => ({
            branchId: branch.id,
            courseId,
            addedById: actor?.id || null,
            addedByRole: actor?.role || null,
          })),
          skipDuplicates: true,
        });
      }
    }
  });

  await recordAudit({
    actorId: actor?.id || null,
    actorName: actor?.adminProfile?.fullName || actor?.email || 'Admin',
    actorRole: actor?.role || 'SUPER_ADMIN',
    action: 'BRANCH_GLOBAL_COURSES_UPDATED',
    entityType: 'BRANCH',
    entityId: branch.branchCode,
    branchId: branch.id,
    afterState: {
      ...(cleanCourseIds !== null ? { courseIds: cleanCourseIds } : {}),
      ...(isSuperAdmin && restrictGlobalCourses !== undefined
        ? { restrictGlobalCourses: Boolean(restrictGlobalCourses) }
        : {}),
      ...(isSuperAdmin && allowGlobalCourseSelection !== undefined
        ? { allowGlobalCourseSelection: Boolean(allowGlobalCourseSelection) }
        : {}),
    },
    req,
  });

  await Promise.allSettled([invalidateNamespace('branches'), invalidateNamespace('courses')]);

  return getBranchGlobalCourseCatalog(branch.id, actor);
}

module.exports = {
  ensureBranchCourseSchema,
  buildBranchConductedCoursesWhere,
  isCourseAllowedForBranch,
  getBranchGlobalCourseCatalog,
  syncBranchGlobalCourses,
};
