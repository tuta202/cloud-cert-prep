"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { exportCard, fileName, toAnki, toQuizlet, type Card, type StudyRow } from "@/lib/flashcards";
import { studyPool } from "@/lib/study-pool";
import { createClient } from "@/lib/supabase/client";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000); // some browsers read it after the click returns
}

function Buttons({ name, markdown, cards }: { name: string; markdown: boolean; cards: () => Promise<Card[]> }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function save(kind: "anki" | "quizlet") {
    setBusy(true);
    setMessage("");
    try {
      const list = await cards();
      if (!list.length) return setMessage("Nothing to export yet: get a question wrong or bookmark one first.");
      download(fileName(name, kind), kind === "anki" ? toAnki(list, name, markdown) : toQuizlet(list, markdown));
      setMessage(
        kind === "anki"
          ? `${list.length} cards saved. In Anki: File → Import, and pick the file.`
          : `${list.length} cards saved. Open the file, copy everything, and paste it into Quizlet → Import (tab between term and definition, new line between cards).`,
      );
    } catch {
      setMessage("Could not make the file. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => save("anki")}>
          Export for Anki
        </Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => save("quizlet")}>
          Export for Quizlet
        </Button>
      </div>
      {message && (
        <p className="text-label text-fg-muted" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

/** The questions of an exam this person got wrong or bookmarked, with their answers. Not the whole bank, on purpose. */
export function ExamExport({ examId, code }: { examId: string; code: string }) {
  async function cards() {
    const db = createClient();
    const [wrong, marked] = await Promise.all([studyPool(db, examId, "wrong"), studyPool(db, examId, "bookmarked")]);
    const ids = [...new Map([...wrong, ...marked].map((q) => [q.id, q])).values()].sort((a, b) => a.number - b.number).map((q) => q.id);
    const rows: StudyRow[] = [];
    for (let i = 0; i < ids.length; i += 50) {
      const { data, error } = await db.rpc("study_cards", { p_exam_id: examId, p_question_ids: ids.slice(i, i + 50) });
      if (error) throw new Error(error.message);
      rows.push(...(data as StudyRow[]));
    }
    return rows.map(exportCard);
  }
  return <Buttons name={code} markdown cards={cards} />;
}

/** A deck of your own, all of it. */
export function DeckExport({ name, cards }: { name: string; cards: Card[] }) {
  return <Buttons name={name} markdown={false} cards={async () => cards} />;
}
