"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { FormStatus } from "@/components/auth/form-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getErrorMessage,
  getOAuthStartUrl,
  login,
} from "@/lib/auth-client";

const googleEnabled =
  process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === "true";
const githubEnabled =
  process.env.NEXT_PUBLIC_GITHUB_OAUTH_ENABLED === "true";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const session = await login({ email, password });
      router.replace(session.user.name ? "/today" : "/onboarding");
      router.refresh();
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthPanel
      title="Welcome back"
      description="Sign in to pick up where you left off."
      footer={
        <p>
          New to AtomicTask?{" "}
          <Link
            href="/register"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <form className="space-y-5" onSubmit={submit}>
        <FormStatus error={error} />
        <div className="space-y-2">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={255}
            className="!h-12 rounded-xl bg-background px-3"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="password">Password</Label>
            <Link
              href="/forgot-password"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            className="!h-12 rounded-xl bg-background px-3"
          />
        </div>
        <Button
          type="submit"
          disabled={pending}
          className="!h-12 w-full rounded-xl text-sm font-semibold shadow-sm"
        >
          {pending ? (
            <>
              <LoaderCircle aria-hidden="true" className="animate-spin" />
              Signing in…
            </>
          ) : (
            <>
              Sign in
              <ArrowRight aria-hidden="true" />
            </>
          )}
        </Button>
      </form>

      {googleEnabled || githubEnabled ? (
        <div className="mt-6 space-y-4">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            or continue with
            <span className="h-px flex-1 bg-border" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {googleEnabled ? (
              <Button
                type="button"
                variant="outline"
                className="!h-11 rounded-xl"
                onClick={() =>
                  window.location.assign(getOAuthStartUrl("google"))
                }
              >
                <span aria-hidden="true" className="font-bold text-base">
                  G
                </span>
                Google
              </Button>
            ) : null}
            {githubEnabled ? (
              <Button
                type="button"
                variant="outline"
                className="!h-11 rounded-xl"
                onClick={() =>
                  window.location.assign(getOAuthStartUrl("github"))
                }
              >
                <span aria-hidden="true" className="font-bold text-base">
                  GH
                </span>
                GitHub
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}
    </AuthPanel>
  );
}
