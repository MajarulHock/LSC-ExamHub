# LSC ExamHub — Software Requirements Specification (SRS)
**Learn Study Center — Enterprise Educational & Examination Management Platform**  
**Document Version:** 1.0.0  
**Status:** Approved & Implemented  
**Classification:** Institutional Standard  

---

## 1. Introduction

### 1.1 Purpose
This document provides the definitive Software Requirements Specification (SRS) for **LSC ExamHub**, a high-integrity, full-stack educational management and examination platform engineered specifically for **Learn Study Center**. The system consolidates student enrollment, course curricula delivery, digital study material distribution, manual offline fee verification, question banking, an authoritative real-time online examination engine, instant MCQ scoring, subjective answer evaluation, graphical performance analytics, retake request governance, and a complete Optical Mark Recognition (OMR) suite for physical paper-based assessments.

### 1.2 Scope of the System
LSC ExamHub is built on a clean, unified modern stack:
- **Client Application**: Next.js 14+ (App Router), React 18, Tailwind CSS, Lucide React, and Recharts. Developed strictly in JavaScript (`.js` and `.jsx`) with **zero TypeScript**.
- **Application Server**: Node.js and Express.js REST API with modular controllers, input validation, robust RBAC, security headers, rate limiting, and centralized error handling.
- **Persistence Layer**: MySQL 8.0+ managed declaratively through Prisma ORM with strict referential integrity, foreign key cascades, unique constraints, and optimized indexes.
- **OMR Processing**: Hybrid physical-digital pipeline capable of generating calibrated A4 answer sheets with corner fiducial registration marks, optical timing tracks, bubble grid coordinates, and an intelligent brightness-contrast scanning engine with dual-panel human audit capabilities.

### 1.3 Target Audience & User Personas
1. **Super Administrator / Administrator**: Complete institutional governance, financial approval, course authoring, audit review, and system configuration.
2. **Exam Controller**: High-privilege examination management, proctoring monitor, live attempt force-submission, and retake arbitration.
3. **Teacher / Evaluator**: Question authoring, subjective answer grading, batch assignment, and student feedback.
4. **Student**: Course access, study material downloads, fee payment submission, exam taking with anti-cheat protection, instant result review, and performance analytics.

---

## 2. Overall Description

### 2.1 System Architecture Overview
The platform operates as a secure single-backend distributed web application:
```
[ Browser / Next.js Frontend ]
        │  (Axios / Fetch, Bearer JWT, CSRF-safe cookies)
        ▼
[ Node.js + Express REST API ] ─── [ Middlewares: Auth, RBAC, RateLimiter, Audit ]
        │
        ├── [ Authoritative Exam Engine (Server-side Timer, Anti-Cheat Event Stream) ]
        ├── [ OMR Engine (Geometry Calibrator, Bubble Density Scanner) ]
        └── [ Prisma ORM Client (Connection Pool) ]
                    │
                    ▼
            [ MySQL 8.0+ Database ]
```

### 2.2 Functional Modules
1. **Identity & Authentication**: Role-based access control, bcrypt salted passwords, stateless JWT tokens, refresh token rotation, and security-question account recovery.
2. **Student Admission & Profile**: Unique institutional Student ID generation (`LSC{YYYY}-{000000}`), profile completion tracking, academic history, and enrollment status.
3. **Course & Subject Curriculum**: Multi-tiered hierarchy: `Course -> Subject -> Chapter -> Module`.
4. **Notes & Study Material LMS**: Digital repository supporting PDF, DOCX, and external video links with enrollment/subscription gating.
5. **Subscription & Manual Payment Processing**: Tiered validity plans, offline UPI/Bank QR code payment submission, UTR transaction tracking, proof receipt upload, and one-click admin verification with automated subscription activation.
6. **Question Bank**: Rich MCQ (single choice, multiple choice) and Subjective questions, categorized by subject, chapter, and difficulty level (`EASY`, `MEDIUM`, `HARD`), with answer explanation protection.
7. **Authoritative Online Exam Engine**: Server-calculated duration and expiration timestamps, autosave on every option selection, anti-cheat signals (fullscreen enforcement, tab-switch monitoring, copy/paste interception), and automatic disqualification upon reaching violation thresholds.
8. **Evaluation & Result Processing**: Instant server-side MCQ evaluation with negative marking calculations, subjective manual grading dashboard, percentile rankings, and graphical analytics.
9. **Retake Appeal Governance**: Formal student retake request submission, reason justification, exam controller review, and compensatory time allocation.
10. **OMR Sheet Printing & Scanning Suite**: Calibrated A4 layout generator with corner fiducials and timing tracks, barcode sheet codes, optical density scanning engine, confidence score calculation, and split-screen manual review.
11. **Security & Audit Logs**: Append-only tamper-resistant ledger capturing actor, action, IP address, user agent, before-state, and after-state diffs.

---

## 3. Non-Functional Requirements

### 3.1 Security Requirements
- **Server Authoritative**: The client browser is treated as untrusted. Exam end times are enforced on the backend; answers submitted after the expiration window are automatically rejected.
- **Answer Key Concealment**: Neither correct options nor explanations are ever transmitted to the student client before an exam is officially submitted and evaluated.
- **Password Security**: Bcrypt with minimum 10 salt rounds. Plaintext passwords are never stored or logged.
- **API Protection**: Helmet HTTP security headers, CORS origin whitelisting, express-rate-limit brute-force throttling, and parameterized Prisma queries preventing SQL injection.

### 3.2 Reliability & Availability
- **Autosave Redundancy**: Every answer selection during an exam is persisted immediately via asynchronous REST calls with retry queues to survive momentary network drops.
- **Transactional Consistency**: Multi-table state mutations (e.g. payment approval + subscription creation, exam submission + score computation) execute within Prisma `$transaction` blocks.

### 3.3 Usability & Design
- **Theme**: Institutional emerald green (`#047857`), slate gray (`#0f172a`), and clean white surfaces.
- **Responsive Layout**: Fluid desktop, tablet, and mobile breakpoints using Tailwind CSS utility architecture.
- **Zero TypeScript**: Pure ECMAScript 2022+ (`.js` and `.jsx`) for seamless maintenance and maximum developer velocity.

---

## 4. Multi-Branch Organizational Architecture

### 4.1 Organizational Hierarchy
The platform establishes an institutional chain-of-command:
```
SUPER ADMIN
     ↓
  BRANCH
     ↓
BRANCH ADMIN
     ↓
BRANCH STAFF
     ↓
EXAM CONTROLLER
     ↓
TEACHER / FACULTY
     ↓
  STUDENT
```

### 4.2 Governance & Security Boundaries
1. **Super Admin Scope**: Global administrative authority across all branches, users, and organizational resources. Only Super Admin may provision, suspend, or archive branches.
2. **Branch Admin Scope**: Authoritative management strictly restricted to their assigned branch. A Branch Admin cannot view, modify, or infer another branch's private records.
3. **Branch Boundary Isolation**: All branch-owned entities (`Student`, `Teacher`, `ExamController`, `Staff`, `Course`, `Exam`, `Payment`, `Subscription`, `Result`, `OMR`, `Post`) are strictly bound to a `branchId`.
4. **Server-Side Authorization**: Branch authorization is computed authoritatively from the authenticated session context. Client-supplied branch parameters are never trusted.
5. **Global vs. Branch Content**: 
   - Super Admin publishes `GLOBAL` courses and announcements visible across all centers.
   - Branch Admin publishes `BRANCH`-scoped courses, exams, and announcements visible exclusively to their local branch members.

