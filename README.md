# Sweety

[Public GitHub repository](https://github.com/pavanpeddisetti31-collab/sweety)

A private blood glucose journal built with **React, Node.js, Express and PostgreSQL** for the Kenpath Junior Full Stack Developer assignment.

Four daily check-ins, clear validation, and daily / month-to-date / previous-month reports. The interface works on desktop and mobile, includes keyboard-accessible dialogs, and keeps each account's readings separate.

![Sweety overview](screenshots/02-overview-desktop.png)

## Run the local preview

Requires **Node.js 24 LTS** and npm. From this folder:

```sh
npm ci
npm run setup
npm run dev
```

Open **http://127.0.0.1:5173**. Choose **Explore the demo**, or register an account.

The setup command creates `.env` with a random session secret, applies the schema and creates fictional demo data. Re-running it preserves existing accounts and readings.

| Demo email          | Demo password     |
| ------------------- | ----------------- |
| `demo@sweety.local` | `SweetyDemo!2027` |

The demo is a shared fictional account. Register a separate account for your own data. Demo credentials can be changed through `DEMO_EMAIL` / `DEMO_PASSWORD` **before seeding**; the quick-demo button intentionally targets the documented default account. Use regular sign-in for custom demo credentials.

The instant local preview uses **PGlite**, a filesystem-persisted PostgreSQL WASM build. The application also has a standard **node-postgres (`pg`)** adapter, uses the same SQL schema in both modes, and requires a standard PostgreSQL server in production. This is explicit: the local preview does not run a network PostgreSQL daemon. The API suite is also exercised against an isolated native PostgreSQL server; see verification below.

On Windows, a small NodeFS adapter handles directory permission bits that OneDrive can report differently from the actual Windows ACL. Disk persistence and restart behavior are covered by a regression test; no host ACL is changed by that adapter. Run only one local app/setup process against a given PGlite folder at a time. Standard PostgreSQL supports multiple application connections.

### Preview the built application

```sh
npm run build
npm start
```

Open **http://127.0.0.1:3001**. Both client and API are served by Express. Stop the development server first if it already uses port 3001. In development, writes are accepted from the configured frontend origin and the loopback Express origin. Production accepts only `APP_ORIGIN`.

## Run with standard PostgreSQL

Create an empty database and a dedicated database role, then update your local `.env`:

```dotenv
DB_DRIVER=postgres
DATABASE_URL=postgresql://sweety:your-local-password@127.0.0.1:5432/sweety
PG_SSL=false
```

```sh
npm run db:migrate
npm run db:seed
npm run dev
```

`db:migrate` applies the idempotent initial schema in a transaction. `db:seed` creates the configured demo account only if that email does not already exist; it never overwrites an account. A seed failure can be retried safely after removing that **disposable demo account** from the local database. Future schema changes should use numbered migrations instead of modifying an already-deployed initial schema.

### Optional Docker Compose

Requires Docker Engine with Compose. Run `npm run setup` first to create `.env` (or copy `.env.example` and supply a random `SESSION_SECRET`).

```sh
docker compose up --build -d
docker compose exec app npm run db:seed
```

Open **http://127.0.0.1:3001**. This configuration starts the app and PostgreSQL 18 with a health check and a named database volume. It is a local development setup using HTTP; the sample database password is deliberately local-only. `docker compose down` stops the services while retaining the database volume. Do not add `-v` unless you intend to erase that demo database.

## What is implemented

| Assignment requirement | Implementation                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| Sign-up and login      | Name, normalized unique email, bcrypt password hashes; persistent server-side sessions                         |
| Private data           | Every reading list, update, delete and report is filtered by the authenticated user ID                         |
| Reading CRUD           | Date, one of four fixed slots, integer value in mg/dl; edit and confirmed delete                               |
| Value validation       | Required, whole number, inclusive 40–600 range, enforced by API and database constraints                       |
| Date validation        | Valid calendar date, 1900 or later, no future dates according to the app timezone                              |
| Slot/day validation    | One reading per user/date/slot; four allowed slots guarantee at most four per day even under concurrent writes |
| Daily report           | Selected date; ordered slot list; count, minimum, maximum and average                                          |
| Month-to-date report   | First day of the selected month through the selected date, inclusive                                           |
| Monthly report         | Complete calendar month immediately before the selected date's month                                           |
| Empty reports          | Friendly empty states; null aggregates and count 0 rather than fabricated values                               |
| Submission material    | Install/run/test instructions, `.env.example`, seed data, screenshots and design notes                         |

Also implemented: API and journal pagination, daily-average line charts with an accessible data table, frontend form tests, CSV daily-summary export, Docker configuration and a CI workflow. No medical target ranges or treatment advice are inferred from the readings.

### Report example

For a selected date of **15 October 2026**:

- Daily: 15 October 2026.
- Month to date: 1–15 October 2026.
- Previous month: 1–30 September 2026.

Averages are calculated across **all individual readings**, not averaged daily averages, and rounded to one decimal. Chart points show daily averages; days without data are omitted and lines connect recorded days. All readings use **mg/dl**. Date-only values are kept as calendar dates; `APP_TIME_ZONE` defaults to **Asia/Kolkata** and defines “today” consistently on the server.

## Verification

```sh
npm test                 # API tests in isolated PGlite + React form tests
npm run build            # production frontend bundle
npm run test:postgres    # same API suite against isolated native PostgreSQL
npm run test:browser     # Chrome locally; Chromium on CI
```

`test:postgres` downloads its native binary through the pinned development dependency, starts it on loopback port **54339**, uses a disposable `.data/postgres-test` cluster, and stops/removes that test cluster on completion. It does not use your application database. On Linux, run this as a normal user, since PostgreSQL refuses to run as root. No system user is created by the script.

On local Windows, browser tests use installed **Google Chrome**. In a CI environment, install Chromium with `npx playwright install --with-deps chromium`. Run `npm run setup` and `npm run build` before the browser suite. Playwright starts the app if needed, or reuses the running local preview. The browser suite uses fictional accounts and refreshes the screenshots in `screenshots/`.

For an existing dedicated empty PostgreSQL **test** database, set `TEST_DATABASE_URL` and run `npm run test:api`. Never point this at a real application database: the suite deletes reading fixtures.

The CI workflow runs the build, API/form tests, API tests with a PostgreSQL service and browser workflows. [The first public GitHub Actions run passed](https://github.com/pavanpeddisetti31-collab/sweety/actions/runs/53129722318) on implementation commit 2b5c8de7ae51d093a1332a3df2ea32c893d5ebe7. Subsequent documentation-only status updates use skip-ci commits.

See [verification details](docs/TESTING.md) for the recorded checks and limitations.

## Project structure

```text
client/           React screens, forms, charts and styles
server/           Express API, sessions, shared validation and SQL schema
scripts/          Setup, schema application, demo seed and PostgreSQL verification
tests/            API integration, React form and browser workflow tests
screenshots/      Actual desktop, mobile, sign-in, form, journal and report screenshots
docs/             API, architecture, verification and interview preparation
submission/       Draft submission email and reviewer checklist
.github/workflows/ Automated checks for a future GitHub repository
```

## Configuration

Every supported environment setting is documented in [.env.example](.env.example). `.env`, database files, `node_modules` and build output are excluded from Git. The database adapter is selected by `DB_DRIVER`; `PGLITE_PATH` controls local persistence and `DATABASE_URL` controls standard PostgreSQL. `PG_SSL=true` enables TLS with certificate validation, using the system trust store.

For deployment, set `NODE_ENV=production`, `DB_DRIVER=postgres`, a random `SESSION_SECRET`, an **HTTPS** `APP_ORIGIN`, and `HOST=0.0.0.0` if the host needs a public interface. Terminate TLS with a reverse proxy. Set `TRUST_PROXY=1` only when exactly one trusted proxy is in front of Express, and prevent direct access around that proxy. The app uses HttpOnly, SameSite session cookies (Secure in production), CSRF tokens and origin checking, parameterized SQL, request size limits, authentication throttling and security headers. Sessions last eight hours of inactivity. Expired session rows are pruned when someone authenticates; a scheduled cleanup is preferable for a larger deployment.

## Notes: assumptions and tradeoffs

- The brief names “MERN + PostgreSQL” but explicitly requests PostgreSQL. The implementation uses **PostgreSQL rather than MongoDB**, with React / Express / Node.
- “Monthly” means the **previous calendar month**, as specified in the assignment, not the selected month. The UI names it “Previous month” to make that clear.
- Each day has exactly four possible slots. A unique database constraint plus a slot check constraint enforces the daily cap without a count-then-insert race.
- Readings represent recorded meter values. Editing is permitted and deletion asks for confirmation. No clinical thresholds or dosage suggestions are supplied.
- One application timezone keeps future-date validation and calendar boundaries consistent. Per-user timezones would be a future enhancement.
- Cookie sessions keep authentication tokens out of local storage. Password recovery, email verification, MFA, healthcare compliance, audit trails and backup automation are outside this small assignment's scope.
- The demo account is intentionally shared. Its “private” journal means other separately authenticated accounts cannot access it; people using the same demo credentials naturally share it.
- Redis, BullMQ and doctor access were omitted to keep the required features readable and testable. Database-backed sessions already work across app processes with a shared PostgreSQL database.
- With more time: versioned schema migrations, a fuller accessibility audit, automated retention/backup jobs, account recovery, session management, and more browser coverage around date boundaries.
- AI-assisted development was used. The implementation, assumptions, tests and an interview walkthrough are documented so the author can review and explain the work honestly.

## Screenshots

| Screen       | Preview                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------- |
| Sign in      | [Desktop](screenshots/01-sign-in.png)                                                         |
| Overview     | [Desktop](screenshots/02-overview-desktop.png) · [Mobile](screenshots/06-overview-mobile.png) |
| Reading form | [Add reading](screenshots/03-add-reading.png)                                                 |
| Reports      | [Previous month](screenshots/04-reports.png)                                                  |
| Journal      | [Paginated journal](screenshots/05-journal.png)                                               |

Built by **Pavan Kumar** for the Kenpath assignment. [MIT license](LICENSE).
