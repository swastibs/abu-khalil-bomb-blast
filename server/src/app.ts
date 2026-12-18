import express, { type Application } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import ApiResponse from "./common/utils/apiResponse.js";
import { errorHandler } from "./common/utils/apiError.js";

const app: Application = express();

app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.get("/", (_req, res) => {
  return ApiResponse.ok(res, "Server is running");
});

app.use((_req, res) => {
  return ApiResponse.notFound(res, "Route not found");
});

app.use(errorHandler);

export default app;
