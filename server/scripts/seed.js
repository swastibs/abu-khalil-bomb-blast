import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import envConfig from "../src/common/config/envConfig.js";
import { assertUniqueIndexesPresent } from "../src/common/config/db.js";
import {
  addCalendarDays,
  calendarDates,
  localDateInTimeZone,
} from "../src/common/utils/date.util.js";
import {
  createOpaqueToken,
  hashToken,
} from "../src/modules/auth/utils/token.util.js";
import User from "../src/modules/auth/auth.model.js";
import AuthToken from "../src/modules/auth/models/auth-token.model.js";
import RefreshToken from "../src/modules/auth/models/refresh-token.model.js";
import Task from "../src/modules/tasks/task.model.js";
import Habit from "../src/modules/habits/habit.model.js";
import HabitLog from "../src/modules/habits/habit-log.model.js";
import { isScheduledOnDate } from "../src/modules/habits/habit.service.js";

if (envConfig.NODE_ENV === "production") {
  console.error("Refusing to run seed script in production.");
  process.exit(1);
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const TIME_ZONE = "UTC";
const SEED_PASSWORD = "TestPass.1234!";

const SEED_USERS = [
  {
    email: "admin@admin.com",
    name: "Admin User",
    role: "admin",
    theme: "system",
    timezone: TIME_ZONE,
  },
  {
    email: "maya.patel@example.com",
    name: "Maya Patel",
    role: "team_admin",
    theme: "dark",
    timezone: TIME_ZONE,
  },
  {
    email: "liam.chen@example.com",
    name: "Liam Chen",
    role: "user",
    theme: "light",
    timezone: TIME_ZONE,
  },
  {
    email: "sofia.rivera@example.com",
    name: "Sofia Rivera",
    role: "user",
    theme: "system",
    timezone: TIME_ZONE,
  },
];

const TASK_TITLES = [
  "Finalize Q1 product roadmap milestones",
  "Review API rate-limiting thresholds",
  "Audit MongoDB compound indexes",
  "Prepare sprint retrospective talking points",
  "Refine onboarding empty-state copy",
  "Fix timezone boundary edge case in habit streaks",
  "Write integration tests for password reset flow",
  "Optimize Today dashboard query latency",
  "Update staging deployment checklist",
  "Draft release notes for v1.2",
  "Review pull request for OAuth callback handling",
  "Reconcile monthly cloud infrastructure invoice",
  "Schedule annual health checkup",
  "Renew domain SSL monitoring alerts",
  "Organize quarterly engineering design review",
  "Back up local environment configuration notes",
  "Refactor task filter chip state management",
  "Test PWA offline fallback on mobile Safari",
  "Benchmark Upstash Redis latency under load",
  "Document backup and restore runbook",
  "Clean up stale feature branch refs",
  "Book flights for upcoming team offsite",
  "Prepare budget forecast for next quarter",
  "Follow up with vendor on SMTP deliverability",
  "Verify SPF, DKIM, and DMARC DNS records",
  "Outline blog post on atomic habit loops",
  "Replace desk lamp bulb and tidy workspace",
  "Review accessibility contrast on dark theme cards",
  "Migrate legacy notes into structured tasks",
  "Buy groceries for meal prep this week",
  "Check car tire pressure and schedule oil change",
  "Call insurance provider about policy renewal",
  "Pay electricity and fiber internet bills",
  "Sort and archive last quarter receipts",
  "Plan weekend hiking route with friends",
  "Read chapter 4 of Designing Data-Intensive Applications",
  "Practice 30 minutes of system design problems",
  "Write unit tests for cursor pagination decoder",
  "Inspect CSP headers for inline script warnings",
  "Update README with Mailtrap sandbox instructions",
  "Prototype keyboard shortcut command palette",
  "Verify account deletion cascades all collections",
  "Audit dependency vulnerabilities with pnpm audit",
  "Check mobile viewport spacing on habit archive page",
  "Prepare demo script for stakeholder walkthrough",
  "Send thank-you note after customer interview",
  "Research error-tracking options for staging",
  "Set up automated weekly backup reminder",
  "Review data export JSON schema completeness",
  "Archive completed project docs from last year",
];

const TASK_NOTES = [
  "Double-check edge cases around daylight saving transitions and midnight UTC rollovers before merging.",
  "Capture baseline metrics first, compare p95 latency after changes, and attach results to the PR.",
  "Keep scope minimal and ship behind existing validation rules. Follow up with tests for failure paths.",
  "Coordinate with design and QA ahead of the Friday freeze so there are no surprises during release.",
  "Remember to verify both light and dark themes, keyboard navigation, and narrow mobile screens.",
  "Collect screenshots, summarize tradeoffs in two paragraphs, and circulate before the weekly sync.",
  "",
  "Break down into smaller subtasks if this looks like it will take more than 45 minutes.",
];

const SUBTASK_TITLES = [
  "Gather requirements and confirm acceptance criteria",
  "Draft initial outline or technical approach",
  "Implement the core change",
  "Add automated tests covering edge cases",
  "Verify behavior manually in browser",
  "Check light and dark mode contrast",
  "Update documentation and inline comments",
  "Share summary with the team",
  "Double-check error handling and retries",
  "Run lint, typecheck, and build",
];

const TAG_POOL = [
  "work",
  "backend",
  "frontend",
  "design",
  "devops",
  "testing",
  "security",
  "docs",
  "planning",
  "health",
  "finance",
  "learning",
  "personal",
  "errands",
  "home",
  "writing",
  "family",
  "focus",
];

const DUE_TIMES = [
  "08:00",
  "09:00",
  "09:30",
  "10:30",
  "11:00",
  "13:00",
  "14:30",
  "16:00",
  "17:30",
  "18:30",
  "20:00",
  null,
];

const ACTIVE_HABITS = [
  {
    name: "Morning Deep Work (90m)",
    description:
      "Uninterrupted focused work on the single highest-priority task before checking email or chat.",
    schedule: { frequency: "weekly", weekdays: [1, 2, 3, 4, 5] },
    revision: {
      daysAgo: 40,
      previous: { frequency: "weekly", weekdays: [1, 3, 5] },
    },
    completionRate: 0.88,
  },
  {
    name: "Daily Reading (30 min)",
    description: "Read technical books or non-fiction before bed with phone in another room.",
    schedule: { frequency: "daily", weekdays: [] },
    completionRate: 0.82,
  },
  {
    name: "Hydrate & Morning Walk",
    description: "Drink 500ml water after waking up and take a 20-minute outdoor walk.",
    schedule: { frequency: "daily", weekdays: [] },
    completionRate: 0.9,
  },
  {
    name: "Strength Training",
    description: "45-minute resistance workout focusing on compound movements and mobility.",
    schedule: { frequency: "weekly", weekdays: [1, 3, 5, 6] },
    revision: {
      daysAgo: 60,
      previous: { frequency: "weekly", weekdays: [1, 3, 5] },
    },
    completionRate: 0.78,
  },
  {
    name: "Weekly Review & Inbox Zero",
    description: "Review overdue tasks, archive stale notes, and plan next week's top priorities.",
    schedule: { frequency: "weekly", weekdays: [0] },
    completionRate: 0.85,
  },
];

const ARCHIVED_HABITS = [
  {
    name: "Evening Journaling",
    description: "Write three bullets on wins, blockers, and tomorrow's focus.",
    schedule: { frequency: "daily", weekdays: [] },
    archivedDaysAgo: 18,
  },
  {
    name: "Spanish Vocabulary Practice",
    description: "15 minutes of spaced repetition flashcards.",
    schedule: { frequency: "weekly", weekdays: [1, 2, 4, 6] },
    archivedDaysAgo: 32,
  },
  {
    name: "No Caffeine After 2 PM",
    description: "Switch to herbal tea or sparkling water in the afternoon.",
    schedule: { frequency: "daily", weekdays: [] },
    archivedDaysAgo: 45,
  },
  {
    name: "Cold Shower Challenge",
    description: "Finish morning shower with 60 seconds of cold water.",
    schedule: { frequency: "daily", weekdays: [] },
    archivedDaysAgo: 62,
  },
  {
    name: "Sketchbook Practice",
    description: "Draw quick perspective or UI wireframe thumbnails.",
    schedule: { frequency: "weekly", weekdays: [2, 4, 0] },
    archivedDaysAgo: 74,
  },
  {
    name: "Stretch Before Bed",
    description: "10-minute hip flexor and thoracic spine mobility routine.",
    schedule: { frequency: "daily", weekdays: [] },
    archivedDaysAgo: 88,
  },
  {
    name: "Track Daily Expenses",
    description: "Log every purchase and tag discretionary spending.",
    schedule: { frequency: "daily", weekdays: [] },
    archivedDaysAgo: 102,
  },
  {
    name: "Sunday Meal Prep",
    description: "Batch-cook lunches for Monday through Thursday.",
    schedule: { frequency: "weekly", weekdays: [0] },
    archivedDaysAgo: 115,
  },
  {
    name: "Algorithm Drill",
    description: "Solve one medium graph or DP problem each session.",
    schedule: { frequency: "weekly", weekdays: [1, 3, 5] },
    archivedDaysAgo: 128,
  },
  {
    name: "Zero Social Media Before Noon",
    description: "Keep social apps locked until lunch break.",
    schedule: { frequency: "daily", weekdays: [] },
    archivedDaysAgo: 140,
  },
  {
    name: "Meditation (10 min)",
    description: "Guided breathing exercise right after morning coffee.",
    schedule: { frequency: "daily", weekdays: [] },
    archivedDaysAgo: 155,
  },
  {
    name: "Open-Source PR Review",
    description: "Read and leave thoughtful feedback on one community PR.",
    schedule: { frequency: "weekly", weekdays: [6] },
    archivedDaysAgo: 168,
  },
];

// Deterministic PRNG so re-runs produce consistent, realistic distributions.
const createRng = (seed = 20261224) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
};

