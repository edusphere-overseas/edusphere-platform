"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CheckCircle2, Loader2, Paperclip } from "lucide-react";
import { applyForJob, type ApplyState } from "@/app/(site)/careers/actions";
import { Turnstile } from "@/components/portal/FormBits";
import { btnPrimary, hint, input, label } from "@/components/portal/ui";

const err = "text-xs font-semibold text-[#b42318]";

/** The application form on a vacancy's page */
export function ApplyForm({ vacancy, title }: { vacancy: string; title: string }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(applyForJob, null);
  const [file, setFile] = useState<File | null>(null);
  const v = state?.values ?? {};
  const f = state?.fields ?? {};
  const invalid = (k: string) => (f[k] ? { "aria-invalid": true as const } : {});

  if (state?.ok)
    return (
      <div className="text-center" role="status">
        <CheckCircle2 className="mx-auto h-12 w-12 text-teal" aria-hidden="true" />
        <h2 className="mt-4 text-xl font-extrabold text-deep">Application sent</h2>
        <p className="mx-auto mt-2 max-w-sm leading-relaxed text-slate">Thank you for applying for {title}. We&apos;ll read your application and be in touch if your profile fits.</p>
        <Link href="/careers" className="mt-5 inline-flex font-semibold text-teal hover:text-navy">
          See other openings
        </Link>
      </div>
    );

  return (
    <form action={action} className="grid gap-4" noValidate>
      <h2 className="text-xl font-extrabold text-deep">Apply for this role</h2>
      <input type="hidden" name="vacancy" value={vacancy} />
      <label className={label}>
        Full name
        <input name="full_name" autoComplete="name" maxLength={120} defaultValue={v.full_name} className={input} {...invalid("full_name")} />
        {f.full_name && <span className={err}>{f.full_name}</span>}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Email
          <input name="email" type="email" autoComplete="email" maxLength={254} defaultValue={v.email} className={input} {...invalid("email")} />
          {f.email && <span className={err}>{f.email}</span>}
        </label>
        <label className={label}>
          Mobile number
          <input name="phone" type="tel" autoComplete="tel" inputMode="tel" maxLength={30} placeholder="+91 …" defaultValue={v.phone} className={input} {...invalid("phone")} />
          {f.phone && <span className={err}>{f.phone}</span>}
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Where you live (optional)
          <input name="location" maxLength={120} defaultValue={v.location} placeholder="e.g. Mangaluru" className={input} />
        </label>
        <label className={label}>
          Experience (optional)
          <input name="experience" maxLength={60} defaultValue={v.experience} placeholder="e.g. 2 years in admissions" className={input} />
        </label>
      </div>
      <label className={label}>
        LinkedIn profile (optional)
        <input name="linkedin" type="url" maxLength={300} defaultValue={v.linkedin} placeholder="https://www.linkedin.com/in/…" className={input} {...invalid("linkedin")} />
        {f.linkedin && <span className={err}>{f.linkedin}</span>}
      </label>
      <label className={label}>
        Why you&apos;d like this role (optional)
        <textarea name="message" rows={4} maxLength={3000} defaultValue={v.message} className={`${input} resize-y`} />
      </label>
      <div className="grid gap-1.5">
        <span className="text-sm font-semibold text-deep">Your CV</span>
        <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed border-slate/30 bg-mist/50 px-4 py-4 transition hover:border-teal">
          <Paperclip className="h-5 w-5 shrink-0 text-teal" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-deep">{file ? file.name : "Choose your CV"}</span>
            <span className={hint}>PDF or Word, up to 4 MB</span>
          </span>
          <input
            type="file"
            name="cv"
            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="sr-only"
            {...invalid("cv")}
          />
        </label>
        {file && file.size > 4 * 1024 * 1024 && <span className={err}>This file is over 4 MB. Please choose a smaller one.</span>}
        {f.cv && <span className={err}>{f.cv}</span>}
      </div>
      <input type="text" name="bot-field" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
      <label className="flex items-start gap-3 text-sm leading-relaxed text-slate">
        <input name="consent" type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-teal" {...invalid("consent")} />
        <span>
          I agree that Edusphere Overseas may use my details and CV to consider me for this role and contact me about it.{" "}
          <Link href="/privacy" target="_blank" className="font-semibold text-teal hover:text-navy">
            Privacy policy
          </Link>
        </span>
      </label>
      {f.consent && <span className={err}>{f.consent}</span>}
      <Turnstile resetKey={state} />
      {state?.error && (
        <p role="alert" className="rounded-xl bg-[#fdecec] px-4 py-3 text-sm font-semibold text-[#b42318]">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${btnPrimary} py-3.5 text-base`}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {pending ? "Sending…" : "Send my application"}
      </button>
    </form>
  );
}
