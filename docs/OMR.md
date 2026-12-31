# Learn Study Center - OMR Generation & Checking System

## Overview
The **Learn Study Center OMR Subsystem** is an enterprise-grade Optical Mark Recognition (OMR) solution integrated into the Learn Study Center educational examination platform. It manages the complete OMR lifecycle from template authoring and deterministic A4 sheet generation to pure JavaScript optical mark scanning, server-side authoritative scoring, split-screen verification, and publication to the student portal.

---

## 1. System Architecture & Lifecycle

```
[Template Builder]
       ↓
[Coordinate Geometry & Registration Markers]
       ↓
[Answer Keys (Sets A, B, C, D)]
       ↓
[A4 Single-Page Sheet Generation (1–100Q)]
       ↓
[High-Precision Print Output]
       ↓
[Student Fills Exam Sheet]
       ↓
[Scan & Upload (JPG, PNG)]
       ↓
[Jimp Pure JS Optical Processing Engine]
       ↓
[Fiducial Marker Alignment & Perspective Scaling]
       ↓
[Bubble Darkness Intensity & Fill Ratio Analysis]
       ↓
[Confidence Calculation & Ambiguity Flagging]
       ↓
[Authoritative Server-Side Scoring Engine]
       ↓
[Dual-Panel Manual Review Studio (if flagged)]
       ↓
[OMR Result Publication to Student Portal & Analytics]
```

---

## 2. Technology Stack
- **Language**: JavaScript (ES6+), Strictly Node.js / React / Next.js (No TypeScript).
- **Backend**: Express.js, Prisma ORM, MySQL.
- **Image Processing**: `jimp` (100% Pure JavaScript, zero native C++ compilation or Python dependencies).
- **Frontend**: Next.js 14, Tailwind CSS, Lucide Icons, Vanilla CSS for print fidelity.

---

## 3. Database Schema

The subsystem extends the Prisma schema with dedicated models:

| Model | Table | Purpose |
| :--- | :--- | :--- |
| `OMRTemplate` | `omr_templates` | Template metadata, paper dimensions, question/option counts, student field toggles. |
| `OMRTemplateVersion` | `omr_template_versions` | **Immutable versioning** storing JSON coordinate geometry, bubble positions, and fiducial markers. |
| `OMRQuestion` | `omr_questions` | Coordinate positions `(x, y, width, height)` and question weights. |
| `OMROption` | `omr_options` | Coordinate positions `(x, y, width, height)` and bubble shapes. |
| `OMRAnswerKey` | `omr_answer_keys` | Answer keys tied to Exam, Template, and Question Set (`A`, `B`, `C`, `D`). |
| `OMRAnswerKeyItem` | `omr_answer_key_items` | Per-question correct option, positive marks, and negative penalties. |
| `OMRSheet` | `omr_sheets` | Printable sheets with unique codes (`LSC-OMR-2026-XXXXXX`) and barcodes. |
| `OMRScanUpload` | `omr_scans` | Scanned image records, MIME validation, detected student roll, and processing status. |
| `OMRAnswer` | `omr_answers` | Detected option, mark fill intensity %, confidence score, and verification status. |
| `OMRReview` | `omr_reviews` | Reviewer audit log, timestamps, and overall sheet verification approval. |
| `OMRCorrection` | `omr_corrections` | Individual answer adjustments with original value, corrected value, and reviewer reason. |
| `OMRResult` | `omr_results` | Authoritative evaluated score, correct/wrong counts, and foreign key to student `Result`. |
| `OMRSetting` | `omr_settings` | Configurable detection and scoring thresholds. |

---

## 4. Single-Page A4 Print Guarantee (1–100 Questions)

