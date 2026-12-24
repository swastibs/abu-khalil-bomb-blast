import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import envConfig from "../src/common/config/envConfig.js";
import {
  addCalendarDays,
  localDateInTimeZone,
} from "../src/common/utils/date.util.js";
import User from "../src/modules/auth/auth.model.js";
import AuthToken from "../src/modules/auth/models/auth-token.model.js";
import RefreshToken from "../src/modules/auth/models/refresh-token.model.js";
import { createAccessToken } from "../src/modules/auth/utils/token.util.js";
import Habit from "../src/modules/habits/habit.model.js";
import HabitLog from "../src/modules/habits/habit-log.model.js";
import Task from "../src/modules/tasks/task.model.js";
import { assertSafeTestDatabase } from "../scripts/database-safety.js";

const USERS_PATH = `${envConfig.API_PREFIX}/users`;
const PROGRESS_PATH = `${envConfig.API_PREFIX}/progress`;
const CLIENT_ORIGIN = "http://localhost:3000";
let testUserIds = [];

const createUser = async (timezone = "UTC") => {
  const user = await User.create({
    email: `profile-${randomUUID()}@example.com`,
    name: "Profile Test User",
    timezone,
    emailVerified: true,
    emailVerifiedAt: new Date(),
  });
  testUserIds.push(user._id);
  return { user, accessToken: createAccessToken(user) };
};

const authenticated = (method, path, accessToken) =>
  request(app)[method](path)
    .set("Authorization", `Bearer ${accessToken}`)
    .set("Origin", CLIENT_ORIGIN);

const cleanupTestData = async () => {
  if (!testUserIds.length) return;
  await Promise.all([
    Task.deleteMany({ ownerId: { $in: testUserIds } }),
    HabitLog.deleteMany({ ownerId: { $in: testUserIds } }),
    Habit.deleteMany({ ownerId: { $in: testUserIds } }),
    AuthToken.deleteMany({ userId: { $in: testUserIds } }),
    RefreshToken.deleteMany({ userId: { $in: testUserIds } }),
    User.deleteMany({ _id: { $in: testUserIds } }),
  ]);
  testUserIds = [];
};

