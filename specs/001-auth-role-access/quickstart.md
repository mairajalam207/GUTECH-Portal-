# Local Setup and Validation

Run commands from the GU-Tech Smart Portal project root unless stated otherwise. In the fictional demo, students can view their own test records. Staff can view records in their assigned departments, and assigned department staff can mark a test record as reviewed.

## Prerequisites and setup

1. Use the Node.js 24 LTS version in `.node-version` and a local MySQL 8.4 instance. Create the disposable `gu_tech_demo` database and two MySQL users. Give the setup user schema and fixture permissions.
2. Start the Firebase Auth Emulator with the default `demo-gu-tech-portal` project. Use that same ID in React, Express, and the fixture process. Keep MySQL, the emulator, and Express bound to loopback for local development.
3. Copy each package's `.env.example` to its own `.env` and fill in the backend runtime credentials. In the ignored `backend/.env.setup`, set the setup credentials and a fictional `DEMO_ACCOUNT_PASSWORD` of at least 12 characters. Run migrations and seed matching Firebase UIDs and MySQL profiles, scopes, and records. [Firebase emulator setup](https://firebase.google.com/docs/emulator-suite/connect_auth)
4. After migrations create the tables, give the runtime user `SELECT` on `user_profiles`, `roles`, `role_permissions`, `permissions`, `auth_sessions`, `staff_assignments`, and `student_records`. Also give it `INSERT`, `UPDATE`, and `DELETE` on `auth_sessions` and `UPDATE` on `student_records`. Give it column-level `UPDATE (display_name)` on `user_profiles` so the sign-in transaction can lock the profile with `SELECT ... FOR UPDATE`. Sign-in only reads and locks the profile. [MySQL locking reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html)
5. Start Express on port 3000 and Vite on port 5173. Open Vite on one consistent loopback origin, such as `http://localhost:5173`. Vite proxies `/api` to Express, preserving the browser Origin. A hosted demo serves the frontend and `/api` at the same HTTPS origin.

### Commands

| Step | Command |
| --- | --- |
| Install the pinned dependencies | `npm --prefix frontend ci` and `npm --prefix backend ci` |
| Start the auth emulator in a separate terminal | `npm --prefix backend run dev:auth` |
| Apply schema and load fictional fixtures | `npm --prefix backend run db:migrate` then `npm --prefix backend run db:seed:demo` |
| Run Express and Vite in separate terminals | `npm --prefix backend run dev` and `npm --prefix frontend run dev` |
| Check sessions and the portal UI | `npm --prefix backend test` and `npm --prefix frontend run test:e2e -- --workers=1` |

On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`. Install Chromium from the frontend directory with `npx playwright install chromium` before running browser tests. While both servers are running, `http://localhost:5173/api/health` checks that Vite reaches Express through the same-origin proxy.

If Firebase sign-in succeeds but `POST /api/auth/session` returns `503`, check the Express runtime user's MySQL connection and profile locking privilege. A successful health response only confirms that Vite reaches Express.

The emulator starts with an empty account store when launched through `dev:auth`. Run `db:seed:demo` after an emulator restart to recreate the fictional accounts. For a hosted frontend build, omit `VITE_FIREBASE_AUTH_EMULATOR_URL` from the build environment.

For a manual record check, use `student-arts@portal.example.test` and `student-science@portal.example.test` to compare their private lists. Use `teacher@portal.example.test` to check read-only access, `unassigned@portal.example.test` to check the empty dashboard, and `department-arts@portal.example.test` to review the Arts record. Reload the dashboard and sign in as the Arts student to confirm that the record stays reviewed. Use a fresh disposable database when you need pending records again. The seed preserves existing reviews.

To run the integration checks, set `TEST_DB_USER`, `TEST_DB_PASSWORD`, optionally `TEST_DB_HOST` and `TEST_DB_PORT`, and `TEST_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` in the environment or ignored `backend/.env.test`. Use a disposable local MySQL instance and the `demo-gu-tech-portal` Auth Emulator. The MySQL test user needs permission to create, migrate, and drop temporary `gu_tech_test_*` schemas. To run the browser sign-in tests, keep the API and emulator running and export the same `DEMO_ACCOUNT_PASSWORD` used for seeding. Run one browser worker so both viewport projects can reuse the fictional accounts without exchanging sign-ins for the same account in the same second. To try a student sign-in manually, use `student-arts@portal.example.test` with your chosen demo password.

