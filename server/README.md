# AtomicTask API

Reusable Express 5 / Node.js 22 API starter with MongoDB, Joi validation, and a
production-oriented authentication module. Authentication business logic is in
controllers; routes compose validation, security middleware, and controllers.

## Local development

Requirements: Node.js 22.24.0, pnpm 12.30.1, MongoDB, and an SMTP server or
test Mailpit. Redis is optional in development; failed pings use the in-process
rate-limit store.

```sh
cp .env.example .env
pnpm install --frozen-lockfile
pnpm run dev
```

Configure MongoDB as a replica set for atomic token rotation, configure
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` for shared rate limits
in deployed environments, and configure SMTP or a local email capture service.
The API is at `http://localhost:8080`. Health and readiness endpoints are
`GET /healthz` and `GET /readyz`.

Run database-free tests with:

```sh
pnpm test:unit
```

Run the complete suite against a dedicated MongoDB replica-set database:

```sh
MONGO_URI_TEST=mongodb://127.0.0.1:27017/atomictask_test?replicaSet=rs0 pnpm test
```

The test command refuses to run unless `MONGO_URI_TEST` targets exactly
`atomictask_test` on a local MongoDB host; it never falls back to a development
or deployment URI.
The authentication integration suite is required and will not be skipped when
the test database is missing. Configure `MONGO_URI_TEST` in the local test
environment or CI, and never point it at a database containing non-test data.

CI runs the same suite with `pnpm test:coverage` and enforces 80% line and
function coverage for module services and the authentication controller.

## Configuration and deployment

Copy `.env.example` to `.env` for development. Secrets should be generated
independently with a cryptographically secure random generator and must not be
committed. Startup validates required values and exits on invalid configuration.

For container builds, staging/production configuration, backups, health
monitoring, and rollback steps, see the repository's
[deployment guide](../docs/DEPLOY.md).

`NODE_ENV` selects MongoDB by environment:

| `NODE_ENV` | Mongo variable |
| --- | --- |
| `development` / `dev` | `MONGO_URI_DEV` |
| `staging` / `stage` | `MONGO_URI_STAGE` |
| `production` / `prod` | `MONGO_URI_PROD` |

Staging and production need MongoDB configured as a replica set, Redis
reachable by every API instance, a working SMTP server, explicit
`CORS_ORIGINS`, and secure cookies. Google and GitHub credentials are optional;
configure only the providers you offer. Host the web app and API on one origin
or same-site subdomains and use `COOKIE_SAME_SITE=lax`. Use HTTPS end-to-end.
Set `TRUST_PROXY` to the exact numeric hop count for the deployment platform;
never use `true`. Do not expose MongoDB, Redis, or Mailpit publicly.

Create schema indexes as an explicit deploy step before starting the API:

```sh
pnpm db:indexes
```

The API disables automatic index creation and refuses startup if any schema
unique index is missing or has incompatible options.

## Authentication

Base path: `/api/v1/auth`. Requests and responses use JSON unless a route
redirects to the frontend. Every route validates body, query, and params;
unknown fields are rejected. Responses use:

```json
{ "success": true, "message": "…", "data": {} }
```

Errors use the same envelope with `success: false` and `data: null`.

### Routes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/csrf-token` | Set a CSRF cookie and return its matching header value |
| `POST` | `/register` | Create an unverified local account |
| `POST` | `/verify-email` | Consume a one-time email verification token |
| `POST` | `/resend-verification` | Request another verification email |
| `POST` | `/login` | Local email/password login |
| `POST` | `/refresh-token` | Rotate the refresh token |
| `POST` | `/logout` | Revoke the current refresh-token family |
| `POST` | `/logout-all` | Revoke all sessions and access tokens |
| `POST` | `/forgot-password` | Request a password-reset email |
| `POST` | `/reset-password` | Consume a password-reset token |
| `PATCH` | `/change-password` | Change a local password (Bearer access token) |
| `GET` | `/me` | Get the authenticated account |
| `GET` | `/google` | Start Google OAuth |
| `GET` | `/google/callback` | Complete Google OAuth |
| `GET` | `/github` | Start GitHub OAuth |
| `GET` | `/github/callback` | Complete GitHub OAuth |
| `POST` | `/oauth/exchange` | Exchange a one-time OAuth code for a session |

