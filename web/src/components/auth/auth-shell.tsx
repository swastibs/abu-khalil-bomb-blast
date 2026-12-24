import Link from "next/link";
import { Check, CheckCircle2, Circle, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-svh flex-col overflow-hidden bg-background">
      <a
        href="#main-content"
        className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:not-sr-only focus:rounded-md focus:bg-background focus:px-4 focus:py-3 focus:text-foreground focus:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Skip to content
      </a>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-36 top-20 size-96 rounded-full bg-primary/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-36 bottom-0 size-96 rounded-full bg-amber-300/10 blur-3xl"
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8 sm:py-7">
        <Link
          href="/login"
          className="inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="AtomicTask home"
        >
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Check aria-hidden="true" className="size-5 stroke-[3]" />
          </span>
          <span className="text-lg font-semibold tracking-tight">AtomicTask</span>
        </Link>
        <ThemeToggle />
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-10 px-5 pb-10 pt-4 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.85fr)] lg:gap-16 lg:pb-14"
      >
        <section className="hidden max-w-xl lg:block">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1.5 text-sm font-medium text-primary">
            <Sparkles aria-hidden="true" className="size-4" />
            A calmer way to get things done
          </div>
          <h1 className="max-w-lg text-5xl font-semibold leading-[1.1] tracking-[-0.045em] xl:text-6xl">
            Small steps.
            <br />
            <span className="text-primary">Real momentum.</span>
          </h1>
          <p className="mt-6 max-w-md text-lg leading-8 text-muted-foreground">
            Turn the noise into one clear next step, then make the habits that
            help it stick.
          </p>

          <div
            aria-hidden="true"
            className="mt-10 max-w-md rounded-2xl border border-border/70 bg-card/85 p-5 shadow-lg shadow-primary/5"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  A little progress
                </p>
                <p className="mt-1 text-lg font-semibold">Today, at your pace</p>
              </div>
              <span className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                <CheckCircle2 className="size-5" />
              </span>
            </div>
            <div className="mt-5 space-y-3">
              <div className="flex items-center gap-3 rounded-xl bg-muted/70 px-3 py-3">
                <CheckCircle2 className="size-5 text-primary" />
                <span className="text-sm line-through decoration-muted-foreground/60">
                  Clear one small thing
                </span>
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-border/70 px-3 py-3">
                <Circle className="size-5 text-muted-foreground/60" />
                <span className="text-sm">Choose your next step</span>
              </div>
            </div>
            <div className="mt-5 flex items-center gap-2 text-xs text-muted-foreground">
              <span className="size-2 rounded-full bg-primary" />
              Progress is built one day at a time
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[470px]">{children}</section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-5 pb-5 text-xs text-muted-foreground sm:px-8 sm:pb-7">
        <span>AtomicTask · One day at a time</span>
        <nav aria-label="Legal">
          <ul className="flex items-center gap-5">
            <li>
              <Link className="rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/privacy">
                Privacy
              </Link>
            </li>
            <li>
              <Link className="rounded-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/terms">
                Terms
              </Link>
            </li>
          </ul>
        </nav>
      </footer>
    </div>
  );
}
