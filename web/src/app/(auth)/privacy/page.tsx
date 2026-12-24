import { LegalPage } from "@/components/auth/legal-page";

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      description="A plain-language MVP notice about the information AtomicTask handles."
    >
      <p className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
        This is a product draft, not a final legal policy. Review and update it
        before a public launch.
      </p>
      <section className="space-y-2">
        <h2 className="font-semibold text-foreground">Information in your account</h2>
        <p>
          AtomicTask stores the email address and profile settings you provide,
          plus the tasks, habits, schedules, and check-ins you create. Your
          timezone is used to calculate local habit days and progress.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-foreground">Sessions and security</h2>
        <p>
          The browser keeps an access token in memory and does not persist it to
          local storage. Session renewal uses an HTTP-only cookie; a separate
          HTTP-only CSRF cookie protects state-changing requests.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-foreground">Your data</h2>
        <p>
          The API supports JSON and CSV data exports and account deletion. The
          account settings interface for these actions will be part of the
          product screens milestone.
        </p>
      </section>
      <p>
        This MVP does not add advertising or third-party analytics to its
        authentication pages. Update this notice when service providers,
        retention practices, and support contact details are finalized.
      </p>
    </LegalPage>
  );
}
