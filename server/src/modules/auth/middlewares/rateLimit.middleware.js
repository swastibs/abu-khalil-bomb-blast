import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import envConfig from "../../../common/config/envConfig.js";
import { redisClient } from "../../../common/config/redis.js";

export const createRateLimiter = (name, limit = envConfig.AUTH_RATE_LIMIT_MAX) => {
  const store =
    envConfig.NODE_ENV === "test"
      ? undefined
      : new RedisStore({
          prefix: `atomictask:rate-limit:${name}:`,
          sendCommand: (...args) => redisClient.sendCommand(args),
        });

  return rateLimit({
    windowMs: envConfig.RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    store,
    message: {
      success: false,
      message: "Too many requests. Please try again later.",
      data: null,
    },
  });
};

export const authRateLimiter = createRateLimiter("auth");
export const loginRateLimiter = createRateLimiter("login");
export const registerRateLimiter = createRateLimiter("register");
export const forgotPasswordRateLimiter = createRateLimiter("forgot-password", 5);
export const resetPasswordRateLimiter = createRateLimiter("reset-password", 5);
export const verificationRateLimiter = createRateLimiter("email-verification", 5);
