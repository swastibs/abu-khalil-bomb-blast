import { randomUUID } from "node:crypto";
import ApiError from "../../common/utils/apiError.js";
import Task from "./task.model.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const encodeCursor = (task) =>
  Buffer.from(
    JSON.stringify({
      createdAt: task.createdAt.toISOString(),
      id: task._id,
    }),
  ).toString("base64url");

const decodeCursor = (value) => {
  try {
    const cursor = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    const createdAt = new Date(cursor.createdAt);
    if (
      Number.isNaN(createdAt.getTime()) ||
      createdAt.toISOString() !== cursor.createdAt ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        cursor.id,
      )
    ) {
      throw new Error("Invalid cursor");
    }

    return { createdAt, id: cursor.id };
  } catch {
    throw ApiError.badRequest("Task cursor is invalid");
  }
};

const findActiveTask = async (ownerId, taskId) => {
  const task = await Task.findOne({
    _id: taskId,
    ownerId,
    deletedAt: null,
  });
  if (!task) throw ApiError.notFound("Task not found");
  return task;
};

const dueInstant = (dueDate, dueTime) => {
  if (!dueDate) return null;
  const utcTime = dueTime ? `${dueTime}:00.000` : "23:59:59.999";
  return new Date(`${dueDate}T${utcTime}Z`);
};

export const createTask = async (ownerId, data) => {
  if (data.dueTime && !data.dueDate) {
    throw ApiError.badRequest("A due date is required when setting a due time");
  }

  return Task.create({
    ...data,
    ownerId: String(ownerId),
    dueTime: data.dueDate ? (data.dueTime ?? null) : null,
    dueAt: dueInstant(data.dueDate, data.dueTime),
    completedAt: data.status === "completed" ? new Date() : null,
  });
};

export const getTask = async (ownerId, taskId) =>
  findActiveTask(String(ownerId), taskId);

export const updateTask = async (ownerId, taskId, updates) => {
  const task = await findActiveTask(String(ownerId), taskId);
  const now = new Date();

  const nextDueDate = Object.hasOwn(updates, "dueDate")
    ? updates.dueDate
    : task.dueDate;
  if (Object.hasOwn(updates, "dueTime") && updates.dueTime && !nextDueDate) {
    throw ApiError.badRequest("A due date is required when setting a due time");
  }

  Object.assign(task, updates);

  if (Object.hasOwn(updates, "dueDate") && !updates.dueDate) {
    task.dueTime = null;
  } else if (Object.hasOwn(updates, "dueTime") && !updates.dueTime) {
    task.dueTime = null;
  }

  if (
    Object.hasOwn(updates, "dueDate") ||
    Object.hasOwn(updates, "dueTime")
  ) {
    task.dueAt = dueInstant(task.dueDate, task.dueTime);
  }

  if (Object.hasOwn(updates, "status")) {
    task.completedAt =
      updates.status === "completed" ? (task.completedAt ?? now) : null;
  }

  await task.save();
  return task;
};

export const deleteTask = async (ownerId, taskId) => {
  const task = await Task.findOneAndUpdate(
    { _id: taskId, ownerId: String(ownerId), deletedAt: null },
    { $set: { deletedAt: new Date() } },
    { returnDocument: "after", runValidators: true },
  );
  if (!task) throw ApiError.notFound("Task not found");
  return task;
};

export const restoreTask = async (ownerId, taskId) => {
  const task = await Task.findOneAndUpdate(
    { _id: taskId, ownerId: String(ownerId), deletedAt: { $ne: null } },
    { $set: { deletedAt: null } },
    { returnDocument: "after", runValidators: true },
  );
  if (!task) throw ApiError.notFound("Deleted task not found");
  return task;
};

export const createSubtask = async (ownerId, taskId, title) => {
  const task = await findActiveTask(String(ownerId), taskId);
  task.subtasks.push({ _id: randomUUID(), title });
  await task.save();
  return task;
};

export const updateSubtask = async (ownerId, taskId, subtaskId, updates) => {
  const task = await findActiveTask(String(ownerId), taskId);
  const subtask = task.subtasks.id(subtaskId);
  if (!subtask) throw ApiError.notFound("Subtask not found");

  if (Object.hasOwn(updates, "title")) subtask.title = updates.title;
  if (Object.hasOwn(updates, "completed")) {
    subtask.completed = updates.completed;
    subtask.completedAt = updates.completed
      ? (subtask.completedAt ?? new Date())
      : null;
  }

  await task.save();
  return task;
};

export const deleteSubtask = async (ownerId, taskId, subtaskId) => {
  const task = await findActiveTask(String(ownerId), taskId);
  const subtask = task.subtasks.id(subtaskId);
  if (!subtask) throw ApiError.notFound("Subtask not found");

  subtask.deleteOne();
  await task.save();
  return task;
};

