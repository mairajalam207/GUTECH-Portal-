# Accessibility verification

**Result** Passed on Chromium using the Playwright desktop Chrome and Pixel 7 profiles. Both viewports used an isolated local portal with fictional data.

| Check | Observed result |
| --- | --- |
| Keyboard and visible focus | Tab reached the skip link, email, password, submit, and sign-out controls in order. Enter moved focus to the main content or activated the focused control. Focused controls showed the 3 px outline. A keyboard-submitted staff review persisted after reload and was visible to the student who owned the record. |
| Labels and validation | Both required fields had associated visible labels. Empty submission focused the email field. Each field exposed its validation text through its accessible description. |
| Recovery focus | Account help and denied navigation focused the error heading. Returning from account help or an expired action focused the sign-in heading. |
| Loading and status | A delayed exchange exposed the signing-in status on both viewports. Verified error alerts, review confirmation, and sign-out confirmation used the expected status or alert semantics. |
| Responsive layout | The student portal and staff dashboard fit the viewport without horizontal overflow during the keyboard journeys. |

| Text and background | Contrast on both viewports |
| --- | ---: |
| Page text and headings | 14.46:1 |
| Links on the page | 8.51:1 |
| White buttons and blue button backgrounds | 9.13:1 |
| Informational status | 13.42:1 |
| Error alert | 7.90:1 |
| Success status | 8.00:1 |
| Form error text | 8.65:1 |

The lowest measured ratio was 7.90:1. The measurements cover the ordinary text and large-text thresholds in FR-009. Verification used browser keyboard events and accessibility-tree queries on the two viewport profiles.
