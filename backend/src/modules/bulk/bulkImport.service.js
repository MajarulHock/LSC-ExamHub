// ============================================================
// LSC ExamHub - Unified Multi-Section Bulk Import & Template Service
// Covers all 15 admin/faculty modules with Excel (.xlsx) & CSV support,
// Blank/Sample template definitions, pre-upload preview & row counters.
// ============================================================

const bcrypt = require('bcryptjs');
const prisma = require('../../config/database');
const { recordAudit } = require('../../services/auditService');
const {
  parseSpreadsheetUpload,
  buildWorkbookBuffer,
  buildCsvBuffer,
  excelSerialToDate,
} = require('../../utils/spreadsheetEngine');
const {
  generateStudentId,
  generateBranchRegistrationId,
  generateExamCode,
  generateQuestionCode,
} = require('../../utils/idGenerator');
const { analyzeLinkSafety, inspectValueForVulgarLinks } = require('../../utils/linkFilter');
const {
  ensureCouponSchema,
  generateUniqueCouponCode,
} = require('../coupons/coupon.service');
const {
  ensurePricingSchema,
  parseExtendedPricing,
} = require('../../utils/pricingHelper');

// ------------------------------------------------------------
// Declarative Section Definitions (Headers, Field Guides, Sample Rows, Roles)
// ------------------------------------------------------------

