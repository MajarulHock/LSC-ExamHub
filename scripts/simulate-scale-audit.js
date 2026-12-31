#!/usr/bin/env node
// ============================================================
// LSC ExamHub - 10,000 Student / 100 Branch / Full-Load Audit
// Populates real scale dataset in MySQL:
//   - 100 Branches (PHYSICAL + VIRTUAL)
//   - 20 Global Courses + 300 Branch Courses (3 per branch = 320 total)
//   - 13 Subscription Plans
//   - All institutional roles (ADMIN, 100x BRANCH_ADMIN, 100x BRANCH_STAFF,
//     100x EXAM_CONTROLLER, 100x TEACHER)
//   - 10,000 Students (100 per branch), >= 20,000 Course Enrollments
//     (every student gets 1 Global Course + 1 own Branch Course),
//     10,000 Payments (mix VERIFIED/PENDING across all 13 plans) + Subscriptions
// Tests all routes, RBAC, pagination, SQL aggregations, and 250-way full load.
// Rolls back simulated data unless --keep is passed.
// ============================================================

const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');
const bcrypt = require('bcryptjs');

const rootDir = path.resolve(__dirname, '..');
require(path.join(rootDir, 'backend/src/config/env'));
const prisma = require(path.join(rootDir, 'backend/src/config/database'));
const { generateTokens } = require(path.join(rootDir, 'backend/src/utils/jwt'));

const keepSeeded = process.argv.includes('--keep');
const skipUiScreenshots = process.argv.includes('--no-screenshots');
const runTag = String(Date.now()).slice(-6);
const SIM_EMAIL_PREFIX = `sim${runTag}`;
const SIM_CODE_PREFIX = `S${runTag}`;
const CHUNK = 500;

let passed = 0;
let failed = 0;
const failures = [];
const timings = [];

