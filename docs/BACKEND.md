# LSC ExamHub — Backend Architecture & Service Documentation

## 1. Architecture Overview

The backend for LSC ExamHub is an enterprise-grade Express.js application designed with modular separation of concerns. It operates as the authoritative security boundary for all academic, financial, and examination operations.

```
backend/
├── prisma/
│   ├── schema.prisma                 # Normalized 25+ model relational schema
│   └── seed.js                       # Comprehensive development data seeding
├── src/
│   ├── config/
│   │   ├── database.js               # Prisma client singleton instance
│   │   └── env.js                    # Validated environment configuration
│   ├── middleware/
│   │   ├── auth.js                   # JWT verification & user attachment
│   │   ├── rbac.js                   # Role-based access control matrix
│   │   ├── rateLimiter.js            # General and auth brute-force limiters
│   │   ├── errorHandler.js           # Centralized exception formatter
│   │   └── upload.js                 # Multer storage configuration
│   ├── modules/
│   │   ├── auth/                     # Register, login, refresh, password reset
│   │   ├── students/                 # Student profiles, ID generation, status
│   │   ├── courses/                  # Courses, subjects, chapters, modules
│   │   ├── materials/                # Notes, syllabus PDFs, learning media
│   │   ├── subscriptions/            # Subscription plans, offline payment queue
│   │   ├── questions/                # Question bank, options, difficulty tags
│   │   ├── exams/                    # Exam configurations, security rules
│   │   ├── attempts/                 # Authoritative exam engine & autosave
│   │   ├── results/                  # Instant MCQ & subjective evaluation
│   │   ├── performance/              # Subject radar & aggregate analytics
│   │   ├── retakes/                  # Retake appeals & extra time allocation
│   │   ├── omr/                      # OMR sheet layout, scan engine & audit
│   │   ├── notifications/            # User alerts & institutional broadcasts
│   │   ├── audit/                    # Immutable audit log inspection
│   │   └── settings/                 # Global configuration & institution policy
│   ├── services/
│   │   └── auditService.js           # Append-only audit logger
│   ├── utils/
│   │   ├── idGenerator.js            # Sequential student IDs & payment refs
│   │   └── jwt.js                    # Access and refresh token generation
│   ├── app.js                        # Express application configuration
│   └── server.js                     # HTTP server startup & graceful shutdown
└── tests/
    └── run-tests.js                  # Automated integration test runner
```

---

## 2. Middleware Pipeline

Incoming requests traverse an ordered security and parsing pipeline:
1. **Helmet**: Sets HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`).
2. **CORS**: Enforces origin whitelisting (`http://localhost:3000`) with credentials enabled.
3. **Parsers**: `express.json({ limit: '10mb' })`, `express.urlencoded`, and `cookie-parser`.
4. **Rate Limiting**:
   - `generalLimiter`: 300 requests per 15-minute window for API routes.
   - `authLimiter`: 10 requests per 15-minute window for sensitive login/register routes.
5. **Static File Serving**: Serves verified documents and OMR scans from `/uploads`.
6. **Authentication (`auth.js`)**: Extracts and verifies Bearer JWT tokens, attaching `req.user` and active role profiles (`req.student`, `req.teacher`, etc.).
7. **Role-Based Access Control (`rbac.js`)**: Guard middleware comparing `req.user.role` against route permission arrays.
8. **Error Handling (`errorHandler.js`)**: Formats application exceptions into standardized JSON responses with error codes.

---

## 3. Authoritative Online Exam Engine

The exam attempt subsystem (`modules/attempts/`) provides bulletproof examination integrity:

### 3.1 Attempt Initialization (`POST /api/v1/exams/:id/start`)
- Verifies exam scheduling window (`startDate` <= `now` <= `endDate`).
- Confirms student subscription validity and course enrollment.
- Checks maximum allowed attempts and retake approval status.
- Calculates an exact server-side expiration timestamp: `expiresAt = now + (durationMinutes * 60 * 1000)`.
- Clones and shuffles exam questions into student attempt snapshots.
- Crucial Security Rule: **Correct option flags and explanations are stripped before delivering questions to the client.**

### 3.2 Real-Time Autosave (`POST /api/v1/attempts/:id/answers`)
- Validates that the attempt status is `IN_PROGRESS` and `now < expiresAt + 60s` (grace period).
- Upserts the student's selected option key or subjective text answer into the `StudentAnswer` table.
- Logs the timestamp of each selection for forensic timeline recreation.

