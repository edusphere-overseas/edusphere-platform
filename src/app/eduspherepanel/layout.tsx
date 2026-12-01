import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronDown, ClipboardList, ExternalLink, LogOut } from "lucide-react";
import { signOut } from "@/app/(auth)/actions";
import { Logo } from "@/components/brand/Logo";
import { PanelNav } from "@/components/panel/PanelNav";
import { PortalUnavailable } from "@/components/portal/PortalUnavailable";
import { Notice } from "@/components/portal/ui";
import { getEditor } from "@/lib/cms/editor";
import { ROLE_LABEL } from "@/lib/staff/context";
import { portalConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: { default: "Content panel", template: "%s | Edusphere content panel" },
  robots: { index: false, follow: false },
};

/** The content panel: everything on the website, edited by admins and content editors. */
export default function PanelLayout({ children }: LayoutProps<"/eduspherepanel">) {
  if (!portalConfigured) {
    return (
      <div className="grid min-h-dvh grid-cols-1 place-items-center bg-deep px-4 [color-scheme:light]">
        <div className="w-full max-w-md">
          <PortalUnavailable />
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-dvh bg-mist text-ink [color-scheme:light]">
      <Suspense fallback={<Loading />}>
        <Frame>{children}</Frame>
      </Suspense>
    </div>
  );
}

function Bar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 bg-deep/95 pt-[env(safe-area-inset-top)] text-white backdrop-blur">
      <div className="mx-auto flex h-16 max-w-[90rem] items-center gap-4 px-4 sm:px-6">
        <Link href="/eduspherepanel" aria-label="Content panel home" className="flex shrink-0 items-center gap-3">
          <Logo showTagline={false} />
          <span className="hidden rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/75 sm:inline">Content panel</span>
        </Link>
        {children}
      </div>
    </header>
  );
}

function Loading() {
  return (
    <>
      <Bar />
      <div className="mx-auto max-w-[90rem] animate-pulse px-4 pt-8 sm:px-6" aria-busy="true" aria-label="Loading">
        <div className="h-8 w-56 rounded-lg bg-deep/8" />
        <div className="mt-6 h-64 rounded-2xl bg-white" />
      </div>
    </>
  );
}

async function Frame({ children }: { children: React.ReactNode }) {
  const e = await getEditor();
  const name = e.profile.full_name || e.profile.email;
  const staff = e.role === "admin" || e.role === "counsellor";
  return (
    <>
      <Bar>
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto hidden items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold text-white/80 transition hover:bg-white/8 hover:text-white sm:inline-flex"
        >
          View website
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
        <details className="group relative ml-auto sm:ml-0">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full py-1 pr-2 pl-1 text-white/85 transition hover:bg-white/8 [&::-webkit-details-marker]:hidden">
            <span className="grid h-9 w-9 grid-cols-1 place-items-center rounded-full bg-teal text-sm font-bold text-white">
              {name
                .split(/[\s@]+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]!.toUpperCase())
                .join("")}
            </span>
            <span className="sr-only">Account menu</span>
            <ChevronDown className="h-4 w-4 transition group-open:rotate-180" aria-hidden="true" />
          </summary>
          <div className="absolute right-0 z-50 mt-2 w-64 rounded-2xl bg-white p-2 text-ink shadow-[0_20px_50px_-20px_rgba(13,34,54,0.5)] ring-1 ring-deep/8">
            <div className="px-3 pt-2 pb-3">
              <p className="truncate font-bold text-deep">{name}</p>
              <p className="truncate text-xs text-slate">{e.profile.email}</p>
              <p className="mt-1 text-xs font-semibold text-teal">{ROLE_LABEL[e.role] ?? "No staff role"}</p>
            </div>
            <div className="h-px bg-deep/8" />
            {staff && (
              <Link href="/edusphereuser" className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-deep transition hover:bg-mist">
                <ClipboardList className="h-4.5 w-4.5 text-slate" aria-hidden="true" />
                Students and enquiries
              </Link>
            )}
            <form action={signOut}>
              <button type="submit" className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-deep transition hover:bg-mist">
                <LogOut className="h-4.5 w-4.5 text-slate" aria-hidden="true" />
                Sign out
              </button>
            </form>
          </div>
        </details>
      </Bar>
      {e.allowed ? (
        <div className="mx-auto grid max-w-[90rem] gap-6 px-4 pt-6 pb-24 sm:px-6 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:gap-8 lg:pt-8">
          <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100dvh-7rem)] lg:self-start lg:overflow-y-auto lg:pb-6">
            <div className="hidden lg:block">
              <PanelNav isAdmin={e.isAdmin} variant="side" />
            </div>
            <div className="lg:hidden">
              <PanelNav isAdmin={e.isAdmin} variant="mobile" />
            </div>
          </aside>
          <main id="main" className="min-w-0">
            {children}
          </main>
        </div>
      ) : (
        <main id="main" className="mx-auto max-w-xl px-4 pt-10 pb-20">
          <Notice tone="warn" title="The content panel is for admins and content editors">
            {staff ? (
              <>
                Your work is in the{" "}
                <Link href="/edusphereuser" className="font-semibold underline">
                  staff area
                </Link>
                . Ask an admin if you also need to edit website content.
              </>
            ) : (
              <>
                If you work at Edusphere, ask an admin to give your account the Content editor role. Students and parents use{" "}
                <Link href="/portal" className="font-semibold underline">
                  the portal
                </Link>
                .
              </>
            )}
          </Notice>
        </main>
      )}
    </>
  );
}
