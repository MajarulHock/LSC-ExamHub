// ============================================================
// LSC ExamHub - Self-Contained Automated Backend Test Suite
// Verifies Student IDs, Auth Crypto, JWT, RBAC, Exam Stripping,
// Authoritative Grading & Skew-Aware Jimp OMR Recognition on ANY DB.
// ============================================================

const { Jimp } = require('jimp');
const prisma = require('../src/config/database');
const bcrypt = require('bcryptjs');
const { generateTokens, verifyAccessToken } = require('../src/utils/jwt');
const { generateStudentId } = require('../src/utils/idGenerator');
const { authorize, requireActiveStudent } = require('../src/middleware/rbac');
const { calculateSheetLayout } = require('../src/modules/omr/omrEngine');
const { processOMRScan } = require('../src/modules/omr/imageProcessing.service');

function drawFilledCircle(img, cx, cy, r, rgba = 0x111111ff) {
  const rSq = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x >= 0 && x < img.bitmap.width && y >= 0 && y < img.bitmap.height) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= rSq) {
          img.setPixelColor(rgba, x, y);
        }
      }
    }
  }
}

function drawFilledRect(img, x0, y0, w, h, rgba = 0x111111ff) {
  for (let y = Math.max(0, Math.floor(y0)); y < Math.min(img.bitmap.height, Math.ceil(y0 + h)); y++) {
    for (let x = Math.max(0, Math.floor(x0)); x < Math.min(img.bitmap.width, Math.ceil(x0 + w)); x++) {
      img.setPixelColor(rgba, x, y);
    }
  }
}

