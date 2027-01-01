# Architecture and decisions

```mermaid
flowchart LR
  Browser[React browser client] -->|JSON /api + session cookie| API[Express API]
  API --> Auth[Bcrypt + CSRF + database sessions]
  API --> Validation[Calendar and reading validation]
  API --> DB[Database adapter]
  DB --> PG[Standard PostgreSQL via pg]
  DB --> Local[PGlite for instant local preview]
```

The Vite dev server proxies `/api` to Express on port 3001. The built app is served directly by Express. The browser calls `auth/me` to get session state, the application timezone/current date, and a CSRF token. State is held in React and refreshed after successful writes. Responses from stale date/period requests are cancelled with AbortController.

Users, readings and sessions live in relational tables. Users have a unique normalized email and bcrypt hash. A foreign key associates each reading with its owner. Sessions store only a user ID, CSRF token and cookie metadata in JSON; they never store the password. Sessions rotate at authentication, expire after eight idle hours and are invalidated on sign-out.

Reading mutation SQL includes the authenticated user's ID. A precheck yields a 404 for another user's ID, and the update/delete statement independently repeats the ownership condition. Parameterized queries separate values from SQL syntax. Bounded list pagination avoids loading the full history into the browser.

`UNIQUE(user_id, reading_date, slot)` and a `CHECK` restricting the slot to exactly four possibilities guarantee no duplicate slot and at most four readings per day, including concurrent requests. The database also checks the value range. The API validates integer types, true calendar dates and future dates before querying, so invalid input gets field-level feedback.

Calendar dates are transported as strings. PostgreSQL `to_char` explicitly formats them without JavaScript's host-timezone conversion. “Today” is calculated with Intl using the configured app timezone. The previous month uses calendar arithmetic and handles January and leap years. SQL computes report aggregates over raw readings; the daily chart is a separate grouping rather than a source for the overall average.

The code intentionally uses PostgreSQL-specific SQL (JSONB, identity columns, to_char, numeric rounding). PGlite is a PostgreSQL-based preview convenience, not a SQLite substitute. Standard PostgreSQL goes through a pooled `pg` connection and is required when `NODE_ENV=production`.

Rendering user input through React escapes display text. Production responses use Helmet's CSP; fonts and icons are local. No API access token is kept in local storage. Request bodies are limited to 16 KiB, sessions are server-side, cookie security follows the environment, and auth endpoints are throttled. A real deployment additionally needs HTTPS, backups, monitoring, recovery and an appropriate privacy/security review.