const pick = (rng, list) => list[Math.floor(rng() * list.length)];

const pickUnique = (rng, list, count) => {
  const pool = [...list];
  const selected = [];
  const limit = Math.min(count, pool.length);
  for (let index = 0; index < limit; index += 1) {
    const choice = Math.floor(rng() * pool.length);
    selected.push(pool.splice(choice, 1)[0]);
  }
  return selected;
};

const dueInstant = (dueDate, dueTime) => {
  if (!dueDate) return null;
  const utcTime = dueTime ? `${dueTime}:00.000` : "23:59:59.999";
  return new Date(`${dueDate}T${utcTime}Z`);
};

const makeSubtasks = (rng, forceCompleted, completedAt) => {
  const count = Math.floor(rng() * 5); // 0 to 4 subtasks
  return pickUnique(rng, SUBTASK_TITLES, count).map((title) => {
    const completed = forceCompleted || rng() < 0.45;
    return {
      _id: randomUUID(),
      title,
      completed,
      completedAt: completed
        ? (completedAt ?? new Date(Date.now() - Math.floor(rng() * 48) * HOUR_MS))
        : null,
    };
  });
};

const buildTask = (rng, ownerId, now, today, spec) => {
  const createdAt =
    spec.createdAt ??
    new Date(now.getTime() - (Math.floor(rng() * 45) + 1) * DAY_MS - Math.floor(rng() * 12) * HOUR_MS);
  const dueDate = spec.dueDate ?? null;
  const dueTime = dueDate ? (spec.dueTime ?? pick(rng, DUE_TIMES)) : null;
  const status = spec.status ?? "todo";
  const completedAt =
    status === "completed"
      ? (spec.completedAt ?? new Date(Math.min(now.getTime() - 60_000, createdAt.getTime() + HOUR_MS)))
      : null;
  const deletedAt = spec.deletedAt ?? null;
  const tagCount = Math.floor(rng() * 4) + 1;
  const titleBase = spec.title ?? pick(rng, TASK_TITLES);
  const suffix = spec.suffix ? ` — ${spec.suffix}` : "";

  return {
    _id: randomUUID(),
    ownerId,
    title: `${titleBase}${suffix}`.slice(0, 200),
    notes: spec.notes ?? pick(rng, TASK_NOTES),
    status,
    priority: spec.priority ?? (Math.floor(rng() * 4) + 1),
    important: spec.important ?? rng() < 0.38,
    urgent: spec.urgent ?? rng() < 0.3,
    dueDate,
    dueTime,
    dueAt: dueInstant(dueDate, dueTime),
    tags: pickUnique(rng, TAG_POOL, tagCount),
    subtasks: makeSubtasks(rng, status === "completed", completedAt),
    completedAt,
    deletedAt,
    createdAt,
    updatedAt: deletedAt ?? completedAt ?? createdAt,
  };
};

