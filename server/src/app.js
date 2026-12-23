import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import envConfig from "./common/config/envConfig.js";
import errorHandler from "./common/middleware/error.middleware.js";
import notFound from "./common/middleware/notFound.middleware.js";
import healthRouter from "./modules/health/health.routes.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: envConfig.CORS_ORIGIN }));
app.use(morgan(envConfig.NODE_ENV === "production" ? "combined" : "dev"));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(`${envConfig.API_PREFIX}/health`, healthRouter);

app.use(notFound);
app.use(errorHandler);

export default app;
