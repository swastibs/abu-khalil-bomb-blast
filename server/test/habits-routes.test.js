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
  weekdayForDate,
} from "../src/common/utils/date.util.js";
import User from "../src/modules/auth/auth.model.js";
import { createAccessToken } from "../src/modules/auth/utils/token.util.js";
import Habit from "../src/modules/habits/habit.model.js";
import HabitLog from "../src/modules/habits/habit-log.model.js";
import { assertSafeTestDatabase } from "../scripts/database-safety.js";

const HABITS_PATH = `${envConfig.API_PREFIX}/habits`;
const CLIENT_ORIGIN = "http://localhost:3000";
let testUserIds = [];

const createUser = async (timezone = "UTC") => {
  const user = await User.create({
    email: `habits-${randomUUID()}@example.com`,
    name: "Habit Test User",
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

const createHabit = (accessToken, body = {}) =>
  authenticated("post", HABITS_PATH, accessToken).send({
    name: "Read",
    schedule: { frequency: "daily" },
    ...body,
  });

describe("habit routes", () => {
  before(async () => {
    await mongoose.connect(assertSafeTestDatabase(envConfig.MONGO_URI));
    await Promise.all([User.init(), Habit.init(), HabitLog.init()]);
  });

  beforeEach(async () => {
    if (testUserIds.length) {
      await HabitLog.deleteMany({ ownerId: { $in: testUserIds } });
      await Habit.deleteMany({ ownerId: { $in: testUserIds } });
      await User.deleteMany({ _id: { $in: testUserIds } });
      testUserIds = [];
    }
  });

  after(async () => {
    if (testUserIds.length) {
      await HabitLog.deleteMany({ ownerId: { $in: testUserIds } });
      await Habit.deleteMany({ ownerId: { $in: testUserIds } });
      await User.deleteMany({ _id: { $in: testUserIds } });
    }
    await mongoose.disconnect();
  });

  it("authenticates, validates, and scopes habit operations to the owner", async () => {
    await request(app).get(HABITS_PATH).expect(401);
    const owner = await createUser();
    const other = await createUser();
    const created = await createHabit(owner.accessToken).expect(201);
    const habitId = created.body.data.habit._id;

    await createHabit(owner.accessToken, {
      name: "Invalid",
      schedule: { frequency: "weekly", weekdays: [0, 0] },
    }).expect(400);
    await createHabit(owner.accessToken, { name: "Unknown", ownerId: "other" })
      .expect(400);
    await authenticated(
      "get",
      `${HABITS_PATH}/${habitId}`,
      other.accessToken,
    ).expect(404);
    await authenticated("get", HABITS_PATH, other.accessToken).expect(200)
      .expect((response) => assert.equal(response.body.data.habits.length, 0));
  });

  it("enforces five active habits under concurrent creates and slot reuse", async () => {
    const { accessToken } = await createUser();
    const results = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        createHabit(accessToken, { name: `Habit ${index}` }),
      ),
    );
    const created = results.filter((response) => response.status === 201);
    assert.equal(created.length, 5);
    assert.equal(results.filter((response) => response.status === 409).length, 3);

    const archivedId = created[0].body.data.habit._id;
    await authenticated(
      "post",
      `${HABITS_PATH}/${archivedId}/archive`,
      accessToken,
    ).expect(200);
    const replacement = await createHabit(accessToken, { name: "Replacement" })
      .expect(201);

    await authenticated(
      "post",
      `${HABITS_PATH}/${archivedId}/restore`,
      accessToken,
    ).expect(409);
    await authenticated(
      "post",
      `${HABITS_PATH}/${replacement.body.data.habit._id}/archive`,
      accessToken,
    ).expect(200);
    await authenticated(
      "post",
      `${HABITS_PATH}/${archivedId}/restore`,
      accessToken,
    ).expect(200);
    const active = await authenticated("get", HABITS_PATH, accessToken).expect(200);
    assert.equal(active.body.data.habits.length, 5);
  });

  it("makes check-ins idempotent, limits backdating, and applies schedule edits tomorrow", async () => {
    const { user, accessToken } = await createUser();
    const created = await createHabit(accessToken).expect(201);
    const habitId = created.body.data.habit._id;
    const today = localDateInTimeZone(new Date(), user.timezone);
    const yesterday = addCalendarDays(today, -1);

    await Habit.updateOne(
      { _id: habitId },
      {
        $set: {
          "scheduleHistory.0.effectiveFrom": addCalendarDays(today, -30),
        },
      },
    );

    const first = await authenticated(
      "post",
      `${HABITS_PATH}/${habitId}/check-ins`,
      accessToken,
    )
      .send({ localDate: yesterday })
      .expect(201);
    const duplicate = await authenticated(
      "post",
      `${HABITS_PATH}/${habitId}/check-ins`,
      accessToken,
    )
      .send({ localDate: yesterday })
      .expect(200);
    assert.equal(first.body.data.log._id, duplicate.body.data.log._id);
    assert.equal(await HabitLog.countDocuments({ habitId }), 1);

    await authenticated(
      "post",
      `${HABITS_PATH}/${habitId}/check-ins`,
      accessToken,
    )
      .send({ localDate: addCalendarDays(today, -3) })
      .expect(400);
    await authenticated(
      "post",
      `${HABITS_PATH}/${habitId}/check-ins`,
      accessToken,
    )
      .send({ localDate: addCalendarDays(today, 1) })
      .expect(400);

    const history = await authenticated(
      "get",
      `${HABITS_PATH}/${habitId}/history`,
      accessToken,
    ).expect(200);
    assert.equal(history.body.data.currentStreak, 1);
    assert.equal(history.body.data.longestStreak, 1);

    const concurrentCheckins = await Promise.all(
      Array.from({ length: 4 }, () =>
        authenticated(
          "post",
          `${HABITS_PATH}/${habitId}/check-ins`,
          accessToken,
        ).send({ localDate: today }),
      ),
    );
    assert.equal(
      concurrentCheckins.filter(({ status }) => status === 201).length,
      1,
    );
    assert.equal(
      concurrentCheckins.filter(({ status }) => status === 200).length,
      3,
    );
    assert.equal(await HabitLog.countDocuments({ habitId }), 2);

    await authenticated(
      "delete",
      `${HABITS_PATH}/${habitId}/check-ins/${today}`,
      accessToken,
    )
      .expect(200)
      .expect((response) => assert.equal(response.body.data.deleted, true));
    await authenticated(
      "delete",
      `${HABITS_PATH}/${habitId}/check-ins/${today}`,
      accessToken,
    )
      .expect(200)
      .expect((response) => assert.equal(response.body.data.deleted, false));

    const updated = await authenticated(
      "patch",
      `${HABITS_PATH}/${habitId}`,
      accessToken,
    )
      .send({
        schedule: {
          frequency: "weekly",
          weekdays: [weekdayForDate(today)],
        },
      })
      .expect(200);
    const nextSchedule =
      updated.body.data.habit.scheduleHistory.at(-1);
    assert.equal(nextSchedule.effectiveFrom, addCalendarDays(today, 1));
    assert.equal(nextSchedule.frequency, "weekly");
  });

  it("records the current user time zone and honors weekly schedules", async () => {
    const { user, accessToken } = await createUser("Pacific/Kiritimati");
    const created = await createHabit(accessToken, {
      schedule: {
        frequency: "weekly",
        weekdays: [weekdayForDate(localDateInTimeZone(new Date(), user.timezone))],
      },
    }).expect(201);
    const habitId = created.body.data.habit._id;
    const checkin = await authenticated(
      "post",
      `${HABITS_PATH}/${habitId}/check-ins`,
      accessToken,
    ).send({}).expect(201);

    assert.equal(checkin.body.data.log.timeZone, "Pacific/Kiritimati");
    assert.match(checkin.body.data.log.localDate, /^\d{4}-\d{2}-\d{2}$/);

    const changed = await authenticated(
      "patch",
      `${envConfig.API_PREFIX}/users/me`,
      accessToken,
    )
      .send({ timezone: "America/Los_Angeles" })
      .expect(200);
    assert.equal(changed.body.data.user.timezone, "America/Los_Angeles");

    const dailyHabit = await createHabit(accessToken, { name: "Run" }).expect(
      201,
    );
    const afterTimeZoneChange = await authenticated(
      "post",
      `${HABITS_PATH}/${dailyHabit.body.data.habit._id}/check-ins`,
      accessToken,
    )
      .send({})
      .expect(201);
    assert.equal(
      afterTimeZoneChange.body.data.log.timeZone,
      "America/Los_Angeles",
    );
    assert.equal(
      afterTimeZoneChange.body.data.log.localDate,
      localDateInTimeZone(new Date(), "America/Los_Angeles"),
    );
  });
});
