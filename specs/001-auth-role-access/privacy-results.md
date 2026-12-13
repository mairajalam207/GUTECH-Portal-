# Privacy verification

**Result** Passed for the isolated local verification and the production build made with placeholder public Firebase settings.

| Check | Observed result |
| --- | --- |
| Fictional fixtures | Reviewed all 12 seeded identities, with `demo-` UIDs, reserved `portal.example.test` email addresses, and fictional display names. Both fictional records link to demo student owners. Integration accounts use generated fictional credentials. |
| Frontend artifacts | Scanned the generated HTML, CSS, and JavaScript for runtime and setup passwords, the demo password, fixture email addresses and record text, private key material, JWTs, portal session cookies and active emulator endpoints. The scan found none of those values. |
| Logs | Scanned the local Express and Auth Emulator logs and the backend test capture for the same sensitive values. The simulated provider and MySQL outages emitted the stable service error and a request ID. The injected token, exception details, credentials, cookies and private records were absent. |
| Source and ignored files | Checked that local environment files, setup and test settings, service-account JSON and build output are ignored. The Firebase sign-in client keeps transient authentication in memory. Protected API responses use `Cache-Control: no-store`. |

Hosted logging and provider settings remain part of [hosted verification](hosted-validation.md).
