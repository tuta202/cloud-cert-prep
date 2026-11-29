import Link from "next/link";
import { TINT_BG, tintFor } from "@/lib/tint";
import { providerLabel } from "@/lib/providers";
import { cn } from "@/lib/cn";
import { IconArrowUpRight, IconCloud } from "@/components/ui/icons";
import type { Exam } from "@/types/db";

/** Logo on a white tile, so badges and vendor marks look the same on every pastel background. */
function Logo({ url }: { url: string | null }) {
  return (
    <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-black/5" aria-hidden>
      {url ? (
        // Small static files from our own storage bucket: no need for the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" width={56} height={56} loading="lazy" decoding="async" className="size-full object-contain" />
      ) : (
        <IconCloud />
      )}
    </span>
  );
}

export function ExamCard({ exam, index = 0 }: { exam: Exam; index?: number }) {
  return (
    <Link
      href={`/exams/${exam.code}`}
      className={cn(
        "group relative flex h-full flex-col gap-3 rounded-2xl p-3.5 transition-[box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:shadow-lg sm:p-4",
        TINT_BG[tintFor(exam.provider, index)],
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <Logo url={exam.logo_url} />
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-surface/70 text-fg opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>
          <IconArrowUpRight className="size-4" />
        </span>
      </div>

      <div className="min-w-0">
        <h3 className="line-clamp-3 text-meta font-semibold leading-snug text-fg sm:text-body" title={exam.title}>{exam.title}</h3>
        <p className="mt-1 truncate text-label text-fg/80">
          {providerLabel(exam.provider)} · {exam.code}
        </p>
      </div>

      <p className="mt-auto inline-flex w-fit rounded-full bg-surface/70 px-2.5 py-0.5 text-label font-medium tabular-nums text-fg">
        {exam.question_count.toLocaleString("en-US")} {exam.question_count === 1 ? "question" : "questions"}
      </p>
    </Link>
  );
}

/** Dense grid: 2 columns on a phone, up to 6 on a wide screen. */
export const EXAM_GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6";

export function ExamGrid({ exams }: { exams: Exam[] }) {
  return (
    <ul className={EXAM_GRID}>
      {exams.map((exam, i) => (
        <li key={exam.id}>
          <ExamCard exam={exam} index={i} />
        </li>
      ))}
    </ul>
  );
}
