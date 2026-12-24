import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { AuthPanel } from "@/components/auth/auth-panel";

interface LegalPageProps {
  title: string;
  description: string;
  children: ReactNode;
}

export function LegalPage({ title, description, children }: LegalPageProps) {
  return (
    <AuthPanel title={title} description={description}>
      <article className="space-y-5 text-sm leading-6 text-muted-foreground">
        {children}
        <Link
          href="/login"
          className="inline-flex items-center gap-2 font-semibold text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to sign in
        </Link>
      </article>
    </AuthPanel>
  );
}
