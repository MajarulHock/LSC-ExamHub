# LSC ExamHub — REST API Reference Specification

## 1. Global Conventions

- **Base URL**: `http://localhost:5000/api/v1`
- **Content-Type**: `application/json` (or `multipart/form-data` for file uploads)
- **Standard Success Envelope**:
```json
{
  "success": true,
  "message": "Operation completed successfully.",
  "data": { ... },
  "meta": { "page": 1, "limit": 25, "total": 100 }
}
```
- **Standard Error Envelope**:
```json
{
  "success": false,
  "message": "Descriptive error message.",
  "code": "ERROR_CODE_IDENTIFIER",
  "errors": [ ... ]
}
```

---

## 2. Authentication & Authorization

All protected routes require an HTTP header:
```
Authorization: Bearer <accessToken>
```

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register new student account |
| `POST` | `/auth/login` | Public | Authenticate user & issue tokens |
| `GET` | `/auth/me` | Authenticated | Retrieve current user profile |
| `POST` | `/auth/refresh-token`| Public | Rotate expired access token |
| `POST` | `/auth/logout` | Authenticated | Terminate user session |
| `POST` | `/auth/forgot-password`| Public | Step 1: Request recovery security question |
| `POST` | `/auth/reset-password` | Public | Step 2: Verify answer & set new password |

---

## 3. Student Management

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/students` | Admin / Staff | List registered students with pagination |
| `GET` | `/students/me` | Student | Get current student academic profile |
| `PUT` | `/students/me` | Student | Update student profile fields |
| `GET` | `/students/:id` | Admin / Staff | Get full student details by ID |
| `PATCH` | `/students/:id/status`| Admin | Update student account status (ACTIVE/SUSPENDED) |

---

## 4. Course Curriculum & Materials

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/courses` | Public / Auth | List available courses with subjects & chapters |
| `POST` | `/courses` | Admin | Create new course offering |
| `GET` | `/courses/:id` | Public / Auth | Get course details and syllabus outline |
| `PUT` | `/courses/:id` | Admin | Update course metadata and pricing |
| `DELETE`| `/courses/:id` | Admin | Delete course |
| `GET` | `/materials` | Enrolled / Staff | List downloadable notes and video links |
| `POST` | `/materials` | Teacher / Admin | Upload new course material |
| `DELETE`| `/materials/:id`| Teacher / Admin | Remove study material file |

---

## 5. Subscription & Offline Payment Verification

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/subscription-plans` | Public | List available subscription tiers |
| `GET` | `/subscriptions/my-status`| Student | Check active student subscription validity |
| `POST` | `/payments/submit` | Student | Submit manual payment with UTR and receipt |
| `GET` | `/payments` | Admin / Staff | List submitted payment queue |
| `POST` | `/payments/:id/verify` | Admin | Verify payment and activate subscription |
| `POST` | `/payments/:id/reject` | Admin | Reject invalid payment with explanation |

---

## 6. Question Bank

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/questions` | Teacher / Admin | List questions filtered by subject/difficulty |
| `POST` | `/questions` | Teacher / Admin | Create question with options and marking rules |
| `GET` | `/questions/:id` | Teacher / Admin | View full question details including answer key |
| `PUT` | `/questions/:id` | Teacher / Admin | Update question text, options, or explanation |
| `DELETE`| `/questions/:id` | Teacher / Admin | Remove question |

---

## 7. Authoritative Examination Engine

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/exams` | Auth | List upcoming, active, and past exams |
| `POST` | `/exams` | Admin / Controller | Schedule new exam with security settings |
| `GET` | `/exams/:id` | Auth | Get exam instructions and metadata |
| `POST` | `/exams/:id/start` | Student | Initialize attempt, calculate expiration & shuffle |
| `POST` | `/attempts/:id/answers` | Student | Real-time autosave question answer |
| `POST` | `/attempts/:id/events` | Student | Report anti-cheat event (tab switch, blur) |
| `POST` | `/attempts/:id/submit` | Student | Finalize attempt, trigger automated evaluation |

---

## 8. Results, Performance & Retakes

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/results` | Auth | List student results (Admin sees all, Student sees own) |
| `GET` | `/results/:id` | Auth | View detailed scorecard and answer review |
| `POST` | `/results/:id/grade-subjective`| Teacher / Admin | Grade subjective essay questions |
| `GET` | `/performance/my-analytics`| Student | Retrieve radar and historical performance metrics |
| `POST` | `/retakes/request` | Student | Submit retake appeal for an exam |
| `GET` | `/retakes` | Auth | List retake requests |
| `POST` | `/retakes/:id/approve` | Controller / Admin | Approve retake with extra compensatory time |
| `POST` | `/retakes/:id/reject` | Controller / Admin | Reject retake request with reason |

---

## 9. Optical Mark Recognition (OMR)

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/omr/templates` | Teacher / Admin | List configured OMR sheet templates |
| `POST` | `/omr/templates` | Admin | Create custom OMR layout template |
| `POST` | `/omr/generate` | Admin / Staff | Generate unique printable sheet code |
| `POST` | `/omr/upload` | Staff (Multer) | Upload scanned sheet image and run bubble engine |
| `GET` | `/omr/scans` | Staff | List processed OMR scans |
| `GET` | `/omr/scans/:id` | Staff | Get scan data for Dual-Panel review |
| `POST` | `/omr/scans/:id/verify` | Staff | Commit manual bubble overrides and lock |

---

## 10. Audit Logs & System Settings

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/audit-logs` | Admin | Query immutable audit ledger with JSON diffs |
| `GET` | `/settings` | Public / Auth | Fetch public or administrative system settings |
| `PUT` | `/settings` | Admin | Update system policy or branding key-value pair |
| `GET` | `/notifications` | Auth | Fetch user in-app notifications |
| `PATCH` | `/notifications/:id/read`| Auth | Mark single notification as read |
| `PATCH` | `/notifications/read-all` | Auth | Mark all notifications as read |
