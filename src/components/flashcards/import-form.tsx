"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { refreshDecks } from "@/app/(app)/flashcards/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { LIMITS, parseCards, type Separator } from "@/lib/flashcards";
import { createClient } from "@/lib/supabase/client";

const SEPARATORS = [
  { value: "auto", label: "Find it for me" },
  { value: "tab", label: "Tab" },
  { value: "comma", label: "Comma" },
  { value: "semicolon", label: "Semicolon" },
];
const MAX_BYTES = 2_000_000;

export function ImportForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [separator, setSeparator] = useState<Separator>("auto");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const parsed = useMemo(() => parseCards(text, separator), [text, separator]);
  const n = parsed.cards.length;

  async function read(file: File | undefined) {
    setError("");
    if (!file) return;
    if (file.size > MAX_BYTES) return setError("That file is over 2 MB. Split it into smaller decks.");
    const content = await file.text();
    if (content.includes("\u0000")) return setError("That is not a text file. In Anki, export as “Notes in Plain Text (.txt)”, not .apkg.");
    setText(content);
    setName((current) => current || file.name.replace(/\.[^.]+$/, "").slice(0, LIMITS.name));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!n || busy) return;
    setBusy(true);
    setError("");
    const { data, error: failed } = await createClient().rpc("import_deck", { p_name: name, p_cards: parsed.cards });
    if (failed) {
      setBusy(false);
      // the database's own words for its limits; anything else stays general
      return setError(/decks already|too large|1 to 100|1 to 2000/.test(failed.message) ? `Not imported: ${failed.message}.` : "Could not import the deck. Please try again.");
    }
    await refreshDecks();
    router.push(`/flashcards/deck/${data}`);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <Card className="p-5 sm:p-6">
        <form method="post" onSubmit={save} className="space-y-4">
          <Field label="Deck name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.name} required />
          </Field>
          <Field label="File" hint="A .txt, .tsv or .csv file, up to 2 MB.">
            <input type="file" accept=".txt,.tsv,.csv,text/plain,text/csv,text/tab-separated-values" onChange={(e) => read(e.target.files?.[0])} className="block w-full text-meta file:mr-3 file:h-10 file:rounded-lg file:border file:border-border file:bg-surface file:px-4 file:font-medium file:text-fg" />
          </Field>
          <Field label="Or paste the text" hint="One card a line: term, then a tab (or comma, or semicolon), then definition.">
            <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={10} className="font-mono text-meta" spellCheck={false} />
          </Field>
          <Field label="Between term and definition" group>
            <Select aria-label="Between term and definition" options={SEPARATORS} value={separator} onValueChange={(v) => setSeparator(v as Separator)} />
          </Field>
          {error && (
            <p className="text-meta text-danger-fg" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={!n || !name.trim() || busy}>
            {busy ? "Importing…" : n ? `Import ${n} ${n === 1 ? "card" : "cards"}` : "Import"}
          </Button>
        </form>
      </Card>

      <div className="space-y-4">
        <Card className="space-y-3 p-5 sm:p-6">
          <p className="text-card font-semibold">Preview</p>
          <p className="text-meta text-fg-muted" role="status">
            {text.trim() ? `${n} ${n === 1 ? "card" : "cards"} found${parsed.skipped ? `, ${parsed.skipped} skipped (a side is empty or too long, or past ${LIMITS.cards} cards)` : ""}.` : "Choose a file or paste text to see the cards."}
          </p>
          {parsed.cards.slice(0, 5).map((c, i) => (
            <div key={i} className="grid grid-cols-2 gap-3 rounded-lg border border-border p-3 text-meta">
              <p className="line-clamp-4 whitespace-pre-wrap break-words font-medium">{c.front}</p>
              <p className="line-clamp-4 whitespace-pre-wrap break-words text-fg-muted">{c.back}</p>
            </div>
          ))}
          {n > 5 && <p className="text-label text-fg-muted">…and {n - 5} more.</p>}
        </Card>
        <Card className="space-y-2 p-5 text-meta text-fg-muted sm:p-6">
          <p className="text-card font-semibold text-fg">Where to get the text</p>
          <p>
            <b className="text-fg">Quizlet:</b> open your set → ⋯ → Export, keep “Tab” and “New line”, then copy the text.
          </p>
          <p>
            <b className="text-fg">Anki:</b> File → Export → “Notes in Plain Text (.txt)”. Pictures and sound are not brought over.
          </p>
        </Card>
      </div>
    </div>
  );
}
