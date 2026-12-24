import ApiResponse from "../../common/utils/apiResponse.js";
import * as habitService from "./habit.service.js";

export const createHabit = async (req, res) => {
  const habit = await habitService.createHabit(
    req.user._id,
    req.user.timezone,
    req.body,
  );
  return ApiResponse.created(res, "Habit created", { habit });
};

export const listHabits = async (req, res) => {
  const habits = await habitService.listHabits(
    req.user._id,
    req.query.archived,
  );
  return ApiResponse.ok(res, "Habits retrieved", { habits });
};

export const getHabit = async (req, res) => {
  const habit = await habitService.getHabit(req.user._id, req.params.habitId);
  return ApiResponse.ok(res, "Habit retrieved", { habit });
};

export const updateHabit = async (req, res) => {
  const habit = await habitService.updateHabit(
    req.user._id,
    req.params.habitId,
    req.user.timezone,
    req.body,
  );
  return ApiResponse.ok(res, "Habit updated", { habit });
};

export const archiveHabit = async (req, res) => {
  const habit = await habitService.archiveHabit(
    req.user._id,
    req.params.habitId,
  );
  return ApiResponse.ok(res, "Habit archived", { habit });
};

export const restoreHabit = async (req, res) => {
  const habit = await habitService.restoreHabit(
    req.user._id,
    req.params.habitId,
  );
  return ApiResponse.ok(res, "Habit restored", { habit });
};

export const checkIn = async (req, res) => {
  const result = await habitService.checkIn(
    req.user._id,
    req.params.habitId,
    req.user.timezone,
    req.body.localDate,
  );
  if (result.created) {
    return ApiResponse.created(res, "Habit checked in", { log: result.log });
  }
  return ApiResponse.ok(res, "Habit was already checked in", {
    log: result.log,
  });
};

export const undoCheckIn = async (req, res) => {
  const result = await habitService.undoCheckIn(
    req.user._id,
    req.params.habitId,
    req.params.localDate,
  );
  return ApiResponse.ok(res, "Habit check-in undone", result);
};

export const getHistory = async (req, res) => {
  const result = await habitService.getHabitHistory(
    req.user._id,
    req.params.habitId,
    req.user.timezone,
  );
  return ApiResponse.ok(res, "Habit history retrieved", result);
};
