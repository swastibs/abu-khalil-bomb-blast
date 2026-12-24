"use client";

import {
  ArrowDown,
  Check,
  ChevronDown,
  Circle,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createSubtask,
  createTask,
  deleteSubtask,
  deleteTask,
  listTasks,
  restoreTask,
  updateSubtask,
  updateTask,
  type Task,
  type TaskStatus,
  type TaskView,
} from "@/lib/product-client";
import { getErrorMessage } from "@/lib/auth-client";

const viewOptions: Array<{ value: TaskView; label: string }> = [
  { value: "today", label: "Today" },
  { value: "upcoming", label: "Upcoming" },
  { value: "all", label: "All tasks" },
  { value: "completed", label: "Completed" },
];

const TASK_PAGE_SIZE = 30;

const statusLabel: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  completed: "Completed",
};

interface TaskWorkspaceProps {
  initialView: TaskView;
  compact?: boolean;
  showViewSwitcher?: boolean;
  quickAddDueDate?: string;
  onTasksChanged?: () => void;
}

function TaskComposer({
  dueDate,
  onCreated,
}: {
  dueDate?: string;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    setPending(true);
    setError("");
    try {
      await createTask({
        title: trimmedTitle,
        ...(dueDate ? { dueDate } : {}),
      });
      setTitle("");
      onCreated();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <div>
      <form onSubmit={submit} className="flex gap-2">
        <Label className="sr-only" htmlFor="quick-task-title">
          Add a task
        </Label>
        <Input
          id="quick-task-title"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={200}
          placeholder="Add one small task…"
          className="!h-12 rounded-xl bg-background px-4"
          required
        />
        <Button
          type="submit"
          size="icon-lg"
          className="size-12 rounded-xl"
          aria-label="Add task"
          disabled={pending || !title.trim()}
        >
          {pending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <Plus aria-hidden="true" />
          )}
        </Button>
      </form>
      {error ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function TaskDetails({
  task,
  onSaved,
}: {
  task: Task;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [status, setStatus] = useState<TaskStatus>(task.status);
  const [priority, setPriority] = useState(String(task.priority));
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [dueTime, setDueTime] = useState(task.dueTime ?? "");
  const [tags, setTags] = useState(task.tags.join(", "));
  const [important, setImportant] = useState(task.important);
  const [urgent, setUrgent] = useState(task.urgent);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      await updateTask(task._id, {
        title: title.trim(),
        notes,
        status,
        priority: Number(priority),
        dueDate: dueDate || null,
        dueTime: dueTime || null,
        tags: tags
          .split(",")
          .map((tag) => tag.trim().toLowerCase())
          .filter(Boolean),
        important,
        urgent,
      });
      onSaved();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  const mutateSubtask = async (operation: () => Promise<unknown>) => {
    setError("");
    setPending(true);
    try {
      await operation();
      onSaved();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  const addSubtask = async () => {
    const title = subtaskTitle.trim();
    if (!title) return;
    await mutateSubtask(() => createSubtask(task._id, title));
    setSubtaskTitle("");
  };

  return (
    <details className="mt-3 border-t border-border/70 pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md py-1 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
        <ChevronDown aria-hidden="true" className="size-4" />
        Details and subtasks
      </summary>
      <form onSubmit={save} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`task-title-${task._id}`}>Title</Label>
          <Input
            id={`task-title-${task._id}`}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={200}
            required
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`task-notes-${task._id}`}>Notes</Label>
          <textarea
            id={`task-notes-${task._id}`}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={10_000}
            rows={3}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`task-status-${task._id}`}>Status</Label>
          <select
            id={`task-status-${task._id}`}
            value={status}
            onChange={(event) => setStatus(event.target.value as TaskStatus)}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {Object.entries(statusLabel).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`task-priority-${task._id}`}>Priority</Label>
          <select
            id={`task-priority-${task._id}`}
            value={priority}
            onChange={(event) => setPriority(event.target.value)}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="1">1 · Highest</option>
            <option value="2">2 · High</option>
            <option value="3">3 · Normal</option>
            <option value="4">4 · Low</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor={`task-date-${task._id}`}>Due date</Label>
          <Input
            id={`task-date-${task._id}`}
            type="date"
            value={dueDate}
            onChange={(event) => setDueDate(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`task-time-${task._id}`}>Due time (UTC)</Label>
          <Input
            id={`task-time-${task._id}`}
            type="time"
            value={dueTime}
            onChange={(event) => setDueTime(event.target.value)}
            disabled={!dueDate}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={`task-tags-${task._id}`}>Tags</Label>
          <Input
            id={`task-tags-${task._id}`}
            value={tags}
            onChange={(event) => setTags(event.target.value)}
            placeholder="comma, separated, tags"
          />
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-3 sm:col-span-2">
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={important}
              onChange={(event) => setImportant(event.target.checked)}
              className="size-4 accent-primary"
            />
            Important
          </label>
          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={urgent}
              onChange={(event) => setUrgent(event.target.checked)}
              className="size-4 accent-primary"
            />
            Urgent
          </label>
        </div>
        <div className="space-y-3 border-t border-border/70 pt-4 sm:col-span-2">
          <h3 className="text-sm font-semibold">Subtasks</h3>
          {task.subtasks.length ? (
            <ul className="space-y-2">
              {task.subtasks.map((subtask) => (
                <li key={subtask._id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={subtask.completed}
                    onChange={(event) =>
                      mutateSubtask(() =>
                        updateSubtask(task._id, subtask._id, event.target.checked),
                      )
                    }
                    aria-label={`Mark subtask ${subtask.title} ${subtask.completed ? "incomplete" : "complete"}`}
                    className="size-4 accent-primary"
                  />
                  <span className={subtask.completed ? "flex-1 text-sm text-muted-foreground line-through" : "flex-1 text-sm"}>
                    {subtask.title}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete subtask ${subtask.title}`}
                    disabled={pending}
                    onClick={() =>
                      mutateSubtask(() => deleteSubtask(task._id, subtask._id))
                    }
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Break this into smaller steps if it helps.</p>
          )}
          <div className="flex gap-2">
            <Label className="sr-only" htmlFor={`subtask-title-${task._id}`}>Add a subtask</Label>
            <Input
              id={`subtask-title-${task._id}`}
              value={subtaskTitle}
              onChange={(event) => setSubtaskTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void addSubtask();
                }
              }}
              maxLength={200}
              placeholder="Add a subtask"
            />
            <Button type="button" variant="outline" aria-label="Add subtask" disabled={pending || !subtaskTitle.trim()} onClick={addSubtask}>
              <Plus aria-hidden="true" />
              Add
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <span />}
          <Button type="submit" disabled={pending || !title.trim()}>
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Check aria-hidden="true" />}
            Save changes
          </Button>
        </div>
      </form>
    </details>
  );
}

function TaskCard({
  task,
  onChanged,
  onDelete,
}: {
  task: Task;
  onChanged: () => void;
  onDelete: (taskId: string) => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const completed = task.status === "completed";

  const toggleCompleted = async () => {
    setPending(true);
    setError("");
    try {
      await updateTask(task._id, { status: completed ? "todo" : "completed" });
      onChanged();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <li className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={toggleCompleted}
          disabled={pending}
          aria-label={`${completed ? "Reopen" : "Complete"} ${task.title}`}
          aria-pressed={completed}
          className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-primary outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {pending ? (
            <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
          ) : completed ? (
            <span className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <Check aria-hidden="true" className="size-4" />
            </span>
          ) : (
            <Circle aria-hidden="true" className="size-6 text-muted-foreground/60" />
          )}
        </button>
        <div className="min-w-0 flex-1">
          <p className={completed ? "break-words font-medium text-muted-foreground line-through" : "break-words font-medium"}>
            {task.title}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{statusLabel[task.status]}</span>
            {task.dueDate ? (
              <span>
                Due {task.dueDate}{task.dueTime ? ` · ${task.dueTime} UTC` : ""}
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <Star aria-hidden="true" className="size-3" />
              Priority {task.priority}
            </span>
            {task.important ? <span>Important</span> : null}
            {task.urgent ? <span>Urgent</span> : null}
          </div>
          {task.tags.length ? (
            <ul aria-label="Task tags" className="mt-2 flex flex-wrap gap-1.5">
              {task.tags.map((tag) => (
                <li key={tag} className="rounded-full bg-secondary px-2.5 py-1 text-xs text-secondary-foreground">{tag}</li>
              ))}
            </ul>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Move ${task.title} to trash`}
          disabled={pending}
          onClick={() => onDelete(task._id)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
      <TaskDetails task={task} onSaved={onChanged} />
    </li>
  );
}

export function TaskWorkspace({
  initialView,
  compact = false,
  showViewSwitcher = true,
  quickAddDueDate,
  onTasksChanged,
}: TaskWorkspaceProps) {
  const [view, setView] = useState<TaskView>(initialView);
  const [queryInput, setQueryInput] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "">("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [importantFilter, setImportantFilter] = useState<"any" | "true" | "false">("any");
  const [urgentFilter, setUrgentFilter] = useState<"any" | "true" | "false">("any");
  const [tagFilter, setTagFilter] = useState("");
  const [tagFilterInput, setTagFilterInput] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [deletedTaskId, setDeletedTaskId] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    let active = true;
    listTasks({
      view,
      search,
      limit: TASK_PAGE_SIZE,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(priorityFilter ? { priority: Number(priorityFilter) } : {}),
      ...(importantFilter === "any" ? {} : { important: importantFilter === "true" }),
      ...(urgentFilter === "any" ? {} : { urgent: urgentFilter === "true" }),
      ...(tagFilter.trim() ? { tag: tagFilter.trim() } : {}),
    })
      .then((result) => {
        if (!active) return;
        setTasks(result.tasks);
        setNextCursor(result.nextCursor);
        setHasMore(result.hasMore);
      })
      .catch((requestError: unknown) => {
        if (active) setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [view, search, statusFilter, priorityFilter, importantFilter, urgentFilter, tagFilter, reload]);

  const refresh = () => {
    setLoading(true);
    setError("");
    setReload((value) => value + 1);
    onTasksChanged?.();
  };

  const removeTask = async (taskId: string) => {
    setError("");
    try {
      await deleteTask(taskId);
      setDeletedTaskId(taskId);
      refresh();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    }
  };

  const undoDelete = async () => {
    if (!deletedTaskId) return;
    setUndoing(true);
    setError("");
    try {
      await restoreTask(deletedTaskId);
      setDeletedTaskId(null);
      refresh();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setUndoing(false);
    }
  };

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const result = await listTasks({
        view,
        search,
        limit: TASK_PAGE_SIZE,
        cursor: nextCursor,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(priorityFilter ? { priority: Number(priorityFilter) } : {}),
        ...(importantFilter === "any" ? {} : { important: importantFilter === "true" }),
        ...(urgentFilter === "any" ? {} : { urgent: urgentFilter === "true" }),
        ...(tagFilter.trim() ? { tag: tagFilter.trim() } : {}),
      });
      setTasks((current) => [...current, ...result.tasks]);
      setNextCursor(result.nextCursor);
      setHasMore(result.hasMore);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoadingMore(false);
    }
  };

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextSearch = queryInput.trim();
    if (nextSearch !== search) {
      setLoading(true);
      setError("");
      setSearch(nextSearch);
    }
  };
  const applyTagFilter = () => {
    const nextTag = tagFilterInput.trim().toLowerCase();
    if (nextTag !== tagFilter) {
      setLoading(true);
      setError("");
      setTagFilter(nextTag);
    }
  };
  const clearFilters = () => {
    const hasAppliedFilters = Boolean(
      search ||
        statusFilter ||
        priorityFilter ||
        importantFilter !== "any" ||
        urgentFilter !== "any" ||
        tagFilter,
    );
    if (hasAppliedFilters) {
      setLoading(true);
      setError("");
    }
    setStatusFilter("");
    setPriorityFilter("");
    setImportantFilter("any");
    setUrgentFilter("any");
    setTagFilter("");
    setTagFilterInput("");
    setQueryInput("");
    setSearch("");
  };
  const hasActiveFilters = Boolean(
    search ||
      statusFilter ||
      priorityFilter ||
      importantFilter !== "any" ||
      urgentFilter !== "any" ||
      tagFilter,
  );

  return (
    <div className="space-y-4">
      {showViewSwitcher ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Task views">
          {viewOptions.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant={view === option.value ? "default" : "outline"}
              size="sm"
              aria-pressed={view === option.value}
              onClick={() => {
                if (view === option.value) return;
                setLoading(true);
                setError("");
                setView(option.value);
              }}
            >
              {option.label}
            </Button>
          ))}
        </div>
      ) : null}

      {showViewSwitcher ? (
        <form onSubmit={submitSearch} role="search" className="flex gap-2">
          <Label className="sr-only" htmlFor="task-search">Search tasks</Label>
          <Input
            id="task-search"
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Search tasks and notes"
          />
          <Button type="submit" variant="outline" aria-label="Search tasks">
            <Search aria-hidden="true" />
          </Button>
        </form>
      ) : null}
      {showViewSwitcher ? (
        <details className="rounded-xl border bg-card px-4 py-3">
          <summary className="cursor-pointer rounded-sm text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Filter tasks
          </summary>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="task-filter-status">Status</Label>
              <select id="task-filter-status" value={statusFilter} onChange={(event) => {
                setLoading(true);
                setError("");
                setStatusFilter(event.target.value as TaskStatus | "");
              }} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">Any status</option>
                <option value="todo">To do</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-filter-priority">Priority</Label>
              <select id="task-filter-priority" value={priorityFilter} onChange={(event) => {
                setLoading(true);
                setError("");
                setPriorityFilter(event.target.value);
              }} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="">Any priority</option>
                <option value="1">1 · Highest</option>
                <option value="2">2 · High</option>
                <option value="3">3 · Normal</option>
                <option value="4">4 · Low</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-filter-important">Importance</Label>
              <select id="task-filter-important" value={importantFilter} onChange={(event) => {
                setLoading(true);
                setError("");
                setImportantFilter(event.target.value as "any" | "true" | "false");
              }} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="any">Any</option>
                <option value="true">Important</option>
                <option value="false">Not important</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-filter-urgent">Urgency</Label>
              <select id="task-filter-urgent" value={urgentFilter} onChange={(event) => {
                setLoading(true);
                setError("");
                setUrgentFilter(event.target.value as "any" | "true" | "false");
              }} className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm">
                <option value="any">Any</option>
                <option value="true">Urgent</option>
                <option value="false">Not urgent</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-filter-tag">Tag</Label>
              <Input id="task-filter-tag" value={tagFilterInput} onChange={(event) => {
                setTagFilterInput(event.target.value);
              }} onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyTagFilter();
                }
              }} placeholder="Filter by tag" />
            </div>
            <div className="flex items-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={applyTagFilter}>Apply tag</Button>
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
            </div>
          </div>
        </details>
      ) : null}

      <TaskComposer dueDate={quickAddDueDate} onCreated={refresh} />

      {deletedTaskId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm">
          <span>Task moved to trash.</span>
          <Button type="button" variant="outline" size="sm" onClick={undoDelete} disabled={undoing}>
            {undoing ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <RotateCcw aria-hidden="true" />}
            Undo
          </Button>
        </div>
      ) : null}

      {error ? <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p> : null}

      {loading ? (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading tasks…
        </div>
      ) : tasks.length ? (
        <ul className="space-y-3">
          {tasks.map((task) => (
            <TaskCard
              key={task._id}
              task={task}
              onChanged={refresh}
              onDelete={removeTask}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed bg-card/70 px-5 py-9 text-center">
          <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Check aria-hidden="true" className="size-5" />
          </span>
          <h2 className="mt-3 font-semibold">{hasActiveFilters ? "No matching tasks" : "Nothing on this list yet"}</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
            {hasActiveFilters
              ? "Try another search, or clear the search field."
              : compact
                ? "Add one small task above, or take a quiet moment."
                : "Add a task above when you are ready for a next step."}
          </p>
        </div>
      )}

      {!loading && hasMore ? (
        <div className="flex justify-center">
          <Button type="button" variant="outline" onClick={loadMore} disabled={loadingMore}>
            {loadingMore ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <ArrowDown aria-hidden="true" />}
            Load more
          </Button>
        </div>
      ) : null}
    </div>
  );
}
