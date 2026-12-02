"use client";

import { useActionState, useState, useTransition } from "react";
import { Loader2, ShieldCheck, Smartphone } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { confirmTwoStep, startTwoStep, verifyTwoStep, type SetupResult, type TwoStepState } from "@/app/(auth)/two-step/actions";
import { AuthCard } from "./AuthForms";
import { FormError, SubmitButton } from "./FormBits";
import { btnGhost, btnPrimary, hint, input, label } from "./ui";

function CodeField() {
  return (
    <div className={label}>
      <label htmlFor="two-step-code">6-digit code</label>
      <input
        id="two-step-code"
        name="code"
        className={`${input} text-center font-mono text-xl tracking-[0.4em]`}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        required
        autoFocus
        placeholder="123456"
      />
    </div>
  );
}

function SignOutLink() {
  return (
    <form action={signOut} className="mt-5 border-t border-slate/15 pt-4 text-center">
      <button type="submit" className="text-sm font-semibold text-slate underline-offset-4 hover:text-deep hover:underline">
        Sign out
      </button>
    </form>
  );
}

/** Signing in: the code from the app already set up. */
export function TwoStepVerify({ next }: { next: string }) {
  const [state, action] = useActionState<TwoStepState, FormData>(verifyTwoStep, null);
  return (
    <AuthCard title="Enter your sign-in code" intro="Open your authenticator app and enter the 6-digit code for Edusphere Overseas.">
      <form action={action} className="grid gap-4">
        <input type="hidden" name="next" value={next} />
        <CodeField />
        <FormError message={state?.error} />
        <SubmitButton className={`${btnPrimary} w-full`} pending="Checking…">
          Continue
        </SubmitButton>
        <p className={hint}>Lost your phone or changed apps? Ask an admin to reset two-step sign-in for your account.</p>
      </form>
      <SignOutLink />
    </AuthCard>
  );
}

/** First time: add Edusphere to an authenticator app, then confirm with its first code. */
export function TwoStepSetup({ next }: { next: string }) {
  const [setup, setSetup] = useState<SetupResult | null>(null);
  const [starting, start] = useTransition();
  const [state, action] = useActionState<TwoStepState, FormData>(confirmTwoStep, null);

  if (!setup?.factorId) {
    return (
      <AuthCard
        title="Protect your staff account"
        intro="Staff accounts can see student records, so each sign-in needs a second step: a 6-digit code from an authenticator app on your phone."
      >
        <ol className="grid gap-3 text-[0.95rem] leading-relaxed text-slate">
          <li className="flex gap-3">
            <Smartphone className="mt-0.5 h-5 w-5 shrink-0 text-teal" aria-hidden="true" />
            <span>
              Install an authenticator app if you don&apos;t have one: <strong className="text-deep">Google Authenticator</strong>,{" "}
              <strong className="text-deep">Microsoft Authenticator</strong> or similar.
            </span>
          </li>
          <li className="flex gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-teal" aria-hidden="true" />
            <span>Then press the button below and scan the code it shows.</span>
          </li>
        </ol>
        <FormError message={setup?.error} />
        <button
          type="button"
          className={`${btnPrimary} mt-6 w-full`}
          disabled={starting}
          aria-busy={starting}
          onClick={() => start(async () => setSetup(await startTwoStep()))}
        >
          {starting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Set up my authenticator app
        </button>
        <SignOutLink />
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Scan this code" intro="In your authenticator app, add an account and scan the code. Then type the 6-digit code it shows.">
      <div className="grid justify-items-center gap-3">
        {/* A data: image made by the sign-in service; it contains the secret, so it is never sent anywhere else */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={setup.qr} alt="QR code to add Edusphere Overseas to your authenticator app" width={192} height={192} className="h-48 w-48 rounded-xl bg-white p-2 ring-1 ring-slate/20" />
        <details className="w-full text-sm text-slate">
          <summary className="cursor-pointer font-semibold text-deep">Can&apos;t scan? Type this key instead</summary>
          <p className="mt-2 break-all rounded-lg bg-mist px-3 py-2 font-mono text-[0.85rem] text-deep select-all">{setup.secret}</p>
        </details>
      </div>
      <form action={action} className="mt-5 grid gap-4">
        <input type="hidden" name="factorId" value={setup.factorId} />
        <input type="hidden" name="next" value={next} />
        <CodeField />
        <FormError message={state?.error} />
        <SubmitButton className={`${btnPrimary} w-full`} pending="Checking…">
          Finish set-up
        </SubmitButton>
        <button type="button" className={`${btnGhost} w-full`} onClick={() => setSetup(null)}>
          Start again
        </button>
      </form>
      <SignOutLink />
    </AuthCard>
  );
}
