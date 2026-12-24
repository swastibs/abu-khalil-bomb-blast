import type { ReactNode } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface AuthPanelProps {
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthPanel({
  eyebrow = "Your space to focus",
  title,
  description,
  children,
  footer,
}: AuthPanelProps) {
  return (
    <Card className="w-full border-border/70 bg-card/95 shadow-[0_24px_70px_-36px_rgba(27,65,48,0.35)] backdrop-blur">
      <CardHeader className="space-y-3 px-6 pb-2 pt-7 sm:px-8 sm:pt-8">
        <p className="text-xs font-semibold uppercase tracking-[0.17em] text-primary">
          {eyebrow}
        </p>
        <CardTitle className="text-2xl font-semibold tracking-tight sm:text-[1.8rem]">
          <h1>{title}</h1>
        </CardTitle>
        <CardDescription className="max-w-sm text-sm leading-6 text-muted-foreground">
          {description}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-6 pb-6 pt-5 sm:px-8 sm:pb-7">
        {children}
      </CardContent>
      {footer ? (
        <CardFooter className="justify-center border-t border-border/70 bg-muted/35 px-6 py-4 text-sm text-muted-foreground sm:px-8">
          {footer}
        </CardFooter>
      ) : null}
    </Card>
  );
}
