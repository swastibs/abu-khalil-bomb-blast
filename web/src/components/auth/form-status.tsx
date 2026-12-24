import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert";

export function FormStatus({
  error,
  notice,
}: {
  error?: string;
  notice?: string;
}) {
  if (!error && !notice) return null;

  return (
    <Alert
      role={error ? "alert" : "status"}
      aria-live={error ? "assertive" : "polite"}
      className={
        error
          ? "border-destructive/35 bg-destructive/5"
          : "border-primary/25 bg-primary/5"
      }
    >
      <AlertDescription className={error ? "text-destructive" : "text-foreground"}>
        {error ?? notice}
      </AlertDescription>
    </Alert>
  );
}
