# Reusable Express server

This server is a JavaScript/ESM Express 5 starter. MongoDB is optional: the health endpoint and HTTP server run without it. On startup, `NODE_ENV` selects `MONGO_URI_DEV` for `development`/`dev`, `MONGO_URI_STAGE` for `staging`/`stage`, and `MONGO_URI_PROD` for `production`/`prod`. Other `NODE_ENV` values can use the generic `MONGO_URI`.

## Run

```sh
cp .env.example .env
pnpm install
pnpm dev
```

The health check is available at `GET /api/v1/health`. Run the focused checks with `pnpm test`.

## Structure

```text
src/
  app.js
  common/
    config/       # Environment and database configuration
    dto/          # Joi-backed base DTO
    middleware/  # Validation, 404, and error handling
    utils/        # API errors, responses, and async handler
  modules/
    health/       # Example feature module and route
```

Add a feature by creating a folder under `src/modules` with its routes, controller, service, model, and DTOs. Mount its router in `src/app.js`. To validate a request body, define a DTO extending `BaseDto` with a Joi `schema`, then add `validate(YourDto)` to the route before its handler.

`API_PREFIX` defaults to `/api/v1`. `CORS_ORIGIN` accepts `*` or a comma-separated list of allowed origins. In production, set it to the origins your client actually uses. Keep database credentials in your ignored `.env` file and configure each environment's URI independently.
