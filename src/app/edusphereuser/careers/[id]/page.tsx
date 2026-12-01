import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Download, ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { Card, formatDate, input, Notice, PageTitle, Pill, btnDanger, btnGhost } from "@/components/portal/ui";
import { ActionForm, Submit } from "@/components/staff/ActionForm";
import { APPLICATION_STATUS, applicationStatus } from "@/lib/staff/careers";
import { getStaff } from "@/lib/staff/context";
import { deleteApplicationForGood, updateApplication } from "../actions";

export const metadata: Metadata = { title: "Job application" };

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const wa = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d.replace(/^0+/, "");
};

export default async function ApplicationPage({ params }: PageProps<"/edusphereuser/careers/[id]">) {
  const { id } = await params;
  const s = await getStaff(`/edusphereuser/careers/${id}`);
  if (!s.allowed) return null;
  if (!s.isAdmin)
    return (
      <div className="mx-auto max-w-xl">
        <Notice tone="warn" title="Admins only">Job applications are only visible to admins.</Notice>
      </div>
    );
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: a } = await s.supabase.from("job_applications").select("*").eq("id", id).maybeSingle();
  if (!a) notFound();
  const st = applicationStatus(a.status);
  return (
    <>
      <Link href="/edusphereuser/careers" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Job applications
      </Link>
      <PageTitle title={a.name} intro={`${a.vacancy_title} · applied ${formatDate(a.created_at, true)}`}>
        <Pill tone={st.tone}>{st.label}</Pill>
      </PageTitle>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid gap-6">
          <Card>
            <h2 className="font-bold text-deep">Contact</h2>
            <dl className="mt-3 grid gap-2 text-sm">
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-slate">Email</dt>
                <dd className="font-semibold text-deep">{a.email}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="w-28 shrink-0 text-slate">Mobile</dt>
                <dd className="font-semibold text-deep">{a.phone}</dd>
              </div>
              {a.location && (
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 text-slate">Lives in</dt>
                  <dd className="font-semibold text-deep">{a.location}</dd>
                </div>
              )}
              {a.experience && (
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 text-slate">Experience</dt>
                  <dd className="font-semibold text-deep">{a.experience}</dd>
                </div>
              )}
              {a.linkedin && /^https?:\/\//i.test(a.linkedin) && (
                <div className="flex gap-2">
                  <dt className="w-28 shrink-0 text-slate">LinkedIn</dt>
                  <dd>
                    <a href={a.linkedin} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-teal hover:text-navy">
                      Open profile
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </dd>
                </div>
              )}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`} className={btnGhost}>
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call
              </a>
              <a href={`https://wa.me/${wa(a.phone)}`} target="_blank" rel="noopener noreferrer" className={btnGhost}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WhatsApp
              </a>
              <a href={`mailto:${a.email}?subject=${encodeURIComponent(`Your application for ${a.vacancy_title}`)}`} className={btnGhost}>
                <Mail className="h-4 w-4" aria-hidden="true" />
                Email
              </a>
            </div>
          </Card>
          <Card>
            <h2 className="font-bold text-deep">CV</h2>
            <a href={`/edusphereuser/careers/${a.id}/cv`} className="mt-3 flex w-fit items-center gap-3 rounded-xl bg-mist/60 px-4 py-3 ring-1 ring-deep/8 hover:ring-teal">
              <Download className="h-5 w-5 text-teal" aria-hidden="true" />
              <span>
                <span className="block font-semibold text-deep">{a.cv_name}</span>
                <span className="text-xs text-slate">{kb(a.cv_size)} · the download link works for 5 minutes</span>
              </span>
            </a>
            {a.message && (
              <>
                <h2 className="mt-6 font-bold text-deep">Why they&apos;d like the role</h2>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">{a.message}</p>
              </>
            )}
          </Card>
        </div>
        <div className="grid gap-6">
          <Card>
            <h2 className="font-bold text-deep">Stage and notes</h2>
            <ActionForm action={updateApplication} className="mt-3 grid gap-3">
              <input type="hidden" name="id" value={a.id} />
              <label className="grid gap-1.5 text-sm font-semibold text-deep">
                Stage
                <select name="status" defaultValue={a.status} className={input}>
                  {APPLICATION_STATUS.map((x) => (
                    <option key={x.key} value={x.key}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1.5 text-sm font-semibold text-deep">
                Notes (only admins see them)
                <textarea name="notes" rows={5} defaultValue={a.notes ?? ""} maxLength={4000} className={`${input} resize-y`} />
              </label>
              <div>
                <Submit pending="Saving…">Save</Submit>
              </div>
            </ActionForm>
          </Card>
          <Card>
            <h2 className="font-bold text-deep">Delete</h2>
            <p className="mt-1 text-sm text-slate">Deletes the application and the CV for good, e.g. when the candidate asks, or once recruitment is over.</p>
            <ActionForm action={deleteApplicationForGood} className="mt-3 grid gap-3">
              <input type="hidden" name="id" value={a.id} />
              <label className="flex items-center gap-2 text-sm font-semibold text-deep">
                <input type="checkbox" name="confirm" className="h-4.5 w-4.5 accent-[#b42318]" />
                Yes, delete this application and its CV
              </label>
              <div>
                <Submit className={btnDanger} pending="Deleting…">
                  Delete for good
                </Submit>
              </div>
            </ActionForm>
          </Card>
        </div>
      </div>
    </>
  );
}
