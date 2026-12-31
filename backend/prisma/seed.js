// ============================================================
// LSC ExamHub - Database Seed Script
// Populates development accounts, courses, exams, questions, OMR
// ============================================================

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding LSC ExamHub database...');

  // 1. Clear existing records in proper dependency order
  await prisma.auditLog.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.oMRAnswer.deleteMany();
  await prisma.oMRScanUpload.deleteMany();
  await prisma.oMRSheet.deleteMany();
  await prisma.oMRTemplate.deleteMany();
  await prisma.retakeRequest.deleteMany();
  await prisma.result.deleteMany();
  await prisma.subjectiveEvaluation.deleteMany();
  await prisma.studentAnswer.deleteMany();
  await prisma.examEvent.deleteMany();
  await prisma.examAttempt.deleteMany();
  await prisma.examAssignment.deleteMany();
  await prisma.examQuestion.deleteMany();
  await prisma.examSecuritySetting.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.questionVersion.deleteMany();
  await prisma.questionOption.deleteMany();
  await prisma.question.deleteMany();
  await prisma.courseMaterial.deleteMany();
  await prisma.studentEnrollment.deleteMany();
  await prisma.batch.deleteMany();
  await prisma.courseModule.deleteMany();
  await prisma.chapter.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.course.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.subscription.deleteMany();
  await prisma.subscriptionPlan.deleteMany();
  await prisma.studentProfile.deleteMany();
  await prisma.teacherProfile.deleteMany();
  await prisma.adminProfile.deleteMany();
  await prisma.user.deleteMany();
  await prisma.systemSetting.deleteMany();

  console.log('🧹 Cleaned existing records.');

  // 2. Hash default passwords and answers
  const salt = await bcrypt.genSalt(10);
  const defaultAdminPass = await bcrypt.hash('Admin@2026', salt);
  const defaultSuperPass = await bcrypt.hash('SuperAdmin@2026', salt);
  const defaultControllerPass = await bcrypt.hash('Controller@2026', salt);
  const defaultTeacherPass = await bcrypt.hash('Teacher@2026', salt);
  const defaultStudentPass = await bcrypt.hash('Student@2026', salt);
  const defaultSecurityAnswerHash = await bcrypt.hash('kolkata', salt);

  // 3. Create Users
  // Super Admin
  const superAdminUser = await prisma.user.create({
    data: {
      email: 'superadmin@learnstudycenter.com',
      passwordHash: defaultSuperPass,
      role: 'SUPER_ADMIN',
      status: 'ACTIVE',
      adminProfile: {
        create: {
          fullName: 'Prof. S. K. Mukherjee',
          mobile: '+91 98300 11223',
          roleTitle: 'Chief Academic Director & Super Administrator',
        },
      },
    },
  });

  // Admin
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@learnstudycenter.com',
      passwordHash: defaultAdminPass,
      role: 'ADMIN',
      status: 'ACTIVE',
      adminProfile: {
        create: {
          fullName: 'Majarul Hock Gharami',
          mobile: '+91 98765 43210',
          roleTitle: 'Operations Administrator',
        },
      },
    },
  });

  // Exam Controller
  const controllerUser = await prisma.user.create({
    data: {
      email: 'controller@learnstudycenter.com',
      passwordHash: defaultControllerPass,
      role: 'EXAM_CONTROLLER',
      status: 'ACTIVE',
      adminProfile: {
        create: {
          fullName: 'Dr. Ananya Sen',
          mobile: '+91 98311 55667',
          roleTitle: 'Controller of Examinations',
        },
      },
    },
  });

  // Teacher
  const teacherUser = await prisma.user.create({
    data: {
      email: 'teacher@learnstudycenter.com',
      passwordHash: defaultTeacherPass,
      role: 'TEACHER',
      status: 'ACTIVE',
      teacherProfile: {
        create: {
          fullName: 'Prof. Rajesh Sharma',
          mobile: '+91 98322 77889',
          designation: 'Senior Faculty',
          department: 'Computer Science & Applications',
        },
      },
    },
  });

  // 4. Create Subscription Plans
  const basicPlan = await prisma.subscriptionPlan.create({
    data: {
      name: 'Basic Academic Plan',
      code: 'PLAN-BASIC',
      description: 'Access to standard study notes and practice assessments for 3 months.',
      price: 999.00,
      durationDays: 90,
      hasNotesAccess: true,
      maxExams: 20,
      features: 'Standard Notes, 20 Online Tests, Email Support',
      status: 'ACTIVE',
    },
  });

  const standardPlan = await prisma.subscriptionPlan.create({
    data: {
      name: 'Standard Pro Plan',
      code: 'PLAN-STANDARD',
      description: 'Full course access, unlimited online exams, performance analytics, and OMR for 6 months.',
      price: 1999.00,
      durationDays: 180,
      hasNotesAccess: true,
      maxExams: 100,
      features: 'All Video & PDF Notes, Unlimited Practice, Performance Charts, OMR Support',
      status: 'ACTIVE',
    },
  });

  const premiumPlan = await prisma.subscriptionPlan.create({
    data: {
      name: 'Premium Career Mastery',
      code: 'PLAN-PREMIUM',
      description: 'Complete 12-month access to all courses, certification mock tests, personalized evaluations.',
      price: 3499.00,
      durationDays: 365,
      hasNotesAccess: true,
      maxExams: 500,
      features: 'Complete 1-Year LMS Access, Priority Exam Retakes, Certification Mock Tests, Direct Teacher Mentorship',
      status: 'ACTIVE',
    },
  });

  // 5. Create Courses, Subjects, Chapters
  const course1 = await prisma.course.create({
    data: {
      code: 'CS-2026',
      name: 'Computer Applications & Modern Web Technologies',
      slug: 'computer-applications-modern-web-technologies',
      description: 'Comprehensive curriculum covering Computer Systems, Internet Architecture, Database Management, and Web Development.',
      duration: '6 Months',
      price: 1999.00,
      thumbnail: '/logo/logo.png',
      status: 'ACTIVE',
      createdBy: adminUser.id,
      modules: {
        create: [
          { title: 'Module 1: Foundations of Computing', sortOrder: 1 },
          { title: 'Module 2: Network Architectures', sortOrder: 2 },
          { title: 'Module 3: Web Engineering & Databases', sortOrder: 3 },
        ],
      },
    },
  });

  const batch1 = await prisma.batch.create({
    data: {
      courseId: course1.id,
      name: 'Morning Batch Alpha (2026)',
      code: 'BATCH-2026-A',
      startDate: new Date('2026-09-01'),
      endDate: new Date('2027-02-28'),
      schedule: 'Mon, Wed, Fri (10:00 AM - 12:00 PM)',
      instructor: 'Prof. Rajesh Sharma',
      status: 'ACTIVE',
    },
  });

  // Subjects
  const subject1 = await prisma.subject.create({
    data: {
      courseId: course1.id,
      name: 'Computer Fundamentals & Internet',
      code: 'CS-101',
      description: 'Understanding computer hardware, operating systems, and networking protocols.',
      sortOrder: 1,
      status: 'ACTIVE',
    },
  });

  const subject2 = await prisma.subject.create({
    data: {
      courseId: course1.id,
      name: 'Web Technologies & Frontend',
      code: 'CS-102',
      description: 'HTML5, CSS3, JavaScript and responsive web applications.',
      sortOrder: 2,
      status: 'ACTIVE',
    },
  });

  // Chapters
  const chapter1 = await prisma.chapter.create({
    data: {
      subjectId: subject1.id,
      title: 'Chapter 1: Internet Architecture & TCP/IP Protocols',
      description: 'Network topology, OSI layers, IP addressing and packet routing.',
      sortOrder: 1,
      status: 'ACTIVE',
    },
  });

  const chapter2 = await prisma.chapter.create({
    data: {
      subjectId: subject2.id,
      title: 'Chapter 2: HTML5 Semantic Elements & Web Standards',
      description: 'Modern markup structure, accessibility, audio/video, and forms.',
      sortOrder: 1,
      status: 'ACTIVE',
    },
  });

  // Study Materials
  await prisma.courseMaterial.createMany({
    data: [
      {
        courseId: course1.id,
        subjectId: subject1.id,
        chapterId: chapter1.id,
        title: 'Complete Notes on TCP/IP Protocol Suite & OSI 7-Layer Model',
        description: 'Comprehensive study material detailing physical to application layer protocols, packet headers, and routing mechanisms.',
        type: 'PDF',
        filePath: '/uploads/materials/tcp_ip_protocols_guide.pdf',
        fileSize: 2457600, // 2.4 MB
        mimeType: 'application/pdf',
        isDownloadable: true,
        status: 'ACTIVE',
        uploadedBy: teacherUser.id,
        publishedAt: new Date(),
      },
      {
        courseId: course1.id,
        subjectId: subject2.id,
        chapterId: chapter2.id,
        title: 'HTML5 Semantic Web Architecture & Form Validation Reference',
        description: 'Illustrated guide to semantic tags, screen-reader compatibility, and modern web form accessibility rules.',
        type: 'PDF',
        filePath: '/uploads/materials/html5_semantic_guide.pdf',
        fileSize: 1843200, // 1.8 MB
        mimeType: 'application/pdf',
        isDownloadable: true,
        status: 'ACTIVE',
        uploadedBy: teacherUser.id,
        publishedAt: new Date(),
      },
    ],
  });

  // 6. Create Student Accounts
  // Student 1: Approved & Active
  const student1User = await prisma.user.create({
    data: {
      email: 'rahul.das@example.com',
      passwordHash: defaultStudentPass,
      role: 'STUDENT',
      status: 'ACTIVE',
      studentProfile: {
        create: {
          studentId: 'LSC2026-000001',
          fullName: 'Rahul Das',
          mobile: '9876543210',
          dateOfBirth: new Date('2005-04-12'),
          gender: 'Male',
          address: '42 College Street, Kolkata, West Bengal 700073',
          approvalStatus: 'ACTIVE',
          approvedBy: adminUser.id,
          approvedAt: new Date(),
          courseId: course1.id,
          batchId: batch1.id,
          securityQuestion: 'What is your birth city?',
          securityAnswerHash: defaultSecurityAnswerHash,
        },
      },
    },
    include: {
      studentProfile: true,
    },
  });

  // Enroll Rahul
  await prisma.studentEnrollment.create({
    data: {
      studentId: student1User.studentProfile.id,
      courseId: course1.id,
      batchId: batch1.id,
      status: 'ACTIVE',
    },
  });

  // Create active subscription for Rahul
  const rahulPayment = await prisma.payment.create({
    data: {
      paymentReference: 'PAY-2026-00001',
      studentId: student1User.studentProfile.id,
      planId: standardPlan.id,
      amount: 1999.00,
      paymentMethod: 'UPI / Google Pay',
      transactionId: 'UPI-REF-998877665544',
      paymentDate: new Date('2026-09-01'),
      proofFile: '/uploads/payment-proofs/sample_upi_receipt.png',
      status: 'VERIFIED',
      verifiedBy: adminUser.id,
      verifiedAt: new Date('2026-09-02'),
      internalNotes: 'Verified against bank credit statement.',
    },
  });

  await prisma.subscription.create({
    data: {
      studentId: student1User.studentProfile.id,
      planId: standardPlan.id,
      startDate: new Date('2026-09-02'),
      endDate: new Date('2027-03-02'),
      status: 'ACTIVE',
      paymentId: rahulPayment.id,
      activatedBy: adminUser.id,
      activatedAt: new Date('2026-09-02'),
    },
  });

  // Student 2: Pending Approval
  const student2User = await prisma.user.create({
    data: {
      email: 'priya.sharma@example.com',
      passwordHash: defaultStudentPass,
      role: 'STUDENT',
      status: 'PENDING',
      studentProfile: {
        create: {
          studentId: 'LSC2026-000002',
          fullName: 'Priya Sharma',
          mobile: '9812345678',
          dateOfBirth: new Date('2006-08-20'),
          gender: 'Female',
          address: '15 Park Street, Kolkata, West Bengal',
          approvalStatus: 'PENDING',
          courseId: course1.id,
          batchId: batch1.id,
          securityQuestion: 'What was the name of your first school?',
          securityAnswerHash: defaultSecurityAnswerHash,
        },
      },
    },
    include: {
      studentProfile: true,
    },
  });

  // Student 3: Amit Verma (Pending Payment)
  const student3User = await prisma.user.create({
    data: {
      email: 'amit.verma@example.com',
      passwordHash: defaultStudentPass,
      role: 'STUDENT',
      status: 'ACTIVE',
      studentProfile: {
        create: {
          studentId: 'LSC2026-000003',
          fullName: 'Amit Verma',
          mobile: '9845612378',
          dateOfBirth: new Date('2004-11-15'),
          gender: 'Male',
          address: '88 Salt Lake Sector V, Kolkata',
          approvalStatus: 'ACTIVE',
          approvedBy: adminUser.id,
          approvedAt: new Date(),
          courseId: course1.id,
          batchId: batch1.id,
          securityQuestion: 'What is your favorite subject?',
          securityAnswerHash: defaultSecurityAnswerHash,
        },
      },
    },
    include: {
      studentProfile: true,
    },
  });

  // Amit submitted a pending payment
  await prisma.payment.create({
    data: {
      paymentReference: 'PAY-2026-00002',
      studentId: student3User.studentProfile.id,
      planId: basicPlan.id,
      amount: 999.00,
      paymentMethod: 'Bank Transfer (IMPS)',
      transactionId: 'IMPS-2026091801',
      paymentDate: new Date(),
      proofFile: '/uploads/payment-proofs/bank_challan.png',
      status: 'PENDING',
    },
  });

  // 7. Create Question Bank
  const q1 = await prisma.question.create({
    data: {
      questionCode: 'Q-CS-001',
      subjectId: subject1.id,
      chapterId: chapter1.id,
      questionType: 'MCQ_SINGLE',
      questionText: 'What does HTML stand for in modern web technology?',
      marks: 1.00,
      negativeMarks: 0.25,
      difficulty: 'EASY',
      explanation: 'HTML stands for HyperText Markup Language, the standard markup language for documents designed to be displayed in a web browser.',
      status: 'ACTIVE',
      createdBy: teacherUser.id,
      options: {
        create: [
          { optionKey: 'A', optionText: 'HyperText Markup Language', isCorrect: true, sortOrder: 1 },
          { optionKey: 'B', optionText: 'High Text Machine Language', isCorrect: false, sortOrder: 2 },
          { optionKey: 'C', optionText: 'Hyperlink Text Management Language', isCorrect: false, sortOrder: 3 },
          { optionKey: 'D', optionText: 'Home Tool Markup Language', isCorrect: false, sortOrder: 4 },
        ],
      },
    },
  });

  const q2 = await prisma.question.create({
    data: {
      questionCode: 'Q-CS-002',
      subjectId: subject1.id,
      chapterId: chapter1.id,
      questionType: 'MCQ_SINGLE',
      questionText: 'Which layer of the OSI model is responsible for packet routing between different networks?',
      marks: 1.00,
      negativeMarks: 0.25,
      difficulty: 'MEDIUM',
      explanation: 'The Network Layer (Layer 3) handles packet addressing, routing, and traffic control across networks.',
      status: 'ACTIVE',
      createdBy: teacherUser.id,
      options: {
        create: [
          { optionKey: 'A', optionText: 'Data Link Layer (Layer 2)', isCorrect: false, sortOrder: 1 },
          { optionKey: 'B', optionText: 'Network Layer (Layer 3)', isCorrect: true, sortOrder: 2 },
          { optionKey: 'C', optionText: 'Transport Layer (Layer 4)', isCorrect: false, sortOrder: 3 },
          { optionKey: 'D', optionText: 'Session Layer (Layer 5)', isCorrect: false, sortOrder: 4 },
        ],
      },
    },
  });

  const q3 = await prisma.question.create({
    data: {
      questionCode: 'Q-CS-003',
      subjectId: subject2.id,
      chapterId: chapter2.id,
      questionType: 'MCQ_SINGLE',
      questionText: 'In JavaScript ES6+, which keyword creates a block-scoped variable that cannot be reassigned?',
      marks: 1.00,
      negativeMarks: 0.25,
      difficulty: 'EASY',
      explanation: 'const creates a block-scoped immutable binding that cannot be reassigned after declaration.',
      status: 'ACTIVE',
      createdBy: teacherUser.id,
      options: {
        create: [
          { optionKey: 'A', optionText: 'var', isCorrect: false, sortOrder: 1 },
          { optionKey: 'B', optionText: 'let', isCorrect: false, sortOrder: 2 },
          { optionKey: 'C', optionText: 'const', isCorrect: true, sortOrder: 3 },
          { optionKey: 'D', optionText: 'static', isCorrect: false, sortOrder: 4 },
        ],
      },
    },
  });

  const q4 = await prisma.question.create({
    data: {
      questionCode: 'Q-CS-004',
      subjectId: subject1.id,
      chapterId: chapter1.id,
      questionType: 'TRUE_FALSE',
      questionText: 'HTTP/2 supports multiplexing multiple requests over a single TCP connection.',
      marks: 1.00,
      negativeMarks: 0.25,
      difficulty: 'MEDIUM',
      explanation: 'True. HTTP/2 introduces binary framing and multiplexing to avoid head-of-line blocking.',
      status: 'ACTIVE',
      createdBy: teacherUser.id,
      options: {
        create: [
          { optionKey: 'A', optionText: 'True', isCorrect: true, sortOrder: 1 },
          { optionKey: 'B', optionText: 'False', isCorrect: false, sortOrder: 2 },
        ],
      },
    },
  });

  const q5 = await prisma.question.create({
    data: {
      questionCode: 'Q-CS-005',
      subjectId: subject1.id,
      chapterId: chapter1.id,
      questionType: 'SHORT_ANSWER',
      questionText: 'Explain the fundamental difference between TCP and UDP transmission protocols.',
      marks: 5.00,
      negativeMarks: 0.00,
      difficulty: 'MEDIUM',
      explanation: 'TCP is connection-oriented, reliable with error checking and retransmission; UDP is connectionless, fast and lightweight without guaranteed delivery.',
      status: 'ACTIVE',
      createdBy: teacherUser.id,
    },
  });

  // 8. Create Live Examination
  const liveExam = await prisma.exam.create({
    data: {
      examCode: 'EXAM-2026-CS101',
      title: 'Computer Applications & Web Fundamentals Midterm Assessment',
      description: 'Authoritative evaluation testing basic computing, networking architecture, and HTML/CSS standards.',
      instructions: '1. Maintain fullscreen at all times.\n2. Do not switch tabs or minimize the window.\n3. Leaving the exam window records a security violation.\n4. Answers are autosaved continuously.\n5. Exam automatically submits when the server timer expires.',
      courseId: course1.id,
      subjectId: subject1.id,
      durationMinutes: 45,
      totalMarks: 9.00,
      passMarks: 4.00,
      negativeMarking: true,
      questionRandomization: true,
      optionRandomization: true,
      allowedAttempts: 1,
      startAt: new Date('2026-09-01T00:00:00Z'),
      endAt: new Date('2027-12-31T23:59:59Z'),
      status: 'LIVE',
      createdBy: controllerUser.id,
      securitySetting: {
        create: {
          fullscreenRequired: true,
          tabSwitchDetection: true,
          windowBlurDetection: true,
          copyDisabled: true,
          pasteDisabled: true,
          contextMenuDisabled: true,
          maxViolations: 3,
          autoSubmitOnViolation: true,
        },
      },
      examQuestions: {
        create: [
          { questionId: q1.id, questionNumber: 1, marks: 1.00, negativeMarks: 0.25, sortOrder: 1 },
          { questionId: q2.id, questionNumber: 2, marks: 1.00, negativeMarks: 0.25, sortOrder: 2 },
          { questionId: q3.id, questionNumber: 3, marks: 1.00, negativeMarks: 0.25, sortOrder: 3 },
          { questionId: q4.id, questionNumber: 4, marks: 1.00, negativeMarks: 0.25, sortOrder: 4 },
          { questionId: q5.id, questionNumber: 5, marks: 5.00, negativeMarks: 0.00, sortOrder: 5 },
        ],
      },
    },
  });

  // Assign live exam to Rahul Das
  await prisma.examAssignment.create({
    data: {
      examId: liveExam.id,
      studentId: student1User.studentProfile.id,
      batchId: batch1.id,
      status: 'ASSIGNED',
    },
  });

  // 9. Create OMR Template
  const omrTemplate = await prisma.oMRTemplate.create({
    data: {
      name: 'LSC Standard 50-Question 4-Option Sheet',
      pageSize: 'A4',
      questionsCount: 50,
      optionsCount: 4,
      studentIdEnabled: true,
      studentNameEnabled: true,
      batchEnabled: true,
      dateEnabled: true,
      examId: liveExam.id,
      createdBy: controllerUser.id,
      layoutConfig: JSON.stringify({
        headerHeightMm: 45,
        columns: 2,
        questionsPerColumn: 25,
        bubbleRadiusMm: 2.2,
        bubbleSpacingMm: 5.5,
      }),
    },
  });

  await prisma.oMRSheet.create({
    data: {
      templateId: omrTemplate.id,
      examId: liveExam.id,
      sheetCode: 'OMR-2026-CS101-001',
    },
  });

  // 10. System Settings & Initial Audit Log
  await prisma.systemSetting.createMany({
    data: [
      { key: 'ORG_NAME', value: 'Learn Study Center', category: 'BRANDING', isPublic: true },
      { key: 'ORG_TAGLINE', value: 'Your education is an investment in yourself and your future', category: 'BRANDING', isPublic: true },
      { key: 'STUDENT_ID_PREFIX', value: 'LSC', category: 'GENERAL', isPublic: true },
      { key: 'DEFAULT_EXAM_VIOLATION_LIMIT', value: '3', category: 'SECURITY', isPublic: false },
      { key: 'SUPPORT_EMAIL', value: 'support@learnstudycenter.com', category: 'GENERAL', isPublic: true },
      { key: 'PAYMENT_UPI_ID', value: 'learnstudycenter@icici', category: 'PAYMENT', isPublic: true },
      { key: 'PAYMENT_BANK_DETAILS', value: 'Bank: HDFC Bank\nAccount: 50200012345678\nIFSC: HDFC0001234\nBranch: Kolkata', category: 'PAYMENT', isPublic: true },
    ],
  });

  await prisma.auditLog.create({
    data: {
      actorName: 'System Bootstrap',
      actorRole: 'SUPER_ADMIN',
      action: 'SYSTEM_INITIALIZED',
      entityType: 'SYSTEM',
      entityId: 'ROOT',
      afterState: JSON.stringify({ message: 'LSC ExamHub database successfully initialized and seeded.' }),
    },
  });

  console.log('✅ Seeding completed successfully!');
  console.log('\nDefault Development Credentials:');
  console.log('----------------------------------------------------');
  console.log('SUPER_ADMIN: superadmin@learnstudycenter.com / SuperAdmin@2026');
  console.log('ADMIN:       admin@learnstudycenter.com      / Admin@2026');
  console.log('CONTROLLER:  controller@learnstudycenter.com / Controller@2026');
  console.log('TEACHER:     teacher@learnstudycenter.com    / Teacher@2026');
  console.log('STUDENT:     rahul.das@example.com           / Student@2026 (ID: LSC2026-000001)');
  console.log('PENDING STU: priya.sharma@example.com        / Student@2026 (ID: LSC2026-000002)');
  console.log('----------------------------------------------------\n');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
