#!/usr/bin/env node
/**
 * ============================================================
 * LSC ExamHub - Full System Debugging & Health Diagnostic Tool
 * ============================================================
 * Usage:
 *   npm run debug
 *   node scripts/debug-system.js
 *   node scripts/debug-system.js --quick         (skip write/enrollment E2E)
 *   node scripts/debug-system.js --url=https://domain.com  (check running server)
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
require(path.join(rootDir, 'backend/src/config/env'));
const prisma = require(path.join(rootDir, 'backend/src/config/database'));
const { generateTokens } = require(path.join(rootDir, 'backend/src/utils/jwt'));

const args = process.argv.slice(2);
const isQuick = args.includes('--quick');
const urlArg = args.find((a) => a.startsWith('--url='));
const externalUrl = urlArg ? urlArg.slice('--url='.length).replace(/\/+$/, '') : null;

let passed = 0;
let failed = 0;
const failures = [];

function logSection(title) {
  console.log(`\n=== ${title} ===`);
}

function check(condition, label, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  [PASS] ${label}${detail ? ` (${detail})` : ''}`);
  } else {
    failed += 1;
    failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
    console.error(`  [FAIL] ${label}${detail ? ` (${detail})` : ''}`);
  }
  return Boolean(condition);
}

async function runDiagnostics() {
  console.log('LSC ExamHub System Debugger & Diagnostic Runner');
  console.log(`Workspace: ${rootDir}`);
  console.log(`Mode: ${externalUrl ? `External URL (${externalUrl})` : 'Local Isolated Production Server (:3011)'}${isQuick ? ' [quick]' : ' [full E2E]'}`);

  // ------------------------------------------------------------------
  // 1. Environment, Build & Required Filesystem Checks
  // ------------------------------------------------------------------
  logSection('1. Environment, Build & Deployment Files');
  check(fs.existsSync(path.join(rootDir, '.env')), 'Root .env exists');
  check(Boolean(process.env.DATABASE_URL), 'DATABASE_URL resolved from .env');
  check(Boolean(process.env.JWT_ACCESS_SECRET), 'JWT_ACCESS_SECRET configured');
  check(
    fs.existsSync(path.join(rootDir, 'frontend/.next/BUILD_ID')),
    'Frontend production build (.next/BUILD_ID) exists',
    'Run `npm run build` if missing'
  );

  const requiredSeoAndAiFiles = [
    'frontend/public/.htaccess',
    'frontend/public/robots.txt',
    'frontend/public/sitemap.xml',
    'frontend/public/llms.txt',
    'frontend/public/llms-full.txt',
    'frontend/public/ai.txt',
    'frontend/public/.well-known/ai-plugin.json',
    'frontend/public/.well-known/security.txt',
    'backend/src/utils/seoAndSecurity.js',
  ];
  const missingFiles = requiredSeoAndAiFiles.filter((rel) => !fs.existsSync(path.join(rootDir, rel)));
  check(missingFiles.length === 0, 'SEO, AI Search & Security files present', missingFiles.length ? missingFiles.join(', ') : `${requiredSeoAndAiFiles.length} verified`);

  const uploadProbeDir = path.join(rootDir, 'backend/uploads/student-documents');
  let uploadsWritable = false;
  try {
    fs.mkdirSync(uploadProbeDir, { recursive: true });
    const probeFile = path.join(uploadProbeDir, `.debug-write-${Date.now()}.tmp`);
    fs.writeFileSync(probeFile, 'ok');
    fs.unlinkSync(probeFile);
    uploadsWritable = true;
  } catch (err) {
    uploadsWritable = false;
  }
  check(uploadsWritable, 'Uploads directory writable', uploadProbeDir);

  // ------------------------------------------------------------------
  // 2. Database Connectivity & Inventory
  // ------------------------------------------------------------------
  logSection('2. MySQL / Prisma Connectivity & Data Inventory');
  let superAdmin = null;
  try {
    await prisma.$queryRaw`SELECT 1`;
    check(true, 'MySQL database query (SELECT 1)');

    const [
      userCount,
      branchCount,
      courseCount,
      batchCount,
      planCount,
      studentCount,
      examCount,
      questionCount,
      materialCount,
      postCount,
      settingCount,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.branch.count(),
      prisma.course.count(),
      prisma.batch.count(),
      prisma.subscriptionPlan.count(),
      prisma.studentProfile.count(),
      prisma.exam.count(),
      prisma.question.count(),
      prisma.courseMaterial.count(),
      prisma.post.count(),
      prisma.systemSetting.count(),
    ]);

    superAdmin = await prisma.user.findFirst({ where: { role: 'SUPER_ADMIN' } });
    check(Boolean(superAdmin), 'SUPER_ADMIN account exists', superAdmin ? superAdmin.email : 'None found');
    console.log(
      `  [INFO] Inventory -> Users:${userCount} Branches:${branchCount} Courses:${courseCount} Batches:${batchCount} Plans:${planCount} Students:${studentCount} Exams:${examCount} Questions:${questionCount} Materials:${materialCount} Posts:${postCount} Settings:${settingCount}`
    );
  } catch (err) {
    check(false, 'MySQL database connection', err.message);
  }

  // ------------------------------------------------------------------
  // 3. HTTP Server, Routes, Fonts, Security & Auth Guards
  // ------------------------------------------------------------------
  logSection('3. HTTP Routes, Fonts, Security Headers & Auth Guards');
  let baseUrl = externalUrl;
  let serverProc = null;
  let serverStderr = '';

  const created = {
    branchId: null,
    courseId: null,
    branchCourseId: null,
    branchAdminUserId: null,
    couponIds: [],
    examIds: [],
    questionIds: [],
    extraStudentIds: [],
    extraUserIds: [],
    bulkCourseIds: [],
    bulkClassIds: [],
    bulkMaterialIds: [],
    bulkPlanIds: [],
    batchId: null,
    planId: null,
    studentProfileId: null,
    studentUserId: null,
    uploadedProfilePath: null,
    origSettings: null,
  };

  try {
    if (!baseUrl) {
      baseUrl = 'http://127.0.0.1:3011';
      serverProc = spawn('node', ['server.js'], {
        cwd: rootDir,
        env: {
          ...process.env,
          PORT: '3011',
          NODE_ENV: 'production',
          PAYMENT_WEBHOOK_SECRET: process.env.PAYMENT_WEBHOOK_SECRET || 'lsc_debug_webhook_secret_2026',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      serverProc.stderr.on('data', (d) => {
        serverStderr += d.toString();
      });

      let ready = false;
      for (let i = 0; i < 30; i += 1) {
        await new Promise((r) => setTimeout(r, 400));
        try {
          const res = await fetch(`${baseUrl}/health`);
          if (res.status === 200) {
            ready = true;
            break;
          }
        } catch (_) {}
      }
      if (!check(ready, 'Unified server booted cleanly on port 3011', serverStderr.slice(0, 200))) {
        return;
      }
    }

    const healthRes = await fetch(`${baseUrl}/health`);
    check(healthRes.status === 200, 'GET /health returns 200');

    const seoEndpoints = [
      '/robots.txt',
      '/sitemap.xml',
      '/llms.txt',
      '/llms-full.txt',
      '/ai.txt',
      '/.well-known/security.txt',
      '/.well-known/ai-plugin.json',
      '/.well-known/mcp/server-card.json',
    ];
    for (const ep of seoEndpoints) {
      const r = await fetch(`${baseUrl}${ep}`);
      check(r.status === 200, `SEO/AI endpoint ${ep}`, `HTTP ${r.status}`);
    }

    const robotsBody = await (await fetch(`${baseUrl}/robots.txt`)).text();
    check(robotsBody.includes('Content-Signal:'), 'robots.txt declares Content-Signal directive');

    const homeHeadersRes = await fetch(`${baseUrl}/`);
    check(
      (homeHeadersRes.headers.get('content-signal') || '').includes('search=yes') &&
        (homeHeadersRes.headers.get('link') || '').includes('/llms.txt'),
      'Homepage advertises Content-Signal & RFC 8288 Link headers'
    );

    const mdRes = await fetch(`${baseUrl}/`, { headers: { Accept: 'text/markdown' } });
    check(
      mdRes.status === 200 && (mdRes.headers.get('content-type') || '').includes('text/markdown'),
      'Content negotiation serves Markdown when Accept: text/markdown'
    );

    const mcpCardRes = await fetch(`${baseUrl}/.well-known/mcp/server-card.json`);
    const mcpCard = await mcpCardRes.json();
    const mcpRpcRes = await fetch(`${baseUrl}/api/v1/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
    const mcpRpcJson = await mcpRpcRes.json();
    check(
      mcpCardRes.status === 200 &&
        Boolean(mcpCard.endpoint) &&
        Boolean(mcpCard.capabilities) &&
        mcpRpcRes.status === 200 &&
        Array.isArray(mcpRpcJson.result?.tools) &&
        mcpRpcJson.result.tools.length >= 4,
      'SEP-1649 MCP Server Card & /api/v1/mcp tools/list operational'
    );

    const sensitivePaths = ['/.env', '/server.js', '/db.js', '/package.json', '/backend/prisma/schema.prisma'];
    for (const sp of sensitivePaths) {
      const r = await fetch(`${baseUrl}${sp}`);
      check(r.status === 403, `Sensitive file blocked ${sp}`, `HTTP ${r.status}`);
    }

    const appRoutes = [
      '/',
      '/courses',
      '/pricing',
      '/about',
      '/contact',
      '/privacy-policy',
      '/terms',
      '/register',
      '/login',
      '/forgot-password',
      '/admin/dashboard',
      '/admin/settings',
      '/admin/branches',
      '/admin/courses',
      '/admin/plans',
      '/admin/coupons',
      '/admin/students',
      '/admin/inquiries',
      '/admin/exams',
      '/admin/omr',
      '/branch-admin/dashboard',
      '/student/dashboard',
      '/student/courses',
      '/student/profile',
      '/student/exams',
    ];
    let homeHtml = '';
    for (const route of appRoutes) {
      const res = await fetch(`${baseUrl}${route}`);
      const html = await res.text();
      if (route === '/') homeHtml = html;
      const ok = res.status === 200 && html.includes('name="viewport"') && !html.includes('fonts.googleapis.com');
      check(ok, `Page route ${route}`, `HTTP ${res.status}`);
    }

    const cssMatch = homeHtml.match(/\/_next\/static\/css\/[^"']+\.css/);
    if (check(Boolean(cssMatch), 'Built CSS stylesheet referenced in HTML')) {
      const cssRes = await fetch(`${baseUrl}${cssMatch[0]}`);
      const cssText = await cssRes.text();
      const woff2Match = cssText.match(/\/_next\/static\/media\/[^"')]+?\.woff2/);
      const fontRes = woff2Match ? await fetch(`${baseUrl}${woff2Match[0]}`) : null;
      check(
        cssRes.status === 200 &&
          cssText.includes('Inter Variable') &&
          cssText.includes('Plus Jakarta Sans Variable') &&
          fontRes &&
          fontRes.status === 200,
        'Self-hosted variable webfonts bundled & served (200 OK)',
        woff2Match ? woff2Match[0] : 'no woff2'
      );
    }

    for (const protectedEp of ['/api/v1/users', '/api/v1/students', '/api/v1/payments', '/api/v1/audit-logs']) {
      const res = await fetch(`${baseUrl}${protectedEp}`);
      check(res.status === 401, `Auth guard blocks unauthenticated ${protectedEp}`, `HTTP ${res.status}`);
    }

    // ------------------------------------------------------------------
    // 4. Backend Control & Student Enrollment End-to-End (Safe Rollback)
    // ------------------------------------------------------------------
    if (!isQuick && superAdmin && !externalUrl) {
      logSection('4. Backend CMS Control, Course/Plan CRUD & Student Enrollment E2E');
      const { accessToken: adminToken } = generateTokens({
        userId: superAdmin.id,
        role: superAdmin.role,
        email: superAdmin.email,
        branchId: superAdmin.branchId,
      });

      // 4a. Settings update + no-store verification + restore
      const sGet1 = await fetch(`${baseUrl}/api/v1/settings`, { headers: { Authorization: `Bearer ${adminToken}` } });
      const sData1 = (await sGet1.json()).data;
      created.origSettings = sData1;

      const marker = `[DBG-${Date.now()}]`;
      const sPut = await fetch(`${baseUrl}/api/v1/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          settings: {
            ...sData1,
            about_title: `About ${marker}`,
            contact_title: `Contact ${marker}`,
            header_signin_text: `SignIn ${marker}`,
            footer_copyright: `Footer ${marker}`,
          },
        }),
      });
      const sPutJson = await sPut.json();
      const sPub = await fetch(`${baseUrl}/api/v1/settings`);
      const sPubJson = await sPub.json();
      check(
        sPut.status === 200 &&
          sPutJson.success &&
          (sPub.headers.get('cache-control') || '').includes('no-store') &&
          sPubJson.data?.about_title === `About ${marker}` &&
          sPubJson.data?.contact_title === `Contact ${marker}` &&
          sPubJson.data?.header_signin_text === `SignIn ${marker}` &&
          sPubJson.data?.footer_copyright === `Footer ${marker}`,
        'CMS Settings (About, Contact, Header, Footer) save & immediately reflect publicly'
      );

      // 4b. Vulgar link rejection
      const vulgarRes = await fetch(`${baseUrl}/api/v1/posts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ title: 'Bad Test', content: 'Visit https://pornhub.com/test' }),
      });
      check(vulgarRes.status === 400, 'Security policy rejects vulgar links', `HTTP ${vulgarRes.status}`);

      // 4c. Admin creates Branch, Course, Batch & Subscription Plan
      const branchRes = await fetch(`${baseUrl}/api/v1/branches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          name: `Debug Campus ${Date.now()}`,
          branchCode: `DBG${String(Date.now()).slice(-4)}`,
          branchType: 'PHYSICAL',
          city: 'Kolkata',
          state: 'West Bengal',
          phone: '9876543210',
          email: `dbgbranch${Date.now()}@example.com`,
        }),
      });
      const branchJson = await branchRes.json();
      created.branchId = branchJson.data?.id || null;
      check(branchRes.status === 201 && Boolean(created.branchId), 'Admin creates Branch via backend API');

      const courseRes = await fetch(`${baseUrl}/api/v1/courses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          name: `Debug Verification Course ${Date.now()}`,
          code: `DBG-C-${String(Date.now()).slice(-5)}`,
          duration: '3 Months',
          price: 1200,
          scope: 'GLOBAL',
          status: 'ACTIVE',
        }),
      });
      const courseJson = await courseRes.json();
      created.courseId = courseJson.data?.id || null;
      check(courseRes.status === 201 && Boolean(created.courseId), 'Admin creates Global Course via backend API');

      if (created.branchId && created.courseId) {
        const assignGcRes = await fetch(`${baseUrl}/api/v1/branches/${created.branchId}/global-courses`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            courseIds: [created.courseId],
            restrictGlobalCourses: true,
            allowGlobalCourseSelection: true,
          }),
        });
        check(
          assignGcRes.status === 200,
          'Super Admin assigns Global Course to Branch with course restriction policy enabled'
        );
      }

      if (created.courseId) {
        const batchRes = await fetch(`${baseUrl}/api/v1/courses/batches`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({
            courseId: created.courseId,
            name: 'Debug Morning Batch',
            code: `DBGB-${String(Date.now()).slice(-5)}`,
          }),
        });
        const batchJson = await batchRes.json();
        created.batchId = batchJson.data?.id || null;
        check(batchRes.status === 201 && Boolean(created.batchId), 'Admin creates Batch for Course');
      }

      const planRes = await fetch(`${baseUrl}/api/v1/subscription-plans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({
          name: 'Debug Monthly Plan',
          code: `DBGP-${String(Date.now()).slice(-5)}`,
          price: 499,
          durationDays: 30,
          hasNotesAccess: true,
          maxExams: 25,
          status: 'ACTIVE',
        }),
      });
      const planJson = await planRes.json();
      created.planId = planJson.data?.id || null;
      check(planRes.status === 201 && Boolean(created.planId), 'Admin creates Subscription Plan via backend API');

      // 4d. Student Registration -> Admin Approval -> Student Login -> Course Enrollment
      if (created.branchId && created.courseId && created.planId) {
        const uniqueNum = String(Date.now());
        const studentEmail = `dbgstudent.${uniqueNum}@example.com`;
        const studentMobile = `9${uniqueNum.slice(-9)}`;
        const studentAadhaar = `8${uniqueNum.slice(-11).padStart(11, '1')}`;
        const studentPass = 'DebugStudent@2026';

        const samplePngBytes = Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          'base64'
        );

        const fdMissingProof = new FormData();
        fdMissingProof.append('fullName', 'Debug Missing Proof');
        fdMissingProof.append('fatherName', 'Debug Father');
        fdMissingProof.append('motherName', 'Debug Mother');
        fdMissingProof.append('email', `noprf.${uniqueNum}@example.com`);
        fdMissingProof.append('mobile', studentMobile);
        fdMissingProof.append('password', studentPass);
        fdMissingProof.append('aadhaarNo', studentAadhaar);
        fdMissingProof.append('securityQuestion', 'What is your favorite subject?');
        fdMissingProof.append('securityAnswer', 'Mathematics');
        fdMissingProof.append('branchId', String(created.branchId));
        fdMissingProof.append('courseId', String(created.courseId));
        fdMissingProof.append('planId', String(created.planId));
        fdMissingProof.append('enrollmentType', 'FULL_ADMISSION_WITH_EXAMS');
        fdMissingProof.append('paymentMethod', 'UPI');
        fdMissingProof.append('transactionId', `UTR${uniqueNum.slice(-10)}`);
        fdMissingProof.append('amount', '1529');
        const noProofRes = await fetch(`${baseUrl}/api/v1/auth/register`, { method: 'POST', body: fdMissingProof });
        check(
          noProofRes.status === 400,
          'Paid registration rejects missing payment receipt screenshot',
          `HTTP ${noProofRes.status}`
        );

        const fd = new FormData();
        fd.append('fullName', 'Debug Verification Student');
        fd.append('fatherName', 'Debug Father');
        fd.append('motherName', 'Debug Mother');
        fd.append('email', studentEmail);
        fd.append('mobile', studentMobile);
        fd.append('password', studentPass);
        fd.append('aadhaarNo', studentAadhaar);
        fd.append('address', 'Salt Lake, Kolkata');
        fd.append('gender', 'Male');
        fd.append('securityQuestion', 'What is your favorite subject?');
        fd.append('securityAnswer', 'Mathematics');
        fd.append('branchId', String(created.branchId));
        fd.append('courseId', String(created.courseId));
        if (created.batchId) fd.append('batchId', String(created.batchId));
        fd.append('planId', String(created.planId));
        fd.append('enrollmentType', 'FULL_ADMISSION_WITH_EXAMS');
        fd.append('paymentMethod', 'UPI');
        fd.append('transactionId', `UTR${uniqueNum.slice(-10)}`);
        fd.append('amount', '1529');
        fd.append('documentFile', new File([samplePngBytes], 'aadhaar.png', { type: 'image/png' }));
        fd.append('paymentProof', new File([samplePngBytes], 'receipt.png', { type: 'image/png' }));

        const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, { method: 'POST', body: fd });
        const regJson = await regRes.json();
        const registeredCode = regJson.data?.studentId || null;
        let savedAddress = null;
        let savedDocFile = null;
        if (registeredCode) {
          const sp = await prisma.studentProfile.findUnique({ where: { studentId: registeredCode } });
          created.studentProfileId = sp?.id || null;
          created.studentUserId = sp?.userId || null;
          savedAddress = sp?.address || null;
          savedDocFile = sp?.documentFile || null;
        }
        const trackRes = await fetch(`${baseUrl}/api/v1/auth/track?identifier=${encodeURIComponent(studentAadhaar)}`);
        const trackJson = await trackRes.json();
        check(
          regRes.status === 201 &&
            Boolean(registeredCode) &&
            Boolean(created.studentProfileId) &&
            savedAddress === 'Salt Lake, Kolkata' &&
            Boolean(savedDocFile) &&
            trackRes.status === 200 &&
            trackJson.data?.studentId === registeredCode,
          'Public student registration saves address/Aadhaar doc, assigns Student ID & tracks cleanly',
          registeredCode || regJson.message || `HTTP ${regRes.status}`
        );

        if (created.studentProfileId) {
          const appRes = await fetch(`${baseUrl}/api/v1/students/${created.studentProfileId}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({}),
          });
          check(appRes.status === 200, 'Admin approves registered student', `HTTP ${appRes.status}`);

          const loginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: studentEmail, password: studentPass, userType: 'STUDENT' }),
          });
          const loginJson = await loginRes.json();
          const studentToken = loginJson.data?.accessToken;
          check(loginRes.status === 200 && Boolean(studentToken), 'Approved student can log in');

          if (studentToken) {
            const enrollRes = await fetch(`${baseUrl}/api/v1/courses/${created.courseId}/enroll`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
              body: JSON.stringify({}),
            });
            check(enrollRes.status === 200 || enrollRes.status === 201, 'Student can enroll in active course', `HTTP ${enrollRes.status}`);

            // 4f. Single-Code Quota & Per-User Frequency Coupons E2E:
            // Super Admin -> Branch Admin -> Student Profile Checkout -> Verify & Edit Quota
            const saGenRes = await fetch(`${baseUrl}/api/v1/coupons`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
              body: JSON.stringify({
                courseId: created.courseId,
                totalUses: 5,
                maxUsesPerUser: 2,
                discountType: 'PERCENTAGE',
                discountValue: 25,
                note: 'Debug SA Single Coupon',
              }),
            });
            const saGenJson = await saGenRes.json();
            const saCoupon = saGenJson.data && !Array.isArray(saGenJson.data) ? saGenJson.data : null;
            if (saCoupon?.id) created.couponIds.push(saCoupon.id);
            check(
              saGenRes.status === 201 &&
                Boolean(saCoupon?.code?.startsWith('CPN-')) &&
                saCoupon.maxUses === 5 &&
                saCoupon.maxUsesPerUser === 2,
              'Super Admin creates single auto-generated coupon with total quota & per-user limit',
              saCoupon?.code || `HTTP ${saGenRes.status}`
            );

            // Prevent creating duplicate coupon for same course + same discount
            const saDupRes = await fetch(`${baseUrl}/api/v1/coupons`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
              body: JSON.stringify({
                courseId: created.courseId,
                totalUses: 3,
                maxUsesPerUser: 1,
                discountType: 'PERCENTAGE',
                discountValue: 25,
              }),
            });
            check(
              saDupRes.status === 409,
              'System prevents creating duplicate coupons for same discount on same course',
              `HTTP ${saDupRes.status}`
            );

            // Create temporary Branch Admin user to test Branch Admin vision
            const baCreateRes = await fetch(`${baseUrl}/api/v1/users`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
              body: JSON.stringify({
                fullName: 'Debug Branch Admin',
                email: `dbgba.${Date.now()}@example.com`,
                password: 'DebugBranch@2026',
                role: 'BRANCH_ADMIN',
                branchId: created.branchId,
                mobile: '9876500001',
              }),
            });
            const baCreateJson = await baCreateRes.json();
            created.branchAdminUserId = baCreateJson.data?.id || null;

            if (created.branchAdminUserId) {
              const { accessToken: baToken } = generateTokens({
                userId: created.branchAdminUserId,
                role: 'BRANCH_ADMIN',
                email: baCreateJson.data.email,
                branchId: created.branchId,
              });

              const baGlobalDenied = await fetch(`${baseUrl}/api/v1/coupons`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                body: JSON.stringify({
                  courseId: created.courseId,
                  totalUses: 5,
                  maxUsesPerUser: 1,
                  discountType: 'FIXED',
                  discountValue: 100,
                }),
              });
              check(
                baGlobalDenied.status === 403,
                'Branch Admin blocked from creating coupons on Superuser global course',
                `HTTP ${baGlobalDenied.status}`
              );

              const baCourseRes = await fetch(`${baseUrl}/api/v1/courses`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                body: JSON.stringify({
                  name: `Debug Branch Course ${Date.now()}`,
                  code: `DBGBC-${String(Date.now()).slice(-5)}`,
                  duration: '2 Months',
                  price: 1000,
                  status: 'ACTIVE',
                }),
              });
              const baCourseJson = await baCourseRes.json();
              created.branchCourseId = baCourseJson.data?.id || null;

              if (created.branchCourseId) {
                const baGenRes = await fetch(`${baseUrl}/api/v1/coupons`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                  body: JSON.stringify({
                    courseId: created.branchCourseId,
                    totalUses: 2,
                    maxUsesPerUser: 1,
                    discountType: 'FIXED',
                    discountValue: 300,
                    note: 'Debug Branch Single Coupon',
                  }),
                });
                const baGenJson = await baGenRes.json();
                const baCoupon = baGenJson.data && !Array.isArray(baGenJson.data) ? baGenJson.data : null;
                if (baCoupon?.id) created.couponIds.push(baCoupon.id);
                check(
                  baGenRes.status === 201 && baCoupon?.maxUses === 2 && baCoupon?.maxUsesPerUser === 1,
                  'Branch Admin creates single auto-generated fixed coupon for branch course',
                  baCoupon?.code || ''
                );

                if (baCoupon) {
                  // Wrong course check
                  const wrongCourseRes = await fetch(`${baseUrl}/api/v1/coupons/validate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
                    body: JSON.stringify({ code: baCoupon.code, courseId: created.courseId }),
                  });
                  check(
                    wrongCourseRes.status === 400,
                    'Coupon rejects application on wrong course',
                    `HTTP ${wrongCourseRes.status}`
                  );

                  // Right course check
                  const rightCourseRes = await fetch(`${baseUrl}/api/v1/coupons/validate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
                    body: JSON.stringify({ code: baCoupon.code, courseId: created.branchCourseId }),
                  });
                  const rightCourseJson = await rightCourseRes.json();
                  check(
                    rightCourseRes.status === 200 &&
                      Number(rightCourseJson.data?.finalAmount) === 700 &&
                      Number(rightCourseJson.data?.remainingUses) === 2,
                    'Student validates branch coupon & calculates ₹300 discount -> ₹700 (2 uses left)',
                    `₹${rightCourseJson.data?.finalAmount}`
                  );

                  // Student purchases branch course with coupon inside profile/courses (mandatory image proof)
                  const buyFd = new FormData();
                  buyFd.append('couponCode', baCoupon.code);
                  buyFd.append('paymentMethod', 'UPI / Google Pay');
                  buyFd.append('transactionId', `UTRCPN${Date.now().toString().slice(-6)}`);
                  buyFd.append('amount', '700');
                  buyFd.append('paymentProof', new File([samplePngBytes], 'course-receipt.png', { type: 'image/png' }));

                  const buyRes = await fetch(`${baseUrl}/api/v1/courses/${created.branchCourseId}/enroll`, {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${studentToken}` },
                    body: buyFd,
                  });
                  const buyJson = await buyRes.json();
                  const pmtId = buyJson.data?.payment?.id || null;
                  const couponAfterBuy = await prisma.coupon.findUnique({ where: { id: baCoupon.id } });
                  check(
                    buyRes.status === 201 &&
                      Number(buyJson.data?.payment?.amount) === 700 &&
                      couponAfterBuy?.usedCount === 1 &&
                      couponAfterBuy?.status === 'ACTIVE',
                    'Student uses coupon -> quota auto-decreases 2 -> 1 while staying ACTIVE',
                    buyJson.data?.payment?.paymentReference || ''
                  );

                  // Same student tries exceeding per-user frequency limit (maxUsesPerUser = 1)
                  const freqBlockRes = await fetch(`${baseUrl}/api/v1/coupons/validate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
                    body: JSON.stringify({ code: baCoupon.code, courseId: created.branchCourseId }),
                  });
                  check(
                    freqBlockRes.status === 400,
                    'Per-user frequency limit blocks same student after max allowed uses',
                    `HTTP ${freqBlockRes.status}`
                  );

                  // Branch Admin raises per-user frequency limit (1 -> 2) & total quota (2 -> 4)
                  const patchRes = await fetch(`${baseUrl}/api/v1/coupons/${baCoupon.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                    body: JSON.stringify({ maxUses: 4, maxUsesPerUser: 2 }),
                  });
                  const recheckRes = await fetch(`${baseUrl}/api/v1/coupons/validate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
                    body: JSON.stringify({ code: baCoupon.code, courseId: created.branchCourseId }),
                  });
                  const recheckJson = await recheckRes.json();
                  check(
                    patchRes.status === 200 &&
                      recheckRes.status === 200 &&
                      Number(recheckJson.data?.remainingUses) === 3 &&
                      Number(recheckJson.data?.studentRemainingUses) === 1,
                    'Branch Admin edits quota/frequency -> remaining uses (3) & user uses (1) update live'
                  );

                  // Branch Admin verifies payment -> activates StudentEnrollment
                  if (pmtId) {
                    const verifyRes = await fetch(`${baseUrl}/api/v1/payments/${pmtId}/verify`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                      body: JSON.stringify({}),
                    });
                    const verifyJson = await verifyRes.json();
                    check(
                      verifyRes.status === 200 && Boolean(verifyJson.data?.courseEnrollment),
                      'Branch Admin verifies discounted course payment & unlocks enrollment'
                    );
                  }

                  // 4g. Branch Admin Dashboard Metrics & Pending Student Visibility E2E
                  const pendingSuffix = `${Date.now()}9`;
                  const pendingFd = new FormData();
                  pendingFd.append('fullName', 'Debug Branch Pending Applicant');
                  pendingFd.append('fatherName', 'Debug Father');
                  pendingFd.append('motherName', 'Debug Mother');
                  pendingFd.append('email', `dbgpend.${pendingSuffix}@example.com`);
                  pendingFd.append('mobile', `9${pendingSuffix.slice(-9)}`);
                  pendingFd.append('password', 'DebugPending@2026');
                  pendingFd.append('aadhaarNo', `7${pendingSuffix.slice(-11).padStart(11, '2')}`);
                  pendingFd.append('securityQuestion', 'Favorite subject?');
                  pendingFd.append('securityAnswer', 'Science');
                  pendingFd.append('branchId', String(created.branchId));
                  pendingFd.append('courseId', String(created.courseId));
                  pendingFd.append('enrollmentType', 'COURSE_ONLY');
                  pendingFd.append('paymentMethod', 'UPI');
                  pendingFd.append('transactionId', `UTRPND${pendingSuffix.slice(-8)}`);
                  pendingFd.append('amount', '500');
                  pendingFd.append('paymentProof', new File([samplePngBytes], 'pending-proof.png', { type: 'image/png' }));

                  const pendRegRes = await fetch(`${baseUrl}/api/v1/auth/register`, { method: 'POST', body: pendingFd });
                  const pendRegJson = await pendRegRes.json();
                  const pendStudentCode = pendRegJson.data?.studentId || null;
                  const pendProfile = pendStudentCode
                    ? await prisma.studentProfile.findUnique({ where: { studentId: pendStudentCode } })
                    : null;
                  const pendStudentId = pendProfile?.id || null;
                  const pendUserId = pendProfile?.userId || null;
                  if (pendStudentId) created.extraStudentIds.push(pendStudentId);
                  if (pendUserId) created.extraUserIds.push(pendUserId);

                  const baDashRes = await fetch(`${baseUrl}/api/v1/branches/current`, {
                    headers: { Authorization: `Bearer ${baToken}` },
                  });
                  const baDashJson = await baDashRes.json();
                  const m = baDashJson.data?.metrics;

                  const baPendingRes = await fetch(`${baseUrl}/api/v1/students/pending`, {
                    headers: { Authorization: `Bearer ${baToken}` },
                  });
                  const baPendingJson = await baPendingRes.json();
                  const seesPendingStudent = Array.isArray(baPendingJson.data) &&
                    Boolean(pendStudentId) &&
                    baPendingJson.data.some((s) => s.id === pendStudentId);
                  const baNotif = await prisma.notification.findFirst({
                    where: { userId: created.branchAdminUserId, branchId: created.branchId },
                    orderBy: { createdAt: 'desc' },
                  });

                  check(
                    pendRegRes.status === 201 &&
                      baDashRes.status === 200 &&
                      typeof m?.students?.total === 'number' &&
                      m.students.total >= 2 &&
                      m.students.pending >= 1 &&
                      typeof m?.exams?.total === 'number' &&
                      typeof m?.payments?.pending === 'number' &&
                      typeof m?.performanceSummary?.avgScore === 'number' &&
                      baPendingRes.status === 200 &&
                      seesPendingStudent &&
                      Boolean(baNotif),
                    'Branch Admin dashboard KPIs, notifications & pending branch student applications render accurately',
                    `total=${m?.students?.total}, pending=${m?.students?.pending}, sees=${seesPendingStudent}`
                  );

                  // Approve pending student (stays enrolled ONLY in created.courseId, NOT branchCourseId)
                  if (pendStudentId) {
                    await fetch(`${baseUrl}/api/v1/students/${pendStudentId}/approve`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                      body: JSON.stringify({}),
                    });
                  }

                  // Activate main student's initial registration subscription payment so student can attempt LIVE online exam
                  const initSubPmt = await prisma.payment.findFirst({
                    where: { studentId: created.studentProfileId, status: 'PENDING', planId: { not: null } },
                    orderBy: { createdAt: 'asc' },
                  });
                  if (initSubPmt) {
                    await fetch(`${baseUrl}/api/v1/payments/${initSubPmt.id}/verify`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                      body: JSON.stringify({}),
                    });
                  }

                  // 4h. Live Exam Execution & Question Bank Release Guard E2E
                  const qExamRes = await fetch(`${baseUrl}/api/v1/questions`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                    body: JSON.stringify({
                      courseId: created.branchCourseId,
                      classLevel: 'Class 10',
                      topic: 'Operating Systems',
                      questionType: 'MCQ_SINGLE',
                      questionText: `Secret Exam Question ${Date.now()}`,
                      marks: 2,
                      negativeMarks: 0,
                      difficulty: 'MEDIUM',
                      explanation: 'Kernel schedules processes cleanly.',
                      examOnly: true,
                      options: [
                        { optionKey: 'A', optionText: 'Scheduler', isCorrect: true },
                        { optionKey: 'B', optionText: 'Compiler', isCorrect: false },
                      ],
                    }),
                  });
                  const qExamJson = await qExamRes.json();
                  const examOnlyQId = qExamJson.data?.id;
                  if (examOnlyQId) created.questionIds.push(examOnlyQId);

                  // Create live exam attached to branchCourseId & examOnlyQId
                  const liveExamRes = await fetch(`${baseUrl}/api/v1/exams`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                    body: JSON.stringify({
                      title: `Live Diagnostic Exam ${Date.now()}`,
                      description: 'Tests live student availability and post-exam question release.',
                      courseId: created.branchCourseId,
                      durationMinutes: 15,
                      totalMarks: 2,
                      passMarks: 1,
                      candidateMode: 'COURSE',
                      status: 'LIVE',
                      selectedQuestions: examOnlyQId ? [{ questionId: examOnlyQId, marks: 2 }] : [],
                    }),
                  });
                  const liveExamJson = await liveExamRes.json();
                  const createdExamId = liveExamJson.data?.id;
                  if (createdExamId) created.examIds.push(createdExamId);

                  // Verify student sees LIVE exam
                  const stExamsRes = await fetch(`${baseUrl}/api/v1/exams`, {
                    headers: { Authorization: `Bearer ${studentToken}` },
                  });
                  const stExamsJson = await stExamsRes.json();
                  const foundLiveExam = Array.isArray(stExamsJson.data) &&
                    stExamsJson.data.find((ex) => ex.id === createdExamId && ex.status === 'LIVE');
                  check(
                    liveExamRes.status === 201 && Boolean(foundLiveExam),
                    'Created LIVE exam appears in Student Panel exam list',
                    liveExamJson.data?.examCode || `HTTP ${liveExamRes.status}`
                  );

                  // Verify exam question is BLOCKED from Student Question Bank BEFORE exam ends
                  const stQBeforeRes = await fetch(`${baseUrl}/api/v1/questions?limit=500`, {
                    headers: { Authorization: `Bearer ${studentToken}` },
                  });
                  const stQBeforeJson = await stQBeforeRes.json();
                  const leakedBefore = Array.isArray(stQBeforeJson.data) &&
                    stQBeforeJson.data.some((q) => q.id === examOnlyQId);
                  const directQBefore = examOnlyQId
                    ? await fetch(`${baseUrl}/api/v1/questions/${examOnlyQId}`, {
                        headers: { Authorization: `Bearer ${studentToken}` },
                      })
                    : { status: 0 };
                  check(
                    stQBeforeRes.status === 200 && !leakedBefore && directQBefore.status === 403,
                    'Exam-only question is strictly hidden from Student Question Bank before exam ends',
                    `leaked=${leakedBefore}, directHTTP=${directQBefore.status}`
                  );

                  const perfBeforeRes = await fetch(`${baseUrl}/api/v1/performance/student`, {
                    headers: { Authorization: `Bearer ${studentToken}` },
                  });
                  const perfBeforeJson = await perfBeforeRes.json();
                  const pb = perfBeforeJson.data?.summary || {};
                  check(
                    perfBeforeRes.status === 200 &&
                      pb.totalExams === 0 &&
                      pb.averageScore === 0 &&
                      pb.accuracy === 0 &&
                      pb.highestScore === 0 &&
                      pb.passingRatio === 0 &&
                      Array.isArray(perfBeforeJson.data?.trendData) &&
                      perfBeforeJson.data.trendData.length === 0 &&
                      Array.isArray(perfBeforeJson.data?.subjectPerformance) &&
                      perfBeforeJson.data.subjectPerformance.length === 0,
                    'New student analytics start cleanly at 0% with empty charts before any exam'
                  );

                  // Student starts and submits the live exam cleanly
                  let examAttemptOk = false;
                  if (createdExamId) {
                    const startExRes = await fetch(`${baseUrl}/api/v1/exams/${createdExamId}/start`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
                    });
                    const startExJson = await startExRes.json();
                    const attemptId = startExJson.data?.attemptId;
                    if (startExRes.status === 200 && attemptId && examOnlyQId) {
                      const chosenOpt = (startExJson.data?.questions?.[0]?.options || [])[0];
                      await fetch(`${baseUrl}/api/v1/attempts/${attemptId}/answer`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
                        body: JSON.stringify({
                          questionId: examOnlyQId,
                          selectedOptionId: chosenOpt?.id,
                          selectedOptionKey: chosenOpt?.optionKey || 'A',
                        }),
                      });
                      const submitExRes = await fetch(`${baseUrl}/api/v1/attempts/${attemptId}/submit`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
                        body: JSON.stringify({ reason: 'MANUAL' }),
                      });
                      examAttemptOk = submitExRes.status === 200;
                    }
                  }
                  check(examAttemptOk, 'Student starts live exam, saves answer, and submits attempt');

                  const perfAfterRes = await fetch(`${baseUrl}/api/v1/performance/student`, {
                    headers: { Authorization: `Bearer ${studentToken}` },
                  });
                  const perfAfterJson = await perfAfterRes.json();
                  const pa = perfAfterJson.data?.summary || {};
                  check(
                    perfAfterRes.status === 200 &&
                      pa.totalExams >= 1 &&
                      Array.isArray(perfAfterJson.data?.trendData) &&
                      perfAfterJson.data.trendData.length >= 1,
                    'Student analytics populate automatically from real submitted exam result',
                    `totalExams=${pa.totalExams}, avg=${pa.averageScore}%`
                  );

                  // Branch Admin ends the exam -> question unlocks ONLY for matching enrolled student
                  if (createdExamId) {
                    const endExamRes = await fetch(`${baseUrl}/api/v1/exams/${createdExamId}/status`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${baToken}` },
                      body: JSON.stringify({ status: 'ENDED' }),
                    });
                    const stQAfterRes = await fetch(`${baseUrl}/api/v1/questions?limit=500`, {
                      headers: { Authorization: `Bearer ${studentToken}` },
                    });
                    const stQAfterJson = await stQAfterRes.json();
                    const releasedAfter = Array.isArray(stQAfterJson.data) &&
                      stQAfterJson.data.some((q) => q.id === examOnlyQId);
                    const directQAfter = examOnlyQId
                      ? await fetch(`${baseUrl}/api/v1/questions/${examOnlyQId}`, {
                          headers: { Authorization: `Bearer ${studentToken}` },
                        })
                      : { status: 0 };

                    let otherStudentBlocked = false;
                    if (pendUserId && pendStudentId) {
                      const { accessToken: pendToken } = generateTokens({
                        userId: pendUserId,
                        role: 'STUDENT',
                        email: `dbgpend.${pendingSuffix}@example.com`,
                        branchId: created.branchId,
                      });
                      const otherQRes = await fetch(`${baseUrl}/api/v1/questions?limit=500`, {
                        headers: { Authorization: `Bearer ${pendToken}` },
                      });
                      const otherQJson = await otherQRes.json();
                      otherStudentBlocked =
                        otherQRes.status === 200 &&
                        !(Array.isArray(otherQJson.data) && otherQJson.data.some((q) => q.id === examOnlyQId));
                    }

                    check(
                      endExamRes.status === 200 &&
                        releasedAfter &&
                        directQAfter.status === 200 &&
                        otherStudentBlocked,
                      'After exam ends, questions release ONLY to eligible course/student cohort & remain hidden from other courses',
                      `released=${releasedAfter}, directHTTP=${directQAfter.status}, otherBlocked=${otherStudentBlocked}`
                    );
                  }
                }
              }
            }
          }
        }
      }

      // 4e. Public Contact Inquiry submission -> Admin view & update -> Cleanup
      const inqPost = await fetch(`${baseUrl}/api/v1/inquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Debug Contact Customer',
          email: `dbg.inquiry.${Date.now()}@example.com`,
          mobile: '9876543210',
          subject: 'Debug Admission Inquiry',
          message: 'Testing end-to-end contact inquiry submission and inbox listing.',
        }),
      });
      const inqPostJson = await inqPost.json();
      const createdInqId = inqPostJson.data?.id;
      const inqList = await fetch(`${baseUrl}/api/v1/inquiries`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const inqListJson = await inqList.json();
      const foundInq = Array.isArray(inqListJson.data) && inqListJson.data.some((x) => x.id === createdInqId);
      let inqResolved = false;
      if (createdInqId) {
        const inqPatch = await fetch(`${baseUrl}/api/v1/inquiries/${createdInqId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ status: 'RESOLVED', adminNote: 'Checked during debug E2E' }),
        });
        inqResolved = inqPatch.status === 200;
        await fetch(`${baseUrl}/api/v1/inquiries/${createdInqId}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${adminToken}` },
        });
      }
      check(
        inqPost.status === 201 && foundInq && inqResolved,
        'Contact inquiry submits, appears in Admin inbox, updates & cleans up',
        inqPostJson.data?.inquiryCode || `HTTP ${inqPost.status}`
      );

      // 4i. All 7 Role-Based Logins, Per-Role Dashboards, RBAC Isolation & Full Load Simulation
      if (created.branchId) {
        logSection('5. All 7 Role-Based Logins, Dashboards & Full Concurrent Load Simulation');
        const tsRole = Date.now();
        const rolePassword = 'RoleTest@2026';
        const roleCreds = [
          { role: 'ADMIN', email: `dbg.admin.${tsRole}@example.com`, branchId: null },
          { role: 'BRANCH_STAFF', email: `dbg.bstaff.${tsRole}@example.com`, branchId: created.branchId },
          { role: 'EXAM_CONTROLLER', email: `dbg.ec.${tsRole}@example.com`, branchId: created.branchId },
          { role: 'TEACHER', email: `dbg.teacher.${tsRole}@example.com`, branchId: created.branchId },
        ];

        const activeRoleSessions = [];

        // Create temporary accounts for ADMIN, BRANCH_STAFF, EXAM_CONTROLLER, TEACHER
        for (const rc of roleCreds) {
          const uRes = await fetch(`${baseUrl}/api/v1/users`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({
              fullName: `Debug ${rc.role}`,
              email: rc.email,
              password: rolePassword,
              role: rc.role,
              ...(rc.branchId ? { branchId: rc.branchId } : {}),
              mobile: '9876511111',
            }),
          });
          const uJson = await uRes.json();
          if (uJson.data?.id) created.extraUserIds.push(uJson.data.id);
          check(uRes.status === 201 && Boolean(uJson.data?.id), `Create ${rc.role} account cleanly`, rc.email);

          // Real POST /api/v1/auth/login with exact userType
          const lRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: rc.email, password: rolePassword, userType: rc.role }),
          });
          const lJson = await lRes.json();
          const token = lJson.data?.accessToken;
          check(
            lRes.status === 200 && Boolean(token) && lJson.data?.user?.role === rc.role,
            `${rc.role} login succeeds with userType=${rc.role}`,
            `branchId=${lJson.data?.user?.branchId ?? 'global'}`
          );

          // Mismatched userType check
          const wrongType = rc.role === 'TEACHER' ? 'STUDENT' : 'TEACHER';
          const mismatchRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ identifier: rc.email, password: rolePassword, userType: wrongType }),
          });
          check(
            mismatchRes.status === 403,
            `${rc.role} rejects mismatched userType=${wrongType} login`,
            `HTTP ${mismatchRes.status}`
          );

          if (token) activeRoleSessions.push({ role: rc.role, token, email: rc.email, password: rolePassword });
        }

        // Add SUPER_ADMIN, BRANCH_ADMIN & STUDENT sessions
        const spCode = created.studentProfileId
          ? (await prisma.studentProfile.findUnique({ where: { id: created.studentProfileId }, select: { studentId: true } }))?.studentId
          : null;
        if (created.branchAdminUserId) {
          const baRec = await prisma.user.findUnique({ where: { id: created.branchAdminUserId } });
          if (baRec) {
            const baLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ identifier: baRec.email, password: 'DebugBranch@2026', userType: 'BRANCH_ADMIN' }),
            });
            const baLoginJson = await baLoginRes.json();
            check(
              baLoginRes.status === 200 && baLoginJson.data?.user?.role === 'BRANCH_ADMIN',
              'BRANCH_ADMIN login succeeds with userType=BRANCH_ADMIN'
            );
            if (baLoginJson.data?.accessToken) {
              activeRoleSessions.push({ role: 'BRANCH_ADMIN', token: baLoginJson.data.accessToken, email: baRec.email, password: 'DebugBranch@2026' });
            }
          }
        }
        if (created.studentUserId && spCode) {
          const stRec = await prisma.user.findUnique({ where: { id: created.studentUserId } });
          if (stRec) {
            const stIdLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ identifier: spCode, password: 'DebugStudent@2026', userType: 'STUDENT' }),
            });
            const stIdLoginJson = await stIdLoginRes.json();
            check(
              stIdLoginRes.status === 200 && stIdLoginJson.data?.user?.studentId === spCode,
              'STUDENT login succeeds by Student ID & userType=STUDENT',
              spCode
            );
            if (stIdLoginJson.data?.accessToken) {
              activeRoleSessions.push({ role: 'STUDENT', token: stIdLoginJson.data.accessToken, identifier: spCode, password: 'DebugStudent@2026' });
            }
          }
        }
        activeRoleSessions.push({ role: 'SUPER_ADMIN', token: adminToken });

        // Test every role's dedicated dashboard API & RBAC isolation
        for (const sess of activeRoleSessions) {
          const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
            headers: { Authorization: `Bearer ${sess.token}` },
          });
          let dashOk = false;
          let rbacOk = true;

          if (sess.role === 'SUPER_ADMIN' || sess.role === 'ADMIN') {
            const dRes = await fetch(`${baseUrl}/api/v1/performance/admin`, {
              headers: { Authorization: `Bearer ${sess.token}` },
            });
            const dJson = await dRes.json();
            dashOk = dRes.status === 200 && typeof dJson.data?.stats?.totalStudents === 'number';
          } else if (sess.role === 'BRANCH_ADMIN') {
            const dRes = await fetch(`${baseUrl}/api/v1/branches/current`, {
              headers: { Authorization: `Bearer ${sess.token}` },
            });
            const denyPerf = await fetch(`${baseUrl}/api/v1/performance/admin`, {
              headers: { Authorization: `Bearer ${sess.token}` },
            });
            dashOk = dRes.status === 200;
            rbacOk = denyPerf.status === 403;
          } else if (sess.role === 'TEACHER' || sess.role === 'BRANCH_STAFF' || sess.role === 'EXAM_CONTROLLER') {
            const dRes = await fetch(`${baseUrl}/api/v1/performance/admin`, {
              headers: { Authorization: `Bearer ${sess.token}` },
            });
            const dJson = await dRes.json();
            const denyPay = await fetch(`${baseUrl}/api/v1/payments`, {
              headers: { Authorization: `Bearer ${sess.token}` },
            });
            dashOk = dRes.status === 200 && Boolean(dJson.data?.stats);
            rbacOk = denyPay.status === 403;
          } else if (sess.role === 'STUDENT') {
            const [pRes, sRes, eRes, mRes] = await Promise.all([
              fetch(`${baseUrl}/api/v1/performance/student`, { headers: { Authorization: `Bearer ${sess.token}` } }),
              fetch(`${baseUrl}/api/v1/subscriptions/my-subscription`, { headers: { Authorization: `Bearer ${sess.token}` } }),
              fetch(`${baseUrl}/api/v1/exams`, { headers: { Authorization: `Bearer ${sess.token}` } }),
              fetch(`${baseUrl}/api/v1/materials?limit=4`, { headers: { Authorization: `Bearer ${sess.token}` } }),
            ]);
            const denyAdm = await fetch(`${baseUrl}/api/v1/performance/admin`, {
              headers: { Authorization: `Bearer ${sess.token}` },
            });
            dashOk = pRes.status === 200 && sRes.status === 200 && eRes.status === 200 && mRes.status === 200;
            rbacOk = denyAdm.status === 403;
          }

          check(
            meRes.status === 200 && dashOk && rbacOk,
            `${sess.role} dashboard loads cleanly with strict RBAC isolation`,
            `me=${meRes.status}, dash=${dashOk}, rbac=${rbacOk}`
          );
        }

        // Full Concurrent Load Simulation: 60 simultaneous mixed logins + dashboard reads + public reads
        const loadJobs = [];
        for (let i = 0; i < 60; i++) {
          const sess = activeRoleSessions[i % activeRoleSessions.length];
          const mod = i % 3;
          if (mod === 0 && sess.password) {
            loadJobs.push(async () => {
              const t0 = Date.now();
              const r = await fetch(`${baseUrl}/api/v1/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  identifier: sess.identifier || sess.email,
                  password: sess.password,
                  userType: sess.role,
                }),
              });
              return { status: r.status, ms: Date.now() - t0 };
            });
          } else if (mod === 1) {
            const ep =
              sess.role === 'BRANCH_ADMIN'
                ? '/api/v1/branches/current'
                : sess.role === 'STUDENT'
                ? '/api/v1/performance/student'
                : '/api/v1/performance/admin';
            loadJobs.push(async () => {
              const t0 = Date.now();
              const r = await fetch(`${baseUrl}${ep}`, {
                headers: { Authorization: `Bearer ${sess.token}` },
              });
              return { status: r.status, ms: Date.now() - t0 };
            });
          } else {
            loadJobs.push(async () => {
              const t0 = Date.now();
              const r = await fetch(`${baseUrl}/api/v1/courses`);
              return { status: r.status, ms: Date.now() - t0 };
            });
          }
        }

        const tLoadStart = Date.now();
        const loadResults = await Promise.all(loadJobs.map((fn) => fn()));
        const totalLoadMs = Date.now() - tLoadStart;
        const loadFailures = loadResults.filter((r) => r.status !== 200);
        const avgMs = Math.round(loadResults.reduce((s, r) => s + r.ms, 0) / loadResults.length);
        const maxMs = Math.max(...loadResults.map((r) => r.ms));
        check(
          loadFailures.length === 0,
          'Full Load Test: 60 concurrent mixed role logins, dashboards & API requests (0 errors)',
          `${loadResults.length - loadFailures.length}/${loadResults.length} HTTP 200 in ${totalLoadMs}ms (avg ${avgMs}ms, max ${maxMs}ms${loadFailures.length ? `, err=${loadFailures.map((f) => f.status).slice(0, 5).join(',')}` : ''})`
        );
      }

      // ------------------------------------------------------------------
      // 6. Universal Bulk Upload (.xlsx / .csv Templates, Preview & Exam Upload)
      // ------------------------------------------------------------------
      logSection('6. Universal Bulk Upload (Excel / CSV Templates & Exam Questions)');
      const {
        parseSpreadsheetUpload,
        buildWorkbookBuffer,
      } = require(path.join(rootDir, 'backend/src/utils/spreadsheetEngine'));

      const secRes = await fetch(`${baseUrl}/api/v1/bulk/sections`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const secJson = await secRes.json();
      check(
        secRes.status === 200 && Array.isArray(secJson.data) && secJson.data.length >= 14,
        'Bulk upload registry lists all admin sections',
        `${secJson.data?.length || 0} sections`
      );

      // Download Blank Excel (.xlsx) & Blank CSV (.csv) + Sample Excel (.xlsx)
      const [blankXlsxRes, blankCsvRes, sampleXlsxRes] = await Promise.all([
        fetch(`${baseUrl}/api/v1/bulk/templates/questions?format=xlsx&mode=blank`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${baseUrl}/api/v1/bulk/templates/questions?format=csv&mode=blank`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
        fetch(`${baseUrl}/api/v1/bulk/templates/questions?format=xlsx&mode=sample`, {
          headers: { Authorization: `Bearer ${adminToken}` },
        }),
      ]);

      const blankXlsxBuf = Buffer.from(await blankXlsxRes.arrayBuffer());
      const blankCsvText = await blankCsvRes.text();
      const sampleXlsxBuf = Buffer.from(await sampleXlsxRes.arrayBuffer());

      const parsedBlankXlsx = parseSpreadsheetUpload({ buffer: blankXlsxBuf, fileName: 'blank.xlsx' });
      const parsedSampleXlsx = parseSpreadsheetUpload({ buffer: sampleXlsxBuf, fileName: 'sample.xlsx' });

      check(
        blankXlsxRes.status === 200 &&
          blankXlsxBuf[0] === 0x50 &&
          blankXlsxBuf[1] === 0x4b &&
          parsedBlankXlsx.headers.includes('questionText') &&
          parsedBlankXlsx.totalRows === 0,
        'Blank Question Excel (.xlsx) template downloads cleanly with empty row body',
        `headers=${parsedBlankXlsx.headers.length}, rows=${parsedBlankXlsx.totalRows}`
      );
      check(
        blankCsvRes.status === 200 &&
          blankCsvText.includes('questionText,questionType') &&
          blankCsvText.trim().split(/\r?\n/).length === 1,
        'Blank Question CSV template downloads with headers only'
      );
      check(
        sampleXlsxRes.status === 200 && parsedSampleXlsx.totalRows >= 2,
        'Sample Question Excel (.xlsx) template parses back accurately',
        `rows=${parsedSampleXlsx.totalRows}`
      );

      // Build test Excel workbook with 2 valid questions + 1 malformed row to check counters
      const qTestXlsx = buildWorkbookBuffer({
        sheetName: 'Questions',
        mode: 'sample',
        columns: [
          { key: 'questionText' },
          { key: 'questionType' },
          { key: 'marks' },
          { key: 'negativeMarks' },
          { key: 'difficulty' },
          { key: 'optionA' },
          { key: 'optionB' },
          { key: 'optionC' },
          { key: 'optionD' },
          { key: 'correctAnswer' },
        ],
        sampleRows: [
          {
            questionText: 'Bulk Excel Question 1: Square root of 144?',
            questionType: 'MCQ_SINGLE',
            marks: 2,
            negativeMarks: 0.5,
            difficulty: 'EASY',
            optionA: '10',
            optionB: '11',
            optionC: '12',
            optionD: '14',
            correctAnswer: 'C',
          },
          {
            questionText: 'Bulk Excel Question 2: Light travels faster than sound.',
            questionType: 'TRUE_FALSE',
            marks: 1,
            negativeMarks: 0,
            difficulty: 'EASY',
            optionA: 'True',
            optionB: 'False',
            optionC: '',
            optionD: '',
            correctAnswer: 'A',
          },
          {
            questionText: '',
            questionType: 'MCQ_SINGLE',
            marks: 1,
            negativeMarks: 0,
            difficulty: 'MEDIUM',
            optionA: 'X',
            optionB: 'Y',
            optionC: '',
            optionD: '',
            correctAnswer: 'A',
          },
        ],
      });

      const previewFd = new FormData();
      previewFd.append('entityType', 'questions');
      previewFd.append(
        'file',
        new Blob([qTestXlsx], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
        'exam_questions_test.xlsx'
      );
      const previewRes = await fetch(`${baseUrl}/api/v1/bulk/preview`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: previewFd,
      });
      const previewJson = await previewRes.json();
      check(
        previewRes.status === 200 &&
          previewJson.data?.totalRows === 3 &&
          previewJson.data?.validCount === 2 &&
          previewJson.data?.errorCount === 1,
        'Bulk pre-upload Excel (.xlsx) preview accurately counts total, valid & error rows',
        `total=${previewJson.data?.totalRows}, valid=${previewJson.data?.validCount}, errors=${previewJson.data?.errorCount}`
      );

      // Upload Excel directly into live test Exam created earlier
      const targetExamId = created.examIds[0];
      if (targetExamId) {
        const beforeEqCount = await prisma.examQuestion.count({ where: { examId: targetExamId } });
        const examUploadFd = new FormData();
        examUploadFd.append(
          'file',
          new Blob([qTestXlsx], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          }),
          'exam_questions_upload.xlsx'
        );
        const examUpRes = await fetch(`${baseUrl}/api/v1/exams/${targetExamId}/bulk-import-questions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${adminToken}` },
          body: examUploadFd,
        });
        const examUpJson = await examUpRes.json();
        if (Array.isArray(examUpJson.data?.importedIds)) {
          created.questionIds.push(...examUpJson.data.importedIds);
        }
        const afterEqCount = await prisma.examQuestion.count({ where: { examId: targetExamId } });
        check(
          examUpRes.status === 201 &&
            examUpJson.data?.totalRows === 3 &&
            examUpJson.data?.importedCount === 2 &&
            examUpJson.data?.skippedCount === 1 &&
            afterEqCount === beforeEqCount + 2,
          'Bulk Excel (.xlsx) uploads directly to Examination with exact count & exam attachment',
          `uploaded=${examUpJson.data?.importedCount}/${examUpJson.data?.totalRows}, attachedDelta=${afterEqCount - beforeEqCount}`
        );
      }

      // Multi-section bulk import tests (Courses, Curriculum Classes, Materials, Plans)
      const tsBulk = Date.now();
      const courseCsv = `name,code,price,duration,status\nBulk Physics Course,${`BPHY${String(tsBulk).slice(-4)}`},1500,6 Months,ACTIVE\n`;
      const bCourseRes = await fetch(`${baseUrl}/api/v1/bulk/import/courses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ csvText: courseCsv }),
      });
      const bCourseJson = await bCourseRes.json();
      if (Array.isArray(bCourseJson.data?.createdIds)) created.bulkCourseIds.push(...bCourseJson.data.createdIds);
      check(
        bCourseRes.status === 201 && bCourseJson.data?.importedCount === 1,
        'Bulk upload works for Courses section',
        `imported=${bCourseJson.data?.importedCount}`
      );

      const classCsv = `name,code,status\nBulk Debug Grade ${tsBulk},BG-${String(tsBulk).slice(-3)},ACTIVE\n`;
      const bClassRes = await fetch(`${baseUrl}/api/v1/bulk/import/curriculum-classes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ csvText: classCsv }),
      });
      const bClassJson = await bClassRes.json();
      if (Array.isArray(bClassJson.data?.createdIds)) created.bulkClassIds.push(...bClassJson.data.createdIds);
      check(
        bClassRes.status === 201 && bClassJson.data?.importedCount === 1,
        'Bulk upload works for Curriculum Target Classes section',
        `imported=${bClassJson.data?.importedCount}`
      );

      const matCsv = `title,type,fileUrl,isDownloadable\nBulk Uploaded Material Link,LINK,https://example.org/handbook.pdf,true\n`;
      const bMatRes = await fetch(`${baseUrl}/api/v1/bulk/import/materials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ csvText: matCsv, courseId: created.courseId }),
      });
      const bMatJson = await bMatRes.json();
      if (Array.isArray(bMatJson.data?.createdIds)) created.bulkMaterialIds.push(...bMatJson.data.createdIds);
      check(
        bMatRes.status === 201 && bMatJson.data?.importedCount === 1,
        'Bulk upload works for Study Materials section',
        `imported=${bMatJson.data?.importedCount}`
      );

      const planCsv = `name,code,price,durationDays,maxExams,status\nBulk Plan ${tsBulk},BPLN-${String(tsBulk).slice(-5)},399,30,25,ACTIVE\n`;
      const bPlanRes = await fetch(`${baseUrl}/api/v1/bulk/import/plans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ csvText: planCsv }),
      });
      const bPlanJson = await bPlanRes.json();
      if (Array.isArray(bPlanJson.data?.createdIds)) created.bulkPlanIds.push(...bPlanJson.data.createdIds);
      check(
        bPlanRes.status === 201 && bPlanJson.data?.importedCount === 1,
        'Bulk upload works for Subscription Plans section',
        `imported=${bPlanJson.data?.importedCount}`
      );
    }

    // ------------------------------------------------------------------
    // 7. Hardening Verification (XLSX Edge Cases, Rate Limiter, UI Audit Gate)
    // ------------------------------------------------------------------
    logSection('7. Hardening Verification (XLSX Edge Cases, Rate Limiter, UI Audit Gate)');
    {
      const { parseSpreadsheetUpload } = require('../backend/src/utils/spreadsheetEngine');
      const { BoundedMemoryRateStore, RedisRateLimitStore } = require('../backend/src/middleware/rateLimiter');

      // 7a. OpenXML .xlsx merged banner + vertical merge + un-cached formula + ISO date test
      const buildTestZip = (files) => {
        const crcTable = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
          let c = i;
          for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
          crcTable[i] = c >>> 0;
        }
        const crc32Buf = (buf) => {
          let crc = 0xffffffff;
          for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
          return (crc ^ 0xffffffff) >>> 0;
        };
        const locals = [];
        const centrals = [];
        let offset = 0;
        for (const f of files) {
          const nameBuf = Buffer.from(f.name, 'utf8');
          const rawBuf = Buffer.from(f.content, 'utf8');
          const sum = crc32Buf(rawBuf);
          const lfh = Buffer.alloc(30);
          lfh.writeUInt32LE(0x04034b50, 0);
          lfh.writeUInt16LE(20, 4);
          lfh.writeUInt16LE(0x0800, 6);
          lfh.writeUInt16LE(0, 8);
          lfh.writeUInt32LE(sum, 14);
          lfh.writeUInt32LE(rawBuf.length, 18);
          lfh.writeUInt32LE(rawBuf.length, 22);
          lfh.writeUInt16LE(nameBuf.length, 26);
          locals.push(lfh, nameBuf, rawBuf);
          const cdh = Buffer.alloc(46);
          cdh.writeUInt32LE(0x02014b50, 0);
          cdh.writeUInt16LE(20, 4);
          cdh.writeUInt16LE(20, 6);
          cdh.writeUInt16LE(0x0800, 8);
          cdh.writeUInt16LE(0, 10);
          cdh.writeUInt32LE(sum, 16);
          cdh.writeUInt32LE(rawBuf.length, 20);
          cdh.writeUInt32LE(rawBuf.length, 24);
          cdh.writeUInt16LE(nameBuf.length, 28);
          cdh.writeUInt32LE(offset, 42);
          centrals.push(cdh, nameBuf);
          offset += lfh.length + nameBuf.length + rawBuf.length;
        }
        const cdBuf = Buffer.concat(centrals);
        const eocd = Buffer.alloc(22);
        eocd.writeUInt32LE(0x06054b50, 0);
        eocd.writeUInt16LE(files.length, 8);
        eocd.writeUInt16LE(files.length, 10);
        eocd.writeUInt32LE(cdBuf.length, 12);
        eocd.writeUInt32LE(offset, 16);
        return Buffer.concat([...locals, cdBuf, eocd]);
      };

      const sheetXml = `<?xml version="1.0" encoding="UTF-8"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>LSC Institutional Banner</t></is></c></row>
    <row r="2">
      <c r="A2" t="inlineStr"><is><t>questionText</t></is></c>
      <c r="B2" t="inlineStr"><is><t>marks</t></is></c>
      <c r="C2" t="inlineStr"><is><t>date</t></is></c>
    </row>
    <row r="3">
      <c r="A3" t="inlineStr"><is><t>What is 2 + 3*2?</t></is></c>
      <c r="B3"><f>2+3*2</f></c>
      <c r="C3" t="d"><v>2026-12-30T10:00:00Z</v></c>
    </row>
    <row r="4">
      <c r="B4"><v>4</v></c>
      <c r="C4" t="d"><v>2026-12-31</v></c>
    </row>
  </sheetData>
  <mergeCells count="2">
    <mergeCell ref="A1:C1"/>
    <mergeCell ref="A3:A4"/>
  </mergeCells>
</worksheet>`;

      const xlsxBuf = buildTestZip([
        {
          name: 'xl/workbook.xml',
          content: '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>',
        },
        {
          name: 'xl/_rels/workbook.xml.rels',
          content: '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
        },
        {
          name: 'xl/worksheets/sheet1.xml',
          content: sheetXml,
        },
      ]);

      const parsedXlsx = parseSpreadsheetUpload({ buffer: xlsxBuf, fileName: 'hardening.xlsx' });
      check(
        parsedXlsx.totalRows === 2 &&
          parsedXlsx.rows[0]?.marks === '8' &&
          parsedXlsx.rows[0]?.date === '2026-12-30' &&
          parsedXlsx.rows[1]?.questionText === 'What is 2 + 3*2?' &&
          parsedXlsx.rows[1]?._rowNumber === 4,
        'XLSX engine skips banner headers, evaluates formulas, parses ISO dates & propagates vertical merges',
        `rows=${parsedXlsx.totalRows}, marks=${parsedXlsx.rows[0]?.marks}, date=${parsedXlsx.rows[0]?.date}, mergedQ=${parsedXlsx.rows[1]?.questionText}`
      );

      // 7b. SpreadsheetML XML (.xls) non-greedy <Cell/> parsing
      const smlXml = `<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="S1"><Table><Row><Cell><Data ss:Type="String">colA</Data></Cell><Cell><Data ss:Type="String">colB</Data></Cell></Row><Row><Cell/><Cell ss:Index="2"><Data ss:Type="String">Algebra</Data></Cell></Row></Table></Worksheet></Workbook>`;
      const parsedSml = parseSpreadsheetUpload({ buffer: Buffer.from(smlXml, 'utf8'), fileName: 'legacy.xls' });
      check(
        parsedSml.totalRows === 1 && parsedSml.rows[0]?.colB === 'Algebra' && parsedSml.rows[0]?.colA === '',
        'SpreadsheetML .xls non-greedy self-closing <Cell/> parser preserves column alignment',
        `colA="${parsedSml.rows[0]?.colA}", colB="${parsedSml.rows[0]?.colB}"`
      );

      // 7c. Bounded & Redis Rate Limit Store verification
      const memStore = new BoundedMemoryRateStore(60000);
      memStore.init({ windowMs: 60000 });
      const h1 = memStore.increment('rl-test-1');
      const h2 = memStore.increment('rl-test-1');
      memStore.decrement('rl-test-1');
      const h3 = memStore.increment('rl-test-1');
      memStore.resetKey('rl-test-1');
      const h4 = memStore.increment('rl-test-1');
      for (let i = 0; i < 20010; i++) {
        memStore.increment(`rl-bound-${i}`);
      }
      const boundedSize = memStore.hits.size;
      if (memStore.pruneTimer) clearInterval(memStore.pruneTimer);

      const net = require('net');
      const crypto = require('crypto');
      const { pathToFileURL } = require('url');

      const fallbackRedis = new RedisRateLimitStore({ redisUrl: 'redis://127.0.0.1:63999/0', windowMs: 60000 });
      fallbackRedis.init({ windowMs: 60000 });
      const rf = await fallbackRedis.increment('rl-fallback-1');
      if (fallbackRedis.fallback?.pruneTimer) clearInterval(fallbackRedis.fallback.pruneTimer);

      // 7c-ii. Real Loopback TCP RESP2 Server testing RedisRateLimitStore live over sockets
      const redisCounters = new Map();
      const respServer = net.createServer((socket) => {
        let buf = '';
        socket.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          while (buf.startsWith('*')) {
            const parts = buf.split('\r\n');
            const argCount = parseInt(parts[0].slice(1), 10);
            if (!Number.isFinite(argCount) || parts.length < 1 + argCount * 2 + 1) break;
            const args = [];
            let cursor = 1;
            for (let k = 0; k < argCount; k++) {
              args.push(parts[cursor + 1]);
              cursor += 2;
            }
            buf = parts.slice(cursor).join('\r\n');
            const cmd = (args[0] || '').toUpperCase();
            if (cmd === 'AUTH' || cmd === 'SELECT') {
              socket.write('+OK\r\n');
            } else if (cmd === 'INCR') {
              const v = (redisCounters.get(args[1]) || 0) + 1;
              redisCounters.set(args[1], v);
              socket.write(`:${v}\r\n`);
            } else if (cmd === 'DECR') {
              const v = Math.max(0, (redisCounters.get(args[1]) || 1) - 1);
              redisCounters.set(args[1], v);
              socket.write(`:${v}\r\n`);
            } else if (cmd === 'PEXPIRE' || cmd === 'DEL') {
              if (cmd === 'DEL') redisCounters.delete(args[1]);
              socket.write(':1\r\n');
            } else if (cmd === 'PTTL') {
              socket.write(':60000\r\n');
            } else {
              socket.write('-ERR unknown command\r\n');
            }
          }
        });
      });

      await new Promise((res) => respServer.listen(0, '127.0.0.1', res));
      const { port: redisPort } = respServer.address();
      const liveRedisStore = new RedisRateLimitStore({
        redisUrl: `redis://:dbgpass@127.0.0.1:${redisPort}/2`,
        prefix: 'dbg:',
        windowMs: 60000,
      });
      const rHit1 = await liveRedisStore.increment('socket-user');
      const rHit2 = await liveRedisStore.increment('socket-user');
      await liveRedisStore.resetKey('socket-user');
      const rHit3 = await liveRedisStore.increment('socket-user');
      if (liveRedisStore.fallback?.pruneTimer) clearInterval(liveRedisStore.fallback.pruneTimer);
      await new Promise((res) => respServer.close(res));

      check(
        h1.totalHits === 1 &&
          h2.totalHits === 2 &&
          h3.totalHits === 2 &&
          h4.totalHits === 1 &&
          boundedSize <= 20000 &&
          rf.totalHits === 1 &&
          rHit1.totalHits === 1 &&
          rHit2.totalHits === 2 &&
          rHit3.totalHits === 1,
        'BoundedMemoryRateStore caps memory <= 20k & live TCP RESP2 RedisRateLimitStore verified',
        `mem=[${h1.totalHits},${h2.totalHits},${h4.totalHits}], maxMap=${boundedSize}, fallback=${rf.totalHits}, liveTcpRedis=[${rHit1.totalHits},${rHit2.totalHits},reset->${rHit3.totalHits}]`
      );

      // 7d. UI Consistency, Zero Native confirm()/alert(), Top-Layer Popover & Nested Math Engine
      const walkSrcFiles = (dir) => {
        const out = [];
        if (!fs.existsSync(dir)) return out;
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) out.push(...walkSrcFiles(full));
          else if (/\.(jsx?|tsx?)$/.test(entry.name)) out.push(full);
        }
        return out;
      };
      const uiFiles = [
        ...walkSrcFiles(path.join(rootDir, 'frontend/app')),
        ...walkSrcFiles(path.join(rootDir, 'frontend/components')),
      ];
      let nativeConfirmCount = 0;
      let nativeAlertCount = 0;
      let literalPlusButtonCount = 0;
      for (const file of uiFiles) {
        const rawSrc = fs.readFileSync(file, 'utf8');
        const codeOnly = rawSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
        if (/(?:^|[^\w.$])(?:window\.)?confirm\s*\(/.test(codeOnly)) nativeConfirmCount++;
        if (/(?:^|[^\w.$])(?:window\.)?alert\s*\(/.test(codeOnly)) nativeAlertCount++;
        if (/>\s*\+\s*(?:Add|Create)\b/.test(rawSrc)) literalPlusButtonCount++;
      }
      const modalSrc = fs.readFileSync(path.join(rootDir, 'frontend/components/ui/Modal.jsx'), 'utf8');
      const toastSrc = fs.readFileSync(path.join(rootDir, 'frontend/components/ui/ToastHost.jsx'), 'utf8');
      const mathEditSrc = fs.readFileSync(path.join(rootDir, 'frontend/components/ui/QuestionRichEditor.jsx'), 'utf8');
      const cssSrc = fs.readFileSync(path.join(rootDir, 'frontend/styles/globals.css'), 'utf8');
      const attemptSrc = fs.readFileSync(path.join(rootDir, 'frontend/app/exam/[examId]/attempt/[attemptId]/page.js'), 'utf8');
      const submittedSrc = fs.readFileSync(path.join(rootDir, 'frontend/app/exam/[examId]/submitted/page.js'), 'utf8');
      const instructionsSrc = fs.readFileSync(path.join(rootDir, 'frontend/app/exam/[examId]/instructions/page.js'), 'utf8');
      const studentLayoutSrc = fs.readFileSync(path.join(rootDir, 'frontend/app/student/layout.js'), 'utf8');

      const omrSrc = fs.readFileSync(path.join(rootDir, 'frontend/app/admin/omr/page.js'), 'utf8');
      const examUxValid =
        !attemptSrc.includes('Attempt #') &&
        attemptSrc.includes('String.fromCharCode(65 + optIdx)') &&
        attemptSrc.includes('exitFullscreenMode') &&
        submittedSrc.includes('exitFullscreen') &&
        submittedSrc.includes('resultReleased') &&
        instructionsSrc.includes('exitFullscreen') &&
        studentLayoutSrc.includes('exitFullscreen') &&
        omrSrc.includes('role="tablist"') &&
        !omrSrc.includes("'96%'") &&
        !omrSrc.includes("'74.5'") &&
        !omrSrc.includes('totalAttempts: 45') &&
        fs.readFileSync(path.join(rootDir, 'frontend/app/admin/exams/page.js'), 'utf8').includes('computeAutoEndAt') &&
        fs.readFileSync(path.join(rootDir, 'frontend/app/admin/exams/page.js'), 'utf8').includes('showImmediateResult') &&
        fs.readFileSync(path.join(rootDir, 'frontend/app/admin/results/page.js'), 'utf8').includes('Hide Marks') &&
        fs.readFileSync(path.join(rootDir, 'frontend/app/student/results/page.js'), 'utf8').includes('pendingReviews');

      const qfTmpPath = path.join(os.tmpdir(), `lsc-qf-check-${process.pid}-${Date.now()}.mjs`);
      fs.copyFileSync(path.join(rootDir, 'frontend/lib/questionFormatter.js'), qfTmpPath);
      let formatQuestionHtml;
      try {
        ({ formatQuestionHtml } = await import(pathToFileURL(qfTmpPath).href));
      } finally {
        fs.unlinkSync(qfTmpPath);
      }
      const nestedMathOut = formatQuestionHtml(
        '$$\\frac{\\sqrt{x^{2}+1}}{a^{2}+b_{1}} + \\binom{n}{k}$$ <script>alert(1)</script>'
      );
      const mathValid =
        nestedMathOut.includes('class="math-frac"') &&
        nestedMathOut.includes('class="math-sqrt"') &&
        nestedMathOut.includes('<sup>2</sup>') &&
        nestedMathOut.includes('<sub>1</sub>') &&
        !nestedMathOut.includes('<script>');

      check(
        nativeConfirmCount === 0 &&
          nativeAlertCount === 0 &&
          literalPlusButtonCount === 0 &&
          modalSrc.includes('<dialog') &&
          toastSrc.includes('popover') &&
          mathEditSrc.includes('superscript') &&
          cssSrc.includes('.math-expr') &&
          mathValid &&
          examUxValid,
        'UI Consistency Gate (0 confirm(), 0 alert(), native <dialog>, Popover ToastHost, Nested LaTeX & Exam UX)',
        `confirm=${nativeConfirmCount}, alert=${nativeAlertCount}, literalPlus=${literalPlusButtonCount}, nestedMath=${mathValid}, examUx=${examUxValid}`
      );

      // 7e. Payment Security: Duplicate UTR Fraud Rejection, Webhook HMAC Settlement & Signed Receipt
      if (created.studentUserId && created.planId && baseUrl) {
        const studentUserRec = await prisma.user.findUnique({ where: { id: created.studentUserId } });
        if (studentUserRec) {
          const { accessToken: stuJwt } = generateTokens({
            userId: studentUserRec.id,
            role: studentUserRec.role,
            email: studentUserRec.email,
            branchId: studentUserRec.branchId,
          });
          const tinyPng = Buffer.from(
            'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
            'base64'
          );
          const uniqueUtr = `UTRDBG${Date.now()}`;
          const fd1 = new FormData();
          fd1.append('planId', String(created.planId));
          fd1.append('paymentMethod', 'UPI');
          fd1.append('transactionId', uniqueUtr);
          fd1.append('amount', '9999');
          fd1.append('paymentProof', new Blob([tinyPng], { type: 'image/png' }), 'receipt.png');

          const subRes1 = await fetch(`${baseUrl}/api/v1/payments`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${stuJwt}` },
            body: fd1,
          });
          const subJson1 = await subRes1.json();
          const newPayId = subJson1.data?.payment?.id;
          const newPayRef = subJson1.data?.payment?.paymentReference;

          const fdDup = new FormData();
          fdDup.append('planId', String(created.planId));
          fdDup.append('paymentMethod', 'UPI');
          fdDup.append('transactionId', uniqueUtr.toLowerCase());
          fdDup.append('amount', '9999');
          fdDup.append('paymentProof', new Blob([tinyPng], { type: 'image/png' }), 'receipt2.png');

          const dupRes = await fetch(`${baseUrl}/api/v1/payments`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${stuJwt}` },
            body: fdDup,
          });
          const dupJson = await dupRes.json();
          check(
            subRes1.status === 201 && dupRes.status === 409 && dupJson.code === 'DUPLICATE_TRANSACTION_ID',
            'Payment engine accepts unique UTR and blocks duplicate UTR replay with HTTP 409',
            `first=${subRes1.status} (${newPayRef}), duplicate=${dupRes.status} (${dupJson.code})`
          );

          if (newPayRef && newPayId) {
            const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || 'lsc_debug_webhook_secret_2026';
            const hookBody = JSON.stringify({
              provider: 'RAZORPAY',
              paymentReference: newPayRef,
              transactionId: uniqueUtr,
              amount: 9999,
              status: 'CAPTURED',
            });
            const badHookRes = await fetch(`${baseUrl}/api/v1/payments/webhook/razorpay`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-razorpay-signature': '0'.repeat(64),
              },
              body: hookBody,
            });
            const validSig = crypto.createHmac('sha256', webhookSecret).update(hookBody).digest('hex');
            const goodHookRes = await fetch(`${baseUrl}/api/v1/payments/webhook/razorpay`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-razorpay-signature': `sha256=${validSig}`,
              },
              body: hookBody,
            });
            const goodHookJson = await goodHookRes.json();
            const rcvRes = await fetch(`${baseUrl}/api/v1/payments/${newPayId}/receipt`, {
              headers: { Authorization: `Bearer ${stuJwt}` },
            });
            const rcvJson = await rcvRes.json();
            const digest = rcvJson.data?.verificationDigest;

            const verifyGoodRes = await fetch(`${baseUrl}/api/v1/payments/verify-receipt`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stuJwt}` },
              body: JSON.stringify({ paymentReference: newPayRef, digest }),
            });
            const verifyGoodJson = await verifyGoodRes.json();

            const verifyBadRes = await fetch(`${baseUrl}/api/v1/payments/verify-receipt`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stuJwt}` },
              body: JSON.stringify({ paymentReference: newPayRef, digest: 'f'.repeat(64) }),
            });
            const verifyBadJson = await verifyBadRes.json();

            check(
              badHookRes.status === 401 &&
                goodHookRes.status === 200 &&
                goodHookJson.data?.verified === true &&
                rcvRes.status === 200 &&
                Boolean(digest) &&
                verifyGoodJson.data?.valid === true &&
                verifyBadJson.data?.valid === false,
              'Payment webhook rejects bad HMAC (401), auto-verifies valid HMAC (200) & verifies receipt digest',
              `badSig=${badHookRes.status}, goodHook=${goodHookRes.status}, code=${rcvJson.data?.verificationCode}, valid=${verifyGoodJson.data?.valid}, tampered=${verifyBadJson.data?.valid}`
            );
          }
        }
      }

      // 7f. Exam Schedule Duration Bounds & Delayed Result Visibility E2E
      if (superAdmin && created.branchId && created.courseId && created.studentUserId && baseUrl) {
        const admToken = generateTokens({
          userId: superAdmin.id,
          role: superAdmin.role,
          email: superAdmin.email,
          branchId: superAdmin.branchId,
        }).accessToken;
        const stuRec7f = await prisma.user.findUnique({ where: { id: created.studentUserId } });
        const stuToken7f = stuRec7f
          ? generateTokens({
              userId: stuRec7f.id,
              role: 'STUDENT',
              email: stuRec7f.email,
              branchId: created.branchId,
            }).accessToken
          : null;

        const q7fRes = await fetch(`${baseUrl}/api/v1/questions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken}` },
          body: JSON.stringify({
            courseId: created.courseId,
            questionText: 'Debug 7f visibility & schedule validation question?',
            questionType: 'MCQ_SINGLE',
            marks: 5,
            negativeMarks: 0,
            options: [
              { optionKey: 'A', optionText: 'Opt A', isCorrect: true },
              { optionKey: 'B', optionText: 'Opt B', isCorrect: false },
            ],
          }),
        });
        const q7fJson = await q7fRes.json();
        const q7fId = q7fJson.data?.id;
        if (q7fId) created.questionIds.push(q7fId);

        const baseStart = new Date(Date.now() - 60000);
        const tooShortEnd = new Date(baseStart.getTime() + 10 * 60000);
        const validLongEnd = new Date(baseStart.getTime() + 120 * 60000);

        const badSchedRes = await fetch(`${baseUrl}/api/v1/exams`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken}` },
          body: JSON.stringify({
            title: 'Debug Short Schedule Reject',
            courseId: created.courseId,
            scope: 'BRANCH',
            branchId: created.branchId,
            durationMinutes: 45,
            startAt: baseStart.toISOString(),
            endAt: tooShortEnd.toISOString(),
          }),
        });

        const delayedExRes = await fetch(`${baseUrl}/api/v1/exams`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken}` },
          body: JSON.stringify({
            title: 'Debug Hidden Result Exam',
            courseId: created.courseId,
            scope: 'BRANCH',
            branchId: created.branchId,
            durationMinutes: 45,
            totalMarks: 5,
            passMarks: 2,
            showImmediateResult: false,
            startAt: baseStart.toISOString(),
            endAt: validLongEnd.toISOString(),
            selectedQuestions: q7fId ? [{ questionId: q7fId, marks: 5, negativeMarks: 0 }] : [],
          }),
        });
        const delayedExJson = await delayedExRes.json();
        const delayedExId = delayedExJson.data?.id;
        if (delayedExId) created.examIds.push(delayedExId);

        let visFlowOk = false;
        let detailMsg7f = `badSched=${badSchedRes.status}, createHidden=${delayedExRes.status}`;
        if (badSchedRes.status === 400 && delayedExId && q7fId && stuToken7f) {
          const st7fStart = await fetch(`${baseUrl}/api/v1/exams/${delayedExId}/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stuToken7f}` },
          });
          const st7fStartJson = await st7fStart.json();
          const att7fId = st7fStartJson.data?.attemptId;
          const optA = (st7fStartJson.data?.questions?.[0]?.options || []).find((o) => o.optionText === 'Opt A');

          if (att7fId && optA) {
            await fetch(`${baseUrl}/api/v1/attempts/${att7fId}/answers`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stuToken7f}` },
              body: JSON.stringify({ questionId: q7fId, selectedOptionId: optA.id, selectedOptionKey: optA.optionKey }),
            });
            const sub7fRes = await fetch(`${baseUrl}/api/v1/attempts/${att7fId}/submit`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${stuToken7f}` },
            });
            const sub7fJson = await sub7fRes.json();
            const res7fId = sub7fJson.data?.result?.id;

            const stuListHiddenRes = await fetch(`${baseUrl}/api/v1/results`, {
              headers: { Authorization: `Bearer ${stuToken7f}` },
            });
            const stuListHiddenJson = await stuListHiddenRes.json();
            const hiddenInPublished = (stuListHiddenJson.data || []).some((r) => r.id === res7fId);
            const listedInPending = (stuListHiddenJson.meta?.pendingReviews || []).some((r) => r.id === res7fId);
            const stuDetailHiddenRes = res7fId
              ? await fetch(`${baseUrl}/api/v1/results/${res7fId}`, {
                  headers: { Authorization: `Bearer ${stuToken7f}` },
                })
              : { status: 0 };
            const exDetailHiddenRes = await fetch(`${baseUrl}/api/v1/exams/${delayedExId}`, {
              headers: { Authorization: `Bearer ${stuToken7f}` },
            });
            const exDetailHiddenJson = await exDetailHiddenRes.json();
            const leakedInExamInfo = exDetailHiddenJson.data?.studentAttemptInfo?.lastAttempt?.score !== null;

            // Controller / Admin shows result -> Student sees it -> Re-hides -> Student blocked again
            const pubRes = res7fId
              ? await fetch(`${baseUrl}/api/v1/results/${res7fId}/visibility`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken}` },
                  body: JSON.stringify({ isPublished: true }),
                })
              : { status: 0 };
            const stuDetailShownRes = res7fId
              ? await fetch(`${baseUrl}/api/v1/results/${res7fId}`, {
                  headers: { Authorization: `Bearer ${stuToken7f}` },
                })
              : { status: 0 };
            const unpubRes = res7fId
              ? await fetch(`${baseUrl}/api/v1/results/${res7fId}/visibility`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken}` },
                  body: JSON.stringify({ isPublished: false }),
                })
              : { status: 0 };
            const stuDetailRehiddenRes = res7fId
              ? await fetch(`${baseUrl}/api/v1/results/${res7fId}`, {
                  headers: { Authorization: `Bearer ${stuToken7f}` },
                })
              : { status: 0 };

            visFlowOk =
              sub7fRes.status === 200 &&
              sub7fJson.data?.resultPublished === false &&
              sub7fJson.data?.score === null &&
              !hiddenInPublished &&
              listedInPending &&
              !leakedInExamInfo &&
              stuDetailHiddenRes.status === 403 &&
              pubRes.status === 200 &&
              stuDetailShownRes.status === 200 &&
              unpubRes.status === 200 &&
              stuDetailRehiddenRes.status === 403;
            detailMsg7f += `, hiddenGet=${stuDetailHiddenRes.status}, shownGet=${stuDetailShownRes.status}, rehiddenGet=${stuDetailRehiddenRes.status}`;
          }
        }

        check(
          badSchedRes.status === 400 && delayedExRes.status === 201 && visFlowOk,
          'Exam schedule duration bound & controller-controlled result show/hide toggle work end-to-end',
          detailMsg7f
        );
      }

      // 7g. Course & Subscription Strikethrough + Custom Labeled Price Toggle E2E
      if (superAdmin && created.courseId && created.planId && baseUrl) {
        const admToken7g = generateTokens({
          userId: superAdmin.id,
          role: superAdmin.role,
          email: superAdmin.email,
          branchId: superAdmin.branchId,
        }).accessToken;

        const invalidCustomRes = await fetch(`${baseUrl}/api/v1/courses/${created.courseId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken7g}` },
          body: JSON.stringify({ showCustomPrice: true, customPriceLabel: '', customPriceAmount: '' }),
        });
        const negOrigRes = await fetch(`${baseUrl}/api/v1/subscription-plans/${created.planId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken7g}` },
          body: JSON.stringify({ originalPrice: -50 }),
        });

        const updCoursePriceRes = await fetch(`${baseUrl}/api/v1/courses/${created.courseId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken7g}` },
          body: JSON.stringify({
            price: 1200,
            originalPrice: 2499,
            customPriceLabel: 'Offline Kit Fee',
            customPriceAmount: 350,
            showCustomPrice: true,
          }),
        });
        const updPlanPriceRes = await fetch(`${baseUrl}/api/v1/subscription-plans/${created.planId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken7g}` },
          body: JSON.stringify({
            price: 499,
            originalPrice: 999,
            customPriceLabel: 'Printed Booklet Fee',
            customPriceAmount: 199,
            showCustomPrice: true,
          }),
        });

        const pubCoursesRes = await fetch(`${baseUrl}/api/v1/courses`);
        const pubCoursesJson = await pubCoursesRes.json();
        const foundCourse7g = (pubCoursesJson.data || []).find((c) => c.id === created.courseId);

        const pubPlansRes = await fetch(`${baseUrl}/api/v1/subscription-plans`);
        const pubPlansJson = await pubPlansRes.json();
        const foundPlan7g = (pubPlansJson.data || []).find((p) => p.id === created.planId);

        // Toggle custom price visibility OFF while retaining stored label/amount
        const hideCourseCustomRes = await fetch(`${baseUrl}/api/v1/courses/${created.courseId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken7g}` },
          body: JSON.stringify({ showCustomPrice: false }),
        });
        const hidePlanCustomRes = await fetch(`${baseUrl}/api/v1/subscription-plans/${created.planId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken7g}` },
          body: JSON.stringify({ showCustomPrice: false }),
        });
        const hideCourseJson = await hideCourseCustomRes.json();
        const hidePlanJson = await hidePlanCustomRes.json();

        // Check /llms.txt includes MRP & custom label context when visible (re-test bulk templates too)
        const bulkSecRes = await fetch(`${baseUrl}/api/v1/bulk/sections`, {
          headers: { Authorization: `Bearer ${admToken7g}` },
        });
        const bulkSecJson = await bulkSecRes.json();
        const bulkCourseCols = (bulkSecJson.data || []).find((s) => s.key === 'courses')?.columns || [];
        const bulkPlanCols = (bulkSecJson.data || []).find((s) => s.key === 'plans')?.columns || [];
        const bulkHasCols =
          ['originalPrice', 'customPriceLabel', 'customPriceAmount', 'showCustomPrice'].every((k) =>
            bulkCourseCols.some((c) => c.key === k)
          ) &&
          ['originalPrice', 'customPriceLabel', 'customPriceAmount', 'showCustomPrice'].every((k) =>
            bulkPlanCols.some((c) => c.key === k)
          );

        const pricingOk =
          invalidCustomRes.status === 400 &&
          negOrigRes.status === 400 &&
          updCoursePriceRes.status === 200 &&
          updPlanPriceRes.status === 200 &&
          Number(foundCourse7g?.originalPrice) === 2499 &&
          foundCourse7g?.customPriceLabel === 'Offline Kit Fee' &&
          Number(foundCourse7g?.customPriceAmount) === 350 &&
          foundCourse7g?.showCustomPrice === true &&
          Number(foundPlan7g?.originalPrice) === 999 &&
          foundPlan7g?.customPriceLabel === 'Printed Booklet Fee' &&
          Number(foundPlan7g?.customPriceAmount) === 199 &&
          foundPlan7g?.showCustomPrice === true &&
          hideCourseCustomRes.status === 200 &&
          hideCourseJson.data?.showCustomPrice === false &&
          hideCourseJson.data?.customPriceLabel === 'Offline Kit Fee' &&
          hidePlanCustomRes.status === 200 &&
          hidePlanJson.data?.showCustomPrice === false &&
          bulkHasCols;

        check(
          pricingOk,
          'Course & Subscription strikethrough price, custom labeled price toggle & bulk schema work end-to-end',
          `courseOrig=${foundCourse7g?.originalPrice}, planOrig=${foundPlan7g?.originalPrice}, bulkCols=${bulkHasCols}`
        );
      }

      // ==================================================================
      // 8. SMTP Dispatch, Skewed OMR Fiducials, Storage, Security Headers & Live Headless Browser E2E
      // ==================================================================
      logSection('8. Messaging (SMTP/WhatsApp), Storage, Skewed OMR & Headless Browser E2E');

      // 8a. Pure-Node TCP SMTP Dispatch, Private Settings Guard & Certificate Delivery
      if (superAdmin && created.studentProfileId && created.courseId && baseUrl) {
        const net8 = require('net');
        const admToken8 = generateTokens({
          userId: superAdmin.id,
          role: superAdmin.role,
          email: superAdmin.email,
          branchId: superAdmin.branchId,
        }).accessToken;

        const smtpCaptured = { authed: false, mailFrom: '', rcptTo: '', data: '' };
        const mockSmtpServer = net8.createServer((socket) => {
          let phase = 'CMD';
          let authStep = 0;
          let buf = '';
          socket.write('220 examhub.mock.smtp ESMTP Ready\r\n');
          socket.on('data', (chunk) => {
            buf += chunk.toString('utf8');
            while (buf.includes('\r\n')) {
              const idx = buf.indexOf('\r\n');
              const line = buf.slice(0, idx);
              buf = buf.slice(idx + 2);
              if (phase === 'DATA') {
                if (line === '.') {
                  phase = 'CMD';
                  socket.write('250 2.0.0 Message accepted\r\n');
                } else {
                  smtpCaptured.data += line + '\n';
                }
              } else if (phase === 'AUTH') {
                authStep += 1;
                if (authStep === 1) {
                  socket.write('334 UGFzc3dvcmQ6\r\n');
                } else {
                  phase = 'CMD';
                  smtpCaptured.authed = true;
                  socket.write('235 2.7.0 Authentication successful\r\n');
                }
              } else if (/^EHLO|^HELO/i.test(line)) {
                socket.write('250-examhub.mock.smtp Hello\r\n250 AUTH LOGIN\r\n');
              } else if (/^AUTH LOGIN/i.test(line)) {
                phase = 'AUTH';
                authStep = 0;
                socket.write('334 VXNlcm5hbWU6\r\n');
              } else if (/^MAIL FROM:/i.test(line)) {
                smtpCaptured.mailFrom = line;
                socket.write('250 2.1.0 OK\r\n');
              } else if (/^RCPT TO:/i.test(line)) {
                smtpCaptured.rcptTo = line;
                socket.write('250 2.1.5 OK\r\n');
              } else if (/^DATA$/i.test(line)) {
                phase = 'DATA';
                socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
              } else if (/^QUIT$/i.test(line)) {
                socket.write('221 Bye\r\n');
                socket.end();
              } else {
                socket.write('250 OK\r\n');
              }
            }
          });
        });

        await new Promise((resolve) => mockSmtpServer.listen(0, '127.0.0.1', resolve));
        const mockSmtpPort = mockSmtpServer.address().port;
        let issuedCertId = null;

        try {
          await fetch(`${baseUrl}/api/v1/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken8}` },
            body: JSON.stringify({
              settings: {
                smtp_host: '127.0.0.1',
                smtp_port: String(mockSmtpPort),
                smtp_secure: 'false',
                smtp_user: 'mailer@lsc.test',
                smtp_pass: 'dbg-smtp-secret-999',
                smtp_from: 'mailer@lsc.test',
              },
            }),
          });

          const pubSettingsCheck = await (await fetch(`${baseUrl}/api/v1/settings`)).json();
          const secretLeaked =
            Boolean(pubSettingsCheck.data?.smtp_pass) ||
            Boolean(pubSettingsCheck.data?.smtp_host) ||
            Boolean(pubSettingsCheck.data?.whatsapp_api_token);

          const capsRes = await fetch(`${baseUrl}/api/v1/certificates/capabilities`, {
            headers: { Authorization: `Bearer ${admToken8}` },
          });
          const capsJson = await capsRes.json();

          const certCreateRes = await fetch(`${baseUrl}/api/v1/certificates`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken8}` },
            body: JSON.stringify({
              studentId: created.studentProfileId,
              courseId: created.courseId,
              title: 'Debug Verified Completion Certificate',
              certificateUrl: 'https://learnstudycenter.com/uploads/sample-cert.png',
              sourceType: 'LINK',
            }),
          });
          const certCreateJson = await certCreateRes.json();
          issuedCertId = certCreateJson.data?.id || null;

          const dispatchRes = issuedCertId
            ? await fetch(`${baseUrl}/api/v1/certificates/${issuedCertId}/dispatch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admToken8}` },
                body: JSON.stringify({
                  channel: 'EMAIL',
                  recipient: 'graduate@example.com',
                  subject: certCreateJson.data?.shareMeta?.mailSubject,
                  message: certCreateJson.data?.shareMeta?.mailBody,
                }),
              })
            : { status: 0, json: async () => ({}) };
          const dispatchJson = await dispatchRes.json();

          check(
            !secretLeaked &&
              capsRes.status === 200 &&
              capsJson.data?.emailConfigured === true &&
              certCreateRes.status === 201 &&
              dispatchRes.status === 200 &&
              dispatchJson.data?.delivered === true &&
              dispatchJson.data?.mode === 'SMTP' &&
              smtpCaptured.authed &&
              smtpCaptured.rcptTo.includes('graduate@example.com') &&
              smtpCaptured.data.includes('Course Completion Certificate'),
            'Pure-Node SMTP dispatch delivers certificate over TCP socket & hides secrets from public settings',
            `mode=${dispatchJson.data?.mode}, authed=${smtpCaptured.authed}, secretLeaked=${secretLeaked}`
          );
        } finally {
          if (issuedCertId) {
            await prisma.certificate.deleteMany({ where: { id: issuedCertId } }).catch(() => {});
          }
          await prisma.systemSetting.deleteMany({
            where: { key: { in: ['smtp_host', 'smtp_port', 'smtp_secure', 'smtp_user', 'smtp_pass', 'smtp_from'] } },
          }).catch(() => {});
          await new Promise((resolve) => mockSmtpServer.close(resolve));
        }
      }

      // 8b. Pluggable Storage Adapter (Local + AWS SigV4 Signer)
      {
        const { storeObject, buildAwsSigV4Headers } = require(path.join(rootDir, 'backend/src/utils/storageProvider'));
        const tmpStorageKey = `certificates/dbg-storage-${Date.now()}.txt`;
        const stored = await storeObject({
          key: tmpStorageKey,
          buffer: Buffer.from('lsc-storage-ok', 'utf8'),
          contentType: 'text/plain',
        });
        const fileExists = stored.filePath && fs.existsSync(stored.filePath);
        if (stored.filePath && fs.existsSync(stored.filePath)) {
          fs.unlinkSync(stored.filePath);
        }
        const sigHeaders = buildAwsSigV4Headers({
          method: 'PUT',
          urlString: 'https://demo-bucket.s3.ap-south-1.amazonaws.com/test.png',
          payloadBuffer: Buffer.from('png'),
          contentType: 'image/png',
          region: 'ap-south-1',
          accessKeyId: 'AKIAEXAMPLE123',
          secretAccessKey: 'secretExampleKey',
        });
        check(
          stored.provider === 'local' &&
            fileExists &&
            typeof sigHeaders.Authorization === 'string' &&
            sigHeaders.Authorization.startsWith('AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE123/') &&
            sigHeaders.Authorization.includes('Signature='),
          'Pluggable storage provider stores locally & computes valid AWS SigV4 signatures'
        );
      }

      // 8c. Hardened Security Headers Verification (CSP, Referrer-Policy, Permissions-Policy, nosniff)
      if (baseUrl) {
        const [htmlSecRes, apiSecRes] = await Promise.all([
          fetch(`${baseUrl}/`),
          fetch(`${baseUrl}/health`),
        ]);
        const htmlCsp = htmlSecRes.headers.get('content-security-policy') || '';
        const apiCsp = apiSecRes.headers.get('content-security-policy') || '';
        const refPol = htmlSecRes.headers.get('referrer-policy') || '';
        const permPol = htmlSecRes.headers.get('permissions-policy') || '';
        const nosniff = htmlSecRes.headers.get('x-content-type-options') || '';

        check(
          htmlCsp.includes("object-src 'none'") &&
            htmlCsp.includes("frame-ancestors 'self'") &&
            apiCsp.includes("object-src 'none'") &&
            refPol === 'strict-origin-when-cross-origin' &&
            permPol.includes('geolocation=()') &&
            nosniff.toLowerCase() === 'nosniff',
          'Hardened HTTP Security Headers active on both HTML & API responses',
          `csp=${Boolean(htmlCsp)}, nosniff=${nosniff}`
        );
      }

      // 8d. Live Headless Chromium/Edge CDP DOM, Pricing & OMR UI Verification
      {
        const net8d = require('net');
        const browserCandidates = [
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          '/usr/bin/google-chrome',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
        ];
        const browserExe = browserCandidates.find((p) => fs.existsSync(p)) || null;

        if (!browserExe) {
          check(true, 'Live headless Chromium check skipped cleanly (no local browser binary installed)');
        } else if (baseUrl && superAdmin && created.courseId && created.planId) {
          const admTokenBrowser = generateTokens({
            userId: superAdmin.id,
            role: superAdmin.role,
            email: superAdmin.email,
            branchId: superAdmin.branchId,
          }).accessToken;

          // Ensure strikethrough + custom price are active while browsing /courses & /pricing
          await Promise.all([
            fetch(`${baseUrl}/api/v1/courses/${created.courseId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admTokenBrowser}` },
              body: JSON.stringify({ showCustomPrice: true }),
            }),
            fetch(`${baseUrl}/api/v1/subscription-plans/${created.planId}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admTokenBrowser}` },
              body: JSON.stringify({ showCustomPrice: true }),
            }),
          ]);

          const findFreePort = () =>
            new Promise((resolve, reject) => {
              const s = net8d.createServer();
              s.listen(0, '127.0.0.1', () => {
                const p = s.address().port;
                s.close(() => resolve(p));
              });
              s.once('error', reject);
            });

          const cdpPort = await findFreePort();
          const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'examhub-cdp-'));
          const browserProc = spawn(
            browserExe,
            [
              '--headless=new',
              `--remote-debugging-port=${cdpPort}`,
              `--user-data-dir=${tmpProfile}`,
              '--no-first-run',
              '--no-default-browser-check',
              '--disable-gpu',
              '--window-size=1440,900',
              'about:blank',
            ],
            { stdio: 'ignore' }
          );

          let cdpWs = null;
          try {
            let pageTarget = null;
            for (let i = 0; i < 40; i++) {
              try {
                const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
                pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
                if (pageTarget) break;
              } catch (_) {}
              await new Promise((r) => setTimeout(r, 150));
            }

            if (!pageTarget) {
              throw new Error('Headless browser DevTools target did not open.');
            }

            cdpWs = new WebSocket(pageTarget.webSocketDebuggerUrl);
            await new Promise((resolve, reject) => {
              cdpWs.addEventListener('open', resolve, { once: true });
              cdpWs.addEventListener('error', reject, { once: true });
            });

            let cdpMsgId = 0;
            const pendingCdp = new Map();
            const consoleErrors = [];
            const pageErrors = [];
            const failedAssets = [];

            cdpWs.addEventListener('message', (evt) => {
              const msg = JSON.parse(evt.data);
              if (msg.id && pendingCdp.has(msg.id)) {
                const { resolve, reject } = pendingCdp.get(msg.id);
                pendingCdp.delete(msg.id);
                if (msg.error) reject(new Error(msg.error.message || 'CDP error'));
                else resolve(msg.result);
                return;
              }
              if (msg.method === 'Runtime.exceptionThrown') {
                pageErrors.push(msg.params?.exceptionDetails?.text || 'Uncaught exception');
              } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
                const text = (msg.params.args || []).map((a) => a.value || a.description || '').join(' ');
                if (text && !text.includes('401')) consoleErrors.push(text);
              } else if (msg.method === 'Network.responseReceived') {
                const st = msg.params?.response?.status || 0;
                const u = msg.params?.response?.url || '';
                if (st >= 500 && !u.includes('favicon')) {
                  failedAssets.push(`${st} ${u}`);
                }
              }
            });

            const cdpCall = (method, params = {}) =>
              new Promise((resolve, reject) => {
                const id = ++cdpMsgId;
                pendingCdp.set(id, { resolve, reject });
                cdpWs.send(JSON.stringify({ id, method, params }));
                setTimeout(() => {
                  if (pendingCdp.has(id)) {
                    pendingCdp.delete(id);
                    reject(new Error(`CDP timeout on ${method}`));
                  }
                }, 12000);
              });

            await cdpCall('Page.enable');
            await cdpCall('Runtime.enable');
            await cdpCall('Network.enable');

            const userPayloadJson = JSON.stringify({
              id: superAdmin.id,
              email: superAdmin.email,
              role: superAdmin.role,
              branchId: superAdmin.branchId || null,
              name: superAdmin.adminProfile?.fullName || 'Super Admin',
            });

            await cdpCall('Page.addScriptToEvaluateOnNewDocument', {
              source: `
                try {
                  localStorage.setItem('lsc_token', ${JSON.stringify(admTokenBrowser)});
                  localStorage.setItem('lsc_user', ${JSON.stringify(userPayloadJson)});
                  localStorage.setItem('lsc_last_activity', String(Date.now()));
                  localStorage.setItem('lsc_login_session_id', 'dbg-cdp-session');
                  document.cookie = 'lsc_session_active=1; path=/; SameSite=Lax';
                } catch (e) {}
              `,
            });

            const evalExpr = async (expression) => {
              const res = await cdpCall('Runtime.evaluate', {
                expression,
                returnByValue: true,
                awaitPromise: true,
              });
              return res?.result?.value;
            };

            const visitAndInspect = async (routePath, width, height, waitFnJs) => {
              await cdpCall('Emulation.setDeviceMetricsOverride', {
                width,
                height,
                deviceScaleFactor: 1,
                mobile: width < 640,
              });
              await cdpCall('Page.navigate', { url: `${baseUrl}${routePath}` });
              for (let i = 0; i < 40; i++) {
                const ready = await evalExpr(`(function(){ return document.readyState === 'complete' && (${waitFnJs}); })()`);
                if (ready) break;
                await new Promise((r) => setTimeout(r, 150));
              }
              return evalExpr(`(function(){
                const overflow = document.documentElement.scrollWidth - window.innerWidth;
                return {
                  overflow,
                  textLen: (document.body?.innerText || '').trim().length,
                  hasDel: Boolean(document.querySelector('del')),
                  bodyText: document.body?.innerText || ''
                };
              })()`);
            };

            const homeDesk = await visitAndInspect('/', 1440, 900, 'document.body.innerText.includes("Courses")');
            const coursesDesk = await visitAndInspect('/courses', 1440, 900, 'document.body.innerText.includes("Offline Kit Fee") || Boolean(document.querySelector("del"))');
            const coursesMob = await visitAndInspect('/courses', 375, 812, 'document.body.innerText.includes("Courses")');
            const pricingDesk = await visitAndInspect('/pricing', 1440, 900, 'document.body.innerText.includes("Printed Booklet Fee") || Boolean(document.querySelector("del"))');
            const loginDesk = await visitAndInspect('/login', 1440, 900, 'Boolean(document.querySelector("form"))');
            const regDesk = await visitAndInspect('/register', 1440, 900, 'document.body.innerText.includes("Personal Details")');
            await visitAndInspect('/admin/omr', 1440, 900, 'document.querySelectorAll("[role=tab]").length === 9');

            const omrDom = await evalExpr(`(async function(){
              const tabs = Array.from(document.querySelectorAll('[role="tablist"] [role="tab"]'));
              const tops = tabs.map((t) => Math.round(t.getBoundingClientRect().top));
              const singleRow = tabs.length === 9 && (Math.max(...tops) - Math.min(...tops)) <= 8;
              const settingsTab = tabs.find((t) => /Settings/i.test(t.textContent || ''));
              if (settingsTab) settingsTab.click();
              await new Promise((r) => setTimeout(r, 150));
              const activeAfterClick = Boolean(settingsTab && settingsTab.getAttribute('aria-selected') === 'true');
              return {
                tabCount: tabs.length,
                singleRow,
                activeAfterClick,
                overflow: document.documentElement.scrollWidth - window.innerWidth,
              };
            })()`);

            const omrMob = await visitAndInspect('/admin/omr', 375, 812, 'document.querySelectorAll("[role=tab]").length === 9');

            const allZeroOverflow =
              homeDesk.overflow <= 1 &&
              coursesDesk.overflow <= 1 &&
              coursesMob.overflow <= 1 &&
              pricingDesk.overflow <= 1 &&
              loginDesk.overflow <= 1 &&
              regDesk.overflow <= 1 &&
              omrDom.overflow <= 1 &&
              omrMob.overflow <= 1;

            const hasCourseExtra = coursesDesk.bodyText.includes('Offline Kit Fee');
            const hasPlanExtra = pricingDesk.bodyText.includes('Printed Booklet Fee');
            const renderedPricingInDom =
              coursesDesk.hasDel &&
              hasCourseExtra &&
              pricingDesk.hasDel &&
              hasPlanExtra;

            check(
              allZeroOverflow &&
                renderedPricingInDom &&
                omrDom.tabCount === 9 &&
                omrDom.singleRow &&
                omrDom.activeAfterClick &&
                pageErrors.length === 0 &&
                failedAssets.length === 0,
              'Live Headless Chromium E2E: Stripped/Custom Prices, 9-Tab Single-Row OMR & Responsive 0px Overflow',
              `coursesDel=${coursesDesk.hasDel}, courseExtra=${hasCourseExtra}, pricingDel=${pricingDesk.hasDel}, planExtra=${hasPlanExtra}, tabs=${omrDom.tabCount}, singleRow=${omrDom.singleRow}, clicked=${omrDom.activeAfterClick}, overflowOK=${allZeroOverflow}, pageErrs=${pageErrors.length}, netErrs=${failedAssets.length}`
            );
          } finally {
            try { cdpWs?.close(); } catch (_) {}
            try { browserProc.kill(); } catch (_) {}
            try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (_) {}
          }
        }
      }
    }
  } finally {
    // ------------------------------------------------------------------
    // Clean Rollback of All Temporary E2E Entities
    // ------------------------------------------------------------------
    try {
      if (created.origSettings && superAdmin && baseUrl) {
        const { accessToken: adminToken } = generateTokens({
          userId: superAdmin.id,
          role: superAdmin.role,
          email: superAdmin.email,
          branchId: superAdmin.branchId,
        });
        await fetch(`${baseUrl}/api/v1/settings`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ settings: created.origSettings }),
        });
      }
      if (created.examIds?.length) {
        await prisma.examAttempt.deleteMany({ where: { examId: { in: created.examIds } } });
        await prisma.examQuestion.deleteMany({ where: { examId: { in: created.examIds } } });
        await prisma.exam.deleteMany({ where: { id: { in: created.examIds } } });
      }
      if (created.questionIds?.length) {
        await prisma.question.deleteMany({ where: { id: { in: created.questionIds } } });
      }
      if (created.bulkMaterialIds?.length) {
        await prisma.courseMaterial.deleteMany({ where: { id: { in: created.bulkMaterialIds } } });
      }
      if (created.bulkClassIds?.length) {
        await prisma.academicClass.deleteMany({ where: { id: { in: created.bulkClassIds } } });
      }
      if (created.bulkPlanIds?.length) {
        await prisma.subscriptionPlan.deleteMany({ where: { id: { in: created.bulkPlanIds } } });
      }
      if (created.bulkCourseIds?.length) {
        await prisma.course.deleteMany({ where: { id: { in: created.bulkCourseIds } } });
      }
      if (created.couponIds?.length) {
        await prisma.couponRedemption.deleteMany({ where: { couponId: { in: created.couponIds } } });
        await prisma.coupon.deleteMany({ where: { id: { in: created.couponIds } } });
      }
      if (created.extraStudentIds?.length) {
        await prisma.studentEnrollment.deleteMany({ where: { studentId: { in: created.extraStudentIds } } });
        await prisma.payment.deleteMany({ where: { studentId: { in: created.extraStudentIds } } });
        await prisma.subscription.deleteMany({ where: { studentId: { in: created.extraStudentIds } } });
        await prisma.studentProfile.deleteMany({ where: { id: { in: created.extraStudentIds } } });
      }
      if (created.extraUserIds?.length) {
        await prisma.notification.deleteMany({ where: { userId: { in: created.extraUserIds } } });
        await prisma.adminProfile.deleteMany({ where: { userId: { in: created.extraUserIds } } });
        await prisma.teacherProfile.deleteMany({ where: { userId: { in: created.extraUserIds } } });
        await prisma.staffProfile.deleteMany({ where: { userId: { in: created.extraUserIds } } });
        await prisma.user.deleteMany({ where: { id: { in: created.extraUserIds } } });
      }
      if (created.studentProfileId) {
        await prisma.studentEnrollment.deleteMany({ where: { studentId: created.studentProfileId } });
        await prisma.payment.deleteMany({ where: { studentId: created.studentProfileId } });
        await prisma.subscription.deleteMany({ where: { studentId: created.studentProfileId } });
        await prisma.studentProfile.deleteMany({ where: { id: created.studentProfileId } });
      }
      if (created.studentUserId) {
        await prisma.user.deleteMany({ where: { id: created.studentUserId } });
      }
      if (created.branchAdminUserId) {
        await prisma.adminProfile.deleteMany({ where: { userId: created.branchAdminUserId } });
        await prisma.user.deleteMany({ where: { id: created.branchAdminUserId } });
      }
      if (created.batchId) {
        await prisma.batch.deleteMany({ where: { id: created.batchId } });
      }
      if (created.branchCourseId) {
        await prisma.course.deleteMany({ where: { id: created.branchCourseId } });
      }
      if (created.courseId) {
        await prisma.course.deleteMany({ where: { id: created.courseId } });
      }
      if (created.planId) {
        await prisma.subscriptionPlan.deleteMany({ where: { id: created.planId } });
      }
      if (created.branchId) {
        await prisma.branch.deleteMany({ where: { id: created.branchId } });
      }
    } catch (cleanupErr) {
      console.error('  [WARN] Cleanup notice:', cleanupErr.message);
    }

    if (serverProc) {
      serverProc.kill();
    }
    await prisma.$disconnect();
  }

  console.log('\n====================================================');
  console.log(`Debug Summary: ${passed} Passed, ${failed} Failed`);
  if (failures.length > 0) {
    console.error('Failed Checks:');
    failures.forEach((f) => console.error(`  - ${f}`));
  }
  console.log('====================================================');
  process.exit(failed > 0 ? 1 : 0);
}

runDiagnostics().catch((err) => {
  console.error('Fatal debugger error:', err);
  process.exit(1);
});
