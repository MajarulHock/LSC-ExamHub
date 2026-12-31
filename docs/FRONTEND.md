# LSC ExamHub — Frontend Architecture & UI Documentation

## 1. Overview & Technology Stack

The LSC ExamHub client-side application is engineered using modern, modular web standards:
- **Framework**: Next.js 14+ (App Router architecture)
- **Library**: React 18+ (Client & Server Components)
- **Styling**: Tailwind CSS 3.4+ & Custom SCSS Components
- **Icons**: Lucide React
- **Data Visualization**: Recharts (Line, Bar, Radar, and Area charts)
- **Language**: **100% Pure JavaScript (`.js` and `.jsx`) — Zero TypeScript**

---

## 2. Directory Structure

```
frontend/
├── app/                              # Next.js App Router root
│   ├── layout.js                     # Root HTML document, Google Fonts (Inter)
│   ├── page.js                       # Public landing page with hero, features & stats
│   ├── about/page.js                 # Institutional background & accreditation
│   ├── contact/page.js               # Inquiries & helpdesk contact form
│   ├── courses/page.js               # Public course catalog with filter & search
│   ├── pricing/page.js               # Subscription tiers & offline payment guide
│   ├── login/page.js                 # Authentication with demo role switcher
│   ├── register/page.js              # 4-step student admission wizard
│   ├── forgot-password/page.js       # 3-step security question account recovery
│   │
│   ├── student/                      # Protected Student Workspace
│   │   ├── layout.js                 # Student layout (Sidebar + Header + Guard)
│   │   ├── dashboard/page.js         # Enrollment stats, upcoming exams, quick links
│   │   ├── courses/page.js           # Enrolled courses & curriculum viewer
│   │   ├── materials/page.js         # Downloadable lecture notes & syllabus PDFs
│   │   ├── exams/page.js             # Available, scheduled & completed exam lists
│   │   ├── results/page.js           # Exam performance cards & score breakdown
│   │   ├── performance/page.js       # Subject-wise radar & progress charts
│   │   ├── subscription/page.js      # Active validity status & payment submission
│   │   ├── profile/page.js           # Student personal & academic profile editor
│   │   ├── notifications/page.js     # System alerts & retake approval notifications
│   │   └── support/page.js           # Institutional helpdesk & FAQs
│   │
│   ├── exam/                         # Authoritative Fullscreen Exam Engine
│   │   └── [examId]/
│   │       ├── instructions/page.js  # Candidate rules, duration, marking scheme
│   │       ├── system-check/page.js  # Camera, audio, browser, fullscreen diagnostic
│   │       ├── attempt/
│   │       │   └── [attemptId]/page.js # Core exam room with timer & question palette
│   │       └── submitted/page.js     # Final submission acknowledgement & scorecard
│   │
│   └── admin/                        # Administrative & Controller Workspace
│       ├── layout.js                 # Admin layout (Dark sidebar + Topbar + RBAC)
│       ├── dashboard/page.js         # Financial, student, and exam KPI widgets
│       ├── students/page.js          # Student directory, search, status toggles
│       ├── courses/page.js           # Course, subject, and chapter curriculum editor
│       ├── materials/page.js         # Digital study material upload & management
│       ├── questions/page.js         # Question bank authoring & filtering
│       ├── exams/page.js             # Exam scheduler, duration & passmark settings
│       ├── live-exams/page.js        # Real-time proctoring & active attempt monitor
│       ├── results/page.js           # Candidate scorecards & subjective evaluation
│       ├── retakes/page.js           # Retake request arbitration & extra time grant
│       ├── payments/page.js          # Manual offline fee & UPI verification queue
│       ├── omr/page.js               # OMR Suite (Builder, A4 Print, Upload, Dual Review)
│       ├── audit-logs/page.js        # Security audit log inspector & JSON diffs
│       └── settings/page.js          # System policies, branding & UPI configuration
│
├── components/                       # Reusable UI Primitives & Layout Elements
│   ├── ui/
│   │   ├── Badge.jsx                 # Status pills (Active, Pending, Verified, etc.)
│   │   ├── Button.jsx                # Accessible buttons with loading spinners & variants
│   │   ├── Card.jsx                  # Clean elevation surfaces & container cards
│   │   ├── Input.jsx                 # Accessible form fields with error helpers
│   │   ├── Modal.jsx                 # Accessible modal dialog with backdrop blur
│   │   └── Select.jsx                # Standardized dropdown selectors
│   ├── layout/
│   │   ├── PublicNavbar.jsx          # Public branding & navigation header
│   │   ├── PublicFooter.jsx          # Institutional footer & accreditation links
│   │   ├── StudentHeader.jsx         # Student workspace header with notification bell
│   │   ├── StudentSidebar.jsx        # Emerald-themed student navigation links
│   │   ├── AdminHeader.jsx           # Admin topbar with quick search & profile
│   │   └── AdminSidebar.jsx          # Dark slate administration navigation links
│   └── providers/
│       └── AppProviders.jsx          # Global React context provider wrapper
│
├── context/
│   └── AuthContext.jsx               # User session state, login/logout, JWT storage
├── lib/
│   └── api.js                        # Unified Axios/Fetch API client with interceptors
├── styles/
│   ├── globals.css                   # Tailwind imports & custom CSS variables
│   └── components.scss               # Specialized styles & print media queries
└── public/
    └── logo/
        └── logo.png                  # Official institutional logo asset
```

---

## 3. Global Authentication & State Management

