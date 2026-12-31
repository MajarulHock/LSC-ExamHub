# LSC ExamHub — Security & Proctoring Architecture Specification

## 1. Authoritative Security Paradigm

LSC ExamHub operates under a zero-trust model regarding client runtime environments:
- **No Client Calculations**: Examination duration, remaining time, pass/fail thresholds, and final scores are calculated exclusively on the server.
- **Strict Answer Concealment**: Answer keys (`QuestionOption.isCorrect`) and pedagogical explanations (`Question.explanation`) are stripped from payloads delivered to students during active exam sessions.
- **Server Clock Authority**: The remaining exam timer is synchronized to the database `expiresAt` timestamp. Client system clock alterations do not affect evaluation or timeout triggers.

---

## 2. Anti-Cheat Engine & Proctored Execution

The exam room incorporates multi-layered forensic monitoring:
```
[ Candidate Browser ]
       │
       ├── Fullscreen Change Event ───────▶ Logged to Attempt Events
       ├── Window Blur / Tab Switch ──────▶ Logged to Attempt Events
       ├── Clipboard (Copy/Cut/Paste) ────▶ Prevented & Logged
       ├── Context Menu (Right Click) ────▶ Prevented
       └── DevTools Keybindings ──────────▶ Intercepted & Blocked
```

### 2.1 Tab Switch & Focus Monitoring
- When a candidate switches tabs or minimizes the window, the browser fires `visibilitychange` and `blur` events.
- An immediate non-dismissible warning modal is displayed to the student, and an event is posted to `/api/v1/attempts/:id/events`.
- The backend tracks the cumulative violation count. If violations exceed the configured threshold (e.g. 3 violations), the exam engine automatically terminates the attempt with status `TERMINATED_VIOLATION`.

### 2.2 Forced Fullscreen Lockdown
- Prior to rendering questions, candidates must agree to enter full-screen mode.
- If full-screen is exited prematurely, a full-screen recovery banner covers the question panel until re-engaged.

---

## 3. Authentication & Access Governance

### 3.1 Password Security
- Passwords are encrypted using **bcrypt** with a cost factor of 10 salt rounds.
- Passwords are never stored in plaintext and never logged in server outputs or audit events.

### 3.2 JWT Token Strategy
- **Access Token**: Short-lived JWT (15 minutes) containing `{ id, email, role }` sent as a Bearer token in the `Authorization` header.
- **Refresh Token**: Long-lived JWT (7 days) stored securely in an `httpOnly`, `SameSite=Lax` cookie, preventing XSS-based credential extraction.
- **Role-Based Access Control (RBAC)**: Route-level middleware enforces strict authorization:
  - `SUPER_ADMIN`: Unrestricted global system access.
  - `ADMIN`: Institutional management, financial verification, course authoring.
  - `EXAM_CONTROLLER`: Examination scheduling, live proctoring, retake arbitration.
  - `TEACHER`: Curriculum content, question banking, subjective grading.
  - `STUDENT`: Enrolled courses, notes LMS, exam room, personal scorecards.

---

## 4. Append-Only Tamper-Resistant Audit Trail

All critical administrative, financial, and examination events trigger persistent audit records via `auditService.js`:
- `actorId`, `actorName`, `actorRole`: Who performed the action.
- `action`: Canonical action identifier (e.g. `PAYMENT_VERIFIED`, `EXAM_SUBMITTED`, `RETAKE_APPROVED`).
- `entityType` & `entityId`: Target resource affected.
- `beforeState` & `afterState`: Serialized JSON diff snapshots capturing previous and new data.
- `ipAddress` & `userAgent`: Network origin forensics.

---

## 5. Network & Infrastructure Defenses

- **Rate Limiting**: Configured with `express-rate-limit` to prevent brute-force credential cracking (10 requests per 15 min on auth routes) and DDoS on public API routes (300 requests per 15 min).
- **HTTP Header Hardening**: Secured via `helmet` to mitigate clickjacking (`X-Frame-Options`), MIME sniffing (`X-Content-Type-Options`), and cross-site scripting.
- **SQL Injection Prevention**: Prisma ORM uses parameterized queries and prepared statements across all database interactions.
- **File Upload Restrictions**: Multer middleware strictly validates MIME types (`image/jpeg`, `image/png`, `application/pdf`) and enforces a 10MB payload size ceiling.

---

## 6. Branch Security Boundary & Inviolable IDOR Defense

### 6.1 The Branch Boundary as an Absolute Security Perimeter
In the Learn Study Center architecture, the branch boundary is treated as a hard security boundary:
- **Zero Trust on Client Parameters**: The system **never trusts** `req.body.branchId`, `req.query.branchId`, or `req.params.branchId` as proof of authorization. The authoritative branch scope is determined strictly from `req.user.branchId`.
- **Query Scoping**: Whenever a Branch Admin, Teacher, or Exam Controller queries resources, database queries are automatically scoped (`WHERE branchId = authenticatedUser.branchId`).
- **Singular Resource IDOR Protection**: Direct database ID requests (`/students/:id`, `/exams/:id`, `/payments/:id`, `/omr/:id`, `/results/:id`) perform server-side ownership verification. If the target resource belongs to Branch B and the requester belongs to Branch A, the server denies access with `403 Forbidden`.

### 6.2 Multi-Branch Audit Logging Actions
All branch lifecycle and administrative actions generate immutable audit log records with actor attribution, timestamp, and target branch:
- `BRANCH_CREATED`
- `BRANCH_UPDATED`
- `BRANCH_ACTIVATED`
- `BRANCH_SUSPENDED`
- `BRANCH_ADMIN_ASSIGNED`
- `BRANCH_ADMIN_REASSIGNED`
- `BRANCH_STUDENT_CREATED`
- `BRANCH_STUDENT_APPROVED`
- `BRANCH_TEACHER_ASSIGNED`
- `BRANCH_EXAM_CONTROLLER_ASSIGNED`
- `BRANCH_COURSE_CREATED`
- `BRANCH_EXAM_CREATED`
- `BRANCH_POST_CREATED`
- `BRANCH_PAYMENT_VERIFIED`
- `BRANCH_SUBSCRIPTION_ACTIVATED`

