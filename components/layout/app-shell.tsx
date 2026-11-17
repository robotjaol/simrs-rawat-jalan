"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  BarChart3,
  CalendarDays,
  ClipboardPlus,
  Database,
  FileText,
  FlaskConical,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  Package,
  Pill,
  Receipt,
  ScrollText,
  Stethoscope,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";

const ICONS = {
  layout: LayoutDashboard,
  clipboard: ClipboardPlus,
  users: Users,
  list: ListOrdered,
  stethoscope: Stethoscope,
  file: FileText,
  pill: Pill,
  package: Package,
  flask: FlaskConical,
  receipt: Receipt,
  chart: BarChart3,
  "user-cog": UserCog,
  database: Database,
  calendar: CalendarDays,
  scroll: ScrollText,
} as const;

type NavGroup = { label: string; items: { href: string; label: string; icon: string }[] };

export function AppShell({
  groups,
  userName,
  roleLabel,
  hospitalName,
  logoutAction,
  children,
}: {
  groups: NavGroup[];
  userName: string;
  roleLabel: string;
  hospitalName: string;
  logoutAction: () => Promise<void>;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const allItems = groups.flatMap((group) => group.items);
  const activeHref = allItems
    .filter((item) => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const nav = (
    <nav aria-label="Menu utama" className="flex-1 overflow-y-auto px-3 py-4">
      {groups.map((group) => (
        <div key={group.label} className="mb-5">
          <p className="mb-1 px-3 text-sm text-muted">{group.label}</p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon as keyof typeof ICONS] ?? LayoutDashboard;
              const active = item.href === activeHref;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium",
                      active ? "bg-accent-soft text-accent-strong" : "text-ink hover:bg-slate-soft",
                    )}
                  >
                    <Icon aria-hidden className="h-4 w-4 shrink-0" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const account = (
    <div className="border-t border-line p-3">
      <p className="truncate px-3 text-sm font-medium">{userName}</p>
      <p className="truncate px-3 text-sm text-muted">{roleLabel}</p>
      <form action={logoutAction} className="mt-2">
        <button
          type="submit"
          className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-sm font-medium hover:bg-slate-soft"
        >
          <LogOut aria-hidden className="h-4 w-4" />
          Keluar dari aplikasi
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-screen w-full lg:flex">
      <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface px-4 py-2 lg:hidden">
        <p className="truncate text-base font-semibold">{hospitalName}</p>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((value) => !value)}
          className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md border border-line-strong"
        >
          {open ? <X aria-hidden className="h-5 w-5" /> : <Menu aria-hidden className="h-5 w-5" />}
          <span className="sr-only">{open ? "Tutup menu" : "Buka menu"}</span>
        </button>
      </header>

      {open ? (
        <div
          id="mobile-nav"
          className="no-print fixed inset-x-0 top-[57px] bottom-0 z-20 flex flex-col overflow-hidden bg-surface lg:hidden"
        >
          {nav}
          {account}
        </div>
      ) : null}

      <aside className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="border-b border-line px-6 py-5">
          <p className="text-base font-semibold">{hospitalName}</p>
          <p className="text-sm text-muted">SIMRS Rawat Jalan</p>
        </div>
        {nav}
        {account}
      </aside>

      <main className="w-full min-w-0 flex-1 px-4 py-6 lg:px-8">
        <div className="mx-auto w-full max-w-[1280px]">{children}</div>
      </main>
    </div>
  );
}
