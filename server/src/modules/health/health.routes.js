import { Router } from "express";
import ApiResponse from "../../common/utils/apiResponse.js";

const healthRouter = Router();

healthRouter.get("/", (req, res) =>
  ApiResponse.ok(res, "Service is healthy", {
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }),
);

export default healthRouter;
