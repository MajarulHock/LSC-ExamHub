// ============================================================
// LSC ExamHub - Branch Management Service
// Authoritative Branch Administration & Scoping
// ============================================================

const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const { generateBranchRegistrationId } = require('../../utils/idGenerator');
const { ensureBranchCourseSchema, buildBranchConductedCoursesWhere } = require('./branchCourse.service');
const { ensureFullSchemaSync } = require('../../utils/schemaSync');
const { getOrSet, invalidateNamespace } = require('../../utils/cacheService');
const {
  parseDiscountPercent,
  getGlobalPaymentSettings,
  resolveBranchPaymentCoordinates,
} = require('../../utils/paymentRouting');

function createHttpError(message, statusCode = 400, code = 'BAD_REQUEST') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

/**
 * Generate a clean URL slug from a name string
 */
function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w\-]+/g, '')
    .replace(/\-\-+/g, '-');
}

async function ensureBranchRegistrationId(branch) {
  if (!branch || branch.registrationId) return branch?.registrationId || null;
  const generated = await generateBranchRegistrationId();
  try {
    const updated = await prisma.branch.update({
      where: { id: branch.id },
      data: { registrationId: generated },
      select: { registrationId: true },
    });
    return updated.registrationId;
  } catch (e) {
    const fresh = await prisma.branch.findUnique({
      where: { id: branch.id },
      select: { registrationId: true },
    });
    return fresh?.registrationId || generated;
  }
}

function aggregateStudentCourses(students = []) {
  const studentCourseMap = new Map();
  const seenStudentCourse = new Set();

  const registerCourse = (st, courseObj) => {
    if (!courseObj || !courseObj.id) return;
    const key = `${st.id}:${courseObj.id}`;
    if (seenStudentCourse.has(key)) return;
    seenStudentCourse.add(key);

    const cId = courseObj.id;
    if (!studentCourseMap.has(cId)) {
      studentCourseMap.set(cId, {
        id: courseObj.id,
        name: courseObj.name,
        code: courseObj.code,
        duration: courseObj.duration,
        price: Number(courseObj.price || 0),
        status: courseObj.status,
        enrolledCount: 0,
        activeCount: 0,
        pendingCount: 0,
      });
    }
    const entry = studentCourseMap.get(cId);
    entry.enrolledCount++;
    if (st.approvalStatus === 'ACTIVE') entry.activeCount++;
    else entry.pendingCount++;
  };

  students.forEach((st) => {
    if (st.course) registerCourse(st, st.course);
    if (Array.isArray(st.enrollments)) {
      st.enrollments.forEach((enr) => {
        if (enr?.course) registerCourse(st, enr.course);
      });
    }
  });

  return Array.from(studentCourseMap.values());
}

/**
 * Super Admin: List all branches with rich aggregated statistics
 */
