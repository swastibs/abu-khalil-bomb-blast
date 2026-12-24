"use client";

import { useSearchParams } from "next/navigation";
import {
  ResetPasswordForm,
  VerifyEmailForm,
} from "@/components/auth/account-forms";

export function VerifyEmailPageContent() {
  const searchParams = useSearchParams();
  return <VerifyEmailForm initialToken={searchParams.get("token") ?? ""} />;
}

export function ResetPasswordPageContent() {
  const searchParams = useSearchParams();
  return <ResetPasswordForm token={searchParams.get("token") ?? ""} />;
}
