import Image from "next/image";
import Link from "next/link";
import { TINT_BG, tintFor } from "@/lib/tint";
import { providerLabel } from "@/lib/providers";
import { cn } from "@/lib/cn";
import { IconArrowUpRight, IconCloud } from "@/components/ui/icons";
import type { Exam } from "@/types/db";

/**
 * The top part of the card is a white panel the full width of the card with the logo centred in it, so badges and
 * vendor marks look the same on every pastel background.
 */
export function LogoPanel({ url }: { url: string | null }) {
  return (
    <div className="relative flex h-28 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/5 sm:h-36" aria-hidden>
      {url ? (
        // Shown at 80px on a phone and 112px from `sm` up; the optimizer serves the smallest WebP that is sharp at that size.
        <Image src={url} alt="" width={112} height={112} quality={70} sizes="(min-width: 640px) 112px, 80px" className="size-20 object-contain sm:size-28" />
      ) : (
        <IconCloud className="size-10 text-fg-subtle" />
      )}
      <span className="absolute right-2 top-2 inline-flex size-7 items-center justify-center rounded-full bg-surface-2 text-fg opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
        <IconArrowUpRight className="size-4" />
      </span>
    </div>
  );
}

export function ExamCard({ exam, index = 0 }: { exam: Exam; index?: number }) {
  return (
    <Link
      href={`/exams/${exam.code}`}
      className={cn(
        "group relative flex h-full flex-col rounded-2xl p-2 transition-[box-shadow,translate] duration-150 hover:-translate-y-0.5 hover:shadow-lg sm:p-2.5",
        TINT_BG[tintFor(exam.provider, index)],
      )}
    >
      <LogoPanel url={exam.logo_url} />

      <div className="flex flex-1 flex-col gap-3 px-1.5 pb-1.5 pt-3 sm:px-2">
        <div className="min-w-0">
          <h3 className="line-clamp-3 text-meta font-semibold leading-snug text-fg sm:text-body" title={exam.title}>{exam.title}</h3>
          <p className="mt-1 truncate text-label text-fg/80">
            {providerLabel(exam.provider)} · {exam.code}
          </p>
        </div>

        <p className="mt-auto inline-flex w-fit rounded-full bg-surface/70 px-2.5 py-0.5 text-label font-medium tabular-nums text-fg">
          {exam.question_count.toLocaleString("en-US")} {exam.question_count === 1 ? "question" : "questions"}
        </p>
      </div>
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
