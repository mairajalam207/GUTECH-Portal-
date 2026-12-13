# Hosted Firebase validation

**Status** Pending. This workspace session has no configured isolated hosted portal or authenticated Firebase CLI access. The local Firebase Auth Emulator and MySQL checks passed. Hosted results and provider lookup timing require access to the isolated demo.

Use a separate hosted Firebase project and HTTPS portal with fictional accounts and MySQL fixtures. Keep backend credentials in the server environment and use an approved runtime identity. Build without the Firebase emulator setting, serve the frontend and API at one HTTPS origin, and configure the backend for that exact origin. [Firebase token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens)

| Check | Procedure and expected evidence | Result |
| --- | --- | --- |
| Signed ID token | Sign in normally using the fictional student or staff account and record a successful session exchange and protected response. Capture only statuses and elapsed times. | Pending |
| Project boundary | In an authorized second isolated Firebase project, obtain a genuine signed token for a fictional account. Submit it to the demo's session exchange from the configured origin. Expect `401 INVALID_IDENTITY`, no cookie issued, and no application session created. | Pending |
| Credential privacy | Confirm email enumeration protection in the project. Compare wrong password, nonexistent email, and provider-disabled sign-in through the portal. Expect identical pre-verification feedback. Use an app-disabled fixture with valid provider credentials to confirm account-help guidance after verification. [Firebase password authentication](https://firebase.google.com/docs/auth/web/password-auth) | Pending |
| Disable and revoke | Create separate sessions for disposable accounts. Disable one account at Firebase and revoke the other account's refresh tokens after its recorded sign-in time. Verify the next protected request is denied and the old portal session cannot be used again. [Firebase session management](https://firebase.google.com/docs/auth/admin/manage-sessions) | Pending |
| HTTPS cookie | Inspect cookie attributes after a successful hosted sign-in. Expect the `__Host-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, and no `Domain`. After sign-out expect the browser cookie to be cleared and the previous session denied. Record attribute names and statuses. | Pending |
| Provider lookup time | Time the server's Firebase account-status lookup during successful protected requests. Record sample count, median and range in milliseconds under normal demo conditions. Keep identity, cookie and token material out of the measurements. | Pending |
