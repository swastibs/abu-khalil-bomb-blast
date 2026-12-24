"use client";

import { AlertTriangle, Download, LoaderCircle, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { PwaInstallControl } from "@/components/pwa/pwa-provider";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProductUser } from "@/components/product/product-shell";
import {
  clearSession,
  getErrorMessage,
  type AuthUser,
} from "@/lib/auth-client";
import { applyThemePreference, type ThemePreference } from "@/lib/theme-preference";
import {
  deleteUserAccount,
  downloadUserExport,
  updateUserProfile,
} from "@/lib/product-client";

const commonTimeZones = [
  "UTC",
  "America/Los_Angeles",
  "America/New_York",
  "America/Toronto",
  "Europe/London",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Pacific/Auckland",
];

export function SettingsPanel() {
  const router = useRouter();
  const { user, setUser } = useProductUser();
  const [name, setName] = useState(user.name ?? "");
  const [timezone, setTimezone] = useState(user.timezone);
  const [theme, setTheme] = useState<ThemePreference>(user.theme);
  const [pending, setPending] = useState(false);
  const [exporting, setExporting] = useState<"json" | "csv" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError("");
    setNotice("");
    try {
      const { user: updatedUser } = await updateUserProfile({
        name: name.trim(),
        timezone: timezone.trim(),
        theme,
      });
      setUser(updatedUser);
      applyThemePreference(updatedUser.theme);
      setNotice("Your settings have been saved.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  const downloadExport = async (format: "json" | "csv") => {
    setExporting(format);
    setError("");
    setNotice("");
    try {
      const response = await downloadUserExport(format);
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = `atomictask-export.${format}`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`${format.toUpperCase()} export downloaded.`);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setExporting(null);
    }
  };

  const deleteAccount = async () => {
    setDeleting(true);
    setError("");
    try {
      await deleteUserAccount();
      clearSession();
      applyThemePreference("system");
      router.replace("/login");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Your preferences</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Settings</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Keep your profile and account choices up to date.</p>
      </header>

      {error ? <p role="alert" className="rounded-xl bg-destructive/5 px-4 py-3 text-sm text-destructive">{error}</p> : null}
      {notice ? <p role="status" aria-live="polite" className="rounded-xl bg-primary/5 px-4 py-3 text-sm text-primary">{notice}</p> : null}

      <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6" aria-labelledby="profile-settings-title">
        <div className="mb-5">
          <h2 id="profile-settings-title" className="font-semibold">Profile and appearance</h2>
          <p className="mt-1 text-sm text-muted-foreground">{user.email}</p>
        </div>
        <form onSubmit={save} className="max-w-2xl space-y-5">
          <div className="space-y-2">
            <Label htmlFor="settings-name">Name</Label>
            <Input
              id="settings-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoComplete="name"
              maxLength={100}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-timezone">Time zone</Label>
            <Input
              id="settings-timezone"
              list="common-time-zones"
              value={timezone}
              onChange={(event) => setTimezone(event.target.value)}
              autoComplete="off"
              maxLength={100}
              required
            />
            <datalist id="common-time-zones">
              {commonTimeZones.map((zone) => <option key={zone} value={zone} />)}
            </datalist>
            <p className="text-xs leading-5 text-muted-foreground">
              Enter an IANA time zone such as America/New_York. Your local day controls habit schedules and progress.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-theme">Appearance</Label>
            <select
              id="settings-theme"
              value={theme}
              onChange={(event) => setTheme(event.target.value as AuthUser["theme"])}
              className="flex h-11 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:max-w-sm"
            >
              <option value="system">Use device setting</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <Button type="submit" disabled={pending || !name.trim() || !timezone.trim()}>
            {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Save aria-hidden="true" />}
            Save settings
          </Button>
        </form>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6" aria-labelledby="export-title">
        <div className="mb-4">
          <h2 id="export-title" className="font-semibold">Export your data</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">Download your profile, tasks, habits, and check-in history.</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={() => downloadExport("json")} disabled={exporting !== null}>
            {exporting === "json" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
            Export JSON
          </Button>
          <Button type="button" variant="outline" onClick={() => downloadExport("csv")} disabled={exporting !== null}>
            {exporting === "csv" ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Download aria-hidden="true" />}
            Export CSV
          </Button>
        </div>
      </section>

      <section className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm sm:p-6" aria-labelledby="install-title">
        <h2 id="install-title" className="font-semibold">Install AtomicTask</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Add the app to your device for a full-screen shortcut. Your tasks and habits still require an internet connection and are never saved for offline use.
        </p>
        <div className="mt-4 max-w-sm">
          <PwaInstallControl />
        </div>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          On iPhone or iPad, use Share, then Add to Home Screen.
        </p>
      </section>

      <section className="rounded-2xl border border-destructive/25 bg-card p-5 shadow-sm sm:p-6" aria-labelledby="delete-account-title">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
            <AlertTriangle aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 id="delete-account-title" className="font-semibold">Delete account and data</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              This permanently removes your account, tasks, habits, check-ins, and active sessions. This cannot be undone.
            </p>
          </div>
        </div>
        <div className="mt-5 max-w-md space-y-3">
          <Label htmlFor="delete-confirmation">Type DELETE to confirm</Label>
          <Input
            id="delete-confirmation"
            value={deleteConfirmation}
            onChange={(event) => setDeleteConfirmation(event.target.value)}
            autoComplete="off"
          />
          <Button
            type="button"
            variant="destructive"
            onClick={deleteAccount}
            disabled={deleteConfirmation !== "DELETE" || deleting}
          >
            {deleting ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : <Trash2 aria-hidden="true" />}
            Permanently delete my account
          </Button>
        </div>
      </section>
    </div>
  );
}
