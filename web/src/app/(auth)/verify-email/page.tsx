import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { VerifyEmailPageContent } from "@/components/auth/token-form-pages";

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <AuthPanel
          title="Verify your email"
          description="Preparing your secure verification link…"
        >
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
            Loading…
          </p>
        </AuthPanel>
      }
    >
      <VerifyEmailPageContent />
    </Suspense>
  );
}
