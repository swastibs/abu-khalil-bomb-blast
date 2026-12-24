import { expect, test, type Route } from "@playwright/test";

const user = {
  id: "test-user",
  email: "ada@example.com",
  name: "Ada Example",
  timezone: "UTC",
  theme: "light" as const,
};

const accessTokenPayload = Buffer.from(
  JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }),
).toString("base64url");
const accessToken = `header.${accessTokenPayload}.signature`;

const respond = (
  route: Route,
  data: unknown,
  headers: Record<string, string> = {},
) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    headers,
    body: JSON.stringify({ success: true, message: "OK", data }),
  });

test("signs in and adds a task from Today", async ({ page }) => {
  const tasks: Array<{
    _id: string;
    title: string;
    notes: string;
    status: "todo" | "in_progress" | "completed";
    priority: number;
    important: boolean;
    urgent: boolean;
    dueDate: string | null;
    dueTime: string | null;
    tags: string[];
    subtasks: [];
    completedAt: string | null;
    deletedAt: string | null;
    createdAt: string;
    updatedAt: string;
  }> = [];

  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();

    if (pathname === "/api/v1/auth/csrf-token" && method === "GET") {
      await respond(route, { csrfToken: "test-csrf-token" });
      return;
    }

    if (pathname === "/api/v1/auth/login" && method === "POST") {
      await respond(
        route,
        { csrfToken: "test-csrf-token", user },
        { Authorization: `Bearer ${accessToken}` },
      );
      return;
    }

    if (pathname === "/api/v1/users/me" && method === "GET") {
      await respond(route, { user });
      return;
    }

    if (pathname === "/api/v1/tasks/next" && method === "GET") {
      await respond(route, { task: null, reason: null });
      return;
    }

    if (pathname === "/api/v1/tasks" && method === "GET") {
      await respond(route, {
        tasks,
        hasMore: false,
        nextCursor: null,
      });
      return;
    }

    if (pathname === "/api/v1/tasks" && method === "POST") {
      const body = request.postDataJSON() as {
        title: string;
        dueDate?: string;
      };
      const now = new Date().toISOString();
      const task: (typeof tasks)[number] = {
        _id: "task-1",
        title: body.title,
        notes: "",
        status: "todo" as const,
        priority: 4,
        important: false,
        urgent: false,
        dueDate: body.dueDate ?? null,
        dueTime: null,
        tags: [],
        subtasks: [],
        completedAt: null,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      tasks.push(task);
      await respond(route, { task });
      return;
    }

    if (pathname === "/api/v1/habits" && method === "GET") {
      await respond(route, { habits: [] });
      return;
    }

    await route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({
        success: false,
        message: `Unhandled mock request: ${method} ${pathname}`,
        data: null,
      }),
    });
  });

  await page.goto("/login");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByLabel("Password").fill("correct-horse-battery-staple");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/today$/);
  await expect(
    page.getByRole("heading", { name: "A good day to begin, Ada." }),
  ).toBeVisible();

  await page.getByLabel("Add a task").fill("Prepare staging checklist");
  await page.getByRole("button", { name: "Add task" }).click();

  await expect(
    page.getByText("Prepare staging checklist", { exact: true }),
  ).toBeVisible();
});
