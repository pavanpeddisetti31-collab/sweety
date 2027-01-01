# Verification record

Local checks performed on Windows with Node.js 24.21.0, 1 January 2027.

| Check                                       | Result                                                                                                            |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| API and persistence suite with PGlite       | 43 tests passed                                                                                                   |
| Same core API behavior on native PostgreSQL | 43 tests passed: 42 core API tests on PostgreSQL 18 plus the separate PGlite disk-restart regression              |
| React reading form suite                    | 6 tests passed                                                                                                    |
| Chrome browser suite                        | 3 workflows passed                                                                                                |
| Production build                            | Passed; local fonts and separate React/chart bundles                                                              |
| Automated WCAG 2 A/AA and 2.1 AA scan       | No detected violations on sign-in, populated overview and add-reading dialog                                      |
| Desktop and mobile                          | Screenshots captured at 1440×1000 and 390×844; no document-level horizontal overflow in the checked phone screens |

API tests cover registration, email normalization, bcrypt verification, duplicate accounts, password byte limits, login/logout session rotation, CSRF/origin checks, authentication throttling, malformed/oversized JSON, reading CRUD, per-user list/report/edit/delete isolation, all value boundaries, invalid/future dates, slot conflicts, competing duplicate writes, the four-slot cap, editing at capacity, pagination, database check constraints, report arithmetic, weighted averages, inclusive date boundaries, January/year transitions, leap years, timezone midnight, empty periods and safe headers.

The persistence test writes a disposable on-disk journal, closes it, reopens it, verifies the first reading and writes a second. On Windows it also simulates the read-only directory attribute that exposed a restart issue. The Windows filesystem adapter normalizes directory access bits inside the local WASM mount; actual Windows ACL enforcement remains in the host filesystem. This does not affect the standard PostgreSQL adapter.

Form tests cover required/out-of-range/fractional values, selected-slot numeric payloads, server error feedback without losing input, edit requests, Escape close and keyboard focus wrapping.

Browser workflows cover the seeded demo, report selection, CSV download, journal pagination, screenshots, mobile navigation and overflow checks; plus a fresh account, empty states, form errors, saving, reload persistence, editing, duplicate rejection, delete cancellation/confirmation and sign-out. The screenshot workflow checks for page errors and browser console errors.

## Defects found and corrected during verification

- The first setup did not create the parent directory for PGlite persistence; setup now creates it.
- Windows/OneDrive directory stat bits blocked reopening an existing PGlite store even though the Windows ACL permitted file writes. The Windows-only NodeFS adapter fixes the virtual directory permission interpretation. Existing readings were retained and reopen checks pass.
- The built preview's origin initially differed from the Vite origin. Development explicitly permits the configured origin and the loopback Express origin; production remains restricted to the configured HTTPS origin.
- Supporting copy needed more contrast, and the completion indicator needed a valid ARIA role. Both were fixed and the targeted automated accessibility scan now passes.
- Chart dependencies were split into separate bundles, fonts were bundled locally, and source was formatted for review.

## Limits

These are local results, not a claim of a formal accessibility/security audit. The axe scan samples three screens; manual screen-reader and broad cross-browser testing remain future work. Chrome was used for browser workflows. No load test, hosted deployment, real patient dataset, clinical validation, Docker execution, database backup/restore drill or remote GitHub Actions run was performed. Docker and CI configurations are supplied for reproduction but are not described as verified deployments.

The local preview uses fictional data in PGlite; standard PostgreSQL is exercised by integration tests and required for production. Database files and credentials are excluded from Git. The submission email is a draft and the repository has not been published while the user reviews the preview.