const generateTasksForAdmin = (rng, ownerId, now, today) => {
  const tasks = [];

  // 1. Overdue tasks (12)
  for (let i = 0; i < 12; i += 1) {
    const daysPast = (i % 10) + 1;
    tasks.push(
      buildTask(rng, ownerId, now, today, {
        title: TASK_TITLES[i % TASK_TITLES.length],
        suffix: `Overdue #${i + 1}`,
        dueDate: addCalendarDays(today, -daysPast),
        dueTime: i % 2 === 0 ? DUE_TIMES[i % (DUE_TIMES.length - 1)] : null,
        status: i % 3 === 0 ? "in_progress" : "todo",
        priority: i < 4 ? 1 : i < 8 ? 2 : 3,
        important: i < 6,
        urgent: i < 5,
      }),
    );
  }

  // 2. Today tasks (18: mix of P1 Next-Action candidates, in_progress, todo, completed)
  for (let i = 0; i < 18; i += 1) {
    const isCompleted = i >= 13;
    const isInProgress = i >= 5 && i < 9;
    tasks.push(
      buildTask(rng, ownerId, now, today, {
        title: TASK_TITLES[(i + 10) % TASK_TITLES.length],
        suffix: i < 3 ? "Focus today" : `Today #${i + 1}`,
        dueDate: today,
        dueTime: DUE_TIMES[i % DUE_TIMES.length],
        status: isCompleted ? "completed" : isInProgress ? "in_progress" : "todo",
        priority: i < 3 ? 1 : (i % 4) + 1,
        important: i < 5 || rng() < 0.35,
        urgent: i < 3 || rng() < 0.25,
        completedAt: isCompleted
          ? new Date(now.getTime() - (i - 12) * 30 * 60 * 1000)
          : null,
        createdAt: new Date(now.getTime() - (i + 1) * HOUR_MS),
      }),
    );
  }

  // 3. Upcoming tasks (50 across next 1–45 days)
  for (let i = 0; i < 50; i += 1) {
    const daysAhead = (i % 45) + 1;
    tasks.push(
      buildTask(rng, ownerId, now, today, {
        title: TASK_TITLES[(i + 20) % TASK_TITLES.length],
        suffix: `Upcoming D+${daysAhead}`,
        dueDate: addCalendarDays(today, daysAhead),
        status: i % 7 === 0 ? "in_progress" : "todo",
      }),
    );
  }

  // 4. Unscheduled / backlog tasks (35)
  for (let i = 0; i < 35; i += 1) {
    tasks.push(
      buildTask(rng, ownerId, now, today, {
        title: TASK_TITLES[(i + 30) % TASK_TITLES.length],
        suffix: `Backlog #${i + 1}`,
        dueDate: null,
        status: i % 6 === 0 ? "in_progress" : "todo",
      }),
    );
  }

  // 5. Completed over the last 7 days (days -6..-1, 5–8 per day) for a rich progress chart
  for (let daysAgo = 6; daysAgo >= 1; daysAgo -= 1) {
    const count = 4 + Math.floor(rng() * 5); // 4..8 tasks per day
    const date = addCalendarDays(today, -daysAgo);
    for (let j = 0; j < count; j += 1) {
      const completedAt = new Date(
        `${date}T${String(9 + (j % 10)).padStart(2, "0")}:${String((j * 13) % 60).padStart(2, "0")}:00.000Z`,
      );
      const createdAt = new Date(completedAt.getTime() - (1 + Math.floor(rng() * 5)) * DAY_MS);
      tasks.push(
        buildTask(rng, ownerId, now, today, {
          title: TASK_TITLES[(daysAgo * 7 + j) % TASK_TITLES.length],
          suffix: `Done ${date}`,
          dueDate: date,
          status: "completed",
          createdAt,
          completedAt,
        }),
      );
    }
  }

  // 6. Older completed tasks (65 across past 8–120 days)
  for (let i = 0; i < 65; i += 1) {
    const daysAgo = 8 + Math.floor(rng() * 113);
    const date = addCalendarDays(today, -daysAgo);
    const completedAt = new Date(`${date}T15:00:00.000Z`);
    const createdAt = new Date(completedAt.getTime() - (1 + Math.floor(rng() * 7)) * DAY_MS);
    tasks.push(
      buildTask(rng, ownerId, now, today, {
        title: TASK_TITLES[i % TASK_TITLES.length],
        suffix: `History #${i + 1}`,
        dueDate: date,
        status: "completed",
        createdAt,
        completedAt,
      }),
    );
  }

  // 7. Soft-deleted tasks (15)
  for (let i = 0; i < 15; i += 1) {
    const deletedAt = new Date(now.getTime() - (i + 1) * DAY_MS);
    tasks.push(
      buildTask(rng, ownerId, now, today, {
        title: TASK_TITLES[(i + 5) % TASK_TITLES.length],
        suffix: `Archived/Deleted #${i + 1}`,
        dueDate: addCalendarDays(today, -(i + 2)),
        status: i % 2 === 0 ? "todo" : "completed",
        deletedAt,
      }),
    );
  }

  return tasks;
};

