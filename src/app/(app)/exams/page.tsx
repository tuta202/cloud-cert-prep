import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getExams } from "@/lib/exams";
import { allowedExams, getMyAccess } from "@/lib/access";
import { providerLabel, providerRank } from "@/lib/providers";
import { EXAM_GRID, ExamGrid } from "@/components/exam-card";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata = { title: "All exams" };

/** Every exam the person may use, one section per vendor. The dashboard only shows progress; this is the catalogue. */
async function Catalogue() {
  await connection();
  let list;
  try {
    list = allowedExams(await getMyAccess(), await getExams());
  } catch (e) {
    return <p role="alert" className="rounded-xl bg-danger-subtle p-3 text-meta text-danger-fg">{e instanceof Error ? e.message : "Could not load exams"}</p>;
  }
  if (list.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="All exams" />
        <Card className="p-8 text-center">
          <p className="text-card font-semibold">No exams available yet</p>
          <p className="mt-1 text-meta text-fg-muted">You do not have access to any exam yet. Ask the administrator to give you access.</p>
        </Card>
      </div>
    );
  }

  // One section per vendor, in a fixed order; exams inside are already sorted by title.
  const groups = new Map<string, typeof list>();
  for (const e of list) groups.set(e.provider, [...(groups.get(e.provider) ?? []), e]);
  const sections = [...groups].sort(([a], [b]) => providerRank(a) - providerRank(b) || a.localeCompare(b));
  const questions = list.reduce((n, e) => n + e.question_count, 0);

  return (
    <div className="space-y-8">
      <PageHeader
        title="All exams"
        description={`${list.length} ${list.length === 1 ? "exam" : "exams"} · ${questions.toLocaleString("en-US")} questions`}
      />
      {sections.map(([provider, exams]) => (
        <section key={provider} aria-labelledby={`vendor-${provider}`}>
          <h2 id={`vendor-${provider}`} className="mb-3 flex items-baseline gap-2 text-card font-semibold">
            <Link href={`/vendors/${provider}`} className="underline-offset-2 hover:underline">{providerLabel(provider)}</Link>
            <span className="text-meta font-normal text-fg-muted">{exams.length} {exams.length === 1 ? "exam" : "exams"}</span>
          </h2>
          <ExamGrid exams={exams} />
        </section>
      ))}
    </div>
  );
}

export default function ExamsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-6" aria-busy="true" aria-label="Loading exams">
          <PageHeader title="All exams" />
          <div className={EXAM_GRID}>
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
          </div>
        </div>
      }
    >
      <Catalogue />
    </Suspense>
  );
}
