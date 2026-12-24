import mongoose from "mongoose";
import ApiError from "../../common/utils/apiError.js";
import AuthToken from "../auth/models/auth-token.model.js";
import RefreshToken from "../auth/models/refresh-token.model.js";
import Habit from "../habits/habit.model.js";
import HabitLog from "../habits/habit-log.model.js";
import Task from "../tasks/task.model.js";
import User from "../auth/auth.model.js";

const userProfileFields = "email name timezone theme createdAt updatedAt";
const csvColumns = [
  "recordType",
  "id",
  "email",
  "name",
  "timezone",
  "theme",
  "habitId",
  "timeZone",
  "title",
  "description",
  "status",
  "priority",
  "important",
  "urgent",
  "dueDate",
  "dueTime",
  "notes",
  "tags",
  "subtasks",
  "schedule",
  "localDate",
  "completed",
  "completedAt",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "archivedAt",
];

export const getProfile = async (ownerId) => {
  const user = await User.findById(ownerId).select(userProfileFields).lean();
  if (!user) throw ApiError.notFound("User not found");
  return {
    id: String(user._id),
    email: user.email,
    name: user.name ?? null,
    timezone: user.timezone,
    theme: user.theme,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

export const updateProfile = async (ownerId, updates) => {
  const user = await User.findById(ownerId);
  if (!user) throw ApiError.notFound("User not found");

  if (Object.hasOwn(updates, "name")) user.name = updates.name;
  if (Object.hasOwn(updates, "timezone")) user.timezone = updates.timezone;
  if (Object.hasOwn(updates, "theme")) user.theme = updates.theme;
  await user.save();

  return getProfile(ownerId);
};

export const getUserExport = async (ownerId) => {
  const userId = String(ownerId);
  const [user, tasks, habits, habitLogs] = await Promise.all([
    User.findById(userId).select(userProfileFields).lean(),
    Task.find({ ownerId: userId })
      .select("-__v")
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
    Habit.find({ ownerId: userId })
      .select("-__v -activeSlot")
      .sort({ createdAt: 1, _id: 1 })
      .lean(),
    HabitLog.find({ ownerId: userId })
      .select("-__v")
      .sort({ localDate: 1, habitId: 1 })
      .lean(),
  ]);
  if (!user) throw ApiError.notFound("User not found");

  return {
    exportedAt: new Date().toISOString(),
    user: {
      id: String(user._id),
      email: user.email,
      name: user.name ?? null,
      timezone: user.timezone,
      theme: user.theme,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    tasks,
    habits,
    habitLogs,
  };
};

const csvCell = (value) => {
  let text = "";
  if (value instanceof Date) text = value.toISOString();
  else if (value !== null && value !== undefined) {
    text = typeof value === "object" ? JSON.stringify(value) : String(value);
  }
  const safeText = /^[\s\u0000-\u001f]*[=+\-@]/.test(text)
    ? `'${text}`
    : text;
  return `"${safeText.replaceAll('"', '""')}"`;
};

export const userExportToCsv = (data) => {
  const rows = [
    {
      recordType: "user",
      id: data.user.id,
      email: data.user.email,
      name: data.user.name,
      timezone: data.user.timezone,
      theme: data.user.theme,
      createdAt: data.user.createdAt,
      updatedAt: data.user.updatedAt,
    },
    ...data.tasks.map((task) => ({
      recordType: "task",
      id: task._id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      important: task.important,
      urgent: task.urgent,
      dueDate: task.dueDate,
      dueTime: task.dueTime,
      notes: task.notes,
      tags: task.tags,
      subtasks: task.subtasks,
      completedAt: task.completedAt,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      deletedAt: task.deletedAt,
    })),
    ...data.habits.map((habit) => ({
      recordType: "habit",
      id: habit._id,
      name: habit.name,
      description: habit.description,
      schedule: {
        current: habit.schedule,
        history: habit.scheduleHistory,
      },
      createdAt: habit.createdAt,
      updatedAt: habit.updatedAt,
      archivedAt: habit.archivedAt,
    })),
    ...data.habitLogs.map((log) => ({
      recordType: "habitLog",
      id: log._id,
      habitId: log.habitId,
      timeZone: log.timeZone,
      localDate: log.localDate,
      completed: true,
      completedAt: log.completedAt,
      createdAt: log.createdAt,
      updatedAt: log.updatedAt,
    })),
  ];

  return [
    csvColumns.map(csvCell).join(","),
    ...rows.map((row) => csvColumns.map((column) => csvCell(row[column])).join(",")),
  ].join("\r\n");
};

export const deleteAccount = async (ownerId) => {
  const userId = String(ownerId);
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const user = await User.findById(userId).select("_id").session(session);
      if (!user) throw ApiError.notFound("User not found");

      await Task.deleteMany({ ownerId: userId }, { session });
      await HabitLog.deleteMany({ ownerId: userId }, { session });
      await Habit.deleteMany({ ownerId: userId }, { session });
      await AuthToken.deleteMany({ userId }, { session });
      await RefreshToken.deleteMany({ userId }, { session });
      await User.deleteOne({ _id: userId }, { session });
    });
  } finally {
    await session.endSession();
  }
};
