import { createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { Ratelimit } from "@upstash/ratelimit";
import envConfig from "../../../common/config/envConfig.js";
import { upstashRedis } from "../../../common/config/redis.js";

export const createRateLimiter = (
  name,
  limit = envConfig.RATE_LIMIT_MAX,
  keyGenerator,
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
          keyGenerator?.(req) || req.ip || req.socket?.remoteAddress;
        if (!identifier) {
          throw new Error("A client identifier is required for rate limiting");
        }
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

  const options = {
    windowMs: envConfig.RATE_LIMIT_WINDOW_MS,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many requests. Please try again later.",
      data: null,
    },
  };
  if (keyGenerator) options.keyGenerator = keyGenerator;

  return rateLimit(options);
};

const loginAccountKey = (req) => {
  const normalizedEmail = String(req.body.email).trim().toLowerCase();
  const emailHash = createHash("sha256").update(normalizedEmail).digest("hex");
  return `account:${emailHash}`;
};

const authenticatedAccountKey = (req) => `account:${String(req.user._id)}`;

export const globalRateLimiter = createRateLimiter(
  "global",
  envConfig.RATE_LIMIT_MAX,
);
export const loginRateLimiter = createRateLimiter(
  "login",
  envConfig.AUTH_RATE_LIMIT_MAX,
  loginAccountKey,
);
export const registerRateLimiter = createRateLimiter(
  "register",
  envConfig.AUTH_RATE_LIMIT_MAX,
);
export const refreshTokenRateLimiter = createRateLimiter(
  "refresh-token",
  Math.max(envConfig.AUTH_RATE_LIMIT_MAX, 20),
);
export const logoutAllRateLimiter = createRateLimiter(
  "logout-all",
  envConfig.AUTH_RATE_LIMIT_MAX,
  authenticatedAccountKey,
);
export const changePasswordRateLimiter = createRateLimiter(
  "change-password",
  envConfig.AUTH_RATE_LIMIT_MAX,
  authenticatedAccountKey,
);
export const meRateLimiter = createRateLimiter(
  "me",
  envConfig.AUTH_RATE_LIMIT_MAX,
  authenticatedAccountKey,
);
export const forgotPasswordRateLimiter = createRateLimiter(
  "forgot-password",
  envConfig.AUTH_RATE_LIMIT_MAX,
);
export const resetPasswordRateLimiter = createRateLimiter(
  "reset-password",
  envConfig.AUTH_RATE_LIMIT_MAX,
);
export const verificationRateLimiter = createRateLimiter(
  "email-verification",
  envConfig.AUTH_RATE_LIMIT_MAX,
);
