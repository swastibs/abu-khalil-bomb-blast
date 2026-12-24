import {
  addCalendarDays,
  calendarDates,
  localDateInTimeZone,
} from "../../common/utils/date.util.js";
import Habit from "../habits/habit.model.js";
import HabitLog from "../habits/habit-log.model.js";
import { isScheduledOnDate } from "../habits/habit.service.js";
import Task from "../tasks/task.model.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export const getProgress = async (ownerId, timeZone, now = new Date()) => {
  const today = localDateInTimeZone(now, timeZone);
  const dates = calendarDates(addCalendarDays(today, -6), today);
  const firstDate = dates[0];
  const tasks = await Task.find({
    ownerId: String(ownerId),
    status: "completed",
    deletedAt: null,
    completedAt: {
      $gte: new Date(now.getTime() - 9 * DAY_MS),
      $lte: now,
    },
  })
    .select("completedAt")
    .lean();
  const taskCounts = new Map(dates.map((date) => [date, 0]));

  for (const task of tasks) {
    const date = localDateInTimeZone(task.completedAt, timeZone);
    if (taskCounts.has(date)) {
      taskCounts.set(date, taskCounts.get(date) + 1);
    }
  }

  const habits = await Habit.find({
    ownerId: String(ownerId),
    archivedAt: null,
  }).lean();
  const logs = await HabitLog.find({
    ownerId: String(ownerId),
    localDate: { $gte: firstDate, $lte: today },
  })
    .select("habitId localDate")
    .lean();
  const completedLogs = new Set(
    logs.map((log) => `${log.habitId}:${log.localDate}`),
  );
  let scheduledCheckins = 0;
  let completedCheckins = 0;

  for (const habit of habits) {
    for (const date of dates) {
      if (!isScheduledOnDate(habit, date, date === today)) continue;
      scheduledCheckins += 1;
      if (completedLogs.has(`${habit._id}:${date}`)) {
        completedCheckins += 1;
      }
    }
  }

  return {
    tasksCompletedByDay: dates.map((date) => ({
      date,
      count: taskCounts.get(date),
    })),
    habitCompletion: {
      completedCheckins,
      scheduledCheckins,
      ratePercent: scheduledCheckins
        ? Math.round((completedCheckins / scheduledCheckins) * 10_000) / 100
        : 0,
    },
  };
};
