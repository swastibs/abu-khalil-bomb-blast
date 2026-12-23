# AtomicTask API

Reusable Express 5 / Node.js 22 API starter with MongoDB, Joi validation, and a
production-oriented authentication module. Authentication business logic is in
controllers; routes compose validation, security middleware, and controllers.

## Local development

Requirements: Node.js 22+, pnpm, and Docker Compose.

```sh
cp .env.example .env
pnpm install --frozen-lockfile
docker compose up --build app
```

The local stack runs MongoDB as a single-node replica set (needed for atomic
token rotation), Redis for shared rate limits, and Mailpit for email capture.
The API is at `http://localhost:8080`; Mailpit is at
`http://localhost:8026`. The health and readiness endpoints are
`GET /healthz` and `GET /readyz`.

Run the unit and database-backed integration suites with:

```sh
docker compose run --build --rm test
```

`pnpm test` runs the fast tests directly. The MongoDB integration suite is
skipped when `MONGO_URI` is not set; use Compose to exercise transactions and
all authentication routes.

## Configuration and deployment

Copy `.env.example` to `.env` for development. Secrets should be generated
independently with a cryptographically secure random generator and must not be
committed. Startup validates required values and exits on invalid configuration.

`NODE_ENV` selects MongoDB by environment:

| `NODE_ENV` | Mongo variable |
| --- | --- |
| `development` / `dev` | `MONGO_URI_DEV` |
| `staging` / `stage` | `MONGO_URI_STAGE` |
| `production` / `prod` | `MONGO_URI_PROD` |

Production needs MongoDB configured as a replica set, Redis reachable by every
API instance, a working SMTP server, explicit `CORS_ORIGINS`, both OAuth apps
configured, and `COOKIE_SECURE=true`. Use HTTPS end-to-end. If the frontend and
API are cross-site, set `COOKIE_SAME_SITE=none`; this requires secure cookies.
Set `TRUST_PROXY` to the exact trusted proxy hop count or setting for the
deployment platform. Do not expose MongoDB, Redis, or Mailpit publicly.

The Dockerfile builds a non-root Node 22 runtime image. The included Compose file
is for local development and testing, not production orchestration.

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

Register requires `email`, `name`, and `password`; passwords must be at least
12 characters and no more than 72 UTF-8 bytes. Login requires `email` and
`password`. Verification/reset routes accept a `token`; password reset also
requires `password`; password change requires `currentPassword` and
`newPassword`.

Before cookie-setting or other state-changing browser requests, call
`GET /csrf-token` with credentials and an allowed `Origin`. Send the returned
`data.csrfToken` as `X-CSRF-Token` and retain the cookie. Login, refresh, logout,
and OAuth exchange require this double-submit CSRF check. State-changing
requests also require an allowed `Origin`.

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

Register each callback URL exactly in the provider console. For Google, create
an OAuth client for a web application and allow the frontend origin in the
consent configuration. For GitHub, create an OAuth App with the API callback
URL. The GitHub strategy requests `user:email` so it can resolve private email
addresses; the provider must return a verified email.

The API validates an expiring state value using a short-lived HttpOnly cookie
and MongoDB record, without server sessions. It redirects to
`FRONTEND_URL/oauth/callback?code=...`; that code is short-lived and single-use.
The frontend must POST `{ "code": "…" }` to `/oauth/exchange` with credentials,
the allowed Origin, and CSRF header/cookie. Access and refresh tokens are never
placed in redirect URLs.

## Structure

```text
src/
  app.js
  common/
    config/       # Startup validation, MongoDB and Redis
    dto/          # Joi-backed base DTO
    middleware/   # Request IDs, errors, 404, and body validation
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
    health/
test/
```

Add a feature under `src/modules` and mount its router in `src/app.js`. Keep
request validation strict and use the shared response and error formats.
