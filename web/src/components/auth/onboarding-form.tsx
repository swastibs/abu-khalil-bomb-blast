"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, LoaderCircle, LogOut } from "lucide-react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { FormStatus } from "@/components/auth/form-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AuthApiError,
  getErrorMessage,
  getProfile,
  logout,
  updateProfile,
} from "@/lib/auth-client";
import {
  applyThemePreference,
  type ThemePreference,
} from "@/lib/theme-preference";

const timezoneOptions = [
  "UTC",
  "America/Los_Angeles",
  "America/New_York",
  "Europe/London",
  "Asia/Dubai",
  "Asia/Kolkata",
  "Pacific/Auckland",
];

export function OnboardingForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("UTC");
  const [theme, setTheme] = useState<ThemePreference>("system");
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [pending, setPending] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    getProfile()
      .then((user) => {
        if (!active) return;
        setName(user.name ?? "");
        setTimezone(user.timezone);
        setTheme(user.theme);
        applyThemePreference(user.theme);
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        if (
          requestError instanceof AuthApiError &&
          requestError.status === 401
        ) {
          router.replace("/login");
          return;
        }
        setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setPending(true);
    try {
      await updateProfile({ name, timezone, theme });
      applyThemePreference(theme);
      setComplete(true);
      setNotice("Your profile is ready. Your task workspace is waiting.");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  const signOut = async () => {
    setError("");
    setSigningOut(true);
    try {
      await logout();
      router.replace("/login");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <AuthPanel
      eyebrow="One last step"
      title={complete ? "You’re all set" : "Make it yours"}
      description={
        complete
          ? "Your sign-in and preferences are ready."
          : "Choose the name, local time, and theme that feel right for you."
      }
    >
      <div className="space-y-5">
        <FormStatus error={error} notice={notice} />
        {loadingProfile ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground"
          >
            <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-primary" />
            Loading your profile…
          </div>
        ) : complete ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl bg-primary/5 p-4 text-sm leading-6">
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-primary"
              />
              <p>Your profile and session are set up. Start with one small step.</p>
            </div>
            <Button
              type="button"
              onClick={() => router.replace("/today")}
              className="!h-11 w-full rounded-xl"
            >
              Open your workspace
              <ArrowRight aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={signOut}
              disabled={signingOut}
              className="!h-11 w-full rounded-xl"
            >
              {signingOut ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" />
              ) : (
                <LogOut aria-hidden="true" />
              )}
              Sign out
            </Button>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                maxLength={100}
                className="!h-12 rounded-xl bg-background px-3"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="timezone">Time zone</Label>
              <select
                id="timezone"
                name="timezone"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
                className="flex h-12 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {timezoneOptions.map((option) => (
                  <option key={option} value={option}>
                    {option.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              <p className="text-xs leading-5 text-muted-foreground">
                Habit schedules and daily progress use this local time zone.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="theme">Appearance</Label>
              <select
                id="theme"
                name="theme"
                value={theme}
                onChange={(event) =>
                  setTheme(event.target.value as ThemePreference)
                }
                className="flex h-12 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="system">Use device setting</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </div>
            <Button
              type="submit"
              disabled={pending}
              className="!h-12 w-full rounded-xl text-sm font-semibold shadow-sm"
            >
              {pending ? (
                <>
                  <LoaderCircle aria-hidden="true" className="animate-spin" />
                  Saving…
                </>
              ) : (
                "Save and continue"
              )}
            </Button>
          </form>
        )}
      </div>
    </AuthPanel>
  );
}
