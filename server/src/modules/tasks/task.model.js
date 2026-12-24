import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

const { Schema } = mongoose;

const hideVersion = (_document, value) => {
  delete value.__v;
  return value;
};

const subtaskSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { _id: false },
);

const taskSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    ownerId: { type: String, required: true },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    notes: { type: String, default: "", maxlength: 10_000 },
    status: {
      type: String,
      enum: ["todo", "in_progress", "completed"],
      default: "todo",
      required: true,
    },
    priority: { type: Number, min: 1, max: 4, default: 3, required: true },
    important: { type: Boolean, default: false },
    urgent: { type: Boolean, default: false },
    dueDate: {
      type: String,
      default: null,
      match: /^\d{4}-\d{2}-\d{2}$/,
      validate: {
        validator(value) {
          if (value === null) return true;
          const parsed = new Date(`${value}T00:00:00.000Z`);
          return (
            !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === value
          );
        },
        message: "dueDate must be a valid calendar date",
      },
    },
    dueTime: {
      type: String,
      default: null,
      match: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
    },
    dueAt: { type: Date, default: null },
    tags: {
      type: [{ type: String, trim: true, lowercase: true, maxlength: 50 }],
      default: [],
      validate: {
        validator: (tags) =>
          tags.length <= 20 && new Set(tags).size === tags.length,
        message: "Tasks may have at most 20 unique tags",
      },
    },
    subtasks: { type: [subtaskSchema], default: [] },
    completedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: { transform: hideVersion },
    toObject: { transform: hideVersion },
  },
);

taskSchema.index({ ownerId: 1, deletedAt: 1, createdAt: -1, _id: -1 });
taskSchema.index({ ownerId: 1, deletedAt: 1, dueDate: 1, dueTime: 1 });
taskSchema.index({ ownerId: 1, deletedAt: 1, dueAt: 1 });
taskSchema.index({ ownerId: 1, deletedAt: 1, status: 1, priority: 1 });
taskSchema.index({
  ownerId: 1,
  status: 1,
  deletedAt: 1,
  completedAt: 1,
});

const Task = mongoose.models.Task || mongoose.model("Task", taskSchema);

export default Task;
