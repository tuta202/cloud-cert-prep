import { Suspense } from "react";
import { connection } from "next/server";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getMyAccess } from "@/lib/access";
import { ExamRunner } from "@/components/exam-runner/exam-runner";
import { SHEET_COOKIE, WORKBOOK_NAME } from "@/components/exam-runner/sheet/preference";
import { Skeleton } from "@/components/ui/skeleton";

type Params = { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> };

const sheetOn = async () => (await cookies()).get(SHEET_COOKIE)?.value === "1";

/** With the spreadsheet view on, the tab must not say what this is, not even while the page is still loading. */
export async function generateMetadata({ params }: Params) {
  const usual = { title: "Exam session" };
  if (!(await sheetOn())) return usual;
  await connection(); // the Supabase client reads the clock
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("attempts").select("mode, status").eq("id", id).maybeSingle();
  return data?.mode === "practice" && data.status === "in_progress" ? { title: { absolute: WORKBOOK_NAME } } : usual;
}

async function Attempt({ params, searchParams }: Params) {
  await connection(); // request-time value (current time) follows
  const { id } = await params;
  const { q } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("attempts")
    .select("id, mode, status, question_ids, current_index, flagged, started_at, deadline_at, exams(code, title)")
    .eq("id", id).maybeSingle();
  if (!data) notFound();

  const now = new Date().getTime();
  // A timed attempt past its deadline is graded now (the server is the source of truth).
  if (data.status === "in_progress" && data.deadline_at && now > Date.parse(data.deadline_at) + 5000) {
    await supabase.rpc("submit_attempt", { p_attempt_id: id });
    redirect(`/attempts/${id}/result`);
  }

  const { isAdmin } = await getMyAccess();
  const exam = (Array.isArray(data.exams) ? data.exams[0] : data.exams) as { code: string; title: string };
  const ids = data.question_ids as string[];
  const wanted = q ? Number(q) - 1 : data.current_index;
  const initialIndex = Number.isInteger(wanted) ? Math.min(Math.max(wanted, 0), ids.length - 1) : 0;

  return (
    <ExamRunner
      attemptId={data.id}
      examCode={exam.code}
      examTitle={exam.title}
      questionIds={ids}
      initialIndex={initialIndex}
      initialFlagged={(data.flagged as string[] | null) ?? []}
      mode={data.mode as "practice" | "timed"}
      status={data.status as "in_progress" | "submitted" | "expired"}
      deadlineAt={data.deadline_at}
      startedAt={data.started_at}
      serverNow={new Date(now).toISOString()}
      isAdmin={isAdmin}
      initialSheet={await sheetOn()}
    />
  );
}

export default function AttemptPage(props: Params) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl space-y-4" aria-busy="true"><Skeleton className="h-5 w-48" /><Skeleton className="h-96 rounded-xl" /></div>}>
      <Attempt {...props} />
    </Suspense>
  );
}
