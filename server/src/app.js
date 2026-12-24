import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
import envConfig from "./common/config/envConfig.js";
import ApiError from "./common/utils/apiError.js";
import errorHandler from "./common/middleware/error.middleware.js";
import notFound from "./common/middleware/notFound.middleware.js";
import requestLogger from "./common/middleware/requestId.middleware.js";
import { upstashRedis } from "./common/config/redis.js";
import healthRouter from "./modules/health/health.routes.js";
import passport from "./modules/auth/config/passport.js";
import authRouter from "./modules/auth/auth.route.js";
import { globalRateLimiter } from "./modules/auth/middlewares/rateLimit.middleware.js";
import taskRouter from "./modules/tasks/task.route.js";
import habitRouter from "./modules/habits/habit.route.js";
import progressRouter from "./modules/progress/progress.route.js";
import userRouter from "./modules/users/user.route.js";

const app = express();

app.set("trust proxy", envConfig.TRUST_PROXY);
app.use(helmet());
app.use(requestLogger);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || envConfig.CORS_ORIGINS.includes(origin)) {
        return callback(null, true);
      }

      return callback(ApiError.forbidden("Origin is not allowed"));
    },
    credentials: true,
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-CSRF-Token",
      "X-Request-Id",
    ],
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    exposedHeaders: ["Authorization", "X-Request-Id"],
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: "100kb" }));
app.use(passport.initialize());
app.use(envConfig.API_PREFIX, globalRateLimiter);

app.get("/healthz", (req, res) =>
  res.status(200).json({
    success: true,
    message: "Service is healthy",
    data: { status: "ok" },
  }),
);

app.get("/readyz", (req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  const redisReady =
    envConfig.NODE_ENV === "test" ||
    envConfig.NODE_ENV === "development" ||
    Boolean(upstashRedis);
  const ready = databaseReady && redisReady;

  return res.status(ready ? 200 : 503).json({
    success: ready,
    message: ready ? "Service is ready" : "Service is not ready",
    data: { ready },
  });
});

app.use(`${envConfig.API_PREFIX}/health`, healthRouter);
app.use(`${envConfig.API_PREFIX}/auth`, (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  return next();
});
app.use(`${envConfig.API_PREFIX}/auth`, authRouter);
app.use(`${envConfig.API_PREFIX}/tasks`, taskRouter);
app.use(`${envConfig.API_PREFIX}/habits`, habitRouter);
app.use(`${envConfig.API_PREFIX}/progress`, progressRouter);
app.use(`${envConfig.API_PREFIX}/users`, userRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
