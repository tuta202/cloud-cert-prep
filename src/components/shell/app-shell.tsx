"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { ToastProvider } from "@/components/ui/toast";
import { IconAlert, IconCap, IconChevronRight, IconClose, IconDashboard, IconGrid, IconInbox, IconMenu, IconNote, IconSignOut, IconUsers } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { ThemeMenu } from "@/components/theme-menu";
import { providerLabel, type Vendor } from "@/lib/providers";

type User = { name: string; email: string };
type Props = { vendors: Vendor[]; isAdmin: boolean; openReports?: number; newAnswers?: number; user: User; children: React.ReactNode };

type Variant = "rail" | "drawer";

function NavItem({
  href, label, active, icon, variant, onNavigate, badge = 0, badgeWord = "open",
}: { href: string; label: string; active: boolean; icon: React.ReactNode; variant: Variant; onNavigate?: () => void; /** a count shown on the item (nothing when 0) */ badge?: number; /** what the count counts, for screen readers ("3 open") */ badgeWord?: string }) {
  // The rail's label is drawn with `position: fixed` next to the icon. The list of icons scrolls when there are many vendors, and a
  // label positioned inside a scrolling box would be cut off by it.
  const [tip, setTip] = useState<{ top: number; left: number } | null>(null);
  const showTip = (e: React.SyntheticEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ top: r.top + r.height / 2, left: r.right + 12 });
  };
  if (variant === "drawer") {
    return (
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3 text-body font-medium transition-colors duration-150",
          active ? "bg-sidebar-active text-white" : "text-sidebar-fg hover:bg-sidebar-hover hover:text-white",
        )}
      >
        <span className="flex size-6 shrink-0 items-center justify-center">{icon}</span>
        <span className="truncate">{label}</span>
        {badge > 0 && (
          <span className="ml-auto rounded-full bg-danger-solid px-2 py-0.5 text-label font-semibold leading-none text-white tabular-nums">
            {badge > 99 ? "99+" : badge}
            <span className="sr-only"> {badgeWord}</span>
          </span>
        )}
      </Link>
    );
  }
  return (
    <Link
      href={href}
      aria-label={badge > 0 ? `${label}, ${badge} ${badgeWord}` : label}
      aria-current={active ? "page" : undefined}
      onMouseEnter={showTip}
      onMouseLeave={() => setTip(null)}
      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) showTip(e); }}
      onBlur={() => setTip(null)}
      className={cn(
        "relative flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors duration-150",
        active ? "bg-sidebar-active text-white" : "text-sidebar-muted hover:bg-sidebar-hover hover:text-white",
      )}
    >
      {icon}
      {badge > 0 && (
        <span aria-hidden className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-danger-solid px-1 text-center text-[10px] font-semibold leading-4 text-white tabular-nums">
          {badge > 99 ? "99+" : badge}
        </span>
      )}
      {tip && (
        <span
          role="tooltip"
          style={{ top: tip.top, left: tip.left }}
          className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-sidebar px-2.5 py-1.5 text-label font-medium text-white shadow-lg ring-1 ring-white/10"
        >
          {label}
        </span>
      )}
    </Link>
  );
}

/**
 * The icon list of the rail. With many vendors it is taller than the screen, so it scrolls (no scrollbar: `!` beats the global `* { scrollbar-width: thin }` in globals.css), and a fade at the
 * top or bottom edge shows that more items are hidden there.
 */
function ScrollRail({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ top: false, bottom: false });
  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.scrollTop > 2;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
    setEdge((e) => (e.top === top && e.bottom === bottom ? e : { top, bottom }));
  }, []);
  const pathname = usePathname();
  // After a navigation the current page's icon must not be hidden by the scroll: bring it back (inside the box only, never the page).
  useEffect(() => {
    const el = ref.current;
    const item = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !item) return;
    const box = el.getBoundingClientRect();
    const at = item.getBoundingClientRect();
    if (at.top < box.top) el.scrollTop -= box.top - at.top + 12;
    else if (at.bottom > box.bottom) el.scrollTop += at.bottom - box.bottom + 12;
  }, [pathname]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [measure]);

  return (
    <div className="relative mt-6 min-h-0 w-full flex-1">
      <div ref={ref} onScroll={measure} className="h-full overflow-y-auto overscroll-contain [scrollbar-width:none]! [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      {edge.top && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-linear-to-b from-sidebar to-transparent" />}
      {edge.bottom && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-sidebar to-transparent" />}
    </div>
  );
}

