"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, ViewTransition } from "react";
import { OpenNavContext } from "@/components/shell/nav-context";
import { Dialog } from "@/components/ui/dialog";
import { ToastProvider } from "@/components/ui/toast";
import { IconAlert, IconCap, IconCards, IconChevronRight, IconClose, IconDashboard, IconGrid, IconInbox, IconMenu, IconNote, IconSignOut, IconUsers } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { ThemeMenu } from "@/components/theme-menu";
import { providerLabel, type Vendor } from "@/lib/providers";

type User = { name: string; email: string };
type Props = { vendors: Vendor[]; isAdmin: boolean; openReports?: number; newAnswers?: number; user: User; children: React.ReactNode };

const itemClass = "flex min-h-11 items-center gap-3 rounded-xl px-3 text-meta font-medium transition-colors duration-150";
const itemIdle = "text-sidebar-fg hover:bg-sidebar-hover hover:text-fg";

function NavItem({
  href, label, active, icon, onNavigate, count, badge = 0, badgeWord = "open",
}: { href: string; label: string; active: boolean; icon: React.ReactNode; onNavigate?: () => void; /** exams under a vendor, shown quietly */ count?: number; /** a count that asks for attention (nothing when 0) */ badge?: number; /** what the badge counts, for screen readers ("3 open") */ badgeWord?: string }) {
  return (
    <Link href={href} onClick={onNavigate} title={label} aria-current={active ? "page" : undefined} className={cn(itemClass, active ? "bg-sidebar-active font-semibold text-sidebar-active-fg" : itemIdle)}>
      <span className="flex min-w-6 shrink-0 items-center justify-center">{icon}</span>
      <span className="truncate">{label}</span>
      {count !== undefined && (
        <span className="ml-auto text-label font-normal text-sidebar-muted tabular-nums">
          {count}
          <span className="sr-only"> {count === 1 ? "exam" : "exams"}</span>
        </span>
      )}
      {badge > 0 && (
        <span className="ml-auto rounded-full bg-danger-solid px-2 py-0.5 text-label font-semibold leading-none text-white tabular-nums">
          {badge > 99 ? "99+" : badge}
          <span className="sr-only"> {badgeWord}</span>
        </span>
      )}
    </Link>
  );
}