describe("progress and user routes", () => {
  before(async () => {
    await mongoose.connect(assertSafeTestDatabase(envConfig.MONGO_URI));
    await Promise.all([
      User.init(),
      Task.init(),
      Habit.init(),
      HabitLog.init(),
      AuthToken.init(),
      RefreshToken.init(),
    ]);
  });

  beforeEach(cleanupTestData);
  after(async () => {
    await cleanupTestData();
    await mongoose.disconnect();
  });

  it("updates only validated profile settings and returns no auth fields", async () => {
    const { accessToken } = await createUser();
    await request(app).get(`${USERS_PATH}/me`).expect(401);

    await authenticated("get", `${USERS_PATH}/me`, accessToken)
      .expect(200)
      .expect((response) => {
        assert.equal(response.body.data.user.timezone, "UTC");
        assert.equal(response.body.data.user.theme, "system");
        assert.equal(Object.hasOwn(response.body.data.user, "password"), false);
        assert.equal(Object.hasOwn(response.body.data.user, "role"), false);
      });

    await authenticated("patch", `${USERS_PATH}/me`, accessToken)
      .send({ timezone: "Not/AZone" })
      .expect(400);
    await authenticated("patch", `${USERS_PATH}/me`, accessToken)
      .send({ preferences: { theme: "dark" } })
      .expect(400);
    await authenticated("patch", `${USERS_PATH}/me`, accessToken)
      .send({ theme: "neon" })
      .expect(400);

    const updated = await authenticated(
      "patch",
      `${USERS_PATH}/me`,
      accessToken,
    )
      .send({ name: "  Updated Name  ", timezone: "Pacific/Kiritimati", theme: "dark" })
      .expect(200);
    assert.equal(updated.body.data.user.name, "Updated Name");
    assert.equal(updated.body.data.user.timezone, "Pacific/Kiritimati");
    assert.equal(updated.body.data.user.theme, "dark");
  });

  it("exports only the owner's records and neutralizes CSV formulas", async () => {
    const owner = await createUser();
    const other = await createUser();
    const createdAt = new Date();
    const ownerTask = await Task.create({
      ownerId: owner.user._id,
      title: '=HYPERLINK("https://example.com","click")',
      notes: "+SUM(1,1)",
      status: "completed",
      completedAt: createdAt,
    });
    await Task.create({
      ownerId: other.user._id,
      title: "Another user's task",
    });
    const habit = await Habit.create({
      ownerId: owner.user._id,
      name: "Walk",
      schedule: { frequency: "daily", weekdays: [] },
      scheduleHistory: [
        {
          frequency: "daily",
          weekdays: [],
          effectiveFrom: localDateInTimeZone(createdAt, "UTC"),
        },
      ],
      activeSlot: 0,
    });
    await HabitLog.create({
      ownerId: owner.user._id,
      habitId: habit._id,
      localDate: localDateInTimeZone(createdAt, "UTC"),
      timeZone: "UTC",
    });

    const json = await authenticated(
      "get",
      `${USERS_PATH}/me/export.json`,
      owner.accessToken,
    ).expect(200);
    assert.deepEqual(json.body.tasks.map(({ _id }) => _id), [ownerTask._id]);
    assert.equal(json.body.habits.length, 1);
    assert.equal(json.body.habitLogs.length, 1);
    assert.equal(json.body.habitLogs[0].habitId, habit._id);
    assert.equal(JSON.stringify(json.body).includes("tokenHash"), false);
    assert.equal(JSON.stringify(json.body).includes("password"), false);

    const csv = await authenticated(
      "get",
      `${USERS_PATH}/me/export.csv`,
      owner.accessToken,
    ).expect(200);
    assert.match(csv.headers["content-type"], /text\/csv/);
    assert.match(csv.text, /"'=HYPERLINK/);
    assert.match(csv.text, /"'\+SUM/);
    assert.equal(csv.text.includes("Another user's task"), false);
  });

  it("reports seven local days of owner-scoped task and habit progress", async () => {
    const owner = await createUser("America/New_York");
    const other = await createUser("America/New_York");
    const now = new Date();
    const today = localDateInTimeZone(now, owner.user.timezone);
    const habit = await Habit.create({
      ownerId: owner.user._id,
      name: "Exercise",
      schedule: { frequency: "daily", weekdays: [] },
      scheduleHistory: [
        {
          frequency: "daily",
          weekdays: [],
          effectiveFrom: addCalendarDays(today, -6),
        },
      ],
      activeSlot: 0,
    });
    await Habit.create({
      ownerId: other.user._id,
      name: "Other exercise",
      schedule: { frequency: "daily", weekdays: [] },
      scheduleHistory: [
        {
          frequency: "daily",
          weekdays: [],
          effectiveFrom: addCalendarDays(today, -6),
        },
      ],
      activeSlot: 0,
    });
    await HabitLog.create({
      ownerId: owner.user._id,
      habitId: habit._id,
      localDate: today,
      timeZone: owner.user.timezone,
    });
    await Promise.all([
      Task.create({
        ownerId: owner.user._id,
        title: "Done today",
        status: "completed",
        completedAt: now,
      }),
      Task.create({
        ownerId: other.user._id,
        title: "Other user's completion",
        status: "completed",
        completedAt: now,
      }),
    ]);

    const response = await authenticated(
      "get",
      PROGRESS_PATH,
      owner.accessToken,
    ).expect(200);
    assert.equal(response.body.data.tasksCompletedByDay.length, 7);
    assert.equal(
      response.body.data.tasksCompletedByDay.find(({ date }) => date === today)
        .count,
      1,
    );
    assert.deepEqual(response.body.data.habitCompletion, {
      completedCheckins: 1,
      scheduledCheckins: 7,
      ratePercent: 14.29,
    });
  });

  it("deletes the account and all owner-scoped records transactionally", async () => {
    const { user, accessToken } = await createUser();
    const now = new Date();
    const habit = await Habit.create({
      ownerId: user._id,
      name: "Delete me",
      schedule: { frequency: "daily", weekdays: [] },
      scheduleHistory: [
        {
          frequency: "daily",
          weekdays: [],
          effectiveFrom: localDateInTimeZone(now, "UTC"),
        },
      ],
      activeSlot: 0,
    });
    await Promise.all([
      Task.create({ ownerId: user._id, title: "Delete this task" }),
      HabitLog.create({
        ownerId: user._id,
        habitId: habit._id,
        localDate: localDateInTimeZone(now, "UTC"),
        timeZone: "UTC",
      }),
      AuthToken.create({
        userId: user._id,
        purpose: "oauth_state",
        tokenHash: `auth-${randomUUID()}`,
        expiresAt: new Date(Date.now() + 60_000),
      }),
      RefreshToken.create({
        userId: user._id,
        tokenHash: `refresh-${randomUUID()}`,
        familyId: randomUUID(),
        tokenVersion: 0,
        expiresAt: new Date(Date.now() + 60_000),
        sessionExpiresAt: new Date(Date.now() + 120_000),
      }),
    ]);

    await authenticated("delete", `${USERS_PATH}/me`, accessToken)
      .send({ confirm: true })
      .expect(200);

    assert.equal(await User.exists({ _id: user._id }), null);
    assert.equal(await Task.countDocuments({ ownerId: user._id }), 0);
    assert.equal(await Habit.countDocuments({ ownerId: user._id }), 0);
    assert.equal(await HabitLog.countDocuments({ ownerId: user._id }), 0);
    assert.equal(await AuthToken.countDocuments({ userId: user._id }), 0);
    assert.equal(await RefreshToken.countDocuments({ userId: user._id }), 0);
  });
});
