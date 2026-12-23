import "dotenv/config";

const mongoUriVariableByEnvironment = {
  development: "MONGO_URI_DEV",
  dev: "MONGO_URI_DEV",
  staging: "MONGO_URI_STAGE",
  stage: "MONGO_URI_STAGE",
  production: "MONGO_URI_PROD",
  prod: "MONGO_URI_PROD",
};

export const resolveMongoUri = (nodeEnv, variables = process.env) => {
  const uriVariable =
    mongoUriVariableByEnvironment[nodeEnv.toLowerCase()];

  if (uriVariable) {
    return variables[uriVariable]?.trim() || null;
  }

  return variables.MONGO_URI?.trim() || null;
};

const port = Number(process.env.PORT ?? 8080);
const apiPrefix = process.env.API_PREFIX ?? "/api/v1";
const nodeEnv = process.env.NODE_ENV ?? "development";
const corsOrigins = process.env.CORS_ORIGIN
  ?.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535");
}

if (!apiPrefix.startsWith("/") || apiPrefix.endsWith("/")) {
  throw new Error("API_PREFIX must start with / and must not end with /");
}

const envConfig = Object.freeze({
  NODE_ENV: nodeEnv,
  PORT: port,
  API_PREFIX: apiPrefix,
  CORS_ORIGIN: corsOrigins?.length ? corsOrigins : "*",
  MONGO_URI: resolveMongoUri(nodeEnv),
});

export default envConfig;
