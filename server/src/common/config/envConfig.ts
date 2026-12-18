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

export const envConfig = {
  PORT: Number(process.env.PORT) || 8080,
  NODE_ENV,
  MONGODB_URI,
};
