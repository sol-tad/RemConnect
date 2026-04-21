# Certification Pipeline API

A production-minded Node.js + Express + MongoDB backend for a certification pipeline system.

## Tech Stack

- **Node.js** + **Express** — HTTP API
- **MongoDB** (local) + **Mongoose** — data persistence
- **UUID** — tamper-proof certificate IDs
- Clean architecture: routes → controllers → services → models

---

## Prerequisites

- Node.js ≥ 18
- MongoDB running locally on `mongodb://localhost:27017`

---

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Create your .env (already done — values match .env.example defaults)
cp .env.example .env

# 3. Seed the database
npm run seed

# 4. Start the server
npm run dev          # with auto-reload via nodemon
# or
npm start            # plain node
```

The API will be available at: `http://localhost:3000/api/v1`

---

## Testing

### Framework & approach

| Tool | Role |
|------|------|
| **Jest** | Test runner, assertions, `jest.spyOn` for controlled failure injection |
| **Supertest** | Available for HTTP-layer integration tests (included as a dependency) |

Tests call the **service layer directly** (not over HTTP) so they run fast and exercise pure business logic without needing a running server or a seeded database.

The test helpers connect to a dedicated **`certification_pipeline_test`** database on the same MongoDB instance already running for the app. No binary downloads, no extra setup — just the MongoDB you already have.

---

### File structure

```
tests/
├── helpers/
│   ├── db.js          — connectTestDB / clearDB / disconnectTestDB
│   └── fixtures.js    — factory functions: makeCandidate, makeAssessment,
│                         makeTrackWithCourses, makeEnrollment, …
├── cooldown.test.js   — 6 tests: cooldown enforcement
├── enrollment.test.js — 7 tests: enrollment gate (pass vs fail)
└── certificate.test.js — 8 tests: atomic certificate issuance
```

#### `tests/helpers/db.js`
Manages the lifecycle of an in-memory MongoDB instance per suite:
- `connectTestDB()` — called in `beforeAll`, connects Mongoose to `certification_pipeline_test`
- `clearDB()` — called in `afterEach`, wipes all collections so tests cannot affect each other
- `disconnectTestDB()` — called in `afterAll`, drops the test database and disconnects

> The test database is **separate** from your app database (`certification_pipeline`). Your real data is never affected.

#### `tests/helpers/fixtures.js`
Factory functions that create minimal valid Mongoose documents:

| Factory | What it creates |
|---------|----------------|
| `makeCandidate(overrides?)` | Candidate with a unique email and `status: 'pending'` |
| `makeQuestion(overrides?)` | Question with 4 options where correct answer is always `'A'` |
| `makeAssessment(count?, overrides?)` | Assessment with `count` auto-generated questions |
| `makeTrackWithCourses(n?, overrides?)` | LearningTrack + `n` Course documents, fully linked |
| `makeEnrollment(candidateId, trackId)` | Direct enrollment (bypasses service gate) |
| `makeActiveAttempt(candidateId, assessmentId)` | Unsubmitted attempt expiring 10 min from now |
| `buildCorrectAnswers(assessment)` | All-correct answer array (`'A'` for every question) |
| `buildWrongAnswers(assessment)` | All-wrong answer array (`'D'` for every question) |

---

### What is tested

#### `cooldown.test.js` — 6 tests
| # | Scenario | Expected |
|---|----------|----------|
| 1 | `startAttempt` while cooldown is active | `429` error with `cooldown` in the message |
| 2 | `submitAttempt` while cooldown is active | `429` error |
| 3 | `startAttempt` after cooldown has expired | Returns `attempt_id` + questions |
| 4 | Failed submission | `cooldown_until` set to the future in DB; `isOnCooldown()` returns `true` |
| 5 | Passed submission | `cooldown_until` cleared in DB; status `assessment_passed` |
| 6 | `cooldownRemainingSeconds()` helper | Returns a positive integer ≤ cooldown length |

#### `enrollment.test.js` — 7 tests
| # | Scenario | Expected |
|---|----------|----------|
| 1 | Candidate status `pending` | `403` |
| 2 | Candidate status `assessment_failed_cooldown` | `403` |
| 3 | Candidate status `assessment_passed` | Success; returns `enrollment_id` |
| 4 | Already enrolled (duplicate) | `409` |
| 5 | Successful enrollment | Candidate status transitions to `in_training` in DB |
| 6 | Non-existent candidate ID | `404` |
| 7 | Non-existent track ID | `404` |

#### `certificate.test.js` — 8 tests
| # | Scenario | Expected |
|---|----------|----------|
| 1 | Completing the final course | Response contains `certificate` with a UUID |
| 2 | Certificate persisted to DB | `Certificate` document exists with matching `certificate_id` |
| 3 | Candidate status after issuance | `certified` |
| 4 | Enrollment status after issuance | `completed` |
| 5 | Event log after issuance | `certificate_issued` entry with `certificate_id` in metadata |
| 6 | Non-final course completion | No certificate issued; `progress.percent < 100` |
| 7 | Completing the same course twice | `409` conflict |
| 8 | **Rollback**: `issueCertificate` throws | Course completion deleted; no `Certificate` in DB; response is `500` |