function NavList({ vendors, isAdmin, openReports, newAnswers, variant, onNavigate }: { vendors: Vendor[]; isAdmin: boolean; openReports: number; newAnswers: number; variant: Variant; onNavigate?: () => void }) {
  const pathname = usePathname();
  const drawer = variant === "drawer";
  return (
    <nav aria-label="Main" className={cn("flex flex-col", drawer ? "gap-1" : "items-center gap-2")}>
      <NavItem href="/dashboard" label="Dashboard" active={pathname === "/dashboard"} icon={<IconDashboard className="size-5" />} variant={variant} onNavigate={onNavigate} />
      <NavItem href="/exams" label="All exams" active={pathname === "/exams"} icon={<IconGrid className="size-5" />} variant={variant} onNavigate={onNavigate} />
      <NavItem href="/notes" label="My notes" active={pathname.startsWith("/notes") || pathname.startsWith("/questions")} icon={<IconNote className="size-5" />} variant={variant} onNavigate={onNavigate} />
      <NavItem href="/reports" label="My reports" active={pathname === "/reports"} icon={<IconInbox className="size-5" />} variant={variant} onNavigate={onNavigate} badge={newAnswers} badgeWord="new" />

      {isAdmin && (
        <>
          <NavItem href="/admin/users" label="Users" active={pathname.startsWith("/admin/users")} icon={<IconUsers className="size-5" />} variant={variant} onNavigate={onNavigate} />
          <NavItem href="/admin/reports" label="Reports" active={pathname.startsWith("/admin/reports") || pathname.startsWith("/admin/review") || pathname.startsWith("/admin/questions")} icon={<IconAlert className="size-5" />} variant={variant} onNavigate={onNavigate} badge={openReports} />
        </>
      )}

      {vendors.length > 0 && (
        <>
          {drawer ? (
            <p className="mt-4 px-3 pb-1 text-label font-medium uppercase tracking-wide text-sidebar-muted">Exams by vendor</p>
          ) : (
            <span className="my-1 h-px w-6 bg-white/10" aria-hidden />
          )}
          {vendors.map((v) => (
            <NavItem
              key={v.slug}
              href={`/vendors/${v.slug}`}
              label={`${v.label} · ${v.count} ${v.count === 1 ? "exam" : "exams"}`}
              active={pathname === `/vendors/${v.slug}`}
              variant={variant}
              onNavigate={onNavigate}
              icon={<span className={cn("font-semibold tracking-tight", drawer ? "text-meta" : "text-label")}>{v.short}</span>}
            />
          ))}
        </>
      )}
    </nav>
  );
}

function SignOut({ variant }: { variant: Variant }) {
  const drawer = variant === "drawer";
  return (
    <form action="/auth/signout" method="post" className={drawer ? "w-full" : undefined}>
      <button
        aria-label="Sign out"
        className={cn(
          "group relative flex items-center rounded-xl text-sidebar-muted transition-colors duration-150 hover:bg-sidebar-hover hover:text-white",
          drawer ? "min-h-11 w-full gap-3 px-3 text-body font-medium" : "size-11 justify-center",
        )}
      >
        <IconSignOut className="size-5" />
        {drawer ? (
          "Sign out"
        ) : (
          <span
            role="tooltip"
            className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-lg bg-sidebar px-2.5 py-1.5 text-label font-medium text-white opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            Sign out
          </span>
        )}
      </button>
    </form>
  );
}

