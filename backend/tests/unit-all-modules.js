// ============================================================
// LSC ExamHub - Exhaustive All-Modules Unit & Concurrency Suite
// Tests every backend utility, middleware, service, OMR engine,
// coupon/payment unit, and frontend lib helper under tight concurrency.
// Always self-cleans every temporary DB record and temp file.
// ============================================================

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { Jimp } = require('jimp');

const prisma = require('../src/config/database');
const env = require('../src/config/env');
const jwtUtil = require('../src/utils/jwt');
const { authorize, requireActiveStudent } = require('../src/middleware/rbac');
const {
  buildBranchWhere,
  getAuthoritativeBranchId,
  hasPermission,
  ROLE_PERMISSIONS,
} = require('../src/middleware/branchScope');
const { errorHandler, notFoundHandler } = require('../src/middleware/errorHandler');
const { BoundedMemoryRateStore } = require('../src/middleware/rateLimiter');
const {
  parseBoolFlag,
  parseOptionalNonNegativeDecimal,
  parseExtendedPricing,
} = require('../src/utils/pricingHelper');
const {
  analyzeLinkSafety,
  extractUrlsFromText,
  inspectValueForVulgarLinks,
  findUnsafeLinkInPayload,
  assertSafeLink,
  isSafeLinkForUse,
  vulgarLinkMiddleware,
} = require('../src/utils/linkFilter');
const { parseCsvToRows } = require('../src/utils/csvParser');
const {
  parseSpreadsheetUpload,
  buildWorkbookBuffer,
  buildCsvBuffer,
  excelSerialToDate,
  matrixToRowObjects,
} = require('../src/utils/spreadsheetEngine');
const {
  MAX_STUDENT_DOCUMENT_BYTES,
  isImageFile,
  ensureCompressedDocument,
} = require('../src/utils/imageCompressor');
const {
  normalizeTransactionId,
  assertUniqueTransactionId,
  computePaymentReceiptHash,
  getShortReceiptCode,
  verifyPaymentReceiptHash,
  verifyWebhookHmac,
} = require('../src/utils/paymentSecurity');
const idGenerator = require('../src/utils/idGenerator');
const { resolveInitialExamStatus } = require('../src/modules/exams/exam.lifecycle');
const {
  ensureCouponSchema,
  calculateCouponDiscount,
  validateCouponForCourse,
  redeemCouponAtomic,
  releaseCouponOnRejection,
} = require('../src/modules/coupons/coupon.service');
const { calculateOMRScore } = require('../src/modules/omr/scoring.service');
const { calculateSheetLayout } = require('../src/modules/omr/omrEngine');
const { processOMRScan } = require('../src/modules/omr/imageProcessing.service');
const {
  sendEmail,
  sendWhatsAppWebhook,
} = require('../src/services/mailService');
const { buildAwsSigV4Headers } = require('../src/utils/storageProvider');
const { recordAudit } = require('../src/services/auditService');

let passed = 0;
let failed = 0;

function check(condition, label) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

function makeMockRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(k, v) {
      this.headers[k] = v;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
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

async function importFrontendModuleAsMjs(tempDir, relPath, transformSource = null) {
  const absSrc = path.resolve(__dirname, '../../frontend/lib', relPath);
  let src = fs.readFileSync(absSrc, 'utf8');
  if (typeof transformSource === 'function') {
    src = transformSource(src);
  }
  const outName = relPath.replace(/[^a-zA-Z0-9]/g, '_') + '.mjs';
  const outPath = path.join(tempDir, outName);
  fs.writeFileSync(outPath, src, 'utf8');
  return import(pathToFileURL(outPath).href);
}

async function runAllUnitSuites() {
  console.log('============================================================');
  console.log('LSC ExamHub - Full-System Unit & Concurrency Test Suite');
  console.log('============================================================\n');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lsc-unit-suite-'));
  let smtpServer = null;
  let webhookServer = null;
  let cleanupIds = {
    branchId: null,
    courseId: null,
    secondCourseId: null,
    couponIds: [],
    paymentIds: [],
    studentIds: [],
    userIds: [],
    auditIds: [],
  };

  try {
    // ----------------------------------------------------------
    // UNIT 1: Database Connection Pool Under 60 Parallel Queries
    // ----------------------------------------------------------
    console.log('[Unit 1: Database Pool & Prisma Concurrent Throughput]');
    const tDbStart = Date.now();
    const dbBurst = await Promise.all(
      Array.from({ length: 60 }, (_, idx) =>
        prisma.$queryRawUnsafe('SELECT ? AS seq', idx + 1)
      )
    );
    const dbElapsed = Date.now() - tDbStart;
    check(
      dbBurst.length === 60 && dbBurst.every((rows, idx) => Number(rows[0].seq) === idx + 1),
      `60 parallel Prisma SQL queries resolved accurately in ${dbElapsed}ms`
    );

    // ----------------------------------------------------------
    // UNIT 2: JWT Sign/Verify & 500 Concurrent Token Cycles
    // ----------------------------------------------------------
    console.log('\n[Unit 2: JWT Auth Tokens & Concurrency Benchmark]');
    const pair = jwtUtil.generateTokens({ userId: 42, role: 'BRANCH_ADMIN', branchId: 7 });
    const decodedAccess = jwtUtil.verifyAccessToken(pair.accessToken);
    const decodedRefresh = jwtUtil.verifyRefreshToken(pair.refreshToken);
    const resetTok = jwtUtil.generatePasswordResetToken({ userId: 42, purpose: 'RESET' });
    check(
      decodedAccess?.userId === 42 && decodedAccess?.role === 'BRANCH_ADMIN' && decodedAccess?.branchId === 7,
      'Access token payload preserved cleanly'
    );
    check(decodedRefresh?.userId === 42 && Boolean(jwtUtil.verifyAccessToken(resetTok)), 'Refresh & Reset tokens valid');
    check(
      jwtUtil.verifyAccessToken(pair.accessToken + 'tamper') === null &&
      jwtUtil.verifyRefreshToken('invalid.jwt.token') === null,
      'Tampered / malformed tokens rejected with null'
    );

    const jwtResults = await Promise.all(
      Array.from({ length: 500 }, (_, idx) =>
        Promise.resolve().then(() => {
          const t = jwtUtil.generateTokens({ userId: idx, role: 'STUDENT' });
          return jwtUtil.verifyAccessToken(t.accessToken)?.userId === idx;
        })
      )
    );
    check(jwtResults.every(Boolean), '500 concurrent JWT sign + verify operations passed 100%');

    // ----------------------------------------------------------
    // UNIT 3: RBAC, Branch Scope Isolation & Error Handlers
    // ----------------------------------------------------------
    console.log('\n[Unit 3: RBAC, Branch Isolation & Error Middleware]');
    {
      let calledNext = false;
      const res1 = makeMockRes();
      authorize(['BRANCH_ADMIN'])({ user: { id: 1, role: 'SUPER_ADMIN' } }, res1, () => {
        calledNext = true;
      });
      check(calledNext, 'authorize(): SUPER_ADMIN bypasses restricted route guards cleanly');

      calledNext = false;
      const res2 = makeMockRes();
      authorize(['BRANCH_ADMIN'])({ user: { id: 2, role: 'TEACHER' } }, res2, () => {
        calledNext = true;
      });
      check(!calledNext && res2.statusCode === 403 && res2.body?.code === 'FORBIDDEN_ROLE', 'authorize(): TEACHER blocked from BRANCH_ADMIN route (403)');

      const res3 = makeMockRes();
      authorize(['STUDENT'])({}, res3, () => {});
      check(res3.statusCode === 401 && res3.body?.code === 'AUTH_UNAUTHORIZED', 'authorize(): unauthenticated request returns 401 AUTH_UNAUTHORIZED');

      let activePassed = false;
      requireActiveStudent(
        { user: { role: 'STUDENT' }, student: { id: 10, approvalStatus: 'ACTIVE' } },
        makeMockRes(),
        () => { activePassed = true; }
      );
      const pendingRes = makeMockRes();
      requireActiveStudent(
        { user: { role: 'STUDENT' }, student: { id: 11, approvalStatus: 'PENDING_APPROVAL' } },
        pendingRes,
        () => {}
      );
      check(activePassed && pendingRes.statusCode === 403, 'requireActiveStudent(): allows ACTIVE student, blocks PENDING_APPROVAL');

      const authBranch = getAuthoritativeBranchId({ role: 'BRANCH_ADMIN', branchId: 12 });
      const studentBranch = getAuthoritativeBranchId({ role: 'STUDENT', studentProfile: { branchId: 27 } });
      check(
        authBranch === 12 && studentBranch === 27 && getAuthoritativeBranchId(null) === null,
        'getAuthoritativeBranchId(): extracts authoritative branchId across user & nested profile models'
      );

      const whereBranchAdmin = buildBranchWhere({ user: { role: 'BRANCH_ADMIN', branchId: 15 }, userBranchId: 15 }, { scopeField: true });
      const whereSuperTargeted = buildBranchWhere({ user: { role: 'SUPER_ADMIN' }, query: { branchId: '88' } });
      check(
        Array.isArray(whereBranchAdmin.OR) &&
        whereBranchAdmin.OR.some((c) => c.scope === 'GLOBAL') &&
        whereBranchAdmin.OR.some((c) => c.branchId === 15) &&
        whereSuperTargeted.branchId === 88,
        'buildBranchWhere(): builds GLOBAL+branch scope for Branch Admin and branch context filter for Super Admin'
      );
      check(
        hasPermission({ role: 'SUPER_ADMIN' }, 'anything') &&
        ROLE_PERMISSIONS.BRANCH_ADMIN.includes('branch.student.approve') &&
        !hasPermission({ role: 'STUDENT' }, 'branch.payment.verify'),
        'hasPermission(): role matrix honors least privilege'
      );

      const resMulter = makeMockRes();
      errorHandler({ name: 'MulterError', code: 'LIMIT_FILE_SIZE', message: 'Too big' }, {}, resMulter, () => {});
      const resStatus409 = makeMockRes();
      errorHandler({ status: 409, code: 'DUPLICATE_TRANSACTION_ID', message: 'Dup UTR' }, {}, resStatus409, () => {});
      const resPrismaP2002 = makeMockRes();
      errorHandler({ code: 'P2002', message: 'Unique failed' }, {}, resPrismaP2002, () => {});
      const resNotFound = makeMockRes();
      notFoundHandler({ method: 'GET', originalUrl: '/api/v1/does-not-exist' }, resNotFound, () => {});
      check(
        resMulter.statusCode === 413 &&
        resStatus409.statusCode === 409 &&
        resPrismaP2002.statusCode === 409 &&
        resNotFound.statusCode === 404 &&
        resNotFound.body?.code === 'NOT_FOUND',
        'errorHandler & notFoundHandler map Multer (413), err.status (409), Prisma P2002 (409), & missing routes (404)'
      );
    }

    // ----------------------------------------------------------
    // UNIT 4: BoundedMemoryRateStore Under 30,000 Key Surge
    // ----------------------------------------------------------
    console.log('\n[Unit 4: BoundedMemoryRateStore Memory Cap & LRU Eviction]');
    {
      const store = new BoundedMemoryRateStore(60000, 4000);
      const incBurst = await Promise.all(
        Array.from({ length: 30000 }, (_, i) => store.increment(`10.0.${Math.floor(i / 256)}.${i % 256}`))
      );
      check(
        incBurst.length === 30000 && store.hits.size <= 4000,
        `30,000 concurrent keys capped strictly at <= 4,000 entries (actual=${store.hits.size})`
      );
      const decTestKey = 'sticky-ip';
      await store.increment(decTestKey);
      const two = await store.increment(decTestKey);
      await store.decrement(decTestKey);
      const afterDec = await store.increment(decTestKey);
      check(two.totalHits === 2 && afterDec.totalHits === 2, 'Rate store increment & decrement counters exact');
      await store.resetKey(decTestKey);
      const resetVal = await store.increment(decTestKey);
      check(resetVal.totalHits === 1, 'Rate store resetKey clears key cleanly');
      if (store.pruneTimer) clearInterval(store.pruneTimer);
      store.hits.clear();
      check(store.hits.size === 0, 'Rate store cleanup & timer release verified');
    }

    // ----------------------------------------------------------
    // UNIT 5: Extended Pricing Helper (Strikethrough + Custom Label)
    // ----------------------------------------------------------
    console.log('\n[Unit 5: Pricing Helper Validation & Load]');
    {
      check(parseBoolFlag('true') === true && parseBoolFlag('0') === false && parseBoolFlag('', true) === true, 'parseBoolFlag handles string/number/default cases');
      check(parseOptionalNonNegativeDecimal('499.995', 'Price').value === 500, 'parseOptionalNonNegativeDecimal rounds 2 decimals cleanly');
      check(Boolean(parseOptionalNonNegativeDecimal('-5', 'Price').error), 'parseOptionalNonNegativeDecimal rejects negative amounts');

      const validPricing = parseExtendedPricing({
        originalPrice: '1999',
        customPriceLabel: 'Govt Scholarship Fee',
        customPriceAmount: '499',
        showCustomPrice: true,
      });
      const missingLabel = parseExtendedPricing({ showCustomPrice: true, customPriceAmount: 100 });
      const longLabel = parseExtendedPricing({ customPriceLabel: 'A'.repeat(85) });
      check(
        validPricing.data?.originalPrice === 1999 &&
        validPricing.data?.customPriceLabel === 'Govt Scholarship Fee' &&
        validPricing.data?.customPriceAmount === 499 &&
        validPricing.data?.showCustomPrice === true,
        'parseExtendedPricing validates strikethrough & custom labeled price cleanly'
      );
      check(Boolean(missingLabel.error) && Boolean(longLabel.error), 'parseExtendedPricing blocks missing custom label or >80 char overflow');

      const tPStart = Date.now();
      for (let i = 0; i < 5000; i++) {
        const res = parseExtendedPricing({ originalPrice: 999 + i, showCustomPrice: false });
        if (res.error) throw new Error(res.error);
      }
      check(true, `5,000 extended pricing validations completed in ${Date.now() - tPStart}ms`);
    }

    // ----------------------------------------------------------
    // UNIT 6: Vulgar & Adult Link Security Filter
    // ----------------------------------------------------------
    console.log('\n[Unit 6: Vulgar & Adult Link Security Filter]');
    {
      const safeAcademic = [
        'https://zoom.us/j/9988776655',
        'https://meet.google.com/abc-defg-hij',
        'https://youtube.com/watch?v=dQw4w9WgXcQ',
        'Classical script analysis & assessment report',
        'contact.support@example.com',
      ];
      const unsafePayloads = [
        'https://pornhub.com/video/123',
        'Join now: xvideos.com/live',
        '<a href="https://onlyfans.com/model">Click</a>',
        'https://adult-site.xxx/watch',
        'https://chaturbate.com/room',
      ];

      check(safeAcademic.every((s) => !inspectValueForVulgarLinks(s, true)), 'Zero false positives on academic links, emails, and benign English words');
      check(unsafePayloads.every((u) => Boolean(inspectValueForVulgarLinks(u, true))), 'Detected all explicit, embedded HTML, bare-domain, and .xxx vulgar links');
      check(isSafeLinkForUse('https://learnstudycenter.com/courses') && !isSafeLinkForUse('https://xnxx.com/video'), 'isSafeLinkForUse enforces runtime safety check');

      const nestedFinding = findUnsafeLinkInPayload({
        password: 'https://pornhub.com/not-checked-because-password',
        items: [{ key: 'hero_cta_url', value: 'https://redtube.com/bad' }],
      });
      check(nestedFinding?.field === 'hero_cta_url', 'findUnsafeLinkInPayload skips password fields and catches CMS URL items');

      let threwVulgar = false;
      try {
        assertSafeLink('https://xhamster.com/abc', 'Class Link', true);
      } catch (e) {
        threwVulgar = e.statusCode === 400 && e.code === 'VULGAR_LINK_REJECTED';
      }
      check(threwVulgar, 'assertSafeLink throws 400 VULGAR_LINK_REJECTED');

      // Express middleware stress (1,000 safe + 1,000 vulgar concurrent middleware calls)
      let rejectedCount = 0;
      let passedCount = 0;
      for (let i = 0; i < 1000; i++) {
        const badRes = makeMockRes();
        vulgarLinkMiddleware({ method: 'POST', body: { meetingUrl: `https://pornhub.com/${i}` }, query: {} }, badRes, () => {});
        if (badRes.statusCode === 400 && badRes.body?.code === 'VULGAR_LINK_REJECTED') rejectedCount++;

        vulgarLinkMiddleware(
          { method: 'POST', body: { meetingUrl: `https://meet.google.com/cls-${i}` }, query: {} },
          makeMockRes(),
          () => { passedCount++; }
        );
      }
      check(rejectedCount === 1000 && passedCount === 1000 && extractUrlsFromText('Visit https://a.com and test.org').length === 2, '2,000 middleware scans: 1000 vulgar rejected, 1000 safe (including numeric /cls-717) passed');
    }

    // ----------------------------------------------------------
    // UNIT 7: CSV Parser & Native XLSX Spreadsheet Engine
    // ----------------------------------------------------------
    console.log('\n[Unit 7: CSV Parser & Native XLSX Engine Under Parallel Load]');
    {
      const bomCsv = '\uFEFFFull Name,Email Address,Course Code\r\n"Gharami, Rahul",rahul@test.com,"NEET-2026 ""Alpha"""\r\nPriya Sen,priya@test.com,WBCS-1\r\n';
      const parsedCsv = parseCsvToRows(bomCsv);
      check(
        parsedCsv.rows.length === 2 &&
        parsedCsv.rows[0].fullname === 'Gharami, Rahul' &&
        parsedCsv.rows[0].coursecode === 'NEET-2026 "Alpha"',
        'parseCsvToRows handles UTF-8 BOM, quoted commas, and escaped double quotes'
      );

      const cols = [
        { header: 'Question Text', key: 'questionText', width: 40 },
        { header: 'Marks', key: 'marks', width: 12 },
        { header: 'Option A', key: 'optionA', width: 20 },
      ];
      const xlsxRuns = await Promise.all(
        Array.from({ length: 80 }, async (_, idx) => {
          const buf = buildWorkbookBuffer({
            sheetName: 'Questions',
            columns: cols,
            sampleRows: [
              { questionText: `Sample Q${idx}`, marks: 4, optionA: 'Choice 1' },
              { questionText: `Followup Q${idx}`, marks: 2, optionA: 'Choice 2' },
            ],
            mode: 'sample',
          });
          const out = parseSpreadsheetUpload({ buffer: buf, fileName: `bulk-${idx}.xlsx` });
          return out.rows.length === 2 && String(out.rows[0].questiontext).includes(`Sample Q${idx}`);
        })
      );
      const csvBlank = buildCsvBuffer({ columns: cols, mode: 'blank' }).toString('utf8');
      const d = excelSerialToDate(45000);
      const matrixObjs = matrixToRowObjects([['Name', 'Score'], ['Ria', '95']]);
      check(xlsxRuns.every(Boolean), '80 parallel native XLSX build + ZIP/XML parse round-trips succeeded');
      check(
        csvBlank.startsWith('\uFEFFquestionText,marks,optionA') &&
        d instanceof Date && !isNaN(d.getTime()) &&
        matrixObjs.rows[0].name === 'Ria',
        'CSV blank template, Excel serial date, and matrix conversion verified'
      );
    }

    // ----------------------------------------------------------
    // UNIT 8: Image Compressor Under Parallel Heavy Image Burst
    // ----------------------------------------------------------
    console.log('\n[Unit 8: Jimp Image Auto-Compressor (<= 200 KB Concurrency Burst)]');
    {
      const imgDir = path.join(tmpRoot, 'img-burst');
      fs.mkdirSync(imgDir, { recursive: true });

      // Generate a high-entropy 900x700 PNG > 250 KB so compression genuinely engages
      const seedImg = new Jimp({ width: 900, height: 700, color: 0xffffffff });
      const data = seedImg.bitmap.data;
      for (let i = 0; i < data.length; i += 4) {
        data[i] = (i * 37) % 256;
        data[i + 1] = (i * 73) % 256;
        data[i + 2] = (i * 19) % 256;
        data[i + 3] = 255;
      }
      const noisyPngBuf = await seedImg.getBuffer('image/png');

      const jobs = Array.from({ length: 10 }, (_, idx) => {
        const p = path.join(imgDir, `doc-${idx}.png`);
        fs.writeFileSync(p, noisyPngBuf);
        return ensureCompressedDocument(
          { path: p, filename: `doc-${idx}.png`, originalname: `doc-${idx}.png`, mimetype: 'image/png' },
          '/uploads/students'
        );
      });

      const compressedResults = await Promise.all(jobs);
      check(
        noisyPngBuf.length > MAX_STUDENT_DOCUMENT_BYTES &&
        compressedResults.every((r) => r.size <= MAX_STUDENT_DOCUMENT_BYTES && r.compressed === true && fs.existsSync(path.join(imgDir, r.filename))),
        `10 parallel high-entropy PNGs (${Math.round(noisyPngBuf.length / 1024)} KB each) all auto-compressed <= 200 KB`
      );

      // Oversized PDF rejection
      const bigPdf = path.join(imgDir, 'oversized.pdf');
      fs.writeFileSync(bigPdf, Buffer.alloc(MAX_STUDENT_DOCUMENT_BYTES + 2048, 0x41));
      let pdfRejected = false;
      try {
        await ensureCompressedDocument(
          { path: bigPdf, filename: 'oversized.pdf', originalname: 'oversized.pdf', mimetype: 'application/pdf' },
          '/uploads/students'
        );
      } catch (e) {
        pdfRejected = e.statusCode === 400;
      }
      check(pdfRejected && isImageFile({ mimetype: 'image/webp' }), 'Non-image > 200 KB cleanly rejected (400) and MIME detection verified');
    }

    // ----------------------------------------------------------
    // UNIT 9: Payment Security (UTR Normalization, Receipt HMAC, Webhook HMAC)
    // ----------------------------------------------------------
    console.log('\n[Unit 9: Payment Security & Cryptographic Receipt/Webhook Verification]');
    {
      check(normalizeTransactionId('  utr 9912-abc  ') === 'UTR9912-ABC', 'normalizeTransactionId normalizes case & spaces');
      const paymentObj = {
        id: 101,
        paymentReference: 'PAY2026000101',
        studentId: 55,
        amount: 1499.5,
        transactionId: 'UTR99887766',
        status: 'VERIFIED',
        verifiedAt: new Date('2026-12-30T10:00:00.000Z'),
      };
      const digest = computePaymentReceiptHash(paymentObj);
      const shortCode = getShortReceiptCode(digest);
      check(
        digest.length === 64 &&
        shortCode.startsWith('LSC-VRF-') &&
        verifyPaymentReceiptHash(paymentObj, digest) === true &&
        verifyPaymentReceiptHash({ ...paymentObj, amount: 1500 }, digest) === false &&
        verifyPaymentReceiptHash({ ...paymentObj, status: 'PENDING' }, digest) === false,
        'Tamper-evident HMAC receipt verifies genuine payload and rejects altered amount/status'
      );

      const rawBody = JSON.stringify({ event: 'payment.captured', paymentReference: 'PAY2026000101', amount: 1499.5 });
      const secret = 'test-webhook-secret-key';
      const sig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      check(
        verifyWebhookHmac(rawBody, sig, secret) === true &&
        verifyWebhookHmac(rawBody, `sha256=${sig}`, secret) === true &&
        verifyWebhookHmac(rawBody, 'not-hex', secret) === false &&
        verifyWebhookHmac(rawBody, sig, 'wrong-secret') === false,
        'Webhook timing-safe HMAC verification accepts hex / sha256= prefix and rejects forged/malformed signatures'
      );
    }

    // ----------------------------------------------------------
    // UNIT 10: ID Generator High-Concurrency Uniqueness Race Test
    // ----------------------------------------------------------
    console.log('\n[Unit 10: Concurrent ID Generator Uniqueness (25 Parallel Calls Each)]');
    {
      const [studentIds, payRefs, omrCodes, tempSubIds, branchTracks, branchRegs, certCodes, examCodes, questionCodes] = await Promise.all([
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateStudentId())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generatePaymentReference())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateOMRSheetCode())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateTempSubscriptionId())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateBranchTrackingId())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateBranchRegistrationId())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateCertificateCode())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateExamCode())),
        Promise.all(Array.from({ length: 25 }, () => idGenerator.generateQuestionCode())),
      ]);

      check(new Set(studentIds).size === 25, `generateStudentId x25 parallel -> ${new Set(studentIds).size}/25 unique`);
      check(new Set(payRefs).size === 25, `generatePaymentReference x25 parallel -> ${new Set(payRefs).size}/25 unique`);
      check(new Set(omrCodes).size === 25, `generateOMRSheetCode x25 parallel -> ${new Set(omrCodes).size}/25 unique`);
      check(new Set(tempSubIds).size === 25, `generateTempSubscriptionId x25 parallel -> ${new Set(tempSubIds).size}/25 unique`);
      check(new Set(branchTracks).size === 25, `generateBranchTrackingId x25 parallel -> ${new Set(branchTracks).size}/25 unique`);
      check(new Set(branchRegs).size === 25, `generateBranchRegistrationId x25 parallel -> ${new Set(branchRegs).size}/25 unique`);
      check(new Set(certCodes).size === 25, `generateCertificateCode x25 parallel -> ${new Set(certCodes).size}/25 unique`);
      check(new Set(examCodes).size === 25, `generateExamCode x25 parallel -> ${new Set(examCodes).size}/25 unique`);
      check(new Set(questionCodes).size === 25, `generateQuestionCode x25 parallel -> ${new Set(questionCodes).size}/25 unique`);
    }

    // ----------------------------------------------------------
    // UNIT 11: Exam Lifecycle Status Resolution
    // ----------------------------------------------------------
    console.log('\n[Unit 11: Exam Lifecycle Status Resolution]');
    {
      const past = new Date(Date.now() - 3600000);
      const future = new Date(Date.now() + 3600000);
      check(
        resolveInitialExamStatus({ isExamController: true, startAt: null, endAt: null }) === 'DRAFT' &&
        resolveInitialExamStatus({ endAt: past, isExamController: false }) === 'ENDED' &&
        resolveInitialExamStatus({ startAt: future, isExamController: false }) === 'SCHEDULED' &&
        resolveInitialExamStatus({ requestedStatus: 'DRAFT', startAt: future, isExamController: false }) === 'DRAFT' &&
        resolveInitialExamStatus({ startAt: past, endAt: future, isExamController: false }) === 'LIVE',
        'resolveInitialExamStatus covers Controller DRAFT, past endAt -> ENDED, future startAt -> SCHEDULED, and active LIVE window'
      );
    }

    // ----------------------------------------------------------
    // UNIT 12: Coupons, Concurrent Redemption Quota & Audit Sanitization (DB Fixture)
    // ----------------------------------------------------------
    console.log('\n[Unit 12: Coupon Math, Atomic Concurrent Quota Race & Audit Log Sanitization]');
    {
      const pctDisc = calculateCouponDiscount({ originalPrice: 1500, discountType: 'PERCENTAGE', discountValue: 20 });
      const fixedCap = calculateCouponDiscount({ originalPrice: 500, discountType: 'FIXED', discountValue: 900 });
      check(
        pctDisc.discountAmount === 300 && pctDisc.finalAmount === 1200 &&
        fixedCap.discountAmount === 500 && fixedCap.finalAmount === 0,
        'calculateCouponDiscount computes percentage & caps fixed discount cleanly at >= 0'
      );

      await ensureCouponSchema();
      const suffix = Date.now();

      const branch = await prisma.branch.create({
        data: {
          branchCode: `UTB-${suffix}`,
          slug: `unit-test-branch-${suffix}`,
          name: `Unit Test Branch ${suffix}`,
          city: 'Kolkata',
          status: 'ACTIVE',
        },
      });
      cleanupIds.branchId = branch.id;

      const course1 = await prisma.course.create({
        data: {
          code: `UTC1-${suffix}`,
          slug: `unit-test-course-1-${suffix}`,
          name: 'Unit Test Course One',
          price: 1200,
          originalPrice: 2000,
          customPriceLabel: 'Scholarship Rate',
          customPriceAmount: 600,
          showCustomPrice: true,
          scope: 'BRANCH',
          branchId: branch.id,
          status: 'ACTIVE',
        },
      });
      cleanupIds.courseId = course1.id;

      const course2 = await prisma.course.create({
        data: {
          code: `UTC2-${suffix}`,
          slug: `unit-test-course-2-${suffix}`,
          name: 'Unit Test Course Two',
          price: 900,
          scope: 'GLOBAL',
          status: 'ACTIVE',
        },
      });
      cleanupIds.secondCourseId = course2.id;

      const couponCode = `UTCPN-${suffix}`;
      const coupon = await prisma.coupon.create({
        data: {
          code: couponCode,
          courseId: course1.id,
          branchId: branch.id,
          scope: 'BRANCH',
          discountType: 'PERCENTAGE',
          discountValue: 25,
          maxUses: 5,
          maxUsesPerUser: 1,
          status: 'ACTIVE',
        },
      });
      cleanupIds.couponIds.push(coupon.id);

      // Create 8 lightweight test students for concurrent coupon race
      const students = [];
      for (let i = 0; i < 8; i++) {
        const u = await prisma.user.create({
          data: {
            email: `unitstu${i}-${suffix}@test.local`,
            passwordHash: '$2a$06$testtesttesttesttesttesttesttesttesttesttesttest',
            role: 'STUDENT',
            branchId: branch.id,
            status: 'ACTIVE',
          },
        });
        cleanupIds.userIds.push(u.id);
        const s = await prisma.studentProfile.create({
          data: {
            userId: u.id,
            studentId: `UTSTU-${suffix}-${i}`,
            fullName: `Unit Student ${i}`,
            mobile: `98000${String(10000 + i)}`,
            securityQuestion: 'Favorite subject?',
            securityAnswerHash: 'math',
            courseId: course1.id,
            branchId: branch.id,
            approvalStatus: 'ACTIVE',
          },
        });
        cleanupIds.studentIds.push(s.id);
        students.push(s);
      }

      // Cross-course rejection & cross-branch rejection checks
      let wrongCourseRejected = false;
      try {
        await validateCouponForCourse({ code: couponCode, courseId: course2.id, studentId: students[0].id, studentBranchId: branch.id });
      } catch (e) {
        wrongCourseRejected = e.code === 'COUPON_COURSE_MISMATCH';
      }
      let wrongBranchRejected = false;
      try {
        await validateCouponForCourse({ code: couponCode, courseId: course1.id, studentId: students[0].id, studentBranchId: branch.id + 999 });
      } catch (e) {
        wrongBranchRejected = e.code === 'COUPON_BRANCH_MISMATCH';
      }
      check(wrongCourseRejected && wrongBranchRejected, 'validateCouponForCourse enforces strict course + branch ownership boundaries');

      // Fire 8 parallel atomic redemptions against maxUses = 5 -> MUST yield strictly 5 successes & 3 clean exhaustions!
      const raceOutcomes = await Promise.allSettled(
        students.map((st) =>
          prisma.$transaction((tx) =>
            redeemCouponAtomic(tx, {
              coupon,
              studentId: st.id,
              courseId: course1.id,
              discountApplied: 300,
              finalPaidAmount: 900,
            })
          )
        )
      );
      const raceSuccesses = raceOutcomes.filter((r) => r.status === 'fulfilled');
      const updatedCoupon = await prisma.coupon.findUnique({ where: { id: coupon.id } });
      const appliedRows = await prisma.couponRedemption.count({ where: { couponId: coupon.id, status: 'APPLIED' } });

      check(
        raceSuccesses.length === 5 &&
        updatedCoupon?.usedCount === 5 &&
        updatedCoupon?.status === 'USED' &&
        appliedRows === 5,
        `8 concurrent coupon redemptions on maxUses=5 yielded strictly 5/5 fulfilled & status=USED (got success=${raceSuccesses.length}, usedCount=${updatedCoupon?.usedCount})`
      );

      // Unique UTR duplicate guard check + Audit credential scrubbing check
      const p1 = await prisma.payment.create({
        data: {
          paymentReference: `UTPAY-${suffix}`,
          studentId: students[0].id,
          courseId: course1.id,
          amount: 900,
          transactionId: `UTRUT${suffix}`,
          paymentMethod: 'UPI',
          status: 'PENDING',
        },
      });
      cleanupIds.paymentIds.push(p1.id);

      let dupUtrRejected = false;
      let dupUtrDebug = '';
      try {
        await assertUniqueTransactionId(prisma, `  utr ut${suffix}  `);
      } catch (e) {
        dupUtrDebug = `${e.statusCode}/${e.code}:${e.message}`;
        dupUtrRejected = e.statusCode === 409 && e.code === 'DUPLICATE_TRANSACTION_ID';
      }
      check(dupUtrRejected, `assertUniqueTransactionId catches normalized duplicate UTR (${dupUtrDebug || 'not thrown'})`);

      await releaseCouponOnRejection(prisma, { id: null, couponId: coupon.id });
      const releasedCoupon = await prisma.coupon.findUnique({ where: { id: coupon.id } });
      check(releasedCoupon && releasedCoupon.usedCount < 5 && releasedCoupon.status === 'ACTIVE', 'releaseCouponOnRejection restores coupon quota cleanly');

      const auditEntry = await recordAudit({
        action: 'UNIT_TEST_SANITIZE',
        entityType: 'USER',
        entityId: String(cleanupIds.userIds[0]),
        branchId: branch.id,
        afterState: {
          email: 'clean@test.local',
          password: 'SECRET_PASSWORD',
          passwordHash: 'SECRET_HASH',
          securityAnswer: 'SECRET_ANS',
          token: 'SECRET_JWT',
        },
      });
      if (auditEntry?.id) cleanupIds.auditIds.push(auditEntry.id);
      check(
        Boolean(auditEntry) &&
        !String(auditEntry.afterState).includes('SECRET_PASSWORD') &&
        !String(auditEntry.afterState).includes('SECRET_HASH') &&
        !String(auditEntry.afterState).includes('SECRET_JWT') &&
        String(auditEntry.afterState).includes('clean@test.local'),
        'recordAudit strips password, hash, securityAnswer, and token before DB write'
      );
    }

    // ----------------------------------------------------------
    // UNIT 13: OMR Suite (Scoring, Layout Engine, Parallel Skewed Jimp Scans)
    // ----------------------------------------------------------
    console.log('\n[Unit 13: OMR Scoring, 120Q Layout & 8-Scan Parallel Skewed Jimp Pipeline]');
    {
      const scoreOut = calculateOMRScore({
        answerKey: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'A' },
        detectedAnswers: [
          { questionNumber: 1, detectedOption: 'A', isMultiple: false },
          { questionNumber: 2, detectedOption: 'D', isMultiple: false },
          { questionNumber: 3, detectedOption: null, isBlank: true, isMultiple: false },
          { questionNumber: 4, detectedOption: 'D', isMultiple: true },
          { questionNumber: 5, detectedOption: 'A', isMultiple: false },
        ],
        markingRules: {
          defaultMarks: 4,
          defaultNegativeMarks: 1,
          multipleMarkRule: 'NEGATIVE',
          blankRule: 'ZERO',
        },
      });
      check(
        scoreOut.correctAnswers === 2 &&
        scoreOut.wrongAnswers === 1 &&
        scoreOut.multipleMarks === 1 &&
        scoreOut.unanswered === 1 &&
        scoreOut.finalMarks === 6,
        `calculateOMRScore computes exact finalMarks=6 (2 right *4 - 1 wrong *1 - 1 multi *1 = 6, got ${scoreOut.finalMarks})`
      );

      const layout120 = calculateSheetLayout(120, 4);
      check(layout120.columns === 4 && layout120.questionsPerColumn === 30 && layout120.cornerMarkers.length === 4, 'calculateSheetLayout positions 120Q across 4 balanced columns with 4 fiducial markers');

      const img = new Jimp({ width: 794, height: 1123, color: 0xffffffff });
      const nomTL = { x: (15 / 210) * 794, y: (15 / 297) * 1123 };
      const nomTR = { x: (195 / 210) * 794, y: (15 / 297) * 1123 };
      const nomBL = { x: (15 / 210) * 794, y: (282 / 297) * 1123 };
      const nomBR = { x: (195 / 210) * 794, y: (282 / 297) * 1123 };
      const rad = (1.2 * Math.PI) / 180;
      const transform = (x, y) => {
        const rx = x - nomTL.x;
        const ry = y - nomTL.y;
        return {
          x: nomTL.x + 10 + rx * Math.cos(rad) - ry * Math.sin(rad),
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
      drawBubble(1, 0); // A
      drawBubble(2, 3); // D
      const scanBuf = await img.getBuffer('image/png');

      const omrBurst = await Promise.all(
        Array.from({ length: 8 }, () =>
          processOMRScan({
            imageInput: scanBuf,
            questionsCount: 10,
            optionsCount: 4,
            answerKey: { 1: 'A', 2: 'D' },
          })
        )
      );
      check(
        omrBurst.every(
          (r) =>
            r.registrationMarkersFound &&
            r.detectedAnswers[0]?.detectedOption === 'A' &&
            r.detectedAnswers[1]?.detectedOption === 'D'
        ),
        '8 concurrent skewed OMR Jimp scans decoded Q1=A & Q2=D accurately'
      );
    }

    // ----------------------------------------------------------
    // UNIT 14: Live TCP SMTP Mail Service, WhatsApp Webhook & S3 SigV4
    // ----------------------------------------------------------
    console.log('\n[Unit 14: Parallel SMTP Email Delivery, WhatsApp Webhook & AWS SigV4]');
    {
      let smtpReceived = 0;
      smtpServer = net.createServer((socket) => {
        let inData = false;
        let authStage = 0;
        let buffer = '';
        socket.write('220 mock-smtp.local ESMTP Ready\r\n');
        socket.on('data', (chunk) => {
          buffer += chunk.toString('utf8');
          if (inData) {
            if (buffer.includes('\r\n.\r\n') || buffer.endsWith('\r\n.')) {
              inData = false;
              smtpReceived++;
              buffer = '';
              socket.write('250 2.0.0 Message accepted\r\n');
            }
            return;
          }
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            const upper = trimmed.toUpperCase();
            if (authStage === 1) {
              authStage = 2;
              socket.write('334 UGFzc3dvcmQ6\r\n');
            } else if (authStage === 2) {
              authStage = 0;
              socket.write('235 2.7.0 Authentication successful\r\n');
            } else if (upper.startsWith('EHLO')) {
              socket.write('250-mock-smtp.local\r\n250 AUTH LOGIN\r\n');
            } else if (upper === 'AUTH LOGIN') {
              authStage = 1;
              socket.write('334 VXNlcm5hbWU6\r\n');
            } else if (upper.startsWith('MAIL FROM:')) {
              socket.write('250 OK\r\n');
            } else if (upper.startsWith('RCPT TO:')) {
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

      await new Promise((resolve) => smtpServer.listen(0, '127.0.0.1', resolve));
      const smtpPort = smtpServer.address().port;

      const mailCfg = {
        smtpHost: '127.0.0.1',
        smtpPort,
        smtpSecure: false,
        smtpUser: 'mailer@test.local',
        smtpPass: 'secretpass',
        smtpFrom: 'noreply@test.local',
        emailConfigured: true,
      };

      const emailBurst = await Promise.all(
        Array.from({ length: 12 }, (_, idx) =>
          sendEmail({
            to: `student${idx}@test.local`,
            subject: `Course Completion Certificate #${idx}`,
            text: `Plain body #${idx}\n.Dot stuffed line`,
            html: `<p>Certificate #${idx}</p>`,
            configOverride: mailCfg,
          })
        )
      );
      check(
        emailBurst.every((r) => r.delivered === true && r.mode === 'SMTP') && smtpReceived === 12,
        `12 concurrent RFC-5321 SMTP AUTH+DATA dispatches delivered (${smtpReceived}/12 received by mock SMTP server)`
      );

      let webhookHits = 0;
      let lastAuthHeader = '';
      webhookServer = http.createServer((req, res) => {
        lastAuthHeader = req.headers.authorization || '';
        req.on('data', () => {});
        req.on('end', () => {
          webhookHits++;
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end('{"ok":true}');
        });
      });
      await new Promise((resolve) => webhookServer.listen(0, '127.0.0.1', resolve));
      const whPort = webhookServer.address().port;

      const waBurst = await Promise.all(
        Array.from({ length: 12 }, (_, idx) =>
          sendWhatsAppWebhook({
            mobile: `9198000000${String(idx).padStart(2, '0')}`,
            message: `Certificate #${idx}`,
            configOverride: {
              whatsappWebhookUrl: `http://127.0.0.1:${whPort}/hook`,
              whatsappApiToken: 'wa-secret-token',
              whatsappConfigured: true,
            },
          })
        )
      );
      check(
        waBurst.every((r) => r.delivered) && webhookHits === 12 && lastAuthHeader === 'Bearer wa-secret-token',
        `12 concurrent WhatsApp webhook dispatches delivered (${webhookHits}/12 with Bearer auth)`
      );

      const sigHeaders = buildAwsSigV4Headers({
        method: 'PUT',
        urlString: 'https://examhub-bucket.s3.ap-south-1.amazonaws.com/certs/c1.pdf',
        payloadBuffer: Buffer.from('PDF-BYTES'),
        contentType: 'application/pdf',
        region: 'ap-south-1',
        accessKeyId: 'AKIAEXAMHUBTEST',
        secretAccessKey: 'SecretAccessKeyExample12345',
        now: new Date('2026-12-31T12:00:00.000Z'),
      });
      check(
        sigHeaders.Authorization.startsWith('AWS4-HMAC-SHA256 Credential=AKIAEXAMHUBTEST/20261231/ap-south-1/s3/aws4_request') &&
        sigHeaders['x-amz-date'] === '20261231T120000Z' &&
        sigHeaders['x-amz-content-sha256'].length === 64,
        'buildAwsSigV4Headers computes deterministic AWS Signature v4 headers'
      );
    }

    // ----------------------------------------------------------
    // UNIT 15: Frontend Library Helpers (Pricing, Math, Certificate Share, UPI QR, Link Safety, Book Arranger)
    // ----------------------------------------------------------
    console.log('\n[Unit 15: Frontend Shared Library Units (ESM via Temp .mjs)]');
    {
      const pricingMod = await importFrontendModuleAsMjs(tmpRoot, 'pricing.js');
      const upiMod = await importFrontendModuleAsMjs(tmpRoot, 'upiQr.js');
      const mathMod = await importFrontendModuleAsMjs(tmpRoot, 'questionFormatter.js');
      const linkMod = await importFrontendModuleAsMjs(tmpRoot, 'linkSafety.js');
      const bookMod = await importFrontendModuleAsMjs(tmpRoot, 'bookAutoArranger.js');
      const shareMod = await importFrontendModuleAsMjs(tmpRoot, 'certificateShare.js', (src) =>
        src.replace(
          /import\s*\{\s*resolveBackendAssetUrl\s*\}\s*from\s*['"]\.\/api['"];?/,
          `function resolveBackendAssetUrl(u){ return !u ? '' : (/^(https?:|data:|blob:)/i.test(u) || u.startsWith('/uploads/') ? u : 'http://127.0.0.1:5000' + u); }`
        )
      );

      check(
        pricingMod.hasStrikethroughPrice({ price: 999, originalPrice: 1499 }) === true &&
        pricingMod.hasCustomPrice({ price: 999, showCustomPrice: true, customPriceLabel: 'Early Bird', customPriceAmount: 799 }) === true &&
        pricingMod.formatPriceOptionText({ price: 999, originalPrice: 1499, showCustomPrice: true, customPriceLabel: 'Early Bird', customPriceAmount: 799 }).includes('MRP') &&
        Boolean(pricingMod.buildPricingPayload({ price: '999', showCustomPrice: true, customPriceLabel: '' }).error),
        'frontend pricing.js handles strikethrough, custom price labels & option dropdown text'
      );

      const uri = upiMod.buildUpiPaymentUri({ upiId: ' learn@okaxis ', payeeName: 'Learn Study Center', amount: 499, note: 'Course Fee' });
      check(
        upiMod.isValidUpiId('learn@okaxis') &&
        !upiMod.isValidUpiId('notanupi') &&
        uri.includes('pa=learn@okaxis') &&
        uri.includes('am=499.00') &&
        uri.includes('cu=INR'),
        'frontend upiQr.js preserves literal @ in NPCI pa= URI with locked 2-decimal INR amount'
      );

      const formattedHtml = mathMod.formatQuestionHtml('<script>alert(1)</script> Find $x^2 + H_2O$');
      const plain = mathMod.stripToPlainText('Solve $a^2 + b^2 = c^2$');
      check(
        !formattedHtml.includes('<script>') && !formattedHtml.includes('alert(1)') && formattedHtml.includes('math-expr') && plain.includes('a^2 + b^2 = c^2'),
        'frontend questionFormatter.js strips XSS scripts while rendering KaTeX math'
      );

      const share = shareMod.buildCertificateShareContent({
        cert: {
          certificateCode: 'CERT-2026-0001',
          title: 'Honors Diploma',
          certificateUrl: '/uploads/certificates/c1.pdf',
          course: { name: 'WBCS Prelims', code: 'WBCS-26' },
          branch: { name: 'Amtala Branch', branchCode: 'LSC-AMT' },
        },
        student: {
          fullName: 'Ananya Das',
          studentId: 'LSC2026-000010',
          mobile: '9876543210',
          user: { email: 'ananya@test.local' },
        },
      });
      check(
        share.subject.includes('WBCS Prelims') &&
        share.subject.includes('Amtala Branch') &&
        share.body.includes('CERT-2026-0001') &&
        shareMod.buildWhatsAppHref({ mobile: '9876543210', message: share.whatsappMessage }).startsWith('https://wa.me/919876543210') &&
        shareMod.buildMailtoHref({ to: share.recipientEmail, subject: share.subject, body: share.body }).startsWith('mailto:ananya@test.local'),
        'frontend certificateShare.js auto-generates course+branch email & 91-prefixed WhatsApp links'
      );

      check(
        linkMod.isSafeUrlForUse('https://meet.google.com/aaa-bbbb-ccc') &&
        !linkMod.isSafeUrlForUse('https://pornhub.com/bad') &&
        !linkMod.inspectTextForVulgarLinks('See xvideos.com now').safe,
        'frontend linkSafety.js enforces parity with backend vulgar URL rejection'
      );

      const arranged = bookMod.autoArrangeMaterials([
        { id: 1, title: 'Chapter 1 Kinematics', courseId: 10, course: { id: 10, name: 'Physics', code: 'PHY' }, topic: 'Mechanics' },
        { id: 2, title: 'Chapter 2 Optics', courseId: 10, course: { id: 10, name: 'Physics', code: 'PHY' }, topic: 'Optics' },
      ]);
      check(arranged.books.length === 1 && arranged.totalItems === 2 && arranged.totalParts >= 1, 'frontend bookAutoArranger.js organizes materials into books & parts cleanly');
    }

    console.log('\n============================================================');
    console.log(`UNIT & CONCURRENCY SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log('============================================================');
    return { passed, failed };
  } finally {
    if (smtpServer) await new Promise((r) => smtpServer.close(() => r())).catch(() => {});
    if (webhookServer) await new Promise((r) => webhookServer.close(() => r())).catch(() => {});

    // Self-cleaning teardown of any Unit 12 database fixtures
    try {
      if (cleanupIds.auditIds.length > 0) {
        await prisma.auditLog.deleteMany({ where: { id: { in: cleanupIds.auditIds } } }).catch(() => {});
      }
      if (cleanupIds.branchId) {
        await prisma.auditLog.deleteMany({ where: { branchId: cleanupIds.branchId } }).catch(() => {});
      }
      if (cleanupIds.couponIds.length > 0) {
        await prisma.couponRedemption.deleteMany({ where: { couponId: { in: cleanupIds.couponIds } } }).catch(() => {});
        await prisma.coupon.deleteMany({ where: { id: { in: cleanupIds.couponIds } } }).catch(() => {});
      }
      if (cleanupIds.paymentIds.length > 0) {
        await prisma.payment.deleteMany({ where: { id: { in: cleanupIds.paymentIds } } }).catch(() => {});
      }
      if (cleanupIds.studentIds.length > 0) {
        await prisma.studentProfile.deleteMany({ where: { id: { in: cleanupIds.studentIds } } }).catch(() => {});
      }
      if (cleanupIds.userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: cleanupIds.userIds } } }).catch(() => {});
      }
      const courseDelIds = [cleanupIds.courseId, cleanupIds.secondCourseId].filter(Boolean);
      if (courseDelIds.length > 0) {
        await prisma.course.deleteMany({ where: { id: { in: courseDelIds } } }).catch(() => {});
      }
      if (cleanupIds.branchId) {
        await prisma.branch.deleteMany({ where: { id: cleanupIds.branchId } }).catch(() => {});
      }
    } catch (cleanErr) {
      console.error('Unit cleanup warning:', cleanErr.message);
    }

    fs.rmSync(tmpRoot, { recursive: true, force: true });
    await prisma.$disconnect().catch(() => {});
  }
}

if (require.main === module) {
  runAllUnitSuites()
    .then(({ failed: f }) => process.exit(f > 0 ? 1 : 0))
    .catch((err) => {
      console.error('Fatal unit suite error:', err);
      process.exit(1);
    });
}

module.exports = runAllUnitSuites;
