import "dotenv/config";
import Joi from "joi";

const mongoUriVariableByEnvironment = {
  development: "MONGO_URI_DEV",
  dev: "MONGO_URI_DEV",
  staging: "MONGO_URI_STAGE",
  stage: "MONGO_URI_STAGE",
  production: "MONGO_URI_PROD",
  prod: "MONGO_URI_PROD",
};

const environmentSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid(
      "development",
      "dev",
      "staging",
      "stage",
      "production",
      "prod",
      "test",
    )
    .default("development"),
  PORT: Joi.number().integer().min(1).max(65535).default(8080),
  API_PREFIX: Joi.string()
    .pattern(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/)
    .default("/api/v1"),
  MONGO_URI_DEV: Joi.string()
    .uri({ scheme: ["mongodb", "mongodb+srv"] })
    .allow("")
    .default(""),
  MONGO_URI_STAGE: Joi.string()
    .uri({ scheme: ["mongodb", "mongodb+srv"] })
    .allow("")
    .default(""),
  MONGO_URI_PROD: Joi.string()
    .uri({ scheme: ["mongodb", "mongodb+srv"] })
    .allow("")
    .default(""),
  MONGO_URI_TEST: Joi.string()
    .uri({ scheme: ["mongodb", "mongodb+srv"] })
    .allow("")
    .default(""),
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ISSUER: Joi.string().min(1).default("atomictask-api"),
  JWT_AUDIENCE: Joi.string().min(1).default("atomictask-client"),
  CORS_ORIGINS: Joi.string().allow("").default("http://localhost:3000"),
  FRONTEND_URL: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .default("http://localhost:3000"),
  UPSTASH_REDIS_REST_URL: Joi.string()
    .uri({ scheme: ["https"] })
    .allow(""),
  UPSTASH_REDIS_REST_TOKEN: Joi.string().allow(""),
  COOKIE_SAME_SITE: Joi.string().valid("lax").default("lax"),
  COOKIE_SECURE: Joi.boolean(),
  TRUST_PROXY: Joi.number().integer().min(0).default(0),
  GOOGLE_CLIENT_ID: Joi.string().allow("").default(""),
  GOOGLE_CLIENT_SECRET: Joi.string().allow("").default(""),
  GOOGLE_CALLBACK_URL: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .allow(""),
  GITHUB_CLIENT_ID: Joi.string().allow("").default(""),
  GITHUB_CLIENT_SECRET: Joi.string().allow("").default(""),
  GITHUB_CALLBACK_URL: Joi.string()
    .uri({ scheme: ["http", "https"] })
    .allow(""),
  SMTP_HOST: Joi.string().allow("").default(""),
  SMTP_PORT: Joi.number().integer().min(1).max(65535).default(1025),
  SMTP_USER: Joi.string().allow("").default(""),
  SMTP_PASSWORD: Joi.string().allow("").default(""),
  SMTP_FROM: Joi.string().allow("").default(""),
  RATE_LIMIT_WINDOW_MS: Joi.number().integer().min(1000).default(900000),
  RATE_LIMIT_MAX: Joi.number().integer().min(1).default(100),
  AUTH_RATE_LIMIT_MAX: Joi.number().integer().min(1).default(10),
  LOG_LEVEL: Joi.string()
    .valid("fatal", "error", "warn", "info", "debug", "trace", "silent")
    .default("info"),
}).unknown(true);

export const resolveMongoUri = (nodeEnv, variables = process.env) => {
  if (nodeEnv.toLowerCase() === "test") {
    return variables.MONGO_URI_TEST?.trim() || null;
  }

  const uriVariable = mongoUriVariableByEnvironment[nodeEnv.toLowerCase()];

  if (uriVariable) {
    return variables[uriVariable]?.trim() || null;
  }

  return null;
};

export const resolveCookieSecure = (nodeEnv, override) => {
  const secure = override ?? !["development", "test"].includes(nodeEnv);

  if (["staging", "production"].includes(nodeEnv) && !secure) {
    throw new Error("COOKIE_SECURE must be true in deployed environments");
  }

  return secure;
};

const { value, error } = environmentSchema.validate(process.env, {
  abortEarly: false,
  convert: true,
});

if (error) {
  const invalidVariables = error.details
    .map(({ path, type }) => `${path.join(".")} (${type})`)
    .join(", ");
  throw new Error(`Invalid environment configuration: ${invalidVariables}`);
}

const environmentAliases = {
  dev: "development",
  stage: "staging",
  prod: "production",
};
const NODE_ENV = environmentAliases[value.NODE_ENV] ?? value.NODE_ENV;
const MONGO_URI =
  NODE_ENV === "test"
    ? value.MONGO_URI_TEST.trim() || null
    : resolveMongoUri(value.NODE_ENV, value);
const UPSTASH_REDIS_REST_URL = value.UPSTASH_REDIS_REST_URL?.trim() || null;
const UPSTASH_REDIS_REST_TOKEN = value.UPSTASH_REDIS_REST_TOKEN?.trim() || null;
const CORS_ORIGINS = value.CORS_ORIGINS.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (CORS_ORIGINS.includes("*")) {
  throw new Error(
    "CORS_ORIGINS must be an explicit allowlist; * is not allowed",
  );
}

