"use client";

import {
  BarChart3,
  Check,
  ListTodo,
  LogOut,
  Settings,
  Sparkles,
  Sprout,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { PwaInstallControl } from "@/components/pwa/pwa-provider";
import { Button } from "@/components/ui/button";
import {
  AuthApiError,
  getErrorMessage,
  getProfile,
  logout,
  type AuthUser,
} from "@/lib/auth-client";
import { applyThemePreference } from "@/lib/theme-preference";

const navigation = [
  { href: "/today", label: "Today", icon: Sparkles },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/habits", label: "Habits", icon: Sprout },
  { href: "/progress", label: "Progress", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

interface ProductUserContextValue {
  user: AuthUser;
  setUser: (user: AuthUser) => void;
}

const ProductUserContext = createContext<ProductUserContextValue | null>(null);

export const useProductUser = () => {
  const context = useContext(ProductUserContext);
  if (!context) {
    throw new Error("useProductUser must be used inside ProductShell.");
  }
  return context;
};

const isCurrentRoute = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

function ProductNavigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Workspace" className={mobile ? "grid grid-cols-5" : "space-y-1"}>
      {navigation.map(({ href, label, icon: Icon }) => {
        const active = isCurrentRoute(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={
              mobile
                ? `flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[0.68rem] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`
                : `flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`
            }
          >
            <Icon aria-hidden="true" className={mobile ? "size-5" : "size-[1.125rem]"} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function WorkspaceLoading() {
  return (
    <main className="grid min-h-svh place-items-center bg-background p-6">
      <div role="status" aria-live="polite" className="flex items-center gap-3 text-sm text-muted-foreground">
        <span className="size-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
        Loading your workspace…
      </div>
    </main>
  );
}

export function ProductShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    getProfile()
      .then((profile) => {
        if (!active) return;
        setUser(profile);
        applyThemePreference(profile.theme);
        if (!profile.name) router.replace("/onboarding");
      })
      .catch((requestError: unknown) => {
        if (!active) return;
        if (requestError instanceof AuthApiError && requestError.status === 401) {
          router.replace("/login");
          return;
        }
        setError(getErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retry, router]);

  const signOut = async () => {
    setError("");
    setSigningOut(true);
    try {
      await logout();
      router.replace("/login");
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setSigningOut(false);
    }
  };

  const retryProfile = useCallback(() => {
    setError("");
    setLoading(true);
    setRetry((value) => value + 1);
  }, []);

  if (loading) return <WorkspaceLoading />;
  if (error || !user) {
    return (
      <main className="grid min-h-svh place-items-center bg-background p-6">
        <section className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold">Your workspace is unavailable</h1>
          <p role="alert" className="mt-2 text-sm leading-6 text-muted-foreground">
            {error || "Your profile could not be loaded."}
          </p>
          <Button className="mt-5" onClick={retryProfile}>Try again</Button>
        </section>
      </main>
    );
  }

  return (
    <ProductUserContext.Provider value={{ user, setUser }}>
      <div className="min-h-svh bg-muted/35">
        <a
          href="#main-content"
          className="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:not-sr-only focus:rounded-md focus:bg-background focus:px-4 focus:py-3 focus:text-foreground focus:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Skip to content
        </a>
        <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r bg-background px-5 py-6 lg:flex">
          <Link
            href="/today"
            aria-label="AtomicTask workspace"
            className="mb-9 inline-flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Check aria-hidden="true" className="size-5 stroke-[3]" />
            </span>
            <span className="text-lg font-semibold tracking-tight">AtomicTask</span>
          </Link>
          <ProductNavigation />
          <div className="mt-4">
            <PwaInstallControl />
          </div>
          <div className="mt-auto border-t pt-4">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            {error ? <p role="alert" className="mt-2 text-xs text-destructive">{error}</p> : null}
            <Button
              type="button"
              variant="ghost"
              className="mt-3 w-full justify-start text-muted-foreground"
              onClick={signOut}
              disabled={signingOut}
            >
              <LogOut aria-hidden="true" />
              {signingOut ? "Signing out…" : "Sign out"}
            </Button>
          </div>
        </aside>

        <div className="lg:pl-64">
          <header className="sticky top-0 z-10 flex min-h-16 items-center justify-between border-b bg-background/95 px-4 backdrop-blur sm:px-7 lg:px-10">
            <Link
              href="/today"
              className="inline-flex items-center gap-2 font-semibold lg:hidden"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Check aria-hidden="true" className="size-4 stroke-[3]" />
              </span>
              AtomicTask
            </Link>
            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.email}</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {error ? <p role="alert" className="max-w-48 text-xs text-destructive">{error}</p> : null}
              <ThemeToggle />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="lg:hidden"
                aria-label={signingOut ? "Signing out" : "Sign out"}
                onClick={signOut}
                disabled={signingOut}
              >
                <LogOut aria-hidden="true" />
              </Button>
            </div>
          </header>
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl px-4 pb-28 pt-7 sm:px-7 sm:pt-9 lg:px-10 lg:pb-12"
          >
            {children}
          </main>
        </div>

        <div
          className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur lg:hidden"
          style={{ paddingBottom: "max(0.25rem, env(safe-area-inset-bottom))" }}
        >
          <ProductNavigation mobile />
        </div>
      </div>
    </ProductUserContext.Provider>
  );
}
