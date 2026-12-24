import { Router } from "express";
import asyncHandler from "../../common/utils/asyncHandler.js";
import validate from "../../common/middleware/validate.middleware.js";
import { authenticate } from "../auth/middlewares/authenticate.middleware.js";
import { requireTrustedOrigin } from "../auth/middlewares/csrf.middleware.js";
import * as userController from "./user.controller.js";
import { userSchemas } from "./user.validator.js";

const router = Router();
const controller = (handler) => asyncHandler(handler);

router.use(authenticate);
router.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  return next();
});

router.get("/me", validate(userSchemas.empty), controller(userController.getProfile));
router.patch(
  "/me",
  validate(userSchemas.update),
  requireTrustedOrigin,
  controller(userController.updateProfile),
);
router.get(
  "/me/export.json",
  validate(userSchemas.empty),
  controller(userController.exportJson),
);
router.get(
  "/me/export.csv",
  validate(userSchemas.empty),
  controller(userController.exportCsv),
);
router.delete(
  "/me",
  validate(userSchemas.delete),
  requireTrustedOrigin,
  controller(userController.deleteAccount),
);

export default router;
