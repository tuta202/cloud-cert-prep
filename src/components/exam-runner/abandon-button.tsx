"use client";

import { abandonTimed } from "@/app/(app)/exams/[code]/actions";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";

/** Discard a timed exam that is still running. */
export function AbandonButton({ attemptId, code }: { attemptId: string; code: string }) {
  return (
    <form action={abandonTimed}>
      <input type="hidden" name="attemptId" value={attemptId} />
      <input type="hidden" name="code" value={code} />
      <ConfirmSubmit
        variant="danger"
        size="sm"
        title="Abandon this exam?"
        description="The exam is deleted. Its answers are not graded and do not appear in your history or progress. This cannot be undone."
        confirmLabel="Abandon exam"
      >
        Abandon
      </ConfirmSubmit>
    </form>
  );
}
