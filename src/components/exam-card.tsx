import Link from "next/link";
import { TINT_BG, tintFor } from "@/lib/tint";
import { providerLabel } from "@/lib/providers";
import { cn } from "@/lib/cn";
import { IconArrowUpRight, IconCloud } from "@/components/ui/icons";
import type { Exam } from "@/types/db";

export function ExamCard({ exam, index = 0 }: { exam: Exam; index?: number }) {
  return (
    <Link
      href={`/exams/${exam.code}`}
      className={cn("group flex h-full min-h-44 flex-col rounded-2xl p-5 transition-shadow duration-150 hover:shadow-lg", TINT_BG[tintFor(exam.provider, index)])}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-surface/70 text-fg" aria-hidden>
          <IconCloud />
        </span>
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-surface/70 text-fg opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>
          <IconArrowUpRight className="size-4" />
        </span>
      </div>

      <div className="mt-auto pt-8">
        <h3 className="text-card font-semibold leading-snug text-fg">{exam.title}</h3>
        <p className="mt-0.5 text-label text-fg/80">
          {providerLabel(exam.provider)} · {exam.code}
        </p>
        <p className="mt-2 inline-flex rounded-full bg-surface/70 px-2.5 py-0.5 text-label font-medium tabular-nums text-fg">
          {exam.question_count.toLocaleString("en-US")} {exam.question_count === 1 ? "question" : "questions"}
        </p>
      </div>
    </Link>
  );
}

export function ExamGrid({ exams }: { exams: Exam[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {exams.map((exam, i) => (
        <li key={exam.id}>
          <ExamCard exam={exam} index={i} />
        </li>
      ))}
    </ul>
  );
}
