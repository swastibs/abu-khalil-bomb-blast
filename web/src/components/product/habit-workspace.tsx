"use client";

import {
  Archive,
  Check,
  Circle,
  LoaderCircle,
  RotateCcw,
  Sprout,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getErrorMessage } from "@/lib/auth-client";
import { localDateInTimeZone, weekdayForLocalDate } from "@/lib/local-date";
import {
  archiveHabit,
  checkInHabit,
  createHabit,
  getHabitHistory,
  listHabits,
  restoreHabit,
  undoHabitCheckIn,
  updateHabit,
  type Habit,
  type HabitHistory,
  type HabitSchedule,
} from "@/lib/product-client";
import { useProductUser } from "@/components/product/product-shell";

const weekdays = [
  { value: 0, label: "Sun", full: "Sunday" },
  { value: 1, label: "Mon", full: "Monday" },
  { value: 2, label: "Tue", full: "Tuesday" },
  { value: 3, label: "Wed", full: "Wednesday" },
  { value: 4, label: "Thu", full: "Thursday" },
  { value: 5, label: "Fri", full: "Friday" },
  { value: 6, label: "Sat", full: "Saturday" },
];

const scheduleLabel = (schedule: HabitSchedule) =>
  schedule.frequency === "daily"
    ? "Every day"
    : weekdays
        .filter(({ value }) => schedule.weekdays.includes(value))
        .map(({ full }) => full)
        .join(", ");

const todayInTimeZone = (timeZone: string) =>
  localDateInTimeZone(new Date(), timeZone);

const daysSince = (today: string, date: string) =>
  Math.round(
    (Date.parse(`${today}T12:00:00.000Z`) -
      Date.parse(`${date}T12:00:00.000Z`)) /
      86_400_000,
  );

