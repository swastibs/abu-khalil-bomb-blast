import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { isValidTimeZone } from "../../common/utils/date.util.js";

const { Schema } = mongoose;

const habitLogSchema = new Schema(
  {
    _id: { type: String, default: () => randomUUID() },
    ownerId: { type: String, required: true },
    habitId: { type: String, ref: "Habit", required: true },
    localDate: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      validate: {
        validator(value) {
          const parsed = new Date(`${value}T00:00:00.000Z`);
          return (
            !Number.isNaN(parsed.getTime()) &&
            parsed.toISOString().slice(0, 10) === value
          );
        },
        message: "localDate must be a valid calendar date",
      },
    },
    timeZone: {
      type: String,
      required: true,
      validate: {
        validator: isValidTimeZone,
        message: "timeZone must be a valid IANA time zone",
      },
    },
    completedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true },
);

habitLogSchema.index(
  { ownerId: 1, habitId: 1, localDate: 1 },
  { unique: true },
);
habitLogSchema.index({ ownerId: 1, localDate: 1, habitId: 1 });

const HabitLog =
  mongoose.models.HabitLog || mongoose.model("HabitLog", habitLogSchema);

export default HabitLog;
