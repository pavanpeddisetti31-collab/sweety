# API reference

All routes start with `/api`. JSON response bodies use `{ error, errors? }` for errors. `errors` maps form fields to readable messages. No API response is cached.

Start with `GET /auth/me`. It returns `{ user, csrfToken, today, timeZone, slots }` and sets an HttpOnly session cookie. `user` is null when signed out. Include the cookie on later requests, and send `X-CSRF-Token` on every POST, PUT and DELETE. Authentication rotates the cookie and token; use the new returned `csrfToken`. In a browser, write requests must come from an allowed origin.

| Method | Route                                       | Behavior                                                      |
| ------ | ------------------------------------------- | ------------------------------------------------------------- |
| GET    | `/health`                                   | Database connectivity status; no authentication               |
| GET    | `/auth/me`                                  | Account/session metadata and CSRF bootstrap                   |
| POST   | `/auth/register`                            | `{ name, email, password }`; 201 plus user and new CSRF token |
| POST   | `/auth/login`                               | `{ email, password }`; 200 plus user and new CSRF token       |
| POST   | `/auth/logout`                              | Invalidates session; 204                                      |
| GET    | `/readings?page=1&limit=20&date=2027-01-01` | Own readings; date filter optional; limit 1–100               |
| POST   | `/readings`                                 | `{ date, slot, value }`; 201 with `{ reading }`               |
| PUT    | `/readings/:id`                             | Full replacement of editable fields; 200 with `{ reading }`   |
| DELETE | `/readings/:id`                             | Own reading only; 204                                         |
| GET    | `/reports?type=daily&date=2027-01-01`       | Daily / mtd / monthly summary                                 |

A reading is `{ id, date, slot, value }`. `date` is `YYYY-MM-DD`; `value` is a JSON integer from 40 to 600. Allowed slots are `fasting`, `after_breakfast`, `after_lunch`, `after_dinner`. A user's date/slot is unique. Invalid input is 400, a duplicate/cap conflict is 409, and another user's or missing reading is 404. Missing authentication is 401 and invalid CSRF/origin is 403. Login/register throttling returns 429 after 30 attempts per IP in 15 minutes.

Reading list results are `{ readings, page, limit, total, totalPages }`, ordered by date descending, then chronological slot order. A page beyond the end is empty; totalPages is 0 for an empty journal.

Reports return `{ type, date, range: { start, end }, stats: { count, lowest, highest, average }, readings, trend }`. Missing dates default to the server's current calendar date. `readings` is populated for daily reports. `trend` has one row per recorded date: `{ date, count, lowest, highest, average }`. Empty periods return count 0, null minimum/maximum/average, and empty arrays. The aggregate average is rounded to one decimal; the UI formats a trailing zero.

The monthly range is the previous calendar month. Dates in the future are rejected. Every query uses the session's user ID, never a user-supplied ownership identifier.