function ScheduleFields({
  frequency,
  setFrequency,
  selectedDays,
  setSelectedDays,
  idPrefix,
}: {
  frequency: "daily" | "weekly";
  setFrequency: (frequency: "daily" | "weekly") => void;
  selectedDays: number[];
  setSelectedDays: (days: number[]) => void;
  idPrefix: string;
}) {
  const toggleDay = (day: number) => {
    setSelectedDays(
      selectedDays.includes(day)
        ? selectedDays.filter((selected) => selected !== day)
        : [...selectedDays, day].sort(),
    );
  };

  return (
    <div className="space-y-3">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Schedule</legend>
        <div className="flex flex-wrap gap-2">
          {(["daily", "weekly"] as const).map((value) => (
            <label
              key={value}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${
                frequency === value ? "border-primary bg-primary/5 text-primary" : "border-input"
              }`}
            >
              <input
                type="radio"
                name={`${idPrefix}-frequency`}
                value={value}
                checked={frequency === value}
                onChange={() => setFrequency(value)}
                className="accent-primary"
              />
              {value === "daily" ? "Every day" : "Choose days"}
            </label>
          ))}
        </div>
      </fieldset>
      {frequency === "weekly" ? (
        <fieldset>
          <legend className="sr-only">Choose weekdays</legend>
          <div className="flex flex-wrap gap-2">
            {weekdays.map(({ value, label, full }) => (
              <label
                key={value}
                className={`inline-flex min-h-10 min-w-11 cursor-pointer items-center justify-center rounded-full border px-2 text-xs font-medium ${
                  selectedDays.includes(value) ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background"
                }`}
              >
                <input
                  type="checkbox"
                  aria-label={full}
                  checked={selectedDays.includes(value)}
                  onChange={() => toggleDay(value)}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
          {!selectedDays.length ? (
            <p className="mt-2 text-xs text-destructive">Choose at least one weekday.</p>
          ) : null}
        </fieldset>
      ) : null}
    </div>
  );
}

function HabitComposer({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [frequency, setFrequency] = useState<"daily" | "weekly">("daily");
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (frequency === "weekly" && !selectedDays.length) return;
    setPending(true);
    setError("");
    const schedule: HabitSchedule =
      frequency === "daily"
        ? { frequency: "daily" }
        : { frequency: "weekly", weekdays: selectedDays };
    try {
      await createHabit({ name: name.trim(), description, schedule });
      setName("");
      setDescription("");
      setFrequency("daily");
      onCreated();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
      <div>
        <h2 className="font-semibold">Start a small habit</h2>
        <p className="mt-1 text-sm text-muted-foreground">Choose a simple action you want to make room for.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="new-habit-name">Habit name</Label>
          <Input
            id="new-habit-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            placeholder="Take a short walk"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="new-habit-description">Note (optional)</Label>
          <Input
            id="new-habit-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={2000}
            placeholder="A little fresh air after lunch"
          />
        </div>
      </div>
      <ScheduleFields
        frequency={frequency}
        setFrequency={setFrequency}
        selectedDays={selectedDays}
        setSelectedDays={setSelectedDays}
        idPrefix="new-habit"
      />
      {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
      <Button type="submit" disabled={pending || !name.trim() || (frequency === "weekly" && !selectedDays.length)}>
        {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Sprout aria-hidden="true" />}
        Create habit
      </Button>
    </form>
  );
}

function HabitEditor({
  habit,
  onSaved,
}: {
  habit: Habit;
  onSaved: () => void;
}) {
  const [name, setName] = useState(habit.name);
  const [description, setDescription] = useState(habit.description);
  const [frequency, setFrequency] = useState<"daily" | "weekly">(habit.schedule.frequency);
  const [selectedDays, setSelectedDays] = useState(
    habit.schedule.frequency === "weekly" ? habit.schedule.weekdays : [1, 2, 3, 4, 5],
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (frequency === "weekly" && !selectedDays.length) return;
    setPending(true);
    setError("");
    const schedule: HabitSchedule =
      frequency === "daily"
        ? { frequency: "daily" }
        : { frequency: "weekly", weekdays: selectedDays };
    try {
      await updateHabit(habit._id, { name: name.trim(), description, schedule });
      onSaved();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <details className="mt-4 border-t border-border/70 pt-3">
      <summary className="cursor-pointer rounded-md py-1 text-sm font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Edit habit
      </summary>
      <form onSubmit={save} className="mt-4 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`habit-name-${habit._id}`}>Habit name</Label>
            <Input id={`habit-name-${habit._id}`} value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`habit-description-${habit._id}`}>Note</Label>
            <Input id={`habit-description-${habit._id}`} value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} />
          </div>
        </div>
        <ScheduleFields
          frequency={frequency}
          setFrequency={setFrequency}
          selectedDays={selectedDays}
          setSelectedDays={setSelectedDays}
          idPrefix={`habit-${habit._id}`}
        />
        <p className="text-xs text-muted-foreground">Schedule changes take effect tomorrow in your local time.</p>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit" disabled={pending || !name.trim() || (frequency === "weekly" && !selectedDays.length)}>
          {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Check aria-hidden="true" />}
          Save changes
        </Button>
      </form>
    </details>
  );
}

function HabitCard({
  habit,
  history,
  today,
  archived,
  compact,
  onChanged,
}: {
  habit: Habit;
  history?: HabitHistory;
  today: string;
  archived: boolean;
  compact: boolean;
  onChanged: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const todayEntry = history?.history.find((entry) => entry.date === today);
  const scheduledToday =
    todayEntry?.scheduled ??
    (habit.schedule.frequency === "daily" ||
      habit.schedule.weekdays.includes(weekdayForLocalDate(today)));

  const mutate = async (operation: () => Promise<unknown>) => {
    setError("");
    setPending(true);
    try {
      await operation();
      onChanged();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <li className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Sprout aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="break-words font-semibold">{habit.name}</h2>
            {habit.description ? <p className="mt-1 text-sm text-muted-foreground">{habit.description}</p> : null}
            <p className="mt-1 text-xs text-muted-foreground">{scheduleLabel(habit.schedule)}</p>
          </div>
        </div>
        {archived ? (
          <Button type="button" variant="outline" size="sm" onClick={() => mutate(() => restoreHabit(habit._id))} disabled={pending}>
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <RotateCcw aria-hidden="true" />}
            Restore
          </Button>
        ) : !compact ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => mutate(() => archiveHabit(habit._id))} disabled={pending}>
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Archive aria-hidden="true" />}
            Archive
          </Button>
        ) : null}
      </div>

      {!archived && history ? (
        <div className="mt-4 flex flex-wrap gap-3 text-xs">
          <span className="rounded-full bg-secondary px-3 py-1.5 text-secondary-foreground">
            {history.currentStreak} day current streak
          </span>
          <span className="rounded-full bg-secondary px-3 py-1.5 text-secondary-foreground">
            {history.longestStreak} day best streak
          </span>
        </div>
      ) : null}

      {!archived && !compact && history ? (
        <div className="mt-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Last 30 days</h3>
          <ul aria-label={`${habit.name} completion history for the last 30 days`} className="grid grid-cols-10 gap-1.5 sm:grid-cols-[repeat(15,minmax(0,1fr))]">
            {history.history.map((entry) => {
              const age = daysSince(today, entry.date);
              const canEdit = entry.scheduled && age >= 0 && age <= 2;
              const className = `flex aspect-square w-full items-center justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                entry.completed
                  ? "bg-primary"
                  : entry.scheduled
                    ? "bg-muted-foreground/20"
                    : "bg-transparent ring-1 ring-border"
              }`;
              const label = `${entry.date}: ${entry.scheduled ? (entry.completed ? "completed" : "not completed") : "not scheduled"}`;
              return (
                <li key={entry.date}>
                  {canEdit ? (
                    <button
                      type="button"
                      aria-label={`${entry.completed ? "Undo" : "Record"} ${habit.name} check-in for ${entry.date}`}
                      title={label}
                      disabled={pending}
                      className={className}
                      onClick={() =>
                        mutate(() =>
                          entry.completed
                            ? undoHabitCheckIn(habit._id, entry.date)
                            : checkInHabit(habit._id, entry.date),
                        )
                      }
                    >
                      <span className="sr-only">{label}</span>
                    </button>
                  ) : (
                    <span title={label} className={className}>
                      <span className="sr-only">{label}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">Select a scheduled day from the past two days to add or undo a check-in.</p>
        </div>
      ) : null}

      {!archived ? (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-border/70 pt-4">
          {scheduledToday ? (
            <Button
              type="button"
              variant={todayEntry?.completed ? "outline" : "default"}
              onClick={() =>
                mutate(() =>
                  todayEntry?.completed
                    ? undoHabitCheckIn(habit._id, today)
                    : checkInHabit(habit._id, today),
                )
              }
              disabled={pending}
            >
              {pending ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : todayEntry?.completed ? (
                <RotateCcw aria-hidden="true" />
              ) : (
                <Check aria-hidden="true" />
              )}
              {todayEntry?.completed ? "Undo today’s check-in" : "Check in today"}
            </Button>
          ) : (
            <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Circle aria-hidden="true" className="size-4" />
              Today is a rest day
            </span>
          )}
          {todayEntry?.completed ? <span className="text-sm text-primary">Done for today</span> : null}
        </div>
      ) : null}

      {!archived && !compact ? (
        <HabitEditor habit={habit} onSaved={onChanged} />
      ) : null}
      {error ? <p role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
    </li>
  );
}

export function HabitWorkspace({ compact = false }: { compact?: boolean }) {
  const { user } = useProductUser();
  const [archived, setArchived] = useState(false);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [histories, setHistories] = useState<Record<string, HabitHistory>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const today = todayInTimeZone(user.timezone);

  useEffect(() => {
    let active = true;
    listHabits(archived)
      .then(async ({ habits }) => {
        const historyEntries = archived
          ? []
          : await Promise.all(
              habits.map(async (habit) => [
                habit._id,
                await getHabitHistory(habit._id),
              ] as const),
            );
        if (!active) return;
        setHabits(habits);
        setHistories(Object.fromEntries(historyEntries));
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
  }, [archived, reload]);

  const refresh = () => {
    setLoading(true);
    setError("");
    setReload((value) => value + 1);
  };

  return (
    <div className="space-y-5">
      {!compact ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Habits</h1>
            <p className="mt-1 text-sm text-muted-foreground">Keep promises small enough to keep.</p>
          </div>
          <div className="flex gap-2">
            <Button type="button" variant={!archived ? "default" : "outline"} size="sm" aria-pressed={!archived} onClick={() => {
              if (!archived) return;
              setLoading(true);
              setError("");
              setArchived(false);
            }}>Active</Button>
            <Button type="button" variant={archived ? "default" : "outline"} size="sm" aria-pressed={archived} onClick={() => {
              if (archived) return;
              setLoading(true);
              setError("");
              setArchived(true);
            }}>Archived</Button>
          </div>
        </div>
      ) : null}

      {!compact && !archived ? <HabitComposer onCreated={refresh} /> : null}
      {error ? <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p> : null}
      {loading ? (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border bg-card p-5 text-sm text-muted-foreground">
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          Loading habits…
        </div>
      ) : habits.length ? (
        <ul className="space-y-3">
          {habits.map((habit) => (
            <HabitCard
              key={habit._id}
              habit={habit}
              history={histories[habit._id]}
              today={today}
              archived={archived}
              compact={compact}
              onChanged={refresh}
            />
          ))}
        </ul>
      ) : (
        <div className="rounded-2xl border border-dashed bg-card/70 px-5 py-9 text-center">
          <span className="mx-auto flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Sprout aria-hidden="true" className="size-5" />
          </span>
          <h2 className="mt-3 font-semibold">{archived ? "No archived habits" : "A gentle start"}</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm leading-6 text-muted-foreground">
            {archived
              ? "Habits you archive will be kept here with their history."
              : compact
                ? "Add one habit to make it part of your day."
                : "Choose one repeatable action. You can have up to five active habits."}
          </p>
          {compact ? <Link className="mt-3 inline-block text-sm font-semibold text-primary underline-offset-4 hover:underline" href="/habits">Explore habits</Link> : null}
        </div>
      )}
    </div>
  );
}
