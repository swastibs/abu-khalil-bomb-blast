"use client";

import { ProgressDashboard } from "@/components/product/progress-dashboard";
import { useProductUser } from "@/components/product/product-shell";

export default function ProgressPage() {
  const { user } = useProductUser();
  return <ProgressDashboard timeZone={user.timezone} />;
}