Register requires `email` and `name`. The inbox owner sets the password as part
of email verification; passwords must be at least 12 characters and no more
than 72 UTF-8 bytes. Login requires `email` and `password`. Verification and
reset routes accept a `token` and a new `password`; password change requires
`currentPassword` and `newPassword`.

Before cookie-setting or other state-changing browser requests, call
`GET /csrf-token` with credentials and an allowed `Origin`. Send the returned
`data.csrfToken` as `X-CSRF-Token` and retain the cookie. Login, refresh, and
logout require this double-submit CSRF check. OAuth exchange instead requires
the short-lived HttpOnly exchange cookie and an allowed `Origin`. Other
state-changing requests also require an allowed `Origin`.

The 15-minute access JWT is returned only in the `Authorization: Bearer …`
response header; CORS exposes that header to browser clients. The seven-day
opaque refresh token is only in an HttpOnly cookie. The API stores only its
SHA-256 hash. Refreshing rotates the token; detected reuse revokes the family.
Password changes/resets and logout-all increment the user token version,
invalidating existing access JWTs and refresh tokens.

Registration, resend, and forgot-password return the same generic response
regardless of whether an email is eligible. Verification, reset, OAuth-state,
and OAuth-exchange credentials are random, hashed at rest, expiring, and
single-use. OAuth-only users cannot use local password login/reset/change.

### Google and GitHub OAuth setup

Configure these values in `.env` (or the deployment secret manager):

- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `GOOGLE_CALLBACK_URL=https://api.example.com/api/v1/auth/google/callback`
- `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`,
  `GITHUB_CALLBACK_URL=https://api.example.com/api/v1/auth/github/callback`

Each provider is optional; when configuring one, set all three values and
register its callback URL exactly in the provider console. For Google, create
an OAuth client for a web application and allow the frontend origin in the
consent configuration. For GitHub, create an OAuth App with the API callback
URL. The GitHub strategy requests `user:email` and all raw email records so it
can require a verified address.

The API validates an expiring state value using a short-lived HttpOnly cookie
and MongoDB record, without server sessions. The exchange code is also held in
an HttpOnly, SameSite=Lax cookie and never placed in the redirect URL. The
frontend is redirected to `FRONTEND_URL/oauth/callback`, then POSTs an empty
JSON object to `/oauth/exchange` with credentials and an allowed Origin.
Explicit OAuth account linking is not supported; verified provider email may
be used to associate sign-ins. Access and refresh tokens are never placed in
redirect URLs.

## Tasks API

