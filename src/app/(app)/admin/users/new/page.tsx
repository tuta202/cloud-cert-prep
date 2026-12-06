import { Suspense } from "react";
import { connection } from "next/server";
import { requireAdmin } from "@/lib/access";
import { CreateUserForm } from "@/components/admin/create-user-form";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "New user" };

async function NewUser() {
  await connection();
  await requireAdmin();
  return (
    <div className="max-w-xl space-y-6">
      <PageHeader title="New user" description="Create an account. It sees no exams until you give it access on the next page." />
      <Card className="p-5 sm:p-6">
        <CreateUserForm />
      </Card>
    </div>
  );
}

export default function NewUserPage() {
  return (
    <Suspense fallback={<div className="max-w-xl space-y-6" aria-busy="true"><PageHeader title="New user" /><Skeleton className="h-64 rounded-2xl" /></div>}>
      <NewUser />
    </Suspense>
  );
}