const SECTION_DEFINITIONS = {
  questions: {
    key: 'questions',
    label: 'Questions (Bank & Examination)',
    sheetName: 'Questions',
    description: 'Bulk upload MCQ, Multiple Choice, True/False, Short & Long Answer questions with options, marks & explanations.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER'],
    columns: [
      { key: 'questionText', required: true, format: 'Text / HTML', notes: 'Complete question statement.', width: 42 },
      { key: 'questionType', required: false, format: 'MCQ_SINGLE | MCQ_MULTIPLE | TRUE_FALSE | SHORT_ANSWER | LONG_ANSWER', notes: 'Defaults to MCQ_SINGLE.', width: 20 },
      { key: 'classLevel', required: false, format: 'e.g. Class 10, Class 12, Competitive', notes: 'Uses default selector if blank.', width: 16 },
      { key: 'topic', required: false, format: 'Subject / Topic name', notes: 'e.g. Physics, Maths, Computer Science.', width: 18 },
      { key: 'courseCode', required: false, format: 'Course code or name', notes: 'Uses default course selector if blank.', width: 16 },
      { key: 'marks', required: false, format: 'Number (default 1)', notes: 'Positive marks per correct answer.', width: 10 },
      { key: 'negativeMarks', required: false, format: 'Number (default 0)', notes: 'Penalty marks on wrong answer.', width: 14 },
      { key: 'difficulty', required: false, format: 'EASY | MEDIUM | HARD', notes: 'Defaults to MEDIUM.', width: 14 },
      { key: 'optionA', required: false, format: 'Option A text', notes: 'Required for MCQ types.', width: 24 },
      { key: 'optionB', required: false, format: 'Option B text', notes: 'Required for MCQ types.', width: 24 },
      { key: 'optionC', required: false, format: 'Option C text', notes: 'Optional.', width: 24 },
      { key: 'optionD', required: false, format: 'Option D text', notes: 'Optional.', width: 24 },
      { key: 'correctAnswer', required: false, format: 'A | B | C | D (or A,C for multiple; or option text)', notes: 'Defaults to A if left blank on MCQ.', width: 20 },
      { key: 'explanation', required: false, format: 'Solution / explanation text', notes: 'Shown after exam/review.', width: 32 },
    ],
    sampleRows: [
      {
        questionText: 'What is the SI unit of electrical resistance?',
        questionType: 'MCQ_SINGLE',
        classLevel: 'Class 10',
        topic: 'Physics',
        courseCode: '',
        marks: 1,
        negativeMarks: 0.25,
        difficulty: 'EASY',
        optionA: 'Volt',
        optionB: 'Ampere',
        optionC: 'Ohm',
        optionD: 'Watt',
        correctAnswer: 'C',
        explanation: 'Resistance is measured in Ohms (Ω).',
      },
      {
        questionText: 'Water boils at 100 degrees Celsius at standard atmospheric pressure.',
        questionType: 'TRUE_FALSE',
        classLevel: 'Class 8',
        topic: 'Science',
        courseCode: '',
        marks: 1,
        negativeMarks: 0,
        difficulty: 'EASY',
        optionA: 'True',
        optionB: 'False',
        optionC: '',
        optionD: '',
        correctAnswer: 'A',
        explanation: 'Standard boiling point of pure water at 1 atm is 100°C.',
      },
    ],
  },

  exams: {
    key: 'exams',
    label: 'Examinations',
    sheetName: 'Examinations',
    description: 'Bulk create scheduled or draft examinations with duration, total/pass marks, attempts & candidate modes.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER'],
    columns: [
      { key: 'title', required: true, format: 'Exam title', notes: 'Must be descriptive.', width: 32 },
      { key: 'courseCode', required: false, format: 'Course code or name', notes: 'Leave blank for general exam.', width: 16 },
      { key: 'branchCode', required: false, format: 'Branch code (Super Admin)', notes: 'Branch Admins are auto-scoped to own branch.', width: 16 },
      { key: 'durationMinutes', required: true, format: 'Integer minutes (e.g. 60)', notes: 'Required exam duration.', width: 16 },
      { key: 'totalMarks', required: false, format: 'Number (default 100)', notes: 'Total exam marks.', width: 14 },
      { key: 'passMarks', required: false, format: 'Number (default 40)', notes: 'Capped at totalMarks automatically.', width: 14 },
      { key: 'allowedAttempts', required: false, format: 'Integer (default 1)', notes: 'Max attempts per student.', width: 16 },
      { key: 'candidateMode', required: false, format: 'COURSE | SUBSCRIPTION | SELECTED_STUDENTS', notes: 'Defaults to COURSE.', width: 20 },
      { key: 'startAt', required: false, format: 'YYYY-MM-DD HH:mm', notes: 'Optional schedule start.', width: 20 },
      { key: 'endAt', required: false, format: 'YYYY-MM-DD HH:mm', notes: 'Optional schedule end.', width: 20 },
      { key: 'negativeMarking', required: false, format: 'true | false', notes: 'Defaults to false.', width: 16 },
      { key: 'showImmediateResult', required: false, format: 'true | false', notes: 'Defaults to true. Set false to hold marks until controller/teacher release.', width: 18 },
      { key: 'status', required: false, format: 'DRAFT | SCHEDULED | LIVE', notes: 'Auto-calculated if startAt/endAt given.', width: 14 },
      { key: 'description', required: false, format: 'Summary / syllabus note', notes: 'Optional.', width: 28 },
    ],
    sampleRows: [
      {
        title: 'Mid-Term Science Assessment',
        courseCode: '',
        branchCode: '',
        durationMinutes: 45,
        totalMarks: 50,
        passMarks: 20,
        allowedAttempts: 1,
        candidateMode: 'COURSE',
        startAt: '2027-01-15 10:00',
        endAt: '2027-01-15 12:00',
        negativeMarking: 'false',
        status: 'SCHEDULED',
        description: 'Covers chapters 1 to 5.',
      },
    ],
  },

  courses: {
    key: 'courses',
    label: 'Courses',
    sheetName: 'Courses',
    description: 'Bulk import academic or competitive courses with fees, duration, class level & branch assignment.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER'],
    columns: [
      { key: 'name', required: true, format: 'Course Name', notes: 'Full display name.', width: 32 },
      { key: 'code', required: true, format: 'Unique uppercase code (e.g. DCA-2026)', notes: 'Must be unique.', width: 18 },
      { key: 'duration', required: false, format: 'e.g. 6 Months, 1 Year', notes: 'Optional duration label.', width: 16 },
      { key: 'price', required: false, format: 'Number (default 0)', notes: 'Fee in INR.', width: 12 },
      { key: 'originalPrice', required: false, format: 'Optional number (MRP / strikethrough)', notes: 'Shown crossed-out if set.', width: 16 },
      { key: 'customPriceLabel', required: false, format: 'Optional extra price label', notes: 'e.g. Exam Kit Fee, Hostel Fee.', width: 20 },
      { key: 'customPriceAmount', required: false, format: 'Optional extra price number', notes: 'Amount for custom label.', width: 16 },
      { key: 'showCustomPrice', required: false, format: 'true | false', notes: 'Show extra price publicly.', width: 14 },
      { key: 'classLevel', required: false, format: 'e.g. Class 10, Competitive', notes: 'Optional target level.', width: 18 },
      { key: 'description', required: false, format: 'Course description', notes: 'Optional overview text.', width: 28 },
      { key: 'features', required: false, format: 'Highlights separated by |', notes: 'Shown in frontend highlights panel.', width: 30 },
      { key: 'scope', required: false, format: 'GLOBAL | BRANCH', notes: 'Branch Admins create BRANCH courses.', width: 14 },
      { key: 'branchCode', required: false, format: 'Branch code when scope=BRANCH', notes: 'Uses default branch if blank.', width: 16 },
      { key: 'status', required: false, format: 'ACTIVE | INACTIVE | DRAFT', notes: 'Defaults to ACTIVE.', width: 14 },
      { key: 'description', required: false, format: 'Course overview text', notes: 'Displayed on public catalog.', width: 36 },
    ],
    sampleRows: [
      {
        name: 'Diploma in Computer Applications',
        code: 'DCA-101',
        duration: '6 Months',
        price: 2500,
        originalPrice: 3999,
        customPriceLabel: 'Lab Kit Fee',
        customPriceAmount: 499,
        showCustomPrice: 'true',
        classLevel: 'Competitive',
        scope: 'GLOBAL',
        branchCode: '',
        status: 'ACTIVE',
        description: 'MS Office, Internet, Tally & practical labs.',
      },
    ],
  },

  'curriculum-classes': {
    key: 'curriculum-classes',
    label: 'Curriculum — Target Classes',
    sheetName: 'Target_Classes',
    description: 'Bulk import Target Class / Grade levels into the Academic Curriculum taxonomy.',
    roles: ['SUPER_ADMIN', 'ADMIN'],
    columns: [
      { key: 'name', required: true, format: 'Unique class name (e.g. Diploma Year 1)', notes: 'Unique identifier.', width: 28 },
      { key: 'code', required: false, format: 'Short uppercase code (e.g. DIP-1)', notes: 'Optional.', width: 16 },
      { key: 'sortOrder', required: false, format: 'Integer display order', notes: 'Auto-increments if omitted.', width: 14 },
      { key: 'status', required: false, format: 'ACTIVE | INACTIVE', notes: 'Defaults to ACTIVE.', width: 14 },
      { key: 'description', required: false, format: 'Notes', notes: 'Optional.', width: 36 },
    ],
    sampleRows: [
      {
        name: 'Polytechnic Semester 1',
        code: 'POLY-S1',
        sortOrder: 15,
        status: 'ACTIVE',
        description: 'First semester diploma engineering level.',
      },
    ],
  },

  'curriculum-subjects': {
    key: 'curriculum-subjects',
    label: 'Curriculum — Subjects & Topics',
    sheetName: 'Subjects_Topics',
    description: 'Bulk import Subjects / Topics linked optionally to courses and target class levels.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER'],
    columns: [
      { key: 'name', required: true, format: 'Subject / Topic Name', notes: 'e.g. Organic Chemistry.', width: 28 },
      { key: 'code', required: false, format: 'Short code', notes: 'Auto-generated from name if blank.', width: 16 },
      { key: 'classLevel', required: false, format: 'e.g. Class 12', notes: 'Uses default class if blank.', width: 18 },
      { key: 'courseCode', required: false, format: 'Linked Course code/name', notes: 'Uses default course if blank.', width: 18 },
      { key: 'sortOrder', required: false, format: 'Integer', notes: 'Defaults to sequential.', width: 12 },
      { key: 'status', required: false, format: 'ACTIVE | INACTIVE', notes: 'Defaults to ACTIVE.', width: 14 },
      { key: 'description', required: false, format: 'Subject description', notes: 'Optional.', width: 34 },
    ],
    sampleRows: [
      {
        name: 'Data Structures & Algorithms',
        code: 'DSA-01',
        classLevel: 'Undergraduate',
        courseCode: '',
        sortOrder: 1,
        status: 'ACTIVE',
        description: 'Arrays, Linked Lists, Trees, Graphs & Sorting.',
      },
    ],
  },

  'curriculum-chapters': {
    key: 'curriculum-chapters',
    label: 'Curriculum — Chapters',
    sheetName: 'Chapters',
    description: 'Bulk import Chapters under existing Subjects.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'TEACHER'],
    columns: [
      { key: 'subjectName', required: true, format: 'Existing Subject name or code', notes: 'Uses selected default subject if blank.', width: 28 },
      { key: 'title', required: true, format: 'Chapter Title', notes: 'e.g. Chapter 1: Laws of Motion.', width: 32 },
      { key: 'sortOrder', required: false, format: 'Integer order', notes: 'Sequential if blank.', width: 12 },
      { key: 'status', required: false, format: 'ACTIVE | INACTIVE', notes: 'Defaults to ACTIVE.', width: 14 },
      { key: 'description', required: false, format: 'Chapter notes', notes: 'Optional.', width: 36 },
    ],
    sampleRows: [
      {
        subjectName: 'Physics',
        title: 'Chapter 1: Units and Measurements',
        sortOrder: 1,
        status: 'ACTIVE',
        description: 'SI base units, dimensional analysis, significant figures.',
      },
    ],
  },

  materials: {
    key: 'materials',
    label: 'Study Materials',
    sheetName: 'Study_Materials',
    description: 'Bulk upload external PDF/image/resource links & course study notes.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER'],
    columns: [
      { key: 'title', required: true, format: 'Material Title', notes: 'e.g. Chapter 1 Formulas PDF.', width: 30 },
      { key: 'courseCode', required: false, format: 'Course code or name', notes: 'Required unless Default Course is selected.', width: 18 },
      { key: 'classLevel', required: false, format: 'Class Level', notes: 'Uses default if blank.', width: 16 },
      { key: 'topic', required: false, format: 'Topic / Subject', notes: 'Uses default if blank.', width: 18 },
      { key: 'type', required: false, format: 'PDF | IMAGE | LINK | DOCUMENT | TEXT | VIDEO', notes: 'Defaults to LINK.', width: 16 },
      { key: 'fileUrl', required: false, format: 'https://... valid safe URL', notes: 'Unsafe/vulgar links auto-rejected.', width: 38 },
      { key: 'isDownloadable', required: false, format: 'true | false', notes: 'Defaults to true.', width: 16 },
      { key: 'description', required: false, format: 'Summary / instructions', notes: 'Optional.', width: 32 },
    ],
    sampleRows: [
      {
        title: 'Physics Mechanics Summary Sheet',
        courseCode: '',
        classLevel: 'Class 11',
        topic: 'Physics',
        type: 'LINK',
        fileUrl: 'https://example.org/notes/mechanics.pdf',
        isDownloadable: 'true',
        description: 'Concise formula sheet for Newton laws.',
      },
    ],
  },

  students: {
    key: 'students',
    label: 'Students Roster',
    sheetName: 'Students',
    description: 'Bulk register & approve students with branch, course, Aadhaar, password & automatic enrollment.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    columns: [
      { key: 'fullName', required: true, format: 'Student Full Name', notes: 'Required.', width: 26 },
      { key: 'email', required: true, format: 'Unique valid email', notes: 'Used for account & login.', width: 28 },
      { key: 'mobile', required: true, format: '10-digit mobile number', notes: 'Required.', width: 16 },
      { key: 'aadhaarNo', required: false, format: '12-digit Aadhaar (optional)', notes: 'Skipped if duplicate.', width: 18 },
      { key: 'fatherName', required: false, format: "Father's Full Name", notes: 'Optional.', width: 22 },
      { key: 'motherName', required: false, format: "Mother's Full Name", notes: 'Optional.', width: 22 },
      { key: 'dateOfBirth', required: false, format: 'YYYY-MM-DD', notes: 'Optional.', width: 14 },
      { key: 'gender', required: false, format: 'Male | Female | Other', notes: 'Optional.', width: 12 },
      { key: 'address', required: false, format: 'Full residential address', notes: 'Optional.', width: 30 },
      { key: 'classLevel', required: false, format: 'e.g. Class 10', notes: 'Uses default if blank.', width: 16 },
      { key: 'branchCode', required: false, format: 'Branch code or name', notes: 'Branch Admin auto-scoped.', width: 16 },
      { key: 'courseCode', required: false, format: 'Course code to auto-enroll', notes: 'Uses default if blank.', width: 16 },
      { key: 'batchCode', required: false, format: 'Batch code or name', notes: 'Optional.', width: 16 },
      { key: 'password', required: false, format: 'Initial password (default Student@123)', notes: 'Hashed safely via bcrypt.', width: 20 },
      { key: 'approvalStatus', required: false, format: 'APPROVED | PENDING', notes: 'Defaults to APPROVED for admin bulk import.', width: 16 },
    ],
    sampleRows: [
      {
        fullName: 'Aarav Chatterjee',
        email: 'aarav.c2026@example.com',
        mobile: '9876543210',
        aadhaarNo: '412345678901',
        fatherName: 'Subhash Chatterjee',
        motherName: 'Mita Chatterjee',
        dateOfBirth: '2008-05-14',
        gender: 'Male',
        address: 'Salt Lake Sector V, Kolkata',
        classLevel: 'Class 12',
        branchCode: '',
        courseCode: '',
        batchCode: '',
        password: 'Student@123',
        approvalStatus: 'APPROVED',
      },
    ],
  },

  users: {
    key: 'users',
    label: 'Faculty, Controllers & Staff',
    sheetName: 'Users_Staff',
    description: 'Bulk provision Teachers, Exam Controllers, Branch Staff, or Branch Admins within your role permissions.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    columns: [
      { key: 'fullName', required: true, format: 'Full Name', notes: 'Required.', width: 26 },
      { key: 'email', required: true, format: 'Unique Login Email', notes: 'Required & unique.', width: 28 },
      { key: 'role', required: true, format: 'TEACHER | EXAM_CONTROLLER | BRANCH_STAFF | BRANCH_ADMIN', notes: 'Branch Admins may create TEACHER, EXAM_CONTROLLER, BRANCH_STAFF.', width: 24 },
      { key: 'mobile', required: false, format: 'Phone / Mobile', notes: 'Optional.', width: 16 },
      { key: 'branchCode', required: false, format: 'Branch code or name', notes: 'Branch Admins auto-scoped to own branch.', width: 18 },
      { key: 'designation', required: false, format: 'e.g. Senior Faculty', notes: 'Optional job title.', width: 22 },
      { key: 'department', required: false, format: 'e.g. Science, Operations', notes: 'Optional department.', width: 20 },
      { key: 'password', required: false, format: 'Initial password (default Staff@1234)', notes: 'Hashed via bcrypt.', width: 20 },
      { key: 'status', required: false, format: 'APPROVED | PENDING', notes: 'Defaults to APPROVED.', width: 14 },
    ],
    sampleRows: [
      {
        fullName: 'Dr. Ananya Sen',
        email: 'ananya.sen@example.com',
        role: 'TEACHER',
        mobile: '9830011223',
        branchCode: '',
        designation: 'Senior Physics Faculty',
        department: 'Physics',
        password: 'Teacher@123',
        status: 'APPROVED',
      },
    ],
  },

  'online-classes': {
    key: 'online-classes',
    label: 'Online Live Classes',
    sheetName: 'Online_Classes',
    description: 'Bulk schedule online Zoom/Google Meet live sessions across branches, courses, and batches.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'TEACHER'],
    columns: [
      { key: 'title', required: true, format: 'Class Title', notes: 'e.g. Thermodynamics Live Doubt Session.', width: 30 },
      { key: 'meetingLink', required: true, format: 'https://... safe meeting URL', notes: 'Vulgar/adult links rejected automatically.', width: 38 },
      { key: 'scheduledAt', required: true, format: 'YYYY-MM-DD HH:mm', notes: 'Start date and time.', width: 20 },
      { key: 'courseCode', required: false, format: 'Course code or name', notes: 'Blank = All Courses.', width: 16 },
      { key: 'branchCode', required: false, format: 'Branch code or name', notes: 'Blank = All Branches (Super Admin).', width: 16 },
      { key: 'batchCode', required: false, format: 'Batch code or name', notes: 'Blank = All Batches.', width: 16 },
      { key: 'instructorName', required: false, format: 'Faculty name', notes: 'Optional display name.', width: 22 },
      { key: 'durationMinutes', required: false, format: 'Integer (default 60)', notes: 'Duration in minutes.', width: 16 },
      { key: 'description', required: false, format: 'Agenda / topic notes', notes: 'Optional.', width: 32 },
    ],
    sampleRows: [
      {
        title: 'Live Revision Class: Electrostatics',
        meetingLink: 'https://meet.google.com/abc-defg-hij',
        scheduledAt: '2027-01-20 18:00',
        courseCode: '',
        branchCode: '',
        batchCode: '',
        instructorName: 'Prof. R. Roy',
        durationMinutes: 60,
        description: 'Problem solving session.',
      },
    ],
  },

  plans: {
    key: 'plans',
    label: 'Subscription Plans',
    sheetName: 'Subscription_Plans',
    description: 'Bulk create monthly, quarterly, or annual student subscription plans.',
    roles: ['SUPER_ADMIN', 'ADMIN'],
    columns: [
      { key: 'name', required: true, format: 'Plan Name', notes: 'e.g. Pro Scholar Annual.', width: 26 },
      { key: 'code', required: true, format: 'Unique Plan Code (e.g. PLAN-PRO)', notes: 'Uppercase unique identifier.', width: 18 },
      { key: 'price', required: true, format: 'Number in INR', notes: 'e.g. 999.', width: 12 },
      { key: 'originalPrice', required: false, format: 'Optional number (strikethrough)', notes: 'Shown crossed-out if set.', width: 16 },
      { key: 'customPriceLabel', required: false, format: 'Optional extra price label', notes: 'e.g. Renewal Fee, Printed Notes.', width: 20 },
      { key: 'customPriceAmount', required: false, format: 'Optional extra price number', notes: 'Amount for custom label.', width: 16 },
      { key: 'showCustomPrice', required: false, format: 'true | false', notes: 'Show extra price publicly.', width: 14 },
      { key: 'durationDays', required: true, format: 'Integer days (e.g. 30, 365)', notes: 'Validity length.', width: 16 },
      { key: 'maxExams', required: false, format: 'Integer (default 100)', notes: 'Max exam allowance.', width: 14 },
      { key: 'badge', required: false, format: 'e.g. Best Value, Most Popular', notes: 'Optional UI tag.', width: 18 },
      { key: 'hasNotesAccess', required: false, format: 'true | false', notes: 'Defaults to true.', width: 16 },
      { key: 'features', required: false, format: 'Comma-separated list', notes: 'Shown as feature bullets.', width: 32 },
      { key: 'status', required: false, format: 'ACTIVE | INACTIVE', notes: 'Defaults to ACTIVE.', width: 14 },
      { key: 'description', required: false, format: 'Summary', notes: 'Optional.', width: 30 },
    ],
    sampleRows: [
      {
        name: 'Quarterly Test Series',
        code: 'PLAN-QTS-90',
        price: 499,
        originalPrice: 799,
        customPriceLabel: 'Offline Test Booklet',
        customPriceAmount: 199,
        showCustomPrice: 'true',
        durationDays: 90,
        maxExams: 50,
        badge: 'Best Value',
        hasNotesAccess: 'true',
        features: '50 Mock Tests, Instant Solutions, PDF Notes',
        status: 'ACTIVE',
        description: '3-month full mock test access.',
      },
    ],
  },

  coupons: {
    key: 'coupons',
    label: 'Course Discount Coupons',
    sheetName: 'Coupons',
    description: 'Bulk generate course-specific discount coupons (percentage or fixed INR) with usage caps.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN'],
    columns: [
      { key: 'courseCode', required: true, format: 'Existing Course code or name', notes: 'Branch Admins only target own/global courses as permitted.', width: 20 },
      { key: 'discountType', required: true, format: 'PERCENTAGE | FIXED', notes: 'Discount calculation mode.', width: 16 },
      { key: 'discountValue', required: true, format: 'Number (1-100 for %, INR for FIXED)', notes: 'Positive discount amount.', width: 16 },
      { key: 'maxUses', required: false, format: 'Integer total quota (default 10)', notes: 'Total redemptions allowed.', width: 16 },
      { key: 'maxUsesPerUser', required: false, format: 'Integer per student (default 1)', notes: 'Frequency cap per user.', width: 16 },
      { key: 'expiresAt', required: false, format: 'YYYY-MM-DD', notes: 'Optional expiry date.', width: 16 },
      { key: 'code', required: false, format: 'Custom code or leave BLANK to auto-generate', notes: 'Auto-generated if empty.', width: 24 },
      { key: 'note', required: false, format: 'Internal description', notes: 'Optional.', width: 26 },
    ],
    sampleRows: [
      {
        courseCode: '',
        discountType: 'PERCENTAGE',
        discountValue: 15,
        maxUses: 25,
        maxUsesPerUser: 1,
        expiresAt: '2027-06-30',
        code: '',
        note: 'Early bird scholarship discount',
      },
    ],
  },

  posts: {
    key: 'posts',
    label: 'Announcements & Posts',
    sheetName: 'Announcements',
    description: 'Bulk publish institutional announcements, exam notices, and educational posts.',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'BRANCH_STAFF'],
    columns: [
      { key: 'title', required: true, format: 'Headline', notes: 'Required.', width: 30 },
      { key: 'content', required: true, format: 'Message body / HTML', notes: 'Required. Safe links only.', width: 42 },
      { key: 'category', required: false, format: 'ANNOUNCEMENT | NOTICE | EXAM_ANNOUNCEMENT | EVENT', notes: 'Defaults to ANNOUNCEMENT.', width: 20 },
      { key: 'scope', required: false, format: 'GLOBAL | BRANCH', notes: 'Branch roles forced to BRANCH.', width: 14 },
      { key: 'branchCode', required: false, format: 'Branch code if BRANCH', notes: 'Uses default branch if blank.', width: 16 },
      { key: 'showOnPublicFrontend', required: false, format: 'true | false', notes: 'Defaults to false.', width: 20 },
      { key: 'displayMode', required: false, format: 'EVERY_LOGIN | TIME_INTERVAL', notes: 'Popup behavior.', width: 16 },
      { key: 'status', required: false, format: 'ACTIVE | DRAFT | ARCHIVED', notes: 'Defaults to ACTIVE.', width: 14 },
    ],
    sampleRows: [
      {
        title: 'Annual Scholarship Test Dates Announced',
        content: 'Registrations for the 2027 Scholarship Examination are open through all branches.',
        category: 'EXAM_ANNOUNCEMENT',
        scope: 'GLOBAL',
        branchCode: '',
        showOnPublicFrontend: 'true',
        displayMode: 'EVERY_LOGIN',
        status: 'ACTIVE',
      },
    ],
  },

  branches: {
    key: 'branches',
    label: 'Institutional Branches',
    sheetName: 'Branches',
    description: 'Bulk provision Physical or Virtual institution branches with auto registration IDs.',
    roles: ['SUPER_ADMIN', 'ADMIN'],
    columns: [
      { key: 'name', required: true, format: 'Branch Name', notes: 'e.g. Kolkata South Study Center.', width: 30 },
      { key: 'branchCode', required: false, format: 'Unique code (auto-generated if blank)', notes: 'Max 8 chars e.g. BR-KOL01.', width: 18 },
      { key: 'branchType', required: false, format: 'PHYSICAL | VIRTUAL', notes: 'Defaults to PHYSICAL.', width: 16 },
      { key: 'email', required: false, format: 'Contact email', notes: 'Optional.', width: 24 },
      { key: 'phone', required: false, format: 'Contact phone', notes: 'Optional.', width: 16 },
      { key: 'address', required: false, format: 'Street address', notes: 'Optional.', width: 30 },
      { key: 'city', required: false, format: 'City', notes: 'Optional.', width: 16 },
      { key: 'district', required: false, format: 'District', notes: 'Optional.', width: 16 },
      { key: 'state', required: false, format: 'State', notes: 'Optional.', width: 16 },
      { key: 'postalCode', required: false, format: 'PIN / ZIP code', notes: 'Optional.', width: 14 },
      { key: 'status', required: false, format: 'ACTIVE | INACTIVE', notes: 'Defaults to ACTIVE.', width: 14 },
    ],
    sampleRows: [
      {
        name: 'Howrah Central Study Hub',
        branchCode: 'BR-HWH1',
        branchType: 'PHYSICAL',
        email: 'howrah@example.com',
        phone: '9876500112',
        address: '42 GT Road, Howrah',
        city: 'Howrah',
        district: 'Howrah',
        state: 'West Bengal',
        postalCode: '711101',
        status: 'ACTIVE',
      },
    ],
  },

  'omr-answer-keys': {
    key: 'omr-answer-keys',
    label: 'OMR Answer Keys (Set A–D)',
    sheetName: 'OMR_Answer_Keys',
    description: 'Bulk upload OMR answer keys (question numbers, A/B/C/D options, marks & negative marks).',
    roles: ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'EXAM_CONTROLLER', 'TEACHER'],
    columns: [
      { key: 'questionNumber', required: true, format: 'Integer question # (1, 2, 3...)', notes: 'Must be >= 1.', width: 16 },
      { key: 'correctOption', required: true, format: 'A | B | C | D', notes: 'Correct OMR bubble.', width: 16 },
      { key: 'marks', required: false, format: 'Number (default 1)', notes: 'Positive marks.', width: 12 },
      { key: 'negativeMarks', required: false, format: 'Number (default 0.25)', notes: 'Penalty marks.', width: 14 },
      { key: 'questionSet', required: false, format: 'A | B | C | D (default selected set)', notes: 'Uses modal Set selector if blank.', width: 16 },
      { key: 'templateCode', required: false, format: 'OMR Template Code', notes: 'Uses selected Template if blank.', width: 18 },
      { key: 'examCode', required: false, format: 'Exam Code (optional)', notes: 'Uses selected Exam if blank.', width: 18 },
      { key: 'keyName', required: false, format: 'Answer key name', notes: 'Optional label.', width: 24 },
    ],
    sampleRows: [
      { questionNumber: 1, correctOption: 'A', marks: 1, negativeMarks: 0.25, questionSet: 'A', templateCode: '', examCode: '', keyName: 'Master Key Set A' },
      { questionNumber: 2, correctOption: 'C', marks: 1, negativeMarks: 0.25, questionSet: 'A', templateCode: '', examCode: '', keyName: 'Master Key Set A' },
      { questionNumber: 3, correctOption: 'B', marks: 1, negativeMarks: 0.25, questionSet: 'A', templateCode: '', examCode: '', keyName: 'Master Key Set A' },
    ],
  },
};