Standard A4 portrait height is 297mm (~1123px at 96 DPI). The system implements an adaptive multi-column density engine guaranteeing **strictly 1 page** in standard print dialogs:
- **76 to 100 Questions**: 5 columns (max 20 rows/column). Bubbles scaled to 12px, font size 8px, row padding 1px. Total matrix height: **~270px**.
- **41 to 75 Questions**: 4 columns (max 19 rows/column). Bubbles scaled to 13px. Total matrix height: **~265px**.
- **21 to 40 Questions**: 3 columns (max 14 rows/column). Bubbles scaled to 15px.
- **1 to 20 Questions**: 2 columns (max 10 rows/column). Bubbles scaled to 15px.

### Micro-Calibrated Vertical Heights:
- Academic Header: ~50px
- Candidate Box + 6-Digit Roll Grid: ~135px
- Instructions Bar: ~24px
- Invigilator & Candidate Signatures: ~42px
- Security Barcode & Footnotes: ~14px
- **Total Height for 100Q**: **~575px** out of **1123px** available (~51% of page height), leaving a **>490px safety margin**.

### Print Containment Rules:
- `@page { size: A4 portrait; margin: 4mm; }`
- `#omr-printable-sheet { max-height: 285mm !important; overflow: hidden !important; page-break-after: avoid !important; }`
- `html, body { height: 100% !important; max-height: 289mm !important; overflow: hidden !important; }`

---

## 5. Pure JavaScript Optical Mark Processing (`jimp`)

