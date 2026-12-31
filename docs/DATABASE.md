# LSC ExamHub — Database Architecture & Schema Specification

## 1. Relational Database Overview

LSC ExamHub utilizes **MySQL 8.0+** as its primary relational datastore, managed and queried via **Prisma ORM**. The schema is fully normalized (3NF), enforces referential integrity through foreign keys and cascading deletes/sets, and implements indexed lookups on all critical query paths (e.g. `studentId`, `examCode`, `paymentReference`).

---

## 2. Core Entities & Relationships

```
                     ┌──────────────────┐
                     │       User       │
                     └────────┬─────────┘
          ┌───────────────────┼───────────────────┐
          │                   │                   │
          ▼                   ▼                   ▼
┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐
│  StudentProfile  │ │  TeacherProfile  │ │   AdminProfile   │
└────────┬─────────┘ └──────────────────┘ └──────────────────┘
         │
         ├──────────────────────┬──────────────────────┐
         ▼                      ▼                      ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│StudentEnrollment │  │   Subscription   │  │     Payment      │
└────────┬─────────┘  └──────────────────┘  └──────────────────┘
         │
         ▼
┌──────────────────┐
│      Course      │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│     Subject      │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│     Chapter      │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐         ┌──────────────────┐
│     Question     │◀────────│   ExamQuestion   │
└────────┬─────────┘         └────────┬─────────┘
         │                            │
         ▼                            ▼
┌──────────────────┐         ┌──────────────────┐
│  QuestionOption  │         │       Exam       │
└──────────────────┘         └────────┬─────────┘
                                      │
                         ┌────────────┴────────────┐
                         ▼                         ▼
               ┌──────────────────┐      ┌──────────────────┐
               │   ExamAttempt    │      │   OMRTemplate    │
               └────────┬─────────┘      └────────┬─────────┘
                        │                         │
                        ▼                         ▼
               ┌──────────────────┐      ┌──────────────────┐
               │  StudentAnswer   │      │     OMRSheet     │
               └──────────────────┘      └────────┬─────────┘
                                                  │
                                                  ▼
                                         ┌──────────────────┐
                                         │  OMRScanUpload   │
                                         └────────┬─────────┘
                                                  │
                                                  ▼
                                         ┌──────────────────┐
                                         │    OMRAnswer     │
                                         └──────────────────┘
```

---

## 3. Entity Dictionary

### 3.1 Authentication & User Profiles
- `User`: Primary credentials table (`id`, `email`, `passwordHash`, `role`, `status`, `phone`, `avatarUrl`, `securityQuestion`, `securityAnswerHash`).
  - Roles: `SUPER_ADMIN`, `ADMIN`, `EXAM_CONTROLLER`, `TEACHER`, `STUDENT`.
  - Statuses: `ACTIVE`, `PENDING_VERIFICATION`, `SUSPENDED`, `INACTIVE`.
- `StudentProfile`: Extended student metadata (`studentId` unique identifier format `LSC{YYYY}-{000000}`, `fullName`, `guardianName`, `dateOfBirth`, `gender`, `qualification`, `address`).
- `TeacherProfile`: Faculty designation, department, and bio.
- `AdminProfile`: Administrative department and clearance level.

### 3.2 Academic Curriculum & Content
- `Course`: Program offerings (`title`, `slug`, `description`, `thumbnailUrl`, `price`, `isActive`).
- `Subject`: Academic disciplines linked to courses.
- `Chapter`: Sub-topics within subjects.
- `CourseModule`: Weekly / milestone module structure.
- `Batch`: Student cohorts with assigned teachers and session schedules.
- `StudentEnrollment`: Student course access permissions and validity dates.
- `CourseMaterial`: Digital assets (`title`, `materialType` [PDF, DOCX, VIDEO, LINK], `fileUrl`, `fileSize`, `isDownloadable`).

### 3.3 Subscriptions & Manual Payments
- `SubscriptionPlan`: Tiered membership definitions (`name`, `durationDays`, `price`, `featuresJson`).
- `Subscription`: Active student subscriptions with start/end timestamps and validity status.
- `Payment`: Manual fee records (`paymentReference` format `PAY-YYYYMMDD-XXXX`, `paymentMethod` [UPI, BANK_TRANSFER, CASH], `amount`, `transactionId` [UTR], `proofFile`, `status` [PENDING, VERIFIED, REJECTED], `verifiedBy`).

