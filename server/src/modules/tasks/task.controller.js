import ApiResponse from "../../common/utils/apiResponse.js";
import * as taskService from "./task.service.js";

export const createTask = async (req, res) => {
  const task = await taskService.createTask(req.user._id, req.body);
  return ApiResponse.created(res, "Task created", { task });
};

export const listTasks = async (req, res) => {
  const result = await taskService.listTasks(req.user._id, req.query);
  return ApiResponse.ok(res, "Tasks retrieved", result);
};

export const getTask = async (req, res) => {
  const task = await taskService.getTask(req.user._id, req.params.taskId);
  return ApiResponse.ok(res, "Task retrieved", { task });
};

export const updateTask = async (req, res) => {
  const task = await taskService.updateTask(
    req.user._id,
    req.params.taskId,
    req.body,
  );
  return ApiResponse.ok(res, "Task updated", { task });
};

export const deleteTask = async (req, res) => {
  const task = await taskService.deleteTask(req.user._id, req.params.taskId);
  return ApiResponse.ok(res, "Task moved to trash", {
    id: task._id,
    deletedAt: task.deletedAt,
  });
};

export const restoreTask = async (req, res) => {
  const task = await taskService.restoreTask(req.user._id, req.params.taskId);
  return ApiResponse.ok(res, "Task restored", { task });
};

export const createSubtask = async (req, res) => {
  const task = await taskService.createSubtask(
    req.user._id,
    req.params.taskId,
    req.body.title,
  );
  return ApiResponse.created(res, "Subtask created", { task });
};

export const updateSubtask = async (req, res) => {
  const task = await taskService.updateSubtask(
    req.user._id,
    req.params.taskId,
    req.params.subtaskId,
    req.body,
  );
  return ApiResponse.ok(res, "Subtask updated", { task });
};

export const deleteSubtask = async (req, res) => {
  const task = await taskService.deleteSubtask(
    req.user._id,
    req.params.taskId,
    req.params.subtaskId,
  );
  return ApiResponse.ok(res, "Subtask deleted", { task });
};

export const getNextTask = async (req, res) => {
  const suggestion = await taskService.getNextTask(req.user._id);
  return ApiResponse.ok(res, "Next task retrieved", {
    task: suggestion?.task ?? null,
    reason: suggestion?.reason ?? null,
  });
};
