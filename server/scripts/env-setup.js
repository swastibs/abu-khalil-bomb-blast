process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-access-secret-not-for-deployment-32-bytes";
process.env.OAUTH_STATE_SECRET =
  "test-only-oauth-state-secret-not-for-deployment";
process.env.CORS_ORIGINS = "http://localhost:3000";
process.env.RATE_LIMIT_MAX = "10000";
process.env.AUTH_RATE_LIMIT_MAX = "10000";
