---
description: "Implementation tasks for Authentication and Role-Based Access"
---

# Tasks: Authentication and Role-Based Access

**Input** [Approved spec](spec.md), [plan](plan.md), [research](research.md), [data model](data-model.md), [API contract](contracts/auth-api.md), and [quickstart](quickstart.md).

**Tests** The specification requires contract, integration, and browser verification. Author each story's tests before its implementation and confirm they detect missing behavior.

**Organization** Each user story has its own implementation and verification checkpoint. Paths are relative to the GU-Tech Smart Portal project root.

## Format

Each checklist line uses `T### [P] [US#] description with path`. The optional `[P]` marks work that can run alongside the sibling tasks named in the parallel examples once prerequisites are met.

## Path Conventions

Application paths are under `frontend/` and `backend/`. Feature design and verification records are under `specs/001-auth-role-access/`.

## Phase 1 — Setup (Shared Infrastructure)

**Purpose** Prepare the local frontend, backend, and fictional Firebase environment.

- [X] T001 Initialize the Express backend and pin a compatible Node.js LTS, Express, Firebase Admin SDK, MySQL driver, and Node test scripts in `backend/package.json` and `backend/package-lock.json` (plan Technical Context).
- [X] T002 [P] Initialize the React/Vite frontend, router, Firebase Web SDK, and Playwright scripts in `frontend/package.json`, `frontend/package-lock.json`, and `frontend/playwright.config.js` (plan Technical Context).
- [X] T003 Add placeholder-only env examples, ignore local secrets, and configure Vite's same-origin `/api` proxy in `.gitignore`, `frontend/.env.example`, `backend/.env.example`, and `frontend/vite.config.js` using [quickstart](quickstart.md#environment-variables) (SP-002).
- [X] T004 [P] Configure the loopback-only Firebase Auth Emulator and wire `dev:auth` in `backend/firebase.json` and `backend/package.json` after T001 (FR-010, SC-006).

**Checkpoint** Both project scripts and local configuration are ready for foundational work.

## Phase 2 — Foundational (Blocking Prerequisites)

**Purpose** Prepare migrations, access fixtures, and shared Express/React infrastructure.

**Independent test** Load a disposable schema and verify the seed accounts, roles, grants, assignments, and records are reproducible.

