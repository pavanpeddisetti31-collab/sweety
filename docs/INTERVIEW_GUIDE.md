# Explain the assignment in your own words

Read and run this project before submitting it. Be candid that AI-assisted tools helped with implementation. The useful demonstration is being able to trace the code, explain the choices, and make a small change yourself.

## A two-minute walkthrough

1. Sign in with the fictional demo account. Explain the four slots and daily summary.
2. Open Add reading. Demonstrate the missing-value error, then save an available slot.
3. Edit the saved value; show that the report updates. Explain the duplicate-slot constraint.
4. Open My journal, move between pages, and show the delete confirmation.
5. Open Reports. Explain Daily, Month to date and Previous month with an example selected date.
6. Show the mobile layout, README setup steps, and a short test run.

## Questions to practice

**How do you stop one user reading another user's data?**

Express uses a server-side authenticated session. All reading/report queries filter by `req.session.userId`. Update/delete also include that condition; supplying another user's record ID yields 404. See `server/app.js` and the ownership integration test.

**Why use a unique constraint instead of counting first?**

Two simultaneous requests can both observe a count below four. Four valid slot values combined with a unique user/date/slot key guarantee the limit inside PostgreSQL. The integration suite exercises competing writes.

**How is an average calculated?**

SQL runs `ROUND(AVG(value), 1)` over individual readings in the inclusive report date range. It does not average daily averages, which could give equal weight to days with different reading counts.

**What does monthly mean here?**

The complete month before the selected date's month, following the brief. For 15 October: September 1–30. The UI calls it Previous month.

**Where are passwords and login tokens stored?**

Passwords are bcrypt hashes in `users`, using cost 12. The browser has an HttpOnly session cookie; the session is stored in the database. A separate session-bound CSRF token is sent with mutations. Login regenerates the session.

**Why is there a 72-byte password limit?**

Bcrypt uses at most 72 input bytes. Rejecting longer passwords avoids silently treating different long passwords as equivalent. UTF-8 byte length matters for non-ASCII text.

**Why PGlite and PostgreSQL?**

The reviewer can preview locally without installing a database. Deployment uses a standard PostgreSQL service through `pg`; the same API suite runs against native PostgreSQL. PGlite is explicitly disclosed and production refuses it.

**What would you improve?**

Versioned migrations, account recovery/email verification, per-user timezones, session management, backups, deeper accessibility review and broader browser tests. Explain why Redis/BullMQ/doctor access were optional and not needed for the required functionality.

## Trace one change

For a reading save: `client/ReadingForm.jsx` → `client/api.js` → CSRF/auth middleware → `writeReading` in `server/app.js` → parameterized SQL → database constraints → JSON result → refreshed React data.
