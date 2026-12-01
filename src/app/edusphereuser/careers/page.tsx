import type { Metadata } from "next";
import Link from "next/link";
import { Briefcase, FileText } from "lucide-react";
import { Empty, formatDate, Notice, PageTitle, Pill } from "@/components/portal/ui";
import { APPLICATION_STATUS, applicationStatus } from "@/lib/staff/careers";
import { getStaff } from "@/lib/staff/context";

export const metadata: Metadata = { title: "Careers" };

/** Job applications from the Careers page (admins only) */
export default async function CareersApplicationsPage({ searchParams }: PageProps<"/edusphereuser/careers">) {
  const s = await getStaff("/edusphereuser/careers");
  if (!s.allowed) return null;
  if (!s.isAdmin)
    return (
      <div className="mx-auto max-w-xl">
        <Notice tone="warn" title="Admins only">Job applications are only visible to admins.</Notice>
      </div>
    );
  const sp = await searchParams;
  const status = typeof sp.status === "string" && APPLICATION_STATUS.some((x) => x.key === sp.status) ? sp.status : "open";
  const vacancy = typeof sp.vacancy === "string" ? sp.vacancy.slice(0, 200) : "";
  let query = s.supabase.from("job_applications").select("id, vacancy_title, name, email, phone, location, experience, status, created_at").order("created_at", { ascending: false }).limit(300);
  if (status === "open") query = query.not("status", "in", "(hired,rejected)");
  else query = query.eq("status", status);
  if (vacancy) query = query.eq("vacancy_title", vacancy);
  const [{ data: apps }, { data: all }] = await Promise.all([query, s.supabase.from("job_applications").select("status, vacancy_title").limit(5000)]);
  const roles = [...new Set((all ?? []).map((a) => a.vacancy_title))].sort();
  const countOf = (k: string) => (all ?? []).filter((a) => (k === "open" ? a.status !== "hired" && a.status !== "rejected" : a.status === k)).length;
  const tabs = [{ key: "open", label: "Open" }, ...APPLICATION_STATUS.map((x) => ({ key: x.key as string, label: x.label }))];
  const href = (k: string, v = vacancy) => `/edusphereuser/careers?status=${k}${v ? `&vacancy=${encodeURIComponent(v)}` : ""}`;

  return (
    <>
      <PageTitle title="Job applications" intro="Applications from the Careers page, newest first. Only admins can see them. Vacancies are added and closed in the content panel.">
        <Link href="/eduspherepanel/vacancies" className="inline-flex items-center gap-2 rounded-full px-4.5 py-2.5 text-sm font-semibold text-deep ring-1 ring-slate/25 hover:bg-white">
          <Briefcase className="h-4 w-4" aria-hidden="true" />
          Manage vacancies
        </Link>
      </PageTitle>
      {sp.deleted && (
        <div className="mb-4">
          <Notice tone="ok">The application and its CV were deleted.</Notice>
        </div>
      )}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter by stage" className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <Link
              key={t.key}
              href={href(t.key)}
              aria-current={status === t.key ? "page" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${status === t.key ? "bg-deep text-white" : "bg-white text-slate ring-1 ring-deep/8 hover:text-deep"}`}
            >
              {t.label} <span className="opacity-70">{countOf(t.key)}</span>
            </Link>
          ))}
        </nav>
        {roles.length > 1 && (
          <form className="flex items-center gap-2">
            <input type="hidden" name="status" value={status} />
            <label className="text-sm font-semibold text-deep" htmlFor="vacancy">
              Role
            </label>
            <select id="vacancy" name="vacancy" defaultValue={vacancy} className="rounded-full border border-slate/25 bg-white px-3 py-2 text-sm">
              <option value="">All roles</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button className="rounded-full bg-deep px-4 py-2 text-sm font-semibold text-white">Show</button>
          </form>
        )}
      </div>
      {apps?.length ? (
        <ul className="divide-y divide-deep/6 overflow-hidden rounded-2xl bg-white ring-1 ring-deep/6">
          {apps.map((a) => {
            const st = applicationStatus(a.status);
            return (
              <li key={a.id}>
                <Link href={`/edusphereuser/careers/${a.id}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-mist/60">
                  <FileText className="h-5 w-5 shrink-0 text-teal" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-deep">{a.name}</span>
                    <span className="block truncate text-sm text-slate">
                      {[a.vacancy_title, a.location, a.experience, formatDate(a.created_at)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <Pill tone={st.tone}>{st.label}</Pill>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty icon={<Briefcase className="h-6 w-6" aria-hidden="true" />} title="No applications here">
          Applications sent from the Careers page appear here, and admins get an email for each one.
        </Empty>
      )}
    </>
  );
}
