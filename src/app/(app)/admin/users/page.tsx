import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/access";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconPlus } from "@/components/ui/icons";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { LocalDateTime } from "@/components/local-time";

export const metadata = { title: "Users" };

type UserRow = { id: string; email: string; created_at: string; last_active: string | null; is_admin: boolean; exam_count: number };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Never");

async function UserList({ searchParams }: { searchParams: Promise<{ q?: string; deleted?: string }> }) {
  await connection();
  await requireAdmin();
  const { q = "", deleted } = await searchParams;
  const supabase = await createClient();
  const [{ data, error }, { data: audit }] = await Promise.all([supabase.rpc("admin_list_users"), supabase.rpc("admin_list_audit", { p_limit: 15 })]);
  if (error) return <p role="alert" className="rounded-xl bg-danger-subtle p-3 text-meta text-danger-fg">Could not load users.</p>;

  const needle = q.trim().toLowerCase();
  const users = (data as UserRow[]).filter((u) => !needle || u.email.toLowerCase().includes(needle));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description={`${(data as UserRow[]).length} accounts. New accounts see no exams until you give them access.`}
        actions={<Link href="/admin/users/new" className={buttonClass({ size: "md" })}><IconPlus className="size-4" /> Add user</Link>}
      />

      {deleted && <p role="status" className="rounded-lg bg-success-subtle p-3 text-meta text-success-fg">Account deleted.</p>}

      <form role="search" className="max-w-sm">
        <Input type="search" name="q" defaultValue={q} placeholder="Search by email" aria-label="Search users by email" />
      </form>

      <Card className="overflow-hidden p-0">
        {users.length === 0 ? (
          <p className="p-8 text-center text-meta text-fg-muted">No users match.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {users.map((u) => (
              <li key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,2fr)_9rem_13rem_6rem_6rem] sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-meta font-semibold">{u.email}</p>
                  <p className="text-label text-fg-muted sm:hidden">
                    {u.is_admin ? "Administrator" : `${u.exam_count} ${u.exam_count === 1 ? "exam" : "exams"}`} · joined {fmt(u.created_at)}
                  </p>
                </div>
                <span className="hidden text-meta text-fg-muted sm:block">Joined {fmt(u.created_at)}</span>
                <span className="hidden whitespace-nowrap text-meta text-fg-muted sm:block">Last active <LocalDateTime iso={u.last_active} hourOnly /></span>
                <span className="hidden text-meta tabular-nums sm:block">
                  {u.is_admin ? <span className="font-semibold text-brand-fg">Admin</span> : `${u.exam_count} ${u.exam_count === 1 ? "exam" : "exams"}`}
                </span>
                {u.is_admin ? (
                  <span className="hidden sm:block" />
                ) : (
                  <Link href={`/admin/users/${u.id}`} className={buttonClass({ size: "sm", variant: "secondary", className: "justify-self-end sm:w-full" })}>
                    Manage
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Activity entries={(audit as AuditRow[] | null) ?? []} />
    </div>
  );
}

const ACTION_LABEL: Record<string, string> = {
  user_created: "created the account",
  password_reset: "reset the password of",
  email_changed: "changed the email of",
  user_deleted: "deleted the account",
  access_changed: "changed exam access for",
};

type AuditRow = { at: string; actor_email: string | null; action: string; target_email: string | null; details: Record<string, unknown> };

function Activity({ entries }: { entries: AuditRow[] }) {
  if (entries.length === 0) return null;
  return (
    <section className="space-y-3" aria-labelledby="activity-title">
      <h2 id="activity-title" className="text-section font-semibold tracking-tight">Recent admin activity</h2>
      <Card className="overflow-hidden p-0">
        <ul className="divide-y divide-border-subtle">
          {entries.map((a, i) => (
            <li key={i} className="flex flex-wrap items-baseline gap-x-2 px-4 py-2.5 text-meta sm:px-5">
              <time dateTime={a.at} className="w-28 shrink-0 text-fg-muted tabular-nums">{new Date(a.at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
              <span className="min-w-0">
                <span className="font-medium">{a.actor_email ?? "An admin"}</span> {ACTION_LABEL[a.action] ?? a.action} <span className="font-medium">{a.target_email ?? "?"}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

export default function UsersPage(props: { searchParams: Promise<{ q?: string; deleted?: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Users" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <UserList {...props} />
    </Suspense>
  );
}
