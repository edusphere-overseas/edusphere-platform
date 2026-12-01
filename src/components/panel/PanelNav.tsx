"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardCheck,
  DatabaseZap,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { CONTENT_TYPES, NAV_GROUPS, TYPE_PATH } from "@/lib/cms/schema";
import { ICONS } from "./icons";

type Item = { href: string; label: string; icon: LucideIcon };

export function panelMenu(isAdmin: boolean): { label: string; items: Item[] }[] {
  const typeItem = (type: string): Item => {
    const t = CONTENT_TYPES.find((x) => x.type === type)!;
    return { href: `/eduspherepanel/${TYPE_PATH[type]}`, label: t.plural, icon: ICONS[t.icon] ?? Settings };
  };
  return [
    { label: "", items: [{ href: "/eduspherepanel", label: "Overview", icon: LayoutDashboard }] },
    ...NAV_GROUPS.map((g) => ({
      label: g.label,
      items: [
        ...g.types.map(typeItem),
        ...(g.label === "Careers" && isAdmin ? [{ href: "/edusphereuser/careers", label: "Applications", icon: Inbox }] : []),
      ],
    })),
    {
      label: "Course finder",
      items: [
        { href: "/eduspherepanel/catalogue", label: "Universities and courses", icon: GraduationCap },
        { href: "/eduspherepanel/eligibility", label: "Eligibility rules", icon: ClipboardCheck },
      ],
    },
    ...(isAdmin ? [{ label: "Tools", items: [{ href: "/eduspherepanel/import", label: "Copy from old content area", icon: DatabaseZap }] }] : []),
  ];
}

const active = (path: string, href: string) => (href === "/eduspherepanel" ? path === href : path === href || path.startsWith(href + "/"));

/** The panel's menu: a sidebar on wide screens, a drop-down on phones */
export function PanelNav({ isAdmin, variant }: { isAdmin: boolean; variant: "side" | "mobile" }) {
  const path = usePathname();
  const groups = panelMenu(isAdmin);
  const list = (
    <nav aria-label="Content panel" className="grid gap-5">
      {groups.map((g, i) => (
        <div key={g.label || i}>
          {g.label && <p className="mb-1.5 px-3 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-slate/70">{g.label}</p>}
          <ul className="grid gap-0.5">
            {g.items.map(({ href, label, icon: Icon }) => {
              const on = active(path, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={on ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${on ? "bg-teal/12 text-deep" : "text-slate hover:bg-white hover:text-deep"}`}
                  >
                    <Icon className={`h-4.5 w-4.5 shrink-0 ${on ? "text-teal" : "text-slate/70"}`} aria-hidden="true" />
                    <span className="leading-snug">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
  if (variant === "side") return list;
  const current = groups.flatMap((g) => g.items).find((x) => active(path, x.href));
  return (
    <details key={path} className="group relative">
      <summary className="flex cursor-pointer list-none items-center justify-between rounded-xl bg-white px-4 py-3 text-sm font-semibold text-deep ring-1 ring-deep/8 [&::-webkit-details-marker]:hidden">
        <span>{current?.label ?? "Menu"}</span>
        <span className="text-slate group-open:hidden">Menu ▾</span>
        <span className="hidden text-slate group-open:inline">Close ▴</span>
      </summary>
      <div className="mt-2 rounded-2xl bg-mist p-3 ring-1 ring-deep/8">{list}</div>
    </details>
  );
}
