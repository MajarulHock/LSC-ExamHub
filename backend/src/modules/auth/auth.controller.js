// ============================================================
// LSC ExamHub - Authentication Controller
// ============================================================

const bcrypt = require('bcryptjs');
const prisma = require('../../config/database');
const { generateTokens, verifyRefreshToken, generatePasswordResetToken, verifyAccessToken } = require('../../utils/jwt');
const { generateStudentId, generatePaymentReference, generateTempSubscriptionId } = require('../../utils/idGenerator');
const { recordAudit } = require('../../services/auditService');
const { ensureCompressedDocument, deleteUploadedFileIfLocal, isImageFile } = require('../../utils/imageCompressor');
const { syncStudentSubscriptions } = require('../subscriptions/subscription.service');
const { withTransactionIdLock, assertUniqueTransactionId } = require('../../utils/paymentSecurity');
const { isCourseAllowedForBranch } = require('../branches/branchCourse.service');
const {
  getGlobalPaymentSettings,
  resolveBranchPaymentCoordinates,
} = require('../../utils/paymentRouting');

/**
 * Register a new student account
 * Supports:
 * - Option 1: Full Admission with Online Examination Subscription (receives Student ID + Temporary Subscription ID)
/**
 * Register a new student account
 * Supports 3 Admission Payment Modes:
 * - Option 1: Full Admission with Online Exam Fees (Course + Exam Plan with 10% instant discount) -> Student ID + Temporary Subscription ID
 * - Option 2: Course Fees Only (Course study materials only) -> Student ID, course access, online exams locked until upgraded
 * - Option 3: Online Exam Fees Only (Exam access for chosen plan) -> Student ID + Temporary Subscription ID
 */
