"use client";

import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { groupAnswer, parseGroups, valueOfRow } from "@/lib/grouped";
import { letter, type AnswerState, type Question } from "@/types/db";
import { Ribbon, TitleBar } from "./chrome";
import { NoteCell } from "./note-cell";
import type { NoteDraftProps } from "../use-note-draft";
import { plain, type Cell, type SheetRow } from "./cells";
import { useDisguise } from "./use-disguise";
import "./sheet.css";

const COLUMNS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N"];
const WIDTHS = [72, 720, 72, 88, ...Array<number>(10).fill(80)];
const MIN_ROWS = 40;

type Props = {
  index: number;
  total: number;
  question: Question | undefined;
  questionIds: string[];
  answers: Record<string, AnswerState>;
  selected: string[];
  result: { isCorrect: boolean; correct_answers: string[]; explanation: string } | null;
  checking: boolean;
  answeredCount: number;
  correctCount: number;
  error: string | null;
  /** The person's note on this question. */
  note: NoteDraftProps;
  onToggle: (option: number) => void;
  onPickRow: (rowId: string, choice: string) => void;
  onCheck: () => void;
  onShowAnswer: () => void;
  onRetry: () => void;
  onStep: (by: number) => void;
  onGo: (index: number) => void;
  onClose: () => void;
  /** Which tab is showing: the question, or the list of all of them. */
  tab: "data" | "summary";
  onTab: (tab: "data" | "summary") => void;
};

const md = (text: string) => <Markdown className="xl-md">{text}</Markdown>;

