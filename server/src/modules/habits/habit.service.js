import { randomUUID } from "node:crypto";
import ApiError from "../../common/utils/apiError.js";
import {
  addCalendarDays,
  calendarDates,
  localDateInTimeZone,
  weekdayForDate,
} from "../../common/utils/date.util.js";
import Habit from "./habit.model.js";
import HabitLog from "./habit-log.model.js";

const activeSlotCount = 5;

const isDuplicateKey = (error) => error?.code === 11000;

const normalizeSchedule = (schedule) => ({
  frequency: schedule.frequency,
  weekdays: schedule.frequency === "weekly" ? [...schedule.weekdays].sort() : [],
});

const schedulesMatch = (first, second) =>
  first.frequency === second.frequency &&
  first.weekdays.join(",") === second.weekdays.join(",");

const findHabit = async (ownerId, habitId, includeArchived = false) => {
  const filter = { _id: habitId, ownerId: String(ownerId) };
  if (!includeArchived) filter.archivedAt = null;
  const habit = await Habit.findOne(filter);
  if (!habit) throw ApiError.notFound("Habit not found");
  return habit;
};

const assignActiveSlot = async (createInSlot) => {
  for (let activeSlot = 0; activeSlot < activeSlotCount; activeSlot += 1) {
    try {
      return await createInSlot(activeSlot);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }

  throw ApiError.conflict("The free plan allows up to 5 active habits");
};

export const createHabit = async (ownerId, timeZone, data, now = new Date()) => {
  const today = localDateInTimeZone(now, timeZone);
  const schedule = normalizeSchedule(data.schedule);
  return assignActiveSlot((activeSlot) =>
    Habit.create({
      _id: randomUUID(),
      ownerId: String(ownerId),
      name: data.name,
      description: data.description ?? "",
      schedule,
      scheduleHistory: [{ ...schedule, effectiveFrom: today }],
      activeSlot,
    }),
  );
};

export const listHabits = async (ownerId, archived = false) =>
  Habit.find({
    ownerId: String(ownerId),
    archivedAt: archived ? { $ne: null } : null,
  })
    .sort({ createdAt: -1, _id: -1 })
    .lean();

export const getHabit = async (ownerId, habitId) =>
  findHabit(String(ownerId), habitId);

export const updateHabit = async (
  ownerId,
  habitId,
  timeZone,
  updates,
  now = new Date(),
) => {
  const habit = await findHabit(String(ownerId), habitId);
  if (Object.hasOwn(updates, "name")) habit.name = updates.name;
  if (Object.hasOwn(updates, "description")) {
    habit.description = updates.description;
  }

  if (updates.schedule) {
    const schedule = normalizeSchedule(updates.schedule);
    const currentSchedule = normalizeSchedule(habit.schedule);
    if (!schedulesMatch(schedule, currentSchedule)) {
      const nextLocalDay = addCalendarDays(
        localDateInTimeZone(now, timeZone),
        1,
      );
      const latestEffectiveDay = habit.scheduleHistory.reduce(
        (latest, revision) =>
          revision.effectiveFrom > latest ? revision.effectiveFrom : latest,
        "",
      );
      const effectiveFrom =
        latestEffectiveDay > nextLocalDay ? latestEffectiveDay : nextLocalDay;
      const lastRevision = habit.scheduleHistory.at(-1);
      if (lastRevision?.effectiveFrom === effectiveFrom) {
        lastRevision.frequency = schedule.frequency;
        lastRevision.weekdays = schedule.weekdays;
      } else {
        habit.scheduleHistory.push({ ...schedule, effectiveFrom });
      }
      habit.schedule = schedule;
    }
  }

  await habit.save();
  return habit;
};

export const archiveHabit = async (ownerId, habitId) => {
  const habit = await Habit.findOneAndUpdate(
    {
      _id: habitId,
      ownerId: String(ownerId),
      archivedAt: null,
    },
    { $set: { archivedAt: new Date(), activeSlot: null } },
    { returnDocument: "after", runValidators: true },
  );
  if (!habit) throw ApiError.notFound("Habit not found");
  return habit;
};

export const restoreHabit = async (ownerId, habitId) => {
  const archivedHabit = await findHabit(String(ownerId), habitId, true);
  if (!archivedHabit.archivedAt) {
    throw ApiError.badRequest("Habit is already active");
  }

  for (let activeSlot = 0; activeSlot < activeSlotCount; activeSlot += 1) {
    try {
      const habit = await Habit.findOneAndUpdate(
        {
          _id: habitId,
          ownerId: String(ownerId),
          archivedAt: { $ne: null },
        },
        { $set: { archivedAt: null, activeSlot } },
        { returnDocument: "after", runValidators: true },
      );
      if (habit) return habit;
      throw ApiError.notFound("Habit not found");
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
    }
  }

  throw ApiError.conflict("The free plan allows up to 5 active habits");
};

export const activeScheduleForDate = (habit, localDate) => {
  const revisions = habit.scheduleHistory ?? [];
  if (!revisions.length) return habit.schedule;

  let schedule = null;
  for (const revision of revisions) {
    if (
      revision.effectiveFrom <= localDate &&
      (!schedule || revision.effectiveFrom >= schedule.effectiveFrom)
    ) {
      schedule = revision;
    }
  }
  return schedule;
};

export const isScheduledOnDate = (
  habit,
  localDate,
  allowCurrentSchedule = false,
) => {
  const schedule =
    activeScheduleForDate(habit, localDate) ??
    (allowCurrentSchedule ? habit.schedule : null);
  if (!schedule) return false;
  return (
    schedule.frequency === "daily" ||
    schedule.weekdays.includes(weekdayForDate(localDate))
  );
};

const validateCheckinDate = (localDate, today) => {
  if (
    localDate > today ||
    localDate < addCalendarDays(today, -2)
  ) {
    throw ApiError.badRequest("Check-ins may be backdated by at most 2 days");
  }
};

export const checkIn = async (
  ownerId,
  habitId,
  timeZone,
  requestedDate,
  now = new Date(),
) => {
  const habit = await findHabit(String(ownerId), habitId);
  const today = localDateInTimeZone(now, timeZone);
  const localDate = requestedDate ?? today;
  validateCheckinDate(localDate, today);

  const existing = await HabitLog.findOne({
    ownerId: String(ownerId),
    habitId,
    localDate,
  });
  if (existing) return { log: existing, created: false };

  if (!isScheduledOnDate(habit, localDate, localDate === today)) {
    throw ApiError.badRequest("This habit is not scheduled for that day");
  }

  try {
    const [log] = await HabitLog.create([
      {
        _id: randomUUID(),
        ownerId: String(ownerId),
        habitId,
        localDate,
        timeZone,
      },
    ]);
    return { log, created: true };
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
    const log = await HabitLog.findOne({
      ownerId: String(ownerId),
      habitId,
      localDate,
    });
    if (!log) throw error;
    return { log, created: false };
  }
};

export const undoCheckIn = async (ownerId, habitId, localDate) => {
  await findHabit(String(ownerId), habitId, true);
  const result = await HabitLog.deleteOne({
    ownerId: String(ownerId),
    habitId,
    localDate,
  });
  return { deleted: result.deletedCount > 0 };
};

const getStreaks = (habit, logs, today) => {
  const completedDates = new Set(logs.map(({ localDate }) => localDate));
  const firstLogDate = logs.reduce(
    (first, log) => (log.localDate < first ? log.localDate : first),
    today,
  );
  let currentStreak = 0;
  let longestStreak = 0;
  let runningStreak = 0;

  for (const date of calendarDates(firstLogDate, today)) {
    if (!isScheduledOnDate(habit, date, date === today)) continue;
    if (completedDates.has(date)) {
      runningStreak += 1;
      longestStreak = Math.max(longestStreak, runningStreak);
    } else if (date !== today) {
      runningStreak = 0;
    }
  }

  currentStreak = runningStreak;
  return { currentStreak, longestStreak, completedDates };
};

export const getHabitHistory = async (
  ownerId,
  habitId,
  timeZone,
  now = new Date(),
) => {
  const habit = await findHabit(String(ownerId), habitId, true);
  const today = localDateInTimeZone(now, timeZone);
  const logs = await HabitLog.find({
    ownerId: String(ownerId),
    habitId,
  })
    .sort({ localDate: 1 })
    .lean();
  const streaks = getStreaks(habit, logs, today);
  const startDate = addCalendarDays(today, -29);
  const history = calendarDates(startDate, today).map((date) => ({
    date,
    scheduled: isScheduledOnDate(habit, date, date === today),
    completed: streaks.completedDates.has(date),
  }));

  return {
    currentStreak: streaks.currentStreak,
    longestStreak: streaks.longestStreak,
    history,
  };
};
