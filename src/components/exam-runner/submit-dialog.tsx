"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

function JumpList({ title, positions, onPick }: { title: string; positions: number[]; onPick: (position: number) => void }) {
  return (
    <section className="space-y-2">
      <h3 className="text-meta font-semibold">
        {title} <span className="font-normal text-fg-muted tabular-nums">({positions.length})</span>
      </h3>
      <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
        {positions.map((i) => (
          <button
            key={i}
            type="button"
            onClick={() => onPick(i)}
            aria-label={`Go to question ${i + 1}`}
            className="h-10 min-w-10 rounded-lg border border-border bg-surface px-2 text-meta font-medium tabular-nums transition-colors hover:border-fg-subtle hover:bg-surface-2"
          >
            {i + 1}
          </button>
        ))}
      </div>
    </section>
  );
}

/** "Finish session?" for practice; for a timed exam, a review of what is unanswered, incomplete or flagged before submitting. */
export function SubmitDialog({
  open,
  practicing,
  total,
  answeredCount,
  unansweredAt,
  incompleteAt,
  flaggedAt,
  onClose,
  onGo,
  onSubmit,
}: {
  open: boolean;
  practicing: boolean;
  total: number;
  answeredCount: number;
  unansweredAt: number[];
  incompleteAt: number[];
  flaggedAt: number[];
  onClose: () => void;
  onGo: (position: number) => void;
  onSubmit: () => void;
}) {
  const jump = (i: number) => {
    onClose();
    onGo(i);
  };
  return (
    <Dialog open={open} onClose={onClose} label={practicing ? "Finish session" : "Submit exam"}>
      <div className="space-y-4 p-5">
        <h2 className="text-section font-semibold">{practicing ? "Finish session?" : "Review before you submit"}</h2>
        {practicing ? (
          <p className="text-meta text-fg-muted">{`${total - answeredCount} ${total - answeredCount === 1 ? "question is" : "questions are"} not checked yet and will show as skipped.`}</p>
        ) : (
          <>
            <p className="text-meta text-fg-muted">
              {`${answeredCount - incompleteAt.length} of ${total} fully answered${incompleteAt.length ? ` · ${incompleteAt.length} incomplete` : ""}${unansweredAt.length ? ` · ${unansweredAt.length} unanswered` : ""}${flaggedAt.length ? ` · ${flaggedAt.length} flagged` : ""}. Incomplete and unanswered questions are marked wrong, and you cannot change answers after submitting.`}
            </p>
            {unansweredAt.length > 0 && <JumpList title="Unanswered" positions={unansweredAt} onPick={jump} />}
            {incompleteAt.length > 0 && <JumpList title="Incomplete" positions={incompleteAt} onPick={jump} />}
            {flaggedAt.length > 0 && <JumpList title="Flagged for review" positions={flaggedAt} onPick={jump} />}
          </>
        )}
        <div className="flex gap-2 pt-1">
          <Button variant="secondary" size="lg" onClick={onClose} className="flex-1">
            {practicing ? "Keep going" : "Back to exam"}
          </Button>
          <Button
            size="lg"
            onClick={() => {
              onClose();
              onSubmit();
            }}
            className="flex-1"
          >
            {practicing ? "Finish" : "Submit"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
