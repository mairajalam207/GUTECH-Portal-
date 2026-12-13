# Implementation Plan: Authentication and Role-Based Access

**Git branch** `nextjs-fullstack` | **Spec Kit feature** `001-auth-role-access` | **Date** 2026-12-13 | **Spec** [Feature specification](spec.md)

**Input** Approved feature specification and [constitution v2.0.0](../../.specify/memory/constitution.md)

## Summary

Build a React and Vite frontend with student and staff entry points, and an Express API backed by MySQL. Firebase Authentication verifies identity. Express verifies the Firebase ID token at sign-in and gives the browser a revocable portal session. MySQL holds user profiles, roles, grants, staff assignments, and fictional records. Express checks the current session and permissions for every protected operation.

The instructor's permission to choose the stack supersedes the earlier provider-specific approval step. Constitution v2.0.0 keeps managed authentication mandatory and requires documenting the provider choice. [Research](research.md) records why Firebase meets that requirement.

## Technical Context

| Area | Plan |
| --- | --- |
| Language and runtime | JavaScript with a supported Node.js LTS compatible with the Vite version selected at implementation kickoff. |
| Frontend | React with Vite, Firebase Web SDK, and a router for sign-in, student, and staff views. |
| Backend | Node.js with Express and the Firebase Admin SDK. One access middleware pipeline, parameterized database queries, and a shared error mapping. |
| Storage | MySQL 8.4 with InnoDB. Keep Firebase credentials in Firebase and portal sessions and access data in MySQL. |
| Testing | Node's test runner for access rules and Express integration, plus browser end-to-end tests with Playwright for both portal experiences. Use the Firebase Auth Emulator, isolated MySQL fixtures, and a separate hosted Firebase demo check. |
| Platform | Desktop and mobile browsers. Same-origin HTTPS for a hosted demo. Vite proxies the API on loopback during development. |
| Performance goals | Retain the spec's 9 of 10 first-attempt sign-in-to-sign-out journeys within 60 seconds. Measure the live provider status lookup during demo verification. |
| Scale and scope | Two portals, one student role, six staff roles, and fictional records sufficient to exercise ownership, scoped reads, and a protected write. One role per account is the working assumption, pending confirmation. |

## Constitution Check

| Principle | Initial and post-design review |
| --- | --- |
| Security and privacy | Pass. Firebase handles identity. Express checks every protected operation against current MySQL access. Hosted traffic uses HTTPS. The plan separates public configuration from secrets and uses fictional fixtures. |
| Code quality | Pass. A frontend, a backend, and one relational store meet the requirement. The integration and session tradeoffs are documented in [research](research.md). |
| User experience and accessibility | Pass. Both experiences include responsive navigation, accessible form controls, loading, errors, keyboard focus, and the specified contrast checks. |
| Data and reliability | Pass. React validates sign-in fields, Firebase validates credentials, and Express validates exchange, identifiers, and write requests. MySQL transactions preserve review and access consistency. |
| Testing | Pass. The verification plan covers positive and negative flows for authentication, ownership, staff permissions, and state changes. |
| Spec-driven development | Pass. This plan and its Phase 0 and 1 artifacts define testable increments. Work that depends on university policies awaits confirmation. |

## Project Structure

### Documentation (this feature)

- [Phase 0 research](research.md)
- [Phase 1 data model](data-model.md)
- [Phase 1 API contract](contracts/auth-api.md)
- [Phase 1 setup and validation guide](quickstart.md)

### Source Code (repository root)

The paths below are proposed relative to the GU-Tech Smart Portal project root.

```text
frontend/
  src/
    auth/                 Firebase sign-in and portal session state
    pages/                Sign-in, student portal, staff dashboard, access errors
    components/           Shared accessible form and status components
    api/                  Same-origin requests and response handling
  tests/e2e/
backend/
  src/
    auth/                 Firebase verification and portal session lifecycle
    middleware/          Session context, authorization, request validation
    routes/              Auth, student, and staff route handlers
    db/                  MySQL pool and parameterized queries
  migrations/
  seeds/
  tests/
```

**Structure decision** Two npm projects keep browser and server dependencies and environment configuration separate. Keep route handlers short and centralize shared access checks. Add frontend sections only when an authorized feature needs them.

## Authentication and Authorization Flow