Every `/api/v1/tasks` endpoint requires a bearer access token. The API derives
the owner from that token; clients cannot choose or change `ownerId`. Mutations
also require an allowed `Origin`.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/tasks` | Create a task |
| `GET` | `/tasks` | List tasks with views, filters, search, and cursor pagination |
| `GET` | `/tasks/next` | Get a deterministic next-task suggestion |
| `GET` | `/tasks/:taskId` | Read one task |
| `PATCH` | `/tasks/:taskId` | Update task fields |
| `DELETE` | `/tasks/:taskId` | Soft-delete a task |
| `POST` | `/tasks/:taskId/restore` | Undo a soft delete |
| `POST` | `/tasks/:taskId/subtasks` | Add a one-level subtask |
| `PATCH` | `/tasks/:taskId/subtasks/:subtaskId` | Update a subtask |
| `DELETE` | `/tasks/:taskId/subtasks/:subtaskId` | Remove a subtask |

Tasks support a 1–200 character title, notes, `todo` / `in_progress` /
`completed` status, priority 1 (highest) through 4, important and urgent flags,
a `YYYY-MM-DD` due date, optional `HH:mm` UTC due time, tags, and one level of
subtasks. The server derives a UTC `dueAt` instant; date-only tasks are due at
23:59:59.999 UTC on that date. The `today` view includes overdue and today-due
unfinished tasks;
`upcoming` includes future-due unfinished tasks; `all` includes all active
tasks; and `completed` includes completed tasks. Lists accept `search`,
`status`, `priority`, `important`, `urgent`, `tag`, `dueFrom`, `dueTo`,
`limit` (1–100), and an opaque `cursor`. Results are ordered by creation time
and UUID, so a cursor can continue the same stable ordering.

`GET /tasks/next` selects an unfinished task by overdue status, soonest due
date/time, important and urgent flags, then priority (lower numbers rank
higher). Its response contains `task` and a one-line `reason`; both are `null`
when there is no unfinished task. Suggestion date and time comparisons use
UTC.

## Habits, progress, and user settings

All `/api/v1/habits`, `/api/v1/progress`, and `/api/v1/users` routes require a
bearer access token. Mutations also require an allowed `Origin`. Each habit and
habit log is scoped to its authenticated owner.

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/habits` | Create a daily or selected-weekday habit |
| `GET` | `/habits` | List active habits (`?archived=true` lists archived habits) |
| `GET` | `/habits/:habitId` | Read a habit |
| `PATCH` | `/habits/:habitId` | Update its name, description, or schedule |
| `POST` | `/habits/:habitId/archive` | Archive and free an active-habit slot |
| `POST` | `/habits/:habitId/restore` | Restore an archived habit if a slot is available |
| `POST` | `/habits/:habitId/check-ins` | Record today's or a recent check-in |
| `DELETE` | `/habits/:habitId/check-ins/:localDate` | Undo a check-in |
| `GET` | `/habits/:habitId/history` | Read streaks and the last 30 local calendar days |
| `GET` | `/progress` | Read seven local days of task and habit progress |
| `GET` | `/users/me` | Read the authenticated profile |
| `PATCH` | `/users/me` | Update `name`, IANA `timezone`, or `theme` (`system`, `light`, `dark`) |
| `GET` | `/users/me/export.json` | Download the owner's profile, tasks, habits, and habit logs |
| `GET` | `/users/me/export.csv` | Download the same data as CSV |
| `DELETE` | `/users/me` | Delete the account and its owned data |

A daily schedule uses `{"frequency":"daily"}`. A weekly schedule uses
`{"frequency":"weekly","weekdays":[0,2,4]}`; weekday numbers follow JavaScript
convention (Sunday `0` through Saturday `6`). Schedule changes take effect on
the next local calendar day, preserving historical streak and progress
calculations. Check-ins are idempotent for a habit and local date and may be
backdated by at most two local calendar days. Archived habits retain their
history and can be restored while an active slot is available.

The MVP currently enforces the free-plan limit of five active habits per
account using a MongoDB unique index, including concurrent creates and
restores. Billing and higher plan limits are not implemented. User timezone
settings are used for local dates and weekday schedules; stored check-ins keep
the timezone in effect when they were created. Calendar arithmetic is DST-safe.
The progress endpoint returns seven dates, completed task counts per date, and
the completion rate for habit check-ins scheduled during that period.

Profile updates reject unknown fields. The JSON export contains `user`,
`tasks`, `habits`, and `habitLogs`; the CSV export uses the same owner-scoped
records and prefixes formula-like cells to prevent spreadsheet formula
injection. Neither export includes passwords or authentication tokens.
Account deletion requires `{"confirm":true}` and transactionally removes the
user's tasks, habits, habit logs, and authentication/refresh tokens.

## Structure

```text
src/
  app.js
  common/
    config/       # Startup validation, MongoDB and Redis
    middleware/   # Request IDs, errors, 404, and Joi validation
    utils/        # API errors/responses, logging, async wrapper
  modules/
    auth/
      config/     # Passport strategies and sessionless OAuth state
      models/     # User, refresh-token, and one-time-token models
      middlewares/
      utils/      # Stateless password, token, cookie, and email helpers
      validators/
      auth.controller.js
      auth.route.js
    tasks/
      task.controller.js
      task.model.js
      task.route.js
      task.service.js
      task.validator.js
    habits/
      habit.controller.js
      habit.model.js
      habit.route.js
      habit.service.js
      habit-log.model.js
    progress/
      progress.controller.js
      progress.route.js
      progress.service.js
    users/
      user.controller.js
      user.route.js
      user.service.js
      user.validator.js
    health/
test/
```

Add a feature under `src/modules` and mount its router in `src/app.js`. Keep
request validation strict and use the shared response and error formats.
