import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import envConfig from "../src/common/config/envConfig.js";
import User from "../src/modules/auth/auth.model.js";
import { createAccessToken } from "../src/modules/auth/utils/token.util.js";
import Task from "../src/modules/tasks/task.model.js";
import { assertSafeTestDatabase } from "../scripts/database-safety.js";

const TASKS_PATH = `${envConfig.API_PREFIX}/tasks`;
const CLIENT_ORIGIN = "http://localhost:3000";
let testUserIds = [];

const createUser = async () => {
  const user = await User.create({
    email: `tasks-${randomUUID()}@example.com`,
    name: "Task Test User",
    emailVerified: true,
    emailVerifiedAt: new Date(),
  });
  testUserIds.push(user._id);
  return { user, accessToken: createAccessToken(user) };
};

const createTask = (accessToken, body) =>
  request(app)
    .post(TASKS_PATH)
    .set("Authorization", `Bearer ${accessToken}`)
    .set("Origin", CLIENT_ORIGIN)
    .send(body);

describe("task routes", () => {
  before(async () => {
    await mongoose.connect(assertSafeTestDatabase(envConfig.MONGO_URI));
    await Promise.all([User.init(), Task.init()]);
  });

  beforeEach(async () => {
    if (testUserIds.length) {
      await Task.deleteMany({ ownerId: { $in: testUserIds } });
      await User.deleteMany({ _id: { $in: testUserIds } });
      testUserIds = [];
    }
  });

  after(async () => {
    if (testUserIds.length) {
      await Task.deleteMany({ ownerId: { $in: testUserIds } });
      await User.deleteMany({ _id: { $in: testUserIds } });
    }
    await mongoose.disconnect();
  });

  it("requires authentication and rejects unknown or invalid fields", async () => {
    await request(app).get(TASKS_PATH).expect(401);

    const { accessToken } = await createUser();
    await createTask(accessToken, {
      title: "Bad priority",
      priority: 5,
    }).expect(400);
    await createTask(accessToken, {
      title: "Operator injection",
      ownerId: "another-user",
    }).expect(400);
    await createTask(accessToken, {
      title: { $ne: "" },
    }).expect(400);
    await createTask(accessToken, {
      title: "Invalid date",
      dueDate: "2026-02-31",
    }).expect(400);
  });

  it("isolates task reads, updates, and deletes by authenticated owner", async () => {
    const owner = await createUser();
    const otherUser = await createUser();
    const created = await createTask(owner.accessToken, {
      title: "Private task",
      notes: "Only the owner can see this",
    }).expect(201);
    const taskId = created.body.data.task._id;

    await request(app)
      .get(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${otherUser.accessToken}`)
      .expect(404);
    await request(app)
      .patch(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${otherUser.accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ title: "Changed by another user" })
      .expect(404);
    await request(app)
      .delete(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${otherUser.accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .expect(404);
    await request(app)
      .get(TASKS_PATH)
      .set("Authorization", `Bearer ${otherUser.accessToken}`)
      .expect(200)
      .expect((response) => assert.equal(response.body.data.tasks.length, 0));

    const unchanged = await request(app)
      .get(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${owner.accessToken}`)
      .expect(200);
    assert.equal(unchanged.body.data.task.title, "Private task");
  });

  it("supports task updates, one-level subtasks, soft delete, and undo", async () => {
    const { accessToken } = await createUser();
    const created = await createTask(accessToken, {
      title: "Prepare report",
      dueDate: new Date().toISOString().slice(0, 10),
      dueTime: "14:30",
      tags: [" Work ", "urgent"],
    }).expect(201);
    const taskId = created.body.data.task._id;
    assert.deepEqual(created.body.data.task.tags, ["work", "urgent"]);
    assert.equal(created.body.data.task.dueTime, "14:30");
    assert.equal(
      created.body.data.task.dueAt,
      `${created.body.data.task.dueDate}T14:30:00.000Z`,
    );

    await request(app)
      .patch(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ status: "completed", priority: 1 })
      .expect(200)
      .expect((response) => {
        assert.ok(response.body.data.task.completedAt);
        assert.equal(response.body.data.task.priority, 1);
      });

    const subtaskResponse = await request(app)
      .post(`${TASKS_PATH}/${taskId}/subtasks`)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ title: "Collect source data" })
      .expect(201);
    const subtaskId = subtaskResponse.body.data.task.subtasks[0]._id;

    await request(app)
      .patch(`${TASKS_PATH}/${taskId}/subtasks/${subtaskId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ completed: true })
      .expect(200)
      .expect((response) =>
        assert.equal(response.body.data.task.subtasks[0].completed, true),
      );
    await request(app)
      .post(TASKS_PATH)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .send({ title: "Nested task", subtasks: [{ title: "Not allowed" }] })
      .expect(400);
    await request(app)
      .delete(`${TASKS_PATH}/${taskId}/subtasks/${subtaskId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .expect(200)
      .expect((response) => assert.equal(response.body.data.task.subtasks.length, 0));

    await request(app)
      .delete(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .expect(200);
    await request(app)
      .get(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(404);
    await request(app)
      .post(`${TASKS_PATH}/${taskId}/restore`)
      .set("Authorization", `Bearer ${accessToken}`)
      .set("Origin", CLIENT_ORIGIN)
      .expect(200);
    await request(app)
      .get(`${TASKS_PATH}/${taskId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
  });

  it("filters task views and paginates with stable opaque cursors", async () => {
    const { accessToken } = await createUser();
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await Promise.all([
      createTask(accessToken, {
        title: "C++ [review]",
        dueDate: today,
        tags: ["review"],
      }),
      createTask(accessToken, { title: "Old task", dueDate: yesterday }),
      createTask(accessToken, { title: "Later task", dueDate: tomorrow }),
      createTask(accessToken, { title: "Done task", status: "completed" }),
    ]);

    const todayView = await request(app)
      .get(TASKS_PATH)
      .query({ view: "today" })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.deepEqual(
      new Set(todayView.body.data.tasks.map(({ title }) => title)),
      new Set(["C++ [review]", "Old task"]),
    );

    const upcoming = await request(app)
      .get(TASKS_PATH)
      .query({ view: "upcoming" })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.deepEqual(
      upcoming.body.data.tasks.map(({ title }) => title),
      ["Later task"],
    );

    const completed = await request(app)
      .get(TASKS_PATH)
      .query({ view: "completed" })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.deepEqual(
      completed.body.data.tasks.map(({ title }) => title),
      ["Done task"],
    );

    const tagged = await request(app)
      .get(TASKS_PATH)
      .query({ tag: "review" })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.deepEqual(
      tagged.body.data.tasks.map(({ title }) => title),
      ["C++ [review]"],
    );

    const search = await request(app)
      .get(TASKS_PATH)
      .query({ search: "C++" })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.equal(search.body.data.tasks.length, 1);
    assert.equal(search.body.data.tasks[0].title, "C++ [review]");

    const firstPage = await request(app)
      .get(TASKS_PATH)
      .query({ limit: 2 })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.equal(firstPage.body.data.hasMore, true);
    const secondPage = await request(app)
      .get(TASKS_PATH)
      .query({ limit: 2, cursor: firstPage.body.data.nextCursor })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    const ids = [
      ...firstPage.body.data.tasks,
      ...secondPage.body.data.tasks,
    ].map(({ _id }) => _id);
    assert.equal(new Set(ids).size, 4);
    await request(app)
      .get(TASKS_PATH)
      .query({ cursor: "invalid" })
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(400);
  });

  it("suggests the most overdue task with a concise reason", async () => {
    const { accessToken } = await createUser();
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    await Promise.all([
      createTask(accessToken, {
        title: "High priority but not due",
        important: true,
        urgent: true,
        priority: 1,
      }),
      createTask(accessToken, {
        title: "Overdue task",
        dueDate: yesterday,
        priority: 4,
      }),
    ]);

    const response = await request(app)
      .get(`${TASKS_PATH}/next`)
      .set("Authorization", `Bearer ${accessToken}`)
      .expect(200);
    assert.equal(response.body.data.task.title, "Overdue task");
    assert.match(response.body.data.reason, /^Overdue since /);
    assert.doesNotMatch(
      JSON.stringify(response.body.data.task),
      /overdueRank|dueDateRank|dueTimeRank/,
    );
  });
});
