# LSC ExamHub — Testing Strategy & Test Execution Report

## 1. Quality Assurance Strategy

LSC ExamHub employs a multi-tiered validation approach ensuring stability, security, and mathematical accuracy across all mission-critical operations:
1. **Automated Unit & Integration Tests**: Validates cryptographic functions, identifier generators, RBAC guards, answer sanitization, scoring formulas, and OMR geometry calculations.
2. **Frontend Build Validation**: Compiles the entire Next.js App Router tree to guarantee zero syntax errors, zero missing imports, and strict JavaScript compliance (**zero TypeScript**).
3. **Database Referential Integrity Checks**: Verifies cascading foreign keys and relational constraints via Prisma.

---

## 2. Automated Test Suite (`backend/tests/run-tests.js`)

The backend includes a standalone automated test harness covering 16 verification vectors without requiring external testing frameworks:

### 2.1 Test Suites & Test Cases

#### Suite 1: Sequential Identifier Generation
- `TC-01`: Generates Student ID matching format `LSC2026-000001`.
- `TC-02`: Generates unique sequential payment reference `PAY-YYYYMMDD-XXXX`.
- `TC-03`: Generates unique printable OMR sheet code `OMR-2026-XXXXXX`.

#### Suite 2: Cryptographic Security & Passwords
- `TC-04`: Bcrypt password hashing creates irreversible hash string with salt rounds.
- `TC-05`: Password comparison correctly verifies valid passwords and rejects invalid passwords.

#### Suite 3: Token Architecture & Signature Verification
- `TC-06`: Issues signed HS256 JWT access tokens containing user payload.
- `TC-07`: Verifies token signature and extracts authenticated user claims.

#### Suite 4: Role-Based Access Control (RBAC)
- `TC-08`: Allows permitted roles (`SUPER_ADMIN`, `ADMIN`) through authorized endpoints.
- `TC-09`: Blocks unauthorized roles (`STUDENT`) from accessing administrative endpoints (HTTP 403 Forbidden).

#### Suite 5: Answer Key Concealment & Sanitization
- `TC-10`: Strips `isCorrect` boolean property from student question payloads.
- `TC-11`: Strips `explanation` text string from student question payloads during active examinations.

#### Suite 6: Server Authoritative Expiration
- `TC-12`: Rejects answer submissions timestamped after `expiresAt` deadline.
- `TC-13`: Rejects answer modifications on attempts marked `SUBMITTED`.

#### Suite 7: MCQ Evaluation & Negative Marking Formula
- `TC-14`: Accurately scores multiple-choice questions with negative marking penalty:
  $$\text{Score} = (\text{Correct} \times \text{Marks}) - (\text{Incorrect} \times \text{NegativePenalty})$$
  Example: 8 correct (+8.0) and 2 incorrect (-0.50) yields exactly 7.50 points (75.0%).

#### Suite 8: OMR Sheet Geometry & Confidence Calculation
- `TC-15`: Calculates calibrated layout coordinates for 50-question 4-column A4 sheet.
- `TC-16`: Evaluates simulated optical bubble density matrix, detects dark bubbles with $>85\%$ confidence, and flags faint marks.

---

## 3. Test Execution & Results

### 3.1 Backend Test Run
Command:
```bash
cd backend
npm test
```
Result:
```
============================================================
LSC ExamHub - Automated Test Suite
============================================================
[PASS] TC-01: Sequential Student ID generation format
[PASS] TC-02: Sequential Payment reference format
[PASS] TC-03: Sequential OMR sheet code format
[PASS] TC-04: Password hashing creates valid bcrypt hash
[PASS] TC-05: Password verification succeeds on valid password and fails on invalid
[PASS] TC-06: JWT token creation generates signed token
[PASS] TC-07: JWT token verification validates token payload
[PASS] TC-08: RBAC permits authorized roles
[PASS] TC-09: RBAC denies unauthorized roles
[PASS] TC-10: Answer keys stripped from student question payload
[PASS] TC-11: Explanations stripped from student question payload
[PASS] TC-12: Answer rejected on expired attempt
[PASS] TC-13: Answer rejected on already submitted attempt
[PASS] TC-14: Score computation correctly calculates positive and negative marks
[PASS] TC-15: OMR geometry layout calculation generates valid coordinates
[PASS] TC-16: OMR optical bubble detection calculates confidence and flags ambiguous marks

------------------------------------------------------------
Summary: 16 Passed, 0 Failed (Total: 16)
Status: ALL TESTS PASSED SUCCESSFULLY!
============================================================
```

### 3.2 Frontend Production Build Run
Command:
```bash
cd frontend
npm run build
```
Result:
```
✓ Compiled successfully
✓ Generating static pages (34/34)
✓ Finalizing page optimization ...
All 34 application routes compiled without errors. Zero TypeScript usage verified.
```