const generateTasksForCompanion = (rng, ownerId, now, today, count = 30) => {
  const tasks = [];
  for (let i = 0; i < count; i += 1) {
    const offset = i - 10;
    const isCompleted = i % 3 === 0 && offset <= 0;
    const date = addCalendarDays(today, offset);
    tasks.push(
      buildTask(rng, ownerId, now, today, {
        title: TASK_TITLES[i % TASK_TITLES.length],
        dueDate: i % 5 === 0 ? null : date,
        status: isCompleted ? "completed" : i % 4 === 0 ? "in_progress" : "todo",
        completedAt: isCompleted
          ? new Date(Math.min(now.getTime() - 60_000, new Date(`${date}T16:00:00.000Z`).getTime()))
          : null,
      }),
    );
  }
  return tasks;
};

const generateHabitsAndLogs = (rng, ownerId, now, today, isAdmin) => {
  const habits = [];
  const logs = [];
  const startDate = addCalendarDays(today, -180);

  const activeTemplates = isAdmin ? ACTIVE_HABITS : ACTIVE_HABITS.slice(0, 4);
  activeTemplates.forEach((template, slot) => {
    const habitId = randomUUID();
    const scheduleHistory = template.revision
      ? [
          {
            effectiveFrom: startDate,
            ...template.revision.previous,
          },
          {
            effectiveFrom: addCalendarDays(today, -template.revision.daysAgo),
            ...template.schedule,
          },
        ]
      : [{ effectiveFrom: startDate, ...template.schedule }];

    const habit = {
      _id: habitId,
      ownerId,
      name: template.name,
      description: template.description,
      schedule: template.schedule,
      scheduleHistory,
      activeSlot: slot,
      archivedAt: null,
      createdAt: new Date(`${startDate}T08:00:00.000Z`),
      updatedAt: now,
    };
    habits.push(habit);

    const daysBack = isAdmin ? 180 : 60;
    const logStart = addCalendarDays(today, -daysBack);
    for (const date of calendarDates(logStart, today)) {
      if (!isScheduledOnDate(habit, date, date === today)) continue;
      // Keep today partially completed (first 3 habits done, 2 still open to check in)
      if (date === today && isAdmin && slot >= 3) continue;
      if (rng() > template.completionRate) continue;
      logs.push({
        _id: randomUUID(),
        ownerId,
        habitId,
        localDate: date,
        timeZone: TIME_ZONE,
        completedAt: new Date(`${date}T${String(7 + slot * 2).padStart(2, "0")}:30:00.000Z`),
      });
    }
  });

  const archivedTemplates = isAdmin ? ARCHIVED_HABITS : ARCHIVED_HABITS.slice(0, 3);
  archivedTemplates.forEach((template, index) => {
    const habitId = randomUUID();
    const archivedDate = addCalendarDays(today, -template.archivedDaysAgo);
    const createdDate = addCalendarDays(archivedDate, -60);
    const habit = {
      _id: habitId,
      ownerId,
      name: template.name,
      description: template.description,
      schedule: template.schedule,
      scheduleHistory: [{ effectiveFrom: createdDate, ...template.schedule }],
      activeSlot: null,
      archivedAt: new Date(`${archivedDate}T22:00:00.000Z`),
      createdAt: new Date(`${createdDate}T08:00:00.000Z`),
      updatedAt: new Date(`${archivedDate}T22:00:00.000Z`),
    };
    habits.push(habit);

    for (const date of calendarDates(createdDate, archivedDate)) {
      if (!isScheduledOnDate(habit, date, false)) continue;
      if (rng() > 0.72) continue;
      logs.push({
        _id: randomUUID(),
        ownerId,
        habitId,
        localDate: date,
        timeZone: TIME_ZONE,
        completedAt: new Date(`${date}T${String(8 + (index % 10)).padStart(2, "0")}:15:00.000Z`),
      });
    }
  });

  return { habits, logs };
};

