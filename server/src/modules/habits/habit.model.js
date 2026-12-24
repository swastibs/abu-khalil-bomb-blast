import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

const { Schema } = mongoose;

const isValidSchedule = (schedule) => {
  const weekdays = schedule?.weekdays ?? [];
  return (
    new Set(weekdays).size === weekdays.length &&
    (schedule?.frequency === "daily"
      ? weekdays.length === 0
      : schedule?.frequency === "weekly" &&
        weekdays.length >= 1 &&
        weekdays.length <= 7)
  );
};

const hideInternalFields = (_document, value) => {
  delete value.__v;
  delete value.activeSlot;
  return value;
};

const scheduleSchema = new Schema(
  {
    frequency: { type: String, enum: ["daily", "weekly"], required: true },
    weekdays: {
      type: [{ type: Number, min: 0, max: 6 }],
      default: [],
      validate: {
        validator: (days) => new Set(days).size === days.length,
        message: "Habit weekdays must be unique",
      },
    },
  },
  { _id: false },
);

const scheduleHistorySchema = new Schema(
  {
    effectiveFrom: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    frequency: { type: String, enum: ["daily", "weekly"], required: true },
    weekdays: { type: [{ type: Number, min: 0, max: 6 }], default: [] },
  },
  { _id: false },
);

const habitSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    ownerId: { type: String, required: true },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    description: { type: String, default: "", maxlength: 2_000 },
    schedule: {
      type: scheduleSchema,
      required: true,
      validate: {
        validator: isValidSchedule,
        message: "Habit schedule must have valid weekdays",
      },
    },
    scheduleHistory: {
      type: [scheduleHistorySchema],
      default: [],
      validate: {
        validator: (history) =>
          history.every((revision) => isValidSchedule(revision)),
        message: "Habit schedule history must have valid weekdays",
      },
    },
    activeSlot: { type: Number, min: 0, max: 4, default: null, select: false },
    archivedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    toJSON: { transform: hideInternalFields },
    toObject: { transform: hideInternalFields },
  },
);

habitSchema.index({ ownerId: 1, archivedAt: 1, createdAt: -1 });
habitSchema.index(
  { ownerId: 1, activeSlot: 1 },
  {
    unique: true,
    partialFilterExpression: {
      archivedAt: null,
      activeSlot: { $type: "number" },
    },
  },
);

const Habit = mongoose.models.Habit || mongoose.model("Habit", habitSchema);

export default Habit;