### 3.1 AuthContext (`context/AuthContext.jsx`)
Provides reactive session state across the application:
- `user`: Authenticated user entity (`id`, `email`, `role`, `studentProfile`, etc.).
- `token`: Bearer JWT token persisted in `localStorage` for cross-tab continuity.
- `login(email, password)`: Authenticates against `/api/v1/auth/login`, stores credentials, and routes user to appropriate dashboard.
- `logout()`: Clears tokens, resets session state, and redirects to `/login`.
- `updateUser(newData)`: Synchronizes profile changes without requiring full re-login.

### 3.2 HTTP Client (`lib/api.js`)
Centralized wrapper around `fetch`:
- Automatically attaches `Authorization: Bearer <token>` from storage.
- Injects standard headers (`Content-Type: application/json`).
- Automatically handles multipart requests for image and file uploads.
- Intercepts 401 Unauthorized responses to trigger graceful session logout and redirect.

---

## 4. Authoritative Exam Engine Interface

The exam engine (`app/exam/[examId]/attempt/[attemptId]/page.js`) is constructed with strict security and anti-cheat mechanisms:
1. **Server-Synchronized Timer**: The countdown is bound to the server's calculated `expiresAt` timestamp, recalculating delta on every animation frame to prevent client clock manipulation.
2. **Instant Question Autosave**: Selecting an answer option triggers immediate background persistence to `/api/v1/attempts/:id/answers`. Visual question palette state updates in real-time (`Answered`, `Marked for Review`, `Unanswered`).
3. **Anti-Cheat Signal Listeners**:
   - `visibilitychange` & `window.onblur`: Tracks tab switches and displays non-dismissible warning dialogs.
   - `fullscreenchange`: Enforces full-screen mode; exiting prompts an immediate warning banner.
   - Disqualification: Reaching the configured violation limit (e.g. 3 tab switches) initiates automated auto-submission.
4. **Question Shuffling**: Questions and answer options are presented in randomized order per attempt.

---

## 5. OMR Suite & Dual-Panel Review UI

The administrative OMR suite (`app/admin/omr/page.js`) features four purpose-built tabs:
1. **Template Builder**: Configure paper size (A4), question capacity (20 to 100), options per question (4 or 5), and candidate identity fields.
2. **Printable Sheet Generator**: Renders pixel-calibrated A4 sheets with 4 corner optical fiducial blocks, left and right timing tracks, unique barcode sheet code, and bubble matrices. Supports direct browser printing via `@media print`.
3. **Scan Upload & Processing**: Drag-and-drop file upload connecting scanned OMR images with student records and exams. Runs the server-side optical bubble detection pipeline.
4. **Split-Screen Dual-Panel Review**:
   - **Left Panel**: High-resolution viewport of the scanned document with zoom in/out/reset controls.
   - **Right Panel**: Question-by-question confidence audit grid. Flagged low-confidence bubbles (<75%) are highlighted in amber. Administrators can override bubble selections with one click and commit verified results.

---

## 6. Multi-Branch Portal & User Interfaces

### 6.1 Persistent Institutional Branch Prominence
In compliance with organizational safety rules, the active administrative branch is rendered prominently throughout the portal:
- **Top Navigation Banner (`AdminHeader.jsx`)**: Displays an institutional badge (`[BRANCH NAME]` for Branch Admin; `[ORGANIZATION HQ (GLOBAL)]` for Super Admin).
- **Sidebar Identity (`AdminSidebar.jsx`)**: Header displays `LEARN STUDY CENTER` with the branch name highlighted directly underneath in emerald.
- **Context Indicator**: Super Admin entering a branch context is greeted with a dedicated notice: `SUPER ADMIN VIEWING: [BRANCH NAME]`.

### 6.2 Key Branch Screens
1. **Super Admin Branch Catalog (`/super-admin/branches`)**:
   - Aggregate KPIs: Total Branches, Active, Inactive, Suspended.
   - Comprehensive branch provisioning modal with automated slug and code generators.
   - Interactive data table with branch admin attributions and operational student/teacher counts.
   - In-place lifecycle controls (Activate, Deactivate, Suspend, Archive) and Admin Reassignment modal.
2. **Super Admin Branch 360° Overview (`/super-admin/branches/[id]`)**:
   - Multi-tabbed diagnostic inspector: Overview & Location, Enrolled Students, Staff & Faculty, Courses, Exams & OMR, Payments, Posts, and Security Audit Trail.
3. **Branch Admin Command Center (`/branch-admin/dashboard`)**:
   - High-impact header banner with branch code and status.
   - 18 live KPI cards spanning Admissions, Faculty, Examination status, OMR queue, Payment approvals, and Academic pass rates.
   - Fast-access action row (Admit Student, Create Course, Create Exam, Post Notice, Verify Payments, Branch Reports).
4. **Communications & Notice Board (`/admin/posts`)**:
   - Scoped notice creator supporting `GLOBAL` vs `BRANCH` visibility with category badges (`ANNOUNCEMENT`, `NOTICE`, `EVENT`, `EXAM_ANNOUNCEMENT`, `BRANCH_NEWS`).
5. **Branch Analytical Reports (`/admin/reports`)**:
   - 8 dedicated branch-scoped report views: Students, Teachers, Exams, Courses, Payments, Subscriptions, Performance, and OMR.
6. **Branch Profile & Settings (`/admin/branch-settings`)**:
   - Permitted local customization of address, contact numbers, email, working hours, and branding images, with core system identifiers locked.
7. **Student Registration Branch Selector (`/register`)**:
   - Public multi-branch dropdown in admission wizard allowing applicants to select their preferred local center during onboarding.

