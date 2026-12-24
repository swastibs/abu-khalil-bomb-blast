import {
  authenticatedDownload,
  authenticatedRequest,
  type AuthUser,
  AuthApiError,
} from "@/lib/auth-client";

export type TaskStatus = "todo" | "in_progress" | "completed";
export type TaskView = "today" | "upcoming" | "all" | "completed";
export type HabitSchedule =
  | { frequency: "daily" }
  | { frequency: "weekly"; weekdays: number[] };

export interface Subtask {
  _id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  _id: string;
  title: string;
  notes: string;
  status: TaskStatus;
  priority: number;
  important: boolean;
  urgent: boolean;
  dueDate: string | null;
  dueTime: string | null;
  tags: string[];
  subtasks: Subtask[];
  completedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskList {
  tasks: Task[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface Habit {
  _id: string;
  name: string;
  description: string;
  schedule: HabitSchedule;
  scheduleHistory: Array<HabitSchedule & { effectiveFrom: string }>;
  archivedAt: string | null;
}

export interface HabitHistory {
  currentStreak: number;
  longestStreak: number;
  history: Array<{ date: string; scheduled: boolean; completed: boolean }>;
}

export interface ProgressSummary {
  tasksCompletedByDay: Array<{ date: string; count: number }>;
  habitCompletion: {
    completedCheckins: number;
    scheduledCheckins: number;
    ratePercent: number;
  };
}

const requestData = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await authenticatedRequest<T>(path, init);
  if (response.data === null) {
    throw new AuthApiError("The API returned an incomplete response.", 502);
  }
  return response.data;
};

const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});

export const listTasks = (filters: {
  view: TaskView;
  search?: string;
  limit?: number;
  cursor?: string;
  status?: TaskStatus;
  priority?: number;
  important?: boolean;
  urgent?: boolean;
  tag?: string;
}) => {
  const query = new URLSearchParams({
    view: filters.view,
    limit: String(filters.limit ?? 100),
  });
  if (filters.search?.trim()) query.set("search", filters.search.trim());
  if (filters.cursor) query.set("cursor", filters.cursor);
  if (filters.status) query.set("status", filters.status);
  if (filters.priority) query.set("priority", String(filters.priority));
  if (filters.important !== undefined) query.set("important", String(filters.important));
  if (filters.urgent !== undefined) query.set("urgent", String(filters.urgent));
  if (filters.tag?.trim()) query.set("tag", filters.tag.trim().toLowerCase());
  return requestData<TaskList>(`/tasks?${query}`);
};

export const getNextTask = () =>
  requestData<{ task: Task | null; reason: string | null }>("/tasks/next");

export const createTask = (input: {
  title: string;
  dueDate?: string;
}) => requestData<{ task: Task }>("/tasks", jsonRequest("POST", input));

export const updateTask = (
  taskId: string,
  input: Partial<
    Pick<
      Task,
      | "title"
      | "notes"
      | "status"
      | "priority"
      | "important"
      | "urgent"
      | "dueDate"
      | "dueTime"
      | "tags"
    >
  >,
) =>
  requestData<{ task: Task }>(
    `/tasks/${encodeURIComponent(taskId)}`,
    jsonRequest("PATCH", input),
  );

export const deleteTask = (taskId: string) =>
  requestData<{ id: string; deletedAt: string }>(
    `/tasks/${encodeURIComponent(taskId)}`,
    { method: "DELETE" },
  );

export const restoreTask = (taskId: string) =>
  requestData<{ task: Task }>(
    `/tasks/${encodeURIComponent(taskId)}/restore`,
    jsonRequest("POST", {}),
  );

export const createSubtask = (taskId: string, title: string) =>
  requestData<{ task: Task }>(
    `/tasks/${encodeURIComponent(taskId)}/subtasks`,
    jsonRequest("POST", { title }),
  );

export const updateSubtask = (
  taskId: string,
  subtaskId: string,
  completed: boolean,
) =>
  requestData<{ task: Task }>(
    `/tasks/${encodeURIComponent(taskId)}/subtasks/${encodeURIComponent(subtaskId)}`,
    jsonRequest("PATCH", { completed }),
  );

export const deleteSubtask = (taskId: string, subtaskId: string) =>
  requestData<{ task: Task }>(
    `/tasks/${encodeURIComponent(taskId)}/subtasks/${encodeURIComponent(subtaskId)}`,
    { method: "DELETE" },
  );

export const listHabits = (archived = false) =>
  requestData<{ habits: Habit[] }>(
    `/habits${archived ? "?archived=true" : ""}`,
  );

export const createHabit = (input: {
  name: string;
  description: string;
  schedule: HabitSchedule;
}) => requestData<{ habit: Habit }>("/habits", jsonRequest("POST", input));

export const updateHabit = (
  habitId: string,
  input: { name: string; description: string; schedule: HabitSchedule },
) =>
  requestData<{ habit: Habit }>(
    `/habits/${encodeURIComponent(habitId)}`,
    jsonRequest("PATCH", input),
  );

export const archiveHabit = (habitId: string) =>
  requestData<{ habit: Habit }>(
    `/habits/${encodeURIComponent(habitId)}/archive`,
    jsonRequest("POST", {}),
  );

export const restoreHabit = (habitId: string) =>
  requestData<{ habit: Habit }>(
    `/habits/${encodeURIComponent(habitId)}/restore`,
    jsonRequest("POST", {}),
  );

export const checkInHabit = (habitId: string, localDate: string) =>
  requestData<{ log: { localDate: string } }>(
    `/habits/${encodeURIComponent(habitId)}/check-ins`,
    jsonRequest("POST", { localDate }),
  );

export const undoHabitCheckIn = (habitId: string, localDate: string) =>
  requestData<{ deleted: boolean }>(
    `/habits/${encodeURIComponent(habitId)}/check-ins/${encodeURIComponent(localDate)}`,
    { method: "DELETE" },
  );

export const getHabitHistory = (habitId: string) =>
  requestData<HabitHistory>(
    `/habits/${encodeURIComponent(habitId)}/history`,
  );

export const getProgress = () =>
  requestData<ProgressSummary>("/progress");

export const updateUserProfile = (
  input: Partial<Pick<AuthUser, "name" | "timezone" | "theme">>,
) =>
  requestData<{ user: AuthUser }>(
    "/users/me",
    jsonRequest("PATCH", input),
  );

export const downloadUserExport = (format: "json" | "csv") =>
  authenticatedDownload(`/users/me/export.${format}`);

export const deleteUserAccount = () =>
  requestData<{ deleted: boolean }>(
    "/users/me",
    jsonRequest("DELETE", { confirm: true }),
  );
