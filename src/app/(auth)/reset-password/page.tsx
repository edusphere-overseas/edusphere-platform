import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { NewPasswordForm } from "@/components/portal/AuthForms";
import { PortalUnavailable } from "@/components/portal/PortalUnavailable";
import { isStaffRole, passedTwoStep, twoStepPath } from "@/lib/auth/two-step";
import { portalConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  if (!portalConfigured) return <PortalUnavailable />;
  return (
    <Suspense fallback={<div className="h-[22rem] rounded-3xl bg-white/90" />}>
      <ResetPassword searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPassword({ searchParams }: { searchParams: PageProps<"/reset-password">["searchParams"] }) {
  const p = await searchParams;
  const welcome = p.welcome === "apply" ? "apply" : p.welcome === "1" ? "invite" : undefined;
  // Staff with an authenticator app confirm a code first: the sign-in service only changes
  // their password after the second step.
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (uid && !passedTwoStep(data?.claims)) {
    const { data: me } = await supabase.from("profiles").select("role").eq("id", uid).maybeSingle();
    if (isStaffRole(me?.role)) {
      const { data: factors } = await supabase.auth.mfa.listFactors();
      if ((factors?.all ?? []).some((f) => f.status === "verified")) redirect(twoStepPath("/reset-password"));
    }
  }
  return <NewPasswordForm welcome={welcome} />;
}