export function SheetView(p: Props) {
  const root = useDisguise();
  const scroller = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState({ row: 1, col: 1 });
  const [zoom, setZoom] = useState(100);

  // A new question or tab starts at the top, as a fresh sheet would.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [p.index, p.tab]);

  const rows = p.tab === "summary" ? summaryRows(p) : questionRows(p);
  const filler = Math.max(MIN_ROWS - rows.length, 8);
  const current = rows[cursor.row]?.[(["a", "b", "c", "d"] as const)[cursor.col]];

  return (
    <div ref={root} className="xl-app" tabIndex={-1} role="application" aria-label="Sheet view of the practice session">
      <TitleBar onClose={p.onClose} />
      <Ribbon />
      <div className="xl-formula">
        <div className="xl-namebox">
          {COLUMNS[cursor.col]}
          {cursor.row + 1} <span aria-hidden>▾</span>
        </div>
        <div className="xl-fx" aria-hidden>
          ✕ ✓ <i>fx</i>
        </div>
        <div className="xl-input">{current?.text ?? ""}</div>
      </div>

      <div ref={scroller} className="xl-scroll">
        <table className="xl-grid" style={{ width: 40 + WIDTHS.reduce((a, b) => a + b, 0), zoom: zoom / 100 }}>
          <colgroup>
            <col style={{ width: 40 }} />
            {WIDTHS.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th aria-hidden>◢</th>
              {COLUMNS.map((c, i) => (
                <th key={c} scope="col" className={i === cursor.col ? "on" : undefined}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows, ...Array.from({ length: filler }, (_, i): SheetRow => ({ key: `empty${i}` }))].map((row, r) => (
              <tr key={row.key}>
                <th scope="row" className={r === cursor.row ? "on" : undefined}>
                  {r + 1}
                </th>
                {COLUMNS.map((name, col) => {
                  const cell: Cell | undefined = col < 4 ? row[(["a", "b", "c", "d"] as const)[col]] : undefined;
                  const here = r === cursor.row && col === cursor.col;
                  return (
                    <td
                      key={name}
                      className={[cell?.className, cell?.onClick && "act", here && "sel"].filter(Boolean).join(" ") || undefined}
                      onClick={() => {
                        setCursor({ row: r, col });
                        cell?.onClick?.();
                      }}
                    >
                      {cell?.onClick ? (
                        // The click is handled by the cell; the button makes it reachable by keyboard. Enter keeps meaning "check / next".
                        <button type="button" aria-label={cell.label}>
                          {cell.content}
                        </button>
                      ) : (
                        cell?.content
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="xl-sheets" role="tablist" aria-label="Sheets">
        <span aria-hidden>‹ ›</span>
        <button type="button" role="tab" aria-selected={p.tab === "data"} onClick={() => p.onTab("data")}>
          Data
        </button>
        <button type="button" role="tab" aria-selected={p.tab === "summary"} onClick={() => p.onTab("summary")}>
          Summary
        </button>
        <span aria-hidden>＋</span>
      </div>
      <div className="xl-status">
        <span role="status">{p.error ?? (p.checking ? "Calculating…" : "Ready")}</span>
        <span className="push">Count: {p.answeredCount}</span>
        <span>Sum: {p.correctCount}</span>
        <span>
          {p.index + 1} of {p.total}
        </span>
        <span>
          <button type="button" onClick={() => setZoom((z) => Math.max(z - 10, 70))} aria-label="Zoom out">
            −
          </button>
          {zoom}%
          <button type="button" onClick={() => setZoom((z) => Math.min(z + 10, 150))} aria-label="Zoom in">
            +
          </button>
        </span>
      </div>
    </div>
  );
}

function summaryRows(p: Props): SheetRow[] {
  const head = (t: string): Cell => ({ content: t, text: t, className: "header" });
  return [
    { key: "head", a: head("Item"), b: head("Status"), c: head("Value"), d: head("") },
    ...p.questionIds.map((id, i): SheetRow => {
      const ok = p.answers[id]?.isCorrect;
      const status = ok == null ? "Open" : ok ? "TRUE" : "FALSE";
      return {
        key: id,
        a: { content: i + 1, text: String(i + 1), className: "center" },
        b: { content: status, text: status, className: "link", onClick: () => p.onGo(i), label: `Item ${i + 1}: ${status}` },
        c: { content: ok == null ? "" : ok ? 1 : 0, className: "center" },
      };
    }),
  ];
}

function questionRows(p: Props): SheetRow[] {
  const q = p.question;
  const head = (t: string): Cell => ({ content: t, text: t, className: "header" });
  const rows: SheetRow[] = [{ key: "head", a: head("ID"), b: head("Description"), c: head("Select"), d: head("Check") }];
  if (!q) return [...rows, { key: "loading", b: { content: "#GETTING_DATA", className: "muted" } }];

  const locked = p.result !== null;
  const correct = p.result?.correct_answers ?? [];
  const verdict = (picked: boolean, right: boolean): Cell => {
    const t = !locked ? "" : right ? "TRUE" : picked ? "FALSE" : "";
    return { content: t, text: t, className: "center bold" };
  };
  const need = q.answer_count > 1 ? ` (select ${q.answer_count})` : "";
  rows.push({ key: "q", a: { content: q.number, text: String(q.number), className: "center" }, b: { content: md(q.question_text + need), text: plain(q.question_text) } });
  rows.push({ key: "gap1" });

  const choice = (key: string, name: string, text: string, picked: boolean, right: boolean, pick: () => void): SheetRow => {
    const cell = { onClick: locked ? undefined : pick, label: `${name}: ${plain(text)}${picked ? ", selected" : ""}` };
    const fill = picked ? " fill" : "";
    return {
      key,
      a: { content: name, text: name, className: `center${fill}`, ...cell },
      b: { content: md(text), text: plain(text), className: fill.trim(), ...cell },
      c: { content: picked ? "x" : "", text: picked ? "x" : "", className: `center${fill}`, ...cell },
      d: verdict(picked, right),
    };
  };

  const groups = parseGroups(q.options);
  if (groups) {
    for (const g of groups) {
      const value = valueOfRow(p.selected, g.id);
      rows.push({ key: `g${g.id}`, a: { content: g.id, className: "center bold" }, b: { content: md(g.prompt), text: plain(g.prompt), className: "bold" } });
      g.choices.forEach((c, i) => {
        rows.push(choice(`g${g.id}-${i}`, `${g.id}.${i + 1}`, c, value === c, correct.includes(groupAnswer(g.id, c)), () => p.onPickRow(g.id, c)));
      });
    }
  } else {
    q.options.forEach((option, i) => {
      const l = letter(i);
      rows.push(choice(l, l, option, p.selected.includes(l), correct.includes(l), () => p.onToggle(i)));
    });
  }

  rows.push({ key: "gap2" });
  const action = (key: string, text: string, onClick: () => void): SheetRow => ({ key, b: { content: text, text, className: "link", onClick, label: text } });
  if (p.result) {
    const t = p.result.isCorrect ? "TRUE" : "FALSE";
    rows.push({ key: "result", a: { content: "Result", className: "bold" }, b: { content: t, text: t, className: "bold" } });
    if (p.result.explanation) rows.push({ key: "why", a: { content: "Note", className: "bold" }, b: { content: md(p.result.explanation), text: plain(p.result.explanation) } });
    rows.push({ key: "gap3" });
    rows.push(action("retry", "Clear and try again", p.onRetry));
  } else {
    rows.push(action("check", "Validate (Enter)", p.onCheck));
    rows.push(action("show", "Show expected value", p.onShowAnswer));
  }
  if (p.index < p.total - 1) rows.push(action("next", "Next record (→)", () => p.onStep(1)));
  if (p.index > 0) rows.push(action("prev", "Previous record (←)", () => p.onStep(-1)));
  rows.push({ key: "gap4" });
  rows.push({
    key: "note",
    a: { content: "Memo", text: "Memo", className: "bold" },
    // keyed by the question, so that moving on saves this note and starts a fresh box
    b: { content: <NoteCell key={`${p.note.questionId}:${p.note.loaded}`} {...p.note} />, text: plain(p.note.initial) },
  });
  return rows;
}