- [X] T005 Implement and validate backend environment configuration, Firebase Admin initialization for the configured project, hosted emulator rejection, and the parameterized MySQL pool in `backend/src/config.js`, `backend/src/auth/firebaseAdmin.js`, and `backend/src/db/pool.js` (FR-004, FR-010, SP-002).
- [X] T006 [P] Implement ordered migrations in `backend/scripts/migrate.js` and the foundational schema in `backend/migrations/001_access.sql` for [data-model.md entities](data-model.md#entities) `roles.id`, `roles.code`, `roles.audience`, `permissions.id`, `permissions.code`, `role_permissions.role_id`, `role_permissions.permission_id`, `user_profiles.id`, `user_profiles.firebase_uid`, `user_profiles.role_id`, `user_profiles.status`, and `user_profiles.display_name`; enforce all keys and the composite profile reference (FR-004 to FR-006).
- [X] T007 [P] Implement the department, assignment, and record schema in `backend/migrations/002_demo_records.sql` for [data-model.md entities](data-model.md#entities) `departments.id`, `departments.code`, `departments.name`, `staff_assignments.user_id`, `staff_assignments.role_id`, `staff_assignments.department_id`, `student_records.id`, `student_records.owner_user_id`, `student_records.department_id`, `student_records.summary`, `student_records.review_status`, `student_records.reviewed_by_user_id`, and `student_records.reviewed_at`. Draft after setup and apply after T006 (FR-003 to FR-005).
- [X] T008 [P] Implement the session schema in `backend/migrations/003_auth_sessions.sql` for [data-model.md entities](data-model.md#entities) `auth_sessions.id`, `auth_sessions.secret_hash`, `auth_sessions.user_id`, `auth_sessions.firebase_auth_time`, `auth_sessions.created_at`, `auth_sessions.expires_at`, and `auth_sessions.revoked_at`. Draft after setup and apply after T006 and T007 (FR-001, FR-004, FR-008).
- [X] T009 [P] Build the Express application and shared input validation, exact Origin checks for mutations, cache controls, and safe errors/logging in `backend/src/app.js`, `backend/src/server.js`, `backend/src/middleware/requestValidation.js`, and `backend/src/middleware/apiErrors.js` (FR-004, FR-007, SP-001, SP-002).
- [X] T010 [P] Build the responsive React shell, separate student/staff route slots, and shared accessible form and status components in `frontend/src/App.jsx`, `frontend/src/pages/StudentPortal.jsx`, `frontend/src/pages/StaffDashboard.jsx`, `frontend/src/components/FormField.jsx`, `frontend/src/components/StatusMessage.jsx`, and `frontend/src/index.css` (FR-002, FR-009).
- [X] T011 Create fictional Auth Emulator identities and seed matching profiles, explicit grants, assignments, and records in `backend/scripts/seedDemo.js` and `backend/seeds/demoFixtures.js`. Use separate setup credentials and transactional MySQL fixtures from the [model](data-model.md#invariants-and-changes). Depends on T005–T008 (SP-003, SP-004, SC-006).
- [X] T012 Add isolated test setup in `backend/tests/helpers/fixtures.js` and `frontend/tests/e2e/fixtures.js`, wire `db:migrate` and `db:seed:demo` in `backend/package.json`, and verify schema constraints and fixture isolation in `backend/tests/integration/schema.test.js`. Allow integration tests to start with a known portal session fixture. Depends on T005–T011 (FR-004, SC-006).

**Checkpoint** The local Firebase and MySQL fixture environment supports the user story tests.

## Phase 3 — User Story 1: Sign in and sign out (P1)

**Goal** Verify identity, open the correct portal, and end the current session.

**Independent test** Sign in as a fictional student and as each of the six staff roles, verify the landing experience on desktop and mobile, and confirm the signed-out session cannot restore access.

### Tests

- [X] T013 [P] [US1] Write contract and integration tests for `POST /api/auth/session`, `DELETE /api/auth/session`, and `GET /api/me` in `backend/tests/contract/session.test.js`, covering token validation, exchange reuse, sign-out, and role context (FR-001, FR-002, FR-010, SC-003).
- [X] T014 [P] [US1] Write browser tests for fictional student and all six staff landings, sign-out, reload/back navigation, and a second tab in `frontend/tests/e2e/sign-in.spec.js` (FR-001, FR-002, FR-009, SC-001).

### Implementation

- [X] T015 [US1] Implement the verified Firebase ID-token exchange and project, account, and recent-authentication checks in `backend/src/auth/firebaseIdentity.js`, with explicit profile mapping in `backend/src/db/profiles.js` (FR-001, FR-010).
- [X] T016 [P] [US1] Implement in-memory Firebase Web Auth sign-in and cleanup in `frontend/src/auth/firebaseClient.js` (FR-001, FR-010). Begin with T015 after T013–T014.
- [X] T017 [US1] Implement session creation, rotation, reuse prevention, durable revocation, and cleanup in `backend/src/auth/portalSessions.js` and `backend/src/db/sessions.js` using [data-model.md](data-model.md#invariants-and-changes) (FR-001, FR-004).
- [X] T018 [US1] Implement request-time session and account verification, Firebase status/revocation checks, and current role and grant lookup in `backend/src/middleware/requireSession.js` and `backend/src/db/access.js`. Fail closed when access cannot be established (FR-004, FR-008).
- [X] T019 [US1] Implement and mount the exchange, sign-out, and current-user endpoints in `backend/src/routes/auth.js` and `backend/src/app.js`. Return minimal portal context and set or clear the session cookie per [contract](contracts/auth-api.md) (FR-001, FR-002, FR-004).
- [X] T020 [US1] Integrate sign-in, sign-out, allowed portal routing, and session revalidation before private views display in `frontend/src/pages/SignIn.jsx`, `frontend/src/auth/SessionProvider.jsx`, `frontend/src/auth/RequirePortal.jsx`, `frontend/src/api/auth.js`, and `frontend/src/App.jsx`. Clear protected state and coordinate same-origin tabs on logout (FR-001, FR-002, FR-009).

**Checkpoint** Verified locally against disposable MySQL and the Firebase Auth Emulator. All 7 backend tests and 16 desktop/mobile browser tests passed, including both portal audiences, all six staff roles, and sign-out across reload, browser history, and tabs. The Vite production build passed.

## Phase 4 — User Story 2: Protect student records (P1)

**Goal** Show only records owned by the signed-in student.

**Independent test** With two fictional students, each can read their own records. A request for the other student's record receives the same result as a missing record, and staff operations are denied.

### Tests

- [X] T021 [P] [US2] Write student list and detail contract tests in `backend/tests/contract/studentRecords.test.js` using two owners. Verify owned, missing, unowned, unauthenticated, and wrong-audience access (FR-003, FR-004, SC-002).
- [X] T022 [P] [US2] Write browser tests for owned records and denial of student access to staff views in `frontend/tests/e2e/student-portal.spec.js` (FR-003, SC-002).

### Implementation

- [X] T023 [US2] Implement `GET /api/student/records` and `GET /api/student/records/:id` with profile-scoped queries and student permission checks in `backend/src/db/studentRecords.js` and `backend/src/routes/studentRecords.js`. Return identical `404` responses for missing and unowned records per the [contract](contracts/auth-api.md) (FR-003, FR-004).
- [X] T024 [US2] Mount the student router in `backend/src/app.js` after T019 and T023. Keep the same Express authorization checks for direct requests (FR-003, FR-004).
- [X] T025 [P] [US2] Connect the student view to the record contract in `frontend/src/pages/StudentPortal.jsx` and `frontend/src/api/studentRecords.js` after T021–T022. Show loading, empty, and access-error states (FR-002, FR-003, FR-009).

**Checkpoint** Passed the MySQL student record contract and all 4 desktop/mobile browser tests. Verified two distinct owners, matching missing and unowned responses, invalid IDs, live grant removal, and denial of the staff portal.

## Phase 5 — User Story 3: Limit staff access to assigned duties (P1)

**Goal** Require both a role grant and a matching assignment for staff record access and review.

**Independent test** Exercise allowed and denied requests across all six roles. Compare accounts with the same role and different scopes, then verify removal of access and persistence of a single review.

### Tests

- [X] T026 [P] [US3] Write staff list, detail, and review contract tests in `backend/tests/contract/staffRecords.test.js`. Cover each fictional staff role, staff sharing a role with different scopes, missing assignments, a denied staff-only operation by a student, and denied privilege changes with no state changes (FR-003 to FR-006, SC-002).
- [X] T027 [P] [US3] Write database integration tests for removal of a role, grant, or assignment and for review retries and conflicting reviewers in `backend/tests/integration/staffReview.test.js` (FR-004 to FR-006, SC-002, SC-003).
- [X] T028 [P] [US3] Write browser tests for scoped staff records, empty assignments, and permitted review controls in `frontend/tests/e2e/staff-dashboard.spec.js` (FR-002, FR-005, FR-009).

### Implementation

- [X] T029 [US3] Implement role-and-department-scoped queries and transactional review in `backend/src/db/staffRecords.js`. Recheck current access and expiry at the write decision, preserve an authorized retry, and leave only one review on concurrent decisions per the [model](data-model.md#invariants-and-changes) (FR-004, FR-005).
- [X] T030 [P] [US3] Implement the fixture-only role and application disable transitions with assignment removal and session revocation in `backend/seeds/accessTransitions.js` after T026–T028. Keep this path outside the portal API and use the [model's](data-model.md#invariants-and-changes) lock order (FR-005, FR-006, SC-003).
- [X] T031 [US3] Implement `GET /api/staff/records`, `GET /api/staff/records/:id`, and `PUT /api/staff/records/:id/review` in `backend/src/routes/staffRecords.js` and mount them in `backend/src/app.js` after T024 and T029. Enforce current grants, staff scope, exact Origin on review, and the empty request body (FR-003 to FR-006).
- [X] T032 [P] [US3] Wire the staff view to scoped records and the permitted review action in `frontend/src/pages/StaffDashboard.jsx` and `frontend/src/api/staffRecords.js` after T026–T028. Show an empty state when unassigned and refresh the affected view on access changes (FR-002, FR-005, FR-009).

**Checkpoint** Passed all 12 backend and 28 desktop/mobile browser tests against disposable MySQL and the Firebase Auth Emulator. Verified the six staff roles, live access removal, conflict handling, preserved retry, and transaction expiry. A keyboard-submitted review persisted after reload and appeared in the owning student portal. The Vite production build passed.

## Phase 6 — User Story 4: Resolve sign-in and access problems (P1)

**Goal** Provide safe recovery guidance and deny access when current authentication or authorization cannot be established.

**Independent test** Exercise invalid credentials, expired sessions, denied access, and disabled accounts, plus dependency outages. Confirm recovery messages and explicit resubmission after sign-in.

### Tests

- [X] T033 [P] [US4] Write authorization and error integration tests for absent/expired/revoked sessions, an invalid exchange, disabled accounts, missing role/profile, and provider/database outages in `backend/tests/integration/accessErrors.test.js` (FR-007, FR-008, SC-003, SC-005).
- [X] T034 [P] [US4] Write browser tests for invalid credentials, known expiry, access denied, verified account unavailability, and explicit resubmission after reauthentication in `frontend/tests/e2e/access-recovery.spec.js` (FR-007 to FR-009, SC-005).

### Implementation

- [X] T035 [US4] Finalize safe API error codes and status mapping in `backend/src/middleware/apiErrors.js`, `backend/src/middleware/requireSession.js`, and `backend/src/routes/auth.js` after T019 and T033. Invalidate sessions for verified disabled, deleted, or revoked identities and preserve generic pre-verification responses (FR-007, FR-008, SP-002).
- [X] T036 [P] [US4] Build shared recovery messaging and accessible error views in `frontend/src/api/accessErrors.js` and `frontend/src/pages/AccessError.jsx` after T033–T034 (FR-007 to FR-009).
- [X] T037 [US4] Wire the recovery views into `frontend/src/App.jsx`, `frontend/src/auth/SessionProvider.jsx`, and `frontend/src/pages/SignIn.jsx` after T020, T035, and T036. Clear protected views when access ends and require an explicit new submission of unfinished protected actions (FR-007 to FR-009).

**Checkpoint** Passed all 13 backend and 36 desktop and mobile browser tests against an isolated MySQL instance and Firebase Auth Emulator. The recovery tests verify safe credential feedback, account help, denied navigation, expiry, explicit resubmission, and fail-closed dependency errors.

## Phase 7 — Polish & Cross-Cutting Concerns

**Purpose** Verify the fictional-demo feature against the constitution and success criteria.

- [X] T038 [P] Run keyboard, label, focus, loading/status, and contrast verification across desktop and mobile and record results in `specs/001-auth-role-access/accessibility-results.md` (FR-009, SC-005).
- [ ] T039 [P] Validate signed tokens, wrong-project rejection, email enumeration protection, disable/revoke behavior, and HTTPS cookies in an isolated hosted Firebase demo using fictional accounts. Record outcomes and provider lookup timing in `specs/001-auth-role-access/hosted-validation.md` (FR-010, SC-003, SC-006).
- [X] T040 [P] Verify that frontend artifacts and logs omit credentials, cookies, tokens, and private records, and check fixture data remains fictional. Record findings in `specs/001-auth-role-access/privacy-results.md` (SP-002, SP-003, SC-006).
- [ ] T041 Run the [quickstart](quickstart.md) end to end. Review the full authorization matrix and record SC-001–SC-006 results, including 9 of 10 unassisted journeys in 60 seconds, in `specs/001-auth-role-access/verification.md`. Depends on T038–T040.

**Checkpoint** Local verification is recorded in [verification.md](verification.md). T039 awaits an isolated hosted Firebase project and authorized access. T041 also awaits the ten observed human journeys required by SC-004.

## Dependencies & Execution Order

### Phase Dependencies

```mermaid
flowchart TD
    Setup["Setup"] --> Foundation["Foundation"]
    Foundation --> US1["US1: Sign-in and sign-out"]
    Foundation --> Tests["Draft US2, US3, and US4 tests"]
    Tests --> US2
    Tests --> US3
    Tests --> US4
    US1 --> US2["US2: Student ownership"]
    US1 --> US3["US3: Staff permissions"]
    US1 --> US4["US4: Access recovery"]
    US3 --> ReviewRecovery["US4 verification of review resubmission"]
    US4 --> ReviewRecovery
    US2 --> Final["Final verification"]
    US3 --> Final
    ReviewRecovery --> Final
```

### User Story Dependencies

- US1 completes against the shared foundation.
- US2 and US3 can draft tests using isolated session fixtures after the foundation. Their full browser checkpoints use US1 sign-in. US3 uses the same shared authorization layer as US2. Sequence router registration in `backend/src/app.js` to avoid conflicting edits.
- US4 can draft tests after the foundation. Its API and React integration use US1. The browser case for resubmitting an expired protected write uses the US3 review operation.
- Final verification requires all four story checkpoints and the separate accessibility, hosted-provider, and privacy checks.

### Within Each User Story

Draft the tests first. Implement the database and access behavior before mounting endpoints and connecting the frontend. Run the story checkpoint before counting the increment as complete.

### Parallel Opportunities

- Initialize frontend and backend separately. The emulator setup follows the backend manifest and Node version choice.
- Draft the independent migrations and frontend/API scaffolding in separate files, then run the migrations in order before seeding fixtures.
- After US1, assign student and staff frontend and query work to different developers. Coordinate the shared app mounts and access-error integration.

## Parallel Examples by User Story

| Story | Tasks that can run together |
| --- | --- |
| US1 | T013 and T014 after foundation. T015 and T016 after the initial tests. |
| US2 | T021 and T022 after foundation. T023 and T025 after the story tests are authored. |
| US3 | T026–T028 after foundation. T029, T030, and T032 after the story tests are authored. |
| US4 | T033 and T034 after foundation. T035 and T036 after US1 and the story tests are authored. |
| Final verification | T038–T040 after the four story checkpoints. |

## Implementation Strategy

### MVP First

Complete the foundation and US1 for an internal sign-in demonstration. The authentication and role-based access MVP includes US2–US4 and final verification before using protected demo workflows.

### Incremental Delivery

Add student ownership and staff-scoped authorization over the same session foundation. Verify recovery for an expired session during the staff review once both increments are available. Record measured outcomes after all checkpoints.

### Parallel Team Strategy

Divide work by frontend, backend, and verification files. Sequence shared router mounts and session/error integration as specified above.

## Notes

- Use fictional accounts, permissions, and records throughout. Keep one role per account for the demo pending confirmation. Work relying on real university roles, provisioning, or sign-in policy waits for confirmation.
- Hosted verification uses a separate Firebase project. The local emulator remains isolated.
