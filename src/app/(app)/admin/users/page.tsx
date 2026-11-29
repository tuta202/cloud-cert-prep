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

type UserRow = { id: string; email: string; created_at: string; last_sign_in_at: string | null; is_admin: boolean; exam_count: number };

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Never");

async function UserList({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await connection();
  await requireAdmin();
  const { q = "" } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_list_users");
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

      <form role="search" className="max-w-sm">
        <Input type="search" name="q" defaultValue={q} placeholder="Search by email" aria-label="Search users by email" />
      </form>

      <Card className="overflow-hidden p-0">
        {users.length === 0 ? (
          <p className="p-8 text-center text-meta text-fg-muted">No users match.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {users.map((u) => (
              <li key={u.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,2fr)_9rem_9rem_6rem_6rem] sm:px-5">
                <div className="min-w-0">
                  <p className="truncate text-meta font-semibold">{u.email}</p>
                  <p className="text-label text-fg-muted sm:hidden">
                    {u.is_admin ? "Administrator" : `${u.exam_count} ${u.exam_count === 1 ? "exam" : "exams"}`} · joined {fmt(u.created_at)}
                  </p>
                </div>
                <span className="hidden text-meta text-fg-muted sm:block">Joined {fmt(u.created_at)}</span>
                <span className="hidden text-meta text-fg-muted sm:block">Seen {fmt(u.last_sign_in_at)}</span>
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
    </div>
  );
}

export default function UsersPage(props: { searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-6" aria-busy="true"><PageHeader title="Users" /><Skeleton className="h-72 rounded-2xl" /></div>}>
      <UserList {...props} />
    </Suspense>
  );
}