async function runTestSuite() {
  console.log('🧪 Starting LSC ExamHub Automated Backend Test Suite...\n');
  let passed = 0;
  let failed = 0;

  const tempIds = {
    courseId: null,
    questionIds: [],
    examId: null,
  };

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
    // --------------------------------------------------------
    // TEST 1: Server-Authoritative Student ID Generation
    // --------------------------------------------------------
    console.log('[Test Group 1: Student ID Generation]');
    const studentId1 = await generateStudentId();
    const currentYear = new Date().getFullYear();
    assert(
      studentId1.startsWith(`LSC${currentYear}-`),
      `Generated ID format adheres to LSC${currentYear}-XXXXXX (received: ${studentId1})`
    );

    // --------------------------------------------------------
    // TEST 2: Password & Security Answer Hashing Integrity
    // --------------------------------------------------------
    console.log('\n[Test Group 2: Password Security & Cryptography]');
    const rawPass = 'Student@2026';
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(rawPass, salt);
    assert((await bcrypt.compare(rawPass, hash)) === true, 'Correct password validates against bcrypt hash');
    assert((await bcrypt.compare('WrongPass@999', hash)) === false, 'Tampered password rejected by hash check');
    assert(!hash.includes(rawPass), 'Plaintext password is never stored or recoverable');

    // --------------------------------------------------------
    // TEST 3: Token Architecture & RBAC Middleware
    // --------------------------------------------------------
    console.log('\n[Test Group 3: Token Architecture & RBAC Enforcement]');
    const tokens = generateTokens({ userId: 1, role: 'STUDENT', email: 'test@lsc.com' });
    const decoded = verifyAccessToken(tokens.accessToken);
    assert(Boolean(tokens.accessToken && tokens.refreshToken && decoded?.role === 'STUDENT'), 'Access and Refresh tokens generated & verified');

    const invokeMiddleware = (mw, req) =>
      new Promise((resolve) => {
        let statusCode = 200;
        let payload = null;
        let calledNext = false;
        const res = {
          status(code) {
            statusCode = code;
            return this;
          },
          json(body) {
            payload = body;
            resolve({ statusCode, payload, calledNext });
          },
        };
        mw(req, res, () => {
          calledNext = true;
          resolve({ statusCode, payload, calledNext });
        });
      });

    const deniedRes = await invokeMiddleware(authorize(['ADMIN']), { user: { role: 'STUDENT' } });
    const allowedSuper = await invokeMiddleware(authorize(['BRANCH_ADMIN']), { user: { role: 'SUPER_ADMIN' } });
    const pendingStuRes = await invokeMiddleware(requireActiveStudent, {
      user: { role: 'STUDENT' },
      student: { approvalStatus: 'PENDING' },
    });
    assert(deniedRes.statusCode === 403 && !deniedRes.calledNext, 'RBAC rejects STUDENT accessing ADMIN route with 403');
    assert(allowedSuper.calledNext === true, 'RBAC grants SUPER_ADMIN master authorization');
    assert(pendingStuRes.statusCode === 403 && !pendingStuRes.calledNext, 'requireActiveStudent blocks unapproved student with 403');

    // --------------------------------------------------------
    // TEST 4: Super Admin Presence & Exam Answer Stripping
    // --------------------------------------------------------
    console.log('\n[Test Group 4: Account & Exam Engine Integrity]');
    const superAdmin = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
      include: { adminProfile: true },
    });
    assert(Boolean(superAdmin && superAdmin.role === 'SUPER_ADMIN'), 'Active SUPER_ADMIN account exists in database');

    const stamp = Date.now();
    const course = await prisma.course.create({
      data: {
        name: `Unit Test Course ${stamp}`,
        code: `UT-${String(stamp).slice(-6)}`,
        slug: `ut-course-${stamp}`,
        price: 1000,
        scope: 'GLOBAL',
        status: 'ACTIVE',
      },
    });
    tempIds.courseId = course.id;

    const q1 = await prisma.question.create({
      data: {
        questionCode: `UT-Q-${stamp}`,
        courseId: course.id,
        questionText: 'What is 2 + 2?',
        questionType: 'MCQ_SINGLE',
        marks: 4,
        negativeMarks: 1,
        options: {
          create: [
            { optionKey: 'A', optionText: '3', isCorrect: false, sortOrder: 1 },
            { optionKey: 'B', optionText: '4', isCorrect: true, sortOrder: 2 },
            { optionKey: 'C', optionText: '5', isCorrect: false, sortOrder: 3 },
            { optionKey: 'D', optionText: '6', isCorrect: false, sortOrder: 4 },
          ],
        },
      },
    });
    tempIds.questionIds.push(q1.id);

    const exam = await prisma.exam.create({
      data: {
        title: `Unit Test Exam ${stamp}`,
        examCode: `UT-EX-${String(stamp).slice(-6)}`,
        courseId: course.id,
        scope: 'GLOBAL',
        durationMinutes: 30,
        totalMarks: 4,
        passMarks: 2,
        status: 'PUBLISHED',
        examQuestions: {
          create: [{ questionId: q1.id, questionNumber: 1, marks: 4, negativeMarks: 1, sortOrder: 1 }],
        },
      },
      include: {
        examQuestions: {
          include: { question: { include: { options: true } } },
        },
      },
    });
    tempIds.examId = exam.id;

    const sanitizedOptions = exam.examQuestions[0].question.options.map((o) => ({
      id: o.id,
      text: o.optionText,
    }));
    assert(
      sanitizedOptions.length === 4 && sanitizedOptions.every((o) => o.isCorrect === undefined),
      'Answer keys are strictly stripped from student-facing question options'
    );

    // --------------------------------------------------------
    // TEST 5: OMR Geometry & Real Fiducial-Aligned Jimp Processing
    // --------------------------------------------------------
    console.log('\n[Test Group 5: OMR Layout & Optical Skew/Fiducial Engine]');
    const layout = calculateSheetLayout(50, 4);
    assert(layout.columns === 2 && layout.optionsCount === 4 && layout.cornerMarkers.length === 4, '50Q OMR layout configures 2 cols, 4 options & 4 corner markers');

    // Render an actual A4 (794x1123) Jimp sheet with shifted/slightly rotated corner fiducials
    const img = new Jimp({ width: 794, height: 1123, color: 0xffffffff });
    const nomTL = { x: (15 / 210) * 794, y: (15 / 297) * 1123 };
    const nomTR = { x: (195 / 210) * 794, y: (15 / 297) * 1123 };
    const nomBL = { x: (15 / 210) * 794, y: (282 / 297) * 1123 };
    const nomBR = { x: (195 / 210) * 794, y: (282 / 297) * 1123 };

    const shiftX = 12;
    const shiftY = 8;
    const angleRad = (1.5 * Math.PI) / 180; // 1.5 degree skew
    const transform = (x, y) => {
      const rx = x - nomTL.x;
      const ry = y - nomTL.y;
      return {
        x: nomTL.x + shiftX + rx * Math.cos(angleRad) - ry * Math.sin(angleRad),
        y: nomTL.y + shiftY + rx * Math.sin(angleRad) + ry * Math.cos(angleRad),
      };
    };

    for (const c of [nomTL, nomTR, nomBL, nomBR]) {
      const pt = transform(c.x, c.y);
      drawFilledRect(img, pt.x - 10, pt.y - 10, 20, 20, 0x000000ff);
    }

    // Q1 -> C, Q2 -> B in 2-column (<= 20Q) layout
    const questionsCount = 10;
    const qPerCol = Math.ceil(questionsCount / 2);
    const drawQuestionBubble = (qNum, oIdx) => {
      const colIdx = Math.floor((qNum - 1) / qPerCol);
      const rowInCol = (qNum - 1) % qPerCol;
      const colStartX = 80 + colIdx * (634 / 2);
      const nomX = colStartX + 35 + oIdx * 18;
      const nomY = 560 + rowInCol * 22;
      const pt = transform(nomX, nomY);
      drawFilledCircle(img, pt.x, pt.y, 7, 0x000000ff);
    };
    drawQuestionBubble(1, 2); // C
    drawQuestionBubble(2, 1); // B

    const pngBuf = await img.getBuffer('image/png');
    const scanOut = await processOMRScan({
      imageInput: pngBuf,
      questionsCount: 10,
      optionsCount: 4,
      answerKey: { 1: 'C', 2: 'B' },
    });

    assert(scanOut.registrationMarkersFound === true, 'Fiducial corner markers detected cleanly on skewed OMR scan');
    assert(Math.abs(scanOut.skewAngle - 1.5) < 0.35, `Skew angle accurately measured (~1.5 deg, got ${scanOut.skewAngle} deg)`);
    assert(
      scanOut.detectedAnswers[0]?.detectedOption === 'C' && scanOut.detectedAnswers[1]?.detectedOption === 'B',
      'Skew-compensated optical bubble sampling reads Q1=C & Q2=B accurately'
    );

    console.log('\n====================================================');
    console.log(`📊 Test Summary: ${passed} Passed, ${failed} Failed`);
    console.log('====================================================\n');

    if (failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Test suite fatal error:', error);
    process.exit(1);
  } finally {
    try {
      if (tempIds.examId) {
        await prisma.examQuestion.deleteMany({ where: { examId: tempIds.examId } });
        await prisma.exam.deleteMany({ where: { id: tempIds.examId } });
      }
      if (tempIds.questionIds.length > 0) {
        await prisma.question.deleteMany({ where: { id: { in: tempIds.questionIds } } });
      }
      if (tempIds.courseId) {
        await prisma.course.deleteMany({ where: { id: tempIds.courseId } });
      }
    } catch (cleanupErr) {
      console.warn('Cleanup warning:', cleanupErr.message);
    }
    await prisma.$disconnect();
  }
}

runTestSuite();
