import { TaskWorkspace } from "@/components/product/task-workspace";

export default function TasksPage() {
  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Your next steps</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Tasks</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Keep the list clear, and focus on what matters now.</p>
      </header>
      <TaskWorkspace initialView="all" />
    </div>
  );
}
