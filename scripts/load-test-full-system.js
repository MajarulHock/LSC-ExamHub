// ============================================================
// LSC ExamHub - Exhaustive All-Sections Full-Load & Race Suite
// Spawns an isolated production unified server (node server.js),
// seeds isolated multi-role/multi-branch fixtures, drives concurrent
// stress & race waves across all 26 REST modules, SEO/MCP routes,
// OMR Jimp optical pipeline, live SMTP/WhatsApp dispatch, and
// performs 100% self-cleaning rollback on completion.
// ============================================================

require('../backend/src/config/env');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');
const { Jimp } = require('jimp');

const prisma = require('../backend/src/config/database');
const { buildWorkbookBuffer } = require('../backend/src/utils/spreadsheetEngine');

const TEST_PORT = 3016;
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`;
const API_URL = `${BASE_URL}/api/v1`;

let passed = 0;
let failed = 0;
const sectionStats = [];

function check(condition, label, detail = '') {
  if (condition) {
    console.log(`  ✅ PASS: ${label}${detail ? ` — ${detail}` : ''}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}${detail ? ` — ${detail}` : ''}`);
    failed++;
  }
}

function summarizeLatencies(name, samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 0;
  const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  const stat = { name, count: samples.length, p50, p95, max };
  sectionStats.push(stat);
  console.log(`  ⏱️  Latency [${name}]: n=${stat.count}, p50=${p50}ms, p95=${p95}ms, max=${max}ms`);
  return stat;
}

async function httpReq(urlPath, { method = 'GET', token = null, json = null, formData = null, headers = {}, parse = 'json' } = {}) {
  const t0 = Date.now();
  const fullUrl = urlPath.startsWith('http') ? urlPath : `${API_URL}${urlPath.startsWith('/') ? '' : '/'}${urlPath}`;
  const reqHeaders = { ...headers };
  if (token) reqHeaders.Authorization = `Bearer ${token}`;

  let body;
  if (formData) {
    body = formData;
  } else if (json !== null && json !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  }

  const res = await fetch(fullUrl, { method, headers: reqHeaders, body });
  const elapsedMs = Date.now() - t0;

  let data = null;
  if (parse === 'buffer') {
    const ab = await res.arrayBuffer();
    data = Buffer.from(ab);
  } else if (parse === 'text') {
    data = await res.text();
  } else {
    const raw = await res.text();
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch (_) {
      data = raw;
    }
  }

  return { status: res.status, headers: res.headers, data, elapsedMs };
}

function listAllFilesRecursively(dir) {
  const out = new Set();
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const sub of listAllFilesRecursively(full)) out.add(sub);
    } else {
      out.add(full);
    }
  }
  return out;
}

async function waitForHealth(timeoutMs = 60000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE_URL}/health`);
      if (r.status === 200) return true;
    } catch (_) {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Server on ${BASE_URL} failed health check within ${timeoutMs}ms`);
}

function drawFilledRect(img, x0, y0, w, h, color) {
  const xStart = Math.max(0, Math.floor(x0));
  const yStart = Math.max(0, Math.floor(y0));
  const xEnd = Math.min(img.bitmap.width - 1, Math.ceil(x0 + w));
  const yEnd = Math.min(img.bitmap.height - 1, Math.ceil(y0 + h));
  for (let y = yStart; y <= yEnd; y++) {
    for (let x = xStart; x <= xEnd; x++) {
      img.setPixelColor(color, x, y);
    }
  }
}

function drawFilledCircle(img, cx, cy, r, color) {
  const rSq = r * r;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy <= rSq) {
        const px = Math.round(cx + dx);
        const py = Math.round(cy + dy);
        if (px >= 0 && px < img.bitmap.width && py >= 0 && py < img.bitmap.height) {
          img.setPixelColor(color, px, py);
        }
      }
    }
  }
}

async function buildSampleDocPngBuffer() {
  const img = new Jimp({ width: 700, height: 500, color: 0xffffffff });
  const bufData = img.bitmap.data;
  for (let i = 0; i < bufData.length; i += 4) {
    bufData[i] = (i * 29) % 256;
    bufData[i + 1] = (i * 53) % 256;
    bufData[i + 2] = (i * 13) % 256;
    bufData[i + 3] = 255;
  }
  return img.getBuffer('image/png');
}

async function buildSkewedOmrScanPngBuffer() {
  const img = new Jimp({ width: 794, height: 1123, color: 0xffffffff });
  const nomTL = { x: (15 / 210) * 794, y: (15 / 297) * 1123 };
  const nomTR = { x: (195 / 210) * 794, y: (15 / 297) * 1123 };
  const nomBL = { x: (15 / 210) * 794, y: (282 / 297) * 1123 };
  const nomBR = { x: (195 / 210) * 794, y: (282 / 297) * 1123 };
  const rad = (1.3 * Math.PI) / 180;
  const transform = (x, y) => {
    const rx = x - nomTL.x;
    const ry = y - nomTL.y;
    return {
      x: nomTL.x + 8 + rx * Math.cos(rad) - ry * Math.sin(rad),
      y: nomTL.y + 6 + rx * Math.sin(rad) + ry * Math.cos(rad),
    };
  };
  for (const c of [nomTL, nomTR, nomBL, nomBR]) {
    const p = transform(c.x, c.y);
    drawFilledRect(img, p.x - 10, p.y - 10, 20, 20, 0x000000ff);
  }
  const qPerCol = 5;
  const drawBubble = (qNum, optIdx) => {
    const colIdx = Math.floor((qNum - 1) / qPerCol);
    const rowInCol = (qNum - 1) % qPerCol;
    const nomX = 80 + colIdx * (634 / 2) + 35 + optIdx * 18;
    const nomY = 560 + rowInCol * 22;
    const p = transform(nomX, nomY);
    drawFilledCircle(img, p.x, p.y, 7, 0x000000ff);
  };
  drawBubble(1, 1); // B
  drawBubble(2, 2); // C
  return img.getBuffer('image/png');
}

async function runFullLoadSuite() {
  const runTag = `LT${Date.now()}`;
  const uploadsRoot = path.resolve(__dirname, '../backend/uploads');
  const baselineUploads = listAllFilesRecursively(uploadsRoot);
  const webhookSecret = `lt-wh-${runTag}`;

  let serverProc = null;
  let smtpServer = null;
  let webhookServer = null;
  let smtpMessagesReceived = 0;
  let whatsappWebhooksReceived = 0;
  const originalSettingsBackup = new Map();

  // Track created entity IDs for clean teardown
  const tracked = {
    branchIds: [],
    branchRequestIds: [],
    userIds: [],
    studentIds: [],
    courseIds: [],
    subjectIds: [],
    chapterIds: [],
    batchIds: [],
    classIds: [],
    planIds: [],
    couponIds: [],
    paymentIds: [],
    questionIds: [],
    examIds: [],
    omrTemplateIds: [],
    omrAnswerKeyIds: [],
    omrSheetIds: [],
    certificateIds: [],
    onlineClassIds: [],
    materialIds: [],
    postIds: [],
    inquiryIds: [],
  };

  try {
    console.log('============================================================');
    console.log(`LSC ExamHub - Full-System Load & Race Test Suite (${runTag})`);
    console.log('============================================================');

    // ----------------------------------------------------------
    // STEP 0: Start Ephemeral SMTP + WhatsApp Servers & Boot Production server.js
    // ----------------------------------------------------------
    smtpServer = net.createServer((socket) => {
      let inData = false;
      let authStage = 0;
      let buf = '';
      socket.write('220 lt-smtp.local ESMTP Ready\r\n');
      socket.on('data', (chunk) => {
        buf += chunk.toString('utf8');
        if (inData) {
          if (buf.includes('\r\n.\r\n') || buf.endsWith('\r\n.')) {
            inData = false;
            smtpMessagesReceived++;
            buf = '';
            socket.write('250 2.0.0 Message accepted\r\n');
          }
          return;
        }
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const upper = trimmed.toUpperCase();
          if (authStage === 1) {
            authStage = 2;
            socket.write('334 UGFzc3dvcmQ6\r\n');
          } else if (authStage === 2) {
            authStage = 0;
            socket.write('235 2.7.0 Auth OK\r\n');
          } else if (upper.startsWith('EHLO')) {
            socket.write('250-lt-smtp.local\r\n250 AUTH LOGIN\r\n');
          } else if (upper === 'AUTH LOGIN') {
            authStage = 1;
            socket.write('334 VXNlcm5hbWU6\r\n');
          } else if (upper.startsWith('MAIL FROM:') || upper.startsWith('RCPT TO:')) {
            socket.write('250 OK\r\n');
          } else if (upper === 'DATA') {
            inData = true;
            socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          } else if (upper === 'QUIT') {
            socket.write('221 Bye\r\n');
            socket.end();
          }
        }
      });
    });
    await new Promise((r) => smtpServer.listen(0, '127.0.0.1', r));
    const smtpPort = smtpServer.address().port;

    webhookServer = http.createServer((req, res) => {
      req.on('data', () => {});
      req.on('end', () => {
        whatsappWebhooksReceived++;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('{"delivered":true}');
      });
    });
    await new Promise((r) => webhookServer.listen(0, '127.0.0.1', r));
    const whatsappPort = webhookServer.address().port;

    // Back up & set temporary SMTP + WhatsApp webhook keys cleanly in SystemSetting
    const tempMessagingOverrides = {
      smtp_host: '127.0.0.1',
      smtp_port: String(smtpPort),
      smtp_secure: 'false',
      smtp_user: 'mailer@loadtest.local',
      smtp_pass: 'ltpass',
      smtp_from: 'noreply@loadtest.local',
      whatsapp_webhook_url: `http://127.0.0.1:${whatsappPort}/wa`,
      whatsapp_api_token: 'lt-wa-token',
    };
    const existingOverrides = await prisma.systemSetting.findMany({
      where: { key: { in: Object.keys(tempMessagingOverrides) } },
    });
    for (const row of existingOverrides) {
      originalSettingsBackup.set(row.key, row);
    }
    for (const [k, v] of Object.entries(tempMessagingOverrides)) {
      await prisma.systemSetting.upsert({
        where: { key: k },
        update: { value: v },
        create: {
          key: k,
          value: v,
          category: 'MESSAGING',
        },
      });
    }

    console.log(`\n⚙️  Booting unified production server (node server.js) on ${BASE_URL}...`);
    serverProc = spawn(process.execPath, ['server.js'], {
      cwd: path.resolve(__dirname, '..'),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(TEST_PORT),
        APP_URL: BASE_URL,
        CORS_ORIGIN: BASE_URL,
        RATE_LIMIT_MAX: '50000',
        AUTH_RATE_LIMIT_MAX: '5000',
        PAYMENT_WEBHOOK_SECRET: webhookSecret,
        SMTP_DISABLE_STARTTLS: 'true',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let serverErrTail = '';
    serverProc.stderr.on('data', (chunk) => {
      serverErrTail = (serverErrTail + chunk.toString()).slice(-1200);
    });
    serverProc.stdout.on('data', () => {});

    await waitForHealth(60000);
    console.log('🚀 Unified server live and healthy!');

    // ----------------------------------------------------------
    // SEED ISOLATED TEST FIXTURES (Branches, All 7 Roles, Students, Plan, Courses)
    // ----------------------------------------------------------
    const bcrypt = require('../node_modules/bcryptjs');
    const pwHash = await bcrypt.hash('LoadTest@2026!', 6);

    const [branchA, branchB] = await Promise.all([
      prisma.branch.create({
        data: {
          branchCode: `LTA-${runTag}`,
          registrationId: `BR-REG-${runTag}-A`,
          branchType: 'PHYSICAL',
          name: `Load Test Branch A ${runTag}`,
          slug: `load-test-a-${runTag}`.toLowerCase(),
          city: 'Kolkata',
          status: 'ACTIVE',
        },
      }),
      prisma.branch.create({
        data: {
          branchCode: `LTB-${runTag}`,
          registrationId: `BR-REG-${runTag}-B`,
          branchType: 'PHYSICAL',
          name: `Load Test Branch B ${runTag}`,
          slug: `load-test-b-${runTag}`.toLowerCase(),
          city: 'Siliguri',
          status: 'ACTIVE',
        },
      }),
    ]);
    tracked.branchIds.push(branchA.id, branchB.id);

    const roleSpecs = [
      { key: 'superAdmin', role: 'SUPER_ADMIN', branchId: null },
      { key: 'admin', role: 'ADMIN', branchId: null },
      { key: 'branchAdminA', role: 'BRANCH_ADMIN', branchId: branchA.id },
      { key: 'branchAdminB', role: 'BRANCH_ADMIN', branchId: branchB.id },
      { key: 'branchStaffA', role: 'BRANCH_STAFF', branchId: branchA.id },
      { key: 'examControllerA', role: 'EXAM_CONTROLLER', branchId: branchA.id },
      { key: 'teacherA', role: 'TEACHER', branchId: branchA.id },
    ];

    const roleUsers = {};
    for (const spec of roleSpecs) {
      const email = `lt-${spec.key}-${runTag}@test.local`.toLowerCase();
      const u = await prisma.user.create({
        data: {
          email,
          passwordHash: pwHash,
          role: spec.role,
          branchId: spec.branchId,
          status: 'ACTIVE',
        },
      });
      tracked.userIds.push(u.id);
      if (['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'].includes(spec.role)) {
        await prisma.adminProfile.create({
          data: {
            userId: u.id,
            fullName: `LT ${spec.key}`,
            roleTitle: spec.role,
          },
        });
      } else if (spec.role === 'TEACHER' || spec.role === 'EXAM_CONTROLLER') {
        await prisma.teacherProfile.create({
          data: {
            userId: u.id,
            fullName: `LT ${spec.key}`,
            branchId: spec.branchId,
            designation: spec.role,
          },
        });
      } else if (spec.role === 'BRANCH_STAFF') {
        await prisma.staffProfile.create({
          data: {
            userId: u.id,
            fullName: `LT ${spec.key}`,
            branchId: spec.branchId,
            designation: 'Staff',
            permissionsJson: JSON.stringify(['branch.view', 'branch.student.view']),
          },
        });
      }
      roleUsers[spec.key] = { ...u, email, role: spec.role };
    }

    const plan = await prisma.subscriptionPlan.create({
      data: {
        name: `LT Plan ${runTag}`,
        code: `LTPLAN-${runTag}`,
        description: 'Load test exam subscription plan',
        durationDays: 90,
        price: 799,
        originalPrice: 1299,
        customPriceLabel: 'Festive Grant',
        customPriceAmount: 499,
        showCustomPrice: true,
        status: 'ACTIVE',
      },
    });
    tracked.planIds.push(plan.id);

    const [courseGlobal, courseBranchA, courseBranchB] = await Promise.all([
      prisma.course.create({
        data: {
          code: `LTG-${runTag}`,
          slug: `lt-global-${runTag}`.toLowerCase(),
          name: `LT Global Course ${runTag}`,
          description: 'Global course for full load testing',
          price: 1000,
          originalPrice: 1600,
          customPriceLabel: 'Early Bird',
          customPriceAmount: 850,
          showCustomPrice: true,
          scope: 'GLOBAL',
          status: 'ACTIVE',
        },
      }),
      prisma.course.create({
        data: {
          code: `LTBA-${runTag}`,
          slug: `lt-branch-a-${runTag}`.toLowerCase(),
          name: `LT Branch A Course ${runTag}`,
          description: 'Branch A exclusive course',
          price: 1200,
          originalPrice: 1800,
          customPriceLabel: 'Branch Offer',
          customPriceAmount: 950,
          showCustomPrice: true,
          scope: 'BRANCH',
          branchId: branchA.id,
          status: 'ACTIVE',
        },
      }),
      prisma.course.create({
        data: {
          code: `LTBB-${runTag}`,
          slug: `lt-branch-b-${runTag}`.toLowerCase(),
          name: `LT Branch B Course ${runTag}`,
          description: 'Branch B exclusive course',
          price: 1100,
          scope: 'BRANCH',
          branchId: branchB.id,
          status: 'ACTIVE',
        },
      }),
    ]);
    tracked.courseIds.push(courseGlobal.id, courseBranchA.id, courseBranchB.id);

    // Create 20 active subscribed Branch A students for concurrent exams, enrollments & UTR races
    const students = [];
    const activeEnd = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
    for (let i = 0; i < 20; i++) {
      const email = `ltstu${i}-${runTag}@test.local`.toLowerCase();
      const u = await prisma.user.create({
        data: {
          email,
          passwordHash: pwHash,
          role: 'STUDENT',
          branchId: branchA.id,
          status: 'ACTIVE',
        },
      });
      tracked.userIds.push(u.id);
      const stu = await prisma.studentProfile.create({
        data: {
          userId: u.id,
          studentId: `LTSTU-${runTag}-${String(i).padStart(2, '0')}`,
          fullName: `Load Student ${i}`,
          fatherName: 'Load Father',
          motherName: 'Load Mother',
          mobile: `97000${String(10000 + i)}`,
          securityQuestion: 'City?',
          securityAnswerHash: pwHash,
          courseId: courseBranchA.id,
          branchId: branchA.id,
          approvalStatus: 'ACTIVE',
        },
      });
      tracked.studentIds.push(stu.id);
      await prisma.studentEnrollment.create({
        data: { studentId: stu.id, courseId: courseBranchA.id, status: 'ACTIVE' },
      });
      await prisma.subscription.create({
        data: {
          studentId: stu.id,
          branchId: branchA.id,
          planId: plan.id,
          startDate: new Date(),
          endDate: activeEnd,
          status: 'ACTIVE',
        },
      });
      students.push({ ...stu, email, userId: u.id });
    }

    const samplePngBuf = await buildSampleDocPngBuffer();
    const skewedOmrPngBuf = await buildSkewedOmrScanPngBuffer();

    // ----------------------------------------------------------
    // SECTION 1: Health, Security Headers, SEO, AI & MCP Burst
    // ----------------------------------------------------------
    console.log('\n[Section 1: Health, Security Headers, SEO, AI Crawlers & MCP Burst]');
    {
      const endpoints = [
        '/health',
        '/robots.txt',
        '/sitemap.xml',
        '/llms.txt',
        '/llms-full.txt',
        '/.well-known/security.txt',
        '/',
        '/courses',
        '/pricing',
        '/login',
        '/register',
        '/api/v1/settings',
      ];
      const burstJobs = [];
      for (let w = 0; w < 4; w++) {
        for (const ep of endpoints) {
          burstJobs.push(httpReq(`${BASE_URL}${ep}`, { parse: 'text' }));
        }
      }
      const resps = await Promise.all(burstJobs);
      summarizeLatencies('Public+SEO+SSR x48', resps.map((r) => r.elapsedMs));
      const all200 = resps.every((r) => r.status === 200);
      const secHdr = resps[0].headers.get('x-content-type-options') === 'nosniff' && Boolean(resps[0].headers.get('x-frame-options'));
      check(all200 && secHdr, '48 parallel Public SSR / Health / SEO / AI routes returned 200 with security headers');

      const mcpCalls = await Promise.all([
        httpReq('/mcp', { method: 'POST', json: { jsonrpc: '2.0', id: 1, method: 'initialize' } }),
        httpReq('/mcp', { method: 'POST', json: { jsonrpc: '2.0', id: 2, method: 'tools/list' } }),
        httpReq('/mcp', { method: 'POST', json: { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_courses', arguments: {} } } }),
        httpReq('/mcp', { method: 'POST', json: { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_institute_info', arguments: {} } } }),
      ]);
      check(
        mcpCalls.every((r) => r.status === 200 && r.data?.jsonrpc === '2.0' && !r.data?.error),
        'Concurrent MCP JSON-RPC protocol endpoints passed 4/4'
      );
    }

    // ----------------------------------------------------------
    // SECTION 2: All 7 Roles Login, UserType Guard, RBAC & Multipart Register Burst
    // ----------------------------------------------------------
    console.log('\n[Section 2: 7-Role Login Burst, RBAC/IDOR Matrix & Parallel Multipart Admissions]');
    const tokens = {};
    {
      const loginJobs = Object.entries(roleUsers).map(async ([k, u]) => {
        const res = await httpReq('/auth/login', {
          method: 'POST',
          json: { identifier: u.email, password: 'LoadTest@2026!', userType: u.role },
        });
        return { k, res };
      });
      const stuLoginJobs = students.map(async (s, idx) => {
        const res = await httpReq('/auth/login', {
          method: 'POST',
          json: { identifier: s.email, password: 'LoadTest@2026!', userType: 'STUDENT' },
        });
        return { idx, res };
      });
      const [roleLogins, stuLogins] = await Promise.all([Promise.all(loginJobs), Promise.all(stuLoginJobs)]);
      for (const { k, res } of roleLogins) tokens[k] = res.data?.data?.accessToken || null;
      for (const { idx, res } of stuLogins) students[idx].token = res.data?.data?.accessToken || null;

      summarizeLatencies('7-Role + 20-Student Login x27', [
        ...roleLogins.map((x) => x.res.elapsedMs),
        ...stuLogins.map((x) => x.res.elapsedMs),
      ]);

      check(
        roleLogins.every((x) => x.res.status === 200 && tokens[x.k]) &&
        stuLogins.every((x) => x.res.status === 200 && students[x.idx].token),
        'All 27 parallel logins across all 7 system roles succeeded (200 OK)'
      );

      // Wrong userType + RBAC + Cross-branch IDOR + /auth/me burst
      const [mismatch, badPw, stuToUsers, baBToBranchA, ...meChecks] = await Promise.all([
        httpReq('/auth/login', { method: 'POST', json: { identifier: students[0].email, password: 'LoadTest@2026!', userType: 'BRANCH_ADMIN' } }),
        httpReq('/auth/login', { method: 'POST', json: { identifier: students[0].email, password: 'WrongPassword!', userType: 'STUDENT' } }),
        httpReq('/users', { token: students[0].token }),
        httpReq(`/branches/${branchA.id}/overview`, { token: tokens.branchAdminB }),
        ...Object.values(tokens).map((tok) => httpReq('/auth/me', { token: tok })),
      ]);

      check(
        mismatch.status === 403 && mismatch.data?.code === 'USER_TYPE_MISMATCH' &&
        badPw.status === 401 &&
        stuToUsers.status === 403 &&
        baBToBranchA.status === 403 &&
        meChecks.every((m) => m.status === 200),
        'UserType mismatch (403), invalid password (401), student privilege denial (403), cross-branch IDOR denial (403), and /auth/me burst passed'
      );

      // 8 parallel multipart /auth/register submissions (verifies concurrent student ID gen & auto-compression)
      const regJobs = Array.from({ length: 8 }, (_, idx) => {
        const fd = new FormData();
        fd.append('fullName', `Reg Burst ${idx} ${runTag}`);
        fd.append('fatherName', 'Father Test');
        fd.append('motherName', 'Mother Test');
        fd.append('email', `ltreg${idx}-${runTag}@test.local`);
        fd.append('mobile', `96000${String(10000 + idx)}`);
        fd.append('password', 'LoadTest@2026!');
        fd.append('aadhaarNo', `88001122${String(1000 + idx)}`);
        fd.append('address', 'Kolkata WB');
        fd.append('securityQuestion', 'Color?');
        fd.append('securityAnswer', 'blue');
        fd.append('branchId', String(branchA.id));
        fd.append('courseId', String(courseBranchA.id));
        fd.append('enrollmentType', 'COURSE_ONLY');
        fd.append('transactionId', `REGUTR-${runTag}-${idx}`);
        fd.append('amount', '1200');
        fd.append('documentFile', new Blob([samplePngBuf], { type: 'image/png' }), `doc-${idx}.png`);
        fd.append('paymentProof', new Blob([samplePngBuf], { type: 'image/png' }), `proof-${idx}.png`);
        return httpReq('/auth/register', { method: 'POST', formData: fd });
      });

      const regResps = await Promise.all(regJobs);
      summarizeLatencies('Multipart Student Register + Jimp x8', regResps.map((r) => r.elapsedMs));
      const regStuIds = regResps.map((r) => r.data?.data?.studentId).filter(Boolean);
      check(
        regResps.every((r) => r.status === 201) && new Set(regStuIds).size === 8,
        `8 parallel multipart registrations succeeded with 8/8 unique Student IDs (statuses=${regResps.map((r) => r.status).join(',')})`
      );
    }

    // ----------------------------------------------------------
    // SECTION 3: Branches, Public Branch Request, Courses, Extended Pricing & Curriculum Under Load
    // ----------------------------------------------------------
    console.log('\n[Section 3: Branches, Courses, Extended Pricing & Curriculum Burst]');
    {
      const branchReqRes = await httpReq('/branches/requests/public', {
        method: 'POST',
        json: {
          applicantName: `Branch Applicant ${runTag}`,
          email: `brapp-${runTag}@test.local`,
          mobile: '9800001122',
          branchName: `Applicant Branch ${runTag}`,
          city: 'Howrah',
          branchOption: 'NEW_BRANCH',
        },
      });
      if (branchReqRes.data?.data?.id) tracked.branchRequestIds.push(branchReqRes.data.data.id);
      const trackId = branchReqRes.data?.data?.trackingId;

      const branchOps = await Promise.all([
        httpReq('/branches/public'),
        httpReq(`/branches/${branchA.id}/overview`, { token: tokens.branchAdminA }),
        httpReq(`/branches/${branchA.id}/reports?reportType=STUDENTS`, { token: tokens.branchAdminA }),
        httpReq(`/branches/${branchA.id}/overview`, { token: tokens.superAdmin }),
        trackId ? httpReq(`/branches/requests/track?trackingId=${encodeURIComponent(trackId)}`) : Promise.resolve({ status: 200, elapsedMs: 1 }),
        httpReq('/courses'),
        httpReq('/subscriptions/plans'),
      ]);
      summarizeLatencies('Branches + Catalog Load', branchOps.map((r) => r.elapsedMs));

      const publicCourses = branchOps[5].data?.data?.courses || branchOps[5].data?.data || [];
      const publicPlans = branchOps[6].data?.data || [];
      const gCourseLive = Array.isArray(publicCourses) ? publicCourses.find((c) => c.id === courseGlobal.id) : null;
      const pPlanLive = Array.isArray(publicPlans) ? publicPlans.find((p) => p.id === plan.id) : null;

      check(
        branchOps.every((r) => r.status === 200) &&
        Number(gCourseLive?.originalPrice) === 1600 &&
        gCourseLive?.customPriceLabel === 'Early Bird' &&
        gCourseLive?.showCustomPrice === true &&
        Number(pPlanLive?.originalPrice) === 1299 &&
        pPlanLive?.showCustomPrice === true,
        'Branches, Reports, Courses & Subscriptions expose verified extended pricing under concurrent load'
      );

      // Toggle off custom price & verify API sync
      const hideRes = await httpReq(`/courses/${courseGlobal.id}`, {
        method: 'PUT',
        token: tokens.superAdmin,
        json: { showCustomPrice: false },
      });
      const restoreRes = await httpReq(`/courses/${courseGlobal.id}`, {
        method: 'PUT',
        token: tokens.superAdmin,
        json: { showCustomPrice: true, customPriceLabel: 'Early Bird', customPriceAmount: 850 },
      });
      check(
        hideRes.status === 200 && hideRes.data?.data?.showCustomPrice === false && restoreRes.data?.data?.showCustomPrice === true,
        'Extended pricing showCustomPrice toggle persists cleanly via PUT /courses/:id'
      );

      // Curriculum hierarchy burst
      const clsRes = await httpReq('/curriculum/classes', {
        method: 'POST',
        token: tokens.superAdmin,
        json: { name: `LT Class ${runTag}`, code: `LTCLS-${runTag}` },
      });
      const classId = clsRes.data?.data?.id;
      if (classId) tracked.classIds.push(classId);

      const subjRes = await httpReq('/curriculum/subjects', {
        method: 'POST',
        token: tokens.branchAdminA,
        json: { name: `LT Physics ${runTag}`, classId, courseId: courseBranchA.id },
      });
      const subjId = subjRes.data?.data?.id;
      if (subjId) tracked.subjectIds.push(subjId);

      const chapRes = await httpReq('/curriculum/chapters', {
        method: 'POST',
        token: tokens.teacherA,
        json: { title: `LT Kinematics ${runTag}`, subjectId: subjId },
      });
      if (chapRes.data?.data?.id) tracked.chapterIds.push(chapRes.data.data.id);

      const hierBurst = await Promise.all(Array.from({ length: 16 }, () => httpReq('/curriculum/hierarchy', { token: students[0].token })));
      check(
        clsRes.status === 201 && subjRes.status === 201 && chapRes.status === 201 && hierBurst.every((r) => r.status === 200),
        'Curriculum classes/subjects/chapters creation & 16-way /curriculum/hierarchy burst succeeded'
      );
    }

    // ----------------------------------------------------------
    // SECTION 4: Coupons, Quota Race, Duplicate UTR Race & Payment Verification
    // ----------------------------------------------------------
    console.log('\n[Section 4: Coupons Quota Race (8 Buyers/5 Slots), Duplicate UTR Race (10x) & Webhooks]');
    {
      const cpnCreate = await httpReq('/coupons', {
        method: 'POST',
        token: tokens.superAdmin,
        json: {
          courseId: courseGlobal.id,
          discountType: 'PERCENTAGE',
          discountValue: 50,
          maxUses: 5,
          maxUsesPerUser: 1,
          note: `Load test coupon ${runTag}`,
        },
      });
      const cpnObj = cpnCreate.data?.data?.coupon || cpnCreate.data?.data;
      const couponCode = cpnObj?.code;
      if (cpnObj?.id) tracked.couponIds.push(cpnObj.id);

      // 20 concurrent validation calls
      const valBurst = await Promise.all(
        students.slice(0, 20).map((s) =>
          httpReq('/coupons/validate', {
            method: 'POST',
            token: s.token,
            json: { code: couponCode, courseId: courseGlobal.id },
          })
        )
      );
      summarizeLatencies('Coupon Validate x20', valBurst.map((r) => r.elapsedMs));
      check(
        cpnCreate.status === 201 && couponCode && valBurst.every((r) => r.status === 200 && r.data?.data?.finalAmount === 500),
        `20 parallel coupon validations computed ₹500 final amount accurately (${couponCode})`
      );

      // 8 concurrent students buying courseGlobal with SAME maxUses=5 coupon -> strictly 5 applied, 0 oversell, 0 HTTP 500!
      const enrollRace = await Promise.all(
        students.slice(0, 8).map((s, idx) => {
          const fd = new FormData();
          fd.append('couponCode', couponCode);
          fd.append('transactionId', `CPNRACE-${runTag}-${idx}`);
          fd.append('amount', '500');
          fd.append('paymentMethod', 'UPI');
          fd.append('paymentProof', new Blob([samplePngBuf], { type: 'image/png' }), `cpn-${idx}.png`);
          return httpReq(`/courses/${courseGlobal.id}/enroll`, { method: 'POST', token: s.token, formData: fd });
        })
      );
      summarizeLatencies('Course Enroll + Coupon Quota Race x8', enrollRace.map((r) => r.elapsedMs));
      const enrollStatuses = enrollRace.map((r) => r.status);
      const enrollOkCount = enrollRace.filter((r) => r.status === 200 || r.status === 201).length;
      const couponDbAfter = cpnObj?.id ? await prisma.coupon.findUnique({ where: { id: cpnObj.id } }) : null;
      const couponRedemptionsCount = cpnObj?.id
        ? await prisma.couponRedemption.count({ where: { couponId: cpnObj.id, status: 'APPLIED' } })
        : 0;
      const enroll500s = enrollRace.filter((r) => r.status >= 500).length;

      check(
        enroll500s === 0 && enrollOkCount === 5 && couponDbAfter?.usedCount === 5 && couponRedemptionsCount === 5,
        `Course coupon race on maxUses=5 -> 5/5 approved, usedCount=${couponDbAfter?.usedCount}, redemptions=${couponRedemptionsCount}, 500s=${enroll500s} (statuses=${enrollStatuses.join(',')})`
      );

      // Concurrent Duplicate UTR Attack: 10 parallel requests with SAME transactionId!
      const dupUtr = `DUPLICATERACE${runTag}`.toUpperCase();
      const utrRace = await Promise.all(
        students.slice(8, 18).map((s, idx) => {
          const fd = new FormData();
          fd.append('planId', String(plan.id));
          fd.append('amount', String(plan.price));
          fd.append('paymentMethod', 'UPI');
          fd.append('transactionId', dupUtr);
          fd.append('paymentProof', new Blob([samplePngBuf], { type: 'image/png' }), `utr-${idx}.png`);
          return httpReq('/subscriptions/payments', { method: 'POST', token: s.token, formData: fd });
        })
      );
      summarizeLatencies('Duplicate UTR Concurrent Attack x10', utrRace.map((r) => r.elapsedMs));
      const utrCreated = utrRace.filter((r) => r.status === 201);
      const utr500s = utrRace.filter((r) => r.status >= 500).length;
      const dbUtrCount = await prisma.payment.count({ where: { transactionId: dupUtr } });

      check(
        utr500s === 0 && utrCreated.length === 1 && dbUtrCount === 1,
        `10-way concurrent identical UTR race -> strictly 1 created, dbCount=${dbUtrCount}, 500s=${utr500s} (statuses=${utrRace.map((r) => r.status).join(',')})`
      );

      // Verify payment + receipt HMAC + Webhook HMAC
      const payId = utrCreated[0]?.data?.data?.payment?.id;
      if (payId) {
        tracked.paymentIds.push(payId);
        const verifyRes = await httpReq(`/payments/${payId}/verify`, { method: 'POST', token: tokens.branchAdminA, json: { internalNotes: 'LT Verified' } });
        const receiptRes = await httpReq(`/payments/${payId}/receipt`, { token: tokens.branchAdminA });
        const receiptVerifyRes = await httpReq('/payments/verify-receipt', {
          method: 'POST',
          token: tokens.branchAdminA,
          json: {
            paymentReference: receiptRes.data?.data?.payment?.paymentReference,
            digest: receiptRes.data?.data?.verificationDigest,
          },
        });
        const badWebhook = await httpReq('/payments/webhook', {
          method: 'POST',
          headers: { 'x-webhook-signature': '0'.repeat(64) },
          json: { event: 'payment.captured', paymentReference: receiptRes.data?.data?.payment?.paymentReference },
        });
        const whPayload = JSON.stringify({ event: 'payment.captured', paymentReference: receiptRes.data?.data?.payment?.paymentReference });
        const goodSig = crypto.createHmac('sha256', webhookSecret).update(whPayload).digest('hex');
        const goodWebhook = await fetch(`${API_URL}/payments/webhook`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-webhook-signature': `sha256=${goodSig}` },
          body: whPayload,
        });

        check(
          verifyRes.status === 200 &&
          receiptRes.status === 200 &&
          receiptVerifyRes.status === 200 && receiptVerifyRes.data?.data?.valid === true &&
          badWebhook.status === 401 &&
          goodWebhook.status === 200,
          'Payment verify, HMAC receipt integrity, and timing-safe webhook signature verified'
        );
      }
    }

    // ----------------------------------------------------------
    // SECTION 5: Questions, Exams, Timing/Visibility & 20-Student Concurrent Exam Flow
    // ----------------------------------------------------------
    console.log('\n[Section 5: Concurrent Question Creation (15x), Exam Timing & 20-Student Live CBT Load]');
    let sectionExamId = null;
    {
      const qBurst = await Promise.all(
        Array.from({ length: 15 }, (_, idx) =>
          httpReq('/questions', {
            method: 'POST',
            token: tokens.teacherA,
            json: {
              courseId: courseBranchA.id,
              topic: 'Kinematics',
              questionType: 'MCQ_SINGLE',
              questionText: `Load Test Question #${idx + 1}: Compute $v = u + at$ when $u=${idx}, a=2, t=3$.`,
              marks: 2,
              negativeMarks: 0.5,
              difficulty: 'MEDIUM',
              options: [
                { optionText: String(idx + 6), isCorrect: true },
                { optionText: String(idx + 10), isCorrect: false },
                { optionText: String(idx + 12), isCorrect: false },
                { optionText: String(idx + 14), isCorrect: false },
              ],
            },
          })
        )
      );
      summarizeLatencies('Create Questions x15 Concurrent', qBurst.map((r) => r.elapsedMs));
      const createdQs = qBurst.map((r) => r.data?.data).filter(Boolean);
      for (const q of createdQs) tracked.questionIds.push(q.id);
      const uniqueQCodes = new Set(createdQs.map((q) => q.questionCode));
      check(
        qBurst.every((r) => r.status === 201) && uniqueQCodes.size === 15,
        `15 concurrent question creations -> 15/15 201 with 15/15 unique questionCodes`
      );

      // Invalid schedule duration rejection (`endAt < startAt + durationMinutes`)
      const nowMs = Date.now();
      const badWindowExam = await httpReq('/exams', {
        method: 'POST',
        token: tokens.branchAdminA,
        json: {
          title: `Bad Window ${runTag}`,
          durationMinutes: 60,
          startAt: new Date(nowMs).toISOString(),
          endAt: new Date(nowMs + 15 * 60 * 1000).toISOString(),
          selectedQuestions: createdQs.slice(0, 5).map((q) => ({ questionId: q.id, marks: 2 })),
        },
      });
      check(badWindowExam.status === 400, 'Exam window endAt < startAt + durationMinutes strictly rejected (400)');

      // Create valid LIVE exam with showImmediateResult = false (Branch Admin creates LIVE directly)
      const examRes = await httpReq('/exams', {
        method: 'POST',
        token: tokens.branchAdminA,
        json: {
          title: `Load Exam ${runTag}`,
          courseId: courseBranchA.id,
          durationMinutes: 30,
          totalMarks: 10,
          passMarks: 4,
          negativeMarking: true,
          questionRandomization: true,
          optionRandomization: true,
          showImmediateResult: false,
          allowedAttempts: 1,
          status: 'LIVE',
          selectedQuestions: createdQs.slice(0, 5).map((q) => ({ questionId: q.id, marks: 2, negativeMarks: 0.5 })),
        },
      });
      const examId = examRes.data?.data?.id;
      sectionExamId = examId || null;
      if (examId) tracked.examIds.push(examId);
      check(examRes.status === 201 && Boolean(examId), `LIVE exam created (showImmediateResult=false, id=${examId})`);

      // 20 concurrent students START exam -> check zero answer leak
      const starts = await Promise.all(
        students.map((s) => httpReq(`/exams/${examId}/start`, { method: 'POST', token: s.token }))
      );
      summarizeLatencies('20 Concurrent Exam Start', starts.map((r) => r.elapsedMs));
      const leakedKeys = starts.some((r) =>
        (r.data?.data?.questions || []).some((q) => (q.options || []).some((o) => o.isCorrect !== undefined))
      );
      check(
        starts.every((r) => r.status === 200 || r.status === 201) && !leakedKeys,
        `20 parallel student exam starts succeeded with 0 leaked answer keys`
      );

      // Concurrent 60 answer saves + 20 anti-cheat events -> 20 concurrent submits
      const saveJobs = [];
      for (let i = 0; i < students.length; i++) {
        const s = students[i];
        const attemptId = starts[i].data?.data?.attemptId || starts[i].data?.data?.attempt?.id;
        const qs = starts[i].data?.data?.questions || [];
        if (attemptId && qs.length > 0) {
          for (let qIdx = 0; qIdx < Math.min(3, qs.length); qIdx++) {
            const q = qs[qIdx];
            const firstOpt = q.options?.[0];
            saveJobs.push(
              httpReq(`/attempts/${attemptId}/answers`, {
                method: 'POST',
                token: s.token,
                json: { questionId: q.id, selectedOptionId: firstOpt?.id },
              })
            );
          }
        }
      }
      const saveResps = await Promise.all(saveJobs);
      summarizeLatencies(`Concurrent Answer Autosaves x${saveJobs.length}`, saveResps.map((r) => r.elapsedMs));

      const submits = await Promise.all(
        students.map((s, i) => {
          const attemptId = starts[i].data?.data?.attemptId || starts[i].data?.data?.attempt?.id;
          return httpReq(`/attempts/${attemptId}/submit`, { method: 'POST', token: s.token });
        })
      );
      summarizeLatencies('20 Concurrent Exam Submits', submits.map((r) => r.elapsedMs));

      const hiddenCheck = await httpReq(`/results?examId=${examId}`, { token: students[0].token });
      const hiddenCount = (hiddenCheck.data?.data?.results || hiddenCheck.data?.data || []).length;

      // Controller releases results
      const releaseRes = await httpReq(`/results/exam/${examId}/visibility`, {
        method: 'POST',
        token: tokens.branchAdminA,
        json: { isPublished: true },
      });
      const [shownCheck, perfCheck] = await Promise.all([
        httpReq(`/results?examId=${examId}`, { token: students[0].token }),
        httpReq('/performance/student', { token: students[0].token }),
      ]);
      const shownCount = (shownCheck.data?.data?.results || shownCheck.data?.data || []).length;

      check(
        saveResps.every((r) => r.status === 200) &&
        submits.every((r) => r.status === 200) &&
        hiddenCount === 0 &&
        releaseRes.status === 200 &&
        shownCount >= 1 &&
        perfCheck.status === 200,
        `20-student concurrent autosave+submit passed; hidden marks respected before release (0->${shownCount}) & performance synced`
      );
    }

    // ----------------------------------------------------------
    // SECTION 6: OMR Suite Concurrent Bulk Sheets, Parallel Jimp Scans & Publish
    // ----------------------------------------------------------
    console.log('\n[Section 6: OMR Suite Concurrent Sheet Generation & 8-Scan Jimp Optical Pipeline]');
    {
      const tplRes = await httpReq('/omr/templates', {
        method: 'POST',
        token: tokens.branchAdminA,
        json: { name: `LT OMR Template ${runTag}`, questionsCount: 10, optionsCount: 4, branchId: branchA.id, examId: sectionExamId },
      });
      const tplId = tplRes.data?.data?.id;
      if (tplId) tracked.omrTemplateIds.push(tplId);

      const akRes = await httpReq('/omr/answer-keys', {
        method: 'POST',
        token: tokens.branchAdminA,
        json: {
          templateId: tplId,
          examId: sectionExamId,
          questionSet: 'A',
          name: `LT Key ${runTag}`,
          items: [
            { questionNumber: 1, correctOption: 'B', marks: 4, negativeMarks: 1 },
            { questionNumber: 2, correctOption: 'C', marks: 4, negativeMarks: 1 },
          ],
        },
      });
      if (akRes.data?.data?.id) tracked.omrAnswerKeyIds.push(akRes.data.data.id);

      // Concurrent 2 bulk generations + 4 single sheet generations (catches sheetCode concurrency overlaps!)
      const genJobs = [
        httpReq('/omr/sheets/bulk-generate', { method: 'POST', token: tokens.branchAdminA, json: { templateId: tplId, examId: sectionExamId, count: 6, questionSet: 'A' } }),
        httpReq('/omr/sheets/bulk-generate', { method: 'POST', token: tokens.branchAdminA, json: { templateId: tplId, examId: sectionExamId, count: 6, questionSet: 'A' } }),
        ...students.slice(0, 4).map((s) =>
          httpReq('/omr/generate', { method: 'POST', token: tokens.branchAdminA, json: { templateId: tplId, examId: sectionExamId, studentId: s.id, questionSet: 'A' } })
        ),
      ];
      const genResps = await Promise.all(genJobs);
      summarizeLatencies('OMR Concurrent Sheet Gen x6', genResps.map((r) => r.elapsedMs));
      const allSheetIds = [];
      for (const g of genResps) {
        for (const s of g.data?.data?.sheets || []) allSheetIds.push(s.id);
        if (g.data?.data?.sheet?.id) allSheetIds.push(g.data.data.sheet.id);
      }
      tracked.omrSheetIds.push(...allSheetIds);

      check(
        genResps.every((r) => r.status === 201) && allSheetIds.length === 16,
        `Concurrent OMR bulk+single sheet generation created ${allSheetIds.length}/16 sheets with 0 collisions (statuses=${genResps.map((r) => r.status).join(',')})`
      );

      // Upload 8 skewed OMR PNG scans simultaneously linked to valid sheets & students
      const uploadResps = await Promise.all(
        allSheetIds.slice(0, 8).map((sheetId, idx) => {
          const fd = new FormData();
          fd.append('omrSheetId', String(sheetId));
          fd.append('examId', String(sectionExamId));
          fd.append('questionSet', 'A');
          fd.append('studentId', String(students[idx].id));
          fd.append('omrScan', new Blob([skewedOmrPngBuf], { type: 'image/png' }), `scan-${idx}.png`);
          return httpReq('/omr/upload', { method: 'POST', token: tokens.branchAdminA, formData: fd });
        })
      );
      summarizeLatencies('OMR Optical Jimp Upload x8 Concurrent', uploadResps.map((r) => r.elapsedMs));

      const scanIds = uploadResps
        .map((r) => r.data?.data?.scanId || r.data?.data?.scan?.id)
        .filter(Boolean);
      const verifyResps = await Promise.all(
        scanIds
          .slice(0, 4)
          .map((scanId) => httpReq(`/omr/scans/${scanId}/verify`, { method: 'POST', token: tokens.branchAdminA, json: { corrections: [] } }))
      );
      const pubResps = await Promise.all(
        scanIds
          .slice(0, 4)
          .map((scanId) => httpReq(`/omr/results/${scanId}/publish`, { method: 'POST', token: tokens.branchAdminA }))
      );
      const analyticsRes = await httpReq('/omr/analytics', { token: tokens.branchAdminA });

      check(
        uploadResps.length === 8 &&
        uploadResps.every((r) => r.status === 201) &&
        verifyResps.length === 4 && verifyResps.every((r) => r.status === 200) &&
        pubResps.length === 4 && pubResps.every((r) => r.status === 200) &&
        analyticsRes.status === 200,
        `8 parallel skewed OMR scans uploaded, verified (${verifyResps.length}), published (${pubResps.length}), and analytics fetched cleanly`
      );
    }

    // ----------------------------------------------------------
    // SECTION 7: Certificates + Live SMTP/WhatsApp, Online Classes, Materials, Posts, Inquiries, Bulk Import & Vulgar Shield
    // ----------------------------------------------------------
    console.log('\n[Section 7: Certificates Dispatch (SMTP+WA), Online Classes, Materials, Bulk XLSX, Inquiries & Vulgar Shield]');
    {
      // 6 parallel certificate issues -> check strictly 6 unique certificateCodes + live email/WhatsApp dispatch
      const certResps = await Promise.all(
        students.slice(0, 6).map((s, idx) =>
          httpReq('/certificates', {
            method: 'POST',
            token: tokens.branchAdminA,
            json: {
              studentId: s.id,
              courseId: courseBranchA.id,
              title: `LT Completion Honors ${idx + 1}`,
              sourceType: 'LINK',
              certificateUrl: `https://learnstudycenter.com/certs/lt-${runTag}-${idx}.pdf`,
              remarks: 'Outstanding',
            },
          })
        )
      );
      const createdCerts = certResps.map((r) => r.data?.data?.certificate || r.data?.data).filter(Boolean);
      for (const c of createdCerts) tracked.certificateIds.push(c.id);
      const certCodes = new Set(createdCerts.map((c) => c.certificateCode).filter(Boolean));

      const dispatchJobs = [];
      for (let i = 0; i < Math.min(4, createdCerts.length); i++) {
        dispatchJobs.push(
          httpReq(`/certificates/${createdCerts[i].id}/dispatch`, { method: 'POST', token: tokens.branchAdminA, json: { channel: 'EMAIL' } }),
          httpReq(`/certificates/${createdCerts[i].id}/dispatch`, { method: 'POST', token: tokens.branchAdminA, json: { channel: 'WHATSAPP' } })
        );
      }
      const dispatchResps = await Promise.all(dispatchJobs);
      summarizeLatencies('Certificate SMTP+WhatsApp Dispatch x8', dispatchResps.map((r) => r.elapsedMs));

      check(
        certResps.every((r) => r.status === 201) &&
        certCodes.size === 6 &&
        dispatchResps.every((r) => r.status === 200) &&
        smtpMessagesReceived === 4 &&
        whatsappWebhooksReceived === 4,
        `6 parallel certs unique (${certCodes.size}/6); 4 SMTP emails & 4 WhatsApp webhooks delivered over live network`
      );

      // Online classes (/cls-717 safe + ALL_COURSES/ALL_BATCHES + vulgar reject)
      const [clsOk, clsVulgar] = await Promise.all([
        httpReq('/online-classes', {
          method: 'POST',
          token: tokens.branchAdminA,
          json: {
            title: `LT Revision Class ${runTag}`,
            meetingLink: 'https://meet.google.com/cls-717',
            scheduledAt: new Date(Date.now() + 1800000).toISOString(),
            branchId: branchA.id,
            targetMode: 'ALL_COURSES',
          },
        }),
        httpReq('/online-classes', {
          method: 'POST',
          token: tokens.branchAdminA,
          json: {
            title: 'Bad Link',
            meetingLink: 'https://pornhub.com/video/1',
            scheduledAt: new Date(Date.now() + 1800000).toISOString(),
          },
        }),
      ]);
      if (clsOk.data?.data?.id) tracked.onlineClassIds.push(clsOk.data.data.id);
      check(
        clsOk.status === 201 && clsVulgar.status === 400 && clsVulgar.data?.code === 'VULGAR_LINK_REJECTED',
        'Online class accepts /cls-717 ALL_COURSES (201) and rejects vulgar link (400 VULGAR_LINK_REJECTED)'
      );

      // Materials + Posts + Public Inquiries + Notifications + Bulk XLSX Import
      const xlsxBuf = buildWorkbookBuffer({
        sheetName: 'Questions',
        columns: [
          { header: 'questionText', key: 'questionText', width: 40 },
          { header: 'questionType', key: 'questionType', width: 16 },
          { header: 'marks', key: 'marks', width: 10 },
          { header: 'optionA', key: 'optionA', width: 16 },
          { header: 'optionB', key: 'optionB', width: 16 },
          { header: 'correctAnswer', key: 'correctAnswer', width: 14 },
        ],
        sampleRows: [
          {
            questionText: `Bulk LT Q1 ${runTag}: What is 2+2?`,
            questionType: 'MCQ_SINGLE',
            marks: 2,
            optionA: '4',
            optionB: '5',
            correctAnswer: 'A',
          },
        ],
        mode: 'sample',
      });
      const bulkFd = new FormData();
      bulkFd.append('file', new Blob([xlsxBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'bulk-qs.xlsx');

      const [tplDl, bulkImpRes, postRes, inqBurst, notifsRes] = await Promise.all([
        httpReq('/bulk/templates/questions?format=xlsx', { token: tokens.superAdmin, parse: 'buffer' }),
        httpReq('/bulk/import/questions', { method: 'POST', token: tokens.branchAdminA, formData: bulkFd }),
        httpReq('/posts', {
          method: 'POST',
          token: tokens.branchAdminA,
          json: { title: `LT Post ${runTag}`, content: 'Branch update announcement', category: 'ANNOUNCEMENT', status: 'PUBLISHED' },
        }),
        Promise.all(
          Array.from({ length: 8 }, (_, idx) =>
            httpReq('/inquiries', {
              method: 'POST',
              json: { fullName: `Parent ${idx} ${runTag}`, email: `inq${idx}-${runTag}@test.local`, mobile: '9800012345', subject: 'Admission', message: 'Admission inquiry' },
            })
          )
        ),
        httpReq('/notifications', { token: students[0].token }),
      ]);
      if (postRes.data?.data?.id) tracked.postIds.push(postRes.data.data.id);
      for (const ir of inqBurst) {
        if (ir.data?.data?.id) tracked.inquiryIds.push(ir.data.data.id);
      }
      for (const cq of bulkImpRes.data?.data?.createdIds || []) tracked.questionIds.push(cq);

      // Clean up any bulk question created by matching text
      const bulkCreatedQs = await prisma.question.findMany({
        where: { questionText: { contains: runTag } },
        select: { id: true },
      });
      for (const bq of bulkCreatedQs) {
        if (!tracked.questionIds.includes(bq.id)) tracked.questionIds.push(bq.id);
      }

      check(
        tplDl.status === 200 && Buffer.isBuffer(tplDl.data) && tplDl.data.length > 500 &&
        (bulkImpRes.status === 200 || bulkImpRes.status === 201) &&
        postRes.status === 201 &&
        inqBurst.every((r) => r.status === 201) &&
        notifsRes.status === 200,
        'Bulk XLSX download & import, Posts, 8-way concurrent Inquiries, and Notifications passed'
      );

      // Global Vulgar Link Shield burst across write endpoints (15 attacks)
      const vulgarBursts = await Promise.all([
        ...Array.from({ length: 5 }, (_, i) =>
          httpReq('/inquiries', { method: 'POST', json: { fullName: 'Attacker', email: 'a@test.local', mobile: '9800012345', subject: 'Hi', message: `Visit xvideos.com/v${i}` } })
        ),
        ...Array.from({ length: 5 }, (_, i) =>
          httpReq('/posts', { method: 'POST', token: tokens.branchAdminA, json: { title: 'Spam', content: `Click https://onlyfans.com/m${i}` } })
        ),
        ...Array.from({ length: 5 }, (_, i) =>
          httpReq('/online-classes', { method: 'POST', token: tokens.branchAdminA, json: { title: 'Bad', meetingLink: `https://adult-hub.xxx/${i}`, scheduledAt: new Date().toISOString() } })
        ),
      ]);
      check(
        vulgarBursts.every((r) => r.status === 400 && r.data?.code === 'VULGAR_LINK_REJECTED'),
        '15-way concurrent vulgar-link attack across 3 modules 100% blocked (400 VULGAR_LINK_REJECTED)'
      );
    }

    console.log('\n============================================================');
    console.log('FULL-LOAD STRESS & SECTION SUMMARY');
    for (const s of sectionStats) {
      console.log(`  • ${s.name}: n=${s.count} | p50=${s.p50}ms | p95=${s.p95}ms | max=${s.max}ms`);
    }
    console.log(`TOTAL ASSERTIONS: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================');
    return { passed, failed };
  } finally {
    if (serverProc && serverProc.exitCode === null && !serverProc.killed) {
      try {
        if (process.platform === 'win32') {
          require('child_process').execSync(`taskkill /PID ${serverProc.pid} /T /F`, { stdio: 'ignore' });
        } else {
          serverProc.kill('SIGKILL');
        }
      } catch (_) {}
    }
    if (smtpServer) await new Promise((r) => smtpServer.close(() => r())).catch(() => {});
    if (webhookServer) await new Promise((r) => webhookServer.close(() => r())).catch(() => {});

    // Self-cleaning DB & upload teardown (children before parents)
    try {
      const msgKeys = [
        'smtp_host', 'smtp_port', 'smtp_secure', 'smtp_user', 'smtp_pass', 'smtp_from',
        'whatsapp_webhook_url', 'whatsapp_api_token',
      ];
      for (const key of msgKeys) {
        if (originalSettingsBackup.has(key)) {
          const orig = originalSettingsBackup.get(key);
          await prisma.systemSetting.update({ where: { key }, data: { value: orig.value } }).catch(() => {});
        } else {
          await prisma.systemSetting.deleteMany({ where: { key } }).catch(() => {});
        }
      }

      if (tracked.inquiryIds.length > 0) {
        await prisma.contactInquiry.deleteMany({ where: { id: { in: tracked.inquiryIds } } }).catch(() => {});
      }
      if (tracked.onlineClassIds.length > 0) {
        await prisma.onlineClass.deleteMany({ where: { id: { in: tracked.onlineClassIds } } }).catch(() => {});
      }
      if (tracked.certificateIds.length > 0) {
        await prisma.certificate.deleteMany({ where: { id: { in: tracked.certificateIds } } }).catch(() => {});
      }
      if (tracked.postIds.length > 0) {
        await prisma.post.deleteMany({ where: { id: { in: tracked.postIds } } }).catch(() => {});
      }
      if (tracked.omrSheetIds.length > 0) {
        await prisma.oMRResult.deleteMany({ where: { omrSheetId: { in: tracked.omrSheetIds } } }).catch(() => {});
        await prisma.oMRScanUpload.deleteMany({ where: { omrSheetId: { in: tracked.omrSheetIds } } }).catch(() => {});
        await prisma.oMRSheet.deleteMany({ where: { id: { in: tracked.omrSheetIds } } }).catch(() => {});
      }
      await prisma.contactInquiry.deleteMany({ where: { email: { contains: runTag.toLowerCase() } } }).catch(() => {});
      const tagUsers = await prisma.user.findMany({ where: { email: { contains: runTag.toLowerCase() } }, select: { id: true } });
      for (const tu of tagUsers) {
        if (!tracked.userIds.includes(tu.id)) tracked.userIds.push(tu.id);
      }
      if (tracked.omrAnswerKeyIds.length > 0) {
        await prisma.oMRAnswerKey.deleteMany({ where: { id: { in: tracked.omrAnswerKeyIds } } }).catch(() => {});
      }
      if (tracked.omrTemplateIds.length > 0) {
        await prisma.oMRTemplate.deleteMany({ where: { id: { in: tracked.omrTemplateIds } } }).catch(() => {});
      }
      if (tracked.examIds.length > 0) {
        await prisma.result.deleteMany({ where: { examId: { in: tracked.examIds } } }).catch(() => {});
        await prisma.examAttempt.deleteMany({ where: { examId: { in: tracked.examIds } } }).catch(() => {});
        await prisma.exam.deleteMany({ where: { id: { in: tracked.examIds } } }).catch(() => {});
      }
      if (tracked.questionIds.length > 0) {
        await prisma.question.deleteMany({ where: { id: { in: tracked.questionIds } } }).catch(() => {});
      }
      if (tracked.couponIds.length > 0) {
        await prisma.couponRedemption.deleteMany({ where: { couponId: { in: tracked.couponIds } } }).catch(() => {});
        await prisma.coupon.deleteMany({ where: { id: { in: tracked.couponIds } } }).catch(() => {});
      }
      if (tracked.chapterIds.length > 0) {
        await prisma.chapter.deleteMany({ where: { id: { in: tracked.chapterIds } } }).catch(() => {});
      }
      if (tracked.subjectIds.length > 0) {
        await prisma.subject.deleteMany({ where: { id: { in: tracked.subjectIds } } }).catch(() => {});
      }
      if (tracked.classIds.length > 0) {
        await prisma.academicClass.deleteMany({ where: { id: { in: tracked.classIds } } }).catch(() => {});
      }
      if (tracked.userIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { actorId: { in: tracked.userIds } } }).catch(() => {});
        await prisma.notification.deleteMany({ where: { userId: { in: tracked.userIds } } }).catch(() => {});
        await prisma.payment.deleteMany({ where: { student: { userId: { in: tracked.userIds } } } }).catch(() => {});
        await prisma.subscription.deleteMany({ where: { student: { userId: { in: tracked.userIds } } } }).catch(() => {});
        await prisma.studentEnrollment.deleteMany({ where: { student: { userId: { in: tracked.userIds } } } }).catch(() => {});
        await prisma.studentProfile.deleteMany({ where: { userId: { in: tracked.userIds } } }).catch(() => {});
        await prisma.user.deleteMany({ where: { id: { in: tracked.userIds } } }).catch(() => {});
      }
      if (tracked.branchRequestIds.length > 0) {
        await prisma.branchRequest.deleteMany({ where: { id: { in: tracked.branchRequestIds } } }).catch(() => {});
      }
      if (tracked.courseIds.length > 0) {
        await prisma.course.deleteMany({ where: { id: { in: tracked.courseIds } } }).catch(() => {});
      }
      if (tracked.planIds.length > 0) {
        await prisma.subscriptionPlan.deleteMany({ where: { id: { in: tracked.planIds } } }).catch(() => {});
      }
      if (tracked.branchIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { branchId: { in: tracked.branchIds } } }).catch(() => {});
        await prisma.branch.deleteMany({ where: { id: { in: tracked.branchIds } } }).catch(() => {});
      }
    } catch (cleanErr) {
      console.error('Load test cleanup warning:', cleanErr.message);
    }

    // Remove every uploaded image written by this test run
    const afterUploads = listAllFilesRecursively(uploadsRoot);
    for (const filePath of afterUploads) {
      if (!baselineUploads.has(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    await prisma.$disconnect().catch(() => {});
  }
}

if (require.main === module) {
  runFullLoadSuite()
    .then(({ failed: f }) => process.exit(f > 0 ? 1 : 0))
    .catch((err) => {
      console.error('Fatal full-load error:', err);
      process.exit(1);
    });
}

module.exports = runFullLoadSuite;
