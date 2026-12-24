"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, LoaderCircle } from "lucide-react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { FormStatus } from "@/components/auth/form-status";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  getErrorMessage,
  registerAccount,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  verifyEmail,
} from "@/lib/auth-client";

function SubmitButton({
  pending,
  children,
}: {
  pending: boolean;
  children: string;
}) {
  return (
    <Button
      type="submit"
      disabled={pending}
      className="!h-12 w-full rounded-xl text-sm font-semibold shadow-sm"
    >
      {pending ? (
        <>
          <LoaderCircle aria-hidden="true" className="animate-spin" />
          Please wait…
        </>
      ) : (
        <>
          {children}
          <ArrowRight aria-hidden="true" />
        </>
      )}
    </Button>
  );
}

export function RegisterForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setPending(true);
    try {
      const response = await registerAccount({ name, email });
      setSubmitted(true);
      setNotice(response.message);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  const resend = async () => {
    setError("");
    setNotice("");
    setPending(true);
    try {
      const response = await resendVerification(email);
      setNotice(response.message);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthPanel
      title={submitted ? "Check your inbox" : "Create your account"}
      description={
        submitted
          ? "If this address can use AtomicTask, a verification link is on its way."
          : "Start with a name and email. You’ll set your password after verifying your address."
      }
      footer={
        <p>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <div className="space-y-5">
        <FormStatus error={error} notice={notice} />
        {submitted ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-primary/5 p-4 text-sm leading-6">
              <CheckCircle2
                aria-hidden="true"
                className="size-5 shrink-0 text-primary"
              />
              <span>Check spam or promotions if the message doesn’t arrive.</span>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={resend}
              disabled={pending}
              className="!h-11 w-full rounded-xl"
            >
              {pending ? "Sending…" : "Resend verification email"}
            </Button>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={submit}>
            <div className="space-y-2">
              <Label htmlFor="name">Your name</Label>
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
            <SubmitButton pending={pending}>Create account</SubmitButton>
          </form>
        )}
      </div>
    </AuthPanel>
  );
}

export function VerifyEmailForm({ initialToken }: { initialToken: string }) {
  const [token] = useState(initialToken);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!token) {
      setError("This verification link is missing its token. Request a new one.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords don’t match.");
      return;
    }

    setPending(true);
    try {
      await verifyEmail({ token, password });
      setNotice("Email verified. You can now sign in with your new password.");
      setPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthPanel
      title="Verify your email"
      description="Choose a password to finish setting up your account."
      footer={
        <p>
          Ready to sign in?{" "}
          <Link
            href="/login"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Go to sign in
          </Link>
        </p>
      }
    >
      <form className="space-y-5" onSubmit={submit}>
        <FormStatus error={error} notice={notice} />
        <div className="space-y-2">
          <Label htmlFor="password">Create a password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={12}
            maxLength={72}
            required
            disabled={Boolean(notice)}
            className="!h-12 rounded-xl bg-background px-3"
          />
          <p className="text-xs leading-5 text-muted-foreground">
            Use at least 12 characters. Passwords are limited to 72 UTF-8 bytes.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm password</Label>
          <Input
            id="confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={12}
            maxLength={72}
            required
            disabled={Boolean(notice)}
            className="!h-12 rounded-xl bg-background px-3"
          />
        </div>
        {!notice ? <SubmitButton pending={pending}>Verify email</SubmitButton> : null}
      </form>
    </AuthPanel>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    setPending(true);
    try {
      const response = await requestPasswordReset(email);
      setNotice(response.message);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthPanel
      title="Reset your password"
      description="Enter the email address on your account. We’ll send a reset link if it’s eligible."
      footer={
        <p>
          Remembered it?{" "}
          <Link
            href="/login"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </p>
      }
    >
      <form className="space-y-5" onSubmit={submit}>
        <FormStatus error={error} notice={notice} />
        <div className="space-y-2">
          <Label htmlFor="email">Email address</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={255}
            className="!h-12 rounded-xl bg-background px-3"
          />
        </div>
        <SubmitButton pending={pending}>Send reset link</SubmitButton>
      </form>
    </AuthPanel>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    if (!token) {
      setError("This reset link is missing its token. Request a new one.");
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords don’t match.");
      return;
    }

    setPending(true);
    try {
      const response = await resetPassword({ token, password });
      setNotice(response.message);
      setPassword("");
      setConfirmPassword("");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthPanel
      title="Choose a new password"
      description="Use a strong password you haven’t used on AtomicTask before."
      footer={
        <p>
          <Link
            href="/login"
            className="font-semibold text-primary underline-offset-4 hover:underline"
          >
            Back to sign in
          </Link>
        </p>
      }
    >
      <form className="space-y-5" onSubmit={submit}>
        <FormStatus error={error} notice={notice} />
        <div className="space-y-2">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            minLength={12}
            maxLength={72}
            required
            disabled={Boolean(notice)}
            className="!h-12 rounded-xl bg-background px-3"
          />
          <p className="text-xs leading-5 text-muted-foreground">
            At least 12 characters and no more than 72 UTF-8 bytes.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm new password</Label>
          <Input
            id="confirm-password"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            minLength={12}
            maxLength={72}
            required
            disabled={Boolean(notice)}
            className="!h-12 rounded-xl bg-background px-3"
          />
        </div>
        {!notice ? <SubmitButton pending={pending}>Update password</SubmitButton> : null}
        {notice ? (
          <Button
            type="button"
            className="!h-12 w-full rounded-xl"
            onClick={() => router.push("/login")}
          >
            Sign in with your new password
          </Button>
        ) : null}
      </form>
    </AuthPanel>
  );
}
