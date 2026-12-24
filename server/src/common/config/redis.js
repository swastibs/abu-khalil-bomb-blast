import { redis } from "../../../lib/redis.ts";
import envConfig from "./envConfig.js";
import logger from "../utils/logger.js";

export const redisClient = redis;
export const upstashRedis = redis;

export const connectRedis = async () => {
  try {
    if (redisClient) {
      await redisClient.ping();
      return redisClient;
    }

    if (envConfig.NODE_ENV === "production") {
      throw new Error("Upstash Redis credentials are required in production");
    }
    return null;
  } catch (error) {
    if (envConfig.NODE_ENV === "production") throw error;
    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Upstash Redis unavailable; using the in-process rate-limit store",
    );
    return null;
  }
};

export const closeRedis = async () => {};
