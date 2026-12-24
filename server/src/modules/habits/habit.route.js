import { Router } from "express";
import asyncHandler from "../../common/utils/asyncHandler.js";
import validate from "../../common/middleware/validate.middleware.js";
import { authenticate } from "../auth/middlewares/authenticate.middleware.js";
import { requireTrustedOrigin } from "../auth/middlewares/csrf.middleware.js";
import * as habitController from "./habit.controller.js";
import { habitSchemas } from "./habit.validator.js";

const router = Router();
const controller = (handler) => asyncHandler(handler);

router.use(authenticate);
router.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  return next();
});

router.get("/", validate(habitSchemas.list), controller(habitController.listHabits));
router.post(
  "/",
  validate(habitSchemas.create),
  requireTrustedOrigin,
  controller(habitController.createHabit),
);
router.get(
  "/:habitId/history",
  validate(habitSchemas.byId),
  controller(habitController.getHistory),
);
router.post(
  "/:habitId/check-ins",
  validate(habitSchemas.checkIn),
  requireTrustedOrigin,
  controller(habitController.checkIn),
);
router.delete(
  "/:habitId/check-ins/:localDate",
  validate(habitSchemas.undoCheckIn),
  requireTrustedOrigin,
  controller(habitController.undoCheckIn),
);
router.post(
  "/:habitId/archive",
  validate(habitSchemas.byId),
  requireTrustedOrigin,
  controller(habitController.archiveHabit),
);
router.post(
  "/:habitId/restore",
  validate(habitSchemas.byId),
  requireTrustedOrigin,
  controller(habitController.restoreHabit),
);
router.get(
  "/:habitId",
  validate(habitSchemas.byId),
  controller(habitController.getHabit),
);
router.patch(
  "/:habitId",
  validate(habitSchemas.update),
  requireTrustedOrigin,
  controller(habitController.updateHabit),
);

export default router;
