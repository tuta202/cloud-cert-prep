import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDashboard } from "@/lib/dashboard";
import { getExams } from "@/lib/exams";
import { allowedExams, getMyAccess } from "@/lib/access";
import { GoalsPanel } from "@/components/goals/goals-panel";
import { ActivityChart } from "@/components/ui/activity-chart";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconBarChart, IconClock, IconPlay } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { StatTile } from "@/components/ui/stat-tile";
import { cn } from "@/lib/cn";

export const metadata = { title: "Progress" };

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

async function Hero() {
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const meta = (auth?.claims?.user_metadata ?? {}) as { full_name?: string; name?: string };
  const first = (meta.full_name ?? meta.name ?? auth?.claims?.email ?? "").split(/[\s@]/)[0];

  return (
    <PageHeader
      title="Progress"
      description={first ? `Welcome back, ${first}. Here is how your preparation is going.` : "Here is how your preparation is going."}
      // On a wide screen the title and the greeting are in the top bar (AppShell): this block is for narrower screens only.
      className="lg:hidden"
    />
  );
}

async function Goals() {
  await connection();
  const [dash, allExams, access] = await Promise.all([getDashboard(), getExams(), getMyAccess()]);
  const exams = allowedExams(access, allExams);
  if (exams.length === 0) {
    // Nothing to set a goal for until the administrator grants an exam.
    return (
      <Card className="p-8 text-center">
        <p className="text-card font-semibold">No exams available yet</p>
        <p className="mt-1 text-meta text-fg-muted">You do not have access to any exam yet. Ask the administrator to give you access.</p>
      </Card>
    );
  }
  return <GoalsPanel goals={dash.goals} exams={exams.map((e) => ({ id: e.id, code: e.code, title: e.title, provider: e.provider, logo_url: e.logo_url }))} />;
}

async function Statistics() {
  await connection();
  const dash = await getDashboard();
  const attempted = dash.progress.reduce((n, r) => n + r.answered, 0);

  return (
    <dl className="grid grid-cols-3 gap-3">
      <StatTile label="Questions attempted" value={String(attempted)} />
      <StatTile label="Mock exams taken" value={String(dash.mocks)} />
      <StatTile label="Notes saved" value={String(dash.notes)} />
    </dl>
  );
}

async function Activity() {
  await connection();
  const { activity } = await getDashboard();
  const total = activity.reduce((n, d) => n + d.n, 0);
  const points = activity.map((d) => ({
    label: new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
    value: d.n,
  }));

  return (
    <Card className="p-5">
      <p className="text-3xl font-semibold tracking-tight tabular-nums">{total}</p>
      <p className="mb-4 text-label text-fg-muted">Questions practiced in the last {activity.length} days</p>
      <ActivityChart points={points} summary={`${total} questions practiced in the last ${activity.length} days`} />
    </Card>
  );
}

type Row = {
  id: string;
  href: string;
  action: string;
  title: string;
  sub: string;
  date: string;
  result: React.ReactNode;
  kind: "practice" | "timed";
};

function SessionCount({ answered, total, inTotal }: { answered: number; total: number; inTotal: number | null }) {
  return (
    <span className="block whitespace-nowrap text-meta text-fg-muted tabular-nums">
      {answered}/{total} {inTotal === null ? "answered" : "this session"}
      {inTotal !== null && <span className="block text-label">{inTotal} answered in total</span>}
    </span>
  );
}

/**
 * Shown twice, one of them hidden by the screen width: on top while the page is one column (only when something is open), and
 * beside the statistics on a wide screen.
 */
async function Sessions({ top = false }: { top?: boolean }) {
  await connection();
  const { open, progress } = await getDashboard();
  // Different questions answered in that exam over every session. Practice only: a timed exam is added when it is submitted.
  const inTotal = (a: (typeof open)[number]) => (a.mode === "practice" && a.exam_id ? (progress.find((p) => p.exam_id === a.exam_id)?.answered ?? 0) : null);

  const rows: Row[] = [
    ...open.map((a): Row => ({
      id: a.id, href: `/attempts/${a.id}`, action: "Resume", kind: a.mode === "practice" ? "practice" : "timed",
      title: a.exam_title,
      sub: `${a.mode === "practice" ? "Practice" : "Timed exam"} · question ${a.current_index + 1} of ${a.total}`,
      date: a.started_at,
      // Progress = questions answered, not where you are: jumping to question 40 must not read as 80% done.
      result: <SessionCount answered={a.answered} total={a.total} inTotal={inTotal(a)} />,
    })),
  ];

  if (top && rows.length === 0) return null;

  return (
    <Card className={cn("p-5", top ? "xl:hidden" : rows.length > 0 && "max-xl:hidden")}>
      <h2 className="text-section font-semibold tracking-tight">In progress</h2>
      {rows.length === 0 ? (
        <div className="mt-4 rounded-xl bg-surface-2 p-8 text-center">
          <p className="text-card font-semibold">Nothing in progress</p>
          <p className="mt-1 text-meta text-fg-muted">Start practicing or take a mock exam and it will show up here until you finish it.</p>
          <Link href="/exams" className={buttonClass({ variant: "secondary", size: "sm", className: "mt-4" })}>Browse all exams</Link>
        </div>
      ) : (
        <>
          <div className="mt-4 hidden grid-cols-[minmax(0,2fr)_10rem_6.5rem] md:grid-cols-[minmax(0,2fr)_7rem_10rem_6.5rem] xl:max-2xl:grid-cols-[minmax(0,1fr)_10rem_6.5rem] gap-3 px-4 text-label font-medium text-fg-muted sm:grid">
            <span>Session</span><span className="hidden md:block xl:max-2xl:hidden">Date</span><span>Progress</span><span className="sr-only">Action</span>
          </div>
          <ul className="mt-2 space-y-2">
            {rows.map((r) => (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl bg-surface-2 p-3 sm:grid-cols-[minmax(0,2fr)_10rem_6.5rem] md:grid-cols-[minmax(0,2fr)_7rem_10rem_6.5rem] xl:max-2xl:grid-cols-[minmax(0,1fr)_10rem_6.5rem] sm:px-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl text-fg max-sm:hidden", r.kind === "practice" ? "bg-tint-blue" : "bg-tint-yellow")} aria-hidden>
                    {r.kind === "practice" ? <IconPlay className="size-4" /> : <IconClock className="size-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-meta font-semibold">{r.title}</p>
                    <p className="line-clamp-2 text-label text-fg-muted">{r.sub}</p>
                  </div>
                </div>
                <span className="hidden text-meta text-fg-muted md:block xl:max-2xl:hidden">{r.date ? fmtDate(r.date) : ""}</span>
                <span className="hidden sm:block">{r.result}</span>
                <Link href={r.href} className={buttonClass({ size: "sm", className: "justify-self-end sm:w-full" })}>
                  {r.action}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-8 lg:pt-2">
      <Suspense fallback={<PageHeader title="Progress" />}><Hero /></Suspense>

      <Suspense fallback={null}><Sessions top /></Suspense>

      <Suspense fallback={<Skeleton className="h-44 rounded-2xl" />}><Goals /></Suspense>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section className="space-y-4">
          <h2 className="flex items-center gap-2 text-section font-semibold tracking-tight">
            <IconBarChart className="size-5 text-fg-muted" />Statistics
          </h2>
          <Suspense fallback={<Skeleton className="h-24 rounded-2xl" />}><Statistics /></Suspense>
          <Suspense fallback={<Skeleton className="h-60 rounded-2xl" />}><Activity /></Suspense>
        </section>

        <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}><Sessions /></Suspense>
      </div>
    </div>
  );
}
