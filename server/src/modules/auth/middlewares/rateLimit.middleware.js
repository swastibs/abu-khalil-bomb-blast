import { rateLimit } from "express-rate-limit";
import { Ratelimit } from "@upstash/ratelimit";
import envConfig from "../../../common/config/envConfig.js";
import { upstashRedis } from "../../../common/config/redis.js";

export const createRateLimiter = (
  name,
  limit = envConfig.AUTH_RATE_LIMIT_MAX,
) => {
  if (envConfig.NODE_ENV !== "test" && upstashRedis) {
    const limiter = new Ratelimit({
      redis: upstashRedis,
      prefix: `atomictask:rate-limit:${name}:`,
      limiter: Ratelimit.slidingWindow(
        limit,
        `${Math.ceil(envConfig.RATE_LIMIT_WINDOW_MS / 1000)} s`,
      ),
      analytics: true,
    });

    return async (req, res, next) => {
      try {
        const identifier =
          req.ip ||
          req.socket?.remoteAddress ||
          req.get("x-forwarded-for") ||
          "anonymous";
        const result = await limiter.limit(identifier);

        res.setHeader("X-RateLimit-Limit", String(limit));
        res.setHeader("X-RateLimit-Remaining", String(result.remaining));
        res.setHeader("X-RateLimit-Reset", String(result.reset));

        if (!result.success) {
          return res.status(429).json({
            success: false,
            message: "Too many requests. Please try again later.",
            data: null,
          });
        }

        return next();
      } catch (error) {
        return next(error);
      }
    };
  }

  return rateLimit({
    windowMs: envConfig.RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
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
export const forgotPasswordRateLimiter = createRateLimiter(
  "forgot-password",
  5,
);
export const resetPasswordRateLimiter = createRateLimiter("reset-password", 5);
export const verificationRateLimiter = createRateLimiter(
  "email-verification",
  5,
);