### 3.4 Question Bank & Examination Engine
- `Question`: Academic items (`questionText`, `questionType` [MCQ_SINGLE, MCQ_MULTIPLE, SUBJECTIVE], `difficulty` [EASY, MEDIUM, HARD], `defaultMarks`, `negativeMarks`, `explanation`).
- `QuestionOption`: Distractors and answer keys (`optionKey` [A, B, C, D], `optionText`, `isCorrect`).
- `Exam`: Assessment settings (`examCode`, `title`, `durationMinutes`, `passPercentage`, `shuffleQuestions`, `shuffleOptions`, `negativeMarking`, `negativeMarkValue`, `maxAttempts`, `startDate`, `endDate`).
- `ExamSecuritySetting`: Anti-cheat tolerances (`maxTabSwitches`, `requireFullscreen`, `blockCopyPaste`, `forceSubmitOnViolation`).
- `ExamAttempt`: Active candidate sessions (`attemptNumber`, `startedAt`, `expiresAt`, `submittedAt`, `status` [IN_PROGRESS, SUBMITTED, TIMED_OUT, TERMINATED_VIOLATION], `score`, `percentage`, `violationsCount`).
- `StudentAnswer`: Persisted answer choices (`selectedOptionKey`, `subjectiveAnswer`, `isCorrect`, `marksObtained`).
- `Result`: Official grading records (`rank`, `percentile`, `isPassed`, `pdfReportUrl`).
- `RetakeRequest`: Appeals for additional attempts (`reason`, `status` [PENDING, APPROVED, REJECTED], `extraTimeMinutes`).

### 3.5 Optical Mark Recognition (OMR)
- `OMRTemplate`: Sheet templates (`name`, `pageSize`, `questionsCount`, `optionsCount`, `layoutConfig` JSON).
- `OMRSheet`: Printable instances with unique `sheetCode` (format `OMR-{YYYY}-{000000}`).
- `OMRScanUpload`: Uploaded scanned answer sheets (`uploadedFile`, `processingStatus` [UPLOADED, PROCESSING, PROCESSED, REVIEW_REQUIRED, VERIFIED], `confidenceScore`, `rawDetectionsJson`).
- `OMRAnswer`: Question-level bubble detections (`detectedOption`, `confidence`, `isManualVerified`, `verifiedOption`).

### 3.6 Security & Governance
- `AuditLog`: Append-only security ledger (`actorId`, `actorName`, `actorRole`, `action`, `entityType`, `entityId`, `branchId`, `beforeState`, `afterState`, `ipAddress`, `userAgent`).
- `Notification`: In-app alerts (`title`, `message`, `type`, `link`, `branchId`, `isRead`).
- `SystemSetting`: Key-value application configurations (`key`, `value`, `isPublic`).

### 3.7 Multi-Branch Architecture Entities
- `Branch`: Physical and administrative learning center (`id`, `branchCode` [unique], `name`, `slug` [unique], `description`, `email`, `phone`, `alternatePhone`, `address`, `city`, `district`, `state`, `country`, `postalCode`, `logo`, `coverImage`, `openingDate`, `workingHours`, `status` [ACTIVE, INACTIVE, SUSPENDED, ARCHIVED], `adminUserId`, `createdBy`).
- `StaffProfile`: Branch administrative support personnel (`userId`, `branchId`, `department`, `designation`, `permissionsJson`, `isActive`).
- `TeacherBranchAssignment`: Multi-branch faculty allocation (`teacherId`, `branchId`, `isPrimary`, `role`, `assignedBy`).
- `Post`: Scoped communications and notice board (`id`, `branchId`, `authorId`, `title`, `slug`, `content`, `featuredImage`, `category`, `scope` [GLOBAL, BRANCH], `status` [DRAFT, ACTIVE, ARCHIVED], `publishedAt`).

#### Models Extended with `branchId` & Scope:
- `User`: Direct reference `branchId` linking user to primary institutional branch.
- `StudentProfile`: Primary branch assignment `branchId`.
- `TeacherProfile`: Primary branch assignment `branchId`.
- `Course`: Extended with `branchId` and `scope` (`GLOBAL` vs `BRANCH`).
- `Exam`: Extended with `branchId` and `scope` (`GLOBAL` vs `BRANCH`).
- `Payment`: Financial records bound to `branchId`.
- `Subscription`: Student memberships bound to `branchId`.
- `OMRTemplate`: Physical exam templates bound to `branchId`.
- `AuditLog`: Security audit entries stamped with `branchId`.

---

## 4. Database Migrations & Seeds

The schema is synchronized and populated via Prisma CLI:
```bash
# Push schema updates directly to MySQL
npx prisma db push

# Generate fresh Prisma Client bindings
npx prisma generate

# Execute baseline seed dataset
node prisma/seed.js
```