const buildTaskQuery = (ownerId, filters) => {
  const conditions = [{ ownerId: String(ownerId), deletedAt: null }];
  const today = new Date().toISOString().slice(0, 10);

  if (filters.view === "today") {
    conditions.push(
      { dueDate: { $lte: today } },
      { status: { $ne: "completed" } },
    );
  } else if (filters.view === "upcoming") {
    conditions.push(
      { dueDate: { $gt: today } },
      { status: { $ne: "completed" } },
    );
  } else if (filters.view === "completed") {
    conditions.push({ status: "completed" });
  }

  if (filters.status) conditions.push({ status: filters.status });
  if (filters.priority) conditions.push({ priority: filters.priority });
  if (filters.important !== undefined) {
    conditions.push({ important: filters.important });
  }
  if (filters.urgent !== undefined) {
    conditions.push({ urgent: filters.urgent });
  }
  if (filters.tag) conditions.push({ tags: filters.tag });
  if (filters.dueFrom || filters.dueTo) {
    const dueDate = {};
    if (filters.dueFrom) dueDate.$gte = filters.dueFrom;
    if (filters.dueTo) dueDate.$lte = filters.dueTo;
    conditions.push({ dueDate });
  }
  if (filters.search) {
    const search = new RegExp(escapeRegex(filters.search), "i");
    conditions.push({ $or: [{ title: search }, { notes: search }] });
  }
  if (filters.cursor) {
    const cursor = decodeCursor(filters.cursor);
    conditions.push({
      $or: [
        { createdAt: { $lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, _id: { $lt: cursor.id } },
      ],
    });
  }

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
};

export const listTasks = async (ownerId, filters) => {
  const tasks = await Task.find(buildTaskQuery(ownerId, filters))
    .sort({ createdAt: -1, _id: -1 })
    .limit(filters.limit + 1)
    .lean();
  const hasMore = tasks.length > filters.limit;
  const page = hasMore ? tasks.slice(0, filters.limit) : tasks;

  return {
    tasks: page,
    hasMore,
    nextCursor: hasMore ? encodeCursor(page.at(-1)) : null,
  };
};

const explainSuggestion = (task, now) => {
  if (task.dueAt && task.dueAt < now) {
    return `Overdue since ${task.dueDate}${task.dueTime ? ` at ${task.dueTime} UTC` : ""}.`;
  }
  if (task.dueDate === now.toISOString().slice(0, 10)) {
    return task.dueTime ? `Due today at ${task.dueTime} UTC.` : "Due today.";
  }
  if (task.important && task.urgent) return "Marked important and urgent.";
  if (task.dueDate) {
    return `Next due ${task.dueDate}${task.dueTime ? ` at ${task.dueTime} UTC` : ""}.`;
  }
  if (task.important) return "Marked important.";
  if (task.urgent) return "Marked urgent.";
  if (task.priority === 1) return "Highest priority among your remaining tasks.";
  return "Next task in your list.";
};

export const getNextTask = async (ownerId, now = new Date()) => {
  const today = now.toISOString().slice(0, 10);
  const hasDueDate = { $ne: [{ $ifNull: ["$dueDate", null] }, null] };
  const [task] = await Task.aggregate([
    {
      $match: {
        ownerId: String(ownerId),
        deletedAt: null,
        status: { $ne: "completed" },
      },
    },
    {
      $addFields: {
        overdueRank: {
          $cond: [
            {
              $and: [
                { $ne: [{ $ifNull: ["$dueAt", null] }, null] },
                { $lt: ["$dueAt", now] },
              ],
            },
            0,
            1,
          ],
        },
        dueDateRank: {
          $switch: {
            branches: [
              {
                case: {
                  $and: [hasDueDate, { $lt: ["$dueDate", today] }],
                },
                then: 0,
              },
              {
                case: {
                  $and: [hasDueDate, { $eq: ["$dueDate", today] }],
                },
                then: 1,
              },
              {
                case: {
                  $and: [hasDueDate, { $gt: ["$dueDate", today] }],
                },
                then: 2,
              },
            ],
            default: 3,
          },
        },
        dueTimeRank: { $ifNull: ["$dueTime", "99:99"] },
      },
    },
    {
      $sort: {
        overdueRank: 1,
        dueDateRank: 1,
        dueDate: 1,
        dueTimeRank: 1,
        important: -1,
        urgent: -1,
        priority: 1,
        createdAt: 1,
        _id: 1,
      },
    },
    { $limit: 1 },
    { $project: { overdueRank: 0, dueDateRank: 0, dueTimeRank: 0 } },
  ]);

  return task ? { task, reason: explainSuggestion(task, now) } : null;
};