> Test 8 uses `jest.spyOn(certificateService, 'issueCertificate').mockRejectedValueOnce(...)` to simulate a certificate DB failure and verify that `lms.service` correctly rolls back the `CourseCompletion` document.

---

### How to run

```bash
# 1. Make sure your local MongoDB is running (same one the app uses)
#    (if npm run dev is already running, MongoDB is already up)

# 2. Install dependencies (jest + supertest only — no binary downloads)
npm install

# Run all test suites once
npm test

# Run in watch mode (re-runs on file save)
npm run test:watch

# Run a single suite
npx jest tests/cooldown.test.js
npx jest tests/enrollment.test.js
npx jest tests/certificate.test.js

# Run with verbose output (shows each test name)
npx jest --verbose
```

> Tests use the database `certification_pipeline_test` and **drop it entirely when done**.
> Override the URI with `TEST_MONGODB_URI=<uri> npm test` if your MongoDB runs on a different port.

### Expected output

```
 PASS  tests/cooldown.test.js
  Cooldown Enforcement
    ✓ 1. startAttempt → 429 when candidate is on active cooldown
    ✓ 2. submitAttempt → 429 when candidate is on active cooldown
    ✓ 3. startAttempt succeeds after cooldown expires
    ✓ 4. submitAttempt (fail) sets cooldown_until in the future
    ✓ 5. submitAttempt (pass) clears cooldown_until
    ✓ 6. cooldownRemainingSeconds returns > 0 while on cooldown

 PASS  tests/enrollment.test.js
  Enrollment Gate
    ✓ 1. enroll → 403 when candidate status is "pending"
    ✓ 2. enroll → 403 when candidate status is "assessment_failed_cooldown"
    ✓ 3. enroll succeeds when candidate has passed the assessment
    ✓ 4. enroll → 409 when candidate is already enrolled in the track
    ✓ 5. successful enrollment sets candidate status to "in_training"
    ✓ 6. enroll → 404 for a non-existent candidate
    ✓ 7. enroll → 404 for a non-existent track

 PASS  tests/certificate.test.js
  Certificate Issuance — Atomicity
    ✓ 1. completing the last course returns a certificate object
    ✓ 2. a Certificate document is saved to the database with a UUID
    ✓ 3. candidate status is set to "certified" after certificate issuance
    ✓ 4. enrollment status is set to "completed" after certificate issuance
    ✓ 5. a "certificate_issued" event is written to the event log
    ✓ 6. completing a non-final course does NOT issue a certificate
    ✓ 7. completing the same course twice → 409 conflict
    ✓ 8. if issueCertificate throws, the course completion is deleted (rollback)

Test Suites: 3 passed, 3 total
Tests:       21 passed, 21 total
```

---



The backend serves a built-in browser UI from the `public/` directory using Express's static middleware.  
**No separate build step or dev server is needed.** Once the backend is running, the frontend is immediately accessible.

| Page | URL | Description |
|------|-----|-------------|
| Ops Dashboard | `http://localhost:3000/` | Main pipeline dashboard — manage candidates, run assessments, enroll, complete courses, and view certificates |
| Certificate Verifier | `http://localhost:3000/verify.html` | Public-facing page to verify a certificate UUID by ID |

### How it works

- Express serves everything in `public/` as static files (`express.static`).
- `public/index.html` loads `public/main.js`, which calls the REST API at `http://localhost:3000/api/v1`.
- `public/verify.html` has an inline script that calls `GET /api/v1/verify/<id>`.
- No framework or bundler — plain HTML + Tailwind CSS (CDN) + vanilla JavaScript.

### Dashboard Features

- **Live stats**: total candidates, in-training count, certified count
- **Per-candidate cards**: current status badge, last attempt result, cooldown countdown timer (auto-refreshes when it expires)
- **Assessment flow**: start an attempt → answer MCQs inline → submit — pass/fail result shown immediately
- **Enrollment**: one-click enroll after passing the assessment
- **Course completion**: complete each course individually; the final course triggers certificate issuance
- **Certificate display**: UUID shown on the card with a direct "Verify →" link to `verify.html`
- **Timeline modal**: full chronological audit log per candidate

> **Note:** The frontend hardcodes `http://localhost:3000` as the API base URL in `public/main.js` (line 4).  
> If you change the server port via `PORT` in `.env`, update that constant accordingly.

---

## Seed Output

Running `npm run seed` prints all generated IDs to the terminal.  
**Copy those IDs** — you will need them for the API calls below.

