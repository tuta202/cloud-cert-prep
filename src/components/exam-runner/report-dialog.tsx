"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { REPORT_CATEGORIES, REPORT_MESSAGE_MAX, validateReport, type ReportCategory } from "@/lib/reports";

type Props = {
  open: boolean;
  onClose: () => void;
  /** Sends the report. Returns an error message to show, or null when it worked. */
  onSubmit: (category: ReportCategory, message: string) => Promise<string | null>;
  /** False while a timed exam is running: the person has not seen the answer or the explanation yet. */
  canReportSolution: boolean;
  /** This person already has an open report on the question: sending again replaces it. */
  alreadyReported: boolean;
};

/** "Report a problem with this question". The form is mounted only while open, so it starts empty every time. */
export function ReportDialog({ open, onClose, onSubmit, canReportSolution, alreadyReported }: Props) {
  return (
    <Dialog open={open} onClose={onClose} label="Report a problem with this question">
      <ReportForm onClose={onClose} onSubmit={onSubmit} canReportSolution={canReportSolution} alreadyReported={alreadyReported} />
    </Dialog>
  );
}

function ReportForm({ onClose, onSubmit, canReportSolution, alreadyReported }: Omit<Props, "open">) {
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choices = REPORT_CATEGORIES.filter((c) => canReportSolution || !c.needsSolution);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (sending) return;
    const problem = validateReport(category, message);
    if (problem || !category) return setError(problem);
    setError(null);
    setSending(true);
    const failed = await onSubmit(category, message.trim());
    setSending(false);
    if (failed) setError(failed);
    else onClose();
  }

  return (
    <form onSubmit={send} className="space-y-4 p-5">
      <div className="space-y-1">
        <h2 className="text-section font-semibold">Report a problem</h2>
        <p className="text-meta text-fg-muted">
          {alreadyReported ? "You already reported this question. Sending again replaces your report." : "Tell us what is wrong with this question. An administrator will review it."}
        </p>
      </div>

      <fieldset className="space-y-1">
        <legend className="sr-only">What is wrong?</legend>
        {choices.map((c) => (
          <label key={c.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-transparent px-2 py-2 text-meta transition-colors hover:bg-surface-2 has-checked:border-border has-checked:bg-surface-2">
            <input
              type="radio"
              name="category"
              value={c.id}
              checked={category === c.id}
              onChange={() => {
                setCategory(c.id);
                setError(null);
              }}
              className="mt-1 size-4 shrink-0 accent-brand"
            />
            <span>
              <span className="block font-medium text-fg">{c.label}</span>
              {c.hint && <span className="block text-label text-fg-muted">{c.hint}</span>}
            </span>
          </label>
        ))}
        {!canReportSolution && (
          <p className="px-2 pt-1 text-label text-fg-muted">You can report the answer or the explanation after you submit the exam.</p>
        )}
      </fieldset>

      <label className="block space-y-1.5">
        <span className="block text-meta font-medium text-fg">Details{category === "other" ? "" : " (optional)"}</span>
        <Textarea
          value={message}
          maxLength={REPORT_MESSAGE_MAX}
          rows={3}
          onChange={(e) => {
            setMessage(e.target.value);
            setError(null);
          }}
          placeholder="What should it say instead?"
          className="text-meta"
        />
      </label>

      {error && (
        <p role="alert" className="rounded-lg bg-danger-subtle p-2.5 text-meta text-danger-fg">
          {error}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <Button type="button" variant="secondary" size="lg" onClick={onClose} className="flex-1">
          Cancel
        </Button>
        <Button type="submit" size="lg" disabled={sending} className="flex-1">
          {sending ? "Sending…" : alreadyReported ? "Update report" : "Send report"}
        </Button>
      </div>
    </form>
  );
}
