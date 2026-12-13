# Authentication and role-based access verification

## Local quickstart

Started isolated MySQL and Firebase Auth Emulator instances, applied the ordered migrations, and seeded fictional Firebase identities and MySQL fixtures. Started Express with the documented table and column grants and Vite with the same-origin proxy. The health route and sign-in exchange worked through the proxy.

All 13 backend tests and 36 Chromium browser tests passed. The browser suite ran on desktop and Pixel 7 profiles. A real keyboard-triggered staff review persisted after reload and appeared in the owning student's portal. The production build passed and reported a 575 kB minified JavaScript bundle.

## Fictional authorization matrix

| Fixture | Portal | Record reads | Review |
| --- | --- | --- | --- |
| Arts and Science students | Student | Own record only | Denied |
| Teacher | Staff | Arts | Denied |
| Arts and Science department staff | Staff | Assigned department only | Assigned department only |
| Chairperson | Staff | Science | Denied |
| Exam office staff | Staff | Science | Denied |
| Student affairs staff | Staff | Arts | Denied |
| System administrator | Staff | Science | Denied |
| Unassigned teacher | Staff | Empty | Denied |
| Disabled or unlinked account | Account help after verification | Denied | Denied |
| Signed-out, expired or revoked session | Sign-in recovery | Denied | Denied |

The backend checks covered browser-independent requests, missing and out-of-scope records with identical responses, privilege-change rejection, live removal of grants or assignments, review retries, and concurrent conflicting reviews. These grants are fictional fixtures for the verification scenarios.

## Success criteria

| Criterion | Result |
| --- | --- |
| SC-001 Correct landing | Passed locally. At least one student and all six staff roles opened the expected portal on both desktop and mobile. |
| SC-002 Authorization boundaries | Passed locally. All exercised unauthorized cases withheld protected data and left records and access unchanged. |
| SC-003 Session and access lifecycle | Passed locally for sign-out, expiry, account disabling, revocation, role changes and assignment removal. Hosted identity and HTTPS checks are [pending](hosted-validation.md). |
| SC-004 Unassisted journeys | Pending observation of ten human attempts. Ten keyboard-driven browser checks completed sign-in, landing and sign-out in 1.30 to 2.71 seconds. This measures automated execution time. |
| SC-005 Error guidance and accessibility | Passed locally. Verified generic credential failure, known expiry, denied access, account help and safe outage handling. See [accessibility results](accessibility-results.md). |
| SC-006 Managed authentication and fictional fixtures | Firebase selection and rationale are in [research](research.md). The local fixture and artifact review is recorded in [privacy results](privacy-results.md). |

For SC-004, start each attempt with the sign-in form visible and provide the fictional account credentials before starting the timer. Stop on the sign-out confirmation. Cover student and staff on both desktop and mobile. Record the portal, viewport, elapsed seconds, whether the landing was correct, whether sign-out completed, and whether help was needed. The criterion passes when at least nine of ten attempts reach the correct portal and complete sign-out unassisted within 60 seconds.
