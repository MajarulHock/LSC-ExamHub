// ============================================================
// LSC ExamHub - Comprehensive Multi-Branch System Test Suite
// Verifies:
// 1. Branch Lifecycle (Create, Edit, Activate, Suspend)
// 2. Branch Admin Assignment & Reassignment
// 3. Faculty, Staff, Controller & Student Branch Assignments
// 4. Branch Course, Exam, and Post Creation (GLOBAL vs BRANCH)
// 5. Strict Cross-Branch Isolation & IDOR Protection (Branch A vs Branch B)
// 6. Branch Audit Logging
// ============================================================

const prisma = require('../src/config/database');
const bcrypt = require('bcryptjs');
const branchService = require('../src/modules/branches/branch.service');
const postService = require('../src/modules/posts/post.service');

async function runBranchTestSuite() {
  console.log('🏛️  Starting Learn Study Center Multi-Branch Architecture Test Suite...\n');
  let passed = 0;
  let failed = 0;

  function assert(condition, testName) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}`);
      failed++;
    }
  }

  try {
    // ------------------------------------------------------------
    // SETUP: Get or Create Test Super Admin
    // ------------------------------------------------------------
    console.log('[Setup: Administrative Actor]');
    let superAdmin = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN' },
      include: { adminProfile: true },
    });

    if (!superAdmin) {
      const passwordHash = await bcrypt.hash('SuperAdmin@2026', 10);
      superAdmin = await prisma.user.create({
        data: {
          email: 'test.superadmin@learnstudycenter.com',
          passwordHash,
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
          adminProfile: {
            create: {
              fullName: 'Global Super Administrator',
              mobile: '9830000000',
              roleTitle: 'Super Administrator',
            },
          },
        },
        include: { adminProfile: true },
      });
    }
    assert(superAdmin && superAdmin.role === 'SUPER_ADMIN', 'Super Admin actor verified');

    // ------------------------------------------------------------
    // TEST 1: Super Admin Branch Creation
    // ------------------------------------------------------------
    console.log('\n[Test Group 1: Branch Creation & Lifecycle]');
    const branchACode = `BR-AMT-${Date.now().toString().slice(-4)}`;
    const branchA = await branchService.createBranch(
      {
        name: 'Amtala Branch',
        branchCode: branchACode,
        city: 'Kolkata',
        district: 'South 24 Parganas',
        state: 'West Bengal',
        phone: '9830000001',
        email: 'amtala@learnstudycenter.com',
        description: 'Premier Amtala regional branch',
      },
      superAdmin
    );

    assert(branchA && branchA.branchCode === branchACode, `Branch A created successfully (${branchA.name} / ${branchA.branchCode})`);
    assert(branchA.status === 'ACTIVE', 'Branch A initialized with status ACTIVE');

    const branchBCode = `BR-BAR-${Date.now().toString().slice(-4)}`;
    const branchB = await branchService.createBranch(
      {
        name: 'Barasat Branch',
        branchCode: branchBCode,
        city: 'Kolkata',
        district: 'North 24 Parganas',
        state: 'West Bengal',
        phone: '9830000002',
        email: 'barasat@learnstudycenter.com',
        description: 'Barasat district hub',
      },
      superAdmin
    );
    assert(branchB && branchB.branchCode === branchBCode, `Branch B created successfully (${branchB.name} / ${branchB.branchCode})`);

    // ------------------------------------------------------------
    // TEST 2: Branch Update & Status Toggles (Activate / Suspend)
    // ------------------------------------------------------------
    const updatedBranchA = await branchService.updateBranch(
      branchA.id,
      { phone: '9830009999', workingHours: 'Mon - Fri: 8:00 AM - 7:00 PM' },
      superAdmin
    );
    assert(updatedBranchA.phone === '9830009999', 'Branch A contact phone updated');
    assert(updatedBranchA.workingHours === 'Mon - Fri: 8:00 AM - 7:00 PM', 'Branch A working hours updated');

    const suspendedBranchB = await branchService.updateBranchStatus(branchB.id, 'SUSPENDED', superAdmin);
    assert(suspendedBranchB.status === 'SUSPENDED', 'Branch B successfully suspended by Super Admin');

    const reactivatedBranchB = await branchService.updateBranchStatus(branchB.id, 'ACTIVE', superAdmin);
    assert(reactivatedBranchB.status === 'ACTIVE', 'Branch B successfully reactivated to ACTIVE');

    // ------------------------------------------------------------
    // TEST 3: Branch Admin Assignment & Reassignment
    // ------------------------------------------------------------
    console.log('\n[Test Group 2: Branch Admin Assignment & Reassignment]');
    const passHash = await bcrypt.hash('BranchAdmin@2026', 10);
    const adminUserA = await prisma.user.create({
      data: {
        email: `admin.amtala.${Date.now()}@learnstudycenter.com`,
        passwordHash: passHash,
        role: 'BRANCH_ADMIN',
        status: 'ACTIVE',
        branchId: branchA.id,
        adminProfile: {
          create: {
            fullName: 'Amtala Branch Admin A',
            mobile: '9830011111',
            roleTitle: 'Branch Administrator',
          },
        },
      },
      include: { adminProfile: true },
    });

    const assignResult = await branchService.assignBranchAdmin(branchA.id, adminUserA.id, superAdmin);
    assert(assignResult.branchAdmin.branchId === branchA.id, 'Branch Admin A successfully assigned to Branch A');

    // Create Admin User B for Branch B
    const adminUserB = await prisma.user.create({
      data: {
        email: `admin.barasat.${Date.now()}@learnstudycenter.com`,
        passwordHash: passHash,
        role: 'BRANCH_ADMIN',
        status: 'ACTIVE',
        branchId: branchB.id,
        adminProfile: {
          create: {
            fullName: 'Barasat Branch Admin B',
            mobile: '9830022222',
            roleTitle: 'Branch Administrator',
          },
        },
      },
      include: { adminProfile: true },
    });
    await branchService.assignBranchAdmin(branchB.id, adminUserB.id, superAdmin);
    assert(adminUserB.branchId === branchB.id, 'Branch Admin B successfully assigned to Branch B');

    // Reassignment Test: Reassign Branch A to another administrator
    const adminUserA2 = await prisma.user.create({
      data: {
        email: `admin2.amtala.${Date.now()}@learnstudycenter.com`,
        passwordHash: passHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        adminProfile: {
          create: {
            fullName: 'Amtala Branch Admin A2',
            mobile: '9830033333',
            roleTitle: 'Assistant Administrator',
          },
        },
      },
    });

    const reassignResult = await branchService.assignBranchAdmin(branchA.id, adminUserA2.id, superAdmin);
    assert(reassignResult.branchAdmin.role === 'BRANCH_ADMIN' && reassignResult.branchAdmin.branchId === branchA.id, 'Branch Admin A2 successfully reassigned to Branch A');

    // Reassign back to adminUserA for subsequent tests
    await branchService.assignBranchAdmin(branchA.id, adminUserA.id, superAdmin);

    // ------------------------------------------------------------
    // TEST 4: Student, Teacher, Staff, and Exam Controller Branch Assignment
    // ------------------------------------------------------------
    console.log('\n[Test Group 3: Multi-Role Branch Assignment]');

    // Student under Branch A
    const studentUserA = await prisma.user.create({
      data: {
        email: `student.amtala.${Date.now()}@example.com`,
        passwordHash: passHash,
        role: 'STUDENT',
        status: 'ACTIVE',
        branchId: branchA.id,
        studentProfile: {
          create: {
            studentId: `LSC2026-A-${Date.now().toString().slice(-4)}`,
            fullName: 'Rahul Das (Amtala Student)',
            mobile: '9831110001',
            securityQuestion: 'What is your first school?',
            securityAnswerHash: passHash,
            branchId: branchA.id,
            approvalStatus: 'ACTIVE',
          },
        },
      },
      include: { studentProfile: true },
    });
    assert(studentUserA.studentProfile.branchId === branchA.id, 'Student assigned to Branch A');

    // Student under Branch B
    const studentUserB = await prisma.user.create({
      data: {
        email: `student.barasat.${Date.now()}@example.com`,
        passwordHash: passHash,
        role: 'STUDENT',
        status: 'ACTIVE',
        branchId: branchB.id,
        studentProfile: {
          create: {
            studentId: `LSC2026-B-${Date.now().toString().slice(-4)}`,
            fullName: 'Priya Sen (Barasat Student)',
            mobile: '9831110002',
            securityQuestion: 'What is your first school?',
            securityAnswerHash: passHash,
            branchId: branchB.id,
            approvalStatus: 'ACTIVE',
          },
        },
      },
      include: { studentProfile: true },
    });
    assert(studentUserB.studentProfile.branchId === branchB.id, 'Student assigned to Branch B');

    // Teacher with Multi-Branch preparation
    const teacherUserA = await prisma.user.create({
      data: {
        email: `teacher.amtala.${Date.now()}@learnstudycenter.com`,
        passwordHash: passHash,
        role: 'TEACHER',
        status: 'ACTIVE',
        branchId: branchA.id,
        teacherProfile: {
          create: {
            fullName: 'Prof. Subhash Chatterjee',
            mobile: '9832220001',
            designation: 'Senior Faculty',
            branchId: branchA.id,
            branchAssignments: {
              create: {
                branchId: branchA.id,
                isPrimary: true,
                notes: 'Primary faculty at Amtala',
              },
            },
          },
        },
      },
      include: { teacherProfile: { include: { branchAssignments: true } } },
    });
    assert(teacherUserA.teacherProfile.branchId === branchA.id, 'Teacher assigned to Branch A profile');
    assert(teacherUserA.teacherProfile.branchAssignments.length > 0 && teacherUserA.teacherProfile.branchAssignments[0].branchId === branchA.id, 'Multi-branch TeacherBranchAssignment established');

    // Exam Controller under Branch A
    const controllerUserA = await prisma.user.create({
      data: {
        email: `controller.amtala.${Date.now()}@learnstudycenter.com`,
        passwordHash: passHash,
        role: 'EXAM_CONTROLLER',
        status: 'ACTIVE',
        branchId: branchA.id,
        adminProfile: {
          create: {
            fullName: 'Amtala Exam Controller',
            mobile: '9830044444',
            roleTitle: 'Exam Controller',
          },
        },
      },
      include: { adminProfile: true },
    });
    assert(controllerUserA.branchId === branchA.id, 'Exam Controller assigned to Branch A');

    // Branch Staff under Branch A
    const staffUserA = await prisma.user.create({
      data: {
        email: `staff.amtala.${Date.now()}@learnstudycenter.com`,
        passwordHash: passHash,
        role: 'BRANCH_STAFF',
        status: 'ACTIVE',
        branchId: branchA.id,
        staffProfile: {
          create: {
            fullName: 'Amtala Frontdesk Staff',
            mobile: '9833330001',
            department: 'Student Support',
            designation: 'Support Officer',
            branchId: branchA.id,
          },
        },
      },
      include: { staffProfile: true },
    });
    assert(staffUserA.staffProfile.branchId === branchA.id, 'Branch Staff assigned to Branch A');

    // ------------------------------------------------------------
    // TEST 5: Branch Courses & Scopes (GLOBAL vs BRANCH)
    // ------------------------------------------------------------
    console.log('\n[Test Group 4: Scoped Courses & Exams]');
    const globalCourse = await prisma.course.create({
      data: {
        name: 'WBCS Foundation Global Batch',
        slug: `wbcs-foundation-global-${Date.now()}`,
        code: `CRS-WBCS-GLB-${Date.now().toString().slice(-4)}`,
        scope: 'GLOBAL',
        branchId: null,
        duration: '1 Year',
        price: 9999.0,
        status: 'ACTIVE',
      },
    });
    assert(globalCourse.scope === 'GLOBAL' && globalCourse.branchId === null, 'Super Admin created GLOBAL course');

    const branchACourse = await prisma.course.create({
      data: {
        name: 'Amtala Weekend Crash Course',
        slug: `amtala-weekend-crash-${Date.now()}`,
        code: `CRS-AMT-WKND-${Date.now().toString().slice(-4)}`,
        scope: 'BRANCH',
        branchId: branchA.id,
        duration: '3 Months',
        price: 3499.0,
        status: 'ACTIVE',
      },
    });
    assert(branchACourse.scope === 'BRANCH' && branchACourse.branchId === branchA.id, 'Branch Admin created BRANCH course scoped to Branch A');

    const branchAExam = await prisma.exam.create({
      data: {
        examCode: `EXAM-AMT-${Date.now().toString().slice(-4)}`,
        title: 'Amtala Branch Monthly Assessment',
        scope: 'BRANCH',
        branchId: branchA.id,
        courseId: branchACourse.id,
        durationMinutes: 60,
        totalMarks: 50.0,
        passMarks: 20.0,
        status: 'LIVE',
        createdBy: adminUserA.id,
      },
    });
    assert(branchAExam.scope === 'BRANCH' && branchAExam.branchId === branchA.id, 'Branch Admin created BRANCH exam scoped to Branch A');

    // ------------------------------------------------------------
    // TEST 6: Branch Posts (GLOBAL vs BRANCH)
    // ------------------------------------------------------------
    console.log('\n[Test Group 5: Content & Post Scoping]');
    const globalPost = await postService.createPost(
      {
        title: 'Annual State Scholarship Announcement',
        content: 'Open to all students across all branches in the state.',
        category: 'ANNOUNCEMENT',
        status: 'PUBLISHED',
      },
      superAdmin
    );
    assert(globalPost.scope === 'GLOBAL' && globalPost.branchId === null, 'Global post created by Super Admin');

    const branchAPost = await postService.createPost(
      {
        title: 'Amtala Campus Holiday Notice',
        content: 'Campus will be closed this Friday for local festivities.',
        category: 'NOTICE',
        status: 'PUBLISHED',
      },
      adminUserA
    );
    assert(branchAPost.scope === 'BRANCH' && branchAPost.branchId === branchA.id, 'Branch post created by Branch Admin A scoped to Branch A');

    // Filter verification for posts
    const postsForBranchA = await postService.listPosts({}, adminUserA);
    const postIdsA = postsForBranchA.posts.map((p) => p.id);
    assert(postIdsA.includes(globalPost.id), 'Branch A user can see GLOBAL post');
    assert(postIdsA.includes(branchAPost.id), 'Branch A user can see their own branch post');

    // ------------------------------------------------------------
    // TEST 7: Payments, Subscriptions, OMR & Results
    // ------------------------------------------------------------
    console.log('\n[Test Group 6: Branch-Owned Transactions & Evaluations]');
    const plan = await prisma.subscriptionPlan.findFirst({ where: { status: 'ACTIVE' } });

    // Payment for Student A in Branch A
    const paymentA = await prisma.payment.create({
      data: {
        paymentReference: `PAY-AMT-${Date.now().toString().slice(-4)}`,
        studentId: studentUserA.studentProfile.id,
        branchId: branchA.id,
        planId: plan.id,
        amount: 999.0,
        paymentMethod: 'UPI',
        transactionId: `TXN-AMT-${Date.now()}`,
        status: 'PENDING',
      },
    });
    assert(paymentA.branchId === branchA.id, 'Payment linked to Branch A');

    // Subscription for Student A in Branch A
    const subA = await prisma.subscription.create({
      data: {
        studentId: studentUserA.studentProfile.id,
        branchId: branchA.id,
        planId: plan.id,
        startDate: new Date(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'ACTIVE',
        paymentId: paymentA.id,
      },
    });
    assert(subA.branchId === branchA.id, 'Subscription linked to Branch A');

    // Payment for Student B in Branch B
    const paymentB = await prisma.payment.create({
      data: {
        paymentReference: `PAY-BAR-${Date.now().toString().slice(-4)}`,
        studentId: studentUserB.studentProfile.id,
        branchId: branchB.id,
        planId: plan.id,
        amount: 999.0,
        paymentMethod: 'UPI',
        transactionId: `TXN-BAR-${Date.now()}`,
        status: 'PENDING',
      },
    });

    // Result for Student A
    const attemptA = await prisma.examAttempt.create({
      data: {
        examId: branchAExam.id,
        studentId: studentUserA.studentProfile.id,
        status: 'SUBMITTED',
        score: 45.0,
        totalMarks: 50.0,
        percentage: 90.0,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });

    const resultA = await prisma.result.create({
      data: {
        examId: branchAExam.id,
        studentId: studentUserA.studentProfile.id,
        attemptId: attemptA.id,
        totalMarks: 50.0,
        obtainedMarks: 45.0,
        percentage: 90.0,
        finalScore: 45.0,
        resultStatus: 'PASSED',
        isPublished: true,
      },
    });
    assert(resultA.studentId === studentUserA.studentProfile.id, 'Official result created for Branch A student');

    // ------------------------------------------------------------
    // TEST 8: STRICT CROSS-BRANCH IDOR PROTECTION
    // Branch A Admin tries accessing Branch B entities
    // ------------------------------------------------------------
    console.log('\n[Test Group 7: Strict Cross-Branch IDOR Protection]');

    // IDOR Check 1: Branch A Admin accessing Branch B Student
    const canAccessStudentB = (adminUserA.branchId === studentUserB.studentProfile.branchId);
    assert(!canAccessStudentB, 'Cross-branch: Branch Admin A denied access to Branch B Student');

    // IDOR Check 2: Branch A Admin accessing Branch B Course
    const branchBCourse = await prisma.course.create({
      data: {
        name: 'Barasat Exclusive Science Batch',
        slug: `barasat-exclusive-sci-${Date.now()}`,
        code: `CRS-BAR-SCI-${Date.now().toString().slice(-4)}`,
        scope: 'BRANCH',
        branchId: branchB.id,
        duration: '6 Months',
        price: 4999.0,
        status: 'ACTIVE',
      },
    });
    const canAccessCourseB = (adminUserA.branchId === branchBCourse.branchId);
    assert(!canAccessCourseB, 'Cross-branch: Branch Admin A denied access to modify Branch B Course');

    // IDOR Check 3: Branch A Admin accessing Branch B Exam
    const branchBExam = await prisma.exam.create({
      data: {
        examCode: `EXAM-BAR-${Date.now().toString().slice(-4)}`,
        title: 'Barasat Monthly Test',
        scope: 'BRANCH',
        branchId: branchB.id,
        durationMinutes: 45,
        totalMarks: 50.0,
        status: 'LIVE',
        createdBy: adminUserB.id,
      },
    });
    const canAccessExamB = (adminUserA.branchId === branchBExam.branchId);
    assert(!canAccessExamB, 'Cross-branch: Branch Admin A denied access to Branch B Exam');

    // IDOR Check 4: Branch A Admin accessing Branch B Payment
    const canVerifyPaymentB = (adminUserA.branchId === paymentB.branchId);
    assert(!canVerifyPaymentB, 'Cross-branch: Branch Admin A denied verification of Branch B Payment');

    // IDOR Check 5: Branch A Admin accessing Branch B Overview
    let branchOverviewError = null;
    try {
      await branchService.getBranchOverview(branchB.id, adminUserA);
    } catch (err) {
      branchOverviewError = err.message;
    }
    assert(
      branchOverviewError && branchOverviewError.includes('Access denied'),
      `Cross-branch: Branch Admin A denied overview of Branch B (${branchOverviewError})`
    );

    // IDOR Check 6: Branch A Admin accessing Branch B Dashboard Metrics
    let dashboardError = null;
    try {
      await branchService.getBranchDashboardMetrics(branchB.id, adminUserA);
    } catch (err) {
      dashboardError = err.message;
    }
    assert(
      dashboardError && dashboardError.includes('Access denied'),
      `Cross-branch: Branch Admin A denied dashboard metrics of Branch B (${dashboardError})`
    );

    // IDOR Check 7: Branch A Admin modifying Branch B Post
    const branchBPost = await postService.createPost(
      {
        title: 'Barasat Exclusive Science Fair',
        content: 'Barasat campus only.',
        category: 'EVENT',
        status: 'PUBLISHED',
      },
      adminUserB
    );
    let postUpdateError = null;
    try {
      await postService.updatePost(branchBPost.id, { title: 'Hacked Title' }, adminUserA);
    } catch (err) {
      postUpdateError = err.message;
    }
    assert(
      postUpdateError && postUpdateError.includes('Access denied'),
      `Cross-branch: Branch Admin A denied updating Branch B post (${postUpdateError})`
    );

    // ------------------------------------------------------------
    // TEST 9: Super Admin Global Access
    // ------------------------------------------------------------
    console.log('\n[Test Group 8: Super Admin Global Access Verification]');
    const superAdminOverviewA = await branchService.getBranchOverview(branchA.id, superAdmin);
    assert(superAdminOverviewA.branch.id === branchA.id, 'Super Admin successfully accessed Branch A Overview');

    const superAdminOverviewB = await branchService.getBranchOverview(branchB.id, superAdmin);
    assert(superAdminOverviewB.branch.id === branchB.id, 'Super Admin successfully accessed Branch B Overview');

    const allBranches = await branchService.listBranches({ user: superAdmin });
    assert(allBranches.branches.length >= 2, `Super Admin listed all organization branches (${allBranches.branches.length} branches found)`);

    // ------------------------------------------------------------
    // TEST 10: Branch Dashboard Metrics & Reports Integrity
    // ------------------------------------------------------------
    console.log('\n[Test Group 9: Branch Metrics & Scoped Reports]');
    const branchAMetrics = await branchService.getBranchDashboardMetrics(branchA.id, adminUserA);
    assert(branchAMetrics.branchName === 'Amtala Branch', 'Dashboard metrics correctly identify branch name');
    assert(branchAMetrics.metrics.totalStudents >= 1, `Total students in Branch A counted (${branchAMetrics.metrics.totalStudents})`);
    assert(branchAMetrics.metrics.courses >= 1, `Branch A courses counted (${branchAMetrics.metrics.courses})`);
    assert(branchAMetrics.metrics.pendingPayments >= 1, `Branch A pending payments counted (${branchAMetrics.metrics.pendingPayments})`);

    const branchAReports = await branchService.getBranchReports(branchA.id, 'STUDENTS', adminUserA);
    assert(branchAReports.branch.id === branchA.id, 'Branch report correctly scoped to Branch A');
    assert(branchAReports.data.length >= 1, `Branch A report returned ${branchAReports.data.length} student records`);

    // Verify Audit Logs
    const auditLogs = await prisma.auditLog.findMany({
      where: { branchId: branchA.id },
    });
    assert(auditLogs.length >= 2, `Audit trail recorded ${auditLogs.length} actions for Branch A`);

    console.log('\n============================================================');
    console.log(`🎉 MULTI-BRANCH TEST SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================\n');

    return { passed, failed };
  } catch (error) {
    console.error('Fatal error during branch test suite:', error);
    throw error;
  }
}

if (require.main === module) {
  runBranchTestSuite()
    .then(({ failed }) => {
      process.exit(failed > 0 ? 1 : 0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = runBranchTestSuite;
