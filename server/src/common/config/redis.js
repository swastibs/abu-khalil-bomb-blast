import { redis } from "../../../lib/redis.js";
import envConfig from "./envConfig.js";
import logger from "../utils/logger.js";

export const redisClient = redis;
export let upstashRedis = redis;

const requiresSharedRedis = (nodeEnv) =>
  ["staging", "stage", "production", "prod"].includes(nodeEnv);

export const connectRedis = async (
  client = upstashRedis,
  nodeEnv = envConfig.NODE_ENV,
) => {
  if (!client) {
    if (requiresSharedRedis(nodeEnv)) {
      throw new Error(
        "Upstash Redis credentials are required in deployed environments",
      );
    }
    return null;
  }

  try {
    await client.ping();
    return client;
  } catch (error) {
    if (requiresSharedRedis(nodeEnv)) throw error;
    upstashRedis = null;
    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Upstash Redis unavailable; using the in-process rate-limit store",
    );
    return null;
  }
};

export const closeRedis = async () => {};
