// ============================================================
// LSC ExamHub - User Management & RBAC Workflow Controller
// Super Admin Direct Create/Delete + Admin Creation Requests
// ============================================================

const bcrypt = require('bcryptjs');
const prisma = require('../../config/database');
const { generateStudentId, generatePaymentReference, generateTempSubscriptionId } = require('../../utils/idGenerator');
const { recordAudit } = require('../../services/auditService');
const { ensureCompressedDocument, deleteUploadedFileIfLocal } = require('../../utils/imageCompressor');
const { createOrQueueSubscription } = require('../subscriptions/subscription.service');
const { invalidateNamespace } = require('../../utils/cacheService');

/**
 * Get paginated & filtered list of all users
 * Accessible by SUPER_ADMIN and ADMIN
 */
async function getAllUsers(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit || '20', 10) || 20));
    const search = req.query.search ? req.query.search.trim() : '';
    const role = req.query.role || undefined;
    const excludeRoles = req.query.excludeRole
      ? String(req.query.excludeRole).split(',').map((r) => r.trim().toUpperCase()).filter(Boolean)
      : [];
    const status = req.query.status || undefined;

    const skip = (page - 1) * limit;

    const buildBranchMatchClause = (bId) => ({
      OR: [
        { branchId: bId },
        { studentProfile: { branchId: bId } },
        { teacherProfile: { branchId: bId } },
        { teacherProfile: { branchAssignments: { some: { branchId: bId } } } },
        { staffProfile: { branchId: bId } },
      ],
    });

    // Branch scoping: Super Admin / Admin can view all or filter by branch; Branch Admin is strictly scoped to assigned branch
    let branchFilter = {};
    if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN') {
      if (req.query.branchId === 'GLOBAL') {
        branchFilter = {
          branchId: null,
          studentProfile: null,
          teacherProfile: null,
          staffProfile: null,
        };
      } else if (req.query.branchId && !isNaN(parseInt(req.query.branchId, 10))) {
        branchFilter = buildBranchMatchClause(parseInt(req.query.branchId, 10));
      }
    } else {
      const userBranchId = req.user.branchId || req.user.staffProfile?.branchId || req.user.adminProfile?.branchId;
      if (!userBranchId) {
        branchFilter = { id: -1 };
      } else {
        branchFilter = {
          AND: [
            buildBranchMatchClause(userBranchId),
            { role: { notIn: ['SUPER_ADMIN', 'ADMIN'] } },
          ],
        };
      }
    }

    const searchClause = search
      ? {
          OR: [
            { email: { contains: search } },
            { studentProfile: { fullName: { contains: search } } },
            { studentProfile: { studentId: { contains: search } } },
            { studentProfile: { mobile: { contains: search } } },
            { teacherProfile: { fullName: { contains: search } } },
            { adminProfile: { fullName: { contains: search } } },
            { staffProfile: { fullName: { contains: search } } },
          ],
        }
      : {};

    const where = {
      ...branchFilter,
      ...(role
        ? { role }
        : excludeRoles.length > 0
        ? {
            role: { notIn: excludeRoles },
            ...(excludeRoles.includes('STUDENT') ? { studentProfile: null } : {}),
          }
        : {}),
      ...(status ? { status } : {}),
      ...searchClause,
    };

    const countWhere = {
      ...branchFilter,
      ...(status ? { status } : {}),
      ...searchClause,
    };

    const [total, users, roleCountGroups] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          role: true,
          status: true,
          branchId: true,
          branch: {
            select: { id: true, name: true, branchCode: true },
          },
          lastLoginAt: true,
          createdAt: true,
          updatedAt: true,
          studentProfile: {
            select: {
              id: true,
              studentId: true,
              fullName: true,
              mobile: true,
              approvalStatus: true,
              classLevel: true,
              branchId: true,
              branch: { select: { id: true, name: true, branchCode: true } },
              course: { select: { id: true, name: true, code: true } },
              batch: { select: { id: true, name: true, code: true } },
            },
          },
          teacherProfile: {
            select: {
              id: true,
              fullName: true,
              mobile: true,
              designation: true,
              department: true,
              branchId: true,
              branch: { select: { id: true, name: true, branchCode: true } },
            },
          },
          adminProfile: {
            select: {
              id: true,
              fullName: true,
              mobile: true,
              roleTitle: true,
            },
          },
          staffProfile: {
            select: {
              id: true,
              fullName: true,
              mobile: true,
              designation: true,
              department: true,
              branchId: true,
              branch: { select: { id: true, name: true, branchCode: true } },
              permissionsJson: true,
            },
          },
        },
      }),
      prisma.user.groupBy({
        by: ['role'],
        where: countWhere,
        _count: { id: true },
      }),
    ]);

    const countsByRole = {};
    roleCountGroups.forEach((g) => {
      countsByRole[g.role] = g._count.id;
    });
    const summaryCounts = {
      total: Object.values(countsByRole).reduce((a, b) => a + b, 0),
      admins: (countsByRole.SUPER_ADMIN || 0) + (countsByRole.ADMIN || 0) + (countsByRole.BRANCH_ADMIN || 0),
      faculty: (countsByRole.TEACHER || 0) + (countsByRole.EXAM_CONTROLLER || 0) + (countsByRole.BRANCH_STAFF || 0),
      students: countsByRole.STUDENT || 0,
    };

    // Format display names and contact info
    const formatted = users.map((u) => {
      const isBranchOrAdmin = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(u.role);
      const profile = isBranchOrAdmin
        ? (u.adminProfile || u.staffProfile || u.teacherProfile || u.studentProfile || {})
        : (u.studentProfile || u.teacherProfile || u.adminProfile || u.staffProfile || {});
      const resolvedBranch =
        u.branch ||
        u.studentProfile?.branch ||
        u.teacherProfile?.branch ||
        u.staffProfile?.branch ||
        null;
      const resolvedBranchId =
        u.branchId ||
        u.studentProfile?.branchId ||
        u.teacherProfile?.branchId ||
        u.staffProfile?.branchId ||
        null;
      return {
        id: u.id,
        email: u.email,
        role: u.role,
        status: u.status,
        branchId: resolvedBranchId,
        branch: resolvedBranch,
        name: profile.fullName || u.email.split('@')[0],
        mobile: profile.mobile || null,
        studentId: isBranchOrAdmin ? null : (u.studentProfile?.studentId || null),
        classLevel: isBranchOrAdmin ? null : (u.studentProfile?.classLevel || null),
        courseName: isBranchOrAdmin ? null : (u.studentProfile?.course?.name || null),
        batchName: isBranchOrAdmin ? null : (u.studentProfile?.batch?.name || null),
        designation: isBranchOrAdmin ? (u.adminProfile?.roleTitle || (u.role === 'BRANCH_ADMIN' ? 'Branch Administrator' : u.role.replace('_', ' '))) : (u.teacherProfile?.designation || u.adminProfile?.roleTitle || u.staffProfile?.designation || null),
        department: u.teacherProfile?.department || u.staffProfile?.department || null,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      };
    });

    const paginationPayload = {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };

    return res.status(200).json({
      success: true,
      data: formatted,
      counts: summaryCounts,
      meta: paginationPayload,
      pagination: paginationPayload,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Super Admin directly creates any user (Student, Teacher, Admin, Super Admin, Exam Controller)
 */
async function createUser(req, res, next) {
  try {
    const {
      fullName,
      fatherName,
      motherName,
      dateOfBirth,
      gender,
      address,
      aadhaarNo,
      securityQuestion,
      securityAnswer,
      email,
      password,
      role = 'STUDENT',
      mobile,
      designation,
      department,
      courseId,
      batchId,
      classLevel,
      status = 'ACTIVE',
      branchId,
      permissions,
      // Admission / Course & Subscription Assignment + Free/Pay options
      enrollmentType = 'FULL_ADMISSION_WITH_EXAMS',
      planId,
      courseBillingType = 'PAY',
      planBillingType = 'PAY',
      paymentMethod = 'CASH',
      paymentStatus = 'VERIFIED',
      transactionId,
    } = req.body;

    if (!fullName || !email || !password) {
      return res.status(400).json({
        success: false,
        message: 'Full name, email, and password are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password must be at least 6 characters long.',
        code: 'VALIDATION_ERROR',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';

    if (req.user.role === 'ADMIN' && role === 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Administrators cannot create a Super Administrator account.',
        code: 'FORBIDDEN_ROLE_CREATION',
      });
    }

    if (req.user.role !== 'SUPER_ADMIN' && role === 'BRANCH_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Only Super Administrator can create or assign Branch Administrator accounts.',
        code: 'FORBIDDEN_ROLE_CREATION',
      });
    }

    // Branch Admin safety restrictions: can only create EXAM_CONTROLLER, TEACHER, BRANCH_STAFF, STUDENT
    if (!isSuperAdmin) {
      if (req.user.role === 'BRANCH_ADMIN') {
        const allowedBranchAdminRoles = ['EXAM_CONTROLLER', 'TEACHER', 'BRANCH_STAFF', 'STUDENT'];
        if (!allowedBranchAdminRoles.includes(role)) {
          return res.status(403).json({
            success: false,
            message: 'Branch Admins can only create Exam Controller, Teacher, Branch Staff, and Student accounts.',
            code: 'FORBIDDEN_ROLE_CREATION',
          });
        }
      } else if (['SUPER_ADMIN', 'ADMIN'].includes(role)) {
        return res.status(403).json({
          success: false,
          message: `Unauthorized to create '${role}' accounts.`,
          code: 'FORBIDDEN_ROLE_CREATION',
        });
      }
    }

    // Determine target branch
    let targetBranchId = null;
    if (isSuperAdmin) {
      targetBranchId = branchId ? parseInt(branchId, 10) : null;
    } else {
      targetBranchId = req.user.branchId;
      if (!targetBranchId) {
        return res.status(400).json({
          success: false,
          message: 'Branch assignment is required to create a branch user.',
          code: 'NO_BRANCH_ASSIGNMENT',
        });
      }
    }

    // Role-branch constraint: Student, Teacher, Exam Controller, Branch Staff, and Branch Administrator MUST have a branch
    const BRANCH_REQUIRED_ROLES = ['STUDENT', 'TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF', 'BRANCH_ADMIN'];
    if (BRANCH_REQUIRED_ROLES.includes(role)) {
      if (!targetBranchId || isNaN(targetBranchId)) {
        return res.status(400).json({
          success: false,
          message: `Branch assignment is required for ${role.replace('_', ' ').toLowerCase()}s. Global (No Branch) cannot be assigned to this role.`,
          code: 'BRANCH_REQUIRED',
        });
      }
      const branchExists = await prisma.branch.findUnique({ where: { id: targetBranchId } });
      if (!branchExists) {
        return res.status(400).json({
          success: false,
          message: 'The selected branch does not exist.',
          code: 'BRANCH_NOT_FOUND',
        });
      }
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check email uniqueness
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `A user with email '${cleanEmail}' already exists.`,
        code: 'EMAIL_ALREADY_EXISTS',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    let newUser;
    let studentMeta = {
      tempSubscriptionId: null,
      paymentReference: null,
      amount: 0,
      enrollmentType: null,
      courseName: null,
      planName: null,
      courseBillingType: null,
      planBillingType: null,
    };

    if (role === 'STUDENT') {
      // Validate mobile if provided
      const cleanMobile = mobile ? mobile.toString().trim().replace(/\D/g, '') : '';
      if (mobile && !/^\d{10}$/.test(cleanMobile)) {
        return res.status(400).json({
          success: false,
          message: 'Mobile number must be exactly 10 digits.',
          code: 'INVALID_MOBILE',
        });
      }

      // Validate Aadhaar & check branch-scoped uniqueness if provided
      let cleanAadhaar = null;
      if (aadhaarNo && aadhaarNo.toString().trim()) {
        cleanAadhaar = aadhaarNo.toString().trim().replace(/\D/g, '');
        if (!/^\d{12}$/.test(cleanAadhaar)) {
          return res.status(400).json({
            success: false,
            message: 'Aadhaar number must be exactly 12 digits.',
            code: 'INVALID_AADHAAR',
          });
        }
        if (targetBranchId) {
          const existingStudentAtBranch = await prisma.studentProfile.findFirst({
            where: { aadhaarNo: cleanAadhaar, branchId: targetBranchId },
            include: { branch: true },
          });
          if (existingStudentAtBranch) {
            return res.status(409).json({
              success: false,
              message: `A student with Aadhaar number ${cleanAadhaar} is already registered at ${existingStudentAtBranch.branch?.name || 'this branch'}.`,
              code: 'DUPLICATE_BRANCH_AADHAAR',
            });
          }
        }
      }

      // Validate optional course, batch, and subscription plan
      const parsedCourseId = courseId ? parseInt(courseId, 10) : null;
      const parsedBatchId = batchId ? parseInt(batchId, 10) : null;
      const parsedPlanId = planId ? parseInt(planId, 10) : null;

      let courseObj = null;
      if (parsedCourseId && !isNaN(parsedCourseId)) {
        courseObj = await prisma.course.findUnique({ where: { id: parsedCourseId } });
      }
      let batchObj = null;
      if (parsedBatchId && !isNaN(parsedBatchId)) {
        batchObj = await prisma.batch.findUnique({ where: { id: parsedBatchId } });
      }
      let selectedPlan = null;
      if (parsedPlanId && !isNaN(parsedPlanId)) {
        selectedPlan = await prisma.subscriptionPlan.findUnique({ where: { id: parsedPlanId } });
      }

      const wantsCourse = (enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' || enrollmentType === 'COURSE_ONLY') && !!courseObj;
      const wantsPlan = (enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' || enrollmentType === 'EXAM_ONLY') && !!selectedPlan;
      const isCourseFree = courseBillingType === 'FREE';
      const isPlanFree = planBillingType === 'FREE';

      const courseFee = wantsCourse && !isCourseFree ? (parseFloat(courseObj.price) || 0) : 0;
      const planFee = wantsPlan && !isPlanFree ? (parseFloat(selectedPlan.price) || 0) : 0;
      const subtotal = courseFee + planFee;
      const discount = (wantsCourse && wantsPlan && !isCourseFree && !isPlanFree) ? Math.round(subtotal * 0.1) : 0;
      const finalPayable = Math.max(0, subtotal - discount);

      const securityAnswerHash = securityAnswer && securityAnswer.trim()
        ? await bcrypt.hash(securityAnswer.trim().toLowerCase(), salt)
        : passwordHash;

      const studentId = await generateStudentId();
      const resolvedPaymentRef = (wantsCourse || wantsPlan) ? await generatePaymentReference() : null;
      const resolvedPaymentStatus = finalPayable === 0 ? 'VERIFIED' : (paymentStatus === 'PENDING' ? 'PENDING' : 'VERIFIED');
      const resolvedPaymentMethod = finalPayable === 0 ? 'FREE_GRANT' : ((paymentMethod && paymentMethod.trim()) || 'CASH');

      const documentFileObj = req.files?.documentFile?.[0] || (req.file?.fieldname === 'documentFile' ? req.file : null);
      const profileImageObj = req.files?.profileImage?.[0] || null;
      const paymentProofObj = req.files?.paymentProof?.[0] || null;

      let documentFilePath = null;
      let profileImagePath = null;
      let proofFilePath = null;

      if (documentFileObj) {
        const compressedDoc = await ensureCompressedDocument(documentFileObj, '/uploads/student-documents');
        documentFilePath = compressedDoc?.urlPath || null;
      }
      if (profileImageObj) {
        const compressedPhoto = await ensureCompressedDocument(profileImageObj, '/uploads/profiles');
        profileImagePath = compressedPhoto?.urlPath || null;
      }
      if (paymentProofObj) {
        const compressedProof = await ensureCompressedDocument(paymentProofObj, '/uploads/payment-proofs');
        proofFilePath = compressedProof?.urlPath || null;
      }

      const txResult = await prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email: cleanEmail,
            passwordHash,
            role: 'STUDENT',
            status,
            branchId: targetBranchId,
            studentProfile: {
              create: {
                studentId,
                fullName: fullName.trim(),
                fatherName: fatherName ? fatherName.trim() : null,
                motherName: motherName ? motherName.trim() : null,
                mobile: cleanMobile || '',
                dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
                gender: gender || null,
                address: address ? address.trim() : null,
                aadhaarNo: cleanAadhaar,
                profileImage: profileImagePath,
                documentFile: documentFilePath,
                classLevel: classLevel ? classLevel.trim() : null,
                approvalStatus: status,
                approvedBy: req.user.id,
                approvedAt: new Date(),
                branchId: targetBranchId,
                courseId: wantsCourse ? courseObj.id : null,
                batchId: wantsCourse && batchObj ? batchObj.id : null,
                securityQuestion: securityQuestion || 'Account created by administration',
                securityAnswerHash,
              },
            },
          },
          include: { studentProfile: true },
        });

        // 1. Enroll student in selected course
        if (wantsCourse) {
          await tx.studentEnrollment.upsert({
            where: {
              studentId_courseId: {
                studentId: user.studentProfile.id,
                courseId: courseObj.id,
              },
            },
            update: {
              batchId: batchObj ? batchObj.id : null,
              status: 'ACTIVE',
            },
            create: {
              studentId: user.studentProfile.id,
              courseId: courseObj.id,
              batchId: batchObj ? batchObj.id : null,
              status: 'ACTIVE',
            },
          });
        }

        // 2. Record payment & grant free or paid access for course / subscription plan
        let createdPayment = null;
        let createdTempSubId = null;

        if (wantsCourse || wantsPlan) {
          const noteParts = [`Admin Direct Provisioning (${req.user.role})`];
          if (wantsCourse) noteParts.push(`Course '${courseObj.name}': ${isCourseFree ? 'FREE (Complimentary)' : `PAID (₹${courseFee})`}`);
          if (wantsPlan) noteParts.push(`Plan '${selectedPlan.name}': ${isPlanFree ? 'FREE (Complimentary)' : `PAID (₹${planFee})`}`);
          if (discount > 0) noteParts.push(`10% Full Admission Discount: -₹${discount}`);

          createdPayment = await tx.payment.create({
            data: {
              paymentReference: resolvedPaymentRef,
              studentId: user.studentProfile.id,
              branchId: targetBranchId,
              planId: wantsPlan ? selectedPlan.id : null,
              amount: finalPayable,
              paymentMethod: resolvedPaymentMethod,
              transactionId: transactionId ? transactionId.trim() : null,
              paymentDate: new Date(),
              proofFile: proofFilePath,
              status: resolvedPaymentStatus,
              verifiedBy: resolvedPaymentStatus === 'VERIFIED' ? req.user.id : null,
              verifiedAt: resolvedPaymentStatus === 'VERIFIED' ? new Date() : null,
              internalNotes: noteParts.join(' | '),
            },
          });
        }

        // 3. Create Subscription if plan was included
        if (wantsPlan && selectedPlan) {
          const subStatus = resolvedPaymentStatus === 'VERIFIED' ? 'ACTIVE' : 'PENDING';
          if (subStatus === 'ACTIVE') {
            await createOrQueueSubscription(tx, {
              studentId: user.studentProfile.id,
              branchId: targetBranchId,
              planId: selectedPlan.id,
              durationDays: selectedPlan.durationDays,
              paymentId: createdPayment ? createdPayment.id : null,
              activatedBy: req.user.id,
            });
          } else {
            const startDate = new Date();
            const endDate = new Date();
            endDate.setDate(startDate.getDate() + selectedPlan.durationDays);

            const subscription = await tx.subscription.create({
              data: {
                studentId: user.studentProfile.id,
                branchId: targetBranchId,
                planId: selectedPlan.id,
                startDate,
                endDate,
                status: 'PENDING',
                paymentId: createdPayment ? createdPayment.id : null,
                activatedBy: null,
                activatedAt: null,
              },
            });

            createdTempSubId = await generateTempSubscriptionId(subscription.id);
          }
        }

        // 4. Notify student of provisioning
        await tx.notification.create({
          data: {
            userId: user.id,
            branchId: targetBranchId,
            title: 'Student Admission Provisioned',
            message: `Welcome to Learn Study Center! Your Student ID is ${studentId}.${wantsCourse ? ` Enrolled in ${courseObj.name} (${isCourseFree ? 'Free' : 'Paid'}).` : ''}${wantsPlan ? ` Subscription Plan: ${selectedPlan.name} (${isPlanFree ? 'Free' : 'Paid'}).` : ''}`,
            type: 'SUCCESS',
            link: '/student/dashboard',
          },
        });

        return { user, createdTempSubId };
      });

      newUser = txResult.user;
      studentMeta = {
        tempSubscriptionId: txResult.createdTempSubId,
        paymentReference: resolvedPaymentRef,
        amount: finalPayable,
        enrollmentType,
        courseName: wantsCourse ? courseObj.name : null,
        planName: wantsPlan ? selectedPlan.name : null,
        courseBillingType: wantsCourse ? (isCourseFree ? 'FREE' : 'PAY') : null,
        planBillingType: wantsPlan ? (isPlanFree ? 'FREE' : 'PAY') : null,
      };
    } else if (role === 'TEACHER') {
      newUser = await prisma.user.create({
        data: {
          email: cleanEmail,
          passwordHash,
          role: 'TEACHER',
          status,
          branchId: targetBranchId,
          teacherProfile: {
            create: {
              fullName: fullName.trim(),
              mobile: mobile ? mobile.trim() : null,
              designation: designation ? designation.trim() : 'Faculty',
              department: department ? department.trim() : 'Academic Department',
              branchId: targetBranchId,
            },
          },
        },
        include: { teacherProfile: true },
      });

      // Prepare multi-branch teacher assignment if branch is known
      if (targetBranchId && newUser.teacherProfile) {
        await prisma.teacherBranchAssignment.create({
          data: {
            teacherId: newUser.teacherProfile.id,
            branchId: targetBranchId,
            isPrimary: true,
          },
        });
      }
    } else if (role === 'BRANCH_STAFF') {
      newUser = await prisma.user.create({
        data: {
          email: cleanEmail,
          passwordHash,
          role: 'BRANCH_STAFF',
          status,
          branchId: targetBranchId,
          staffProfile: {
            create: {
              fullName: fullName.trim(),
              mobile: mobile ? mobile.trim() : null,
              department: department ? department.trim() : 'Operations',
              designation: designation ? designation.trim() : 'Branch Staff',
              branchId: targetBranchId,
              permissionsJson: JSON.stringify(permissions || ['branch.view', 'branch.student.view', 'branch.student.create', 'branch.post.view', 'branch.post.create']),
            },
          },
        },
        include: { staffProfile: true },
      });
    } else {
      // ADMIN, SUPER_ADMIN, BRANCH_ADMIN, EXAM_CONTROLLER
      newUser = await prisma.user.create({
        data: {
          email: cleanEmail,
          passwordHash,
          role,
          status,
          branchId: targetBranchId,
          adminProfile: {
            create: {
              fullName: fullName.trim(),
              mobile: mobile ? mobile.trim() : null,
              roleTitle: designation || (role === 'BRANCH_ADMIN' ? 'Branch Administrator' : role.replace('_', ' ')),
            },
          },
        },
        include: { adminProfile: true },
      });
    }

    // Determine audit action
    let auditAction = 'USER_CREATED';
    if (role === 'STUDENT' && targetBranchId) auditAction = 'ADMIN_STUDENT_PROVISIONED';
    else if (role === 'TEACHER' && targetBranchId) auditAction = 'BRANCH_TEACHER_ASSIGNED';
    else if (role === 'EXAM_CONTROLLER' && targetBranchId) auditAction = 'BRANCH_EXAM_CONTROLLER_ASSIGNED';
    else if (role === 'BRANCH_STAFF') auditAction = 'BRANCH_STAFF_CREATED';

    // Record audit
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Administrator',
      actorRole: req.user.role,
      branchId: targetBranchId,
      action: auditAction,
      entityType: 'USER',
      entityId: String(newUser.id),
      afterState: {
        id: newUser.id,
        email: cleanEmail,
        role,
        status,
        branchId: targetBranchId,
        ...(role === 'STUDENT' ? studentMeta : {}),
      },
      req,
    });

    const profile = newUser.studentProfile || newUser.teacherProfile || newUser.adminProfile || newUser.staffProfile || {};

    await invalidateNamespace('branches').catch(() => {});

    return res.status(201).json({
      success: true,
      message: role === 'STUDENT'
        ? `Student '${fullName}' (${newUser.studentProfile?.studentId}) provisioned successfully${studentMeta.amount === 0 && (studentMeta.courseName || studentMeta.planName) ? ' (Free Access Granted)' : studentMeta.amount > 0 ? ` (Payable: ₹${studentMeta.amount})` : ''}.`
        : `User account '${fullName}' (${role}) created successfully.`,
      data: {
        id: newUser.id,
        email: newUser.email,
        role: newUser.role,
        status: newUser.status,
        name: profile.fullName || fullName,
        studentId: newUser.studentProfile?.studentId || null,
        ...studentMeta,
        createdAt: newUser.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Super Admin deletes any user account
 * Note: Super Admin cannot delete their own account
 */
async function deleteUser(req, res, next) {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (!targetId || isNaN(targetId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    if (targetId === req.user.id) {
      return res.status(400).json({
        success: false,
        message: 'You cannot delete your own Super Admin account.',
        code: 'SELF_DELETION_FORBIDDEN',
      });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetId },
      include: {
        studentProfile: {
          select: {
            id: true,
            fullName: true,
            studentId: true,
            documentFile: true,
            profileImage: true,
            payments: { select: { proofFile: true } },
          },
        },
        teacherProfile: { select: { fullName: true } },
        adminProfile: { select: { fullName: true } },
      },
    });

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
        code: 'NOT_FOUND',
      });
    }

    const isSuperOrGlobalAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user.role);
    if (!isSuperOrGlobalAdmin) {
      if (['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(targetUser.role)) {
        return res.status(403).json({
          success: false,
          message: 'Branch Admins cannot delete administrative accounts.',
          code: 'FORBIDDEN_OPERATION',
        });
      }
      if (targetUser.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only delete users belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
    } else if (req.user.role === 'ADMIN' && targetUser.role === 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Administrators cannot delete a Super Admin account.',
        code: 'FORBIDDEN_OPERATION',
      });
    }

    const userName =
      targetUser.studentProfile?.fullName ||
      targetUser.teacherProfile?.fullName ||
      targetUser.adminProfile?.fullName ||
      targetUser.email;

    // Time option handling
    const timeOption = req.body?.timeOption || req.query?.timeOption || 'IMMEDIATE';
    const scheduledAt = req.body?.scheduledAt || req.query?.scheduledAt || null;
    const deletionReason = req.body?.reason || req.query?.reason || 'Administrative user deletion';

    if (timeOption !== 'IMMEDIATE' && scheduledAt && new Date(scheduledAt) > new Date()) {
      // Mark as suspended / pending scheduled deletion
      await prisma.user.update({
        where: { id: targetId },
        data: { status: 'SUSPENDED' },
      });

      await recordAudit({
        actorId: req.user.id,
        actorName: req.user.name || 'Super Admin',
        actorRole: req.user.role,
        action: 'USER_DELETION_SCHEDULED',
        entityType: 'USER',
        entityId: String(targetId),
        branchId: targetUser.branchId,
        beforeState: {
          id: targetUser.id,
          email: targetUser.email,
          role: targetUser.role,
          name: userName,
          timeOption,
          scheduledAt,
          deletionReason,
        },
        afterState: {
          status: 'SUSPENDED (SCHEDULED_FOR_DELETION)',
          scheduledAt,
          timeOption,
        },
        req,
      });

      return res.status(200).json({
        success: true,
        message: `User account '${userName}' has been suspended and scheduled for deletion at ${new Date(scheduledAt).toLocaleString()}.`,
        data: {
          id: targetId,
          timeOption,
          scheduledAt,
          isScheduled: true,
        },
      });
    }

    // Immediate deletion: Comprehensive cascade purge in a transaction
    await prisma.$transaction(async (tx) => {
      // 1. Unbind from Branch createdBy
      await tx.branch.updateMany({
        where: { createdBy: targetId },
        data: { createdBy: null },
      });

      // 2. Set audit logs actorId to null to preserve historical logs
      await tx.auditLog.updateMany({
        where: { actorId: targetId },
        data: { actorId: null },
      });

      // 3. User creation requests
      await tx.userCreationRequest.deleteMany({
        where: {
          OR: [{ requestedById: targetId }, { reviewedById: targetId }, { createdUserId: targetId }],
        },
      });

      // 4. Assignments
      await tx.staffStudentAssignment.deleteMany({
        where: { OR: [{ staffId: targetId }, { assignedById: targetId }] },
      });
      await tx.examControllerAssignment.deleteMany({
        where: { OR: [{ controllerId: targetId }, { assignedById: targetId }] },
      });

      // 5. Notifications & posts
      await tx.notification.deleteMany({ where: { userId: targetId } });
      await tx.post.deleteMany({ where: { authorId: targetId } });

      // 6. Student Profile clean up
      const sp = await tx.studentProfile.findUnique({ where: { userId: targetId } });
      if (sp) {
        const attempts = await tx.examAttempt.findMany({ where: { studentId: sp.id }, select: { id: true } });
        const aIds = attempts.map((a) => a.id);
        if (aIds.length > 0) {
          await tx.studentAnswer.deleteMany({ where: { attemptId: { in: aIds } } });
          await tx.examEvent.deleteMany({ where: { attemptId: { in: aIds } } });
          await tx.subjectiveEvaluation.deleteMany({ where: { attemptId: { in: aIds } } });
          await tx.examAttempt.deleteMany({ where: { id: { in: aIds } } });
        }
        await tx.result.deleteMany({ where: { studentId: sp.id } });
        await tx.retakeRequest.deleteMany({ where: { studentId: sp.id } });
        await tx.payment.deleteMany({ where: { studentId: sp.id } });
        await tx.subscription.deleteMany({ where: { studentId: sp.id } });
        await tx.studentEnrollment.deleteMany({ where: { studentId: sp.id } });
        await tx.examAssignment.deleteMany({ where: { studentId: sp.id } });
        await tx.oMRResult.deleteMany({ where: { studentId: sp.id } });
        await tx.oMRSheet.deleteMany({ where: { studentId: sp.id } });
        await tx.staffStudentAssignment.deleteMany({ where: { studentId: sp.id } });
        await tx.certificate.deleteMany({ where: { studentId: sp.id } });
        await tx.studentProfile.delete({ where: { id: sp.id } });
      }

      // 7. Teacher Profile clean up
      const tp = await tx.teacherProfile.findUnique({ where: { userId: targetId } });
      if (tp) {
        await tx.teacherBranchAssignment.deleteMany({ where: { teacherId: tp.id } });
        await tx.teacherProfile.delete({ where: { id: tp.id } });
      }

      // 8. Staff and Admin profiles
      await tx.staffProfile.deleteMany({ where: { userId: targetId } });
      await tx.adminProfile.deleteMany({ where: { userId: targetId } });

      // 9. Delete user record
      await tx.user.delete({ where: { id: targetId } });
    });

    if (targetUser.studentProfile) {
      deleteUploadedFileIfLocal(targetUser.studentProfile.documentFile);
      deleteUploadedFileIfLocal(targetUser.studentProfile.profileImage);
      for (const p of targetUser.studentProfile.payments || []) {
        deleteUploadedFileIfLocal(p.proofFile);
      }
    }

    // Record audit
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Super Admin',
      actorRole: req.user.role,
      action: 'USER_DELETED_BY_SUPER_ADMIN',
      entityType: 'USER',
      entityId: String(targetId),
      branchId: targetUser.branchId,
      beforeState: {
        id: targetUser.id,
        email: targetUser.email,
        role: targetUser.role,
        name: userName,
        timeOption: 'IMMEDIATE',
        deletedAt: new Date().toISOString(),
        deletionReason,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `User account '${userName}' (${targetUser.role}) has been permanently deleted.`,
      data: {
        id: targetId,
        timeOption: 'IMMEDIATE',
        deletedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin requests Super Admin to create a user
 * Note: Admin CANNOT request creation of a SUPER_ADMIN account
 */
async function requestUserCreation(req, res, next) {
  try {
    const {
      requestedRole,
      fullName,
      email,
      mobile,
      notes,
      temporaryPassword = 'User@2026',
    } = req.body;

    if (!requestedRole || !fullName || !email) {
      return res.status(400).json({
        success: false,
        message: 'Requested role, full name, and email are required.',
        code: 'VALIDATION_ERROR',
      });
    }

    // Prohibit Exam Controllers and Teachers from requesting user creations
    if (req.user.role === 'EXAM_CONTROLLER' || req.user.role === 'TEACHER') {
      return res.status(403).json({
        success: false,
        message: 'Exam Controllers and Faculty are not permitted to submit user creation requests.',
        code: 'ROLE_FORBIDDEN',
      });
    }

    // Prohibit Admins from requesting a Super Admin
    if (requestedRole === 'SUPER_ADMIN') {
      return res.status(400).json({
        success: false,
        message: 'Admins are strictly prohibited from requesting the creation of a Super Admin user.',
        code: 'SUPER_ADMIN_REQUEST_FORBIDDEN',
      });
    }

    const validRoles = ['ADMIN', 'EXAM_CONTROLLER', 'TEACHER', 'STUDENT'];
    if (!validRoles.includes(requestedRole)) {
      return res.status(400).json({
        success: false,
        message: `Invalid requested role. Allowed roles: ${validRoles.join(', ')}`,
        code: 'INVALID_ROLE',
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    // Check if email already exists
    const existing = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `An active user with email '${cleanEmail}' already exists.`,
        code: 'EMAIL_ALREADY_EXISTS',
      });
    }

    // Check if there is already a pending request for this email
    const pendingRequest = await prisma.userCreationRequest.findFirst({
      where: { email: cleanEmail, status: 'PENDING' },
    });
    if (pendingRequest) {
      return res.status(400).json({
        success: false,
        message: `A pending creation request for '${cleanEmail}' has already been submitted to the Super Admin.`,
        code: 'PENDING_REQUEST_EXISTS',
      });
    }

    // Create user creation request
    const request = await prisma.userCreationRequest.create({
      data: {
        requestedRole,
        fullName: fullName.trim(),
        email: cleanEmail,
        mobile: mobile ? mobile.trim() : null,
        notes: notes ? notes.trim() : null,
        temporaryPassword: temporaryPassword || 'User@2026',
        status: 'PENDING',
        requestedById: req.user.id,
      },
      include: {
        requestedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
      },
    });

    // Notify Super Admins
    const superAdmins = await prisma.user.findMany({
      where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
      select: { id: true },
    });

    if (superAdmins.length > 0) {
      await prisma.notification.createMany({
        data: superAdmins.map((sa) => ({
          userId: sa.id,
          title: 'New User Creation Request',
          message: `Admin ${req.user.name || req.user.email} requested creation of a new ${requestedRole}: ${fullName} (${cleanEmail}).`,
          type: 'INFO',
          link: '/admin/users?tab=requests',
        })),
      });
    }

    // Audit log
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Admin',
      actorRole: req.user.role,
      action: 'USER_CREATION_REQUESTED',
      entityType: 'USER_REQUEST',
      entityId: String(request.id),
      afterState: { id: request.id, fullName, email: cleanEmail, requestedRole },
      req,
    });

    return res.status(201).json({
      success: true,
      message: `User creation request for '${fullName}' (${requestedRole}) submitted to Super Admin for approval.`,
      data: request,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all user creation requests
 * SUPER_ADMIN can see all requests; ADMIN can see requests they submitted
 */
async function getAllUserRequests(req, res, next) {
  try {
    const status = req.query.status || undefined; // PENDING | APPROVED | REJECTED

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN';

    const where = {
      ...(status ? { status } : {}),
      ...(!isSuperAdmin ? { requestedById: req.user.id } : {}),
    };

    const requests = await prisma.userCreationRequest.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        requestedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
        reviewedBy: {
          select: {
            id: true,
            email: true,
            role: true,
            adminProfile: { select: { fullName: true } },
          },
        },
        createdUser: {
          select: {
            id: true,
            email: true,
            role: true,
            status: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      data: requests,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Super Admin approves a user creation request and automatically provisions the user account
 */
async function approveUserRequest(req, res, next) {
  try {
    const requestId = parseInt(req.params.id, 10);
    if (!requestId || isNaN(requestId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    const request = await prisma.userCreationRequest.findUnique({
      where: { id: requestId },
      include: {
        requestedBy: {
          select: { id: true, email: true, adminProfile: { select: { fullName: true } } },
        },
      },
    });

    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'User creation request not found.',
        code: 'NOT_FOUND',
      });
    }

    if (request.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `This request has already been ${request.status.toLowerCase()}.`,
        code: 'REQUEST_ALREADY_PROCESSED',
      });
    }

    // Check if email has been taken in the meantime
    const existing = await prisma.user.findUnique({ where: { email: request.email } });
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `An account with email '${request.email}' already exists. Cannot approve.`,
        code: 'EMAIL_ALREADY_EXISTS',
      });
    }

    const initialPassword = request.temporaryPassword || 'User@2026';
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(initialPassword, salt);

    let newUser;

    if (request.requestedRole === 'STUDENT') {
      const studentId = await generateStudentId();
      newUser = await prisma.user.create({
        data: {
          email: request.email,
          passwordHash,
          role: 'STUDENT',
          status: 'ACTIVE',
          studentProfile: {
            create: {
              studentId,
              fullName: request.fullName,
              mobile: request.mobile || '0000000000',
              approvalStatus: 'ACTIVE',
              approvedBy: req.user.id,
              approvedAt: new Date(),
              securityQuestion: 'Account approved by Super Admin',
              securityAnswerHash: passwordHash,
            },
          },
        },
        include: { studentProfile: true },
      });
    } else if (request.requestedRole === 'TEACHER') {
      newUser = await prisma.user.create({
        data: {
          email: request.email,
          passwordHash,
          role: 'TEACHER',
          status: 'ACTIVE',
          teacherProfile: {
            create: {
              fullName: request.fullName,
              mobile: request.mobile || null,
              designation: 'Faculty',
              department: 'General',
            },
          },
        },
        include: { teacherProfile: true },
      });
    } else {
      // ADMIN or EXAM_CONTROLLER
      newUser = await prisma.user.create({
        data: {
          email: request.email,
          passwordHash,
          role: request.requestedRole,
          status: 'ACTIVE',
          adminProfile: {
            create: {
              fullName: request.fullName,
              mobile: request.mobile || null,
              roleTitle: request.requestedRole.replace('_', ' '),
            },
          },
        },
        include: { adminProfile: true },
      });
    }

    // Update request state
    const updatedRequest = await prisma.userCreationRequest.update({
      where: { id: requestId },
      data: {
        status: 'APPROVED',
        reviewedById: req.user.id,
        reviewedAt: new Date(),
        createdUserId: newUser.id,
      },
    });

    // Notify requesting admin
    await prisma.notification.create({
      data: {
        userId: request.requestedById,
        title: 'User Creation Request Approved',
        message: `Your request to create ${request.fullName} (${request.requestedRole}) was approved by Super Admin.`,
        type: 'SUCCESS',
        link: '/admin/users',
      },
    });

    // Audit log
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Super Admin',
      actorRole: req.user.role,
      action: 'USER_CREATION_REQUEST_APPROVED',
      entityType: 'USER_REQUEST',
      entityId: String(requestId),
      afterState: {
        requestId,
        createdUserId: newUser.id,
        email: newUser.email,
        role: newUser.role,
      },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Request approved. Account for '${request.fullName}' (${request.requestedRole}) created successfully.`,
      data: {
        request: updatedRequest,
        user: {
          id: newUser.id,
          email: newUser.email,
          role: newUser.role,
          name: request.fullName,
          studentId: newUser.studentProfile?.studentId || null,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Super Admin rejects a user creation request with optional reason
 */
async function rejectUserRequest(req, res, next) {
  try {
    const requestId = parseInt(req.params.id, 10);
    const { reason } = req.body;

    if (!requestId || isNaN(requestId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid request ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    const request = await prisma.userCreationRequest.findUnique({
      where: { id: requestId },
    });

    if (!request) {
      return res.status(404).json({
        success: false,
        message: 'User creation request not found.',
        code: 'NOT_FOUND',
      });
    }

    if (request.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `This request has already been ${request.status.toLowerCase()}.`,
        code: 'REQUEST_ALREADY_PROCESSED',
      });
    }

    const rejectionReason = reason ? reason.trim() : 'Request declined by Super Admin.';

    const updatedRequest = await prisma.userCreationRequest.update({
      where: { id: requestId },
      data: {
        status: 'REJECTED',
        reviewedById: req.user.id,
        reviewedAt: new Date(),
        rejectionReason,
      },
    });

    // Notify requesting admin
    await prisma.notification.create({
      data: {
        userId: request.requestedById,
        title: 'User Creation Request Declined',
        message: `Your request to create ${request.fullName} (${request.requestedRole}) was declined: "${rejectionReason}"`,
        type: 'WARNING',
        link: '/admin/users?tab=requests',
      },
    });

    // Audit log
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Super Admin',
      actorRole: req.user.role,
      action: 'USER_CREATION_REQUEST_REJECTED',
      entityType: 'USER_REQUEST',
      entityId: String(requestId),
      afterState: { requestId, rejectionReason },
      req,
    });

    return res.status(200).json({
      success: true,
      message: `User creation request for '${request.fullName}' was rejected.`,
      data: updatedRequest,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Super Admin edits any user's information
 */
async function updateUser(req, res, next) {
  try {
    const targetId = parseInt(req.params.id, 10);
    if (!targetId || isNaN(targetId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid user ID.',
        code: 'VALIDATION_ERROR',
      });
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: targetId },
      include: {
        studentProfile: true,
        teacherProfile: true,
        adminProfile: true,
      },
    });

    if (!existingUser) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
        code: 'NOT_FOUND',
      });
    }

    const isSuperAdmin = req.user.role === 'SUPER_ADMIN' || req.user.role === 'ADMIN';

    // Cross-Branch IDOR check
    if (!isSuperAdmin) {
      if (existingUser.branchId !== req.user.branchId) {
        return res.status(403).json({
          success: false,
          message: 'Access denied. You can only update users belonging to your branch.',
          code: 'CROSS_BRANCH_DENIED',
        });
      }
      if (req.body.role && ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(req.body.role)) {
        return res.status(403).json({
          success: false,
          message: 'Branch Admins cannot elevate accounts to administrative roles.',
          code: 'FORBIDDEN_ROLE_ELEVATION',
        });
      }
    }

    const {
      fullName,
      fatherName,
      motherName,
      email,
      mobile,
      dateOfBirth,
      gender,
      address,
      aadhaarNo,
      role,
      status,
      password,
      designation,
      department,
      studentId,
      courseId,
      batchId,
      classLevel,
      branchId,
      permissions,
    } = req.body;

    const updateUserData = {};
    if (isSuperAdmin && branchId !== undefined) {
      updateUserData.branchId = branchId ? parseInt(branchId, 10) : null;
    }

    // Role-branch constraint: Student, Teacher, Exam Controller, Branch Staff, and Branch Administrator MUST have a branch
    const effectiveRole = role || existingUser.role;
    const effectiveBranchId = isSuperAdmin && branchId !== undefined
      ? (branchId ? parseInt(branchId, 10) : null)
      : existingUser.branchId;

    const BRANCH_REQUIRED_ROLES = ['STUDENT', 'TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF', 'BRANCH_ADMIN'];
    if (BRANCH_REQUIRED_ROLES.includes(effectiveRole)) {
      if (!effectiveBranchId || isNaN(effectiveBranchId)) {
        return res.status(400).json({
          success: false,
          message: `Branch assignment is required for ${effectiveRole.replace('_', ' ').toLowerCase()}s. Global (No Branch) cannot be assigned to this role.`,
          code: 'BRANCH_REQUIRED',
        });
      }
      const branchExists = await prisma.branch.findUnique({ where: { id: effectiveBranchId } });
      if (!branchExists) {
        return res.status(400).json({
          success: false,
          message: 'The selected branch does not exist.',
          code: 'BRANCH_NOT_FOUND',
        });
      }
    }
    const beforeState = {
      id: existingUser.id,
      email: existingUser.email,
      role: existingUser.role,
      status: existingUser.status,
    };

    // If email is changing, verify it's not taken by another user
    if (email && email.trim().toLowerCase() !== existingUser.email.toLowerCase()) {
      const cleanEmail = email.trim().toLowerCase();
      const emailConflict = await prisma.user.findUnique({ where: { email: cleanEmail } });
      if (emailConflict) {
        return res.status(400).json({
          success: false,
          message: `Email '${cleanEmail}' is already in use by another account.`,
          code: 'EMAIL_ALREADY_EXISTS',
        });
      }
      updateUserData.email = cleanEmail;
    }

    // Update password if provided
    if (password && password.trim().length > 0) {
      if (password.length < 6) {
        return res.status(400).json({
          success: false,
          message: 'Password must be at least 6 characters.',
          code: 'VALIDATION_ERROR',
        });
      }
      const salt = await bcrypt.genSalt(10);
      updateUserData.passwordHash = await bcrypt.hash(password, salt);
    }

    // Role safety: if editing own account, prevent demoting self from SUPER_ADMIN
    if (targetId === req.user.id && role && role !== 'SUPER_ADMIN') {
      return res.status(400).json({
        success: false,
        message: 'You cannot demote your own Super Admin account.',
        code: 'SELF_DEMOTION_FORBIDDEN',
      });
    }

    // Status safety: if editing own account, prevent deactivating self
    if (targetId === req.user.id && status && status !== 'ACTIVE') {
      return res.status(400).json({
        success: false,
        message: 'You cannot deactivate your own Super Admin account.',
        code: 'SELF_DEACTIVATION_FORBIDDEN',
      });
    }

    // Strictly forbid non-Super-Admin from assigning BRANCH_ADMIN, and forbid converting Students to Branch Admin
    if (role === 'BRANCH_ADMIN' && req.user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        message: 'Only Super Administrator can assign the Branch Administrator role.',
        code: 'FORBIDDEN_ROLE_ELEVATION',
      });
    }

    if ((existingUser.role === 'STUDENT' || existingUser.studentProfile) && role === 'BRANCH_ADMIN') {
      return res.status(400).json({
        success: false,
        message: 'Students cannot be assigned or converted to Branch Administrator.',
        code: 'STUDENT_ROLE_FORBIDDEN',
      });
    }

    if (role && ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF', 'EXAM_CONTROLLER', 'TEACHER', 'STUDENT'].includes(role)) {
      updateUserData.role = role;
    }

    if (status && ['ACTIVE', 'PENDING', 'SUSPENDED', 'BLOCKED'].includes(status)) {
      updateUserData.status = status;
    }

    // Execute user update
    const updatedUser = await prisma.user.update({
      where: { id: targetId },
      data: updateUserData,
    });

    // Update associated profile based on target role
    // effectiveRole is already declared above

    if (effectiveRole === 'STUDENT') {
      const documentFileObj = req.files?.documentFile?.[0] || null;
      const profileImageObj = req.files?.profileImage?.[0] || null;
      let newDocumentFilePath;
      let newProfileImagePath;
      if (documentFileObj) {
        const compressedDoc = await ensureCompressedDocument(documentFileObj, '/uploads/student-documents');
        newDocumentFilePath = compressedDoc?.urlPath || null;
      }
      if (profileImageObj) {
        const compressedPhoto = await ensureCompressedDocument(profileImageObj, '/uploads/profiles');
        newProfileImagePath = compressedPhoto?.urlPath || null;
      }

      const nextCourseId = courseId !== undefined ? (courseId ? parseInt(courseId, 10) : null) : existingUser.studentProfile?.courseId ?? null;
      const nextBatchId = batchId !== undefined ? (batchId ? parseInt(batchId, 10) : null) : existingUser.studentProfile?.batchId ?? null;

      if (existingUser.studentProfile) {
        const oldDoc = existingUser.studentProfile.documentFile;
        const oldImg = existingUser.studentProfile.profileImage;
        await prisma.studentProfile.update({
          where: { userId: targetId },
          data: {
            fullName: fullName ? fullName.trim() : existingUser.studentProfile.fullName,
            fatherName: fatherName !== undefined ? (fatherName ? fatherName.trim() : null) : existingUser.studentProfile.fatherName,
            motherName: motherName !== undefined ? (motherName ? motherName.trim() : null) : existingUser.studentProfile.motherName,
            mobile: mobile !== undefined ? (mobile ? mobile.trim() : '') : existingUser.studentProfile.mobile,
            dateOfBirth: dateOfBirth !== undefined ? (dateOfBirth ? new Date(dateOfBirth) : null) : existingUser.studentProfile.dateOfBirth,
            gender: gender !== undefined ? (gender || null) : existingUser.studentProfile.gender,
            address: address !== undefined ? (address ? address.trim() : null) : existingUser.studentProfile.address,
            aadhaarNo: aadhaarNo !== undefined ? (aadhaarNo ? aadhaarNo.toString().replace(/\D/g, '') : null) : existingUser.studentProfile.aadhaarNo,
            studentId: studentId ? studentId.trim().toUpperCase() : existingUser.studentProfile.studentId,
            courseId: nextCourseId,
            batchId: nextBatchId,
            classLevel: classLevel !== undefined ? (classLevel ? classLevel.trim() : null) : existingUser.studentProfile.classLevel,
            branchId: effectiveBranchId,
            approvalStatus: status || existingUser.studentProfile.approvalStatus,
            ...(newDocumentFilePath !== undefined ? { documentFile: newDocumentFilePath } : {}),
            ...(newProfileImagePath !== undefined ? { profileImage: newProfileImagePath } : {}),
          },
        });
        if (nextCourseId && existingUser.studentProfile.courseId !== nextCourseId) {
          await prisma.studentEnrollment.upsert({
            where: { studentId_courseId: { studentId: existingUser.studentProfile.id, courseId: nextCourseId } },
            update: { batchId: nextBatchId, status: 'ACTIVE' },
            create: { studentId: existingUser.studentProfile.id, courseId: nextCourseId, batchId: nextBatchId, status: 'ACTIVE' },
          });
        }
        if (newDocumentFilePath && oldDoc && oldDoc !== newDocumentFilePath) deleteUploadedFileIfLocal(oldDoc);
        if (newProfileImagePath && oldImg && oldImg !== newProfileImagePath) deleteUploadedFileIfLocal(oldImg);
      } else {
        const genStudentId = studentId || (await generateStudentId());
        await prisma.studentProfile.create({
          data: {
            userId: targetId,
            studentId: genStudentId,
            fullName: fullName ? fullName.trim() : existingUser.email.split('@')[0],
            fatherName: fatherName ? fatherName.trim() : null,
            motherName: motherName ? motherName.trim() : null,
            mobile: mobile ? mobile.trim() : '',
            dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
            gender: gender || null,
            address: address ? address.trim() : null,
            aadhaarNo: aadhaarNo ? aadhaarNo.toString().replace(/\D/g, '') : null,
            classLevel: classLevel ? classLevel.trim() : null,
            branchId: effectiveBranchId,
            courseId: nextCourseId,
            batchId: nextBatchId,
            profileImage: newProfileImagePath || null,
            documentFile: newDocumentFilePath || null,
            approvalStatus: status || 'ACTIVE',
            securityQuestion: 'Administrative Setup',
            securityAnswerHash: updatedUser.passwordHash,
          },
        });
      }
    } else if (effectiveRole === 'TEACHER') {
      if (existingUser.teacherProfile) {
        await prisma.teacherProfile.update({
          where: { userId: targetId },
          data: {
            fullName: fullName ? fullName.trim() : existingUser.teacherProfile.fullName,
            mobile: mobile !== undefined ? (mobile ? mobile.trim() : null) : existingUser.teacherProfile.mobile,
            designation: designation !== undefined ? (designation ? designation.trim() : null) : existingUser.teacherProfile.designation,
            department: department !== undefined ? (department ? department.trim() : null) : existingUser.teacherProfile.department,
            branchId: effectiveBranchId,
          },
        });
      } else {
        await prisma.teacherProfile.create({
          data: {
            userId: targetId,
            branchId: effectiveBranchId,
            fullName: fullName ? fullName.trim() : existingUser.email.split('@')[0],
            mobile: mobile ? mobile.trim() : null,
            designation: designation || 'Faculty',
            department: department || 'General',
          },
        });
      }
    } else if (effectiveRole === 'BRANCH_STAFF') {
      if (existingUser.staffProfile) {
        await prisma.staffProfile.update({
          where: { userId: targetId },
          data: {
            fullName: fullName ? fullName.trim() : existingUser.staffProfile.fullName,
            mobile: mobile !== undefined ? (mobile ? mobile.trim() : null) : existingUser.staffProfile.mobile,
            designation: designation !== undefined ? (designation ? designation.trim() : null) : existingUser.staffProfile.designation,
            department: department !== undefined ? (department ? department.trim() : null) : existingUser.staffProfile.department,
            branchId: effectiveBranchId,
          },
        });
      } else {
        await prisma.staffProfile.create({
          data: {
            userId: targetId,
            branchId: effectiveBranchId,
            fullName: fullName ? fullName.trim() : existingUser.email.split('@')[0],
            mobile: mobile ? mobile.trim() : null,
            designation: designation || 'Branch Staff',
            department: department || 'Administration',
          },
        });
      }
    } else {
      // ADMIN, SUPER_ADMIN, EXAM_CONTROLLER, BRANCH_ADMIN
      const adminRoleTitle = designation || (effectiveRole === 'BRANCH_ADMIN' ? 'Branch Administrator' : effectiveRole.replace('_', ' '));
      if (existingUser.adminProfile) {
        await prisma.adminProfile.update({
          where: { userId: targetId },
          data: {
            fullName: fullName ? fullName.trim() : existingUser.adminProfile.fullName,
            mobile: mobile !== undefined ? (mobile ? mobile.trim() : null) : existingUser.adminProfile.mobile,
            roleTitle: adminRoleTitle,
          },
        });
      } else {
        await prisma.adminProfile.create({
          data: {
            userId: targetId,
            fullName: fullName ? fullName.trim() : existingUser.email.split('@')[0],
            mobile: mobile ? mobile.trim() : null,
            roleTitle: adminRoleTitle,
          },
        });
      }

      if (['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(effectiveRole)) {
        try {
          const studentProfile = await prisma.studentProfile.findUnique({
            where: { userId: targetId },
            include: {
              _count: {
                select: { enrollments: true, examAttempts: true, payments: true, subscriptions: true, results: true },
              },
            },
          });
          if (studentProfile) {
            if (
              studentProfile._count.enrollments === 0 &&
              studentProfile._count.examAttempts === 0 &&
              studentProfile._count.payments === 0 &&
              studentProfile._count.subscriptions === 0 &&
              studentProfile._count.results === 0
            ) {
              await prisma.studentProfile.delete({ where: { userId: targetId } });
            } else {
              await prisma.studentProfile.update({
                where: { userId: targetId },
                data: {
                  approvalStatus: 'SUSPENDED',
                  branchId: null,
                  courseId: null,
                  batchId: null,
                },
              });
            }
          }
        } catch (e) {
          // ignore
        }
      }
    }

    // Record audit
    await recordAudit({
      actorId: req.user.id,
      actorName: req.user.name || 'Super Admin',
      actorRole: req.user.role,
      action: 'USER_UPDATED_BY_SUPER_ADMIN',
      entityType: 'USER',
      entityId: String(targetId),
      beforeState,
      afterState: { id: targetId, ...updateUserData, fullName, mobile },
      req,
    });

    await invalidateNamespace('branches').catch(() => {});

    return res.status(200).json({
      success: true,
      message: `User account '${fullName || existingUser.email}' updated successfully.`,
      data: {
        id: targetId,
        email: updatedUser.email,
        role: updatedUser.role,
        status: updatedUser.status,
      },
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getAllUsers,
  createUser,
  deleteUser,
  updateUser,
  requestUserCreation,
  getAllUserRequests,
  approveUserRequest,
  rejectUserRequest,
};