function Logo({ className }: { className?: string }) {
  return (
    <Link href="/dashboard" aria-label="CloudCert Prep home" className={cn("flex size-11 items-center justify-center rounded-full bg-white text-sidebar", className)}>
      <IconCap className="size-5" />
    </Link>
  );
}

function Breadcrumbs({ className }: { className?: string }) {
  const pathname = usePathname();
  const seg = pathname.split("/").filter(Boolean);
  const crumbs: { label: string; href?: string }[] = [{ label: "Dashboard", href: "/dashboard" }];

  if (seg[0] === "vendors" && seg[1]) crumbs.push({ label: providerLabel(decodeURIComponent(seg[1])) });
  else if (seg[0] === "exams" && seg[1]) crumbs.push({ label: decodeURIComponent(seg[1]) });
  else if (seg[0] === "exams") crumbs.push({ label: "All exams" });
  else if (seg[0] === "admin" && seg[1] === "questions") {
    if (seg[3] === "history") crumbs.push({ label: "Reports", href: "/admin/reports" }, { label: "Edit question", href: `/admin/questions/${seg[2]}` }, { label: "History" });
    else crumbs.push({ label: "Reports", href: "/admin/reports" }, { label: "Edit question" });
  }
  else if (seg[0] === "admin" && seg[1] === "review") crumbs.push({ label: "Reports", href: "/admin/reports" }, { label: "Needs review" });
  else if (seg[0] === "reports") crumbs.push({ label: "My reports" });
  else if (seg[0] === "admin" && seg[1] === "reports") {
    if (seg[2]) crumbs.push({ label: "Reports", href: "/admin/reports" }, { label: "Question" });
    else crumbs.push({ label: "Reports" });
  } else if (seg[0] === "admin") {
    if (seg[2] === "new") crumbs.push({ label: "Users", href: "/admin/users" }, { label: "New user" });
    else if (seg[2]) crumbs.push({ label: "Users", href: "/admin/users" }, { label: "Access" });
    else crumbs.push({ label: "Users" });
  } else if (seg[0] === "account") crumbs.push({ label: "Account" });
  else if (seg[0] === "notes" && seg[1]) crumbs.push({ label: "My notes", href: "/notes" }, { label: decodeURIComponent(seg[1]) });
  else if (seg[0] === "notes") crumbs.push({ label: "My notes" });
  else if (seg[0] === "questions") crumbs.push({ label: "My notes", href: "/notes" }, { label: "Question" });
  // The exam session shows its own breadcrumb inside the runner's header row, to save a line.
  else if (seg[0] === "attempts" && seg[2] === "result") crumbs.push({ label: "Results" });
  else return null;

  return (
    <nav aria-label="Breadcrumb" className={className}>
      <ol className="flex items-center gap-1.5 whitespace-nowrap text-meta">
        {crumbs.map((c, i) => (
          <li key={c.label} className="flex items-center gap-1.5">
            {i > 0 && <IconChevronRight className="size-3.5 text-fg-subtle" />}
            {c.href && i < crumbs.length - 1 ? (
              <Link href={c.href} className="inline-flex min-h-6 items-center text-fg-muted transition-colors hover:text-fg">{c.label}</Link>
            ) : (
              <span aria-current="page" className="font-medium text-fg">{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function AppShell({ vendors, isAdmin, openReports = 0, newAnswers = 0, user, children }: Props) {
  const pathname = usePathname();
  const examPage = /^\/attempts\/[^/]+$/.test(pathname);
  // The drawer is tied to the route it was opened on, so any navigation closes it.
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const drawer = drawerPath === pathname;
  const setDrawer = (open: boolean) => setDrawerPath(open ? pathname : null);
  const initial = (user.name || user.email).trim().slice(0, 1).toUpperCase();
  const greetingName = (user.name || user.email).trim().split(/[\s@]/)[0];

  return (
    <ToastProvider>
      {/* First stop for the keyboard: jumps over the side bar and top bar to the page itself. */}
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-body focus:font-medium focus:text-on-brand">
        Skip to content
      </a>
      <div className="min-h-dvh bg-surface">
        <div className="flex min-h-dvh w-full lg:gap-8 lg:p-3">
          {/* Floating, rounded icon rail (desktop) */}
          <aside data-focus-hide className="sticky top-3 hidden h-[calc(100dvh-1.5rem)] w-[72px] shrink-0 self-start lg:block">
            <div className="flex h-full flex-col items-center rounded-[22px] bg-sidebar py-5 shadow-xl shadow-slate-900/10">
              <Logo />
              <ScrollRail>
                <NavList vendors={vendors} isAdmin={isAdmin} openReports={openReports} newAnswers={newAnswers} variant="rail" />
              </ScrollRail>
              <SignOut variant="rail" />
            </div>
          </aside>

          {/* Mobile drawer */}
          <Dialog open={drawer} onClose={() => setDrawer(false)} label="Navigation" variant="left">
            <div className="flex h-full min-h-dvh flex-col bg-sidebar p-4 text-sidebar-fg">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Logo className="size-10" />
                  <span className="text-card font-semibold text-white">CloudCert Prep</span>
                </div>
                <button onClick={() => setDrawer(false)} aria-label="Close navigation" className="flex size-9 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-white">
                  <IconClose />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <NavList vendors={vendors} isAdmin={isAdmin} openReports={openReports} newAnswers={newAnswers} variant="drawer" onNavigate={() => setDrawer(false)} />
              </div>
              <div className="mt-4 border-t border-white/10 pt-3">
                <p className="truncate px-3 pb-2 text-label text-sidebar-muted">{user.email || user.name}</p>
                <NavItem href="/account" label="Account" active={pathname === "/account"} icon={<IconUsers className="size-5" />} variant="drawer" onNavigate={() => setDrawer(false)} />
                <SignOut variant="drawer" />
              </div>
            </div>
          </Dialog>

          <div className="min-w-0 flex-1 lg:pr-5">
            <header
              data-focus-hide
              className={cn(
                "z-20 flex h-16 items-center gap-3 px-4 sm:px-6 lg:static lg:h-14 lg:border-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none",
                // On the exam page the timer bar is the sticky one: a second fixed bar would cover a quarter of a phone screen.
                examPage ? "border-b border-transparent" : "sticky top-0 border-b border-border-subtle bg-surface/90 backdrop-blur",
              )}
            >
              <button onClick={() => setDrawer(true)} aria-label="Open navigation" className="-ml-1.5 flex size-10 items-center justify-center rounded-xl text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg lg:hidden">
                <IconMenu />
              </button>
              {/* On a wide screen the breadcrumb sits in this row, to the left of the controls, instead of taking a line of its own below it. */}
              <Breadcrumbs className="hidden min-w-0 overflow-hidden lg:block" />
              {/* The left of the bar says where you are: the breadcrumb, or on the dashboard (which has none) its title and a greeting.
                  The dashboard page hides its own title block on wide screens, so there is one h1 at every width. */}
              {pathname === "/dashboard" && (
                <div className="hidden min-w-0 items-baseline gap-3 lg:flex">
                  <h1 className="shrink-0 text-xl font-semibold tracking-tight text-fg">Progress</h1>
                  <p className="hidden min-w-0 truncate text-meta text-fg-muted xl:block">
                    Welcome back, <span className="font-medium text-fg">{greetingName}</span>. Here is how your preparation is going.
                  </p>
                </div>
              )}
              <div className="ml-auto flex items-center gap-2.5">
                <ThemeMenu />
                <span className="hidden max-w-48 truncate text-meta font-medium text-fg-muted sm:block">{user.name}</span>
                <Link href="/account" aria-label="Account" title="Account" className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-meta font-semibold text-fg transition-colors hover:bg-border-subtle">{initial}</Link>
              </div>
            </header>

            <main id="main-content" className="px-4 pb-10 pt-4 sm:px-6 lg:px-0 lg:pt-1">
              <Breadcrumbs className="mb-4 lg:hidden" />
              {children}
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