```
=== SEED COMPLETE ===
Candidates:
  Alemu   → _id: <ALEMU_ID>
  Bereket → _id: <BEREKET_ID>
Assessment _id: <ASSESSMENT_ID>
Track      _id: <TRACK_ID>
Courses:
  [1] Voice Fundamentals         → _id: <COURSE_1_ID>
  [2] De-escalation Techniques   → _id: <COURSE_2_ID>
  [3] Client Communication       → _id: <COURSE_3_ID>
```

---

## API Reference

All routes are prefixed with `/api/v1`.  
Replace `<ID>` placeholders with the actual IDs from seed output.

---

### Health Check

```http
GET /api/v1/health
```

---

### 1  Assessment Module

#### Start an attempt

```http
POST /api/v1/assessments/<ASSESSMENT_ID>/start
Content-Type: application/json

{ "candidate_id": "<CANDIDATE_ID>" }
```

Returns: question list (without correct answers), `attempt_id`, `expires_at` (10 min window).

#### Submit answers

```http
POST /api/v1/assessments/<ASSESSMENT_ID>/submit
Content-Type: application/json

{
  "candidate_id": "<CANDIDATE_ID>",
  "answers": [
    { "question_id": "<Q1_ID>", "selected_option": "A" },
    { "question_id": "<Q2_ID>", "selected_option": "B" },
    { "question_id": "<Q3_ID>", "selected_option": "C" },
    { "question_id": "<Q4_ID>", "selected_option": "A" },
    { "question_id": "<Q5_ID>", "selected_option": "B" }
  ]
}
```

> **Pass scenario (Bereket):** answers above are all correct → score 100% → `passed: true`  
> **Fail scenario (Alemu):** submit wrong answers (e.g., all `"D"`) → score < 70% → `passed: false` + 1-minute cooldown

#### Assessment status

```http
GET /api/v1/candidates/<CANDIDATE_ID>/assessment-status
```

---

### 2  Enrollment Module

> Requires `candidate.status === "assessment_passed"`. Use Bereket's ID.

```http
POST /api/v1/tracks/<TRACK_ID>/enroll
Content-Type: application/json

{ "candidate_id": "<BEREKET_ID>" }
```

Returns: `enrollment_id` — **save this** for course completion calls.

---

### 3  LMS Module

#### Get track with ordered courses

```http
GET /api/v1/tracks/<TRACK_ID>
```

#### Complete a course

```http
POST /api/v1/enrollments/<ENROLLMENT_ID>/courses/<COURSE_ID>/complete
Content-Type: application/json

{ "candidate_id": "<BEREKET_ID>" }
```

Repeat for all 3 courses (in any order). On the **final** course completion the response
will include a `certificate` object — the pipeline is now complete.

---

### 4  Public Certificate Verification

```http
GET /api/v1/verify/<CERTIFICATE_ID>
```

Returns:

```json
{
  "success": true,
  "data": {
    "valid": true,
    "certificate_id": "uuid-here",
    "candidate_name": "Bereket Haile",
    "track_name": "Voice Agent Certification Track",
    "issued_date": "2024-01-01T00:00:00.000Z"
  }
}
```

---

### 5  Audit Timeline

```http
GET /api/v1/candidates/<CANDIDATE_ID>/timeline
```

Returns a chronological list of all events (assessment_started, assessment_submitted,
cooldown_triggered, enrollment_success, course_completed, certificate_issued).

---

## Business Rules Summary

| Rule | Enforcement |
|------|------------|
| No attempt if cooldown active | Service layer + DB timestamp |
| No duplicate active attempt | DB query + 409 response |
| Attempt expires in 10 min | `expires_at` checked on submit |
| Pass threshold: 70% | Configurable on Assessment model |
| Cooldown duration: 1 min | `COOLDOWN_DURATION_MS` constant |
| Enrollment requires passed assessment | Status check before insert |
| No duplicate enrollment | Unique DB index on `{candidate, track}` |
| No duplicate course completion | Unique DB index on `{candidate, course}` |
| Certificate issued atomically | MongoDB session + transaction |
| Certificate rollback on failure | Course completion deleted on cert error |

---

## Project Structure

```
src/
├── app.js                    # Entry point
├── config/db.js              # Mongoose connection
├── models/                   # 10 Mongoose schemas
├── services/                 # Business logic
├── controllers/              # Request/response handling
├── routes/                   # Express routers
├── middleware/errorHandler.js # Global error handler
└── utils/asyncHandler.js     # Async wrapper utility
scripts/
└── seed.js                   # Database seeder
```

---

## Error Response Format

All errors follow a consistent shape:

```json
{
  "success": false,
  "error": "Human-readable message",
  "details": { "extra": "context" }
}
```

| Status | Meaning |
|--------|---------|
| 400 | Bad request / missing fields |
| 403 | Forbidden (assessment gate, wrong ownership) |
| 404 | Resource not found |
| 409 | Conflict (duplicate attempt, enrollment, completion) |
| 422 | Unprocessable (expired attempt) |
| 429 | Cooldown active — includes `retry_after_seconds` |
| 500 | Internal error (with rollback if during certification) |
