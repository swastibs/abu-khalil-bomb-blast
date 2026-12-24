import type { Metadata, Viewport } from "next";
import { PwaProvider } from "@/components/pwa/pwa-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AtomicTask",
    template: "%s · AtomicTask",
  },
  description: "Make room for what matters, one small task at a time.",
  applicationName: "AtomicTask",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "AtomicTask",
  },
};

export const viewport: Viewport = {
  themeColor: "#287b59",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-svh antialiased">
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}