const generateAuthTokens = (users, now) => {
  const tokens = [];
  const purposes = ["verify_email", "reset_password", "oauth_exchange", "oauth_state"];
  for (const user of users) {
    for (let i = 0; i < purposes.length; i += 1) {
      const purpose = purposes[i];
      const consumed = i < 2;
      tokens.push({
        _id: randomUUID(),
        userId: purpose === "oauth_state" ? null : user._id,
        purpose,
        tokenHash: hashToken(createOpaqueToken()),
        expiresAt: new Date(now.getTime() + (7 + i) * DAY_MS),
        consumedAt: consumed ? new Date(now.getTime() - (i + 1) * HOUR_MS) : null,
        metadata: {
          seeded: true,
          ...(purpose.startsWith("oauth")
            ? { provider: i % 2 === 0 ? "google" : "github" }
            : {}),
        },
      });
    }
  }
  return tokens;
};

const generateRefreshTokens = (users, now) => {
  const tokens = [];
  for (const user of users) {
    const familyId = randomUUID();
    const firstHash = hashToken(createOpaqueToken());
    const secondHash = hashToken(createOpaqueToken());
    const thirdHash = hashToken(createOpaqueToken());
    const revokedFamilyId = randomUUID();

    // Rotated session chain (2 consumed + 1 active)
    tokens.push(
      {
        _id: randomUUID(),
        userId: user._id,
        tokenHash: firstHash,
        familyId,
        tokenVersion: user.tokenVersion,
        expiresAt: new Date(now.getTime() + 7 * DAY_MS),
        sessionExpiresAt: new Date(now.getTime() + 30 * DAY_MS),
        consumedAt: new Date(now.getTime() - 2 * DAY_MS),
        revokedAt: null,
        replacedByHash: secondHash,
      },
      {
        _id: randomUUID(),
        userId: user._id,
        tokenHash: secondHash,
        familyId,
        tokenVersion: user.tokenVersion,
        expiresAt: new Date(now.getTime() + 7 * DAY_MS),
        sessionExpiresAt: new Date(now.getTime() + 30 * DAY_MS),
        consumedAt: new Date(now.getTime() - DAY_MS),
        revokedAt: null,
        replacedByHash: thirdHash,
      },
      {
        _id: randomUUID(),
        userId: user._id,
        tokenHash: thirdHash,
        familyId,
        tokenVersion: user.tokenVersion,
        expiresAt: new Date(now.getTime() + 7 * DAY_MS),
        sessionExpiresAt: new Date(now.getTime() + 30 * DAY_MS),
        consumedAt: null,
        revokedAt: null,
        replacedByHash: null,
      },
      // Revoked session from a previous device sign-out
      {
        _id: randomUUID(),
        userId: user._id,
        tokenHash: hashToken(createOpaqueToken()),
        familyId: revokedFamilyId,
        tokenVersion: user.tokenVersion,
        expiresAt: new Date(now.getTime() + 5 * DAY_MS),
        sessionExpiresAt: new Date(now.getTime() + 20 * DAY_MS),
        consumedAt: null,
        revokedAt: new Date(now.getTime() - 6 * HOUR_MS),
        replacedByHash: null,
      },
    );
  }
  return tokens;
};

