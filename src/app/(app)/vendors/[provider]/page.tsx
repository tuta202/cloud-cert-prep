import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getExams } from "@/lib/exams";
import { allowedExams, getMyAccess } from "@/lib/access";
import { providerLabel } from "@/lib/providers";
import { EXAM_GRID, ExamGrid } from "@/components/exam-card";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";

export async function generateMetadata({ params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  return { title: providerLabel(decodeURIComponent(provider)) };
}

async function VendorExams({ params }: { params: Promise<{ provider: string }> }) {
  await connection();
  const { provider } = await params;
  const slug = decodeURIComponent(provider);
  const exams = allowedExams(await getMyAccess(), await getExams()).filter((e) => e.provider === slug);
  if (exams.length === 0) notFound();
  const questions = exams.reduce((n, e) => n + e.question_count, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={providerLabel(slug)}
        description={`${exams.length} ${exams.length === 1 ? "exam" : "exams"} · ${questions.toLocaleString("en-US")} questions`}
      />
      <h2 className="sr-only">Exams</h2>
      <ExamGrid exams={exams} />
    </div>
  );
}

export default function VendorPage(props: { params: Promise<{ provider: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="space-y-6" aria-busy="true" aria-label="Loading exams">
          <PageHeader title="Exams" />
          <div className={EXAM_GRID}>
            {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-64 rounded-2xl" />)}
          </div>
        </div>
      }
    >
      <VendorExams {...props} />
    </Suspense>
  );
}
