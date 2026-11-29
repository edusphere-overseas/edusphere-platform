"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Loader2, MailCheck } from "lucide-react";
import { requestFromWebsite, type RequestState } from "@/app/(site)/request/actions";
import { FormError, Turnstile } from "@/components/portal/FormBits";
import { ServiceFields } from "@/components/portal/ServiceForm";
import { btnPrimary, hint, input, label } from "@/components/portal/ui";
import { consentText } from "@/lib/portal/consent";
import { serviceByKey, type PortalServiceSetting, type ServiceKey } from "@/lib/portal/services";

/** The website's request form for one student service: the service's questions, then the student's details. */
export function ServiceRequestForm({ service, setting, initial = {} }: { service: ServiceKey; setting: PortalServiceSetting; initial?: Record<string, string> }) {
  const def = serviceByKey(service)!;
  const [state, action, pending] = useActionState<RequestState, FormData>(requestFromWebsite, null);
  const today = new Date().toISOString().slice(0, 10);

  if (state?.done) return <RequestDone email={state.done.email} service={state.done.service} inPortal={state.done.inPortal} />;

  const values = state?.values ?? initial;
  const err = (f: string) => (state?.fieldErrors?.[f] ? { "aria-invalid": true as const } : {});
  const errorText = (f: string) =>
    state?.fieldErrors?.[f] && f !== "consent" ? <span className="text-xs font-semibold text-[#b42318]">{state.fieldErrors[f]}</span> : null;

  return (
    <form action={action} noValidate className="grid gap-6">
      <input type="hidden" name="service" value={service} />
      <fieldset className="grid gap-4">
        <legend className="mb-4 text-xl font-extrabold text-deep">About your request</legend>
        {/* remount after each try, so drop-downs show what was chosen (a form action resets the form) */}
        <ServiceFields key={JSON.stringify(values)} def={def} values={values} errors={state?.fieldErrors} />
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-4 text-xl font-extrabold text-deep">Your details</legend>
        <label className={label}>
          Full name
          <input name="full_name" maxLength={120} autoComplete="name" defaultValue={values.full_name ?? ""} {...err("full_name")} className={input} />
          {errorText("full_name")}
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Mobile number
            <input name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={30} placeholder="+91 …" defaultValue={values.phone ?? ""} {...err("phone")} className={input} />
            {errorText("phone")}
          </label>
          <label className={label}>
            Date of birth
            <input name="date_of_birth" type="date" max={today} defaultValue={values.date_of_birth ?? ""} {...err("date_of_birth")} className={input} />
            {errorText("date_of_birth")}
          </label>
        </div>
        <label className={label}>
          Email
          <input name="email" type="email" autoComplete="email" maxLength={254} defaultValue={values.email ?? ""} {...err("email")} className={input} />
          <span className={hint}>We create your student portal account with this email, so you can follow your request.</span>
          {errorText("email")}
        </label>
        <input type="text" name="bot-field" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

        {(setting.price || setting.includes.length > 0) && (
          <div className="rounded-2xl bg-mist p-4 text-sm">
            {setting.price && (
              <p className="font-bold text-deep">
                Price: <span className="text-lg">{setting.price}</span>
              </p>
            )}
            {setting.includes.length > 0 && (
              <ul className="mt-2 list-disc pl-5 text-slate">
                {setting.includes.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            )}
            {setting.price && (
              <label className="mt-3 flex items-start gap-3 text-slate">
                <input name="accept_price" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-teal" />
                <span>I&apos;ve seen the price and want to go ahead. Our team confirms payment with you directly; there&apos;s nothing to pay online.</span>
              </label>
            )}
          </div>
        )}

        <label className="flex items-start gap-3 text-sm leading-relaxed text-slate">
          <input name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-teal" {...err("consent")} />
          <span>{consentText.student}</span>
        </label>
        <p className="-mt-2 pl-8 text-xs text-slate">
          How we use your data:{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-teal hover:text-navy">
            Privacy policy
          </Link>
        </p>
        <Turnstile resetKey={state} />
      </fieldset>

      <div className="grid gap-4">
        <FormError message={state?.error} />
        <button type="submit" disabled={pending} aria-busy={pending} className={`${btnPrimary} py-3.5 text-base`}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {pending ? "Sending…" : "Send my request"}
        </button>
        <p className="text-center text-xs leading-relaxed text-slate">
          Sending this creates your Edusphere student portal account, so you can follow your request and message your counsellor.
        </p>
      </div>
      <p className="border-t border-deep/8 pt-5 text-center text-sm text-slate">
        Already have an account?{" "}
        <Link href={`/sign-in?next=${encodeURIComponent(`/portal/services/new/${service}`)}`} className="font-semibold text-teal hover:text-navy">
          Sign in and request it from your portal
        </Link>
      </p>
    </form>
  );
}

function RequestDone({ email, service, inPortal }: { email: string; service: string; inPortal: boolean }) {
  return (
    <div className="text-center" role="status">
      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-teal/12 text-teal">
        <MailCheck className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-xl font-extrabold text-deep">Request received</h2>
      <p className="mx-auto mt-3 max-w-md leading-relaxed text-slate">
        Thanks! A counsellor will be in touch about <strong className="text-deep">{service.toLowerCase()}</strong>, usually within one working day.
      </p>
      <p className="mx-auto mt-3 max-w-md leading-relaxed text-slate">
        We&apos;ve also sent a link to <strong className="text-deep">{email}</strong>. Open it to verify your email and choose a password for your student portal
        {inPortal ? ", where you can follow your request step by step." : "."}
      </p>
      <p className="mt-3 text-sm text-slate">Nothing after a few minutes? Check your spam folder.</p>
      <p className="mt-6 text-sm text-slate">
        Already have an account?{" "}
        <Link href="/sign-in?next=/portal/services" className="font-semibold text-teal hover:text-navy">
          Sign in to see your requests
        </Link>
      </p>
    </div>
  );
}
