"use client";

import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";
import { QuestionHighlights } from "@/components/question-highlights";
import { groupAnswer, parseGroups, valueOfRow } from "@/lib/grouped";
import { letter, type AnswerState, type Question } from "@/types/db";
import { Icon, Ribbon, TitleBar } from "./chrome";
import { NoteCell } from "./note-cell";
import type { NoteDraftProps } from "../use-note-draft";
import { gridSize, plain, rowKey, type Cell, type SheetRow } from "./cells";
import { useDisguise } from "./use-disguise";
import "./sheet.css";

const columnName = (i: number): string => (i < 26 ? "" : columnName(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));
// enough of them, and of rows, to run off any window as an empty sheet does
const COLUMNS = Array.from({ length: 40 }, (_, i) => columnName(i));
const WIDTHS = COLUMNS.map((_, i) => [64, 720, 72, 72][i] ?? 64);
const ROW_HEAD = 38;
const ROOT_ID = "xl-sheet";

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
  /** Options of this question that are struck through. */
  struck: string[];
  onStrike: (option: string) => void;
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
  const [cursor, setCursor] = useState({ row: 0, col: 0 });
  const [zoom, setZoom] = useState(100);
  const [menu, setMenu] = useState<{ x: number; y: number; row: string } | null>(null);

  // A new question or tab starts at the top, as a fresh sheet would.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [p.index, p.tab]);

  // The right-click menu closes like any other: a press elsewhere, Escape, or the sheet moving under it.
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e.type === "keydown" ? (e as KeyboardEvent).key === "Escape" : !(e.target as Element).closest?.(".xl-menu")) setMenu(null);
    };
    const events = ["mousedown", "keydown", "wheel"] as const;
    events.forEach((name) => document.addEventListener(name, close));
    return () => events.forEach((name) => document.removeEventListener(name, close));
  }, [menu]);

  const rows = p.tab === "summary" ? summaryRows(p) : questionRows(p);
  const filler = Math.max(gridSize(p.total) - rows.length, 12);
  const current = rows[cursor.row]?.[(["a", "b", "c", "d"] as const)[cursor.col]];

  return (
    <div ref={root} id={ROOT_ID} className="xl-app" tabIndex={-1} role="application" aria-label="Sheet view of the practice session">
      <TitleBar onClose={p.onClose} />
      <Ribbon strike={rows[cursor.row]?.strike ?? null} />
      <div className="xl-formula">
        <div className="xl-namebox">
          {COLUMNS[cursor.col]}
          {cursor.row + 1} <Icon name="chevron" size={14} />
        </div>
        <div className="xl-fx" aria-hidden>
          <Icon name="cross" size={16} />
          <Icon name="check" size={16} />
          <i>fx</i>
          <Icon name="chevron" size={9} />
        </div>
        <div className="xl-input">
          <span>{current?.text ?? ""}</span>
          <Icon name="chevron" size={14} />
        </div>
      </div>

      <div ref={scroller} className="xl-scroll">
        <table className="xl-grid" style={{ width: ROW_HEAD + WIDTHS.reduce((a, b) => a + b, 0), zoom: zoom / 100 }}>
          <colgroup>
            <col style={{ width: ROW_HEAD }} />
            {WIDTHS.map((w, i) => (
              <col key={i} style={{ width: w }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th aria-hidden />
              {COLUMNS.map((c, i) => (
                <th key={c} scope="col" className={i === cursor.col ? "on" : undefined}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...rows, ...Array.from({ length: filler }, (_, i): SheetRow => ({ key: `empty${i}` }))].map((row, r) => (
              <tr key={rowKey(row, r)} className={row.strike?.on ? "struck" : undefined}>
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
                      onContextMenu={(e) => {
                        if (!row.strike) return;
                        e.preventDefault();
                        setCursor({ row: r, col }); // selects the cell without picking the answer
                        setMenu({ x: e.clientX, y: e.clientY, row: row.key });
                      }}
                    >
                      {cell?.onClick ? (
                        // The click is handled by the cell; the button makes it reachable by keyboard. Enter keeps meaning "check / next".
                        <button key={cell.label} type="button" aria-label={cell.label}>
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

      {menu && <CellMenu {...menu} strike={rows.find((r) => r.key === menu.row)?.strike} onClose={() => setMenu(null)} />}

      <div className="xl-sheets" role="tablist" aria-label="Sheets">
        <span className="off" aria-hidden>‹</span>
        <span className="off" aria-hidden>›</span>
        <Icon name="list" />
        <button type="button" role="tab" aria-selected={p.tab === "data"} onClick={() => p.onTab("data")}>
          Sheet1
        </button>
        <button type="button" role="tab" aria-selected={p.tab === "summary"} onClick={() => p.onTab("summary")}>
          Sheet2
        </button>
        <span className="xl-plus" aria-hidden>＋</span>
      </div>
      <div className="xl-status">
        <span role="status">{p.error ?? (p.checking ? "Calculating…" : "Workbook Statistics")}</span>
        {/* The same highlights and term notes as the usual view: select words, then H. Only drawn differently (sheet.css). */}
        <span className="xl-hl">
          <QuestionHighlights key={p.note.questionId} questionId={p.note.questionId} containerId={ROOT_ID} />
        </span>
        <span className="push">
          <span>
            {p.index + 1} of {p.total} records
          </span>
          {p.answeredCount > 0 && (
            <>
              <span>Count: {p.answeredCount}</span>
              <span>Sum: {p.correctCount}</span>
            </>
          )}
          <Icon name="chevron" size={14} />
          <Icon name="keyboard" size={18} />
          <Icon name="help" size={16} />
          <Icon name="feedback" size={16} />
          <span className="zoom">
            <button type="button" onClick={() => setZoom((z) => Math.max(z - 10, 70))} aria-label="Zoom out">
              −
            </button>
            <span className="xl-zoom-box">
              {zoom}% <Icon name="chevron" size={12} />
            </span>
            <button type="button" onClick={() => setZoom((z) => Math.min(z + 10, 150))} aria-label="Zoom in">
              +
            </button>
          </span>
          <Icon name="fit" size={16} />
        </span>
      </div>
    </div>
  );
}

function CellMenu({ x, y, strike, onClose }: { x: number; y: number; strike: SheetRow["strike"]; onClose: () => void }) {
  if (!strike) return null;
  const item = (label: string, act?: () => void, hint?: string) => (
    <button
      type="button"
      role="menuitem"
      disabled={!act}
      onClick={() => {
        act?.();
        onClose();
      }}
    >
      {label}
      {hint && <span>{hint}</span>}
    </button>
  );
  return (
    <div className="xl-menu" role="menu" style={{ left: Math.min(x, window.innerWidth - 230), top: Math.min(y, window.innerHeight - 190) }}>
      {item("Cut")}
      {item("Copy")}
      {item("Paste")}
      <hr />
      {item(strike.on ? "Remove strikethrough" : "Strikethrough", strike.toggle, "Shift+letter")}
      {item("Clear formats", strike.on ? strike.toggle : undefined)}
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
  rows.push({ key: "q", a: { content: q.number, text: String(q.number), className: "center" }, b: {
    content: (
      <>
        <div data-hl-region="q">{md(q.question_text)}</div>
        {need && <div data-hl-skip>{need.trim()}</div>}
      </>
    ),
    text: plain(q.question_text),
  } });
  rows.push({ key: "gap1" });

  const choice = (key: string, name: string, text: string, picked: boolean, right: boolean, pick: () => void, strike?: SheetRow["strike"]): SheetRow => {
    const cell = { onClick: locked ? undefined : pick, label: `${name}: ${plain(text)}${picked ? ", selected" : ""}` };
    const fill = picked ? " fill" : "";
    return {
      key,
      strike,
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
      // once the answer is checked nothing is crossed out any more, as in the usual view
      const strike = locked ? undefined : { on: p.struck.includes(l), toggle: () => p.onStrike(l) };
      rows.push(choice(l, l, option, p.selected.includes(l), correct.includes(l), () => p.onToggle(i), strike));
    });
  }

  rows.push({ key: "gap2" });
  const action = (key: string, text: string, onClick: () => void): SheetRow => ({ key, b: { content: text, text, className: "link", onClick, label: text } });
  if (p.result) {
    const t = p.result.isCorrect ? "TRUE" : "FALSE";
    rows.push({ key: "result", a: { content: "Result", className: "bold" }, b: { content: t, text: t, className: "bold" } });
    if (p.result.explanation) rows.push({ key: "why", a: { content: "Note", className: "bold" }, b: { content: <div data-hl-region="e">{md(p.result.explanation)}</div>, text: plain(p.result.explanation) } });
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
