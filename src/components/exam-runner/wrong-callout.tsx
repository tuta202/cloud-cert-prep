import { startPractice } from "@/app/(app)/exams/[code]/actions";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { SubmitButton } from "@/components/ui/submit-button";

/** The practice session already open, which starting a new one ends. */
export type OpenPractice = { current_index: number; total: number } | null;

export const replaceSessionText = (open: { current_index: number; total: number }) =>
  `You are on question ${open.current_index + 1} of ${open.total}. Starting a new session ends it and saves its summary under Past sessions. Your answers, notes and bookmarks are kept.`;

/** How many questions of this exam were last answered wrong, and one press to practice them. */
export function WrongCallout({ examId, code, wrong, open, hint }: { examId: string; code: string; wrong: number; open: OpenPractice; hint: string }) {
  if (wrong <= 0) return null;
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6">
      <div>
        <p className="text-card font-semibold">
          {wrong} {wrong === 1 ? "question" : "questions"} you got wrong
        </p>
        <p className="text-meta text-fg-muted">{hint}</p>
      </div>
      <form action={startPractice}>
        <input type="hidden" name="examId" value={examId} />
        <input type="hidden" name="code" value={code} />
        <input type="hidden" name="source" value="wrong" />
        {open ? (
          <ConfirmSubmit title="Replace your session in progress?" description={replaceSessionText(open)} confirmLabel="Start new session">
            Practice them now
          </ConfirmSubmit>
        ) : (
          <SubmitButton pendingLabel="Starting…">Practice them now</SubmitButton>
        )}
      </form>
    </Card>
  );
}
