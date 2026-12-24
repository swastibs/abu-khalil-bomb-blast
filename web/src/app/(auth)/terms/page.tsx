import { LegalPage } from "@/components/auth/legal-page";

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      description="A short MVP use notice for AtomicTask."
    >
      <p className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
        This is a product draft, not a final legal agreement. Review it before a
        public launch.
      </p>
      <section className="space-y-2">
        <h2 className="font-semibold text-foreground">Use of the service</h2>
        <p>
          AtomicTask is an early task and habit tracker. Keep your sign-in
          credentials private and use the service only with information you are
          authorized to store.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-foreground">Availability and data</h2>
        <p>
          The MVP is provided while it is being developed and may change. Export
          important information before deleting an account; deletion removes
          associated tasks, habits, check-ins, and sessions.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="font-semibold text-foreground">Plans</h2>
        <p>
          Billing is not enabled. The current MVP applies a limit of five active
          habits per account.
        </p>
      </section>
    </LegalPage>
  );
}
