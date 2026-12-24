"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { exchangeOAuthSession } from "@/lib/auth-client";

export default function OAuthCallbackPage() {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    exchangeOAuthSession()
      .then(({ user }) =>
        router.replace(user.name ? "/today" : "/onboarding"),
      )
      .catch(() => router.replace("/oauth/error?reason=oauth_failed"));
  }, [router]);

  return (
    <AuthPanel
      title="Finishing sign in"
      description="We’re securely completing your sign-in. This should only take a moment."
    >
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-3 rounded-xl bg-muted/60 p-4 text-sm text-muted-foreground"
      >
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin text-primary" />
        Connecting your account…
      </div>
    </AuthPanel>
  );
}