async function register(req, res, next) {
  try {
    const {
      fullName,
      fatherName,
      motherName,
      email,
      mobile,
      password,
      dateOfBirth,
      gender,
      address,
      aadhaarNo,
      classLevel,
      courseId,
      batchId,
      securityQuestion,
      securityAnswer,
      branchId, // Preferred / Assigned primary branch
      // 3 Admission payment options
      enrollmentType = 'FULL_ADMISSION_WITH_EXAMS', // 'FULL_ADMISSION_WITH_EXAMS' | 'COURSE_ONLY' | 'EXAM_ONLY' | 'SUBSCRIPTION_WITH_EXAMS'
      planId,
      paymentMethod = 'UPI',
      transactionId,
      amount,
    } = req.body;

    // 1. Mandatory fields validation
    if (!fullName || !email || !mobile || !password || !securityQuestion || !securityAnswer) {
      return res.status(400).json({
        success: false,
        message: 'Required fields missing for registration.',
        code: 'VALIDATION_ERROR',
        errors: ['Full name, email, mobile number, password, security question and answer are mandatory.'],
      });
    }

    if (!fatherName || !fatherName.trim()) {
      return res.status(400).json({
        success: false,
        message: "Father's name is required.",
        code: 'VALIDATION_ERROR',
        errors: ["Father's name is mandatory."],
      });
    }

    if (!motherName || !motherName.trim()) {
      return res.status(400).json({
        success: false,
        message: "Mother's name is required.",
        code: 'VALIDATION_ERROR',
        errors: ["Mother's name is mandatory."],
      });
    }

    // 2. Mobile validation (Must be exactly 10 digits)
    const cleanMobile = mobile.toString().trim().replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanMobile)) {
      return res.status(400).json({
        success: false,
        message: 'Mobile number must be exactly 10 digits.',
        code: 'INVALID_MOBILE',
        errors: ['Mobile number must be exactly 10 digits without country code or special characters.'],
      });
    }

    // 3. Aadhaar validation (Must be exactly 12 digits)
    if (!aadhaarNo || !aadhaarNo.toString().trim()) {
      return res.status(400).json({
        success: false,
        message: 'Aadhaar number is required.',
        code: 'INVALID_AADHAAR',
        errors: ['Aadhaar number must be exactly 12 digits.'],
      });
    }

    const cleanAadhaar = aadhaarNo.toString().trim().replace(/\D/g, '');
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      return res.status(400).json({
        success: false,
        message: 'Aadhaar number must be exactly 12 digits.',
        code: 'INVALID_AADHAAR',
        errors: ['Aadhaar number must be exactly 12 numeric digits.'],
      });
    }

    // Generate authoritative server-side Student ID (e.g. LSC2026-000045)
    const studentId = await generateStudentId();
    const parsedCourseId = courseId ? parseInt(courseId, 10) : null;
    const parsedBatchId = batchId ? parseInt(batchId, 10) : null;
    const parsedPlanId = planId ? parseInt(planId, 10) : null;
    const parsedBranchId = branchId && !isNaN(parseInt(branchId, 10)) ? parseInt(branchId, 10) : null;

    // Validate foreign key entities exist to prevent database constraint errors
    let validBranchId = null;
    let bExists = null;
    if (parsedBranchId) {
      bExists = await prisma.branch.findUnique({ where: { id: parsedBranchId } });
      if (bExists) validBranchId = bExists.id;
    }

    let validCourseId = null;
    let cExists = null;
    if (parsedCourseId) {
      cExists = await prisma.course.findUnique({ where: { id: parsedCourseId } });
      if (cExists) {
        if (validBranchId) {
          const eligibility = await isCourseAllowedForBranch(prisma, validBranchId, cExists);
          if (!eligibility.allowed) {
            return res.status(403).json({
              success: false,
              message: eligibility.reason || 'Selected course is not offered by the chosen branch.',
              code: 'COURSE_NOT_OFFERED_BY_BRANCH',
            });
          }
        }
        validCourseId = cExists.id;
      }
    }

    let validBatchId = null;
    let batchExists = null;
    if (parsedBatchId) {
      batchExists = await prisma.batch.findUnique({ where: { id: parsedBatchId } });
      if (
        batchExists &&
        (!validCourseId || batchExists.courseId === validCourseId) &&
        (!batchExists.branchId || batchExists.branchId === targetBranchId)
      ) {
        validBatchId = batchExists.id;
      }
    }

    // Validate submitted payment amount up front to reject negative or tampered underpayments
    const globalPaymentSettings = await getGlobalPaymentSettings(prisma);
    const branchBundleDiscountPct =
      bExists?.bundleDiscountPercent !== undefined && bExists?.bundleDiscountPercent !== null
        ? Number(bExists.bundleDiscountPercent)
        : globalPaymentSettings.global_bundle_discount_percent ?? 10;
    const effectiveDiscountPct = Number.isFinite(branchBundleDiscountPct)
      ? Math.max(0, Math.min(100, branchBundleDiscountPct))
      : 10;

    if (amount !== undefined && amount !== null && amount !== '') {
      const checkAmt = parseFloat(amount);
      if (!Number.isFinite(checkAmt) || checkAmt < 0) {
        return res.status(400).json({
          success: false,
          message: 'Payment amount must be a valid non-negative number.',
          code: 'INVALID_PAYMENT_AMOUNT',
        });
      }
      if (parsedPlanId && (enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' || enrollmentType === 'SUBSCRIPTION_WITH_EXAMS' || enrollmentType === 'EXAM_ONLY')) {
        const prePlan = await prisma.subscriptionPlan.findUnique({ where: { id: parsedPlanId } });
        if (prePlan) {
          const planPrice = parseFloat(prePlan.price) || 0;
          const courseFee = cExists ? parseFloat(cExists.price) || 0 : 0;
          const subtotalCalc = enrollmentType === 'EXAM_ONLY' ? planPrice : courseFee + planPrice;
          const expectedDiscount =
            enrollmentType === 'EXAM_ONLY' ? 0 : Math.round(subtotalCalc * (effectiveDiscountPct / 100));
          const minExpected = Math.max(0, subtotalCalc - expectedDiscount - 1);
          if (checkAmt < minExpected) {
            return res.status(400).json({
              success: false,
              message: `Submitted payment amount (₹${checkAmt}) is below the required fee for '${prePlan.name}'.`,
              code: 'INVALID_PAYMENT_AMOUNT',
            });
          }
        }
      }
    }

    // 4. Branch-scoped Aadhaar uniqueness check:
    // A student can register at a branch, and that student cannot re-register at that branch again.
    // They can register in a different branch at a time.
    // When their account is deleted by their card number, they can take re-admission in that branch.
    if (cleanAadhaar && validBranchId) {
      const existingStudentAtBranch = await prisma.studentProfile.findFirst({
        where: {
          aadhaarNo: cleanAadhaar,
          branchId: validBranchId,
        },
        include: {
          branch: true,
        },
      });

      if (existingStudentAtBranch) {
        return res.status(409).json({
          success: false,
          message: `A student with Aadhaar number ${cleanAadhaar} is already registered at ${existingStudentAtBranch.branch?.name || 'this branch'}. Re-registration at the same branch is not permitted.`,
          code: 'DUPLICATE_BRANCH_AADHAAR',
          errors: [`Student with Aadhaar ${cleanAadhaar} is already registered at this branch.`],
        });
      }
    }

    // 5. Check email uniqueness scoped to branch / platform
    let userEmailToStore = email.toLowerCase().trim();
    const existingUser = await prisma.user.findUnique({
      where: { email: userEmailToStore },
      include: { studentProfile: true },
    });

    if (existingUser) {
      if (existingUser.studentProfile?.branchId === validBranchId) {
        return res.status(409).json({
          success: false,
          message: 'An account with this email address already exists at this branch.',
          code: 'DUPLICATE_EMAIL',
          errors: ['Email address is already registered at this branch.'],
        });
      }
      // If student is registering in a different branch, allow multi-branch registration
      const [localPart, domain] = userEmailToStore.split('@');
      userEmailToStore = `${localPart}+b${validBranchId || 'alt'}@${domain}`;
    }

    // Hash password & security answer
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const normalizedAnswer = securityAnswer.trim().toLowerCase();
    const securityAnswerHash = await bcrypt.hash(normalizedAnswer, salt);

    const paymentProofObj = req.files?.paymentProof?.[0] || (req.file?.fieldname === 'paymentProof' ? req.file : null);
    const documentFileObj = req.files?.documentFile?.[0] || (req.file?.fieldname === 'documentFile' ? req.file : null);
    const profileImageObj = req.files?.profileImage?.[0] || (req.file?.fieldname === 'profileImage' ? req.file : null);

    const parsedPayAmount = parseFloat(amount || '0');
    const isFullAdmission = enrollmentType === 'FULL_ADMISSION_WITH_EXAMS' || enrollmentType === 'SUBSCRIPTION_WITH_EXAMS';
    const isExamOnly = enrollmentType === 'EXAM_ONLY';
    const isCourseOnly = enrollmentType === 'COURSE_ONLY';
    const requiresPaymentProof =
      (Number.isFinite(parsedPayAmount) && parsedPayAmount > 0) ||
      ((isFullAdmission || isExamOnly) && Boolean(parsedPlanId) && parsedPayAmount !== 0);

    if (requiresPaymentProof && !paymentProofObj) {
      return res.status(400).json({
        success: false,
        message: 'Payment receipt / screenshot image is mandatory for paid admission.',
        code: 'PAYMENT_PROOF_REQUIRED',
      });
    }
    if (paymentProofObj && !isImageFile(paymentProofObj)) {
      return res.status(400).json({
        success: false,
        message: 'Payment receipt / screenshot must be an image file (JPG, PNG, or WebP).',
        code: 'INVALID_PROOF_FILE_TYPE',
      });
    }

    let normalizedTransactionId = transactionId ? transactionId.trim() : null;
    if (normalizedTransactionId && requiresPaymentProof) {
      try {
        normalizedTransactionId = await assertUniqueTransactionId(prisma, normalizedTransactionId);
      } catch (dupErr) {
        return res.status(dupErr.status || 409).json({
          success: false,
          message: dupErr.message,
          code: dupErr.code || 'DUPLICATE_TRANSACTION_ID',
        });
      }
    }

    let proofFile = null;
    let documentFilePath = null;
    let profileImagePath = null;

    if (paymentProofObj) {
      const compressedProof = await ensureCompressedDocument(paymentProofObj, '/uploads/payment-proofs');
      proofFile = compressedProof?.urlPath || null;
    }
    if (documentFileObj) {
      const compressedDoc = await ensureCompressedDocument(documentFileObj, '/uploads/student-documents');
      documentFilePath = compressedDoc?.urlPath || null;
    }
    if (profileImageObj) {
      const compressedPhoto = await ensureCompressedDocument(profileImageObj, '/uploads/profiles');
      profileImagePath = compressedPhoto?.urlPath || null;
    }

    let tempSubscriptionId = null;
    let paymentReference = null;
    let selectedPlan = null;

    // Create user, student profile, course enrollment, and optional subscription payment in transaction
    let newUser;
    try {
      const registerWork = async (lockedTxn) => {
        const finalTxn = lockedTxn && requiresPaymentProof
          ? await assertUniqueTransactionId(prisma, lockedTxn)
          : normalizedTransactionId;

        return prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              email: userEmailToStore,
              passwordHash,
              role: 'STUDENT',
              status: 'PENDING',
              branchId: validBranchId,
              studentProfile: {
                create: {
                  studentId,
                  fullName: fullName.trim(),
                  fatherName: fatherName.trim(),
                  motherName: motherName.trim(),
                  mobile: cleanMobile,
                  dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
                  gender: gender || null,
                  address: address ? address.trim() : null,
                  aadhaarNo: cleanAadhaar,
                  profileImage: profileImagePath,
                  documentFile: documentFilePath,
                  classLevel: classLevel ? classLevel.trim() : null,
                  approvalStatus: 'PENDING',
                  branchId: validBranchId,
                  courseId: validCourseId,
                  batchId: validBatchId,
                  securityQuestion,
                  securityAnswerHash,
                },
              },
            },
            include: {
              studentProfile: true,
            },
          });

          // 1. Create Student Course Enrollment
          if (validCourseId) {
            await tx.studentEnrollment.upsert({
              where: {
                studentId_courseId: {
                  studentId: user.studentProfile.id,
                  courseId: validCourseId,
                },
              },
              update: { status: 'ACTIVE' },
              create: {
                studentId: user.studentProfile.id,
                courseId: validCourseId,
                batchId: validBatchId,
                status: 'ACTIVE',
              },
            });
          }

          // Resolve payment UPI routing (branch UPI if set on selected branch for branch course/admission; global UPI fallback otherwise)
          const branchPaymentTarget = resolveBranchPaymentCoordinates(bExists, globalPaymentSettings);

          // 2. Handle Payment & Subscription based on the 3 options
          // Option 1: Full Admission with Online Exams (branch-configured instant discount)
          if (isFullAdmission && parsedPlanId) {
            selectedPlan = await tx.subscriptionPlan.findUnique({
              where: { id: parsedPlanId },
              include: { branch: true },
            });

            if (selectedPlan) {
              paymentReference = await generatePaymentReference();
              const fullTarget =
                selectedPlan.scope === 'BRANCH' && selectedPlan.branch
                  ? resolveBranchPaymentCoordinates(selectedPlan.branch, globalPaymentSettings)
                  : branchPaymentTarget;
              const origCourseFee = cExists ? parseFloat(cExists.price) || 0 : 0;
              const origPlanFee = parseFloat(selectedPlan.price) || 0;
              const subtotalFee = origCourseFee + origPlanFee;
              const computedDiscount = Math.round(subtotalFee * (effectiveDiscountPct / 100));
              const paymentAmount =
                amount !== undefined && amount !== ''
                  ? parseFloat(amount)
                  : Math.max(0, subtotalFee - computedDiscount);

              const payment = await tx.payment.create({
                data: {
                  paymentReference,
                  studentId: user.studentProfile.id,
                  branchId: validBranchId,
                  courseId: validCourseId || null,
                  planId: selectedPlan.id,
                  originalAmount: subtotalFee,
                  discountAmount: computedDiscount,
                  amount: paymentAmount,
                  paymentMethod: paymentMethod.trim(),
                  transactionId: finalTxn,
                  recipientScope: fullTarget.recipientScope,
                  recipientUpiId: fullTarget.payment_upi_id || null,
                  paymentDate: new Date(),
                  proofFile,
                  status: 'PENDING',
                  internalNotes: `Full Admission + Online Exam Fees (${effectiveDiscountPct}% Instant Discount Applied).`,
                },
              });

              // Tentative subscription dates
              const startDate = new Date();
              const endDate = new Date();
              endDate.setDate(startDate.getDate() + selectedPlan.durationDays);

              const subscription = await tx.subscription.create({
                data: {
                  studentId: user.studentProfile.id,
                  branchId: validBranchId,
                  planId: selectedPlan.id,
                  startDate,
                  endDate,
                  status: 'PENDING',
                  paymentId: payment.id,
                },
              });

              tempSubscriptionId = await generateTempSubscriptionId(subscription.id);
            }
          }
          // Option 3: Online Exam Fees Only
          else if (isExamOnly && parsedPlanId) {
            selectedPlan = await tx.subscriptionPlan.findUnique({
              where: { id: parsedPlanId },
              include: { branch: true },
            });

            if (selectedPlan) {
              paymentReference = await generatePaymentReference();
              const planTarget =
                selectedPlan.scope === 'BRANCH'
                  ? resolveBranchPaymentCoordinates(selectedPlan.branch || bExists, globalPaymentSettings)
                  : resolveBranchPaymentCoordinates(null, globalPaymentSettings);
              const paymentAmount = amount ? parseFloat(amount) : parseFloat(selectedPlan.price);

              const payment = await tx.payment.create({
                data: {
                  paymentReference,
                  studentId: user.studentProfile.id,
                  branchId: validBranchId,
                  courseId: validCourseId || null,
                  planId: selectedPlan.id,
                  originalAmount: parseFloat(selectedPlan.price) || paymentAmount,
                  discountAmount: 0,
                  amount: paymentAmount,
                  paymentMethod: paymentMethod.trim(),
                  transactionId: finalTxn,
                  recipientScope: planTarget.recipientScope,
                  recipientUpiId: planTarget.payment_upi_id || null,
                  paymentDate: new Date(),
                  proofFile,
                  status: 'PENDING',
                  internalNotes: `Online Examination Subscription Fee Only (${planTarget.recipientScope} UPI).`,
                },
              });

              const startDate = new Date();
              const endDate = new Date();
              endDate.setDate(startDate.getDate() + selectedPlan.durationDays);

              const subscription = await tx.subscription.create({
                data: {
                  studentId: user.studentProfile.id,
                  branchId: validBranchId,
                  planId: selectedPlan.id,
                  startDate,
                  endDate,
                  status: 'PENDING',
                  paymentId: payment.id,
                },
              });

              tempSubscriptionId = await generateTempSubscriptionId(subscription.id);
            }
          }
          // Option 2: Course Fees Only
          else if (isCourseOnly && amount && parseFloat(amount) > 0 && transactionId) {
            paymentReference = await generatePaymentReference();
            const paymentAmount = parseFloat(amount);

            await tx.payment.create({
              data: {
                paymentReference,
                studentId: user.studentProfile.id,
                branchId: validBranchId,
                courseId: validCourseId || null,
                planId: parsedPlanId || null,
                originalAmount: cExists ? parseFloat(cExists.price) || paymentAmount : paymentAmount,
                discountAmount: 0,
                amount: paymentAmount,
                paymentMethod: paymentMethod.trim(),
                transactionId: finalTxn,
                recipientScope: branchPaymentTarget.recipientScope,
                recipientUpiId: branchPaymentTarget.payment_upi_id || null,
                paymentDate: new Date(),
                proofFile,
                status: 'PENDING',
                internalNotes: `Course Enrollment Fee Only (${branchPaymentTarget.recipientScope} UPI).`,
              },
            });
          }

          return user;
        }, { maxWait: 15000, timeout: 30000 });
      };

      newUser = normalizedTransactionId
        ? await withTransactionIdLock(normalizedTransactionId, registerWork)
        : await registerWork(normalizedTransactionId);
    } catch (txErr) {
      if (proofFile) deleteUploadedFileIfLocal(proofFile);
      if (documentFilePath) deleteUploadedFileIfLocal(documentFilePath);
      if (profileImagePath) deleteUploadedFileIfLocal(profileImagePath);
      throw txErr;
    }

    // Notify global administrators and the student's Branch Administrator
    const adminFilters = [{ role: { in: ['SUPER_ADMIN', 'ADMIN'] } }];
    if (validBranchId) {
      adminFilters.push({ role: 'BRANCH_ADMIN', branchId: validBranchId });
    }
    const admins = await prisma.user.findMany({
      where: {
        OR: adminFilters,
        status: 'ACTIVE',
      },
      select: { id: true },
    });

    if (admins.length > 0) {
      const modeLabel = isFullAdmission
        ? 'Full Admission + Online Exams (10% Discount)'
        : isExamOnly
        ? 'Online Exam Fees Only'
        : 'Course Fees Only';

      await prisma.notification.createMany({
        data: admins.map((admin) => ({
          userId: admin.id,
          branchId: validBranchId || null,
          title: tempSubscriptionId ? 'New Student Registration with Subscription' : 'New Student Registration',
          message: `Student ${fullName} (${studentId}) registered for ${modeLabel} (Aadhaar: ${cleanAadhaar}). Verification required.`,
          type: 'INFO',
          link: tempSubscriptionId ? '/admin/payments' : '/admin/students',
        })),
      });
    }

    // Record audit
    await recordAudit({
      actorId: newUser.id,
      actorName: fullName,
      actorRole: 'STUDENT',
      action: 'STUDENT_REGISTERED',
      entityType: 'STUDENT',
      entityId: studentId,
      afterState: {
        studentId,
        email,
        fullName,
        fatherName: fatherName.trim(),
        motherName: motherName.trim(),
        mobile: cleanMobile,
        aadhaarNo: cleanAadhaar,
        enrollmentType,
        tempSubscriptionId,
        paymentReference,
        status: 'PENDING',
      },
      req,
    });

    let responseMessage = '';
    if (isFullAdmission) {
      responseMessage = effectiveDiscountPct > 0
        ? `Student registration and fee payment (with ${effectiveDiscountPct}% instant discount) submitted successfully and is pending administrative verification.`
        : 'Student registration and fee payment submitted successfully and is pending administrative verification.';
    } else if (isExamOnly) {
      responseMessage = 'Student registration and online exam subscription fee payment submitted successfully and is pending administrative verification.';
    } else {
      responseMessage = 'Student registration submitted successfully for course curriculum materials. Your profile is pending administrative verification.';
    }

    return res.status(201).json({
      success: true,
      message: responseMessage,
      data: {
        studentId,
        tempSubscriptionId,
        paymentReference,
        enrollmentType,
        planName: selectedPlan?.name || null,
        planPrice: selectedPlan?.price || null,
        fullName: newUser.studentProfile.fullName,
        fatherName: newUser.studentProfile.fatherName,
        motherName: newUser.studentProfile.motherName,
        mobile: newUser.studentProfile.mobile,
        aadhaarNo: newUser.studentProfile.aadhaarNo,
        email: email.toLowerCase().trim(),
        dateOfBirth: newUser.studentProfile.dateOfBirth,
        gender: newUser.studentProfile.gender,
        address: newUser.studentProfile.address,
        classLevel: newUser.studentProfile.classLevel,
        branchId: validBranchId,
        branchName: bExists?.name || 'Selected Branch',
        branchCode: bExists?.branchCode || null,
        branchCity: bExists?.city || null,
        courseId: validCourseId,
        courseName: cExists?.name || null,
        courseCode: cExists?.code || null,
        coursePrice: cExists?.price || null,
        batchId: validBatchId,
        batchName: batchExists?.name || null,
        batchSchedule: batchExists?.schedule || null,
        amount: amount || (selectedPlan?.price ? String(selectedPlan.price) : '0'),
        paymentMethod,
        transactionId: transactionId || null,
        status: 'PENDING',
        registeredAt: new Date().toISOString(),
        hasExamAccess: false,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Login with Student ID / Email + Password
 */
async function login(req, res, next) {
  try {
    const { identifier, password, userType } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Identifier and password are required.',
        code: 'VALIDATION_ERROR',
        errors: ['Please enter your Student ID or Email and password.'],
      });
    }

    const cleanIdentifier = identifier.trim();

    // Search by email or Student ID
    let user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: cleanIdentifier.toLowerCase() },
          { studentProfile: { studentId: cleanIdentifier.toUpperCase() } },
        ],
      },
      include: {
        studentProfile: {
          include: {
            course: true,
            batch: true,
            branch: true,
          },
        },
        teacherProfile: true,
        adminProfile: true,
        staffProfile: true,
        branch: true,
      },
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please verify your Student ID/Email and password.',
        code: 'AUTH_INVALID_CREDENTIALS',
        errors: ['Invalid credentials.'],
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid credentials. Please verify your Student ID/Email and password.',
        code: 'AUTH_INVALID_CREDENTIALS',
        errors: ['Invalid credentials.'],
      });
    }

    if (user.status === 'SUSPENDED') {
      return res.status(403).json({
        success: false,
        message: 'Your account has been suspended by administration. Contact support.',
        code: 'ACCOUNT_SUSPENDED',
      });
    }

    if (user.status === 'BLOCKED') {
      return res.status(403).json({
        success: false,
        message: 'Your account is blocked.',
        code: 'ACCOUNT_BLOCKED',
      });
    }

    if (userType && String(userType).trim()) {
      const requestedType = String(userType).trim().toUpperCase();
      if (requestedType !== user.role) {
        return res.status(403).json({
          success: false,
          message: 'Selected user type does not match this account. Please select the correct User Type and try again.',
          code: 'USER_TYPE_MISMATCH',
        });
      }
    }

    // Update last login timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = generateTokens({
      userId: user.id,
      role: user.role,
      email: user.email,
      studentId: user.studentProfile?.studentId || null,
    });

    // Set secure HttpOnly session cookie for refresh token (cleared automatically on browser close)
    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    const isBranchOrAdmin = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(user.role);
    const profileData = isBranchOrAdmin
      ? (user.adminProfile || user.staffProfile || user.teacherProfile || user.studentProfile || {})
      : (user.studentProfile || user.teacherProfile || user.adminProfile || user.staffProfile || {});
    const effectiveBranch = user.branch || user.studentProfile?.branch || null;
    const effectiveBranchId =
      user.branchId ||
      user.adminProfile?.branchId ||
      user.staffProfile?.branchId ||
      user.teacherProfile?.branchId ||
      user.studentProfile?.branchId ||
      null;

    const safeStudentProfile = !isBranchOrAdmin && user.studentProfile
      ? (() => {
          const { securityAnswerHash, ...rest } = user.studentProfile;
          return rest;
        })()
      : null;

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: {
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          status: user.status,
          name: profileData.fullName || user.email,
          studentId: isBranchOrAdmin ? null : (user.studentProfile?.studentId || null),
          approvalStatus: isBranchOrAdmin ? user.status : (user.studentProfile?.approvalStatus || user.status),
          classLevel: isBranchOrAdmin ? null : (user.studentProfile?.classLevel || null),
          course: isBranchOrAdmin ? null : (user.studentProfile?.course || null),
          batch: isBranchOrAdmin ? null : (user.studentProfile?.batch || null),
          branchId: effectiveBranchId,
          branch: effectiveBranch,
          studentProfile: safeStudentProfile,
          teacherProfile: user.teacherProfile || null,
          adminProfile: user.adminProfile || null,
          staffProfile: user.staffProfile || null,
        },
        accessToken: tokens.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get currently authenticated user details
 */