### Environment variables

| Location | Variables | Purpose |
| --- | --- | --- |
| Frontend | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | Public Firebase Web SDK settings. Use the demo project's settings or emulator placeholders. |
| Frontend, local only | `VITE_FIREBASE_AUTH_EMULATOR_URL` | Local emulator URL, for example `http://127.0.0.1:9099`. Omit in hosted builds. |
| Backend | `NODE_ENV`, `PORT`, `APP_ORIGIN`, `FIREBASE_PROJECT_ID`, `SESSION_TTL_MINUTES` | Runtime configuration. Use a two-hour absolute portal session for the demo, shortened in tests. |
| Backend, local only | `FIREBASE_AUTH_EMULATOR_HOST` | Emulator host and port without scheme. Hosted startup must reject emulator settings. |
| Backend | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Runtime MySQL connection settings. |
| Backend setup only | `DB_SETUP_USER`, `DB_SETUP_PASSWORD`, `DEMO_ACCOUNT_PASSWORD` | Setup MySQL credentials and a locally chosen password for fictional Firebase identities. Set these in `.env.setup` or in the setup command's environment. |
| Backend, hosted when needed | `GOOGLE_APPLICATION_CREDENTIALS` | Path outside the repo to approved server credentials when keyless workload credentials are unavailable. Hosted environments should use runtime identity and Application Default Credentials where available. |

Vite exposes `VITE_` values in the browser bundle. Put only public configuration there. Keep database passwords, Admin credentials and any credential files out of the repo and browser build. Do not log cookie headers, tokens, or passwords. [Vite environment variables](https://vite.dev/guide/env-and-mode), [Firebase web API keys](https://firebase.google.com/docs/projects/api-keys), [Firebase Admin setup](https://firebase.google.com/docs/admin/setup)

To verify against a separate local stack, set `PLAYWRIGHT_BASE_URL` to the running Vite origin and set `APP_ORIGIN` to that same origin. Start Vite with the alternate port and point `API_PROXY_TARGET` at the alternate loopback Express port. Use a disposable database and separate Auth Emulator instance if you intend to change fixture records or accounts.

## Verification scenarios

| Scenario | Expected result |
| --- | --- |
| Sign in on desktop and mobile as a student and each of the six staff roles | Correct portal and permitted navigation. Keyboard, visible focus, labels, status messages, and text contrast satisfy FR-009. |
| Read records with two students and two same-role staff members in different departments | Each student sees only owned records. Staff see records only in assigned departments. Missing and out-of-scope details are indistinguishable. |
| Review a record using the fictional grants | Assigned department staff can review. A role without the grant and staff outside the department are denied with no state change. An identical authorized retry preserves the original review. Add a second authorized reviewer in the same department in the isolated test and verify concurrent requests produce one persisted review. |
| Request access without a session, from the wrong portal, or with an unapproved role or assignment change | No protected data or changes. Access-control checks reject unexpected privilege fields and the portal has no self-service privileges endpoint. |
| Sign out, expire a session, disable an account, or remove a grant while signed in | Back navigation and a second tab cannot restore the ended session. A separate signed-in browser is unaffected by ordinary sign-out. The next affected request after expiry, disablement, or removal is denied. Uncommitted writes require explicit resubmission. |
| Sign in with invalid credentials, an unknown identity, a disabled identity, or missing access setup | Generic feedback before verification. Safe help after verified absence of portal access. A dependency outage produces retry guidance. |
| Repeat against the isolated hosted demo | Verify real Firebase token signatures, wrong-project rejection, disabled and revoked-user behavior, cookie behavior over HTTPS, and generic credential messages. Use fictional accounts only. |

See the [API contract](contracts/auth-api.md), [data model](data-model.md), and [specification outcomes](spec.md#measurable-outcomes).

For verified account help, sign in as `disabled@portal.example.test` with the demo seed password. This fixture has a Firebase identity and a disabled MySQL profile. It shows **Account unavailable** and **Back to sign in**. To test an expired review locally, expire only the signed-in reviewer's session in a disposable database, then submit a pending review. Confirm the portal prompts for sign-in again, the review is still pending after sign-in, and a fresh click is required.
