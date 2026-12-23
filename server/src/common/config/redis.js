import { createClient } from "redis";
import envConfig from "./envConfig.js";
import logger from "../utils/logger.js";

export const redisClient = envConfig.REDIS_URL
  ? createClient({ url: envConfig.REDIS_URL })
  : null;

redisClient?.on("error", (error) => {
  logger.error(
    { errorName: error.name, errorCode: error.code },
    "Redis client error",
  );
});

export const connectRedis = async () => {
  if (!redisClient) {
    if (envConfig.NODE_ENV === "test") return null;
    throw new Error("REDIS_URL is required to initialize shared rate limiting");
  }

  if (!redisClient.isOpen) {
    await redisClient.connect();
  }

  return redisClient;
};

export const closeRedis = async () => {
  if (redisClient?.isOpen) {
    await redisClient.quit();
  }
};
