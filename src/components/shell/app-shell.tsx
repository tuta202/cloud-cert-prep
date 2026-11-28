"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ToastProvider } from "@/components/ui/toast";
import { IconBook, IconChevronRight, IconDashboard, IconMenu, IconNote, IconSignOut, IconClose } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

export type ShellExam = { code: string; title: string; provider: "aws" | "gcp" | "azure" };
type Props = { exams: ShellExam[]; user: { name: string; email: string }; children: React.ReactNode };

const PROVIDER: Record<ShellExam["provider"], string> = { aws: "AWS", gcp: "GCP", azure: "Azure" };

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5 rounded-md">
      <span className="flex size-7 items-center justify-center rounded-lg bg-brand text-label font-bold text-white" aria-hidden>C</span>
      <span className="text-card font-semibold tracking-tight">CloudCert Prep</span>
    </Link>
  );
}

function NavLink({ href, active, icon, children, onNavigate }: { href: string; active: boolean; icon: React.ReactNode; children: React.ReactNode; onNavigate?: () => void }) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-meta font-medium transition-colors duration-150",
        active ? "bg-brand-subtle text-brand-fg" : "text-fg-muted hover:bg-surface-2 hover:text-fg",
      )}
    >
      <span className={cn("shrink-0", active ? "text-brand-fg" : "text-fg-subtle group-hover:text-fg-muted")}>{icon}</span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </Link>
  );
}

function SidebarContent({ exams, user, onNavigate }: { exams: ShellExam[]; user: Props["user"]; onNavigate?: () => void }) {
  const pathname = usePathname();
  const initials = (user.name || user.email).trim().slice(0, 1).toUpperCase();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center px-4"><Brand /></div>

      <nav aria-label="Main" className="min-h-0 flex-1 space-y-6 overflow-y-auto px-3 py-2">
        <div className="space-y-0.5">
          <NavLink href="/dashboard" active={pathname === "/dashboard"} icon={<IconDashboard />} onNavigate={onNavigate}>Dashboard</NavLink>
          <NavLink href="/notes" active={pathname.startsWith("/notes")} icon={<IconNote />} onNavigate={onNavigate}>My notes</NavLink>
        </div>

        {exams.length > 0 && (
          <div className="space-y-1">
            <p className="px-2.5 text-label font-medium uppercase tracking-wide text-fg-muted">Exams</p>
            <div className="space-y-0.5">
              {exams.map((e) => (
                <NavLink key={e.code} href={`/exams/${e.code}`} active={pathname === `/exams/${e.code}`} icon={<IconBook />} onNavigate={onNavigate}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate">{e.code}</span>
                    <span className="text-label font-normal text-fg-subtle">{PROVIDER[e.provider]}</span>
                  </span>
                </NavLink>
              ))}
            </div>
          </div>
        )}
      </nav>

      <div className="shrink-0 border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-lg p-1.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-meta font-semibold text-fg-muted" aria-hidden>{initials}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-meta font-medium text-fg">{user.name}</p>
            {user.name !== user.email && <p className="truncate text-label text-fg-muted">{user.email}</p>}
          </div>
          <form action="/auth/signout" method="post">
            <button
              aria-label="Sign out" title="Sign out"
              className="flex size-8 items-center justify-center rounded-lg text-fg-muted transition-colors duration-150 hover:bg-surface-2 hover:text-fg"
            >
              <IconSignOut />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function Breadcrumbs() {
  const pathname = usePathname();
  const seg = pathname.split("/").filter(Boolean);
  const crumbs: { label: string; href?: string }[] = [{ label: "Dashboard", href: "/dashboard" }];

  if (seg[0] === "exams" && seg[1]) crumbs.push({ label: decodeURIComponent(seg[1]) });
  else if (seg[0] === "notes") crumbs.push({ label: "My notes" });
  else if (seg[0] === "attempts") crumbs.push({ label: seg[2] === "result" ? "Results" : "Exam session" });
  else crumbs.length = 0;

  if (crumbs.length === 0) return <span className="text-meta font-medium text-fg">Dashboard</span>;
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex items-center gap-1.5 text-meta">
        {crumbs.map((c, i) => (
          <li key={c.label} className="flex items-center gap-1.5">
            {i > 0 && <IconChevronRight className="size-3.5 text-fg-subtle" />}
            {c.href && i < crumbs.length - 1 ? (
              <Link href={c.href} className="text-fg-muted transition-colors hover:text-fg">{c.label}</Link>
            ) : (
              <span aria-current="page" className="font-medium text-fg">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function AppShell({ exams, user, children }: Props) {
  const pathname = usePathname();
  // The drawer is tied to the route it was opened on, so any navigation closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawer = drawerPath === pathname;
  const setDrawer = (open: boolean) => setDrawerPath(open ? pathname : null);

  return (
    <ToastProvider>
      <div className="min-h-dvh">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-border bg-surface lg:block">
          <SidebarContent exams={exams} user={user} />
        </aside>

        <Dialog open={drawer} onClose={() => setDrawer(false)} label="Navigation" variant="left">
          <div className="relative h-full">
            <button onClick={() => setDrawer(false)} aria-label="Close navigation" className="absolute right-2 top-3 z-10 flex size-8 items-center justify-center rounded-lg text-fg-muted hover:bg-surface-2">
              <IconClose />
            </button>
            <SidebarContent exams={exams} user={user} onNavigate={() => setDrawer(false)} />
          </div>
        </Dialog>

        <div className="lg:pl-60">
          <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6 lg:px-8">
            <button onClick={() => setDrawer(true)} aria-label="Open navigation" className="-ml-1.5 flex size-9 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden">
              <IconMenu />
            </button>
            <Breadcrumbs />
          </header>
          <main className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        </div>
      </div>
    </ToastProvider>
  );
}
