// ============================================================
// LSC ExamHub - Test Super Admin Deletions & Time Options
// ============================================================

const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const prisma = require('../src/config/database');

const BASE_URL = 'http://localhost:5000/api/v1';

async function request(endpoint, options = {}) {
  const url = `${BASE_URL}${endpoint}`;
  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await response.json().catch(() => null);
  return { status: response.status, ok: response.ok, data };
}

async function runTests() {
  console.log('\n========================================================');
  console.log('STARTING SUPER ADMIN DELETION & TIME OPTION VERIFICATION');
  console.log('========================================================\n');

  try {
    // 1. Get or create Super Admin from DB and generate token
    console.log('[1] Retrieving Super Admin from database...');
    let superAdminUser = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN' },
    });

    if (!superAdminUser) {
      throw new Error('No SUPER_ADMIN found in database');
    }

    const { generateTokens } = require('../src/utils/jwt');
    const { accessToken: superAdminToken } = generateTokens({
      userId: superAdminUser.id,
      email: superAdminUser.email,
      role: superAdminUser.role,
    });

    console.log(`    Authenticated as Super Admin: ID=${superAdminUser.id}, Email=${superAdminUser.email}, Role=${superAdminUser.role}`);

    const saHeaders = { Authorization: `Bearer ${superAdminToken}` };

    // 2. Test Super Admin Self-Deletion Prevention
    console.log('\n[2] Testing Super Admin self-deletion prevention...');
    const selfDelRes = await request(`/users/${superAdminUser.id}`, {
      method: 'DELETE',
      headers: saHeaders,
    });

    if (selfDelRes.status === 400 && selfDelRes.data?.code === 'SELF_DELETION_FORBIDDEN') {
      console.log('    PASS: Self-deletion strictly blocked with code SELF_DELETION_FORBIDDEN.');
      console.log(`    Message: "${selfDelRes.data.message}"`);
    } else {
      console.error(`    FAIL: Expected 400 SELF_DELETION_FORBIDDEN, got: ${selfDelRes.status} - ${JSON.stringify(selfDelRes.data)}`);
      process.exit(1);
    }

    // 3. Create a temporary user to test immediate deletion
    console.log('\n[3] Creating temporary user for immediate deletion test...');
    const tempUserEmail = `temp_del_test_${Date.now()}@test.com`;
    const createTempRes = await request('/users', {
      method: 'POST',
      headers: saHeaders,
      body: {
        fullName: 'Temporary Delete Candidate',
        email: tempUserEmail,
        password: 'password123',
        role: 'TEACHER',
        mobile: '9876543210',
      },
    });

    if (!createTempRes.ok) {
      throw new Error(`Failed to create temp user: ${JSON.stringify(createTempRes.data)}`);
    }

    const tempUserId = createTempRes.data.data.id;
    console.log(`    Temporary user created: ID=${tempUserId}, Email=${tempUserEmail}`);

    // Delete temporary user with IMMEDIATE time option
    console.log('    Deleting temporary user with timeOption: IMMEDIATE...');
    const deleteUserRes = await request(`/users/${tempUserId}`, {
      method: 'DELETE',
      headers: saHeaders,
      body: {
        timeOption: 'IMMEDIATE',
        reason: 'Test immediate deletion',
      },
    });

    if (!deleteUserRes.ok) {
      throw new Error(`Failed to delete user: ${JSON.stringify(deleteUserRes.data)}`);
    }
    console.log(`    Response: ${deleteUserRes.data.message}`);

    // Verify user is gone from DB
    const checkUser = await prisma.user.findUnique({ where: { id: tempUserId } });
    if (!checkUser) {
      console.log('    PASS: User record completely purged from database.');
    } else {
      console.error('    FAIL: User record still exists in database!');
      process.exit(1);
    }

    // 4. Create another user to test scheduled deletion (e.g. IN_24_HOURS)
    console.log('\n[4] Creating user for scheduled deletion test (IN_24_HOURS)...');
    const schedUserEmail = `sched_del_test_${Date.now()}@test.com`;
    const createSchedRes = await request('/users', {
      method: 'POST',
      headers: saHeaders,
      body: {
        fullName: 'Scheduled Deletion Candidate',
        email: schedUserEmail,
        password: 'password123',
        role: 'TEACHER',
        mobile: '9876543211',
      },
    });

    const schedUserId = createSchedRes.data.data.id;
    console.log(`    User created: ID=${schedUserId}`);

    const scheduledDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    console.log(`    Scheduling deletion for ${scheduledDate} with timeOption: IN_24_HOURS...`);
    const schedDeleteRes = await request(`/users/${schedUserId}`, {
      method: 'DELETE',
      headers: saHeaders,
      body: {
        timeOption: 'IN_24_HOURS',
        scheduledAt: scheduledDate,
        reason: 'Automated 24-hour test retention',
      },
    });

    if (!schedDeleteRes.ok) {
      throw new Error(`Failed to schedule user deletion: ${JSON.stringify(schedDeleteRes.data)}`);
    }
    console.log(`    Response: ${schedDeleteRes.data.message}`);

    // Verify status is SUSPENDED
    const schedUserDB = await prisma.user.findUnique({ where: { id: schedUserId } });
    if (schedUserDB && schedUserDB.status === 'SUSPENDED') {
      console.log('    PASS: User account suspended pending scheduled deletion.');
    } else {
      console.error(`    FAIL: Expected SUSPENDED status, got: ${schedUserDB?.status}`);
      process.exit(1);
    }

    // Clean up scheduled user immediately
    await request(`/users/${schedUserId}`, {
      method: 'DELETE',
      headers: saHeaders,
      body: { timeOption: 'IMMEDIATE' },
    });
    console.log('    Cleaned up test scheduled user.');

    // 5. Test Exam Deletion by Super Admin
    console.log('\n[5] Testing Exam Deletion by Super Admin...');
    const testExamCode = `EX_DEL_${Date.now().toString().slice(-6)}`;
    const createExamRes = await request('/exams', {
      method: 'POST',
      headers: saHeaders,
      body: {
        title: 'Temporary Deletion Test Exam',
        examCode: testExamCode,
        durationMinutes: 60,
        totalMarks: 50,
        passMarks: 20,
        scope: 'GLOBAL',
      },
    });

    if (!createExamRes.ok) {
      throw new Error(`Failed to create test exam: ${JSON.stringify(createExamRes.data)}`);
    }
    const examId = createExamRes.data.data.id;
    console.log(`    Created test exam: ID=${examId}, Code=${testExamCode}`);

    // Test scheduled deletion of exam
    const examSchedDate = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    console.log(`    Scheduling exam deletion for ${examSchedDate} with timeOption: IN_1_HOUR...`);
    const schedExamRes = await request(`/exams/${examId}`, {
      method: 'DELETE',
      headers: saHeaders,
      body: {
        timeOption: 'IN_1_HOUR',
        scheduledAt: examSchedDate,
        reason: '1-Hour grace window exam deletion test',
      },
    });

    if (!schedExamRes.ok) {
      throw new Error(`Failed to schedule exam deletion: ${JSON.stringify(schedExamRes.data)}`);
    }
    console.log(`    Response: ${schedExamRes.data.message}`);

    const examSchedDB = await prisma.exam.findUnique({ where: { id: examId } });
    if (examSchedDB && examSchedDB.status === 'ARCHIVED') {
      console.log('    PASS: Exam status set to ARCHIVED pending scheduled execution.');
    } else {
      console.error(`    FAIL: Expected ARCHIVED status, got: ${examSchedDB?.status}`);
      process.exit(1);
    }

    // Now test immediate permanent deletion of exam
    console.log('    Permanently deleting exam with timeOption: IMMEDIATE...');
    const deleteExamRes = await request(`/exams/${examId}`, {
      method: 'DELETE',
      headers: saHeaders,
      body: {
        timeOption: 'IMMEDIATE',
        reason: 'Purge test exam',
      },
    });

    if (!deleteExamRes.ok) {
      throw new Error(`Failed to delete exam: ${JSON.stringify(deleteExamRes.data)}`);
    }
    console.log(`    Response: ${deleteExamRes.data.message}`);

    const checkExam = await prisma.exam.findUnique({ where: { id: examId } });
    if (!checkExam) {
      console.log('    PASS: Examination permanently purged from database.');
    } else {
      console.error('    FAIL: Examination record still exists in database!');
      process.exit(1);
    }

    console.log('\n========================================================');
    console.log('ALL SUPER ADMIN DELETION & TIME OPTION TESTS PASSED!');
    console.log('========================================================\n');
    process.exit(0);
  } catch (error) {
    console.error('Test execution error:', error.message || error);
    process.exit(1);
  }
}

runTests();