### 3.3 Anti-Cheat Signal Logging (`POST /api/v1/attempts/:id/events`)
- Records proctoring events: `TAB_SWITCH`, `FULLSCREEN_EXIT`, `WINDOW_BLUR`, `COPY_ATTEMPT`.
- Increments attempt violation counter. If violations exceed `maxViolationsAllowed`, the engine triggers an automatic forced submission.

### 3.4 Submission & Evaluation (`POST /api/v1/attempts/:id/submit`)
- Enforces atomic submission inside a Prisma `$transaction`.
- Compares student answers against authoritative `QuestionOption.isCorrect` records.
- Calculates correct count, incorrect count, and unanswered count.
- Applies negative marking penalties (e.g. -0.25 per incorrect answer).
- Computes final score, percentage, and pass/fail determination.
- Automatically creates or updates the student's `Result` record.

---

## 4. OMR Processing Engine (`modules/omr/omrEngine.js`)

The backend incorporates an algorithmic OMR processing engine:
1. **Sheet Geometry Calculation**: Calculates normalized X/Y coordinates for 4 corner fiducial registration blocks, left/right timing tracks, candidate roll number grids, and multi-column bubble fields.
2. **Optical Bubble Density Scanning**: Analyzes brightness and fill-ratio metrics for each bubble (A, B, C, D).
3. **Statistical Confidence Rating**: Compares bubble fill density against background paper threshold. If the contrast ratio between the primary bubble and runner-up is ambiguous, the question is flagged with `isFlaggedForReview: true`.
4. **Dual-Panel Verification API**: Exposes endpoints (`GET /api/v1/omr/scans/:id` and `POST /api/v1/omr/scans/:id/verify`) allowing examiners to review high-res scans alongside detected markings and override ambiguous bubbles before finalizing grades.

---

## 5. Multi-Branch Architecture & Scoping Middleware

### 5.1 Branch Security Middleware (`middleware/branchScope.js`)
The branch boundary is an absolute security barrier. Server-side middleware guarantees multi-tenant isolation:
- **Authoritative Session Scoping**: The active branch is extracted strictly from the authenticated JWT session (`req.user.branchId`). Client-supplied branch headers, body attributes, or URL query parameters are never trusted for authorization.
- **Dynamic Branch Query Builder (`buildBranchWhere`)**: Transparently injects `{ branchId: user.branchId }` or `{ scope: 'BRANCH', branchId: user.branchId }` into all Prisma query filters for branch administrative roles.
- **IDOR Guard (`enforceBranchOwnership`)**: Intercepts singular resource requests (`GET /api/v1/students/:id`, `PATCH /api/v1/exams/:id`), retrieves the resource's owner branch from the database, and denies cross-branch access with a 403 Forbidden exception.

### 5.2 Branch Module API Endpoints (`modules/branches/`)
- `GET /api/v1/branches/public`: Public list of active institutional centers for registration.
- `GET /api/v1/branches`: Super Admin catalog of all branches with aggregate student, teacher, and exam metrics.
- `POST /api/v1/branches`: Super Admin provisioning of new branches with auto-slugification and unique branch codes.
- `GET /api/v1/branches/current`: Authenticated branch dashboard data and 18 operational KPIs for the calling Branch Admin.
- `GET /api/v1/branches/:id`: Branch 360° overview with tabbed resource rosters.
- `PATCH /api/v1/branches/:id`: Branch profile and working hours customization.
- `PATCH /api/v1/branches/:id/status`: Super Admin status lifecycle (`ACTIVE`, `INACTIVE`, `SUSPENDED`, `ARCHIVED`).
- `POST /api/v1/branches/:id/assign-admin`: Super Admin Branch Admin assignment/reassignment.
- `GET /api/v1/branches/:id/metrics`: Real-time operational metrics.
- `GET /api/v1/branches/:id/reports`: Branch-scoped analytical reports (`students`, `teachers`, `exams`, `courses`, `payments`, `subscriptions`, `performance`, `omr`).

### 5.3 Posts & Communication Module (`modules/posts/`)
- `GET /api/v1/posts`: Returns `GLOBAL` announcements + the user's specific `BRANCH` notices.
- `POST /api/v1/posts`: Branch Admin creates `BRANCH` posts; Super Admin creates `GLOBAL` or `BRANCH` notices.
- `PATCH /api/v1/posts/:id` & `DELETE /api/v1/posts/:id`: Cross-branch modification blocked by IDOR checks.

