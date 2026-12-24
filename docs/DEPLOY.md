# Staged deployment guide

This repository contains portable container builds and CI checks. No cloud
provider, domain, credentials, or live environment has been selected or
configured. Do not deploy from this guide until staging values have been
reviewed and the user has approved the staging release.

## Service topology

Use separate staging and production resources for the web app, API, MongoDB,
Upstash Redis, SMTP credentials, OAuth applications, and secrets. A supported
default topology is:

- `https://app.example.com` serves the Next.js web container.
- `https://api.example.com` serves the Express API container.
- Both hosts use HTTPS and are same-site subdomains. Keep
  `COOKIE_SAME_SITE=lax` and `COOKIE_SECURE=true`.
- Allow only the frontend origin in the API's `CORS_ORIGINS`.

A same-origin reverse proxy is also supported. Route `/api/v1` to the API and
other paths to the web app, then build the web image with
`NEXT_PUBLIC_API_URL=/api/v1`. The platform must preserve the correct host and
forwarded-protocol headers. Do not set `TRUST_PROXY` to `true`; configure the
exact numeric proxy hop count seen by Express.

## Build immutable images

Both images pin Node.js 22.24.0 and pnpm 12.30.1. Build and publish a new image
for each source revision; deploy an immutable commit-SHA tag, not `latest`.

```sh
docker build --file server/Dockerfile --tag <registry>/atomictask-api:<commit-sha> server

docker build --file web/Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com/api/v1 \
  --tag <registry>/atomictask-web:<commit-sha> web
```

`NEXT_PUBLIC_API_URL` and OAuth enablement flags are compiled into the web
image. Build separate images for staging and production when their API URLs or
OAuth flags differ. Never pass secrets as Docker build arguments; use the
hosting platform's runtime secret manager for API credentials.

The API container runs as the non-root `node` user, exposes port 8080, and
checks `/readyz`. The web container runs the Next.js standalone server as
`node`, exposes port 3000, and checks `/login`. Use these health checks in the
hosting platform as well.

## API environment

Set the following values in each environment's secret manager. Keep staging
and production values independent.

| Variable | Requirement |
| --- | --- |
| `NODE_ENV` | `staging` or `production` |
| `PORT` | Platform-assigned port, normally 8080 |
| `API_PREFIX` | `/api/v1` |
| `MONGO_URI_STAGE` / `MONGO_URI_PROD` | Dedicated Atlas replica-set URI for that environment |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Environment-specific Upstash REST credentials |
| `JWT_ACCESS_SECRET` | Unique cryptographically random secret, at least 32 characters |
| `JWT_ISSUER` / `JWT_AUDIENCE` | Keep stable within an environment and distinct between environments |
| `FRONTEND_URL` | Exact public frontend origin, such as `https://app.example.com` |
| `CORS_ORIGINS` | Comma-separated exact frontend origins; no wildcard |
| `COOKIE_SAME_SITE` | `lax` |
| `COOKIE_SECURE` | `true` in staging and production |
| `TRUST_PROXY` | Exact integer hop count between the internet and Express |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | Verified transactional email service |
| `SMTP_USER`, `SMTP_PASSWORD` | Required in deployed environments and must be set together |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` | Optional complete set |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_CALLBACK_URL` | Optional complete set |
| `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` | Optional rate-limit tuning |
| `LOG_LEVEL` | Use `info` or `warn` in deployed environments |

The API validates startup configuration and requires production MongoDB,
Upstash, CORS, and SMTP settings. It rejects insecure cookies in staging and
production. Do not copy `.env.example` values into a public deployment without
replacing every development value.

## Web build settings

Pass these build arguments to the web image:

| Argument | Requirement |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | API base URL ending in `/api/v1`, or `/api/v1` when using a same-origin proxy |
| `NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED` | `true` only when Google OAuth is configured on the API |
| `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED` | `true` only when GitHub OAuth is configured on the API |

For app/API subdomains, set `CORS_ORIGINS=https://app.example.com` and
`FRONTEND_URL=https://app.example.com`. Register these exact API callback URLs
with OAuth providers when enabled:

