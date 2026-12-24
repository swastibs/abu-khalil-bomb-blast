import { Router } from "express";
import asyncHandler from "../../common/utils/asyncHandler.js";
import validate from "../../common/middleware/validate.middleware.js";
import { requireTrustedOrigin } from "../auth/middlewares/csrf.middleware.js";
import { authenticate } from "../auth/middlewares/authenticate.middleware.js";
import * as taskController from "./task.controller.js";
import { taskSchemas } from "./task.validator.js";

const router = Router();
const controller = (handler) => asyncHandler(handler);

router.use(authenticate);
router.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  return next();
});

router.get(
  "/next",
  validate(taskSchemas.empty),
  controller(taskController.getNextTask),
);
router.get("/", validate(taskSchemas.list), controller(taskController.listTasks));
router.post(
  "/",
  validate(taskSchemas.create),
  requireTrustedOrigin,
  controller(taskController.createTask),
);
router.get(
  "/:taskId",
  validate(taskSchemas.byId),
  controller(taskController.getTask),
);
router.patch(
  "/:taskId",
  validate(taskSchemas.update),
  requireTrustedOrigin,
  controller(taskController.updateTask),
);
router.delete(
  "/:taskId",
  validate(taskSchemas.byId),
  requireTrustedOrigin,
  controller(taskController.deleteTask),
);
router.post(
  "/:taskId/restore",
  validate(taskSchemas.byId),
  requireTrustedOrigin,
  controller(taskController.restoreTask),
);
router.post(
  "/:taskId/subtasks",
  validate(taskSchemas.createSubtask),
  requireTrustedOrigin,
  controller(taskController.createSubtask),
);
router.patch(
  "/:taskId/subtasks/:subtaskId",
  validate(taskSchemas.updateSubtask),
  requireTrustedOrigin,
  controller(taskController.updateSubtask),
);
router.delete(
  "/:taskId/subtasks/:subtaskId",
  validate(taskSchemas.subtaskById),
  requireTrustedOrigin,
  controller(taskController.deleteSubtask),
);

export default router;