1. **Sign in.** React validates credential fields and sends credentials directly to Firebase Web Auth. The demo uses fictional email/password accounts. Use in-memory Firebase persistence. On success, send the Firebase ID token in the same-origin HTTPS exchange request. Express validates the request and uses `verifyIdToken(idToken, true)` to check the token against the configured project, including revocation and disabled-user checks. Accept only a Firebase authentication time within five minutes for demo exchanges. Resolve the verified UID to an active MySQL profile with a known role before issuing a session. [Firebase ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [Firebase Admin verification reference](https://firebase.google.com/docs/reference/admin/node/firebase-admin.auth.baseauth)
2. **Start the portal session.** Insert a session row with an absolute expiry, recording a digest of an opaque random secret. Within the same transaction, end any current browser session being replaced. Issue the secret as a host-only, HTTP-only, SameSite=Lax cookie with Secure enabled for HTTPS. Keep the browser cookie session-scoped, with a two-hour limit enforced by MySQL-backed validation. Clear transient Firebase Web Auth state after exchange. Reject another exchange for the same Firebase UID and authentication time. [Firebase persistence](https://firebase.google.com/docs/auth/web/auth-state-persistence), [Express security guidance](https://expressjs.com/en/advanced/best-practice-security/)
3. **Load the right experience.** Return minimal profile and capability information from the session exchange and `GET /api/me`. Route the student to the student portal and staff to their role's dashboard view. An unassigned staff member sees an empty state. React checks the current session before showing protected views and refreshes the context when access changes.
4. **Enforce access on every protected request.** Express verifies the opaque session, its expiry and revocation, and current application profile. Check Firebase current user status through Admin `getUser` and reject a missing or disabled Firebase account or a session authenticated before the user's revocation cutoff. Load current MySQL role, action grant, and ownership or staff assignment. Use the verified profile identity in the record query. Direct URL visits and API requests pass through the same checks. Where identity or access state cannot be established, withhold protected data. [Firebase session management](https://firebase.google.com/docs/auth/admin/manage-sessions)
5. **Enforce protected writes.** Require the configured Origin for mutations and validate input on Express. Scope the write to the authenticated profile and its current authorization. Recheck session, expiry, role, grants, and assignment under database locks before the demo review is written. Reject caller-supplied role or assignment changes and provide no browser operation to grant privileges. Keep provisioning limited to fictional setup fixtures operated outside the portal.
6. **Sign out and handle expiry.** Express revokes the current session in MySQL before confirming sign-out and clearing its cookie. React clears transient Firebase state and visible private data, tells other open portal tabs to clear private views, and returns to sign-in. Revalidate before protected content displays on reload, focus or browser history restoration. If the portal session expires, require fresh sign-in and explicit resubmission of any unfinished action. For invalid credentials or disabled accounts, use the safe messages defined in the [API contract](contracts/auth-api.md).

## Data, API, and Setup

The [proposed MySQL model](data-model.md) specifies keys, fixture grants, assignments, session state, and transaction behavior. The [API contract](contracts/auth-api.md) defines sign-in exchange, sign-out, current-user context, student and staff record reads, and a protected demo review. The [quickstart](quickstart.md) lists local tools, environment variables, intended commands, and expected outcomes.

## Incremental Delivery and Testing

| Increment | Verification |
| --- | --- |
| Firebase sign-in and portal session | Verify routing, valid and invalid credentials, missing or expired token or session, disabled profiles and Firebase identities, provider outage, sign-out persistence, browser history, and more than one tab. |
| Student portal and ownership | Verify the owned-record list, two distinct students, direct requests to protected routes, indistinguishable absent and out-of-scope detail responses, and no private data from denied requests. |
| Staff dashboard and scoped review | Run the role and assignment matrix for all six roles. Verify same-role users in different departments, unassigned staff, missing grants, removed assignments or roles, and denial of self-granted privileges. Check review retries and conflicting review attempts against persisted state. |
| Accessible demo and hosted-provider check | Check desktop and mobile, keyboard access, form labels, loading and error states, contrast, and the specification's measurable outcomes. Verify real token signatures and revocation using an isolated hosted Firebase project and fictional accounts. |

Use unit tests for allow and deny predicates and error mapping, Express integration tests with MySQL and emulator-backed sign-in, and browser tests for the user journeys. Integration checks cover validation, session invalidation, and lack of writes on denial. Collect demo timings and accessibility evidence against [SC-001 to SC-006](spec.md#measurable-outcomes).

## Open Decisions and Implementation Risks

| Item | Plan or decision needed |
| --- | --- |
| One role per account | Retain this assumption for the demo, pending confirmation. Confirm overlapping-role rules before planning workflows that need them. |
| Staff access and provisioning | Confirm real permissions, assignment scopes, and who may grant or disable access. The fictional grant matrix makes the demo testable. |
| University sign-in policy | Confirm the real sign-in method, session and inactivity rules, and help contact. Demo defaults are email/password, a two-hour absolute session, and generic contact guidance. |
| Firebase availability and latency | Status checks add latency and require Firebase availability. Measure the effect with fictional accounts and return a retry state when an identity check is unavailable. |
| Emulator and hosted behavior | The emulator issues unsigned tokens. Keep emulator flags loopback-only and reject them in hosted mode. Verify provider behavior with a separate demo project. [Firebase emulator guidance](https://firebase.google.com/docs/emulator-suite/connect_auth) |
| Environment and session consistency | Test that frontend, Admin SDK, and fixtures use the same project; check cookie and Origin behavior on local and hosted URLs. Test permission removal and duplicate review under concurrent requests. |
