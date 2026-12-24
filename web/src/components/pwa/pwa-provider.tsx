"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  installPrompt: InstallPromptEvent | null;
  registrationError: string;
  installApp: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: ReactNode }) {
  const [installPrompt, setInstallPrompt] =
    useState<InstallPromptEvent | null>(null);
  const [registrationError, setRegistrationError] = useState("");

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };

    const handleAppInstalled = () => setInstallPrompt(null);
    window.addEventListener(
      "beforeinstallprompt",
      handleInstallPrompt as EventListener,
    );
    window.addEventListener("appinstalled", handleAppInstalled);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        setRegistrationError(
          "Offline support could not start. Check your connection and reload.",
        );
      });
    }

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleInstallPrompt as EventListener,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const installApp = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } catch {
      setRegistrationError("The app installation prompt could not be opened.");
    }
  }, [installPrompt]);

  return (
    <PwaContext.Provider value={{ installPrompt, registrationError, installApp }}>
      {children}
    </PwaContext.Provider>
  );
}

export function PwaInstallControl() {
  const context = useContext(PwaContext);
  if (!context) {
    throw new Error("PwaInstallControl must be used inside PwaProvider.");
  }

  if (context.registrationError) {
    return (
      <p role="alert" className="text-xs leading-5 text-destructive">
        {context.registrationError}
      </p>
    );
  }

  if (!context.installPrompt) return null;

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      onClick={context.installApp}
    >
      Install AtomicTask
    </Button>
  );
}