/**
 * The list of pages. With many vendors it is taller than the screen, so it scrolls (no scrollbar: `!` beats the global `* { scrollbar-width: thin }` in globals.css), and a fade at the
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
  // After a navigation the current page's entry must not be hidden by the scroll: bring it back (inside the box only, never the page).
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
    <div className="relative mt-5 min-h-0 w-full flex-1">
      <div ref={ref} onScroll={measure} className="h-full overflow-y-auto overscroll-contain [scrollbar-width:none]! [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      {edge.top && <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-linear-to-b from-sidebar to-transparent" />}
      {edge.bottom && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-linear-to-t from-sidebar to-transparent" />}
    </div>
  );
}

function NavList({ vendors, isAdmin, openReports, newAnswers, onNavigate }: { vendors: Vendor[]; isAdmin: boolean; openReports: number; newAnswers: number; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      <NavItem href="/dashboard" label="Dashboard" active={pathname === "/dashboard"} icon={<IconDashboard className="size-5" />} onNavigate={onNavigate} />
      <NavItem href="/exams" label="All exams" active={pathname === "/exams"} icon={<IconGrid className="size-5" />} onNavigate={onNavigate} />
      <NavItem href="/flashcards" label="Flashcards" active={pathname.startsWith("/flashcards")} icon={<IconCards className="size-5" />} onNavigate={onNavigate} />
      <NavItem href="/notes" label="My notes" active={pathname.startsWith("/notes") || pathname.startsWith("/questions")} icon={<IconNote className="size-5" />} onNavigate={onNavigate} />
      <NavItem href="/reports" label="My reports" active={pathname === "/reports"} icon={<IconInbox className="size-5" />} onNavigate={onNavigate} badge={newAnswers} badgeWord="new" />

      {isAdmin && (
        <>
          <NavItem href="/admin/users" label="Users" active={pathname.startsWith("/admin/users")} icon={<IconUsers className="size-5" />} onNavigate={onNavigate} />
          <NavItem href="/admin/reports" label="Reports" active={pathname.startsWith("/admin/reports") || pathname.startsWith("/admin/review") || pathname.startsWith("/admin/questions")} icon={<IconAlert className="size-5" />} onNavigate={onNavigate} badge={openReports} />
        </>
      )}

      {vendors.length > 0 && (
        <>
          <p className="mt-4 px-3 pb-1 text-label font-medium uppercase tracking-wide text-sidebar-muted">Exams by vendor</p>
          {vendors.map((v) => (
            <NavItem
              key={v.slug}
              href={`/vendors/${v.slug}`}
              label={v.label}
              count={v.count}
              active={pathname === `/vendors/${v.slug}`}
              onNavigate={onNavigate}
              icon={<span className="flex h-6 w-9 items-center justify-center rounded-md bg-surface-2 text-[11px] font-semibold tracking-tight text-fg-muted">{v.short}</span>}
            />
          ))}
        </>
      )}
    </nav>
  );
}

function SignOut() {
  return (
    <form action="/auth/signout" method="post" className="w-full">
      <button aria-label="Sign out" className={cn(itemClass, "w-full", itemIdle)}>
        <span className="flex min-w-6 shrink-0 items-center justify-center">
          <IconSignOut className="size-5" />
        </span>
        Sign out
      </button>
    </form>
  );
}

function Logo() {
  return (
    <Link href="/dashboard" aria-label="CloudCert Prep home" className="flex min-h-11 items-center gap-2.5 rounded-xl px-1.5 text-card font-bold text-fg">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand text-on-brand">
        <IconCap className="size-5" />
      </span>
      CloudCert Prep
    </Link>
  );
}

function Breadcrumbs({ className }: { className?: string }) {
  const pathname = usePathname();
  const seg = pathname.split("/").filter(Boolean);
  const crumbs: { label: string; href?: string }[] = [{ label: "Dashboard", href: "/dashboard" }];

  if (seg[0] === "vendors" && seg[1]) crumbs.push({ label: providerLabel(decodeURIComponent(seg[1])) });
  else if (seg[0] === "exams" && seg[2] === "map") crumbs.push({ label: decodeURIComponent(seg[1]), href: `/exams/${seg[1]}` }, { label: "Progress map" });
  else if (seg[0] === "exams" && seg[1]) crumbs.push({ label: decodeURIComponent(seg[1]) });
  else if (seg[0] === "exams") crumbs.push({ label: "All exams" });
  else if (seg[0] === "admin" && seg[1] === "questions") {
    if (seg[3] === "history") crumbs.push({ label: "Reports", href: "/admin/reports" }, { label: "Edit question", href: `/admin/questions/${seg[2]}` }, { label: "History" });
    else crumbs.push({ label: "Reports", href: "/admin/reports" }, { label: "Edit question" });
  }
  else if (seg[0] === "admin" && seg[1] === "review") crumbs.push({ label: "Reports", href: "/admin/reports" }, { label: "Needs review" });
  else if (seg[0] === "reports") crumbs.push({ label: "My reports" });
  else if (seg[0] === "flashcards" && seg[1]) crumbs.push({ label: "Flashcards", href: "/flashcards" }, { label: seg[1] === "import" ? "Import a deck" : seg[1] === "exam" ? decodeURIComponent(seg[2]) : "Deck" });
  else if (seg[0] === "flashcards") crumbs.push({ label: "Flashcards" });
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
      <ol className="flex flex-wrap items-center gap-x-1.5 whitespace-nowrap text-meta lg:flex-nowrap">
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
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:text-body focus:font-medium focus:text-on-brand">
        Skip to content
      </a>
      <div className="min-h-dvh bg-canvas">
        <div className="flex min-h-dvh w-full">
          <aside data-focus-hide className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col self-start border-r border-border bg-sidebar px-3 py-4 lg:flex">
            <Logo />
            <ScrollRail>
              <NavList vendors={vendors} isAdmin={isAdmin} openReports={openReports} newAnswers={newAnswers} />
            </ScrollRail>
            <SignOut />
          </aside>

          <Dialog open={drawer} onClose={() => setDrawer(false)} label="Navigation" variant="left">
            <div className="flex h-full min-h-dvh flex-col bg-sidebar p-4 text-sidebar-fg">
              <div className="mb-6 flex items-center justify-between">
                <Logo />
                <button onClick={() => setDrawer(false)} aria-label="Close navigation" className="flex size-9 items-center justify-center rounded-lg text-sidebar-muted hover:bg-sidebar-hover hover:text-fg">
                  <IconClose />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <NavList vendors={vendors} isAdmin={isAdmin} openReports={openReports} newAnswers={newAnswers} onNavigate={() => setDrawer(false)} />
              </div>
              <div className="mt-4 border-t border-border pt-3">
                <p className="truncate px-3 pb-2 text-label text-sidebar-muted">{user.email || user.name}</p>
                <NavItem href="/account" label="Account" active={pathname === "/account"} icon={<IconUsers className="size-5" />} onNavigate={() => setDrawer(false)} />
                <SignOut />
              </div>
            </div>
          </Dialog>

          <div className="min-w-0 flex-1 lg:px-8">
            {/* The exam screen has no top bar: its header row is the only one, so the question starts near the top. */}
            {!examPage && (
              <header
                data-focus-hide
                className="[view-transition-name:shell-header] sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border-subtle bg-canvas/90 px-4 backdrop-blur sm:px-6 lg:static lg:border-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none"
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
                  <Link href="/account" aria-label="Account" title="Account" className="flex size-10 items-center justify-center rounded-full bg-brand-subtle text-meta font-semibold text-brand-fg transition-colors hover:bg-surface-2">{initial}</Link>
                </div>
              </header>
            )}

            <main id="main-content" className={cn("px-4 pb-10 sm:px-6 lg:px-0", examPage ? "pt-3 lg:pb-0 lg:pt-5" : "pt-4 lg:pt-1")}>
              <Breadcrumbs className="mb-4 lg:hidden" />
              <OpenNavContext value={() => setDrawer(true)}>
                <ViewTransition default="none" update="page">
                  <div>{children}</div>
                </ViewTransition>
              </OpenNavContext>
            </main>
          </div>
        </div>
      </div>
    </ToastProvider>
  );
}