const seed = async () => {
  if (!envConfig.MONGO_URI) {
    throw new Error(`MongoDB URI is not configured for NODE_ENV=${envConfig.NODE_ENV}`);
  }

  await mongoose.connect(envConfig.MONGO_URI, { autoIndex: false });

  for (const modelName of mongoose.modelNames()) {
    await assertUniqueIndexesPresent(mongoose.model(modelName));
  }

  const now = new Date();
  const today = localDateInTimeZone(now, TIME_ZONE);
  const rng = createRng();
  const seedEmails = SEED_USERS.map((user) => user.email);

  // Clean up previous seed data for idempotency without touching real users.
  const existingUsers = await User.find({ email: { $in: seedEmails } }).select("_id").lean();
  const existingUserIds = existingUsers.map((user) => user._id);
  if (existingUserIds.length) {
    await Promise.all([
      Task.deleteMany({ ownerId: { $in: existingUserIds } }),
      HabitLog.deleteMany({ ownerId: { $in: existingUserIds } }),
      Habit.deleteMany({ ownerId: { $in: existingUserIds } }),
      AuthToken.deleteMany({ userId: { $in: existingUserIds } }),
      RefreshToken.deleteMany({ userId: { $in: existingUserIds } }),
      User.deleteMany({ _id: { $in: existingUserIds } }),
    ]);
  }
  await AuthToken.deleteMany({ "metadata.seeded": true });

  const users = [];
  for (const spec of SEED_USERS) {
    const user = new User({
      _id: randomUUID(),
      email: spec.email,
      name: spec.name,
      role: spec.role,
      theme: spec.theme,
      timezone: spec.timezone,
      password: SEED_PASSWORD,
      emailVerified: true,
      emailVerifiedAt: new Date(now.getTime() - 180 * DAY_MS),
      isActive: true,
      tokenVersion: 0,
      lastLoginAt: new Date(now.getTime() - HOUR_MS),
    });
    await user.save();
    users.push(user);
  }

  const allTasks = [];
  const allHabits = [];
  const allHabitLogs = [];

  for (const user of users) {
    const isAdmin = user.email === "admin@admin.com";
    allTasks.push(
      ...(isAdmin
        ? generateTasksForAdmin(rng, user._id, now, today)
        : generateTasksForCompanion(rng, user._id, now, today, 30)),
    );
    const { habits, logs } = generateHabitsAndLogs(rng, user._id, now, today, isAdmin);
    allHabits.push(...habits);
    allHabitLogs.push(...logs);
  }

  const allAuthTokens = generateAuthTokens(users, now);
  const allRefreshTokens = generateRefreshTokens(users, now);

  await Task.insertMany(allTasks, { ordered: true });
  await Habit.insertMany(allHabits, { ordered: true });
  await HabitLog.insertMany(allHabitLogs, { ordered: true });
  await AuthToken.insertMany(allAuthTokens, { ordered: true });
  await RefreshToken.insertMany(allRefreshTokens, { ordered: true });

  console.info("Seed completed successfully:");
  console.info(`  users:         ${users.length}`);
  console.info(`  tasks:         ${allTasks.length}`);
  console.info(`  habits:        ${allHabits.length}`);
  console.info(`  habitlogs:     ${allHabitLogs.length}`);
  console.info(`  authtokens:    ${allAuthTokens.length}`);
  console.info(`  refreshtokens: ${allRefreshTokens.length}`);
  console.info(`  login email:   admin@admin.com`);
  console.info(`  login pass:    ${SEED_PASSWORD}`);
};

seed()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
