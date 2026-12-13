# Portal API Contract

The React client calls Express at the same origin under `/api`. Firebase receives the email and password directly. Protected browser requests send only the portal's host-only, HTTP-only session cookie. Responses involving login, session state, private content, or access errors use `Cache-Control: no-store`. Check the exact configured Origin on state-changing browser requests and require JSON for exchanges. Reject unexpected fields on all input with a defined schema.

| Method and path | Authentication and authorization | Result |
| --- | --- | --- |
| `POST /api/auth/session` | Accepts JSON with `idToken` only. Verify the token and recent Firebase authentication, then resolve an active profile and role by UID. Reject reuse of the same Firebase sign-in. | `201`, session cookie, and the same portal context as `GET /api/me`. Rotate any current browser session after successful exchange. |
| `DELETE /api/auth/session` | End the session identified by the cookie. An absent, already-ended, or expired session is safe to sign out. No upstream identity lookup is required for sign-out. | `204` after durable revocation or confirmation there is no live session. Clear the cookie. If persistence cannot be confirmed, return `503` and allow retry before reporting success. |
| `GET /api/me` | Active portal session and recognized role. | `200` with profile ID, display name, portal audience, role code, and allowed UI capabilities. These capabilities are for presentation. |
| `GET /api/student/records` | Student audience and `student:records:read`. Scope by caller's verified profile ID. | `200` with the caller's fictional records or an empty list. |
| `GET /api/student/records/:id` | Student audience and `student:records:read`. Require ownership. | `200` with the owned record, or `404` for missing or unowned records. |
| `GET /api/staff/records` | Staff audience and `staff:records:read`. Filter by current department assignments. | `200` with allowed records or an empty list. |
| `GET /api/staff/records/:id` | Staff audience and `staff:records:read`. Require a matching department assignment. | `200` with the allowed record, or `404` for a missing or out-of-scope record. |
| `PUT /api/staff/records/:id/review` | Staff audience and `staff:records:review`. Require a matching department assignment and no caller-supplied reviewer or role. Body is empty. | `204` for the first successful review or an authorized retry by the same reviewer. `409` if a different reviewer already completed it. `404` when the record is missing or out of scope. |

Record responses contain the minimal demo fields such as ID, summary, and review status. No signup, role assignment, permission administration, or account provisioning endpoint is defined. Credential attempts do not create application profiles.

## Error and client behavior

| Status | Conditions | Client response |
| --- | --- | --- |
| `400` | Malformed input or invalid identifier format | Provide correction feedback. |
| `401` | Missing, invalid, expired, or revoked authentication | Clear protected views and prompt for sign-in. Show a session-expired message only when expiry is known. Require explicit resubmission of any uncommitted action after sign-in. |
| `403` | Wrong portal audience, missing action permission, invalid Origin, or access unavailable for a verified identity | Show access-denied or account-help guidance as appropriate. Reveal no profile status to unverified users. |
| `404` | Resource absent or outside an otherwise authorized caller's ownership or assignment | Return the same response for both outcomes. |
| `409` | A different reviewer already recorded the decision, or the Firebase sign-in was already exchanged | Explain the record status only to an authorized caller. For an already-exchanged sign-in, prompt for a fresh sign-in. |
| `503` | Identity or data service prevents current access or sign-out from being confirmed | Display retry guidance and withhold protected data. |

Use stable application error codes with safe messages. Raw provider errors, tokens, cookies, and private records stay out of error payloads and logs. React shows one generic credential failure before identity verification and gives retry guidance for network or rate-limit failures.

| Code | Recovery |
| --- | --- |
| `SIGN_IN_REQUIRED` | Sign in for an absent, invalid, or revoked portal session. |
| `INVALID_IDENTITY` | Start a fresh Firebase sign-in after a rejected token exchange. |
| `SESSION_EXPIRED` | Sign in again. Reopen the affected record and explicitly submit any unfinished action. |
| `ACCOUNT_UNAVAILABLE` | After identity verification or presentation of a previously issued live session, show generic help for unavailable portal access. Disabled, deleted, missing, and unrecognized account setup share the same message. |
| `ACCESS_DENIED` | Return to the permitted portal or continue with the actions still available. |
| `SERVICE_UNAVAILABLE` | Retry when Firebase or MySQL is available. Withhold protected content while current access cannot be confirmed. |
