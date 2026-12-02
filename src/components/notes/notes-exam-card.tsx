import Link from "next/link";
import { LogoPanel } from "@/components/exam-card";
import { cn } from "@/lib/cn";
import { examNotesHref, notesLabel, type NotesExam } from "@/lib/my-notes";
import { providerLabel } from "@/lib/providers";
import { TINT_BG, tintFor } from "@/lib/tint";

const edited = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** An exam the person has notes in: the same card as the exam catalogue (vendor colour, logo panel), linking to that exam's notes. */
export function NotesExamCard({ exam, index = 0 }: { exam: NotesExam; index?: number }) {
  const count = Number(exam.note_count);
  return (
    <Link
      href={examNotesHref(exam.code)}
      className={cn(
        "group relative flex h-full flex-col rounded-2xl p-2 transition-[box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:shadow-lg sm:p-2.5",
        TINT_BG[tintFor(exam.provider, index)],
      )}
    >
      <LogoPanel url={exam.logo_url} />

      <div className="flex flex-1 flex-col gap-3 px-1.5 pb-1.5 pt-3 sm:px-2">
        <div className="min-w-0">
          <h3 className="line-clamp-3 text-meta font-semibold leading-snug text-fg sm:text-body" title={exam.title}>{exam.title}</h3>
          <p className="mt-1 truncate text-label text-fg/80">{providerLabel(exam.provider)} · {exam.code}</p>
        </div>

        <div className="mt-auto space-y-1.5">
          <p className="inline-flex w-fit rounded-full bg-surface/70 px-2.5 py-0.5 text-label font-medium tabular-nums text-fg">{notesLabel(count)}</p>
          <p className="text-label text-fg/70">Edited {edited(exam.last_updated)}</p>
        </div>
      </div>
    </Link>
  );
}
