"use client";

import { useState } from "react";
import Link from "next/link";
import { ExamGrid } from "@/components/exam-card";
import { Input } from "@/components/ui/input";
import { matchesExam } from "@/lib/exam-search";
import type { Exam } from "@/types/db";

export type CatalogueSection = { provider: string; label: string; exams: Exam[] };

/** Every exam, a section per vendor, with a box that narrows the list as you type. */
export function ExamCatalogue({ sections }: { sections: CatalogueSection[] }) {
  const [query, setQuery] = useState("");
  const shown = sections.map((s) => ({ ...s, exams: s.exams.filter((e) => matchesExam(query, e, s.label)) })).filter((s) => s.exams.length > 0);
  const found = shown.reduce((n, s) => n + s.exams.length, 0);

  return (
    <div className="space-y-8">
      <div className="max-w-sm">
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name, code or vendor" aria-label="Search exams" />
        <p role="status" className="sr-only">{query.trim() ? `${found} ${found === 1 ? "exam" : "exams"} found` : ""}</p>
      </div>
      {shown.length === 0 && <p className="text-meta text-fg-muted">No exam matches “{query.trim()}”.</p>}
      {shown.map(({ provider, label, exams }) => (
        <section key={provider} aria-labelledby={`vendor-${provider}`}>
          <h2 id={`vendor-${provider}`} className="mb-3 flex items-baseline gap-2 text-card font-semibold">
            <Link href={`/vendors/${provider}`} className="underline-offset-2 hover:underline">{label}</Link>
            <span className="text-meta font-normal text-fg-muted">{exams.length} {exams.length === 1 ? "exam" : "exams"}</span>
          </h2>
          <ExamGrid exams={exams} />
        </section>
      ))}
    </div>
  );
}
