"use client";

import { BarChart3, CheckCircle2, LoaderCircle, Sprout } from "lucide-react";
import { useEffect, useState } from "react";
import { getErrorMessage } from "@/lib/auth-client";
import { getProgress, type ProgressSummary } from "@/lib/product-client";
import { Button } from "@/components/ui/button";

const dateLabel = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" }).format(
    new Date(`${date}T12:00:00.000Z`),
  );

export function ProgressDashboard({ timeZone }: { timeZone: string }) {
  const [progress, setProgress] = useState<ProgressSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    getProgress()
      .then((result) => {
        if (active) setProgress(result);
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
  }, [retry]);

  const taskDays = progress?.tasksCompletedByDay ?? [];
  const maximumCount = Math.max(1, ...taskDays.map(({ count }) => count));
  const habitCompletion = progress?.habitCompletion;

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">A week at a glance</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Progress</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
          Notice the small things you finished and the routines you showed up for.
        </p>
      </header>

      {error ? (
        <section className="rounded-2xl border border-destructive/20 bg-card p-5" aria-labelledby="progress-error-title">
          <h2 id="progress-error-title" className="font-semibold">Progress could not be loaded</h2>
          <p role="alert" className="mt-1 text-sm text-destructive">{error}</p>
          <Button className="mt-4" variant="outline" onClick={() => {
            setLoading(true);
            setError("");
            setRetry((value) => value + 1);
          }}>Try again</Button>
        </section>
      ) : null}

      {loading ? (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Gathering this week’s progress…
        </div>
      ) : progress ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm" aria-labelledby="task-completion-title">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <CheckCircle2 aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h2 id="task-completion-title" className="text-sm font-medium text-muted-foreground">Tasks completed this week</h2>
                  <p className="mt-1 text-2xl font-semibold">{taskDays.reduce((sum, day) => sum + day.count, 0)}</p>
                </div>
              </div>
            </section>
            <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm" aria-labelledby="habit-completion-title">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                  <Sprout aria-hidden="true" className="size-5" />
                </span>
                <div>
                  <h2 id="habit-completion-title" className="text-sm font-medium text-muted-foreground">Scheduled habit check-ins</h2>
                  <p className="mt-1 text-2xl font-semibold">{habitCompletion?.ratePercent ?? 0}%</p>
                </div>
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {habitCompletion?.completedCheckins ?? 0} of {habitCompletion?.scheduledCheckins ?? 0} check-ins completed
              </p>
            </section>
          </div>

          <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6" aria-labelledby="daily-tasks-title">
            <div className="flex items-start gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <BarChart3 aria-hidden="true" className="size-5" />
              </span>
              <div>
                <h2 id="daily-tasks-title" className="font-semibold">Tasks completed each day</h2>
                <p className="mt-1 text-sm text-muted-foreground">Seven local calendar days, including today ({timeZone}).</p>
              </div>
            </div>
            {taskDays.length ? (
              <div
                role="img"
                aria-label={`Tasks completed over the last seven days: ${taskDays.map(({ date, count }) => `${date}, ${count}`).join("; ")}`}
                className="mt-7 grid grid-cols-7 items-end gap-2 sm:gap-4"
              >
                {taskDays.map(({ date, count }) => (
                  <div key={date} className="flex min-w-0 flex-col items-center gap-2">
                    <span className="text-xs font-medium tabular-nums">{count}</span>
                    <div className="flex h-36 w-full max-w-12 items-end overflow-hidden rounded-t-lg bg-muted">
                      <div
                        className="w-full rounded-t-lg bg-primary transition-[height]"
                        style={{ height: `${count ? Math.max(8, (count / maximumCount) * 100) : 0}%` }}
                      />
                    </div>
                    <span className="text-[0.68rem] text-muted-foreground sm:text-xs">
                      {dateLabel(date, { weekday: "short" })}
                    </span>
                    <span className="text-[0.65rem] tabular-nums text-muted-foreground">
                      {dateLabel(date, { month: "numeric", day: "numeric" })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-5 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
                No daily task data is available yet.
              </div>
            )}
          </section>
          {habitCompletion?.scheduledCheckins === 0 && taskDays.every(({ count }) => count === 0) ? (
            <p className="text-center text-sm text-muted-foreground">
              Your week is a fresh page. Small steps count when you’re ready.
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