// ------------------------------------------------------------
// Shared Normalizers & Lookup Helpers
// ------------------------------------------------------------

function getSectionDefinition(entityType) {
  const key = String(entityType || '').trim().toLowerCase();
  return SECTION_DEFINITIONS[key] || null;
}

function getSectionsForRole(role) {
  return Object.values(SECTION_DEFINITIONS)
    .filter((s) => s.roles.includes(role))
    .map((s) => ({
      key: s.key,
      label: s.label,
      description: s.description,
      columns: s.columns,
    }));
}

function val(row, ...keys) {
  if (!row || typeof row !== 'object') return '';
  for (const k of keys) {
    const norm = k.toLowerCase().replace(/[\s_-]+/g, '');
    if (row[k] !== undefined && row[k] !== null && String(row[k]).trim() !== '') {
      return String(row[k]).trim();
    }
    if (row[norm] !== undefined && row[norm] !== null && String(row[norm]).trim() !== '') {
      return String(row[norm]).trim();
    }
  }
  return '';
}

function parseBool(raw, defaultVal = false) {
  if (raw === '' || raw === undefined || raw === null) return defaultVal;
  const s = String(raw).trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(s)) return true;
  if (['false', '0', 'no', 'n'].includes(s)) return false;
  return defaultVal;
}

