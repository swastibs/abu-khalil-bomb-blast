import { Suspense } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";
import { ResetPasswordPageContent } from "@/components/auth/token-form-pages";

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <AuthPanel
          title="Choose a new password"
          description="Preparing your secure password reset link…"
        >
          <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
            Loading…
          </p>
        </AuthPanel>
      }
    >
      <ResetPasswordPageContent />
    </Suspense>
  );
}
