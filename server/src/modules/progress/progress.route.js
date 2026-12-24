import { Router } from "express";
import asyncHandler from "../../common/utils/asyncHandler.js";
import validate from "../../common/middleware/validate.middleware.js";
import { authenticate } from "../auth/middlewares/authenticate.middleware.js";
import { authSchemas } from "../auth/validators/auth.validator.js";
import { getSummary } from "./progress.controller.js";

const router = Router();

router.get(
  "/",
  authenticate,
  validate(authSchemas.empty),
  asyncHandler(getSummary),
);

export default router;