function parseFlexibleDate(raw) {
  if (!raw && raw !== 0) return null;
  const str = String(raw).trim();
  if (!str) return null;
  if (/^\d+(\.\d+)?$/.test(str)) {
    const serialDate = excelSerialToDate(parseFloat(str));
    if (serialDate) return serialDate;
  }
  // Support DD/MM/YYYY or DD-MM-YYYY
  const dmy = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (dmy) {
    const dt = new Date(
      parseInt(dmy[3], 10),
      parseInt(dmy[2], 10) - 1,
      parseInt(dmy[1], 10),
      dmy[4] ? parseInt(dmy[4], 10) : 0,
      dmy[5] ? parseInt(dmy[5], 10) : 0
    );
    return isNaN(dt.getTime()) ? null : dt;
  }
  const direct = new Date(str);
  return isNaN(direct.getTime()) ? null : direct;
}

function parseNum(raw, fallback = 0) {
  if (raw === '' || raw === undefined || raw === null) return fallback;
  const n = parseFloat(String(raw).replace(/,/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

function parseIntSafe(raw, fallback = 0) {
  if (raw === '' || raw === undefined || raw === null) return fallback;
  const n = parseInt(String(raw).trim(), 10);
  return Number.isFinite(n) ? n : fallback;
}

async function generateUniqueBranchCode(tx, requestedCode) {
  let clean = requestedCode
    ? String(requestedCode).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 8)
    : '';
  if (!clean) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    clean = 'BR';
    for (let i = 0; i < 6; i++) clean += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  let candidate = clean;
  let count = 1;
  while (await tx.branch.findUnique({ where: { branchCode: candidate } })) {
    const s = String(count++);
    candidate = `${clean.slice(0, 8 - s.length)}${s}`;
  }
  return candidate;
}

function makeUniqueSlug(baseText, suffixLen = 4) {
  const base = String(baseText || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48) || 'item';
  const rand = Math.random().toString(36).slice(2, 2 + suffixLen);
  return `${base}-${Date.now().toString().slice(-4)}${rand}`;
}

function resolveUserBranchId(user) {
  return user?.branchId || user?.adminProfile?.branchId || user?.teacherProfile?.branchId || null;
}

// ------------------------------------------------------------
// Template Generator (Blank & Sample in .xlsx or .csv)
// ------------------------------------------------------------

function buildSectionTemplate({ entityType, format = 'xlsx', mode = 'blank' }) {
  const def = getSectionDefinition(entityType);
  if (!def) {
    const err = new Error(`Unsupported bulk upload section '${entityType}'.`);
    err.statusCode = 400;
    throw err;
  }

  const cleanFormat = String(format || 'xlsx').toLowerCase() === 'csv' ? 'csv' : 'xlsx';
  const cleanMode = String(mode || 'blank').toLowerCase() === 'sample' ? 'sample' : 'blank';

  if (cleanFormat === 'csv') {
    return {
      buffer: buildCsvBuffer({
        columns: def.columns,
        sampleRows: def.sampleRows,
        mode: cleanMode,
      }),
      contentType: 'text/csv; charset=utf-8',
      filename: `${def.key}_${cleanMode}_template.csv`,
    };
  }

  return {
    buffer: buildWorkbookBuffer({
      sheetName: def.sheetName,
      columns: def.columns,
      sampleRows: def.sampleRows,
      mode: cleanMode,
    }),
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: `${def.key}_${cleanMode}_template.xlsx`,
  };
}

// ------------------------------------------------------------
// Row-Level Validation Preview (No DB Writes)
// ------------------------------------------------------------

function previewBulkRows({ entityType, buffer, fileName, fallbackText, defaults = {} }) {
  const def = getSectionDefinition(entityType);
  if (!def) {
    const err = new Error(`Unsupported bulk upload section '${entityType}'.`);
    err.statusCode = 400;
    throw err;
  }

  const parsed = parseSpreadsheetUpload({ buffer, fileName, fallbackText });
  const requiredCols = def.columns.filter((c) => c.required).map((c) => c.key);

  const errors = [];
  const previewRows = [];
  let validCount = 0;

  for (let idx = 0; idx < parsed.rows.length; idx++) {
    const row = parsed.rows[idx];
    const rowNo = row._rowNumber || idx + 2;
    const rowIssues = [];

    // Context overrides from modal defaults can satisfy courseCode / subjectName / questionSet
    for (const reqKey of requiredCols) {
      let hasVal = val(row, reqKey) !== '';
      if (!hasVal && reqKey === 'courseCode' && (defaults.courseId || val(row, 'courseName', 'courseId'))) {
        hasVal = true;
      }
      if (!hasVal && reqKey === 'subjectName' && (defaults.subjectId || val(row, 'subjectCode', 'subject'))) {
        hasVal = true;
      }
      if (!hasVal) {
        rowIssues.push(`Missing '${reqKey}'`);
      }
    }

    if (entityType === 'questions') {
      const qText = val(row, 'questionText', 'question', 'text', 'statement');
      if (!qText) rowIssues.push("Missing 'questionText'");
    }

    const previewSummary = {};
    def.columns.slice(0, 6).forEach((c) => {
      previewSummary[c.key] = val(row, c.key);
    });

    if (rowIssues.length > 0) {
      errors.push({ row: rowNo, message: `Row ${rowNo}: ${rowIssues.join(', ')}` });
      if (previewRows.length < 25) {
        previewRows.push({ _rowNumber: rowNo, _valid: false, _issue: rowIssues.join(', '), ...previewSummary });
      }
    } else {
      validCount++;
      if (previewRows.length < 25) {
        previewRows.push({ _rowNumber: rowNo, _valid: true, ...previewSummary });
      }
    }
  }

  return {
    entityType: def.key,
    sectionLabel: def.label,
    format: parsed.format,
    headers: parsed.headers,
    totalRows: parsed.rows.length,
    validCount,
    errorCount: errors.length,
    previewRows,
    errors: errors.slice(0, 50),
  };
}

// ------------------------------------------------------------
// Master Execution Engine
// ------------------------------------------------------------

async function buildLookupMaps() {
  const [courses, branches, subjects, batches, exams, omrTemplates] = await Promise.all([
    prisma.course.findMany({ select: { id: true, code: true, name: true, branchId: true, scope: true } }),
    prisma.branch.findMany({ select: { id: true, branchCode: true, name: true } }),
    prisma.subject.findMany({ select: { id: true, name: true, code: true, courseId: true } }),
    prisma.batch.findMany({ select: { id: true, code: true, name: true, courseId: true } }),
    prisma.exam.findMany({ select: { id: true, examCode: true, title: true } }),
    prisma.oMRTemplate.findMany({ select: { id: true, code: true, name: true } }),
  ]);

  const matchBy = (list, raw, fields) => {
    if (!raw) return null;
    const clean = String(raw).trim().toLowerCase();
    return (
      list.find((item) =>
        fields.some((f) => item[f] && String(item[f]).trim().toLowerCase() === clean) || String(item.id) === clean
      ) || null
    );
  };

  return {
    courses,
    branches,
    subjects,
    batches,
    exams,
    omrTemplates,
    findCourse: (v, fallbackId) =>
      matchBy(courses, v, ['code', 'name']) ||
      (fallbackId ? courses.find((c) => c.id === parseInt(fallbackId, 10)) || null : null),
    findBranch: (v, fallbackId) =>
      matchBy(branches, v, ['branchCode', 'name']) ||
      (fallbackId ? branches.find((b) => b.id === parseInt(fallbackId, 10)) || null : null),
    findSubject: (v, fallbackId) =>
      matchBy(subjects, v, ['name', 'code']) ||
      (fallbackId ? subjects.find((s) => s.id === parseInt(fallbackId, 10)) || null : null),
    findBatch: (v) => matchBy(batches, v, ['code', 'name']),
    findExam: (v, fallbackId) =>
      matchBy(exams, v, ['examCode', 'title']) ||
      (fallbackId ? exams.find((e) => e.id === parseInt(fallbackId, 10)) || null : null),
    findOmrTemplate: (v, fallbackId) =>
      matchBy(omrTemplates, v, ['code', 'name']) ||
      (fallbackId ? omrTemplates.find((t) => t.id === parseInt(fallbackId, 10)) || null : null),
  };
}

function buildQuestionPayload(row, lookups, defaults, user) {
  const qText = val(row, 'questionText', 'question', 'text', 'statement');
  if (!qText) return { error: 'Missing questionText.' };

  if (inspectValueForVulgarLinks(qText, false)) {
    return { error: 'Rejected: vulgar or inappropriate link detected in question text.' };
  }

  const qTypeRaw = val(row, 'questionType', 'type').toUpperCase() || 'MCQ_SINGLE';
  const validTypes = ['MCQ_SINGLE', 'MCQ_MULTIPLE', 'TRUE_FALSE', 'SHORT_ANSWER', 'LONG_ANSWER', 'IMAGE_BASED'];
  const qType = validTypes.includes(qTypeRaw) ? qTypeRaw : 'MCQ_SINGLE';

  const correctRaw = val(row, 'correctAnswer', 'answer', 'correctOption', 'correct') || 'A';
  const correctKeys = correctRaw.toUpperCase().split(/[,;|/]+/).map((s) => s.trim()).filter(Boolean);

  const optFields = [
    { key: 'A', text: val(row, 'optionA', 'a', 'opt1') },
    { key: 'B', text: val(row, 'optionB', 'b', 'opt2') },
    { key: 'C', text: val(row, 'optionC', 'c', 'opt3') },
    { key: 'D', text: val(row, 'optionD', 'd', 'opt4') },
  ];

  const options = [];
  if (qType === 'TRUE_FALSE' && !optFields[0].text && !optFields[1].text) {
    const isTrue = correctRaw.toLowerCase() === 'true' || correctRaw.toUpperCase() === 'A';
    options.push({ optionKey: 'A', optionText: 'True', isCorrect: isTrue, sortOrder: 1 });
    options.push({ optionKey: 'B', optionText: 'False', isCorrect: !isTrue, sortOrder: 2 });
  } else if (!['SHORT_ANSWER', 'LONG_ANSWER'].includes(qType)) {
    optFields.forEach((o, idx) => {
      if (o.text) {
        const isMatch = correctKeys.includes(o.key) || o.text.toLowerCase() === correctRaw.toLowerCase();
        options.push({ optionKey: o.key, optionText: o.text, isCorrect: isMatch, sortOrder: idx + 1 });
      }
    });
    if (options.length > 0 && !options.some((o) => o.isCorrect)) {
      options[0].isCorrect = true;
    }
  }

  const diffRaw = val(row, 'difficulty').toUpperCase() || 'MEDIUM';
  const difficulty = ['EASY', 'MEDIUM', 'HARD'].includes(diffRaw) ? diffRaw : 'MEDIUM';
  const courseObj = lookups.findCourse(val(row, 'courseCode', 'courseName', 'courseId'), defaults.courseId);
  const subjectObj = lookups.findSubject(val(row, 'subjectName', 'subjectCode'), defaults.subjectId);

  const defaultMarks = defaults.marks !== undefined && defaults.marks !== '' ? parseNum(defaults.marks, 1) : 1;
  const defaultNeg = defaults.negativeMarks !== undefined && defaults.negativeMarks !== '' ? parseNum(defaults.negativeMarks, 0) : 0;

  return {
    data: {
      courseId: courseObj?.id || null,
      subjectId: subjectObj?.id || null,
      classLevel: val(row, 'classLevel', 'class') || (defaults.classLevel ? String(defaults.classLevel).trim() : null),
      topic: val(row, 'topic', 'subject') || (defaults.topic ? String(defaults.topic).trim() : null),
      questionType: qType,
      questionText: qText,
      marks: parseNum(val(row, 'marks'), defaultMarks),
      negativeMarks: parseNum(val(row, 'negativeMarks'), defaultNeg),
      difficulty,
      explanation: val(row, 'explanation') || null,
      examOnly: defaults.examOnly === true || defaults.examOnly === 'true',
      status: 'ACTIVE',
      createdBy: user.id,
      options,
    },
  };
}

async function importQuestions({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const examId = defaults.examId ? parseInt(defaults.examId, 10) : null;
  let targetExam = null;

  if (examId && !isNaN(examId)) {
    targetExam = await prisma.exam.findUnique({
      where: { id: examId },
      include: { examQuestions: { select: { questionId: true, questionNumber: true } } },
    });
    if (!targetExam) {
      const err = new Error('Target examination not found for bulk question attachment.');
      err.statusCode = 404;
      throw err;
    }
    const userBranchId = resolveUserBranchId(user);
    if (user.role === 'BRANCH_ADMIN' && targetExam.branchId !== userBranchId) {
      const err = new Error('Access denied. You cannot upload questions to another branch examination.');
      err.statusCode = 403;
      throw err;
    }
  }

  let nextQuestionNumber = targetExam
    ? targetExam.examQuestions.reduce((m, q) => Math.max(m, q.questionNumber || 0), 0)
    : 0;

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];
  const importedQuestions = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const built = buildQuestionPayload(row, lookups, {
      ...defaults,
      courseId: defaults.courseId || targetExam?.courseId || null,
      examOnly: defaults.examOnly !== undefined ? defaults.examOnly : Boolean(targetExam),
    }, user);

    if (built.error) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: ${built.error}` });
      continue;
    }

    const questionCode = await generateQuestionCode(prisma);
    const { options, ...qFields } = built.data;

    const created = await prisma.question.create({
      data: {
        questionCode,
        ...qFields,
        options: options.length > 0 ? { create: options } : undefined,
      },
      include: {
        options: true,
        course: { select: { id: true, name: true, code: true } },
      },
    });

    if (targetExam) {
      nextQuestionNumber += 1;
      await prisma.examQuestion.create({
        data: {
          examId: targetExam.id,
          questionId: created.id,
          questionNumber: nextQuestionNumber,
          marks: created.marks,
          negativeMarks: created.negativeMarks,
          sortOrder: nextQuestionNumber,
        },
      });
    }

    createdIds.push(created.id);
    importedQuestions.push(created);
    importedCount++;
  }

  if (targetExam && importedCount > 0) {
    const allAttached = await prisma.examQuestion.findMany({
      where: { examId: targetExam.id },
      select: { marks: true },
    });
    const computedTotal = allAttached.reduce((sum, eq) => sum + (parseFloat(eq.marks) || 1), 0);
    await prisma.exam.update({
      where: { id: targetExam.id },
      data: {
        totalMarks: computedTotal > parseFloat(targetExam.totalMarks || 0) ? computedTotal : targetExam.totalMarks,
      },
    });
  }

  return {
    totalRows: rows.length,
    importedCount,
    skippedCount,
    errors,
    createdIds,
    importedQuestions,
    examAttachmentCount: targetExam ? importedCount : 0,
  };
}

async function importExams({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const isBranchAdmin = user.role === 'BRANCH_ADMIN';
  const isSuperOrAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user.role);
  const userBranchId = resolveUserBranchId(user);

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const title = val(row, 'title', 'examTitle', 'name');
    const durationMinutes = parseIntSafe(val(row, 'durationMinutes', 'duration'), 0);

    if (!title || durationMinutes <= 0) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Valid 'title' and positive 'durationMinutes' are required.` });
      continue;
    }

    const courseObj = lookups.findCourse(val(row, 'courseCode', 'courseName'), defaults.courseId);
    const branchObj = lookups.findBranch(val(row, 'branchCode', 'branchName'), defaults.branchId);
    const branchId = isSuperOrAdmin ? (branchObj?.id || null) : userBranchId;
    const scope = branchId ? 'BRANCH' : 'GLOBAL';

    if (isBranchAdmin && !userBranchId) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Branch Admin account lacks an assigned branch.` });
      continue;
    }

    const totalMarks = parseNum(val(row, 'totalMarks'), 100);
    let passMarks = parseNum(val(row, 'passMarks'), 40);
    if (totalMarks > 0 && passMarks > totalMarks) passMarks = totalMarks;

    const startAt = parseFlexibleDate(val(row, 'startAt'));
    const endAt = parseFlexibleDate(val(row, 'endAt'));
    if (startAt && endAt && endAt.getTime() < startAt.getTime() + durationMinutes * 60 * 1000) {
      skippedCount++;
      errors.push({
        row: rowNo,
        message: `Row ${rowNo}: Window 'endAt' cannot be shorter than 'durationMinutes' (${durationMinutes} min) after 'startAt'.`,
      });
      continue;
    }
    const rawStatus = val(row, 'status').toUpperCase();
    const status = ['DRAFT', 'SCHEDULED', 'LIVE'].includes(rawStatus)
      ? rawStatus
      : (startAt ? 'SCHEDULED' : 'DRAFT');

    const candidateRaw = val(row, 'candidateMode').toUpperCase();
    const candidateMode = ['COURSE', 'SUBSCRIPTION', 'SELECTED_STUDENTS'].includes(candidateRaw) ? candidateRaw : 'COURSE';

    const examCode = await generateExamCode(prisma);
    const created = await prisma.exam.create({
      data: {
        examCode,
        title,
        description: val(row, 'description') || null,
        instructions: val(row, 'instructions') || null,
        scope,
        branchId,
        courseId: courseObj?.id || null,
        candidateMode,
        durationMinutes,
        totalMarks,
        passMarks,
        negativeMarking: parseBool(val(row, 'negativeMarking'), false),
        showImmediateResult: parseBool(val(row, 'showImmediateResult'), true),
        allowedAttempts: Math.max(1, parseIntSafe(val(row, 'allowedAttempts'), 1)),
        startAt,
        endAt,
        status,
        createdBy: user.id,
        securitySetting: { create: {} },
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importCourses({ rows, defaults, user }) {
  await ensurePricingSchema();
  const lookups = await buildLookupMaps();
  const isSuperOrAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user.role);
  const userBranchId = resolveUserBranchId(user);

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const name = val(row, 'name', 'courseName', 'title');
    const code = val(row, 'code', 'courseCode').toUpperCase();

    if (!name || !code) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Both 'name' and 'code' are required.` });
      continue;
    }

    const dup = await prisma.course.findUnique({ where: { code } });
    if (dup) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Course code '${code}' already exists.` });
      continue;
    }

    const branchObj = lookups.findBranch(val(row, 'branchCode', 'branchName'), defaults.branchId);
    const scope = isSuperOrAdmin
      ? (val(row, 'scope').toUpperCase() === 'BRANCH' || branchObj ? 'BRANCH' : 'GLOBAL')
      : 'BRANCH';
    const branchId = isSuperOrAdmin ? (scope === 'BRANCH' ? (branchObj?.id || null) : null) : userBranchId;

    if (!isSuperOrAdmin && !branchId) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: No branch assigned for branch-scoped course creation.` });
      continue;
    }

    const extPricing = parseExtendedPricing({
      originalPrice: val(row, 'originalPrice', 'mrp', 'strikethroughPrice'),
      customPriceLabel: val(row, 'customPriceLabel', 'extraPriceLabel'),
      customPriceAmount: val(row, 'customPriceAmount', 'extraPriceAmount'),
      showCustomPrice: val(row, 'showCustomPrice'),
    });
    if (extPricing.error) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: ${extPricing.error}` });
      continue;
    }

    const statusRaw = val(row, 'status').toUpperCase();
    const created = await prisma.course.create({
      data: {
        name,
        code,
        slug: makeUniqueSlug(name),
        duration: val(row, 'duration') || null,
        price: Math.max(0, parseNum(val(row, 'price'), 0)),
        ...extPricing.data,
        classLevel: val(row, 'classLevel', 'class') || (defaults.classLevel || null),
        description: val(row, 'description') || null,
        features: (() => {
          const rawF = val(row, 'features', 'highlights');
          if (!rawF) return null;
          return String(rawF).replace(/\s*\|\s*/g, '\n').trim() || null;
        })(),
        thumbnail: '/logo/logo.png',
        scope,
        branchId,
        status: ['ACTIVE', 'INACTIVE', 'DRAFT'].includes(statusRaw) ? statusRaw : 'ACTIVE',
        createdBy: user.id,
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importCurriculumClasses({ rows }) {
  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];
  let baseCount = await prisma.academicClass.count();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const name = val(row, 'name', 'classLevel', 'className');
    if (!name) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Class 'name' is required.` });
      continue;
    }
    const existing = await prisma.academicClass.findUnique({ where: { name } });
    if (existing) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Class '${name}' already exists.` });
      continue;
    }
    baseCount++;
    const statusRaw = val(row, 'status').toUpperCase();
    const created = await prisma.academicClass.create({
      data: {
        name,
        code: val(row, 'code').toUpperCase() || null,
        description: val(row, 'description') || null,
        sortOrder: parseIntSafe(val(row, 'sortOrder'), baseCount),
        status: statusRaw === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importCurriculumSubjects({ rows, defaults }) {
  const lookups = await buildLookupMaps();
  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const name = val(row, 'name', 'subjectName', 'topic');
    if (!name) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Subject 'name' is required.` });
      continue;
    }

    const courseObj = lookups.findCourse(val(row, 'courseCode', 'courseName'), defaults.courseId);
    const classLevel = val(row, 'classLevel', 'class') || (defaults.classLevel || null);
    const dup = await prisma.subject.findFirst({
      where: {
        name,
        courseId: courseObj?.id || null,
        classLevel: classLevel || null,
      },
    });
    if (dup) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Subject '${name}' already exists for this scope.` });
      continue;
    }

    const statusRaw = val(row, 'status').toUpperCase();
    const created = await prisma.subject.create({
      data: {
        name,
        code: val(row, 'code').toUpperCase() || name.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || null,
        courseId: courseObj?.id || null,
        classLevel,
        description: val(row, 'description') || null,
        sortOrder: parseIntSafe(val(row, 'sortOrder'), i + 1),
        status: statusRaw === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importCurriculumChapters({ rows, defaults }) {
  const lookups = await buildLookupMaps();
  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const title = val(row, 'title', 'chapterTitle', 'name');
    const subjectObj = lookups.findSubject(val(row, 'subjectName', 'subjectCode', 'subject'), defaults.subjectId);

    if (!title || !subjectObj) {
      skippedCount++;
      errors.push({
        row: rowNo,
        message: `Row ${rowNo}: Both chapter 'title' and a matching Subject are required.`,
      });
      continue;
    }

    const statusRaw = val(row, 'status').toUpperCase();
    const created = await prisma.chapter.create({
      data: {
        subjectId: subjectObj.id,
        title,
        description: val(row, 'description') || null,
        sortOrder: parseIntSafe(val(row, 'sortOrder'), i + 1),
        status: statusRaw === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importMaterials({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const validTypes = ['PDF', 'IMAGE', 'VIDEO', 'DOCUMENT', 'LINK', 'TEXT'];
  const userBranchId = resolveUserBranchId(user);

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const title = val(row, 'title', 'materialTitle', 'name');
    if (!title) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Missing material 'title'.` });
      continue;
    }

    const courseObj = lookups.findCourse(val(row, 'courseCode', 'courseName', 'courseId'), defaults.courseId);
    if (!courseObj) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo} ('${title}'): Course not found and no default course selected.` });
      continue;
    }

    if (user.role === 'BRANCH_ADMIN' && courseObj.scope !== 'GLOBAL' && courseObj.branchId !== userBranchId) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo} ('${title}'): Access denied for course outside your branch.` });
      continue;
    }

    const fileUrl = val(row, 'fileUrl', 'linkUrl', 'url', 'filePath', 'link') || null;
    const description = val(row, 'description', 'notes') || null;
    const urlCheck = fileUrl ? analyzeLinkSafety(fileUrl) : { safe: true };
    const textCheck = inspectValueForVulgarLinks(`${title} ${description || ''}`, false);
    if (!urlCheck.safe || textCheck) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo} ('${title}'): Rejected — vulgar or inappropriate link detected.` });
      continue;
    }

    const rawType = val(row, 'type', 'materialType').toUpperCase();
    const created = await prisma.courseMaterial.create({
      data: {
        courseId: courseObj.id,
        classLevel: val(row, 'classLevel', 'class') || (defaults.classLevel || null),
        topic: val(row, 'topic', 'subject') || (defaults.topic || null),
        title,
        description,
        type: validTypes.includes(rawType) ? rawType : 'LINK',
        filePath: fileUrl,
        isDownloadable: parseBool(val(row, 'isDownloadable'), true),
        status: 'ACTIVE',
        uploadedBy: user.id,
        publishedAt: new Date(),
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importStudents({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const isBranchAdmin = user.role === 'BRANCH_ADMIN';
  const userBranchId = resolveUserBranchId(user);
  const defaultSecHash = await bcrypt.hash('LearnStudyCenter', 10);

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const fullName = val(row, 'fullName', 'name', 'studentName');
    const email = val(row, 'email', 'emailId').toLowerCase();
    const mobile = val(row, 'mobile', 'phone', 'mobileNo').replace(/\D/g, '').slice(-10);

    if (!fullName || !email || !mobile) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: 'fullName', 'email', and 'mobile' are required.` });
      continue;
    }

    const existingEmail = await prisma.user.findUnique({ where: { email } });
    if (existingEmail) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Email '${email}' already registered.` });
      continue;
    }

    const aadhaarRaw = val(row, 'aadhaarNo', 'aadhaar').replace(/\D/g, '');
    if (aadhaarRaw) {
      if (aadhaarRaw.length !== 12) {
        skippedCount++;
        errors.push({ row: rowNo, message: `Row ${rowNo}: Aadhaar must be exactly 12 digits.` });
        continue;
      }
      const dupAadhaar = await prisma.studentProfile.findFirst({ where: { aadhaarNo: aadhaarRaw } });
      if (dupAadhaar) {
        skippedCount++;
        errors.push({ row: rowNo, message: `Row ${rowNo}: Aadhaar '${aadhaarRaw}' already registered.` });
        continue;
      }
    }

    const branchObj = lookups.findBranch(val(row, 'branchCode', 'branchName'), defaults.branchId);
    const branchId = isBranchAdmin ? userBranchId : (branchObj?.id || null);
    const courseObj = lookups.findCourse(val(row, 'courseCode', 'courseName'), defaults.courseId);
    const batchObj = lookups.findBatch(val(row, 'batchCode', 'batchName'));
    const validBatchId = batchObj && (!courseObj || batchObj.courseId === courseObj.id) ? batchObj.id : null;

    const approvalRaw = val(row, 'approvalStatus', 'status').toUpperCase();
    const approvalStatus = approvalRaw === 'PENDING' ? 'PENDING' : 'APPROVED';
    const rawPassword = val(row, 'password') || 'Student@123';
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const studentId = await generateStudentId();
    const dob = parseFlexibleDate(val(row, 'dateOfBirth', 'dob'));

    const createdProfile = await prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          role: 'STUDENT',
          status: approvalStatus,
          branchId,
        },
      });

      const profile = await tx.studentProfile.create({
        data: {
          userId: createdUser.id,
          studentId,
          fullName,
          fatherName: val(row, 'fatherName') || null,
          motherName: val(row, 'motherName') || null,
          mobile,
          dateOfBirth: dob,
          gender: val(row, 'gender') || null,
          address: val(row, 'address') || null,
          aadhaarNo: aadhaarRaw || null,
          securityQuestion: 'Registered via Institutional Bulk Import',
          securityAnswerHash: defaultSecHash,
          approvalStatus,
          approvedBy: approvalStatus === 'APPROVED' ? user.id : null,
          approvedAt: approvalStatus === 'APPROVED' ? new Date() : null,
          branchId,
          classLevel: val(row, 'classLevel', 'class') || (defaults.classLevel || null),
          courseId: courseObj?.id || null,
          batchId: validBatchId,
        },
      });

      if (courseObj) {
        await tx.studentEnrollment.create({
          data: {
            studentId: profile.id,
            courseId: courseObj.id,
            batchId: validBatchId,
            status: 'ACTIVE',
          },
        });
      }
      return profile;
    });

    createdIds.push(createdProfile.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importUsers({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const isAdmin = user.role === 'ADMIN';
  const isBranchAdmin = user.role === 'BRANCH_ADMIN';
  const userBranchId = resolveUserBranchId(user);

  const allowedRoles = isSuperAdmin
    ? ['TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF', 'BRANCH_ADMIN', 'ADMIN']
    : isAdmin
    ? ['TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF', 'BRANCH_ADMIN']
    : ['TEACHER', 'EXAM_CONTROLLER', 'BRANCH_STAFF'];

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const fullName = val(row, 'fullName', 'name');
    const email = val(row, 'email', 'emailId').toLowerCase();
    const role = (val(row, 'role') || defaults.role || 'TEACHER').toUpperCase();

    if (!fullName || !email) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: 'fullName' and 'email' are required.` });
      continue;
    }
    if (!allowedRoles.includes(role)) {
      skippedCount++;
      errors.push({
        row: rowNo,
        message: `Row ${rowNo}: Role '${role}' is not allowed for your access level.`,
      });
      continue;
    }

    const dup = await prisma.user.findUnique({ where: { email } });
    if (dup) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Email '${email}' already exists.` });
      continue;
    }

    const branchObj = lookups.findBranch(val(row, 'branchCode', 'branchName'), defaults.branchId);
    const branchId = isBranchAdmin ? userBranchId : (branchObj?.id || null);

    if ((role === 'BRANCH_ADMIN' || role === 'BRANCH_STAFF') && !branchId) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Role '${role}' requires a valid branchCode.` });
      continue;
    }

    const rawPassword = val(row, 'password') || 'Staff@1234';
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const statusRaw = val(row, 'status').toUpperCase();
    const status = statusRaw === 'PENDING' ? 'PENDING' : 'APPROVED';
    const mobile = val(row, 'mobile', 'phone') || null;
    const designation = val(row, 'designation') || null;
    const department = val(row, 'department') || null;

    const created = await prisma.$transaction(async (tx) => {
      const u = await tx.user.create({
        data: {
          email,
          passwordHash,
          role,
          status,
          branchId,
        },
      });

      if (role === 'TEACHER' || role === 'EXAM_CONTROLLER') {
        const tp = await tx.teacherProfile.create({
          data: { userId: u.id, branchId, fullName, mobile, designation, department },
        });
        if (branchId) {
          await tx.teacherBranchAssignment.create({
            data: { teacherId: tp.id, branchId, isPrimary: true },
          });
        }
      } else if (role === 'BRANCH_STAFF') {
        await tx.staffProfile.create({
          data: { userId: u.id, branchId, fullName, mobile, designation, department },
        });
      } else {
        await tx.adminProfile.create({
          data: { userId: u.id, fullName, mobile, roleTitle: designation || role },
        });
      }

      return u;
    });

    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importOnlineClasses({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const isSuperOrAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user.role);
  const userBranchId = resolveUserBranchId(user);

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const title = val(row, 'title', 'classTitle');
    const meetingLink = val(row, 'meetingLink', 'meetingUrl', 'url', 'link');
    const scheduledAt = parseFlexibleDate(val(row, 'scheduledAt', 'dateTime'));

    if (!title || !meetingLink || !scheduledAt) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: 'title', 'meetingLink', and valid 'scheduledAt' are required.` });
      continue;
    }

    const description = val(row, 'description', 'agenda') || null;
    if (!analyzeLinkSafety(meetingLink).safe || (description && inspectValueForVulgarLinks(description, false))) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Rejected — vulgar or inappropriate link detected.` });
      continue;
    }

    const courseObj = lookups.findCourse(val(row, 'courseCode', 'courseName'), defaults.courseId);
    const branchObj = lookups.findBranch(val(row, 'branchCode', 'branchName'), defaults.branchId);
    const branchId = isSuperOrAdmin ? (branchObj?.id || null) : userBranchId;
    const batchObj = lookups.findBatch(val(row, 'batchCode', 'batchName'));

    const created = await prisma.onlineClass.create({
      data: {
        title,
        description,
        meetingLink,
        scheduledAt,
        durationMinutes: Math.max(10, parseIntSafe(val(row, 'durationMinutes'), 60)),
        unlockBeforeMinutes: Math.max(0, parseIntSafe(val(row, 'unlockBeforeMinutes'), 5)),
        courseId: courseObj?.id || null,
        batchId: batchObj?.id || null,
        branchId,
        targetMode: 'FILTERED',
        instructorName: val(row, 'instructorName', 'teacherName') || null,
        status: 'SCHEDULED',
        createdBy: user.id,
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importSubscriptionPlans({ rows }) {
  await ensurePricingSchema();
  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const name = val(row, 'name', 'planName');
    const code = val(row, 'code', 'planCode').toUpperCase();
    const price = parseNum(val(row, 'price'), -1);
    const durationDays = parseIntSafe(val(row, 'durationDays', 'days'), 0);

    if (!name || !code || price < 0 || durationDays <= 0) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: 'name', 'code', valid 'price', and positive 'durationDays' are required.` });
      continue;
    }

    const dup = await prisma.subscriptionPlan.findUnique({ where: { code } });
    if (dup) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Plan code '${code}' already exists.` });
      continue;
    }

    const extPricing = parseExtendedPricing({
      originalPrice: val(row, 'originalPrice', 'mrp', 'strikethroughPrice'),
      customPriceLabel: val(row, 'customPriceLabel', 'extraPriceLabel'),
      customPriceAmount: val(row, 'customPriceAmount', 'extraPriceAmount'),
      showCustomPrice: val(row, 'showCustomPrice'),
    });
    if (extPricing.error) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: ${extPricing.error}` });
      continue;
    }

    const statusRaw = val(row, 'status').toUpperCase();
    const created = await prisma.subscriptionPlan.create({
      data: {
        name,
        code,
        price,
        ...extPricing.data,
        durationDays,
        maxExams: Math.max(1, parseIntSafe(val(row, 'maxExams'), 100)),
        badge: val(row, 'badge') || null,
        hasNotesAccess: parseBool(val(row, 'hasNotesAccess'), true),
        features: val(row, 'features') || null,
        description: val(row, 'description') || null,
        status: statusRaw === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importCoupons({ rows, defaults, user }) {
  await ensureCouponSchema();
  const lookups = await buildLookupMaps();
  const isBranchAdmin = user.role === 'BRANCH_ADMIN';
  const userBranchId = resolveUserBranchId(user);

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const courseObj = lookups.findCourse(val(row, 'courseCode', 'courseName'), defaults.courseId);
    const discountType = (val(row, 'discountType') || 'PERCENTAGE').toUpperCase();
    const discountValue = parseNum(val(row, 'discountValue', 'amount'), 0);

    if (!courseObj || !['PERCENTAGE', 'FIXED'].includes(discountType) || discountValue <= 0) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Valid Course, 'discountType' (PERCENTAGE/FIXED), and positive 'discountValue' required.` });
      continue;
    }
    if (discountType === 'PERCENTAGE' && discountValue > 100) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Percentage discount cannot exceed 100%.` });
      continue;
    }
    if (isBranchAdmin && courseObj.scope !== 'GLOBAL' && courseObj.branchId !== userBranchId) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Access denied for course outside your branch.` });
      continue;
    }

    const branchId = isBranchAdmin ? userBranchId : (courseObj.scope === 'BRANCH' ? courseObj.branchId : null);
    const scope = branchId ? 'BRANCH' : 'GLOBAL';

    const existingSameDiscount = await prisma.coupon.findFirst({
      where: {
        courseId: courseObj.id,
        branchId,
        discountType,
        discountValue,
        status: 'ACTIVE',
      },
    });
    if (existingSameDiscount) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Active identical discount coupon (${existingSameDiscount.code}) already exists for ${courseObj.name}.` });
      continue;
    }

    let code = val(row, 'code', 'couponCode').toUpperCase();
    if (code) {
      const codeDup = await prisma.coupon.findUnique({ where: { code } });
      if (codeDup) {
        skippedCount++;
        errors.push({ row: rowNo, message: `Row ${rowNo}: Coupon code '${code}' already exists.` });
        continue;
      }
    } else {
      code = await generateUniqueCouponCode(courseObj.code);
    }

    const created = await prisma.coupon.create({
      data: {
        code,
        courseId: courseObj.id,
        branchId,
        scope,
        discountType,
        discountValue,
        maxUses: Math.max(1, parseIntSafe(val(row, 'maxUses', 'totalUses'), 10)),
        usedCount: 0,
        maxUsesPerUser: Math.max(1, parseIntSafe(val(row, 'maxUsesPerUser'), 1)),
        expiresAt: parseFlexibleDate(val(row, 'expiresAt', 'validUntil')),
        note: val(row, 'note') || null,
        status: 'ACTIVE',
        createdById: user.id,
        createdByRole: user.role,
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importPosts({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const isSuperOrAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user.role);
  const userBranchId = resolveUserBranchId(user);

  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const title = val(row, 'title', 'headline');
    const content = val(row, 'content', 'message', 'body');

    if (!title || !content) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: 'title' and 'content' are required.` });
      continue;
    }
    if (inspectValueForVulgarLinks(`${title} ${content}`, false)) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Rejected — vulgar or inappropriate link detected.` });
      continue;
    }

    const branchObj = lookups.findBranch(val(row, 'branchCode', 'branchName'), defaults.branchId);
    const scope = isSuperOrAdmin
      ? (val(row, 'scope').toUpperCase() === 'BRANCH' || branchObj ? 'BRANCH' : 'GLOBAL')
      : 'BRANCH';
    const branchId = isSuperOrAdmin ? (scope === 'BRANCH' ? (branchObj?.id || null) : null) : userBranchId;
    const statusRaw = val(row, 'status').toUpperCase();

    const created = await prisma.post.create({
      data: {
        title,
        slug: makeUniqueSlug(title),
        content,
        category: (val(row, 'category') || 'ANNOUNCEMENT').toUpperCase(),
        scope,
        branchId,
        authorId: user.id,
        showOnPublicFrontend: parseBool(val(row, 'showOnPublicFrontend'), false),
        displayMode: val(row, 'displayMode').toUpperCase() === 'TIME_INTERVAL' ? 'TIME_INTERVAL' : 'EVERY_LOGIN',
        status: ['ACTIVE', 'DRAFT', 'ARCHIVED'].includes(statusRaw) ? statusRaw : 'ACTIVE',
        publishedAt: new Date(),
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importBranches({ rows, user }) {
  let importedCount = 0;
  let skippedCount = 0;
  const errors = [];
  const createdIds = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const name = val(row, 'name', 'branchName');
    if (!name) {
      skippedCount++;
      errors.push({ row: rowNo, message: `Row ${rowNo}: Branch 'name' is required.` });
      continue;
    }

    const reqCode = val(row, 'branchCode', 'code');
    if (reqCode) {
      const existing = await prisma.branch.findUnique({ where: { branchCode: reqCode.toUpperCase() } });
      if (existing) {
        skippedCount++;
        errors.push({ row: rowNo, message: `Row ${rowNo}: Branch code '${reqCode.toUpperCase()}' already exists.` });
        continue;
      }
    }

    const branchCode = await generateUniqueBranchCode(prisma, reqCode);
    const registrationId = await generateBranchRegistrationId();
    const bType = val(row, 'branchType', 'type').toUpperCase() === 'VIRTUAL' ? 'VIRTUAL' : 'PHYSICAL';
    const statusRaw = val(row, 'status').toUpperCase();

    const created = await prisma.branch.create({
      data: {
        name,
        branchCode,
        registrationId,
        branchType: bType,
        slug: makeUniqueSlug(name),
        email: val(row, 'email') || null,
        phone: val(row, 'phone', 'mobile') || null,
        address: val(row, 'address') || null,
        city: val(row, 'city') || null,
        district: val(row, 'district') || null,
        state: val(row, 'state') || null,
        postalCode: val(row, 'postalCode', 'pincode') || null,
        status: statusRaw === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
        createdBy: user.id,
      },
    });
    createdIds.push(created.id);
    importedCount++;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

async function importOmrAnswerKeys({ rows, defaults, user }) {
  const lookups = await buildLookupMaps();
  const grouped = new Map();
  let skippedCount = 0;
  const errors = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowNo = row._rowNumber || i + 2;
    const questionNumber = parseIntSafe(val(row, 'questionNumber', 'qNo', 'qNumber'), 0);
    const correctOption = val(row, 'correctOption', 'answer', 'correct').toUpperCase();
    const tplObj = lookups.findOmrTemplate(val(row, 'templateCode', 'templateName'), defaults.templateId);

    if (questionNumber <= 0 || !['A', 'B', 'C', 'D'].includes(correctOption) || !tplObj) {
      skippedCount++;
      errors.push({
        row: rowNo,
        message: `Row ${rowNo}: Positive 'questionNumber', valid 'correctOption' (A/B/C/D), and OMR Template required.`,
      });
      continue;
    }

    const examObj = lookups.findExam(val(row, 'examCode', 'examTitle'), defaults.examId);
    const qSet = (val(row, 'questionSet', 'set') || defaults.questionSet || 'A').toUpperCase();
    const keyName = val(row, 'keyName', 'name') || defaults.keyName || `Master Answer Key - Set ${qSet}`;
    const groupKey = `${tplObj.id}:${examObj?.id || 'null'}:${qSet}`;

    if (!grouped.has(groupKey)) {
      grouped.set(groupKey, {
        templateId: tplObj.id,
        examId: examObj?.id || null,
        questionSet: qSet,
        name: keyName,
        items: [],
      });
    }
    grouped.get(groupKey).items.push({
      questionNumber,
      correctOption,
      marks: parseNum(val(row, 'marks'), 1.0),
      negativeMarks: parseNum(val(row, 'negativeMarks'), 0.25),
    });
  }

  let importedCount = 0;
  const createdIds = [];

  for (const grp of grouped.values()) {
    const dedupMap = new Map();
    for (const item of grp.items) {
      dedupMap.set(item.questionNumber, item);
    }
    const cleanItems = Array.from(dedupMap.values());

    const existing = await prisma.oMRAnswerKey.findFirst({
      where: {
        templateId: grp.templateId,
        examId: grp.examId,
        questionSet: grp.questionSet,
      },
    });

    const record = await prisma.$transaction(async (tx) => {
      if (existing) {
        await tx.oMRAnswerKeyItem.deleteMany({ where: { answerKeyId: existing.id } });
        await tx.oMRAnswerKeyItem.createMany({
          data: cleanItems.map((it) => ({ answerKeyId: existing.id, ...it })),
        });
        return tx.oMRAnswerKey.update({
          where: { id: existing.id },
          data: { name: grp.name, updatedAt: new Date() },
        });
      }
      const created = await tx.oMRAnswerKey.create({
        data: {
          templateId: grp.templateId,
          examId: grp.examId,
          questionSet: grp.questionSet,
          name: grp.name,
          createdBy: user.id,
        },
      });
      await tx.oMRAnswerKeyItem.createMany({
        data: cleanItems.map((it) => ({ answerKeyId: created.id, ...it })),
      });
      return created;
    });

    createdIds.push(record.id);
    importedCount += cleanItems.length;
  }

  return { totalRows: rows.length, importedCount, skippedCount, errors, createdIds };
}

const ENTITY_HANDLERS = {
  questions: importQuestions,
  exams: importExams,
  courses: importCourses,
  'curriculum-classes': importCurriculumClasses,
  'curriculum-subjects': importCurriculumSubjects,
  'curriculum-chapters': importCurriculumChapters,
  materials: importMaterials,
  students: importStudents,
  users: importUsers,
  'online-classes': importOnlineClasses,
  plans: importSubscriptionPlans,
  coupons: importCoupons,
  posts: importPosts,
  branches: importBranches,
  'omr-answer-keys': importOmrAnswerKeys,
};

async function executeBulkImport({
  entityType,
  buffer,
  fileName,
  fallbackText,
  explicitRows,
  defaults = {},
  user,
  req,
}) {
  const def = getSectionDefinition(entityType);
  if (!def) {
    const err = new Error(`Unsupported bulk upload section '${entityType}'.`);
    err.statusCode = 400;
    throw err;
  }

  if (!def.roles.includes(user.role)) {
    const err = new Error(`Forbidden. Role '${user.role}' cannot bulk import '${def.label}'.`);
    err.statusCode = 403;
    throw err;
  }

  let rows = Array.isArray(explicitRows) ? explicitRows : [];
  let sourceFormat = Array.isArray(explicitRows) ? 'json' : 'csv';

  if (!Array.isArray(explicitRows) || explicitRows.length === 0) {
    const parsed = parseSpreadsheetUpload({ buffer, fileName, fallbackText });
    rows = parsed.rows;
    sourceFormat = parsed.format;
  }

  if (!rows || rows.length === 0) {
    const err = new Error('No data rows found. Fill at least one row below the header row before uploading.');
    err.statusCode = 400;
    err.code = 'EMPTY_UPLOAD';
    throw err;
  }

  const handler = ENTITY_HANDLERS[def.key];
  const result = await handler({ rows, defaults, user });

  await recordAudit({
    actorId: user.id,
    actorName: user.email,
    actorRole: user.role,
    branchId: resolveUserBranchId(user),
    action: 'BULK_SPREADSHEET_IMPORTED',
    entityType: def.key.toUpperCase(),
    afterState: {
      section: def.key,
      format: sourceFormat,
      totalRows: result.totalRows,
      importedCount: result.importedCount,
      skippedCount: result.skippedCount,
    },
    req,
  });

  return {
    entityType: def.key,
    sectionLabel: def.label,
    format: sourceFormat,
    ...result,
  };
}

module.exports = {
  SECTION_DEFINITIONS,
  getSectionDefinition,
  getSectionsForRole,
  buildSectionTemplate,
  previewBulkRows,
  executeBulkImport,
  buildQuestionPayload,
};
