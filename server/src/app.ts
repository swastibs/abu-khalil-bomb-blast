import express, { type Application } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import passport from "./modules/auth/auth.passport.js";
import authRoutes from "./modules/auth/auth.routes.js";
import { envConfig } from "./common/config/envConfig.js";
import ApiResponse from "./common/utils/apiResponse.js";
import { errorHandler } from "./common/utils/apiError.js";

const app: Application = express();

if (envConfig.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, !origin || envConfig.CORS_ORIGINS.includes(origin));
    },
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.use(passport.initialize());

app.get("/", (_req, res) => {
  return ApiResponse.ok(res, "Server is running");
});

app.use("/api/v1/auth", authRoutes);

app.use((_req, res) => {
  return ApiResponse.notFound(res, "Route not found");
});

app.use(errorHandler);

export default app;
