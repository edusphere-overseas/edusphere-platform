import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PortalUnavailable } from "@/components/portal/PortalUnavailable";
import { TwoStepSetup, TwoStepVerify } from "@/components/portal/TwoStepForms";
import { isStaffRole, passedTwoStep } from "@/lib/auth/two-step";
import { safeNext } from "@/lib/portal/urls";
import { portalConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Two-step sign-in" };

/** Staff confirm each sign-in with a 6-digit code from an authenticator app (set up on first visit). */
export default function TwoStepPage({ searchParams }: PageProps<"/two-step">) {
  if (!portalConfigured) return <PortalUnavailable />;
  return (
    <Suspense fallback={<div className="h-[26rem] rounded-3xl bg-white/90" />}>
      <TwoStep searchParams={searchParams} />
    </Suspense>
  );
}

async function TwoStep({ searchParams }: { searchParams: PageProps<"/two-step">["searchParams"] }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  const p = await searchParams;
  const rawNext = typeof p.next === "string" ? p.next : "";
  if (!uid) redirect(`/sign-in${rawNext ? `?next=${encodeURIComponent(safeNext(rawNext))}` : ""}`);

  const { data: me } = await supabase.from("profiles").select("role").eq("id", uid).maybeSingle();
  // Students and parents don't use this step
  if (!isStaffRole(me?.role)) redirect("/portal");
  const home = me?.role === "editor" ? "/eduspherepanel" : "/edusphereuser";
  const next = safeNext(rawNext, home);
  if (passedTwoStep(data?.claims)) redirect(next);

  const { data: factors } = await supabase.auth.mfa.listFactors();
  const ready = (factors?.all ?? []).some((f) => f.factor_type === "totp" && f.status === "verified");
  return ready ? <TwoStepVerify next={next} /> : <TwoStepSetup next={next} />;
}