- `https://api.example.com/api/v1/auth/google/callback`
- `https://api.example.com/api/v1/auth/github/callback`

For a same-origin proxy, use the public origin for `FRONTEND_URL` and
`CORS_ORIGINS`; configure the proxy routes before attempting sign-in. Verify
CSRF, refresh-cookie, OAuth-exchange, and logout flows in staging before
production.

## Database indexes and deployment order

The API disables automatic index creation and refuses to start without its
required unique indexes. Before deploying a new API image, run the index
deployment script as a one-off job using that environment's API image and
MongoDB secret:

```sh
docker run --rm \
  --env NODE_ENV=staging \
  --env MONGO_URI_STAGE \
  --entrypoint node \
  <registry>/atomictask-api:<commit-sha> \
  scripts/create-indexes.js
```

Use `NODE_ENV=production` and the production MongoDB secret for the production
one-off job. Review index changes and duplicate-data risk before running them.
The deployment script fails on index errors; do not start the new API image
until it completes successfully.

## Staging release checklist

1. Select the host, region, domain, MongoDB Atlas plan, Upstash plan, and
   transactional email provider. Create isolated staging resources and secrets.
2. Configure DNS and HTTPS for the app and API hosts. Confirm the configured
   proxy hop count and network access rules for MongoDB and Redis.
3. Configure and verify the sender domain's SPF, DKIM, and DMARC records.
4. Configure separate staging OAuth applications and callback URLs if OAuth
   will be tested.
5. Build and publish both images from one commit. Run the staging index job,
   then deploy the API and web images.
6. Require successful server tests with 80% line/function coverage and the
   Playwright sign-in/task-creation journey in CI. These automated browser
   tests use API fixtures; they do not prove the live service integration.
7. Confirm `/healthz` and `/readyz`, email verification and reset delivery,
   login/refresh/logout, OAuth if configured, task/habit/progress flows,
   export, and account deletion with test accounts.
8. Check API error rates, response latency, rate-limit behavior, browser
   console/CSP errors, and service-worker behavior. Confirm no task content or
   credentials appear in logs.
9. Take a staging backup and restore it into an isolated database. Record the
   restore time and verify the restored data before considering production.

Use a provider-managed backup/PITR plan for each Atlas environment and test
restores on a schedule. Redis contains rate-limit state, not the source of
truth for user data. Select an error-tracking and uptime-monitoring service
before production; monitor both health endpoints and alert on API errors,
latency, failed email delivery, and unhealthy instances.

## Rollback and production approval

- Keep the prior image tags and deployment configuration available.
- For an application-only regression, redeploy the previous API and web image
  tags and verify health and authentication flows.
- Treat database index changes separately. Do not blindly roll back indexes;
  inspect their compatibility and restore from backup only under the data
  recovery procedure.
- Before production, verify the successful staging restore, monitoring,
  uptime alerts, domain/TLS, mail deliverability, OAuth callbacks, CI scans,
  and the rollback operator/runbook.
- Production deployment is a separate approval gate. Do not promote or deploy
  production until the user explicitly approves it.

## Provider and monthly cost estimate

No hosting provider, region, domain, traffic level, email volume, or plan has
been selected, so a defensible monthly estimate cannot yet be calculated.
Before staging approval, record the selected plans and current provider
pricing for:

| Service | Selection needed for estimate |
| --- | --- |
| API and web hosting | Provider, region, instance size, replicas, and monthly runtime |
| MongoDB Atlas | Region, cluster tier, storage, backup/PITR, and data transfer |
| Upstash Redis | Region, request volume, storage, and plan |
| Transactional email | Provider, monthly message volume, dedicated IP if needed |
| Domain and DNS | Registrar, renewal, and any paid DNS features |
| Monitoring/error tracking | Provider, event volume, retention, and alerting tier |

Include staging and production separately, plus storage, backups, logs, egress,
and expected growth. Re-check the current plan limits and provider prices when
the target environment is selected; do not treat free-tier limits as a
production capacity commitment.
