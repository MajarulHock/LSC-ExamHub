# LSC ExamHub — Lifecycle State Machines & Workflow Specification

## 1. Examination Lifecycle State Machine

An examination moves through discrete administrative phases:

```
 ┌─────────────┐
 │    DRAFT    │  Exam authoring, question assignment & duration configuration
 └──────┬──────┘
        │ Admin publishes exam
        ▼
 ┌─────────────┐
 │  PUBLISHED  │  Visible in student portal calendar; countdown active
 └──────┬──────┘
        │ Clock reaches startDate
        ▼
 ┌─────────────┐
 │    LIVE     │  Active testing window; candidates can start attempts
 └──────┬──────┘
        │ Clock passes endDate or Admin closes
        ▼
 ┌─────────────┐
 │   CLOSED    │  No new attempts permitted; evaluation and grading active
 └──────┬──────┘
        │ All scores verified
        ▼
 ┌─────────────┐
 │  ARCHIVED   │  Finalized results, rankings & statistical analytics stored
 └─────────────┘
```

---

## 2. Student Attempt Lifecycle State Machine

Each student's interaction with an exam follows a strictly controlled state machine governed by the server timer and proctoring monitor:

```
 ┌─────────────┐
 │ NOT_STARTED │
 └──────┬──────┘
        │ Candidate clicks "Start Examination"
        │ POST /api/v1/exams/:id/start
        │ - Verifies enrollment & subscription
        │ - Sets expiresAt = now + duration
        │ - Shuffles questions & options
        ▼
 ┌─────────────┐
 │ IN_PROGRESS │◀──────────────────────────────┐
 └──────┬──────┘                               │
        │                                      │
        ├── Autosave Option Selected ──────────┘
        │   POST /api/v1/attempts/:id/answers
        │
        ├── Anti-Cheat Event Logged
        │   POST /api/v1/attempts/:id/events
        │   (Tab switches, blur, fullscreen exit)
        │
        ├── Candidate submits voluntarily
        │   POST /api/v1/attempts/:id/submit
        │   ──▶ [ SUBMITTED ]
        │
        ├── Server expiresAt threshold reached
        │   ──▶ [ TIMED_OUT ]
        │
        └── Violation count exceeds limit (e.g. >3 tab switches)
            ──▶ [ TERMINATED_VIOLATION ]
```

### Auto-Evaluation & Score Calculation Transition:
Upon entering `SUBMITTED`, `TIMED_OUT`, or `TERMINATED_VIOLATION`:
1. Server loads all `StudentAnswer` records for the attempt.
2. For each question, checks `QuestionOption.isCorrect`.
3. Positive marks applied for correct answers; negative marking deducted for wrong answers.
4. Total score, percentage, and pass/fail flag recorded on `ExamAttempt`.
5. Official `Result` row created.
6. If the exam includes subjective questions, status moves to `PENDING_MANUAL_EVALUATION` until faculty completes grading.

---

## 3. Retake Request Lifecycle

```
 ┌─────────────┐
 │   PENDING   │  Student submits appeal with justification & incident reason
 └──────┬──────┘
        │ Exam Controller / Admin reviews appeal
        │
        ├── Approved with compensatory time allocation
        │   POST /api/v1/retakes/:id/approve
        │   ──▶ [ APPROVED ]
        │       - New attempt entitlement granted
        │       - Student notified with bonus time allowance
        │
        └── Rejected according to academic policy
            POST /api/v1/retakes/:id/reject
            ──▶ [ REJECTED ]
                - Student notified with rejection explanation
```

---

## 4. Manual Payment & Subscription Lifecycle

```
 ┌─────────────┐
 │   PENDING   │  Student submits fee via UPI/Bank with UTR & receipt screenshot
 └──────┬──────┘
        │ Staff checks institutional merchant bank credit entry
        │
        ├── Transaction recognized in bank ledger
        │   POST /api/v1/payments/:id/verify
        │   ──▶ [ VERIFIED ]
        │       - Active Subscription automatically created
        │       - Student portal unlocked immediately
        │       - Notification dispatched
        │
        └── Transaction ID invalid / duplicate / uncredited
            POST /api/v1/payments/:id/reject
            ──▶ [ REJECTED ]
                - Student alerted to re-submit valid payment proof
```

---

## 5. OMR Processing & Audit Lifecycle

```
 ┌─────────────┐
 │  GENERATED  │  Unique sheet code generated with calibrated fiducials
 └──────┬──────┘
        │ Physical printing on A4 paper
        ▼
 ┌─────────────┐
 │   PRINTED   │  Candidate darkens bubbles using blue/black ballpoint pen
 └──────┬──────┘
        │ Sheet scanned and uploaded to server
        │ POST /api/v1/omr/upload
        ▼
 ┌─────────────┐
 │ PROCESSING  │  Grayscale normalization, fiducial alignment & bubble density scan
 └──────┬──────┘
        │
        ├── High Confidence Detection (>80% avg, no ambiguous marks)
        │   ──▶ [ PROCESSED ] ──▶ Final grades committed
        │
        └── Low Confidence or Ambiguous Marks (<75% density delta)
            ──▶ [ REVIEW_REQUIRED ]
                    │
                    ▼
            ┌──────────────────┐
            │ Dual-Panel Human │  Examiner reviews high-res scan and
            │  Review Console  │  adjusts bubble overrides
            └────────┬─────────┘
                     │ POST /api/v1/omr/scans/:id/verify
                     ▼
            ┌──────────────────┐
            │     VERIFIED     │  Grades committed and locked
            └──────────────────┘
```
