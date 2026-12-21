import "dotenv/config";

export type NodeEnv = "development" | "stage" | "production";

const rawEnv = process.env.NODE_ENV || "development";

const validEnvs: NodeEnv[] = ["development", "stage", "production"];
if (!validEnvs.includes(rawEnv as NodeEnv)) {
  throw new Error(
    `Invalid NODE_ENV "${rawEnv}". Expected one of: ${validEnvs.join(", ")}`,
  );
}

const NODE_ENV = rawEnv as NodeEnv;

const mongoUriByEnv: Record<NodeEnv, string | undefined> = {
  development: process.env.MONGO_URI_DEV,
  stage: process.env.MONGO_URI_STAGE,
  production: process.env.MONGO_URI_PROD,
};

const MONGODB_URI = mongoUriByEnv[NODE_ENV];
if (!MONGODB_URI) {
  throw new Error(`Missing MongoDB URI for NODE_ENV="${NODE_ENV}"`);
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function integerEnv(
  name: string,
  fallback: number,
  min: number,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const rawValue = process.env[name];
  if (rawValue === undefined || rawValue.trim() === "") return fallback;

  const value = Number(rawValue);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export const envConfig = {
  PORT: integerEnv("PORT", 8080, 1, 65_535),
  NODE_ENV,
  MONGODB_URI,

  get JWT_ACCESS_SECRET() {
    return requireEnv("JWT_ACCESS_SECRET");
  },
  get JWT_REFRESH_SECRET() {
    return requireEnv("JWT_REFRESH_SECRET");
  },
  JWT_ACCESS_EXPIRES_IN: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  JWT_ISSUER: process.env.JWT_ISSUER || "atomictasks-api",
  JWT_AUDIENCE: process.env.JWT_AUDIENCE || "atomictasks-client",
  CORS_ORIGINS: (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),

  BCRYPT_SALT_ROUNDS: integerEnv("BCRYPT_SALT_ROUNDS", 12, 10, 14),
  MAX_REFRESH_SESSIONS_PER_USER: Math.max(
    1,
    integerEnv("MAX_REFRESH_SESSIONS_PER_USER", 10, 0),
  ),
} as const;