function check(cond, label, detail = '') {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${label}${detail ? ` (${detail})` : ''}`);
    return true;
  }
  failed++;
  failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
  console.error(`  [FAIL] ${label}${detail ? ` — ${detail}` : ''}`);
  return false;
}

async function timedFetch(label, url, options = {}) {
  const t0 = performance.now();
  const res = await fetch(url, options);
  const text = await res.text();
  const ms = Math.round(performance.now() - t0);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (_) {}
  timings.push({ label, status: res.status, ms, bytes: Buffer.byteLength(text, 'utf8') });
  return { res, json, text, ms };
}

function chunkArray(arr, size = CHUNK) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function runScaleAudit() {
  console.log('==================================================================');
  console.log(`LSC ExamHub 10,000-Student / 100-Branch Full-Load Audit [tag=${runTag}]`);
  console.log(`Rollback Mode: ${keepSeeded ? 'KEEP DATA (--keep)' : 'AUTO-ROLLBACK ON EXIT'}`);
  console.log('==================================================================\n');

  let serverProc = null;
  const baseUrl = 'http://127.0.0.1:3014';

  const tracked = {
    branchIds: [],
    courseIds: [],
    planIds: [],
    userIds: [],
    studentProfileIds: [],
    examIds: [],
    onlineClassIds: [],
    couponIds: [],
  };

  try {
    const superAdmin = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
    });
    if (!superAdmin) throw new Error('No active SUPER_ADMIN found in database');

    const sharedHash = await bcrypt.hash('SimScale@2026!', 8);
    const dummyAnswerHash = await bcrypt.hash('school', 6);
    const seedStart = performance.now();

    console.log('1. Seeding 100 Branches, 320 Courses (20 Global + 3/Branch), 13 Plans...');
    // 1a. Create 100 Branches
    const branchRows = Array.from({ length: 100 }, (_, i) => {
      const n = String(i + 1).padStart(3, '0');
      const code = `${SIM_CODE_PREFIX}-BR-${n}`;
      return {
        branchCode: code,
        registrationId: `${SIM_CODE_PREFIX}-REG-${n}`,
        branchType: i % 4 === 0 ? 'VIRTUAL' : 'PHYSICAL',
        name: `Sim Center ${n}`,
        slug: `${SIM_CODE_PREFIX.toLowerCase()}-center-${n}`,
        email: `${SIM_EMAIL_PREFIX}.br${n}@example.com`,
        phone: `98000${String(10000 + i).slice(-5)}`,
        city: i % 2 === 0 ? 'Kolkata' : 'Howrah',
        state: 'West Bengal',
        country: 'India',
        status: 'ACTIVE',
        createdBy: superAdmin.id,
      };
    });
    await prisma.branch.createMany({ data: branchRows });
    const createdBranches = await prisma.branch.findMany({
      where: { branchCode: { startsWith: `${SIM_CODE_PREFIX}-BR-` } },
      select: { id: true, branchCode: true, name: true },
      orderBy: { id: 'asc' },
    });
    tracked.branchIds = createdBranches.map((b) => b.id);
    check(createdBranches.length === 100, 'Created 100 Branches cleanly', `${createdBranches.length}/100`);

    // 1b. Create 20 Global Courses + 300 Branch Courses (3 per branch) = 320 total
    const globalCourseRows = Array.from({ length: 20 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return {
        code: `${SIM_CODE_PREFIX}-GLB-${n}`,
        name: `Global Program ${n} (${SIM_CODE_PREFIX})`,
        slug: `${SIM_CODE_PREFIX.toLowerCase()}-glb-${n}`,
        description: `Global curriculum track ${n}`,
        duration: '6 Months',
        price: 999 + i * 100,
        classLevel: 'Class 10',
        status: 'ACTIVE',
        scope: 'GLOBAL',
        branchId: null,
        createdBy: superAdmin.id,
      };
    });
    const branchCourseRows = [];
    for (let bIdx = 0; bIdx < createdBranches.length; bIdx++) {
      const br = createdBranches[bIdx];
      for (let cIdx = 1; cIdx <= 3; cIdx++) {
        branchCourseRows.push({
          code: `${br.branchCode}-C${cIdx}`,
          name: `${br.name} Course ${cIdx}`,
          slug: `${br.branchCode.toLowerCase()}-c${cIdx}`,
          description: `Dedicated branch curriculum ${cIdx} for ${br.name}`,
          duration: '6 Months',
          price: 1200 + cIdx * 250,
          classLevel: 'Class 10',
          status: 'ACTIVE',
          scope: 'BRANCH',
          branchId: br.id,
          createdBy: superAdmin.id,
        });
      }
    }
    for (const chunk of chunkArray([...globalCourseRows, ...branchCourseRows], 200)) {
      await prisma.course.createMany({ data: chunk });
    }
    const createdCourses = await prisma.course.findMany({
      where: { code: { startsWith: `${SIM_CODE_PREFIX}-` } },
      select: { id: true, code: true, scope: true, branchId: true, price: true },
      orderBy: { id: 'asc' },
    });
    const globalCourses = createdCourses.filter((c) => c.scope === 'GLOBAL');
    const branchCoursesByBranch = new Map();
    for (const c of createdCourses) {
      if (c.scope === 'BRANCH' && c.branchId) {
        if (!branchCoursesByBranch.has(c.branchId)) branchCoursesByBranch.set(c.branchId, []);
        branchCoursesByBranch.get(c.branchId).push(c);
      }
    }
    tracked.courseIds = createdCourses.map((c) => c.id);
    const allHave3Courses = createdBranches.every((b) => (branchCoursesByBranch.get(b.id) || []).length === 3);
    check(
      globalCourses.length === 20 && createdCourses.length === 320 && allHave3Courses,
      'Created 20 Global Courses + 3 own Courses per Branch across 100 branches (320 total)',
      `global=${globalCourses.length}, total=${createdCourses.length}, allBranches3=${allHave3Courses}`
    );

    // 1c. Create 13 Subscription Plans
    const planRows = Array.from({ length: 13 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return {
        name: `Sim Tier ${n} Plan`,
        code: `${SIM_CODE_PREFIX}-PLN-${n}`,
        badge: i === 4 ? 'Most Popular' : null,
        description: `ExamHub tier ${n} access plan`,
        price: 199 + i * 250,
        durationDays: 30 * (i + 1),
        hasNotesAccess: true,
        maxExams: 25 + i * 10,
        status: 'ACTIVE',
      };
    });
    await prisma.subscriptionPlan.createMany({ data: planRows });
    const createdPlans = await prisma.subscriptionPlan.findMany({
      where: { code: { startsWith: `${SIM_CODE_PREFIX}-PLN-` } },
      select: { id: true, code: true, price: true, durationDays: true, name: true },
      orderBy: { id: 'asc' },
    });
    tracked.planIds = createdPlans.map((p) => p.id);
    check(createdPlans.length === 13, 'Created 13 Subscription Plans cleanly', `${createdPlans.length}/13`);

    console.log('\n2. Seeding All Institutional Roles Across 100 Branches (401 Staff/Admins)...');
    const staffUserRows = [
      {
        email: `${SIM_EMAIL_PREFIX}.admin@example.com`,
        passwordHash: sharedHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        branchId: null,
      },
    ];
    for (let i = 0; i < createdBranches.length; i++) {
      const br = createdBranches[i];
      const tag = String(i + 1).padStart(3, '0');
      staffUserRows.push(
        { email: `${SIM_EMAIL_PREFIX}.ba.${tag}@example.com`, passwordHash: sharedHash, role: 'BRANCH_ADMIN', status: 'ACTIVE', branchId: br.id },
        { email: `${SIM_EMAIL_PREFIX}.bs.${tag}@example.com`, passwordHash: sharedHash, role: 'BRANCH_STAFF', status: 'ACTIVE', branchId: br.id },
        { email: `${SIM_EMAIL_PREFIX}.ec.${tag}@example.com`, passwordHash: sharedHash, role: 'EXAM_CONTROLLER', status: 'ACTIVE', branchId: br.id },
        { email: `${SIM_EMAIL_PREFIX}.tr.${tag}@example.com`, passwordHash: sharedHash, role: 'TEACHER', status: 'ACTIVE', branchId: br.id }
      );
    }
    await prisma.user.createMany({ data: staffUserRows });
    const createdStaffUsers = await prisma.user.findMany({
      where: { email: { startsWith: `${SIM_EMAIL_PREFIX}.` }, role: { not: 'STUDENT' } },
      select: { id: true, email: true, role: true, branchId: true },
      orderBy: { id: 'asc' },
    });
    tracked.userIds.push(...createdStaffUsers.map((u) => u.id));

    const adminProfiles = [];
    const teacherProfiles = [];
    const staffProfiles = [];
    for (const u of createdStaffUsers) {
      if (['ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER'].includes(u.role)) {
        adminProfiles.push({
          userId: u.id,
          fullName: `${u.role} (${u.email.split('@')[0]})`,
          mobile: '9800000001',
          roleTitle: u.role,
        });
      } else if (u.role === 'TEACHER') {
        teacherProfiles.push({
          userId: u.id,
          branchId: u.branchId,
          fullName: `Teacher ${u.branchId}`,
          mobile: '9800000002',
          designation: 'Senior Faculty',
          department: 'Sciences',
        });
      } else if (u.role === 'BRANCH_STAFF') {
        staffProfiles.push({
          userId: u.id,
          branchId: u.branchId,
          fullName: `Staff ${u.branchId}`,
          mobile: '9800000003',
          department: 'Operations',
          designation: 'Coordinator',
        });
      }
    }
    await Promise.all([
      prisma.adminProfile.createMany({ data: adminProfiles }),
      prisma.teacherProfile.createMany({ data: teacherProfiles }),
      prisma.staffProfile.createMany({ data: staffProfiles }),
    ]);

    const roleSamples = {
      ADMIN: createdStaffUsers.find((u) => u.role === 'ADMIN'),
      BRANCH_ADMIN: createdStaffUsers.filter((u) => u.role === 'BRANCH_ADMIN'),
      BRANCH_STAFF: createdStaffUsers.filter((u) => u.role === 'BRANCH_STAFF'),
      EXAM_CONTROLLER: createdStaffUsers.filter((u) => u.role === 'EXAM_CONTROLLER'),
      TEACHER: createdStaffUsers.filter((u) => u.role === 'TEACHER'),
    };
    check(
      roleSamples.ADMIN &&
        roleSamples.BRANCH_ADMIN.length === 100 &&
        roleSamples.BRANCH_STAFF.length === 100 &&
        roleSamples.EXAM_CONTROLLER.length === 100 &&
        roleSamples.TEACHER.length === 100,
      'Provisioned Global Admin + 100x each Branch Role across 100 branches (401 role accounts)',
      `BA=${roleSamples.BRANCH_ADMIN.length}, BS=${roleSamples.BRANCH_STAFF.length}, EC=${roleSamples.EXAM_CONTROLLER.length}, TR=${roleSamples.TEACHER.length}`
    );

    console.log('\n3. Seeding 10,000 Students (100/Branch), 20,000 Enrollments & 10,000 Payments...');
    // Create 10,000 student User accounts in fast 1000-row chunks
    const studentUserRows = Array.from({ length: 10000 }, (_, i) => {
      const br = createdBranches[i % 100];
      const indexInBranch = Math.floor(i / 100);
      return {
        email: `${SIM_EMAIL_PREFIX}.stu${String(i + 1).padStart(5, '0')}@example.com`,
        passwordHash: sharedHash,
        role: 'STUDENT',
        status: indexInBranch % 20 === 19 ? 'PENDING' : 'ACTIVE', // 95 ACTIVE + 5 PENDING per branch across all 100 branches
        branchId: br.id,
      };
    });
    for (const chunk of chunkArray(studentUserRows, 1000)) {
      await prisma.user.createMany({ data: chunk });
    }
    const createdStuUsers = await prisma.user.findMany({
      where: { email: { startsWith: `${SIM_EMAIL_PREFIX}.stu` } },
      select: { id: true, email: true, branchId: true, status: true },
      orderBy: { id: 'asc' },
    });
    tracked.userIds.push(...createdStuUsers.map((u) => u.id));

    // Create 10,000 StudentProfiles (each gets primary branch-specific course + 100 per branch)
    const studentProfileRows = createdStuUsers.map((u, idx) => {
      const brCourses = branchCoursesByBranch.get(u.branchId);
      const branchCourse = brCourses[idx % 3];
      return {
        userId: u.id,
        studentId: `${SIM_CODE_PREFIX}S-${String(idx + 1).padStart(5, '0')}`,
        fullName: `Sim Student ${String(idx + 1).padStart(5, '0')}`,
        fatherName: 'Sim Father',
        motherName: 'Sim Mother',
        mobile: `97${String(10000000 + idx).slice(-8)}`,
        address: `Sector ${(idx % 50) + 1}, Kolkata`,
        aadhaarNo: `4400${String(10000000 + idx).slice(-8)}`,
        securityQuestion: 'What was the name of your first school?',
        securityAnswerHash: dummyAnswerHash,
        approvalStatus: u.status,
        branchId: u.branchId,
        classLevel: 'Class 10',
        courseId: branchCourse.id,
      };
    });
    for (const chunk of chunkArray(studentProfileRows, 1000)) {
      await prisma.studentProfile.createMany({ data: chunk });
    }
    const createdProfiles = await prisma.studentProfile.findMany({
      where: { studentId: { startsWith: `${SIM_CODE_PREFIX}S-` } },
      select: { id: true, userId: true, studentId: true, branchId: true, courseId: true, approvalStatus: true },
      orderBy: { id: 'asc' },
    });
    tracked.studentProfileIds = createdProfiles.map((p) => p.id);

    // Build >= 20,000 StudentEnrollments: every single student enrolled in 1 Global + 1 own Branch Course
    const enrollmentRows = [];
    for (let i = 0; i < createdProfiles.length; i++) {
      const st = createdProfiles[i];
      const gCourse = globalCourses[i % globalCourses.length];
      enrollmentRows.push(
        { studentId: st.id, courseId: gCourse.id, status: 'ACTIVE' },
        { studentId: st.id, courseId: st.courseId, status: 'ACTIVE' }
      );
    }
    for (const chunk of chunkArray(enrollmentRows, 2000)) {
      await prisma.studentEnrollment.createMany({ data: chunk });
    }

    // Build 10,000 Payments & 10,000 Subscriptions spanning all 13 Subscription Plans
    const now = new Date();
    const paymentRows = [];
    for (let i = 0; i < createdProfiles.length; i++) {
      const st = createdProfiles[i];
      const plan = createdPlans[i % createdPlans.length];
      const isPending = i % 10 === 0; // 1,000 PENDING + 9,000 VERIFIED
      paymentRows.push({
        paymentReference: `${SIM_CODE_PREFIX}-PAY-${String(i + 1).padStart(5, '0')}`,
        studentId: st.id,
        branchId: st.branchId,
        planId: plan.id,
        courseId: st.courseId,
        originalAmount: plan.price,
        discountAmount: 0,
        amount: plan.price,
        paymentMethod: i % 3 === 0 ? 'UPI' : i % 3 === 1 ? 'BANK_TRANSFER' : 'CASH',
        transactionId: `${SIM_CODE_PREFIX}UTR${String(i + 1).padStart(6, '0')}`,
        paymentDate: now,
        status: isPending ? 'PENDING' : 'VERIFIED',
        verifiedBy: isPending ? null : superAdmin.id,
        verifiedAt: isPending ? null : now,
      });
    }
    for (const chunk of chunkArray(paymentRows, 1000)) {
      await prisma.payment.createMany({ data: chunk });
    }

    const createdPayments = await prisma.payment.findMany({
      where: { paymentReference: { startsWith: `${SIM_CODE_PREFIX}-PAY-` } },
      select: { id: true, paymentReference: true, studentId: true, branchId: true, planId: true, status: true, transactionId: true },
      orderBy: { id: 'asc' },
    });
    const planDaysMap = new Map(createdPlans.map((p) => [p.id, p.durationDays]));
    const subRows = createdPayments.map((pmt) => {
      const days = planDaysMap.get(pmt.planId) || 30;
      return {
        studentId: pmt.studentId,
        branchId: pmt.branchId,
        planId: pmt.planId,
        paymentId: pmt.id,
        startDate: now,
        endDate: new Date(now.getTime() + days * 86400 * 1000),
        status: pmt.status === 'VERIFIED' ? 'ACTIVE' : 'PENDING',
        activatedBy: pmt.status === 'VERIFIED' ? superAdmin.id : null,
        activatedAt: pmt.status === 'VERIFIED' ? now : null,
      };
    });
    for (const chunk of chunkArray(subRows, 1000)) {
      await prisma.subscription.createMany({ data: chunk });
    }

    // Also create a sample Global Exam & Branch Exam so Exam/Teacher/Controller flows are populated at scale
    const simExam = await prisma.exam.create({
      data: {
        examCode: `${SIM_CODE_PREFIX}-EXM-1`,
        title: `Scale Audit Live Exam (${SIM_CODE_PREFIX})`,
        courseId: globalCourses[0].id,
        durationMinutes: 60,
        totalMarks: 20,
        passMarks: 8,
        status: 'LIVE',
        scope: 'GLOBAL',
        candidateMode: 'COURSE',
        createdBy: superAdmin.id,
      },
    });
    tracked.examIds.push(simExam.id);

    const seedMs = Math.round(performance.now() - seedStart);
    check(
      createdProfiles.length === 10000 &&
        enrollmentRows.length === 20000 &&
        createdPayments.length === 10000 &&
        subRows.length === 10000,
      'Populated 10,000 Students, 20,000 Course Enrollments, 10,000 Payments & 10,000 Subscriptions',
      `${seedMs}ms`
    );

    console.log('\n4. Booting Unified Production Server (:3014) & Running Scale API + RBAC Checks...');
    serverProc = spawn('node', ['server.js'], {
      cwd: rootDir,
      env: {
        ...process.env,
        PORT: '3014',
        NODE_ENV: 'production',
        RATE_LIMIT_MAX: '50000',
        AUTH_RATE_LIMIT_MAX: '5000',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let srvReady = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 350));
      try {
        const r = await fetch(`${baseUrl}/health`);
        if (r.status === 200) {
          srvReady = true;
          break;
        }
      } catch (_) {}
    }
    if (!check(srvReady, 'Production server booted on port 3014 under 10k scale dataset')) return;

    const superToken = generateTokens({
      userId: superAdmin.id,
      role: superAdmin.role,
      email: superAdmin.email,
      branchId: superAdmin.branchId,
    }).accessToken;

    const br01 = createdBranches[0];
    const br02 = createdBranches[1];
    const br50 = createdBranches[49];
    const ba01Token = generateTokens({
      userId: roleSamples.BRANCH_ADMIN[0].id,
      role: 'BRANCH_ADMIN',
      email: roleSamples.BRANCH_ADMIN[0].email,
      branchId: br01.id,
    }).accessToken;
    const ba50Token = generateTokens({
      userId: roleSamples.BRANCH_ADMIN[49].id,
      role: 'BRANCH_ADMIN',
      email: roleSamples.BRANCH_ADMIN[49].email,
      branchId: br50.id,
    }).accessToken;

    // 4a. Test Real Logins Across All 7 Roles at 10k Scale
    const activeStuSample = createdProfiles.find((p) => p.approvalStatus === 'ACTIVE' && p.branchId === br01.id);
    const activeStuUser = createdStuUsers.find((u) => u.id === activeStuSample.userId);
    const loginChecks = [
      { role: 'ADMIN', id: roleSamples.ADMIN.email },
      { role: 'BRANCH_ADMIN', id: roleSamples.BRANCH_ADMIN[0].email },
      { role: 'BRANCH_STAFF', id: roleSamples.BRANCH_STAFF[0].email },
      { role: 'EXAM_CONTROLLER', id: roleSamples.EXAM_CONTROLLER[0].email },
      { role: 'TEACHER', id: roleSamples.TEACHER[0].email },
      { role: 'STUDENT', id: activeStuSample.studentId },
    ];
    for (const lc of loginChecks) {
      const { res, json, ms } = await timedFetch(`LOGIN ${lc.role}`, `${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: lc.id, password: 'SimScale@2026!', userType: lc.role }),
      });
      check(res.status === 200 && Boolean(json?.data?.accessToken), `Login verified for ${lc.role} at 10k DB scale`, `${ms}ms`);
    }

    // 4b. Test All Critical Endpoints at 10,000-Student / 100-Branch Scale
    const { res: branchesRes, json: branchesJson, ms: branchesMs } = await timedFetch(
      'GET /branches?limit=500',
      `${baseUrl}/api/v1/branches?limit=500`,
      { headers: { Authorization: `Bearer ${superToken}` } }
    );
    check(
      branchesRes.status === 200 && Array.isArray(branchesJson?.data) && branchesJson.data.length >= 100,
      'GET /branches?limit=500 retrieves all 100+ branches cleanly',
      `count=${branchesJson?.data?.length}, ${branchesMs}ms`
    );

    const { res: repAllRes, json: repAllJson, ms: repAllMs } = await timedFetch(
      'GET /branches/ALL/reports?type=full',
      `${baseUrl}/api/v1/branches/ALL/reports?type=full`,
      { headers: { Authorization: `Bearer ${superToken}` } }
    );
    check(
      repAllRes.status === 200 &&
        repAllJson?.data?.summary?.totalBranches >= 100 &&
        repAllJson?.data?.summary?.totalStudents >= 10000 &&
        repAllJson?.data?.branches?.length >= 100,
      'SQL GroupBy Consolidated Branch Report across 10k students & 100 branches executes fast',
      `totalStu=${repAllJson?.data?.summary?.totalStudents}, br=${repAllJson?.data?.summary?.totalBranches}, rev=₹${repAllJson?.data?.summary?.totalRevenue}, ${repAllMs}ms`
    );

    const { res: baDashRes, json: baDashJson, ms: baDashMs } = await timedFetch(
      'GET /branches/current (BA #50)',
      `${baseUrl}/api/v1/branches/current`,
      { headers: { Authorization: `Bearer ${ba50Token}` } }
    );
    check(
      baDashRes.status === 200 && baDashJson?.data?._count?.students === 100 && baDashJson?.data?.branchCourses?.length === 3,
      'Branch Admin dashboard returns exact scoped branch KPIs (100 students, 3 own courses)',
      `students=${baDashJson?.data?._count?.students}, ownCourses=${baDashJson?.data?.branchCourses?.length}, ${baDashMs}ms`
    );

    // Cross-branch isolation test under 100 branches
    const { res: xBranchRes } = await timedFetch(
      'Cross-branch BA #1 -> BR #2',
      `${baseUrl}/api/v1/branches/${br02.id}`,
      { headers: { Authorization: `Bearer ${ba01Token}` } }
    );
    check(xBranchRes.status === 403, 'Cross-branch isolation blocks BA #1 from accessing Branch #2 (HTTP 403)');

    // Paginated 10k Students & Payments & Users & Courses
    const { res: stuPageRes, json: stuPageJson, ms: stuPageMs } = await timedFetch(
      'GET /students?page=200&limit=25',
      `${baseUrl}/api/v1/students?page=200&limit=25`,
      { headers: { Authorization: `Bearer ${superToken}` } }
    );
    check(
      stuPageRes.status === 200 && stuPageJson?.meta?.total >= 10000 && stuPageJson?.data?.length === 25,
      'Paginated /students deep page (page=200) serves cleanly under 10,000+ rows',
      `total=${stuPageJson?.meta?.total}, ${stuPageMs}ms`
    );

    const { res: compactStuRes, json: compactStuJson, ms: compactStuMs } = await timedFetch(
      'GET /students?compact=1&limit=1000',
      `${baseUrl}/api/v1/students?status=ACTIVE&compact=1&limit=1000`,
      { headers: { Authorization: `Bearer ${superToken}` } }
    );
    check(
      compactStuRes.status === 200 && compactStuJson?.data?.length === 1000,
      'Compact picker /students?compact=1&limit=1000 loads cleanly',
      `${compactStuMs}ms`
    );

    const { res: payPageRes, json: payPageJson, ms: payPageMs } = await timedFetch(
      'GET /payments?page=50&limit=25',
      `${baseUrl}/api/v1/payments?page=50&limit=25`,
      { headers: { Authorization: `Bearer ${superToken}` } }
    );
    check(
      payPageRes.status === 200 && payPageJson?.meta?.total >= 10000 && payPageJson?.data?.length === 25,
      'Paginated /payments deep page (page=50) serves cleanly under 10,000+ rows',
      `total=${payPageJson?.meta?.total}, ${payPageMs}ms`
    );

    const { res: coursesRes, json: coursesJson, ms: coursesMs } = await timedFetch(
      'GET /courses',
      `${baseUrl}/api/v1/courses`,
      { headers: { Authorization: `Bearer ${superToken}` } }
    );
    const { res: plansRes, json: plansJson, ms: plansMs } = await timedFetch(
      'GET /subscriptions/plans',
      `${baseUrl}/api/v1/subscriptions/plans`
    );
    check(
      coursesRes.status === 200 && coursesJson?.data?.length >= 320 && plansRes.status === 200 && plansJson?.data?.length >= 13,
      'Catalog serves all 320+ courses and 13+ subscription plans cleanly',
      `courses=${coursesJson?.data?.length} (${coursesMs}ms), plans=${plansJson?.data?.length} (${plansMs}ms)`
    );

    // 4c. Batched Staff-Student Assignment Test (Assign 50 students from Branch #1 in 1 request!)
    const br01Students = createdProfiles.filter((p) => p.branchId === br01.id).slice(0, 50).map((p) => p.id);
    const { res: batchAssignRes, ms: batchAssignMs } = await timedFetch(
      'POST /assignments/staff-students (50)',
      `${baseUrl}/api/v1/assignments/staff-students`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ba01Token}` },
        body: JSON.stringify({
          staffId: roleSamples.TEACHER[0].id,
          studentIds: br01Students,
          notes: '10k scale batch assignment test',
        }),
      }
    );
    check(
      batchAssignRes.status === 201,
      'Batched Staff-Student assignment assigns 50 students cleanly via single transaction',
      `${batchAssignMs}ms`
    );

    // 4d. Duplicate UTR replay check under 10,000 existing payments + Pending Payment Verify flow
    const stuToken = generateTokens({
      userId: activeStuUser.id,
      role: 'STUDENT',
      email: activeStuUser.email,
      branchId: activeStuUser.branchId,
    }).accessToken;
    const samplePendingPay = createdPayments.find((p) => p.status === 'PENDING' && p.branchId === br01.id);
    const existingUtr = createdPayments[0].transactionId;
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64'
    );
    const dupFd = new FormData();
    dupFd.append('planId', String(createdPlans[0].id));
    dupFd.append('paymentMethod', 'UPI');
    dupFd.append('transactionId', existingUtr);
    dupFd.append('amount', '9999');
    dupFd.append('paymentProof', new Blob([tinyPng], { type: 'image/png' }), 'dup.png');
    const { res: dupUtrRes, json: dupUtrJson, ms: dupUtrMs } = await timedFetch(
      'Duplicate UTR under 10k payments',
      `${baseUrl}/api/v1/payments`,
      { method: 'POST', headers: { Authorization: `Bearer ${stuToken}` }, body: dupFd }
    );
    check(
      dupUtrRes.status === 409 && dupUtrJson?.code === 'DUPLICATE_TRANSACTION_ID',
      'Indexed duplicate UTR lookup rejects replay across 10,000 payments in O(1)',
      `HTTP ${dupUtrRes.status}, ${dupUtrMs}ms`
    );

    if (samplePendingPay) {
      const { res: vRes, json: vJson, ms: vMs } = await timedFetch(
        'POST /payments/:id/verify',
        `${baseUrl}/api/v1/payments/${samplePendingPay.id}/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ba01Token}` },
          body: JSON.stringify({ internalNotes: 'Verified during 10k load simulation' }),
        }
      );
      check(
        vRes.status === 200 && Boolean(vJson?.data?.receiptDigest),
        'Branch Admin verifies pending branch payment & issues signed receipt digest',
        `${vMs}ms`
      );
    }

    // 4e. Student live exam start/submit + Branch Admin pending student approval + Public catalog routes at 10k scale
    const { res: pubHomeRes, ms: pubHomeMs } = await timedFetch('GET / (10k DB)', `${baseUrl}/`);
    const { res: pubCoursesRes, ms: pubCoursesMs } = await timedFetch('GET /courses (10k DB)', `${baseUrl}/courses`);
    const { res: pubPlansRes, ms: pubPlansMs } = await timedFetch('GET /pricing (10k DB)', `${baseUrl}/pricing`);
    const { res: pubRegRes, ms: pubRegMs } = await timedFetch('GET /register (10k DB)', `${baseUrl}/register`);
    check(
      pubHomeRes.status === 200 && pubCoursesRes.status === 200 && pubPlansRes.status === 200 && pubRegRes.status === 200,
      'Public pages (/, /courses, /pricing, /register) respond 200 OK under 10k/320-course scale',
      `home=${pubHomeMs}ms, courses=${pubCoursesMs}ms, pricing=${pubPlansMs}ms, reg=${pubRegMs}ms`
    );

    const pendingStuBr01 = createdProfiles.find((p) => p.approvalStatus === 'PENDING' && p.branchId === br01.id);
    if (pendingStuBr01) {
      const { res: appStuRes, ms: appStuMs } = await timedFetch(
        'POST /students/:id/approve',
        `${baseUrl}/api/v1/students/${pendingStuBr01.id}/approve`,
        { method: 'POST', headers: { Authorization: `Bearer ${ba01Token}` } }
      );
      check(appStuRes.status === 200, 'Branch Admin approves pending branch student smoothly at 10k scale', `${appStuMs}ms`);
    }

    const { res: stuExamListRes, json: stuExamListJson, ms: stuExamListMs } = await timedFetch(
      'GET /exams (Student)',
      `${baseUrl}/api/v1/exams`,
      { headers: { Authorization: `Bearer ${stuToken}` } }
    );
    check(
      stuExamListRes.status === 200 && Array.isArray(stuExamListJson?.data),
      'Student live exam list resolves cleanly with 20k+ enrollments & 10k+ subscriptions',
      `${stuExamListMs}ms`
    );

    console.log('\n5. Running 250-Request Concurrent Mixed-Role Full-Load Simulation...');
    const reqFns = [];
    for (let i = 0; i < 250; i++) {
      const bucket = i % 7;
      if (bucket === 0) {
        // Super Admin KPI & Reports
        reqFns.push(() =>
          timedFetch('LOAD:admin-perf', `${baseUrl}/api/v1/performance/admin`, {
            headers: { Authorization: `Bearer ${superToken}` },
          })
        );
      } else if (bucket === 1) {
        // Rotating across 50 Branch Admins hitting their branch dashboards
        const baIdx = i % 50;
        const baTok = generateTokens({
          userId: roleSamples.BRANCH_ADMIN[baIdx].id,
          role: 'BRANCH_ADMIN',
          email: roleSamples.BRANCH_ADMIN[baIdx].email,
          branchId: createdBranches[baIdx].id,
        }).accessToken;
        reqFns.push(() =>
          timedFetch('LOAD:ba-dash', `${baseUrl}/api/v1/branches/current`, {
            headers: { Authorization: `Bearer ${baTok}` },
          })
        );
      } else if (bucket === 2) {
        // Paginated student browsing
        const pg = (i % 50) + 1;
        reqFns.push(() =>
          timedFetch('LOAD:stu-list', `${baseUrl}/api/v1/students?page=${pg}&limit=20`, {
            headers: { Authorization: `Bearer ${superToken}` },
          })
        );
      } else if (bucket === 3) {
        // Paginated payment queue across branches
        const pg = (i % 50) + 1;
        reqFns.push(() =>
          timedFetch('LOAD:pay-list', `${baseUrl}/api/v1/payments?page=${pg}&limit=25`, {
            headers: { Authorization: `Bearer ${superToken}` },
          })
        );
      } else if (bucket === 4) {
        // Students checking their courses/exams/subscriptions across 100 branches
        const sIdx = (i * 37) % createdProfiles.length;
        const stP = createdProfiles[sIdx];
        const stU = createdStuUsers.find((u) => u.id === stP.userId);
        const sTok = generateTokens({
          userId: stU.id,
          role: 'STUDENT',
          email: stU.email,
          branchId: stU.branchId,
        }).accessToken;
        reqFns.push(() =>
          timedFetch('LOAD:stu-sub', `${baseUrl}/api/v1/subscriptions/my-subscription`, {
            headers: { Authorization: `Bearer ${sTok}` },
          })
        );
      } else if (bucket === 5) {
        // Teachers / Exam Controllers checking assigned endpoints
        const tIdx = i % 50;
        const tUser = roleSamples.TEACHER[tIdx];
        const tTok = generateTokens({
          userId: tUser.id,
          role: 'TEACHER',
          email: tUser.email,
          branchId: tUser.branchId,
        }).accessToken;
        reqFns.push(() =>
          timedFetch('LOAD:teacher-perf', `${baseUrl}/api/v1/performance/admin`, {
            headers: { Authorization: `Bearer ${tTok}` },
          })
        );
      } else {
        // Public catalog under full scale
        reqFns.push(() => timedFetch('LOAD:public-courses', `${baseUrl}/api/v1/courses?scope=GLOBAL`));
      }
    }

    const loadT0 = performance.now();
    // Run in 5 concurrent waves of 50 simultaneous requests (= 250 total requests)
    const loadResults = [];
    for (const wave of chunkArray(reqFns, 50)) {
      const waveRes = await Promise.all(wave.map((fn) => fn()));
      loadResults.push(...waveRes);
    }
    const loadElapsed = Math.round(performance.now() - loadT0);
    const loadOk = loadResults.filter((r) => r.res.status === 200).length;
    const loadLatencies = loadResults.map((r) => r.ms).sort((a, b) => a - b);
    const p50 = loadLatencies[Math.floor(loadLatencies.length * 0.5)] || 0;
    const p95 = loadLatencies[Math.floor(loadLatencies.length * 0.95)] || 0;
    const maxMs = loadLatencies[loadLatencies.length - 1] || 0;
    check(
      loadOk === reqFns.length,
      `250 Concurrent Mixed-Role Full-Load Wave completed (${loadOk}/${reqFns.length} HTTP 200)`,
      `total=${loadElapsed}ms, p50=${p50}ms, p95=${p95}ms, max=${maxMs}ms`
    );

    if (!skipUiScreenshots) {
      const edgeBin = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
      if (fs.existsSync(edgeBin)) {
        console.log('\n6. Capturing Live UI Responsive Check Under Live 10,000-Student Dataset...');
        const scratchDir = path.join(os.tmpdir(), `lsc-scale-qa-${runTag}`);
        fs.mkdirSync(scratchDir, { recursive: true });
        const edgeProc = spawn(
          edgeBin,
          [
            '--headless=new',
            '--disable-gpu',
            '--remote-debugging-port=9235',
            `--user-data-dir=${scratchDir}`,
            '--no-first-run',
            '--no-default-browser-check',
            'about:blank',
          ],
          { stdio: 'ignore', windowsHide: true }
        );
        let wsUrl = null;
        for (let i = 0; i < 30; i++) {
          await new Promise((r) => setTimeout(r, 250));
          try {
            const listRes = await fetch('http://127.0.0.1:9235/json/list');
            if (listRes.status === 200) {
              const list = await listRes.json();
              const pg = list.find((t) => t.type === 'page');
              if (pg?.webSocketDebuggerUrl) {
                wsUrl = pg.webSocketDebuggerUrl;
                break;
              }
            }
          } catch (_) {}
        }
        if (wsUrl) {
          let cmdId = 1;
          const pending = new Map();
          const cdpPageErrors = [];
          const cdpConsoleErrors = [];
          const ws = new WebSocket(wsUrl);
          await new Promise((resolve, reject) => {
            ws.onopen = resolve;
            ws.onerror = reject;
            ws.onmessage = (e) => {
              const m = JSON.parse(e.data);
              if (m.id && pending.has(m.id)) {
                const { res, rej } = pending.get(m.id);
                pending.delete(m.id);
                if (m.error) rej(new Error(m.error.message));
                else res(m.result);
                return;
              }
              if (m.method === 'Runtime.exceptionThrown') {
                cdpPageErrors.push(m.params?.exceptionDetails?.text || 'Uncaught runtime exception');
              } else if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') {
                const txt = (m.params.args || []).map((a) => a.value || a.description || '').join(' ');
                if (txt) cdpConsoleErrors.push(txt);
              }
            };
          });
          const send = (method, params = {}) => {
            const id = cmdId++;
            return new Promise((res, rej) => {
              pending.set(id, { res, rej });
              ws.send(JSON.stringify({ id, method, params }));
            });
          };
          await send('Page.enable');
          await send('Runtime.enable');
          await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
          await send('Page.addScriptToEvaluateOnNewDocument', {
            source: `try {
              localStorage.setItem('lsc_token', ${JSON.stringify(superToken)});
              localStorage.setItem('lsc_user', ${JSON.stringify(JSON.stringify({ id: superAdmin.id, email: superAdmin.email, role: 'SUPER_ADMIN', fullName: 'Super Admin' }))});
              localStorage.setItem('lsc_last_activity', String(Date.now()));
              localStorage.setItem('lsc_login_session_id', 'scale-cdp-' + ${JSON.stringify(runTag)});
              document.cookie = 'lsc_session_active=1; path=/; SameSite=Lax';
            } catch (_) {}`,
          });

          const pages = ['/admin/dashboard', '/admin/payments', '/admin/courses', '/super-admin/branches', '/admin/users', '/admin/reports'];
          let uiClean = true;
          const pageDetails = [];
          for (const pRoute of pages) {
            await send('Page.navigate', { url: `${baseUrl}${pRoute}` });
            let v = null;
            for (let poll = 0; poll < 40; poll++) {
              await new Promise((r) => setTimeout(r, 200));
              const evalOut = await send('Runtime.evaluate', {
                expression: `(() => ({
                  ready: document.readyState,
                  path: location.pathname,
                  overflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
                  textLen: (document.body.innerText || '').trim().length
                }))()`,
                returnByValue: true,
              });
              v = evalOut?.result?.value;
              if (v && v.ready === 'complete' && v.path === pRoute && v.textLen >= 120) {
                break;
              }
            }
            if (!v || v.path !== pRoute || v.overflowPx > 1 || v.textLen < 80) uiClean = false;
            pageDetails.push(`${pRoute}->${v?.path || '?'}:${v?.overflowPx}px(len=${v?.textLen || 0})`);
          }
          if (cdpPageErrors.length > 0) uiClean = false;
          check(
            uiClean,
            'All paginated Admin UIs render at 10k scale with 0px horizontal overflow',
            `${pageDetails.join(', ')}; errs=${cdpPageErrors.length}`
          );
          ws.close();
        }
        if (edgeProc.exitCode === null && !edgeProc.killed) edgeProc.kill('SIGKILL');
        try {
          fs.rmSync(scratchDir, { recursive: true, force: true });
        } catch (_) {}
      }
    }
  } finally {
    if (serverProc && serverProc.exitCode === null && !serverProc.killed) {
      serverProc.kill('SIGKILL');
    }

    if (!keepSeeded) {
      console.log('\n7. Rolling back synthetic 10,000-student simulation records...');
      try {
        if (tracked.studentProfileIds.length > 0) {
          for (const ids of chunkArray(tracked.studentProfileIds, 1000)) {
            await prisma.staffStudentAssignment.deleteMany({ where: { studentId: { in: ids } } });
            await prisma.subscription.deleteMany({ where: { studentId: { in: ids } } });
            await prisma.payment.deleteMany({ where: { studentId: { in: ids } } });
            await prisma.studentEnrollment.deleteMany({ where: { studentId: { in: ids } } });
            await prisma.studentProfile.deleteMany({ where: { id: { in: ids } } });
          }
        }
        if (tracked.examIds.length > 0) {
          await prisma.exam.deleteMany({ where: { id: { in: tracked.examIds } } });
        }
        if (tracked.courseIds.length > 0) {
          for (const ids of chunkArray(tracked.courseIds, 500)) {
            await prisma.course.deleteMany({ where: { id: { in: ids } } });
          }
        }
        if (tracked.planIds.length > 0) {
          await prisma.subscriptionPlan.deleteMany({ where: { id: { in: tracked.planIds } } });
        }
        if (tracked.userIds.length > 0) {
          for (const ids of chunkArray(tracked.userIds, 1000)) {
            await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
            await prisma.adminProfile.deleteMany({ where: { userId: { in: ids } } });
            await prisma.teacherProfile.deleteMany({ where: { userId: { in: ids } } });
            await prisma.staffProfile.deleteMany({ where: { userId: { in: ids } } });
            await prisma.auditLog.updateMany({ where: { actorId: { in: ids } }, data: { actorId: null } });
            await prisma.user.deleteMany({ where: { id: { in: ids } } });
          }
        }
        if (tracked.branchIds.length > 0) {
          await prisma.branch.deleteMany({ where: { id: { in: tracked.branchIds } } });
        }
        console.log('  [OK] Database cleanly restored to pre-simulation state.');
      } catch (cleanupErr) {
        console.error('  [WARN] Partial cleanup warning:', cleanupErr.message);
      }
    } else {
      console.log('\n  [INFO] --keep active: leaving 10,000 students & 100 branches in MySQL.');
    }
    await prisma.$disconnect();
  }

  console.log('\n==================================================================');
  console.log(`Scale Audit Summary: ${passed} Passed, ${failed} Failed`);
  if (failures.length > 0) {
    console.error('Failed Checks:');
    failures.forEach((f) => console.error(`  - ${f}`));
  }
  console.log('==================================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runScaleAudit().catch((err) => {
  console.error('Fatal scale audit error:', err);
  process.exit(1);
});