for (const origin of CORS_ORIGINS) {
  try {
    if (new URL(origin).origin !== origin) {
      throw new Error();
    }
  } catch {
    throw new Error("CORS_ORIGINS must contain only valid URL origins");
  }
}

const deployedEnvironment = ["staging", "production"].includes(NODE_ENV);
const requiredDeployedVariables = [
  [
    NODE_ENV === "production" ? "MONGO_URI_PROD" : "MONGO_URI_STAGE",
    MONGO_URI,
  ],
  ["UPSTASH_REDIS_REST_URL", UPSTASH_REDIS_REST_URL],
  ["UPSTASH_REDIS_REST_TOKEN", UPSTASH_REDIS_REST_TOKEN],
  [
    "CORS_ORIGINS",
    process.env.CORS_ORIGINS && CORS_ORIGINS.length
      ? CORS_ORIGINS.join(",")
      : null,
  ],
  ["FRONTEND_URL", process.env.FRONTEND_URL],
  ["SMTP_HOST", value.SMTP_HOST],
  ["SMTP_USER", value.SMTP_USER],
  ["SMTP_PASSWORD", value.SMTP_PASSWORD],
  ["SMTP_FROM", value.SMTP_FROM],
  ["SMTP_PORT", process.env.SMTP_PORT],
  ["TRUST_PROXY", process.env.TRUST_PROXY],
];

if (deployedEnvironment) {
  const missingVariables = requiredDeployedVariables
    .filter(([, configuredValue]) => !configuredValue)
    .map(([name]) => name);

  if (missingVariables.length) {
    throw new Error(
      `Missing required ${NODE_ENV} environment variables: ${missingVariables.join(", ")}`,
    );
  }
}

if (NODE_ENV === "production" && CORS_ORIGINS.includes("*")) {
  throw new Error("CORS_ORIGINS must not contain * in production");
}

if (NODE_ENV !== "test" && !MONGO_URI) {
  throw new Error(`MongoDB URI is not configured for NODE_ENV=${NODE_ENV}`);
}

if (NODE_ENV !== "test" && (!value.SMTP_HOST || !value.SMTP_FROM)) {
  throw new Error(
    "SMTP_HOST and SMTP_FROM are required outside the test environment",
  );
}

if (Boolean(value.SMTP_USER) !== Boolean(value.SMTP_PASSWORD)) {
  throw new Error("SMTP_USER and SMTP_PASSWORD must be configured together");
}

for (const provider of ["GOOGLE", "GITHUB"]) {
  const hasAnyProviderConfig = [
    value[`${provider}_CLIENT_ID`],
    value[`${provider}_CLIENT_SECRET`],
    value[`${provider}_CALLBACK_URL`],
  ].some(Boolean);
  const hasCompleteProviderConfig =
    value[`${provider}_CLIENT_ID`] &&
    value[`${provider}_CLIENT_SECRET`] &&
    value[`${provider}_CALLBACK_URL`];

  if (hasAnyProviderConfig && !hasCompleteProviderConfig) {
    throw new Error(
      `${provider}_CLIENT_ID, ${provider}_CLIENT_SECRET, and ${provider}_CALLBACK_URL must be configured together`,
    );
  }
}

const COOKIE_SAME_SITE = value.COOKIE_SAME_SITE;
const COOKIE_SECURE = resolveCookieSecure(NODE_ENV, value.COOKIE_SECURE);

const TRUST_PROXY = value.TRUST_PROXY;

const envConfig = Object.freeze({
  NODE_ENV,
  PORT: value.PORT,
  API_PREFIX: value.API_PREFIX.replace(/\/+$/, ""),
  MONGO_URI,
  UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN,
  JWT_ACCESS_SECRET: value.JWT_ACCESS_SECRET,
  JWT_ISSUER: value.JWT_ISSUER,
  JWT_AUDIENCE: value.JWT_AUDIENCE,
  CORS_ORIGINS,
  FRONTEND_URL: value.FRONTEND_URL.replace(/\/+$/, ""),
  COOKIE_SAME_SITE,
  COOKIE_SECURE,
  TRUST_PROXY,
  GOOGLE_CLIENT_ID: value.GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: value.GOOGLE_CLIENT_SECRET,
  GOOGLE_CALLBACK_URL: value.GOOGLE_CALLBACK_URL,
  GITHUB_CLIENT_ID: value.GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET: value.GITHUB_CLIENT_SECRET,
  GITHUB_CALLBACK_URL: value.GITHUB_CALLBACK_URL,
  SMTP_HOST: value.SMTP_HOST,
  SMTP_PORT: value.SMTP_PORT,
  SMTP_USER: value.SMTP_USER,
  SMTP_PASSWORD: value.SMTP_PASSWORD,
  SMTP_FROM: value.SMTP_FROM,
  RATE_LIMIT_WINDOW_MS: value.RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX: value.RATE_LIMIT_MAX,
  AUTH_RATE_LIMIT_MAX: value.AUTH_RATE_LIMIT_MAX,
  LOG_LEVEL: value.LOG_LEVEL,
});

export default envConfig;