async function getMe(req, res, next) {
  try {
    if (req.user.role === 'STUDENT' && req.student?.id) {
      await syncStudentSubscriptions(prisma, req.student.id);
    }

    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: {
        studentProfile: {
          include: {
            course: true,
            batch: true,
            branch: true,
            subscriptions: {
              where: { status: { in: ['ACTIVE', 'QUEUED', 'PENDING'] } },
              include: { plan: true },
              orderBy: { startDate: 'asc' },
            },
          },
        },
        teacherProfile: true,
        adminProfile: true,
        staffProfile: true,
        branch: true,
      },
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User profile not found.',
        code: 'USER_NOT_FOUND',
      });
    }

    const isBranchOrAdmin = ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(user.role);
    const profileData = isBranchOrAdmin
      ? (user.adminProfile || user.staffProfile || user.teacherProfile || user.studentProfile || {})
      : (user.studentProfile || user.teacherProfile || user.adminProfile || user.staffProfile || {});
    const effectiveBranchGetMe = user.branch || user.studentProfile?.branch || null;
    const effectiveBranchIdGetMe =
      user.branchId ||
      user.adminProfile?.branchId ||
      user.staffProfile?.branchId ||
      user.teacherProfile?.branchId ||
      user.studentProfile?.branchId ||
      null;

    return res.status(200).json({
      success: true,
      message: 'Current user profile retrieved.',
      data: {
        id: user.id,
        email: user.email,
        role: user.role,
        status: user.status,
        name: profileData.fullName || user.email,
        branchId: effectiveBranchIdGetMe,
        branch: effectiveBranchGetMe,
        studentProfile: isBranchOrAdmin ? null : user.studentProfile,
        teacherProfile: user.teacherProfile,
        adminProfile: user.adminProfile,
        staffProfile: user.staffProfile,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Refresh access token using refresh token
 */
async function refreshToken(req, res, next) {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token missing.',
        code: 'AUTH_REFRESH_MISSING',
      });
    }

    const decoded = verifyRefreshToken(token);
    if (!decoded || !decoded.userId) {
      return res.status(401).json({
        success: false,
        message: 'Refresh token invalid or expired.',
        code: 'AUTH_REFRESH_INVALID',
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { studentProfile: true },
    });

    if (!user || user.status === 'SUSPENDED' || user.status === 'BLOCKED') {
      return res.status(403).json({
        success: false,
        message: 'Account not active.',
        code: 'AUTH_INACTIVE',
      });
    }

    const newTokens = generateTokens({
      userId: user.id,
      role: user.role,
      email: user.email,
      studentId: user.studentProfile?.studentId || null,
    });

    res.cookie('refreshToken', newTokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    });

    return res.status(200).json({
      success: true,
      message: 'Token refreshed.',
      data: {
        accessToken: newTokens.accessToken,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Logout
 */
async function logout(req, res, next) {
  try {
    res.clearCookie('refreshToken');
    res.clearCookie('accessToken');
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Step 1 of Password Reset: Retrieve registered security question
 */
async function forgotPassword(req, res, next) {
  try {
    const { identifier } = req.body;
    if (!identifier) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your Student ID or Email.',
        code: 'VALIDATION_ERROR',
      });
    }

    const clean = identifier.trim();
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: clean.toLowerCase() },
          { studentProfile: { studentId: clean.toUpperCase() } },
        ],
      },
      include: {
        studentProfile: true,
      },
    });

    // Avoid revealing if user exists by returning uniform structure
    if (!user || !user.studentProfile) {
      return res.status(404).json({
        success: false,
        message: 'Account not found with provided identifier.',
        code: 'ACCOUNT_NOT_FOUND',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Security question retrieved.',
      data: {
        studentId: user.studentProfile.studentId,
        securityQuestion: user.studentProfile.securityQuestion,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Step 2 of Password Reset: Verify hashed security answer
 */
async function verifySecurityAnswer(req, res, next) {
  try {
    const { studentId, securityAnswer } = req.body;
    if (!studentId || !securityAnswer) {
      return res.status(400).json({
        success: false,
        message: 'Student ID and security answer required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const profile = await prisma.studentProfile.findUnique({
      where: { studentId: studentId.trim().toUpperCase() },
      include: { user: true },
    });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: 'Verification failed.',
        code: 'VERIFICATION_FAILED',
      });
    }

    const isMatch = await bcrypt.compare(
      securityAnswer.trim().toLowerCase(),
      profile.securityAnswerHash
    );

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Security answer does not match our records.',
        code: 'INVALID_ANSWER',
      });
    }

    // Generate short-lived reset authorization token
    const resetToken = generatePasswordResetToken({
      userId: profile.userId,
      studentId: profile.studentId,
      purpose: 'PASSWORD_RESET',
    });

    return res.status(200).json({
      success: true,
      message: 'Security answer verified. You may now reset your password.',
      data: {
        resetToken,
      },
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Step 3 of Password Reset: Set new password with verified token
 */
async function resetPassword(req, res, next) {
  try {
    const { resetToken, newPassword } = req.body;
    if (!resetToken || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Valid reset token and new password (min 6 chars) required.',
        code: 'VALIDATION_ERROR',
      });
    }

    const decoded = verifyAccessToken(resetToken);
    if (!decoded || decoded.purpose !== 'PASSWORD_RESET' || !decoded.userId) {
      return res.status(400).json({
        success: false,
        message: 'Password reset token has expired or is invalid.',
        code: 'INVALID_RESET_TOKEN',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
      where: { id: decoded.userId },
      data: { passwordHash },
    });

    await recordAudit({
      actorId: decoded.userId,
      actorName: decoded.studentId || 'User',
      actorRole: 'STUDENT',
      action: 'PASSWORD_RESET',
      entityType: 'USER',
      entityId: String(decoded.userId),
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Password has been successfully updated. Please log in.',
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Track student admission status by Temporary Registration ID or Aadhaar Card Number or Student ID
 * Public endpoint
 */
async function trackAdmission(req, res, next) {
  try {
    const rawIdentifier = (req.query.identifier || req.body?.identifier || '').toString().trim();
    if (!rawIdentifier) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your Temporary Registration ID or Aadhaar card number.',
        code: 'MISSING_IDENTIFIER',
      });
    }

    const cleanAadhaar = rawIdentifier.replace(/\D/g, '');
    const isAadhaar = cleanAadhaar.length === 12;

    let student = null;

    // 1. Try finding by Aadhaar Number
    if (isAadhaar) {
      student = await prisma.studentProfile.findFirst({
        where: { aadhaarNo: cleanAadhaar },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { email: true, status: true, role: true, createdAt: true } },
          branch: true,
          course: true,
          batch: true,
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            include: { plan: true },
            take: 1,
          },
          payments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          enrollments: {
            include: { course: true, batch: true },
            take: 1,
          },
        },
      });
    }

    // 2. Try finding by Temporary Subscription ID (e.g. SUB-TEMP-2026-000015)
    if (!student && rawIdentifier.includes('TEMP-')) {
      const parts = rawIdentifier.split('-');
      const numPart = parts[parts.length - 1];
      const subId = parseInt(numPart, 10);
      if (!isNaN(subId)) {
        const sub = await prisma.subscription.findUnique({
          where: { id: subId },
          select: { studentId: true },
        });

        if (sub) {
          student = await prisma.studentProfile.findUnique({
            where: { id: sub.studentId },
            include: {
              user: { select: { email: true, status: true, role: true, createdAt: true } },
              branch: true,
              course: true,
              batch: true,
              subscriptions: {
                where: { id: subId },
                include: { plan: true },
                take: 1,
              },
              payments: {
                orderBy: { createdAt: 'desc' },
                take: 1,
              },
              enrollments: {
                include: { course: true, batch: true },
                take: 1,
              },
            },
          });
        }
      }
    }

    // 3. Try finding by Student ID or Payment Reference
    if (!student) {
      student = await prisma.studentProfile.findFirst({
        where: {
          OR: [
            { studentId: rawIdentifier },
            { payments: { some: { paymentReference: rawIdentifier } } },
          ],
        },
        include: {
          user: { select: { email: true, status: true, role: true, createdAt: true } },
          branch: true,
          course: true,
          batch: true,
          subscriptions: {
            orderBy: { createdAt: 'desc' },
            include: { plan: true },
            take: 1,
          },
          payments: {
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
          enrollments: {
            include: { course: true, batch: true },
            take: 1,
          },
        },
      });
    }

    if (!student) {
      return res.status(404).json({
        success: false,
        message: 'No student admission record found for the provided identifier. Please check your Temporary Registration ID or Aadhaar number.',
        code: 'NOT_FOUND',
      });
    }

    const latestSub = student.subscriptions?.[0];
    const latestPay = student.payments?.[0];
    const activeEnrollment = student.enrollments?.[0];

    const admissionData = {
      studentId: student.studentId,
      fullName: student.fullName,
      fatherName: student.fatherName,
      motherName: student.motherName,
      dateOfBirth: student.dateOfBirth,
      gender: student.gender,
      address: student.address,
      mobile: student.mobile,
      aadhaarNo: student.aadhaarNo,
      email: student.user?.email,
      approvalStatus: student.approvalStatus,
      userStatus: student.user?.status,
      registeredAt: student.createdAt,
      branch: student.branch ? {
        id: student.branch.id,
        name: student.branch.name,
        branchCode: student.branch.branchCode,
        city: student.branch.city,
      } : null,
      classLevel: student.classLevel,
      course: student.course || activeEnrollment?.course ? {
        name: student.course?.name || activeEnrollment?.course?.name,
        code: student.course?.code || activeEnrollment?.course?.code,
        price: student.course?.price || activeEnrollment?.course?.price,
      } : null,
      batch: student.batch || activeEnrollment?.batch ? {
        name: student.batch?.name || activeEnrollment?.batch?.name,
        schedule: student.batch?.schedule || activeEnrollment?.batch?.schedule,
      } : null,
      tempSubscriptionId: latestSub?.id ? await generateTempSubscriptionId(latestSub.id) : null,
      subscriptionPlan: latestSub?.plan ? {
        name: latestSub.plan.name,
        price: latestSub.plan.price,
        durationDays: latestSub.plan.durationDays,
      } : null,
      subscriptionStatus: latestSub?.status || null,
      payment: latestPay ? {
        paymentReference: latestPay.paymentReference,
        amount: latestPay.amount,
        paymentMethod: latestPay.paymentMethod,
        transactionId: latestPay.transactionId,
        paymentDate: latestPay.paymentDate,
        status: latestPay.status,
      } : null,
    };

    return res.status(200).json({
      success: true,
      message: 'Admission details retrieved successfully.',
      data: admissionData,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  register,
  login,
  getMe,
  refreshToken,
  logout,
  forgotPassword,
  verifySecurityAnswer,
  resetPassword,
  trackAdmission,
};
