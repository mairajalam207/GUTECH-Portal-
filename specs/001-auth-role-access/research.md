# Phase 0 Research

## Identity and credential validation

**Decision** Use Firebase Web Auth for email/password sign-in in the fictional demo. Validate required fields in React. Firebase validates credentials on its server. Express validates the exchange request and verifies the Firebase ID token with Admin SDK `verifyIdToken(idToken, true)` against the configured project before trusting the UID. Require recent Firebase authentication and normalize pre-verification credential failures. Enable and confirm email enumeration protection in the hosted demo project. [Firebase password sign-in](https://firebase.google.com/docs/auth/web/password-auth), [ID token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens), [Admin SDK verification reference](https://firebase.google.com/docs/reference/admin/node/firebase-admin.auth.baseauth)

**Rationale** Firebase manages password validation and the portal can link verified identities to application profiles without handling password storage. Email/password gives the team a repeatable fictional-account demo.

**Alternatives considered** University single sign-on remains a future policy decision. Custom password storage conflicts with the managed-authentication requirement.

## Session lifecycle

**Decision** Exchange each recent Firebase sign-in for a revocable, opaque MySQL-backed portal session. Keep SDK persistence in memory and clear Firebase client state after exchange. On protected requests, check the portal session and current profile, and use Firebase Admin `getUser` to detect disabled or deleted identities and compare the session's Firebase authentication time to `tokensValidAfterTime` when present. Use same-origin cookies and an exact Origin check on state-changing requests. [Firebase session management](https://firebase.google.com/docs/auth/admin/manage-sessions), [Firebase web persistence](https://firebase.google.com/docs/auth/web/auth-state-persistence), [Express security guidance](https://expressjs.com/en/advanced/best-practice-security/)

**Rationale** A single MySQL session row makes current-browser sign-out immediate and leaves other sessions alone. The portal has a clear expiry, and a Firebase refresh cannot silently continue an expired portal session. The design adds a provider lookup on protected requests. Measure that cost in the demo and deny access when current status cannot be verified.

**Alternatives considered** Firebase client sign-out alone leaves bearer-token validity to Firebase. Per-user Firebase token revocation is useful for account-wide access removal. A Firebase session cookie would still need a server-side record for revoking one browser session independently.

## Role and assignment storage

**Decision** Use a single role foreign key per profile for the demo, pending confirmation. Store explicit action grants per role and exact department assignments for the fictional staff records. Read current grants and assignments on every request. Use parameterized MySQL queries and InnoDB constraints. For writes, check authorization with current, transactionally locked rows before persisting a change. [MySQL foreign keys](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html), [MySQL locking reads](https://dev.mysql.com/doc/refman/8.4/en/innodb-locking-reads.html)

**Rationale** Role, assignment, and record ownership are separate concepts and can be inspected directly in fixture data. The demo needs only exact department matches.

**Alternatives considered** Firebase custom claims would introduce token refresh into role changes. A user-to-role join table and hierarchical assignment model would require confirmed multi-role and scoping rules.

## Local and hosted verification

**Decision** Use the Firebase Auth Emulator and an isolated local MySQL schema for repeatable checks. Use a separate hosted Firebase demo project with fictional accounts to verify signed tokens, email-enumeration behavior, and account revocation outside emulator mode. Use public Firebase Web configuration in Vite and server-only Application Default Credentials for hosted Admin SDK access. [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth), [Environment isolation](https://firebase.google.com/docs/projects/dev-workflows/overview-environments), [Firebase API keys](https://firebase.google.com/docs/projects/api-keys), [Firebase Admin setup](https://firebase.google.com/docs/admin/setup), [Vite environment variables](https://vite.dev/guide/env-and-mode)

**Rationale** The emulator is suitable for repeatable functional checks and issues unsigned tokens. The hosted check verifies provider behavior using real signatures. One Vite development proxy keeps browser requests same-origin in local development. [Vite proxy options](https://vite.dev/config/server-options)

**Alternatives considered** Hosted-only testing depends on external availability. Mock-only tests leave provider integration unverified.

## Decisions held for confirmation

The demo has explicit defaults. Confirm whether one role per account is appropriate, which real roles may act on which records, who can manage access, and any university sign-in, session, and support rules before planning work that relies on those policies.
