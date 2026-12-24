# AtomicTask web

Next.js App Router frontend for AtomicTask, using TypeScript, Tailwind CSS, and
shadcn/ui components. The browser calls the Express API; the web app does not
contain business logic or connect to MongoDB.

## Local development

Use Node.js 22.24.0 and pnpm 12.30.1:

```sh
cp .env.example .env.local
pnpm install --frozen-lockfile
pnpm dev
```

Set `NEXT_PUBLIC_API_URL` to the Express API base URL, normally
`http://localhost:8080/api/v1`. Configure the API's `CORS_ORIGINS` to include
the frontend origin and set its `FRONTEND_URL` to the frontend URL. Start the
API and its dedicated MongoDB replica-set test/development database separately.

Authentication screens support registration, email verification, password
reset, email/password login, optional Google/GitHub OAuth, and profile
onboarding. Product screens include Today, task views/search/filters and
subtasks, habit schedules/check-ins/history/archive, seven-day progress, and
profile, theme, data-export, and account-deletion settings. These screens call
the authenticated Express API; the Next.js app does not contain product
business logic or database access. OAuth buttons are hidden unless the matching
`NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED` or `NEXT_PUBLIC_GITHUB_OAUTH_ENABLED` flag is
`true` and the provider is configured on the API.

Access tokens are held only in JavaScript memory. Session renewal uses the
API's HTTP-only refresh cookie and the Web Locks API to serialize refreshes
across tabs. The app does not write access tokens to local or session storage.
The theme preference may be saved locally; it is not an authentication
credential.

The workspace pages renew a session from the API's HTTP-only refresh cookie
when the in-memory access token is absent, and return unauthenticated users to
sign-in. Product data is not persisted in browser storage. Start the API with
the web app to use tasks, habits, progress, and account settings; API failures
are shown in the relevant screen with a retry path where applicable.

The web app includes an installable PWA manifest and a minimal offline
navigation fallback. The service worker caches only the generic offline page;
it never caches API responses, tasks, habits, or account data. Installation and
service workers require HTTPS outside localhost. On iPhone and iPad, install
AtomicTask from the browser's Share menu using Add to Home Screen.

## Validation

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm test:e2e
```

The Playwright browser journey uses deterministic API fixtures for sign-in and
adding a task; it does not replace the live API/staging integration checklist.
Container builds use Next.js standalone output. See the repository's
[deployment guide](../docs/DEPLOY.md) before configuring a staging environment.
