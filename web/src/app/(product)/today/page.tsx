"use client";

import { ArrowRight, Check, LoaderCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { HabitWorkspace } from "@/components/product/habit-workspace";
import { useProductUser } from "@/components/product/product-shell";
import { TaskWorkspace } from "@/components/product/task-workspace";
import { Button } from "@/components/ui/button";
import { getErrorMessage } from "@/lib/auth-client";
import { localDateInTimeZone } from "@/lib/local-date";
import { getNextTask, updateTask, type Task } from "@/lib/product-client";

function TodayWorkspace() {
  const { user } = useProductUser();
  const [suggestion, setSuggestion] = useState<{ task: Task | null; reason: string | null } | null>(null);
  const [loadingSuggestion, setLoadingSuggestion] = useState(true);
  const [suggestionError, setSuggestionError] = useState("");
  const [suggestionRetry, setSuggestionRetry] = useState(0);
  const [completing, setCompleting] = useState(false);

  const loadSuggestion = useCallback(() => {
    let active = true;
    getNextTask()
      .then((result) => {
        if (active) setSuggestion(result);
      })
      .catch((requestError: unknown) => {
        if (active) setSuggestionError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadingSuggestion(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => loadSuggestion(), [loadSuggestion, suggestionRetry]);

  const completeSuggestion = async () => {
    if (!suggestion?.task) return;
    setCompleting(true);
    setSuggestionError("");
    try {
      await updateTask(suggestion.task._id, { status: "completed" });
      setLoadingSuggestion(true);
      setSuggestionRetry((value) => value + 1);
    } catch (requestError) {
      setSuggestionError(getErrorMessage(requestError));
    } finally {
      setCompleting(false);
    }
  };

  const refreshSuggestion = () => {
    setLoadingSuggestion(true);
    setSuggestionError("");
    setSuggestionRetry((value) => value + 1);
  };

  const date = localDateInTimeZone(new Date(), user.timezone);
  const formattedDate = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00.000Z`));
  const firstName = user.name?.trim().split(/\s+/)[0] || "there";

  return (
    <div className="space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">{formattedDate}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">A good day to begin, {firstName}.</h1>
          <p className="mt-2 text-sm text-muted-foreground">One clear next step is enough.</p>
        </div>
        <Link href="/tasks" className="hidden items-center gap-1 text-sm font-medium text-primary hover:underline sm:inline-flex">
          All tasks <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </header>

      <section className="overflow-hidden rounded-3xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-amber-400/10 p-5 shadow-sm sm:p-7" aria-labelledby="suggested-task-title">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-primary">
          <Sparkles aria-hidden="true" className="size-4" />
          Your next step
        </div>
        {loadingSuggestion ? (
          <div role="status" aria-live="polite" className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            Finding a task to focus on…
          </div>
        ) : suggestion?.task ? (
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 id="suggested-task-title" className="text-xl font-semibold tracking-tight sm:text-2xl">{suggestion.task.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{suggestion.reason}</p>
              {suggestion.task.dueDate ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Due {suggestion.task.dueDate}{suggestion.task.dueTime ? ` at ${suggestion.task.dueTime} UTC` : ""}
                </p>
              ) : null}
            </div>
            <Button type="button" onClick={completeSuggestion} disabled={completing}>
              {completing ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Check aria-hidden="true" />}
              Mark done
            </Button>
          </div>
        ) : (
          <div className="mt-4">
            <h2 id="suggested-task-title" className="text-lg font-semibold">No unfinished tasks right now</h2>
            <p className="mt-1 text-sm text-muted-foreground">You can add one below, or enjoy a little breathing room.</p>
          </div>
        )}
        {suggestionError ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-destructive/5 px-4 py-3">
            <p role="alert" className="text-sm text-destructive">{suggestionError}</p>
            <Button type="button" variant="outline" size="sm" onClick={refreshSuggestion}>Try again</Button>
          </div>
        ) : null}
      </section>

      <section className="space-y-3" aria-labelledby="today-tasks-title">
        <div>
          <h2 id="today-tasks-title" className="text-lg font-semibold">Today’s tasks</h2>
          <p className="mt-1 text-sm text-muted-foreground">Overdue and today’s unfinished work, in one place.</p>
        </div>
        <TaskWorkspace
          initialView="today"
          compact
          showViewSwitcher={false}
          quickAddDueDate={new Date().toISOString().slice(0, 10)}
          onTasksChanged={refreshSuggestion}
        />
      </section>

      <section className="space-y-3" aria-labelledby="today-habits-title">
        <div>
          <h2 id="today-habits-title" className="text-lg font-semibold">Today’s habits</h2>
          <p className="mt-1 text-sm text-muted-foreground">Small routines add up, one check-in at a time.</p>
        </div>
        <HabitWorkspace compact />
      </section>

      <Link href="/tasks" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline sm:hidden">
        Browse all tasks <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}

export default function TodayPage() {
  return <TodayWorkspace />;
}