async function listBranches(query = {}, user = null) {
  await ensureFullSchemaSync(prisma);
  const page = Math.max(1, parseInt(query.page || '1', 10) || 1);
  const limit = Math.min(500, Math.max(1, parseInt(query.limit || '20', 10) || 20));
  const skip = (page - 1) * limit;
  const status = query.status || undefined;
  const search = query.search ? query.search.trim() : '';

  const cacheKey = `list:p${page}:l${limit}:s${status || 'DEF'}:q${search.toLowerCase()}`;
  return getOrSet('branches', cacheKey, 20, async () => {
    const where = {
      ...(status && status !== 'ALL'
        ? { status }
        : status === 'ALL'
        ? {}
        : { status: { not: 'ARCHIVED' } }),
      ...(search
        ? {
            OR: [
              { name: { contains: search } },
              { branchCode: { contains: search } },
              { city: { contains: search } },
              { district: { contains: search } },
              { email: { contains: search } },
              { phone: { contains: search } },
            ],
          }
        : {}),
    };

    const [total, branches] = await Promise.all([
      prisma.branch.count({ where }),
      prisma.branch.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          users: {
            where: { role: 'BRANCH_ADMIN' },
            orderBy: { updatedAt: 'desc' },
            select: {
              id: true,
              email: true,
              role: true,
              adminProfile: { select: { fullName: true, mobile: true } },
            },
          },
          creator: {
            select: {
              id: true,
              email: true,
              role: true,
              adminProfile: { select: { fullName: true } },
            },
          },
          branchRequests: {
            where: { status: 'APPROVED' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              trackingId: true,
              applicantName: true,
              email: true,
              mobile: true,
              branchOption: true,
              registrationId: true,
              processedByName: true,
              processedByEmail: true,
              processedAt: true,
            },
          },
          _count: {
            select: {
              studentProfiles: true,
              teacherProfiles: true,
              staffProfiles: true,
              courses: true,
              exams: true,
              payments: true,
              subscriptions: true,
            },
          },
        },
      }),
    ]);

    const branchIds = branches.map((b) => b.id);
    const [
      studentUsers,
      directTeacherProfiles,
      teacherUsers,
      teacherAssignments,
      controllerUsers,
      controllerAssignments,
      branchOwnCourses,
      globalCourses,
      branchGlobalLinks,
      relevantExams,
      verifiedPaymentsByBranch,
      pendingPaymentsByBranch,
      allVerifiedAggregate,
      globalPaymentSettings,
      totalAll,
      activeCount,
      inactiveCount,
      suspendedCount,
    ] = await Promise.all([
      branchIds.length
        ? prisma.user.groupBy({
            by: ['branchId'],
            where: { branchId: { in: branchIds }, role: 'STUDENT' },
            _count: { id: true },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.teacherProfile.findMany({
            where: { branchId: { in: branchIds } },
            select: { id: true, userId: true, branchId: true },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.user.findMany({
            where: { branchId: { in: branchIds }, role: 'TEACHER' },
            select: { id: true, branchId: true },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.teacherBranchAssignment.findMany({
            where: { branchId: { in: branchIds } },
            select: { branchId: true, teacherId: true, teacher: { select: { userId: true } } },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.user.findMany({
            where: { branchId: { in: branchIds }, role: 'EXAM_CONTROLLER' },
            select: { id: true, branchId: true },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.examControllerAssignment.findMany({
            where: { exam: { branchId: { in: branchIds } } },
            select: { controllerId: true, exam: { select: { branchId: true } } },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.course.findMany({
            where: { scope: 'BRANCH', status: { not: 'ARCHIVED' }, branchId: { in: branchIds } },
            select: { id: true, branchId: true },
          })
        : Promise.resolve([]),
      prisma.course.findMany({
        where: { scope: 'GLOBAL', status: { not: 'ARCHIVED' } },
        select: { id: true },
      }),
      branchIds.length
        ? prisma.branchGlobalCourse.findMany({
            where: { branchId: { in: branchIds }, course: { scope: 'GLOBAL', status: { not: 'ARCHIVED' } } },
            select: { branchId: true, courseId: true },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.exam.findMany({
            where: {
              status: { not: 'ARCHIVED' },
              OR: [{ branchId: { in: branchIds } }, { scope: 'GLOBAL' }],
            },
            select: { id: true, branchId: true, scope: true, courseId: true },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.payment.groupBy({
            by: ['branchId'],
            where: { status: 'VERIFIED', branchId: { in: branchIds } },
            _sum: { amount: true },
            _count: { id: true },
          })
        : Promise.resolve([]),
      branchIds.length
        ? prisma.payment.groupBy({
            by: ['branchId'],
            where: { status: 'PENDING', branchId: { in: branchIds } },
            _sum: { amount: true },
            _count: { id: true },
          })
        : Promise.resolve([]),
      prisma.payment.aggregate({
        where: { status: 'VERIFIED' },
        _sum: { amount: true },
        _count: { id: true },
      }),
      getGlobalPaymentSettings(prisma),
      prisma.branch.count({ where: { status: { not: 'ARCHIVED' } } }),
      prisma.branch.count({ where: { status: 'ACTIVE' } }),
      prisma.branch.count({ where: { status: 'INACTIVE' } }),
      prisma.branch.count({ where: { status: 'SUSPENDED' } }),
    ]);

    const studentUserMap = new Map(studentUsers.map((s) => [s.branchId, s._count.id]));

    const teacherSetMap = new Map();
    const addTeacher = (bId, key) => {
      if (!bId) return;
      if (!teacherSetMap.has(bId)) teacherSetMap.set(bId, new Set());
      teacherSetMap.get(bId).add(key);
    };
    directTeacherProfiles.forEach((t) => addTeacher(t.branchId, t.userId ? `u:${t.userId}` : `tp:${t.id}`));
    teacherUsers.forEach((u) => addTeacher(u.branchId, `u:${u.id}`));
    teacherAssignments.forEach((ta) =>
      addTeacher(ta.branchId, ta.teacher?.userId ? `u:${ta.teacher.userId}` : `tp:${ta.teacherId}`)
    );

    const controllerSetMap = new Map();
    const addController = (bId, userId) => {
      if (!bId || !userId) return;
      if (!controllerSetMap.has(bId)) controllerSetMap.set(bId, new Set());
      controllerSetMap.get(bId).add(userId);
    };
    controllerUsers.forEach((c) => addController(c.branchId, c.id));
    controllerAssignments.forEach((ca) => addController(ca.exam?.branchId, ca.controllerId));

    const ownCourseMap = new Map();
    branchOwnCourses.forEach((c) => {
      if (!ownCourseMap.has(c.branchId)) ownCourseMap.set(c.branchId, new Set());
      ownCourseMap.get(c.branchId).add(c.id);
    });
    const globalCourseIdSet = new Set(globalCourses.map((c) => c.id));
    const enabledGlobalMap = new Map();
    branchGlobalLinks.forEach((l) => {
      if (!enabledGlobalMap.has(l.branchId)) enabledGlobalMap.set(l.branchId, new Set());
      enabledGlobalMap.get(l.branchId).add(l.courseId);
    });

    const verifiedRevenueMap = new Map(
      (verifiedPaymentsByBranch || []).map((row) => [
        row.branchId,
        { amount: Number(row._sum?.amount || 0), count: row._count?.id || 0 },
      ])
    );
    const pendingRevenueMap = new Map(
      (pendingPaymentsByBranch || []).map((row) => [
        row.branchId,
        { amount: Number(row._sum?.amount || 0), count: row._count?.id || 0 },
      ])
    );

    const items = await Promise.all(
      branches.map(async (branch) => {
        const primaryAdmin = branch.users[0] || null;
        const resolvedRegId = branch.registrationId || (await ensureBranchRegistrationId(branch));

        const studentsCount = Math.max(
          branch._count.studentProfiles || 0,
          studentUserMap.get(branch.id) || 0
        );
        const teachersCount = teacherSetMap.get(branch.id)?.size || 0;
        const examControllersCount = controllerSetMap.get(branch.id)?.size || 0;

        const conductedCourseIds = new Set(ownCourseMap.get(branch.id) || []);
        if (branch.restrictGlobalCourses === false) {
          globalCourseIdSet.forEach((id) => conductedCourseIds.add(id));
        } else {
          (enabledGlobalMap.get(branch.id) || new Set()).forEach((id) => conductedCourseIds.add(id));
        }
        const coursesCount = conductedCourseIds.size;

        let examsCount = 0;
        for (const ex of relevantExams) {
          if (ex.branchId === branch.id) {
            examsCount += 1;
          } else if (ex.scope === 'GLOBAL' && ex.courseId && conductedCourseIds.has(ex.courseId)) {
            examsCount += 1;
          }
        }

        const resolvedPayment = resolveBranchPaymentCoordinates(branch, globalPaymentSettings);
        const revInfo = verifiedRevenueMap.get(branch.id) || { amount: 0, count: 0 };
        const pendInfo = pendingRevenueMap.get(branch.id) || { amount: 0, count: 0 };

        return {
          ...branch,
          bundleDiscountPercent: Number(branch.bundleDiscountPercent ?? 10),
          resolvedPayment,
          totalRevenue: revInfo.amount,
          verifiedPaymentsCount: revInfo.count,
          pendingRevenue: pendInfo.amount,
          pendingPaymentsCount: pendInfo.count,
          registrationId: resolvedRegId,
          branchType: branch.branchType || 'PHYSICAL',
          branchRequest: branch.branchRequests?.[0] || null,
          branchAdmin: primaryAdmin,
          adminUser: primaryAdmin
            ? {
                id: primaryAdmin.id,
                email: primaryAdmin.email,
                name: primaryAdmin.adminProfile?.fullName || primaryAdmin.email.split('@')[0],
                mobile: primaryAdmin.adminProfile?.mobile || null,
                role: primaryAdmin.role,
              }
            : null,
          examControllersCount,
          studentsCount,
          teachersCount,
          staffCount: branch._count.staffProfiles,
          coursesCount,
          examsCount,
          _count: {
            ...branch._count,
            students: studentsCount,
            teachers: teachersCount,
            examControllers: examControllersCount,
            courses: coursesCount,
            exams: examsCount,
          },
        };
      })
    );

    return {
      items,
      branches: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        metrics: {
          totalBranches: totalAll,
          activeBranches: activeCount,
          inactiveBranches: inactiveCount,
          suspendedBranches: suspendedCount,
          accumulatedRevenue: Number(allVerifiedAggregate?._sum?.amount || 0),
          totalVerifiedPayments: allVerifiedAggregate?._count?.id || 0,
        },
      },
    };
  });
}

/**
 * Public: Get active branches for student registration and public branch picker
 */
async function getPublicBranches() {
  await ensureFullSchemaSync(prisma);
  return getOrSet('branches', 'public', 30, async () => {
    const [branches, globalPaymentSettings] = await Promise.all([
      prisma.branch.findMany({
        where: { status: 'ACTIVE' },
        select: {
          id: true,
          branchCode: true,
          name: true,
          slug: true,
          city: true,
          district: true,
          state: true,
          phone: true,
          logo: true,
          restrictGlobalCourses: true,
          allowGlobalCourseSelection: true,
          paymentUpiId: true,
          paymentAccountName: true,
          paymentBankName: true,
          paymentBankBranch: true,
          paymentAccountNumber: true,
          paymentIfscCode: true,
          paymentQrCodeUrl: true,
          paymentDynamicQrEnabled: true,
          bundleDiscountPercent: true,
        },
        orderBy: { name: 'asc' },
      }),
      getGlobalPaymentSettings(prisma),
    ]);

    return branches.map((b) => ({
      ...b,
      bundleDiscountPercent: Number(b.bundleDiscountPercent ?? 10),
      resolvedPayment: resolveBranchPaymentCoordinates(b, globalPaymentSettings),
    }));
  });
}

/**
 * Super Admin: Create a new institution branch
 */
async function createBranch(data, actor, req = null) {
  await ensureBranchCourseSchema(prisma);
  let {
    branchCode,
    name,
    slug,
    description,
    email,
    phone,
    alternatePhone,
    address,
    city,
    district,
    state,
    country = 'India',
    postalCode,
    logo,
    coverImage,
    openingDate,
    workingHours,
    branchType = 'PHYSICAL',
    restrictGlobalCourses = true,
    allowGlobalCourseSelection = true,
    paymentUpiId,
    paymentAccountName,
    paymentBankName,
    paymentBankBranch,
    paymentAccountNumber,
    paymentIfscCode,
    paymentQrCodeUrl,
    paymentDynamicQrEnabled,
    bundleDiscountPercent,
    globalCourseIds,
    adminUserId,
  } = data;

  if (!name) {
    throw createHttpError('Branch name is mandatory.', 400, 'VALIDATION_ERROR');
  }

  // Auto-generate 8-character slug if missing or ensure 8 characters
  if (!slug) {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let autoSlug = '';
    for (let i = 0; i < 8; i++) {
      autoSlug += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    slug = autoSlug;
  } else {
    slug = slugify(slug).slice(0, 8);
  }

  // Ensure unique slug (8 characters)
  let uniqueSlug = slug;
  let counter = 1;
  while (await prisma.branch.findUnique({ where: { slug: uniqueSlug } })) {
    const suffix = String(counter++);
    uniqueSlug = `${slug.slice(0, 8 - suffix.length)}${suffix}`;
  }
  slug = uniqueSlug;

  // Auto-generate 8-character branchCode if missing or ensure 8 characters
  if (!branchCode) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let autoCode = 'BR';
    for (let i = 0; i < 6; i++) {
      autoCode += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    branchCode = autoCode;
  } else {
    branchCode = branchCode.trim().toUpperCase().slice(0, 8);
  }

  // Ensure unique branchCode (8 characters)
  let existingCode = await prisma.branch.findUnique({ where: { branchCode } });
  let codeCounter = 1;
  while (existingCode) {
    const suffix = String(codeCounter++);
    branchCode = `${branchCode.slice(0, 8 - suffix.length)}${suffix}`;
    existingCode = await prisma.branch.findUnique({ where: { branchCode } });
  }

  // Validate initial Branch Admin BEFORE creating branch (only Super Admin can assign, and Students are strictly excluded)
  let validatedAdminUser = null;
  if (adminUserId) {
    if (actor?.role !== 'SUPER_ADMIN') {
      throw createHttpError(
        'Only Super Administrator can assign a Branch Administrator.',
        403,
        'FORBIDDEN_ROLE_ELEVATION'
      );
    }
    const parsedAdminId = parseInt(adminUserId, 10);
    if (isNaN(parsedAdminId) || parsedAdminId <= 0) {
      throw createHttpError('Invalid Branch Administrator user ID.', 400, 'VALIDATION_ERROR');
    }
    validatedAdminUser = await prisma.user.findUnique({
      where: { id: parsedAdminId },
      include: { adminProfile: true, teacherProfile: true, staffProfile: true, studentProfile: true },
    });
    if (!validatedAdminUser) {
      throw createHttpError('Selected Branch Administrator user not found.', 404, 'USER_NOT_FOUND');
    }
    if (validatedAdminUser.role === 'STUDENT' || validatedAdminUser.studentProfile) {
      throw createHttpError(
        'Students cannot be assigned as Branch Administrator. Please assign a non-student user or create a Branch Administrator account yourself.',
        400,
        'STUDENT_ROLE_FORBIDDEN'
      );
    }
    if (validatedAdminUser.role === 'SUPER_ADMIN') {
      throw createHttpError(
        'Super Administrator account cannot be reassigned to Branch Administrator.',
        400,
        'SUPER_ADMIN_PROTECTED'
      );
    }
  }

  const registrationId = await generateBranchRegistrationId();

  const branch = await prisma.branch.create({
    data: {
      branchCode,
      registrationId,
      branchType: ['PHYSICAL', 'VIRTUAL'].includes(String(branchType).toUpperCase()) ? String(branchType).toUpperCase() : 'PHYSICAL',
      name,
      slug,
      description,
      email,
      phone,
      alternatePhone,
      address,
      city,
      district,
      state,
      country,
      postalCode,
      logo,
      coverImage,
      openingDate: openingDate ? new Date(openingDate) : null,
      workingHours: workingHours || 'Mon - Sat: 9:00 AM - 6:00 PM',
      restrictGlobalCourses: restrictGlobalCourses !== undefined ? Boolean(restrictGlobalCourses) : true,
      allowGlobalCourseSelection: allowGlobalCourseSelection !== undefined ? Boolean(allowGlobalCourseSelection) : true,
      ...(paymentUpiId !== undefined ? { paymentUpiId: paymentUpiId ? String(paymentUpiId).trim() : null } : {}),
      ...(paymentAccountName !== undefined ? { paymentAccountName: paymentAccountName ? String(paymentAccountName).trim() : null } : {}),
      ...(paymentBankName !== undefined ? { paymentBankName: paymentBankName ? String(paymentBankName).trim() : null } : {}),
      ...(paymentBankBranch !== undefined ? { paymentBankBranch: paymentBankBranch ? String(paymentBankBranch).trim() : null } : {}),
      ...(paymentAccountNumber !== undefined ? { paymentAccountNumber: paymentAccountNumber ? String(paymentAccountNumber).trim() : null } : {}),
      ...(paymentIfscCode !== undefined ? { paymentIfscCode: paymentIfscCode ? String(paymentIfscCode).trim().toUpperCase() : null } : {}),
      ...(paymentQrCodeUrl !== undefined ? { paymentQrCodeUrl: paymentQrCodeUrl ? String(paymentQrCodeUrl).trim() : null } : {}),
      ...(paymentDynamicQrEnabled !== undefined ? { paymentDynamicQrEnabled: Boolean(paymentDynamicQrEnabled) } : {}),
      ...(bundleDiscountPercent !== undefined
        ? { bundleDiscountPercent: parseDiscountPercent(bundleDiscountPercent, 10) ?? 10 }
        : {}),
      status: 'ACTIVE',
      createdBy: actor?.id || null,
    },
  });

  if (Array.isArray(globalCourseIds) && globalCourseIds.length > 0) {
    const parsedGlobalIds = [...new Set(globalCourseIds.map((id) => parseInt(id, 10)).filter((n) => Number.isInteger(n) && n > 0))];
    if (parsedGlobalIds.length > 0) {
      const validGlobals = await prisma.course.findMany({
        where: { id: { in: parsedGlobalIds }, scope: 'GLOBAL', status: { not: 'ARCHIVED' } },
        select: { id: true },
      });
      if (validGlobals.length > 0) {
        await prisma.branchGlobalCourse.createMany({
          data: validGlobals.map((c) => ({
            branchId: branch.id,
            courseId: c.id,
            addedById: actor?.id || null,
            addedByRole: actor?.role || 'SUPER_ADMIN',
          })),
          skipDuplicates: true,
        });
      }
    }
  }

  // Attach validated non-student initial Branch Admin
  if (validatedAdminUser) {
    await prisma.user.update({
      where: { id: validatedAdminUser.id },
      data: {
        role: 'BRANCH_ADMIN',
        branchId: branch.id,
      },
    });

    if (!validatedAdminUser.adminProfile) {
      const displayName =
        validatedAdminUser.teacherProfile?.fullName ||
        validatedAdminUser.staffProfile?.fullName ||
        validatedAdminUser.email.split('@')[0];
      await prisma.adminProfile.create({
        data: {
          userId: validatedAdminUser.id,
          fullName: displayName,
          roleTitle: 'Branch Administrator',
        },
      }).catch(() => {});
    } else {
      await prisma.adminProfile.update({
        where: { userId: validatedAdminUser.id },
        data: { roleTitle: 'Branch Administrator' },
      }).catch(() => {});
    }

    await recordAudit({
      actorId: actor?.id,
      actorName: actor?.name || actor?.email || 'Super Admin',
      actorRole: actor?.role || 'SUPER_ADMIN',
      branchId: branch.id,
      action: 'BRANCH_ADMIN_ASSIGNED',
      entityType: 'BRANCH',
      entityId: String(branch.id),
      afterState: { branchId: branch.id, branchCode: branch.branchCode, assignedAdminId: validatedAdminUser.id },
      req,
    });
  }

  await recordAudit({
    actorId: actor?.id,
    actorName: actor?.name || actor?.email || 'Super Admin',
    actorRole: actor?.role || 'SUPER_ADMIN',
    branchId: branch.id,
    action: 'BRANCH_CREATED',
    entityType: 'BRANCH',
    entityId: String(branch.id),
    afterState: branch,
    req,
  });

  return branch;
}

/**
 * Get branch by ID with access control validation
 */
/**
 * Get branch by ID with access control validation
 */
async function getBranchById(id, user = null) {
  await ensureFullSchemaSync(prisma);
  let branchId = parseInt(id, 10);
  if (isNaN(branchId)) {
    if (id === 'current' && user) {
      branchId = user.branchId || user.staffProfile?.branchId || user.teacherProfile?.branchId || user.studentProfile?.branchId;
      if (!branchId && (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN')) {
        const first = await prisma.branch.findFirst({ where: { status: 'ACTIVE' }, orderBy: { id: 'asc' } });
        if (first) branchId = first.id;
      }
    }
  }

  if (!branchId || isNaN(branchId)) {
    return null;
  }

  const branch = await prisma.branch.findUnique({
    where: { id: branchId },
    include: {
      users: {
        where: { role: 'BRANCH_ADMIN' },
        orderBy: { updatedAt: 'desc' },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          adminProfile: true,
        },
      },
      creator: {
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true } },
        },
      },
      branchRequests: {
        where: { status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          trackingId: true,
          applicantName: true,
          email: true,
          mobile: true,
          branchOption: true,
          registrationId: true,
          processedByName: true,
          processedByEmail: true,
          processedAt: true,
        },
      },
      _count: {
        select: {
          studentProfiles: true,
          teacherProfiles: true,
          staffProfiles: true,
          courses: true,
          exams: true,
          payments: true,
          subscriptions: true,
          posts: true,
          omrTemplates: true,
          auditLogs: true,
        },
      },
    },
  });

  if (!branch) {
    return null;
  }

  // Cross-branch check: Non-super-admins can only view their assigned branch
  if (user && user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
    const userBranchId = user.branchId || user.staffProfile?.branchId || user.teacherProfile?.branchId || user.studentProfile?.branchId;
    if (userBranchId !== branch.id) {
      throw createHttpError('Access denied. You do not have authorization to view another branch.', 403, 'CROSS_BRANCH_DENIED');
    }
  }

  const resolvedRegId = branch.registrationId || (await ensureBranchRegistrationId(branch));
  const branchCourseScope = await buildBranchConductedCoursesWhere(prisma, branch.id);

  // Fetch complete rich 360-degree record lists for Overview & Full Record view
  const [
    staffMembers,
    directTeachers,
    teacherAssignments,
    examControllers,
    students,
    courses,
    exams,
    omrTemplates,
    payments,
    branchPlans,
    globalPaymentSettings,
    subscriptions,
    posts,
    auditLogs,
  ] = await Promise.all([
    prisma.staffProfile.findMany({
      where: { branchId: branch.id },
      include: { user: { select: { id: true, email: true, role: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.teacherProfile.findMany({
      where: { branchId: branch.id },
      include: { user: { select: { id: true, email: true, role: true, status: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.teacherBranchAssignment.findMany({
      where: { branchId: branch.id },
      include: {
        teacher: {
          include: { user: { select: { id: true, email: true, role: true, status: true } } },
        },
      },
    }),
    prisma.user.findMany({
      where: { branchId: branch.id, role: 'EXAM_CONTROLLER' },
      include: { adminProfile: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.studentProfile.findMany({
      where: { branchId: branch.id },
      take: 250,
      include: {
        user: { select: { id: true, email: true, status: true, lastLoginAt: true } },
        course: { select: { id: true, name: true, code: true } },
        batch: { select: { id: true, name: true, code: true } },
        enrollments: {
          where: { status: 'ACTIVE' },
          include: {
            course: { select: { id: true, name: true, code: true } },
            batch: { select: { id: true, name: true, code: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.course.findMany({
      where: {
        status: { not: 'ARCHIVED' },
        ...branchCourseScope.prismaWhere,
      },
      include: {
        _count: { select: { students: true, enrollments: true, exams: true, modules: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.exam.findMany({
      where: {
        status: { not: 'ARCHIVED' },
        OR: [
          { branchId: branch.id },
          ...(branchCourseScope.isRestricted
            ? (branchCourseScope.assignedGlobalCourseIds.length > 0
                ? [{ scope: 'GLOBAL', courseId: { in: branchCourseScope.assignedGlobalCourseIds } }]
                : [])
            : [{ scope: 'GLOBAL' }]),
        ],
      },
      include: {
        _count: { select: { attempts: true, results: true, examQuestions: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.oMRTemplate.findMany({
      where: {
        OR: [{ branchId: branch.id }, { branchId: null }],
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.payment.findMany({
      where: {
        OR: [{ branchId: branch.id }, { student: { branchId: branch.id } }],
      },
      include: {
        student: { select: { fullName: true, studentId: true, user: { select: { email: true } } } },
        course: { select: { id: true, name: true, code: true, scope: true } },
        plan: { select: { id: true, name: true, code: true, scope: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.subscriptionPlan.findMany({
      where: { scope: 'BRANCH', branchId: branch.id, status: { not: 'ARCHIVED' } },
      orderBy: { price: 'asc' },
    }),
    getGlobalPaymentSettings(prisma),
    prisma.subscription.findMany({
      where: {
        OR: [{ branchId: branch.id }, { student: { branchId: branch.id } }],
      },
      include: {
        student: { select: { fullName: true, studentId: true } },
        plan: { select: { id: true, name: true, code: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.post.findMany({
      where: {
        OR: [{ branchId: branch.id }, { scope: 'GLOBAL' }],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.auditLog.findMany({
      where: { branchId: branch.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
  ]);

  // Merge direct teachers and branch-assigned teachers without duplicates
  const teacherMap = new Map();
  directTeachers.forEach((t) => {
    teacherMap.set(t.id, {
      ...t,
      name: t.fullName,
      email: t.user?.email || '',
      role: t.designation || 'Faculty',
      isPrimary: true,
    });
  });
  teacherAssignments.forEach((ta) => {
    if (ta.teacher && !teacherMap.has(ta.teacher.id)) {
      teacherMap.set(ta.teacher.id, {
        ...ta.teacher,
        name: ta.teacher.fullName,
        email: ta.teacher.user?.email || '',
        role: ta.teacher.designation || 'Faculty',
        isPrimary: ta.isPrimary,
      });
    }
  });
  const teachers = Array.from(teacherMap.values());

  const formattedStaff = staffMembers.map((s) => ({
    ...s,
    name: s.fullName,
    email: s.user?.email || '',
  }));

  const formattedControllers = examControllers.map((ec) => ({
    ...ec,
    name: ec.adminProfile?.fullName || ec.email.split('@')[0],
    roleTitle: ec.adminProfile?.roleTitle || 'Exam Controller',
  }));

  const formattedAdmins = branch.users.map((u) => ({
    id: u.id,
    email: u.email,
    role: u.role,
    status: u.status,
    name: u.adminProfile?.fullName || u.email.split('@')[0],
    mobile: u.adminProfile?.mobile || null,
    roleTitle: u.adminProfile?.roleTitle || 'Branch Administrator',
  }));

  const primaryAdmin = formattedAdmins[0] || null;
  const branchSpecificCourses = courses.filter((c) => c.branchId === branch.id);
  const branchSpecificExams = exams.filter((ex) => ex.branchId === branch.id);
  const resolvedPayment = resolveBranchPaymentCoordinates(branch, globalPaymentSettings);
  const totalRevenue = payments
    .filter((p) => p.status === 'VERIFIED')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingRevenue = payments
    .filter((p) => p.status === 'PENDING')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return {
    ...branch,
    bundleDiscountPercent: Number(branch.bundleDiscountPercent ?? 10),
    resolvedPayment,
    totalRevenue,
    pendingRevenue,
    branchPlans: branchPlans || [],
    registrationId: resolvedRegId,
    branchType: branch.branchType || 'PHYSICAL',
    branchRequest: branch.branchRequests?.[0] || null,
    adminUser: primaryAdmin,
    branchAdmin: primaryAdmin,
    branchAdmins: formattedAdmins,
    staff: formattedStaff,
    teachers,
    examControllers: formattedControllers,
    students,
    courses: branchSpecificCourses.length > 0 ? courses : courses,
    branchCourses: branchSpecificCourses,
    exams,
    omrTemplates,
    payments,
    subscriptions,
    posts,
    auditLogs,
    _count: {
      ...branch._count,
      students: branch._count?.studentProfiles ?? students.length,
      teachers: branch._count?.teacherProfiles ?? teachers.length,
      examControllers: formattedControllers.length,
      staff: branch._count?.staffProfiles ?? formattedStaff.length,
      courses: branch._count?.courses ?? branchSpecificCourses.length,
      offeredCourses: courses.length,
      exams: branchSpecificExams.length,
      allExams: exams.length,
      payments: branch._count?.payments ?? payments.length,
      subscriptions: branch._count?.subscriptions ?? subscriptions.length,
      posts: posts.length,
      omrTemplates: omrTemplates.length,
      auditLogs: auditLogs.length,
    },
  };
}

/**
 * Get current branch for logged in user (or fallback to primary branch for Super Admin)
 */
async function getCurrentBranch(user) {
  await ensureBranchCourseSchema(prisma);
  if (!user) return null;
  let branchId = user.branchId || user.staffProfile?.branchId || user.teacherProfile?.branchId || user.studentProfile?.branchId;
  if (!branchId && (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN')) {
    const firstBranch = await prisma.branch.findFirst({
      where: { status: 'ACTIVE' },
      orderBy: { id: 'asc' },
    });
    if (firstBranch) branchId = firstBranch.id;
  }
  if (!branchId) return null;
  return getBranchById(branchId, user);
}

/**
 * Update branch details (Profile, contact, branding, etc.)
 */
async function updateBranch(id, data, actor, req = null) {
  await ensureFullSchemaSync(prisma);
  const branchId = parseInt(id, 10);
  const existing = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!existing) {
    throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  }

  const isSuperAdmin = actor?.role === 'SUPER_ADMIN' || actor?.role === 'ADMIN';
  if (!isSuperAdmin) {
    const userBranchId = actor?.branchId || actor?.staffProfile?.branchId;
    if (userBranchId !== branchId) {
      throw createHttpError('Access denied. You can only modify your assigned branch.', 403, 'CROSS_BRANCH_DENIED');
    }
  }

  // Branch Admins can only edit permitted settings (including branch UPI, bank account, & instant discount %)
  let parsedDiscount;
  if (data.bundleDiscountPercent !== undefined && data.bundleDiscountPercent !== null && data.bundleDiscountPercent !== '') {
    parsedDiscount = parseDiscountPercent(data.bundleDiscountPercent, null);
    if (parsedDiscount === null) {
      throw createHttpError('Instant discount percentage must be between 0 and 100.', 400, 'VALIDATION_ERROR');
    }
  }

  const sharedPaymentUpdate = {
    ...(data.paymentUpiId !== undefined ? { paymentUpiId: data.paymentUpiId ? String(data.paymentUpiId).trim() : null } : {}),
    ...(data.paymentAccountName !== undefined ? { paymentAccountName: data.paymentAccountName ? String(data.paymentAccountName).trim() : null } : {}),
    ...(data.paymentBankName !== undefined ? { paymentBankName: data.paymentBankName ? String(data.paymentBankName).trim() : null } : {}),
    ...(data.paymentBankBranch !== undefined ? { paymentBankBranch: data.paymentBankBranch ? String(data.paymentBankBranch).trim() : null } : {}),
    ...(data.paymentAccountNumber !== undefined ? { paymentAccountNumber: data.paymentAccountNumber ? String(data.paymentAccountNumber).trim() : null } : {}),
    ...(data.paymentIfscCode !== undefined ? { paymentIfscCode: data.paymentIfscCode ? String(data.paymentIfscCode).trim().toUpperCase() : null } : {}),
    ...(data.paymentQrCodeUrl !== undefined ? { paymentQrCodeUrl: data.paymentQrCodeUrl ? String(data.paymentQrCodeUrl).trim() : null } : {}),
    ...(data.paymentDynamicQrEnabled !== undefined ? { paymentDynamicQrEnabled: Boolean(data.paymentDynamicQrEnabled) } : {}),
    ...(parsedDiscount !== undefined ? { bundleDiscountPercent: parsedDiscount } : {}),
  };

  let updateData = {};
  if (isSuperAdmin) {
    // Super Admin can edit all attributes anytime
    const normalizedType = data.branchType
      ? (['PHYSICAL', 'VIRTUAL'].includes(String(data.branchType).toUpperCase())
          ? String(data.branchType).toUpperCase()
          : undefined)
      : undefined;

    updateData = {
      ...(data.name ? { name: data.name.trim() } : {}),
      ...(normalizedType ? { branchType: normalizedType } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.alternatePhone !== undefined ? { alternatePhone: data.alternatePhone } : {}),
      ...(data.address !== undefined ? { address: data.address } : {}),
      ...(data.city !== undefined ? { city: data.city } : {}),
      ...(data.district !== undefined ? { district: data.district } : {}),
      ...(data.state !== undefined ? { state: data.state } : {}),
      ...(data.country !== undefined ? { country: data.country } : {}),
      ...(data.postalCode !== undefined ? { postalCode: data.postalCode } : {}),
      ...(data.logo !== undefined ? { logo: data.logo } : {}),
      ...(data.coverImage !== undefined ? { coverImage: data.coverImage } : {}),
      ...(data.openingDate !== undefined
        ? { openingDate: data.openingDate ? new Date(data.openingDate) : null }
        : {}),
      ...(data.workingHours !== undefined ? { workingHours: data.workingHours } : {}),
      ...(data.restrictGlobalCourses !== undefined ? { restrictGlobalCourses: Boolean(data.restrictGlobalCourses) } : {}),
      ...(data.allowGlobalCourseSelection !== undefined ? { allowGlobalCourseSelection: Boolean(data.allowGlobalCourseSelection) } : {}),
      ...sharedPaymentUpdate,
      ...(data.status && ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED'].includes(data.status)
        ? { status: data.status }
        : {}),
    };
  } else {
    // Permitted Branch Admin updates (including own UPI/account & bundle discount %)
    updateData = {
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.email !== undefined ? { email: data.email } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.alternatePhone !== undefined ? { alternatePhone: data.alternatePhone } : {}),
      ...(data.address !== undefined ? { address: data.address } : {}),
      ...(data.city !== undefined ? { city: data.city } : {}),
      ...(data.district !== undefined ? { district: data.district } : {}),
      ...(data.state !== undefined ? { state: data.state } : {}),
      ...(data.postalCode !== undefined ? { postalCode: data.postalCode } : {}),
      ...(data.logo !== undefined ? { logo: data.logo } : {}),
      ...(data.coverImage !== undefined ? { coverImage: data.coverImage } : {}),
      ...(data.workingHours !== undefined ? { workingHours: data.workingHours } : {}),
      ...sharedPaymentUpdate,
    };
  }

  const updated = await prisma.branch.update({
    where: { id: branchId },
    data: updateData,
  });

  await ensureBranchRegistrationId(updated);
  await invalidateNamespace('branches').catch(() => {});

  await recordAudit({
    actorId: actor?.id,
    actorName: actor?.name || actor?.email || 'Administrator',
    actorRole: actor?.role || 'BRANCH_ADMIN',
    branchId: updated.id,
    action: 'BRANCH_UPDATED',
    entityType: 'BRANCH',
    entityId: String(updated.id),
    beforeState: existing,
    afterState: updated,
    req,
  });

  return getBranchById(updated.id, actor);
}

/**
 * Super Admin: Activate, Deactivate, Suspend, or Archive branch
 */
async function updateBranchStatus(id, status, actor, req = null) {
  const branchId = parseInt(id, 10);
  const existing = await prisma.branch.findUnique({ where: { id: branchId } });
  if (!existing) {
    throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  }

  const validStatuses = ['ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED'];
  if (!validStatuses.includes(status)) {
    throw createHttpError(`Invalid branch status '${status}'. Must be one of: ${validStatuses.join(', ')}`, 400, 'VALIDATION_ERROR');
  }

  const updated = await prisma.branch.update({
    where: { id: branchId },
    data: { status },
  });

  let auditAction = 'BRANCH_UPDATED';
  if (status === 'ACTIVE') auditAction = 'BRANCH_ACTIVATED';
  if (status === 'SUSPENDED') auditAction = 'BRANCH_SUSPENDED';

  await recordAudit({
    actorId: actor?.id,
    actorName: actor?.name || actor?.email || 'Super Admin',
    actorRole: actor?.role || 'SUPER_ADMIN',
    branchId: updated.id,
    action: auditAction,
    entityType: 'BRANCH',
    entityId: String(updated.id),
    beforeState: { status: existing.status },
    afterState: { status: updated.status },
    req,
  });

  return updated;
}

/**
 * Super Admin: Assign or reassign Branch Admin
 */
async function assignBranchAdmin(branchId, userId, actor, req = null) {
  if (!actor || actor.role !== 'SUPER_ADMIN') {
    throw createHttpError(
      'Only Super Administrator can assign or reassign a Branch Administrator.',
      403,
      'FORBIDDEN_ROLE_ELEVATION'
    );
  }

  const bId = parseInt(branchId, 10);
  const uId = parseInt(userId, 10);
  if (!bId || isNaN(bId) || !uId || isNaN(uId)) {
    throw createHttpError('Valid branchId and userId are required.', 400, 'VALIDATION_ERROR');
  }

  const [branch, targetUser] = await Promise.all([
    prisma.branch.findUnique({ where: { id: bId } }),
    prisma.user.findUnique({
      where: { id: uId },
      include: { adminProfile: true, teacherProfile: true, staffProfile: true, studentProfile: true },
    }),
  ]);

  if (!branch) throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  if (!targetUser) throw createHttpError('User not found.', 404, 'USER_NOT_FOUND');

  // Strict Policy: Students can NEVER be assigned as Branch Administrator
  if (targetUser.role === 'STUDENT' || targetUser.studentProfile) {
    throw createHttpError(
      'Students cannot be assigned as Branch Administrator. Please assign a non-student user or create a Branch Administrator account yourself.',
      400,
      'STUDENT_ROLE_FORBIDDEN'
    );
  }

  if (targetUser.role === 'SUPER_ADMIN') {
    throw createHttpError(
      'Super Administrator account cannot be reassigned as a Branch Administrator.',
      400,
      'SUPER_ADMIN_PROTECTED'
    );
  }

  // Check if branch already had an admin
  const previousAdmins = await prisma.user.findMany({
    where: { branchId: bId, role: 'BRANCH_ADMIN' },
    include: { adminProfile: true, staffProfile: true },
  });

  const isReassignment = previousAdmins.some((a) => a.id !== uId);

  // Reassign any previous other Branch Admin cleanly to Branch Staff so the new admin is unambiguously primary
  for (const prevAdmin of previousAdmins) {
    if (prevAdmin.id !== uId) {
      await prisma.user.update({
        where: { id: prevAdmin.id },
        data: { role: 'BRANCH_STAFF', branchId: bId },
      });
      if (!prevAdmin.staffProfile) {
        await prisma.staffProfile.create({
          data: {
            userId: prevAdmin.id,
            fullName: prevAdmin.adminProfile?.fullName || prevAdmin.email.split('@')[0],
            mobile: prevAdmin.adminProfile?.mobile || null,
            designation: 'Former Branch Administrator',
            department: 'Administration',
            branchId: bId,
          },
        }).catch(() => {});
      }
    }
  }

  // Ensure AdminProfile exists so name and title are accessible
  if (!targetUser.adminProfile) {
    const displayName =
      targetUser.teacherProfile?.fullName ||
      targetUser.staffProfile?.fullName ||
      targetUser.email.split('@')[0];
    await prisma.adminProfile.create({
      data: {
        userId: uId,
        fullName: displayName,
        roleTitle: 'Branch Administrator',
      },
    }).catch(() => {});
  } else {
    await prisma.adminProfile.update({
      where: { userId: uId },
      data: { roleTitle: 'Branch Administrator' },
    }).catch(() => {});
  }

  // Assign user to this branch and set role
  const updatedUser = await prisma.user.update({
    where: { id: uId },
    data: {
      role: 'BRANCH_ADMIN',
      branchId: bId,
    },
    include: {
      adminProfile: true,
      branch: true,
    },
  });

  await recordAudit({
    actorId: actor?.id,
    actorName: actor?.name || actor?.email || 'Super Admin',
    actorRole: actor?.role || 'SUPER_ADMIN',
    branchId: bId,
    action: isReassignment ? 'BRANCH_ADMIN_REASSIGNED' : 'BRANCH_ADMIN_ASSIGNED',
    entityType: 'BRANCH',
    entityId: String(bId),
    beforeState: { previousAdmins: previousAdmins.map((a) => a.id) },
    afterState: { newAdminId: uId, branchId: bId, branchCode: branch.branchCode },
    req,
  });

  return {
    branch,
    branchAdmin: updatedUser,
  };
}

/**
 * Deep branch overview for `/super-admin/branches/[id]`
 */
async function getBranchOverview(branchId, user = null) {
  const bId = parseInt(branchId, 10);
  if (!bId || isNaN(bId)) {
    throw createHttpError('Invalid branch ID.', 400, 'VALIDATION_ERROR');
  }

  // Validate cross-branch authorization
  if (user && user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
    if (user.branchId !== bId) {
      throw createHttpError('Access denied. Resource belongs to another branch.', 403, 'CROSS_BRANCH_DENIED');
    }
  }

  const [
    branch,
    branchAdmins,
    staffMembers,
    teachers,
    examControllers,
    studentCounts,
    recentStudents,
    courses,
    exams,
    recentPayments,
    activeSubscriptions,
    recentPosts,
    recentAuditLogs,
    globalPaymentSettings,
  ] = await Promise.all([
    prisma.branch.findUnique({ where: { id: bId } }),
    prisma.user.findMany({
      where: { branchId: bId, role: 'BRANCH_ADMIN' },
      include: { adminProfile: true },
    }),
    prisma.user.findMany({
      where: { branchId: bId, role: 'BRANCH_STAFF' },
      include: { staffProfile: true },
    }),
    prisma.user.findMany({
      where: { branchId: bId, role: 'TEACHER' },
      include: { teacherProfile: true },
    }),
    prisma.user.findMany({
      where: { branchId: bId, role: 'EXAM_CONTROLLER' },
      include: { adminProfile: true },
    }),
    prisma.studentProfile.groupBy({
      by: ['approvalStatus'],
      where: { branchId: bId },
      _count: { id: true },
    }),
    prisma.studentProfile.findMany({
      where: { branchId: bId },
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { email: true, status: true } } },
    }),
    prisma.course.findMany({
      where: { branchId: bId },
      take: 10,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.exam.findMany({
      where: { branchId: bId },
      take: 10,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.payment.findMany({
      where: {
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
      take: 50,
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { fullName: true, studentId: true } },
        course: { select: { id: true, name: true, code: true } },
        plan: { select: { id: true, name: true, code: true } },
      },
    }),
    prisma.subscription.findMany({
      where: {
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
        status: 'ACTIVE',
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: { student: { select: { fullName: true, studentId: true } }, plan: true },
    }),
    prisma.post.findMany({
      where: { branchId: bId },
      take: 10,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.auditLog.findMany({
      where: { branchId: bId },
      take: 15,
      orderBy: { createdAt: 'desc' },
    }),
    getGlobalPaymentSettings(prisma),
  ]);

  if (!branch) {
    throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  }

  // Summarize students count
  let totalStudents = 0;
  let activeStudents = 0;
  let pendingStudents = 0;
  studentCounts.forEach((c) => {
    totalStudents += c._count.id;
    if (c.approvalStatus === 'ACTIVE') activeStudents += c._count.id;
    if (c.approvalStatus === 'PENDING') pendingStudents += c._count.id;
  });

  const resolvedPayment = resolveBranchPaymentCoordinates(branch, globalPaymentSettings);
  const totalRevenue = recentPayments
    .filter((p) => p.status === 'VERIFIED')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingRevenue = recentPayments
    .filter((p) => p.status === 'PENDING')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return {
    branch: {
      ...branch,
      bundleDiscountPercent: Number(branch.bundleDiscountPercent ?? 10),
      resolvedPayment,
    },
    resolvedPayment,
    totalRevenue,
    pendingRevenue,
    branchAdmin: branchAdmins[0] || null,
    branchAdmins,
    staff: staffMembers,
    teachers,
    examControllers,
    studentStats: {
      total: totalStudents,
      active: activeStudents,
      pending: pendingStudents,
    },
    recentStudents,
    courses,
    exams,
    recentPayments,
    activeSubscriptions,
    recentPosts,
    recentAuditLogs,
  };
}

/**
 * Metrics tailored for Branch Admin Dashboard (`/branch-admin/dashboard`)
 */
async function getBranchDashboardMetrics(branchId, user = null) {
  const bId = parseInt(branchId, 10);

  // Validate cross-branch authorization
  if (user && user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
    const userBranchId =
      user.branchId ||
      user.staffProfile?.branchId ||
      user.teacherProfile?.branchId ||
      user.adminProfile?.branchId ||
      null;
    if (userBranchId !== bId) {
      throw createHttpError('Access denied. Resource belongs to another branch.', 403, 'CROSS_BRANCH_DENIED');
    }
  }

  const branch = await prisma.branch.findUnique({
    where: { id: bId },
  });

  if (!branch) {
    throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  }

  const branchCourseScope = await buildBranchConductedCoursesWhere(prisma, bId);

  const now = new Date();
  try {
    await prisma.$transaction([
      prisma.exam.updateMany({
        where: {
          status: 'SCHEDULED',
          startAt: { lte: now },
          OR: [{ endAt: null }, { endAt: { gt: now } }],
        },
        data: { status: 'LIVE' },
      }),
      prisma.exam.updateMany({
        where: {
          status: { in: ['SCHEDULED', 'LIVE'] },
          endAt: { lte: now },
        },
        data: { status: 'ENDED' },
      }),
    ]);
  } catch (e) {}

  const [
    totalStudents,
    activeStudents,
    pendingStudents,
    teacherUserRows,
    teacherProfileRows,
    teacherAssignRows,
    controllerUserRows,
    controllerAssignRows,
    staffUserRows,
    staffProfileRows,
    totalCourses,
    activeExams,
    upcomingExams,
    completedExams,
    pendingPayments,
    verifiedPayments,
    activeSubscriptions,
    pendingRetakes,
    omrProcessing,
    recentPosts,
    notifications,
    recentResults,
    pendingStudentSamples,
    pendingPaymentSamples,
    pendingRetakeSamples,
    verifiedRevenueAgg,
    pendingRevenueAgg,
    branchPayments,
    globalPaymentSettings,
  ] = await Promise.all([
    prisma.studentProfile.count({ where: { branchId: bId } }),
    prisma.studentProfile.count({ where: { branchId: bId, approvalStatus: 'ACTIVE' } }),
    prisma.studentProfile.count({ where: { branchId: bId, approvalStatus: 'PENDING' } }),
    prisma.user.findMany({ where: { branchId: bId, role: 'TEACHER' }, select: { id: true } }),
    prisma.teacherProfile.findMany({ where: { branchId: bId }, select: { id: true, userId: true } }),
    prisma.teacherBranchAssignment.findMany({
      where: { branchId: bId },
      select: { teacherId: true, teacher: { select: { userId: true } } },
    }),
    prisma.user.findMany({ where: { branchId: bId, role: 'EXAM_CONTROLLER' }, select: { id: true } }),
    prisma.examControllerAssignment.findMany({
      where: { exam: { branchId: bId } },
      select: { controllerId: true },
    }),
    prisma.user.findMany({ where: { branchId: bId, role: 'BRANCH_STAFF' }, select: { id: true } }),
    prisma.staffProfile.findMany({ where: { branchId: bId }, select: { id: true, userId: true } }),
    prisma.course.count({
      where: {
        status: { not: 'ARCHIVED' },
        ...branchCourseScope.prismaWhere,
      },
    }),
    prisma.exam.count({
      where: {
        status: 'LIVE',
        OR: [
          { branchId: bId },
          ...(branchCourseScope.assignedGlobalCourseIds.length > 0 && branchCourseScope.isRestricted
            ? [{ scope: 'GLOBAL', courseId: { in: branchCourseScope.assignedGlobalCourseIds } }]
            : branchCourseScope.isRestricted
            ? []
            : [{ scope: 'GLOBAL' }]),
        ],
      },
    }),
    prisma.exam.count({
      where: {
        status: 'SCHEDULED',
        OR: [
          { branchId: bId },
          ...(branchCourseScope.assignedGlobalCourseIds.length > 0 && branchCourseScope.isRestricted
            ? [{ scope: 'GLOBAL', courseId: { in: branchCourseScope.assignedGlobalCourseIds } }]
            : branchCourseScope.isRestricted
            ? []
            : [{ scope: 'GLOBAL' }]),
        ],
      },
    }),
    prisma.exam.count({
      where: {
        status: { in: ['ENDED', 'PUBLISHED'] },
        OR: [
          { branchId: bId },
          ...(branchCourseScope.assignedGlobalCourseIds.length > 0 && branchCourseScope.isRestricted
            ? [{ scope: 'GLOBAL', courseId: { in: branchCourseScope.assignedGlobalCourseIds } }]
            : branchCourseScope.isRestricted
            ? []
            : [{ scope: 'GLOBAL' }]),
        ],
      },
    }),
    prisma.payment.count({
      where: {
        status: 'PENDING',
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
    }),
    prisma.payment.count({
      where: {
        status: 'VERIFIED',
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
    }),
    prisma.subscription.count({
      where: {
        status: 'ACTIVE',
        endDate: { gte: now },
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
    }),
    prisma.retakeRequest.count({
      where: {
        status: 'PENDING',
        student: { branchId: bId },
      },
    }),
    prisma.oMRScanUpload.count({
      where: {
        processingStatus: { in: ['QUEUED', 'PROCESSING', 'REVIEW_REQUIRED'] },
        omrSheet: {
          OR: [{ exam: { branchId: bId } }, { student: { branchId: bId } }],
        },
      },
    }),
    prisma.post.findMany({
      where: {
        OR: [{ scope: 'GLOBAL' }, { branchId: bId }],
      },
      take: 5,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.notification.findMany({
      where: user?.id
        ? { userId: user.id }
        : { branchId: bId },
      take: 5,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.result.findMany({
      where: { student: { branchId: bId } },
      take: 50,
      select: { percentage: true, resultStatus: true },
    }),
    prisma.studentProfile.findMany({
      where: { branchId: bId, approvalStatus: 'PENDING' },
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: { id: true, studentId: true, fullName: true, createdAt: true },
    }),
    prisma.payment.findMany({
      where: {
        status: 'PENDING',
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        paymentReference: true,
        amount: true,
        createdAt: true,
        student: { select: { fullName: true, studentId: true } },
      },
    }),
    prisma.retakeRequest.findMany({
      where: {
        status: 'PENDING',
        student: { branchId: bId },
      },
      take: 5,
      orderBy: { requestedAt: 'desc' },
      select: {
        id: true,
        reason: true,
        requestedAt: true,
        student: { select: { fullName: true, studentId: true } },
        exam: { select: { title: true, examCode: true } },
      },
    }),
    prisma.payment.aggregate({
      where: {
        status: 'VERIFIED',
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
      _sum: { amount: true },
    }),
    prisma.payment.aggregate({
      where: {
        status: 'PENDING',
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
      _sum: { amount: true },
    }),
    prisma.payment.findMany({
      where: {
        OR: [{ branchId: bId }, { student: { branchId: bId } }],
      },
      take: 25,
      orderBy: { createdAt: 'desc' },
      include: {
        student: { select: { id: true, fullName: true, studentId: true } },
        course: { select: { id: true, name: true, code: true } },
        plan: { select: { id: true, name: true, code: true } },
      },
    }),
    getGlobalPaymentSettings(prisma),
  ]);

  const teacherIdSet = new Set();
  teacherUserRows.forEach((u) => teacherIdSet.add(`u:${u.id}`));
  teacherProfileRows.forEach((t) => teacherIdSet.add(t.userId ? `u:${t.userId}` : `tp:${t.id}`));
  teacherAssignRows.forEach((ta) => teacherIdSet.add(ta.teacher?.userId ? `u:${ta.teacher.userId}` : `tp:${ta.teacherId}`));
  const totalTeachers = teacherIdSet.size;

  const controllerIdSet = new Set();
  controllerUserRows.forEach((c) => controllerIdSet.add(c.id));
  controllerAssignRows.forEach((ca) => { if (ca.controllerId) controllerIdSet.add(ca.controllerId); });
  const totalControllers = controllerIdSet.size;

  const staffIdSet = new Set();
  staffUserRows.forEach((u) => staffIdSet.add(`u:${u.id}`));
  staffProfileRows.forEach((sp) => staffIdSet.add(sp.userId ? `u:${sp.userId}` : `sp:${sp.id}`));
  const totalStaff = staffIdSet.size;

  // Compute performance summary
  let passCount = 0;
  let totalPct = 0;
  const evaluatedCount = recentResults.length;
  recentResults.forEach((r) => {
    if (r.resultStatus === 'PASSED') passCount++;
    totalPct += Number(r.percentage || 0);
  });

  const avgPercentage = evaluatedCount > 0 ? Number((totalPct / evaluatedCount).toFixed(1)) : 0;
  const passRate = evaluatedCount > 0 ? Math.round((passCount / evaluatedCount) * 100) : 0;

  const resolvedPayment = resolveBranchPaymentCoordinates(branch, globalPaymentSettings);
  const verifiedRevenue = Number(verifiedRevenueAgg?._sum?.amount || 0);
  const pendingRevenue = Number(pendingRevenueAgg?._sum?.amount || 0);

  return {
    branchName: branch.name,
    branch: {
      id: branch.id,
      name: branch.name,
      branchCode: branch.branchCode,
      status: branch.status,
      city: branch.city,
      district: branch.district,
      logo: branch.logo,
      paymentUpiId: branch.paymentUpiId || null,
      paymentAccountName: branch.paymentAccountName || null,
      paymentBankName: branch.paymentBankName || null,
      paymentBankBranch: branch.paymentBankBranch || null,
      paymentAccountNumber: branch.paymentAccountNumber || null,
      paymentIfscCode: branch.paymentIfscCode || null,
      bundleDiscountPercent: Number(branch.bundleDiscountPercent ?? 10),
      resolvedPayment,
    },
    resolvedPayment,
    metrics: {
      totalStudents,
      activeStudents,
      pendingStudents,
      teachers: totalTeachers,
      examControllers: totalControllers,
      staff: totalStaff,
      courses: totalCourses,
      activeExams,
      upcomingExams,
      completedExams,
      pendingPayments,
      verifiedPayments,
      verifiedRevenue,
      pendingRevenue,
      activeSubscriptions,
      pendingRetakes,
      omrProcessing,
      students: {
        total: totalStudents,
        active: activeStudents,
        pending: pendingStudents,
      },
      exams: {
        total: activeExams + upcomingExams + completedExams,
        active: activeExams,
        upcoming: upcomingExams,
        completed: completedExams,
      },
      payments: {
        pending: pendingPayments,
        verified: verifiedPayments,
        verifiedRevenue,
        pendingRevenue,
      },
      subscriptions: {
        active: activeSubscriptions,
        total: activeSubscriptions,
      },
      performanceSummary: {
        totalAttempts: evaluatedCount,
        avgScore: avgPercentage,
        passRate,
      },
      pendingItems: {
        students: pendingStudentSamples,
        payments: pendingPaymentSamples,
        retakes: pendingRetakeSamples,
      },
    },
    branchPayments,
    performance: {
      evaluatedAttempts: evaluatedCount,
      averagePercentage: avgPercentage,
      passRate,
    },
    pendingItems: {
      students: pendingStudentSamples,
      payments: pendingPaymentSamples,
      retakes: pendingRetakeSamples,
    },
    recentPosts,
    notifications,
    liveUpdatedAt: new Date().toISOString(),
  };
}

/**
 * Branch-scoped reports generation
 */
async function getBranchReports(branchId, reportType = 'student', filters = {}, user = null) {
  const isAllBranches =
    branchId === 'ALL' ||
    branchId === 'all' ||
    branchId === '0' ||
    !branchId ||
    isNaN(parseInt(branchId, 10));

  const bId = isAllBranches ? null : parseInt(branchId, 10);

  // Validate cross-branch authorization
  if (user && user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') {
    if (isAllBranches || user.branchId !== bId) {
      throw createHttpError('Access denied. Resource belongs to another branch.', 403, 'CROSS_BRANCH_DENIED');
    }
  }

  const rType = (reportType || 'student').toLowerCase();
  let records = [];

  // ========================================================
  // 1. INSTITUTE-WIDE CONSOLIDATED REPORT (ALL BRANCHES)
  // ========================================================
  if (isAllBranches) {
    const allBranches = await prisma.branch.findMany({
      where: { status: { not: 'ARCHIVED' } },
      include: {
        users: {
          where: { role: 'BRANCH_ADMIN' },
          select: { id: true, email: true, role: true, adminProfile: true },
        },
        _count: {
          select: {
            studentProfiles: true,
            teacherProfiles: true,
            staffProfiles: true,
            courses: true,
            exams: true,
            payments: true,
            subscriptions: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const activeBranchIds = allBranches.map((b) => b.id);

    if (rType === 'full' || rType === 'overview' || rType === 'dossier') {
      const previewTake = 250;
      const [
        studentByBranchStatus,
        courseEnrollmentGroups,
        primaryCourseGroups,
        resultByStatus,
        verifiedPayAgg,
        branchResultPassGroups,
        allStudents,
        allOfferedCourses,
        allTeachers,
        allControllers,
        allExams,
        allResults,
        allPayments,
      ] = await Promise.all([
        prisma.studentProfile.groupBy({
          by: ['branchId', 'approvalStatus'],
          where: {
            OR: [{ branchId: { in: activeBranchIds } }, { branchId: null }],
          },
          _count: { id: true },
        }),
        prisma.studentEnrollment.groupBy({
          by: ['courseId', 'status'],
          where: { status: 'ACTIVE' },
          _count: { id: true },
        }),
        prisma.studentProfile.groupBy({
          by: ['courseId', 'approvalStatus'],
          where: { courseId: { not: null } },
          _count: { id: true },
        }),
        prisma.result.groupBy({
          by: ['resultStatus'],
          _count: { id: true },
        }),
        prisma.payment.aggregate({
          where: { status: 'VERIFIED' },
          _sum: { amount: true },
          _count: { id: true },
        }),
        prisma.$queryRawUnsafe(`
          SELECT sp.branchId AS branchId, r.resultStatus AS resultStatus, COUNT(*) AS cnt
          FROM results r
          INNER JOIN student_profiles sp ON sp.id = r.studentId
          WHERE sp.branchId IS NOT NULL
          GROUP BY sp.branchId, r.resultStatus
        `),
        prisma.studentProfile.findMany({
          where: {
            OR: [
              { branchId: { in: activeBranchIds } },
              { branchId: null },
            ],
          },
          take: previewTake,
          include: {
            branch: { select: { id: true, name: true, branchCode: true } },
            user: { select: { email: true, status: true, lastLoginAt: true } },
            course: { select: { id: true, name: true, code: true, duration: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, status: true } },
            enrollments: {
              where: { status: 'ACTIVE' },
              include: { course: { select: { id: true, name: true, code: true, duration: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, status: true } } },
            },
            _count: { select: { examAttempts: true, results: true, subscriptions: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.course.findMany({
          where: { status: { not: 'ARCHIVED' } },
          include: {
            branch: { select: { name: true, branchCode: true } },
            _count: { select: { students: true, enrollments: true, modules: true, exams: true } },
          },
          orderBy: { name: 'asc' },
        }),
        prisma.teacherProfile.findMany({
          take: previewTake,
          where: {
            OR: [
              { branchId: { in: activeBranchIds } },
              { branchAssignments: { some: { branchId: { in: activeBranchIds } } } },
            ],
          },
          include: {
            branch: { select: { name: true, branchCode: true } },
            user: { select: { id: true, email: true, status: true } },
          },
        }),
        prisma.user.findMany({
          take: previewTake,
          where: {
            role: 'EXAM_CONTROLLER',
            OR: [
              { branchId: { in: activeBranchIds } },
              { branchId: null },
            ],
          },
          include: {
            branch: { select: { name: true, branchCode: true } },
            adminProfile: true,
          },
        }),
        prisma.exam.findMany({
          take: previewTake,
          where: { status: { not: 'ARCHIVED' } },
          include: {
            branch: { select: { name: true, branchCode: true } },
            _count: { select: { attempts: true, results: true, examQuestions: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.result.findMany({
          include: {
            student: {
              select: {
                fullName: true,
                studentId: true,
                branchId: true,
                branch: { select: { id: true, name: true, branchCode: true } },
              },
            },
            exam: { select: { title: true, examCode: true, totalMarks: true, passMarks: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: previewTake,
        }),
        prisma.payment.findMany({
          take: previewTake,
          orderBy: { createdAt: 'desc' },
          select: { amount: true, status: true, paymentMethod: true, createdAt: true },
        }),
      ]);

      // Build exact branch stats map via SQL groupBy results (O(B + G) instead of O(B * S))
      const branchStatsMap = new Map();
      let totalStudentsCount = 0;
      let activeStudentsCount = 0;
      let pendingStudentsCount = 0;
      for (const row of studentByBranchStatus) {
        const cnt = row._count?.id || 0;
        totalStudentsCount += cnt;
        if (row.approvalStatus === 'ACTIVE') activeStudentsCount += cnt;
        if (row.approvalStatus === 'PENDING') pendingStudentsCount += cnt;
        if (row.branchId) {
          if (!branchStatsMap.has(row.branchId)) {
            branchStatsMap.set(row.branchId, { total: 0, active: 0, pending: 0 });
          }
          const st = branchStatsMap.get(row.branchId);
          st.total += cnt;
          if (row.approvalStatus === 'ACTIVE') st.active += cnt;
          if (row.approvalStatus === 'PENDING') st.pending += cnt;
        }
      }

      const branchResMap = new Map();
      for (const rRow of branchResultPassGroups || []) {
        const bKey = Number(rRow.branchId);
        const cnt = Number(rRow.cnt || 0);
        if (!branchResMap.has(bKey)) branchResMap.set(bKey, { total: 0, passed: 0 });
        const bStats = branchResMap.get(bKey);
        bStats.total += cnt;
        if (rRow.resultStatus === 'PASSED') bStats.passed += cnt;
      }

      const courseMapById = new Map(allOfferedCourses.map((c) => [c.id, c]));
      const studentCourseAggMap = new Map();
      const ensureCourseEntry = (courseId) => {
        const c = courseMapById.get(courseId);
        if (!c) return null;
        if (!studentCourseAggMap.has(courseId)) {
          studentCourseAggMap.set(courseId, {
            id: c.id,
            name: c.name,
            code: c.code,
            duration: c.duration,
            price: Number(c.price || 0),
            originalPrice: c.originalPrice !== null && c.originalPrice !== undefined ? Number(c.originalPrice) : null,
            customPriceLabel: c.customPriceLabel || null,
            customPriceAmount: c.customPriceAmount !== null && c.customPriceAmount !== undefined ? Number(c.customPriceAmount) : null,
            showCustomPrice: Boolean(c.showCustomPrice),
            status: c.status,
            enrolledCount: 0,
            activeCount: 0,
            pendingCount: 0,
          });
        }
        return studentCourseAggMap.get(courseId);
      };
      for (const eg of courseEnrollmentGroups) {
        const entry = ensureCourseEntry(eg.courseId);
        if (entry) {
          const cnt = eg._count?.id || 0;
          entry.enrolledCount += cnt;
          entry.activeCount += cnt;
        }
      }
      for (const pg of primaryCourseGroups) {
        const entry = ensureCourseEntry(pg.courseId);
        if (entry && entry.enrolledCount === 0) {
          const cnt = pg._count?.id || 0;
          entry.enrolledCount += cnt;
          if (pg.approvalStatus === 'ACTIVE') entry.activeCount += cnt;
          else entry.pendingCount += cnt;
        }
      }
      const studentAllCourses = Array.from(studentCourseAggMap.values());

      let totalResults = 0;
      let passedResults = 0;
      for (const rg of resultByStatus) {
        const cnt = rg._count?.id || 0;
        totalResults += cnt;
        if (rg.resultStatus === 'PASSED') passedResults += cnt;
      }
      const failedResults = Math.max(0, totalResults - passedResults);
      const passPercentage = totalResults > 0 ? Number(((passedResults / totalResults) * 100).toFixed(1)) : 0;
      const totalRevenue = Number(verifiedPayAgg._sum?.amount || 0);
      const globalCoursesCount = allOfferedCourses.filter((c) => c.scope === 'GLOBAL').length;

      const branchComparison = allBranches.map((b) => {
        const st = branchStatsMap.get(b.id) || { total: 0, active: 0 };
        const brRes = branchResMap.get(b.id) || { total: 0, passed: 0 };
        const bPassRate = brRes.total > 0 ? Number(((brRes.passed / brRes.total) * 100).toFixed(1)) : 0;

        return {
          id: b.id,
          name: b.name,
          branchCode: b.branchCode,
          registrationId: b.registrationId,
          branchType: b.branchType || 'PHYSICAL',
          city: b.city,
          state: b.state,
          status: b.status,
          studentsCount: st.total,
          activeStudents: st.active,
          coursesCount: globalCoursesCount + (b._count?.courses || 0),
          branchSpecificCoursesCount: b._count?.courses || 0,
          examsCount: b._count?.exams || 0,
          passPercentage: bPassRate,
        };
      });

      const chartData = {
        branchDistribution: branchComparison.map((b) => ({
          name: b.name,
          code: b.branchCode,
          count: b.studentsCount,
          passRate: b.passPercentage,
        })),
        courseEnrollment: studentAllCourses.map((c) => ({
          name: c.name,
          code: c.code,
          count: c.enrolledCount,
        })),
        offeredVsEnrolled: {
          offeredCoursesCount: allOfferedCourses.length,
          studentEnrolledCoursesCount: studentAllCourses.length,
          totalBranchStudents: totalStudentsCount,
          activeBranchStudents: activeStudentsCount,
        },
        performanceDistribution: {
          passed: passedResults,
          failed: failedResults,
          passPercentage,
          totalEvaluated: totalResults,
        },
        studentStatus: {
          active: activeStudentsCount,
          pending: pendingStudentsCount,
          total: totalStudentsCount,
        },
      };

      return {
        branch: {
          id: 'ALL',
          name: 'All Institutional Branches (Consolidated)',
          branchCode: 'INSTITUTE-WIDE',
          status: 'ACTIVE',
          description: 'Consolidated institute-wide analytics across all operating institutional centers.',
          city: 'All Operating Centers',
          state: 'National Network',
        },
        branchId: 'ALL',
        isAllBranches: true,
        reportType: 'full',
        summary: {
          totalBranches: allBranches.length,
          totalStudents: totalStudentsCount,
          activeStudents: activeStudentsCount,
          pendingStudents: pendingStudentsCount,
          studentAllCoursesCount: studentAllCourses.length,
          offeredCoursesCount: allOfferedCourses.length,
          facultyCount: allTeachers.length + allControllers.length,
          examsCount: allExams.length,
          passPercentage,
          totalRevenue,
        },
        branches: branchComparison,
        students: allStudents,
        studentAllCourses,
        offeredCourses: allOfferedCourses,
        teachers: allTeachers,
        examControllers: allControllers,
        exams: allExams,
        results: allResults,
        payments: allPayments,
        chartData,
        count: totalStudentsCount,
        data: allStudents,
      };
    }

    // Granular category sub-tabs across all branches
    switch (rType) {
      case 'student':
      case 'students': {
        records = await prisma.studentProfile.findMany({
          take: 500,
          include: {
            branch: { select: { name: true, branchCode: true } },
            user: { select: { email: true, status: true, lastLoginAt: true } },
            course: { select: { name: true, code: true } },
            _count: { select: { examAttempts: true, subscriptions: true, results: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        break;
      }
      case 'teacher':
      case 'teachers': {
        const teacherUsers = await prisma.user.findMany({
          where: { branchId: { in: activeBranchIds }, role: 'TEACHER' },
          include: {
            branch: { select: { name: true, branchCode: true } },
            teacherProfile: true,
          },
          orderBy: { createdAt: 'desc' },
        });
        records = teacherUsers.map((u) => ({
          ...u,
          fullName: u.teacherProfile?.fullName || u.email.split('@')[0],
          designation: u.teacherProfile?.designation || 'Faculty',
          department: u.teacherProfile?.department || 'Academics',
          isPrimary: true,
          role: u.role,
          user: { id: u.id, email: u.email, status: u.status },
        }));
        break;
      }
      case 'exam':
      case 'exams': {
        records = await prisma.exam.findMany({
          where: { status: { not: 'ARCHIVED' } },
          include: {
            branch: { select: { name: true, branchCode: true } },
            _count: { select: { attempts: true, results: true, examQuestions: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        break;
      }
      case 'course':
      case 'courses': {
        records = await prisma.course.findMany({
          where: { status: { not: 'ARCHIVED' } },
          include: {
            branch: { select: { name: true, branchCode: true } },
            _count: { select: { students: true, modules: true, exams: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        break;
      }
      case 'payment':
      case 'payments': {
        records = await prisma.payment.findMany({
          take: 500,
          include: {
            student: { select: { fullName: true, studentId: true, branch: { select: { name: true } } } },
            plan: { select: { name: true, code: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        break;
      }
      case 'subscription':
      case 'subscriptions': {
        records = await prisma.subscription.findMany({
          take: 500,
          include: {
            student: { select: { fullName: true, studentId: true, branch: { select: { name: true } } } },
            plan: { select: { name: true, code: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
        break;
      }
      case 'performance': {
        records = await prisma.result.findMany({
          include: {
            student: { select: { fullName: true, studentId: true, branch: { select: { name: true } } } },
            exam: { select: { title: true, examCode: true, totalMarks: true, passMarks: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        });
        break;
      }
      case 'omr': {
        const [scans, templates] = await Promise.all([
          prisma.oMRScanUpload.findMany({
            include: {
              omrSheet: {
                include: {
                  exam: { select: { title: true, examCode: true } },
                  student: { select: { fullName: true, studentId: true } },
                  template: { select: { name: true, code: true, pageSize: true, questionsCount: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
          prisma.oMRTemplate.findMany({
            orderBy: { createdAt: 'desc' },
            take: 100,
          }),
        ]);
        records = scans.length > 0
          ? scans.map((s) => ({
              ...s,
              name: s.omrSheet?.template?.name || s.omrSheet?.sheetCode || `OMR Scan #${s.id}`,
              sheetType: `${s.omrSheet?.template?.pageSize || 'A4'} (${s.processingStatus})`,
              totalQuestions: s.omrSheet?.template?.questionsCount ?? 50,
              exam: s.omrSheet?.exam || null,
            }))
          : templates.map((t) => ({
              ...t,
              sheetType: t.pageSize || 'A4',
              totalQuestions: t.questionsCount,
              exam: null,
            }));
        break;
      }
      default:
        throw createHttpError(`Unsupported report type '${reportType}'.`, 400, 'VALIDATION_ERROR');
    }

    return {
      branch: {
        id: 'ALL',
        name: 'All Institutional Branches (Consolidated)',
        branchCode: 'INSTITUTE-WIDE',
        status: 'ACTIVE',
      },
      branchId: 'ALL',
      isAllBranches: true,
      reportType: rType,
      count: records.length,
      data: records,
    };
  }

  // ========================================================
  // 2. INDIVIDUAL BRANCH REPORT (SCOPED TO bId)
  // ========================================================
  const branch = await prisma.branch.findUnique({
    where: { id: bId },
    select: {
      id: true,
      name: true,
      branchCode: true,
      registrationId: true,
      branchType: true,
      status: true,
      slug: true,
      description: true,
      email: true,
      phone: true,
      alternatePhone: true,
      address: true,
      city: true,
      district: true,
      state: true,
      country: true,
      postalCode: true,
      openingDate: true,
      workingHours: true,
      createdAt: true,
      creator: {
        select: {
          id: true,
          email: true,
          role: true,
          adminProfile: { select: { fullName: true } },
        },
      },
      branchRequests: {
        where: { status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          trackingId: true,
          applicantName: true,
          email: true,
          mobile: true,
          branchOption: true,
          registrationId: true,
          processedByName: true,
          processedByEmail: true,
          processedAt: true,
        },
      },
    },
  });

  if (!branch) {
    return {
      branch: null,
      branchId: bId,
      notFound: true,
      message: 'The requested branch was not found or has been deleted.',
      reportType: rType,
      count: 0,
      data: [],
      summary: {
        totalStudents: 0,
        activeStudents: 0,
        pendingStudents: 0,
        studentAllCoursesCount: 0,
        offeredCoursesCount: 0,
        facultyCount: 0,
        examsCount: 0,
        passPercentage: 0,
        totalRevenue: 0,
      },
      students: [],
      studentAllCourses: [],
      offeredCourses: [],
      chartData: {
        courseEnrollment: [],
        offeredVsEnrolled: { offeredCoursesCount: 0, studentEnrolledCoursesCount: 0, totalBranchStudents: 0, activeBranchStudents: 0 },
        performanceDistribution: { passed: 0, failed: 0, passPercentage: 0, totalEvaluated: 0 },
        studentStatus: { active: 0, pending: 0, total: 0 },
      },
    };
  }

  switch (rType) {
    case 'full':
    case 'overview':
    case 'dossier': {
      const [
        fullBranch,
        branchStudents,
        offeredCourses,
        teachers,
        examControllers,
        branchExams,
        branchResults,
        payments,
      ] = await Promise.all([
        prisma.branch.findUnique({
          where: { id: bId },
          include: {
            users: {
              where: { role: 'BRANCH_ADMIN' },
              orderBy: { updatedAt: 'desc' },
              select: { id: true, email: true, role: true, adminProfile: true },
            },
            creator: {
              select: {
                id: true,
                email: true,
                role: true,
                adminProfile: { select: { fullName: true } },
              },
            },
            branchRequests: {
              where: { status: 'APPROVED' },
              orderBy: { createdAt: 'desc' },
              take: 1,
              select: {
                id: true,
                trackingId: true,
                applicantName: true,
                email: true,
                mobile: true,
                branchOption: true,
                registrationId: true,
                processedByName: true,
                processedByEmail: true,
                processedAt: true,
              },
            },
            _count: {
              select: {
                studentProfiles: true,
                teacherProfiles: true,
                staffProfiles: true,
                courses: true,
                exams: true,
                payments: true,
                subscriptions: true,
              },
            },
          },
        }),
        prisma.studentProfile.findMany({
          where: { branchId: bId },
          take: 500,
          include: {
            user: { select: { email: true, status: true, lastLoginAt: true } },
            course: { select: { id: true, name: true, code: true, duration: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, status: true } },
            enrollments: {
              where: { status: 'ACTIVE' },
              include: { course: { select: { id: true, name: true, code: true, duration: true, price: true, originalPrice: true, customPriceLabel: true, customPriceAmount: true, showCustomPrice: true, status: true } } },
            },
            _count: { select: { examAttempts: true, results: true, subscriptions: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.course.findMany({
          where: {
            status: { not: 'ARCHIVED' },
            OR: [{ branchId: bId }, { scope: 'GLOBAL' }],
          },
          include: {
            _count: { select: { students: true, modules: true, exams: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.teacherProfile.findMany({
          where: {
            OR: [
              { branchId: bId },
              { branchAssignments: { some: { branchId: bId } } },
            ],
          },
          include: {
            user: { select: { id: true, email: true, status: true } },
          },
        }),
        prisma.user.findMany({
          where: {
            role: 'EXAM_CONTROLLER',
            branchId: bId,
          },
          include: { adminProfile: true },
        }),
        prisma.exam.findMany({
          where: {
            status: { not: 'ARCHIVED' },
            OR: [{ branchId: bId }, { scope: 'GLOBAL' }],
          },
          include: {
            _count: { select: { attempts: true, results: true, examQuestions: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.result.findMany({
          where: { student: { branchId: bId } },
          include: {
            student: { select: { fullName: true, studentId: true } },
            exam: { select: { title: true, examCode: true, totalMarks: true, passMarks: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
        prisma.payment.findMany({
          where: {
            OR: [{ branchId: bId }, { student: { branchId: bId } }],
          },
          take: 500,
          include: {
            student: { select: { fullName: true, studentId: true } },
          },
          orderBy: { createdAt: 'desc' },
        }),
      ]);

      const resolvedRegId = (fullBranch?.registrationId || branch.registrationId) || (await ensureBranchRegistrationId(branch));
      if (fullBranch && !fullBranch.registrationId) fullBranch.registrationId = resolvedRegId;
      if (!branch.registrationId) branch.registrationId = resolvedRegId;

      const [singlePayAgg, branchStudentTotal, branchStudentActive, branchStudentPending] = await Promise.all([
        prisma.payment.aggregate({
          where: {
            status: 'VERIFIED',
            OR: [{ branchId: bId }, { student: { branchId: bId } }],
          },
          _sum: { amount: true },
        }),
        prisma.studentProfile.count({ where: { branchId: bId } }),
        prisma.studentProfile.count({ where: { branchId: bId, approvalStatus: 'ACTIVE' } }),
        prisma.studentProfile.count({ where: { branchId: bId, approvalStatus: 'PENDING' } }),
      ]);

      const studentAllCourses = aggregateStudentCourses(branchStudents);

      const activeStudentsCount = branchStudentActive;
      const pendingStudentsCount = branchStudentPending;
      const totalResults = branchResults.length;
      const passedResults = branchResults.filter((r) => r.resultStatus === 'PASSED').length;
      const failedResults = totalResults - passedResults;
      const passPercentage = totalResults > 0 ? Number(((passedResults / totalResults) * 100).toFixed(1)) : 0;
      const totalRevenue = Number(singlePayAgg._sum?.amount || 0);

      const chartData = {
        courseEnrollment: studentAllCourses.map((c) => ({
          name: c.name,
          code: c.code,
          count: c.enrolledCount,
        })),
        offeredVsEnrolled: {
          offeredCoursesCount: offeredCourses.length,
          studentEnrolledCoursesCount: studentAllCourses.length,
          totalBranchStudents: branchStudents.length,
          activeBranchStudents: activeStudentsCount,
        },
        performanceDistribution: {
          passed: passedResults,
          failed: failedResults,
          passPercentage,
          totalEvaluated: totalResults,
        },
        studentStatus: {
          active: activeStudentsCount,
          pending: pendingStudentsCount,
          total: branchStudents.length,
        },
      };

      return {
        branch: fullBranch || branch,
        branchId: bId,
        reportType: 'full',
        summary: {
          totalStudents: branchStudentTotal,
          activeStudents: activeStudentsCount,
          pendingStudents: pendingStudentsCount,
          studentAllCoursesCount: studentAllCourses.length,
          offeredCoursesCount: offeredCourses.length,
          facultyCount: teachers.length + examControllers.length,
          examsCount: branchExams.length,
          passPercentage,
          totalRevenue,
        },
        students: branchStudents,
        studentAllCourses,
        offeredCourses,
        teachers,
        examControllers,
        exams: branchExams,
        results: branchResults,
        payments,
        chartData,
      };
    }

    case 'student':
    case 'students': {
      records = await prisma.studentProfile.findMany({
        where: { branchId: bId },
        take: 500,
        include: {
          user: { select: { email: true, status: true, lastLoginAt: true } },
          course: { select: { name: true, code: true } },
          _count: { select: { examAttempts: true, subscriptions: true, results: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      break;
    }

    case 'teacher':
    case 'teachers': {
      const teacherUsers = await prisma.user.findMany({
        where: { branchId: bId, role: 'TEACHER' },
        include: {
          teacherProfile: true,
        },
        orderBy: { createdAt: 'desc' },
      });
      records = teacherUsers.map((u) => ({
        ...u,
        fullName: u.teacherProfile?.fullName || u.email.split('@')[0],
        designation: u.teacherProfile?.designation || 'Faculty',
        department: u.teacherProfile?.department || 'Academics',
        isPrimary: true,
        role: u.role,
        user: { id: u.id, email: u.email, status: u.status },
      }));
      break;
    }

    case 'exam':
    case 'exams': {
      records = await prisma.exam.findMany({
        where: {
          status: { not: 'ARCHIVED' },
          OR: [{ branchId: bId }, { scope: 'GLOBAL' }],
        },
        include: {
          _count: { select: { attempts: true, results: true, examQuestions: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      break;
    }

    case 'course':
    case 'courses': {
      records = await prisma.course.findMany({
        where: {
          status: { not: 'ARCHIVED' },
          OR: [{ branchId: bId }, { scope: 'GLOBAL' }],
        },
        include: {
          _count: { select: { students: true, modules: true, exams: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      break;
    }

    case 'payment':
    case 'payments': {
      records = await prisma.payment.findMany({
        where: {
          OR: [{ branchId: bId }, { student: { branchId: bId } }],
        },
        take: 500,
        include: {
          student: { select: { fullName: true, studentId: true } },
          plan: { select: { name: true, code: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      break;
    }

    case 'subscription':
    case 'subscriptions': {
      records = await prisma.subscription.findMany({
        where: {
          OR: [{ branchId: bId }, { student: { branchId: bId } }],
        },
        take: 500,
        include: {
          student: { select: { fullName: true, studentId: true } },
          plan: { select: { name: true, code: true } },
        },
        orderBy: { createdAt: 'desc' },
      });
      break;
    }

    case 'performance': {
      records = await prisma.result.findMany({
        where: { student: { branchId: bId } },
        include: {
          student: { select: { fullName: true, studentId: true } },
          exam: { select: { title: true, examCode: true, totalMarks: true, passMarks: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      break;
    }

    case 'omr': {
      const [scans, templates] = await Promise.all([
        prisma.oMRScanUpload.findMany({
          where: {
            omrSheet: {
              OR: [{ exam: { branchId: bId } }, { student: { branchId: bId } }],
            },
          },
          include: {
            omrSheet: {
              include: {
                exam: { select: { title: true, examCode: true } },
                student: { select: { fullName: true, studentId: true } },
                template: { select: { name: true, code: true, pageSize: true, questionsCount: true } },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        prisma.oMRTemplate.findMany({
          where: { branchId: bId },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
      ]);
      records = scans.length > 0
        ? scans.map((s) => ({
            ...s,
            name: s.omrSheet?.template?.name || s.omrSheet?.sheetCode || `OMR Scan #${s.id}`,
            sheetType: `${s.omrSheet?.template?.pageSize || 'A4'} (${s.processingStatus})`,
            totalQuestions: s.omrSheet?.template?.questionsCount ?? 50,
            exam: s.omrSheet?.exam || null,
          }))
        : templates.map((t) => ({
            ...t,
            sheetType: t.pageSize || 'A4',
            totalQuestions: t.questionsCount,
            exam: null,
          }));
      break;
    }

    default:
      throw createHttpError(`Unsupported report type '${reportType}'.`, 400, 'VALIDATION_ERROR');
  }

  return {
    branch,
    branchId: bId,
    reportType: rType,
    count: records.length,
    data: records,
  };
}

/**
 * Super Admin: Delete Branch (Supports Time Options)
 */
async function deleteBranch(id, options = {}, actor, req = null) {
  const branchId = parseInt(id, 10);
  const existing = await prisma.branch.findUnique({
    where: { id: branchId },
  });

  if (!existing) {
    throw createHttpError('Branch not found.', 404, 'BRANCH_NOT_FOUND');
  }

  const { timeOption = 'IMMEDIATE', scheduledAt = null, reason = 'Super Admin requested branch deletion' } = options;

  // If scheduled:
  if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
    await prisma.branch.update({
      where: { id: branchId },
      data: { status: 'ARCHIVED' },
    });

    await recordAudit({
      actorId: actor?.id,
      actorName: actor?.name || actor?.email || 'Super Admin',
      actorRole: actor?.role || 'SUPER_ADMIN',
      branchId: existing.id,
      action: 'BRANCH_DELETION_SCHEDULED',
      entityType: 'BRANCH',
      entityId: String(existing.id),
      beforeState: {
        name: existing.name,
        branchCode: existing.branchCode,
        status: existing.status,
        timeOption,
        scheduledAt,
        reason,
      },
      afterState: {
        status: 'ARCHIVED (SCHEDULED_FOR_DELETION)',
        scheduledAt,
        timeOption,
      },
      req,
    });

    return {
      id: branchId,
      name: existing.name,
      timeOption,
      scheduledAt,
      isScheduled: true,
      message: `Branch '${existing.name}' has been scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
    };
  }

  // Immediate deletion:
  // Clean up references in a transaction
  await prisma.$transaction(async (tx) => {
    // 1. Unbind users, profiles
    await tx.user.updateMany({ where: { branchId }, data: { branchId: null } });
    await tx.studentProfile.updateMany({ where: { branchId }, data: { branchId: null } });
    await tx.teacherProfile.updateMany({ where: { branchId }, data: { branchId: null } });
    await tx.staffProfile.deleteMany({ where: { branchId } });
    await tx.teacherBranchAssignment.deleteMany({ where: { branchId } });

    // 2. Unbind academic / content
    await tx.course.updateMany({ where: { branchId }, data: { branchId: null, scope: 'GLOBAL' } });
    await tx.exam.updateMany({ where: { branchId }, data: { branchId: null, scope: 'GLOBAL' } });
    await tx.oMRTemplate.updateMany({ where: { branchId }, data: { branchId: null } });
    await tx.payment.updateMany({ where: { branchId }, data: { branchId: null } });
    await tx.subscription.updateMany({ where: { branchId }, data: { branchId: null } });
    await tx.post.deleteMany({ where: { branchId } });
    await tx.notification.deleteMany({ where: { branchId } });
    await tx.auditLog.updateMany({ where: { branchId }, data: { branchId: null } });
    await tx.branchRequest.updateMany({ where: { branchId }, data: { branchId: null } });

    // 3. Delete branch
    await tx.branch.delete({ where: { id: branchId } });
  });

  await recordAudit({
    actorId: actor?.id,
    actorName: actor?.name || actor?.email || 'Super Admin',
    actorRole: actor?.role || 'SUPER_ADMIN',
    action: 'BRANCH_DELETED',
    entityType: 'BRANCH',
    entityId: String(branchId),
    beforeState: {
      id: existing.id,
      name: existing.name,
      branchCode: existing.branchCode,
      timeOption: 'IMMEDIATE',
      deletedAt: new Date().toISOString(),
      reason,
    },
    req,
  });

  return {
    id: branchId,
    name: existing.name,
    timeOption: 'IMMEDIATE',
    deletedAt: new Date().toISOString(),
    message: `Branch '${existing.name}' (${existing.branchCode}) has been permanently deleted.`,
  };
}

module.exports = {
  listBranches,
  getPublicBranches,
  createBranch,
  getBranchById,
  getCurrentBranch,
  updateBranch,
  updateBranchStatus,
  assignBranchAdmin,
  getBranchOverview,
  getBranchDashboardMetrics,
  getBranchReports,
  deleteBranch,
};
