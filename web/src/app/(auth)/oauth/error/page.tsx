"use client";

import { AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import { AuthPanel } from "@/components/auth/auth-panel";
import { Button } from "@/components/ui/button";

export default function OAuthErrorPage() {
  const router = useRouter();
  return (
    <AuthPanel
      title="Sign-in didn’t finish"
      description="We couldn’t complete that sign-in. No provider details or credentials are shown here."
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-4 text-sm leading-6">
          <AlertTriangle
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 text-destructive"
          />
          <p>Try again, or use your email and password instead.</p>
        </div>
        <Button
          type="button"
          className="!h-12 w-full rounded-xl"
          onClick={() => router.push("/login")}
        >
          Return to sign in
        </Button>
      </div>
    </AuthPanel>
  );
}