Located in [`backend/src/modules/omr/imageProcessing.service.js`](file:///j:/Learn%20Freelancer/ExamHub/ExamHub_Website/backend/src/modules/omr/imageProcessing.service.js):

1. **Preprocessing**: Converts scanned image to grayscale and enhances contrast (+25%).
2. **Fiducial Marker Detection**: Analyzes the 4 corner alignment squares (10mm x 10mm) to detect skew angle and page scale (`scaleX`, `scaleY`).
3. **Coordinate Transformation**: Normalizes scanned image coordinates to align with the immutable template version coordinate map.
4. **Bubble Fill Sampling**: Samples pixels within each bubble radius `(x, y, radius)`. Calculates perceived luminance darkness:
   $$\text{luminance} = 0.299R + 0.587G + 0.114B$$
   $$\text{darkness} = 1 - \text{luminance}$$
5. **Confidence & Ambiguity Analysis**:
   - `fill >= 45%`: Marked bubble.
   - `fill < 28%`: Blank bubble.
   - Dual marks with $|d_1 - d_2| \le 15\%$: Flagged as `MULTIPLE_MARK` (Confidence ~48%, sent to Manual Review).
   - Clear mark with high contrast delta: High confidence (90%–99%).

---

## 6. Server-Side Authoritative Scoring Engine

Located in [`backend/src/modules/omr/scoring.service.js`](file:///j:/Learn%20Freelancer/ExamHub/ExamHub_Website/backend/src/modules/omr/scoring.service.js):
- **Inputs**: Answer Key (Set A/B/C/D), Detected/Verified Answers, Marking Rules.
- **Rules**:
  - Correct Answer: $+ \text{marks}$ (default 1.0)
  - Wrong Answer: $- \text{negativeMarks}$ (default 0.25)
  - Blank: $0$ marks (or configured penalty)
  - Multiple Marks: $- \text{negativeMarks}$ (or zero)
- **Outputs**: `totalQuestions`, `correctAnswers`, `wrongAnswers`, `unanswered`, `multipleMarks`, `positiveMarks`, `negativeMarks`, `finalMarks`, `percentage`, `questionAnalysis`.

---

## 7. Student Portal Integration

When an authorized administrator clicks **"Publish Result"** in the Review Studio or Results tab:
1. The backend automatically creates or updates an `ExamAttempt` with `status: SUBMITTED` and `submissionReason: 'OMR'`.
2. It transactionally upserts the official `Result` record with `finalScore`, `percentage`, `grade`, `correctCount`, `wrongCount`, and `isPublished: true`.
3. The student immediately sees their official marks, grade, rank, and subject breakdown in `/student/results` and `/student/performance`!

---

## 8. REST API Reference (`/api/v1/omr`)

All routes require `Bearer <token>` authentication.

| Method | Endpoint | Authorized Roles | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/templates` | All Staff | List all OMR templates with latest versions |
| `POST` | `/templates` | Admin, Super Admin | Create new template and Version 1 |
| `GET` | `/templates/:id` | All Staff | Get template with questions and coordinates |
| `PUT` | `/templates/:id` | Admin, Super Admin | Update template metadata |
| `DELETE` | `/templates/:id` | Admin, Super Admin | Delete template (cascades versions, coordinates; unlinks scans) |
| `POST` | `/templates/:id/versions` | Admin, Super Admin | Publish new immutable template version |
| `GET` | `/templates/:id/versions` | All Staff | List versions for a template |
| `GET` | `/answer-keys` | All Staff | List answer keys filtered by exam/set |
| `POST` | `/answer-keys` | Admin, Super Admin | Create or update answer key for Set A/B/C/D |
| `DELETE` | `/answer-keys/:id` | Admin, Super Admin | Delete answer key and key items |
| `POST` | `/sheets/generate` | All Staff | Generate printable sheet with unique code |
| `POST` | `/sheets/bulk-generate` | All Staff | Bulk generate printable sheets for batches |
| `GET` | `/sheets` | All Staff | List recent printable sheets |
| `DELETE` | `/sheets/:id` | Admin, Super Admin | Delete sheet (foreign keys safely unlinked) |
| `POST` | `/upload` | All Staff | Upload scanned OMR image for optical processing |
| `GET` | `/processing/queue` | All Staff | Queue metrics (Queued, Processing, Review) |
| `GET` | `/scans` | All Staff | List all scans in review queue |
| `GET` | `/scans/:id` | All Staff | Full scan inspection details with image URL |
| `DELETE` | `/scans/:id` | Admin, Super Admin | Delete scan and recorded detected answers |
| `POST` | `/scans/:id/verify` | All Staff | Save reviewer corrections and approve sheet |
| `GET` | `/results` | All Staff | List all evaluated OMR results |
| `DELETE` | `/results/:id` | Admin, Super Admin | Delete evaluated OMR result |
| `POST` | `/results/:id/publish` | Admin, Super Admin | Publish score into student portal `Result` |
| `GET` | `/analytics` | All Staff | Batch summary & question-level difficulty index |
| `GET` | `/settings` | All Staff | Retrieve detection thresholds and scoring rules |
| `PUT` | `/settings` | Admin, Super Admin | Update thresholds and scoring configuration |

---

### Main Examination Results API
- `DELETE /api/v1/results/:id`: Delete any student exam result (`SUPER_ADMIN` and `ADMIN` only). Automatically unlinks associated `OMRResult` records and writes an immutable audit log (`RESULT_DELETED`).

---

## 9. Automated Testing

Run the automated integration test suites from the repository root:

```bash
# Complete lifecycle test
node scratch/test_omr_lifecycle.js

# Deletion, RBAC, and Audit verification test
node scratch/test_omr_deletion.js
```

The test suites verify:
1. Admin & Super Admin authentication
2. Template creation & versioning
3. Multi-set answer key mapping
4. Printable single-page A4 sheet generation
5. Jimp pure JavaScript optical mark analysis
6. Dual-panel review and manual corrections
7. Student portal result publishing & analytics
8. Role-Based Access Control (RBAC): Non-admin users are strictly blocked with `403 Forbidden`
9. Safe cascading deletions: Templates, Answer Keys, Sheets, Scans, OMR Results, and Main Student Results
10. Immutable audit logs for all administrative deletions (`RESULT_DELETED`, `OMR_TEMPLATE_DELETED`, `OMR_ANSWER_KEY_DELETED`, `OMR_SCAN_DELETED`, `OMR_RESULT_DELETED`, `OMR_SHEET_DELETED`)
