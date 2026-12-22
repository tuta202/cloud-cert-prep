"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { NoteText } from "@/components/note-text";
import { Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { deleteHighlights, loadHighlights, saveHighlights, setHighlightNote } from "@/lib/highlight-api";
import { MAX_NOTE, REGIONS, addHighlight, cleanNote, countHighlights, findHighlight, isRegion, joinPieces, makeHighlight, removeHighlights, resolveOffset, sameSpot, withNote, type Highlight, type Region } from "@/lib/highlights";
import { keepOnScreen } from "@/lib/keep-on-screen";
import { noteToPlainText } from "@/lib/note-markdown";
import { createClient } from "@/lib/supabase/client";

const NAME = "question-highlight";
/** A highlight that carries a note is painted a little stronger, so the learner can tell which ones to click. */
const NOTED = "question-highlight-noted";
/** Shown for a moment on the highlight picked from the list, so the eye finds it after the page has scrolled. */
const FLASH = "question-highlight-flash";
/** Text inside these is not the question's own words (formulas are drawn twice, buttons are controls, an image has a button around it). */
const SKIP = ".katex, [data-hl-skip], script, style, button, svg";
const BLOCK = "p, li, h1, h2, h3, h4, h5, h6, pre, td, th, blockquote, figcaption, figure, div";
const BLOCK_TAGS = new Set(BLOCK.split(", ").map((t) => t.toUpperCase()).concat(["UL", "OL", "TABLE", "THEAD", "TBODY", "TR", "SECTION", "ARTICLE", "HR"]));
const REGION_LABEL: Record<Region, string> = { q: "Question", e: "Explanation" };

/** Spaces the HTML source has between block elements are not text the learner sees: only a space between two inline things counts. */
function isLayoutWhitespace(node: Text): boolean {
  if (node.data.trim()) return false;
  if (node.parentElement?.closest("pre")) return false;
  const inline = (s: Node | null) => !!s && (s.nodeType === Node.TEXT_NODE || !BLOCK_TAGS.has((s as Element).tagName));
  return !(inline(node.previousSibling) && inline(node.nextSibling));
}

type Piece = { node: Text; text: string; block: Element | null };
type Painted = { id: string; range: Range };
/** One line of the list. `found`: painted; `hidden`: its block is not on the screen now (the explanation before the answer is checked); `gone`: the passage is no longer in the text. */
type Row = { id: string; r: Region; quote: string; note?: string; state: "found" | "hidden" | "gone" };
type Floating =
  | { kind: "add"; top: number; left: number; r: Region; start: number; end: number; under: number }
  | { kind: "open"; top: number; left: number; rows: { id: string; quote: string; note: string }[] }
  | { kind: "edit"; top: number; left: number; quote: string; text: string; id?: string; draft?: Highlight };

const POPUP_WIDTH = 392;
const popupLeft = (x: number) => Math.max(8, Math.min(window.innerWidth - POPUP_WIDTH, x));
const EDITOR_HEIGHT = 200;
const editorTop = (rect: { top: number; bottom: number }) => (rect.bottom + 8 + EDITOR_HEIGHT <= window.innerHeight ? rect.bottom + 8 : Math.max(8, rect.top - EDITOR_HEIGHT - 8));
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const coarsePointer = () => window.matchMedia("(pointer: coarse)").matches;
const supported = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

function collectPieces(root: Element): Piece[] {
  const out: Piece[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const node = n as Text;
    const parent = node.parentElement;
    if (!parent || !node.data || parent.closest(SKIP) || isLayoutWhitespace(node)) continue;
    out.push({ node, text: node.data, block: parent.closest(BLOCK) });
  }
  return out;
}

function coveredPart(range: Range, node: Text): [number, number] | null {
  const len = node.length;
  const a = range.comparePoint(node, 0);
  const b = range.comparePoint(node, len);
  if (b === -1 || a === 1) return null;
  const from = a === -1 ? range.startOffset : 0;
  const to = b === 1 ? range.endOffset : len;
  return to > from ? [from, to] : null;
}

/** The block (`data-hl-region`) a node is in, with its name; null outside any. */
function regionOf(node: Node | null): { el: Element; r: Region } | null {
  const el = (node instanceof Element ? node : node?.parentElement)?.closest("[data-hl-region]") ?? null;
  const r = el?.getAttribute("data-hl-region");
  return el && isRegion(r) ? { el, r } : null;
}

/**
 * Highlights and term notes on the words of one question and its explanation, kept in the database (so they follow the learner to every
 * device and every session in which the question comes up). Painted with the CSS Custom Highlight API: the question's HTML is not touched.
 * `containerId` is the element that holds the blocks marked `data-hl-region="q"` and `"e"`. Renders the count in the header (a list of
 * them, to jump to one) and the little boxes that float next to the words.
 */
export function QuestionHighlights({ questionId, containerId }: { questionId: string; containerId: string }) {
  const { toast } = useToast();
  const [db] = useState(createClient);
  const [items, setItems] = useState<Highlight[] | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [float, setFloat] = useState<Floating | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [onlyNotes, setOnlyNotes] = useState(false);
  const latest = useRef<Highlight[]>([]);
  const painted = useRef<Painted[]>([]);
  // The last save, so a note on a highlight that was only just made waits until the database has it.
  const pending = useRef<Promise<unknown>>(Promise.resolve());
  const noteBox = useRef<HTMLTextAreaElement>(null);
  const listRoot = useRef<HTMLDivElement>(null);
  const addRef = useRef<(r: Region, start: number, end: number) => void>(() => {});
  const removeRef = useRef<(ids: string[]) => void>(() => {});
  const startNoteRef = useRef<(r: Region, start: number, end: number, at: { top: number; left: number }) => void>(() => {});
  const editNoteRef = useRef<(id: string, at: { top: number; left: number }) => void>(() => {});
  const saveNoteRef = useRef<(f: Extract<Floating, { kind: "edit" }>) => void>(() => {});
  const jumpRef = useRef<(id: string) => void>(() => {});

  useEffect(() => {
    let cancelled = false;
    void loadHighlights(db, questionId).then((list) => {
      if (cancelled || list === null) return;
      latest.current = list;
      setItems(list);
    });
    return () => {
      cancelled = true;
    };
  }, [db, questionId]);

  const update = useCallback((next: Highlight[]) => {
    latest.current = next;
    setItems(next);
  }, []);

  useEffect(() => {
    const root = document.getElementById(containerId);
    if (!root || items === null || !supported()) return;

    const regionEl = (r: Region) => root.querySelector(`[data-hl-region="${r}"]`);
    const textOf = (r: Region) => {
      const el = regionEl(r);
      if (!el) return null;
      const pieces = collectPieces(el);
      return { pieces, ...joinPieces(pieces) };
    };

    // Finding an edited passage costs more than finding an unchanged one, so each answer is kept while the text stays the same.
    const memo = new Map<string, ReturnType<typeof findHighlight>>();
    const memoText = new Map<Region, string>();
    function locate(r: Region, text: string, h: Highlight) {
      if (memoText.get(r) !== text) {
        memoText.set(r, text);
        for (const key of [...memo.keys()]) if (key.startsWith(`${r}:`)) memo.delete(key);
      }
      const key = `${r}:${h.id}`;
      if (!memo.has(key)) memo.set(key, findHighlight(text, h));
      return memo.get(key) ?? null;
    }

    function paint() {
      const next: Painted[] = [];
      const plain: Range[] = [];
      const noted: Range[] = [];
      const list: (Row & { at: number })[] = [];
      const blocks = new Map(REGIONS.map((r) => [r, textOf(r)] as const));
      for (const h of items ?? []) {
        const block = blocks.get(h.r);
        if (!block) {
          list.push({ id: h.id, r: h.r, quote: h.quote, note: h.note, state: "hidden", at: 0 });
          continue;
        }
        const at = locate(h.r, block.text, h);
        const lens = block.pieces.map((p) => p.text.length);
        const s = at && resolveOffset(block.starts, lens, at.start, "start");
        const e = at && resolveOffset(block.starts, lens, at.end, "end");
        if (!at || !s || !e) {
          list.push({ id: h.id, r: h.r, quote: h.quote, note: h.note, state: "gone", at: 0 });
          continue;
        }
        const range = document.createRange();
        range.setStart(block.pieces[s.index].node, s.offset);
        range.setEnd(block.pieces[e.index].node, e.offset);
        next.push({ id: h.id, range });
        list.push({ id: h.id, r: h.r, quote: h.quote, note: h.note, state: "found", at: at.start });
        (h.note ? noted : plain).push(range);
      }
      painted.current = next;
      for (const [name, ranges] of [[NAME, plain], [NOTED, noted]] as const) {
        if (ranges.length) CSS.highlights.set(name, new Highlight(...ranges));
        else CSS.highlights.delete(name);
      }
      // Reading order: the question, then the explanation; what is not on the screen and what has lost its place after them.
      const rank = (x: Row) => (x.state === "found" ? 0 : x.state === "hidden" ? 1 : 2);
      const sorted = list
        .sort((a, b) => rank(a) - rank(b) || REGIONS.indexOf(a.r) - REGIONS.indexOf(b.r) || a.at - b.at)
        .map<Row>(({ id, r, quote, note, state }) => ({ id, r, quote, state, ...(note ? { note } : {}) }));
      setRows((prev) => (JSON.stringify(prev) === JSON.stringify(sorted) ? prev : sorted));
    }

    // The question's text arrives after the page does, and the explanation only once the answer is checked.
    let repaint = 0;
    const observer = new MutationObserver(() => {
      if (repaint) return;
      repaint = requestAnimationFrame(() => {
        repaint = 0;
        paint();
      });
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });

    function selectionOffsets(): { r: Region; start: number; end: number; rect: DOMRect } | null {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
      const range = sel.getRangeAt(0);
      const block = regionOf(range.commonAncestorContainer);
      if (!block || !root?.contains(block.el)) return null; // across blocks, or outside them (the options, the buttons)
      const pieces = collectPieces(block.el);
      const { text, starts } = joinPieces(pieces);
      let first = -1;
      let from = 0;
      let to = 0;
      pieces.forEach((p, i) => {
        const part = coveredPart(range, p.node);
        if (!part) return;
        if (first < 0) {
          first = i;
          from = starts[i] + part[0];
        }
        to = starts[i] + part[1];
      });
      if (first < 0 || !text.slice(from, to).trim()) return null;
      return { r: block.r, start: from, end: to, rect: range.getBoundingClientRect() };
    }

    function place(rect: { top: number; bottom: number; left: number; width: number }): { top: number; left: number } {
      const below = coarsePointer() || rect.top < 56;
      const top = below ? rect.bottom + 10 : rect.top - 46;
      const left = Math.min(window.innerWidth - 150, Math.max(8, rect.left + rect.width / 2 - 60));
      return { top, left };
    }

    let frame = 0;
    function onSelection() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const sel = selectionOffsets();
        if (sel) setFloat({ kind: "add", ...place(sel.rect), r: sel.r, start: sel.start, end: sel.end, under: editorTop(sel.rect) });
        else setFloat((f) => (f?.kind === "add" ? null : f));
      });
    }

    function onClick(e: MouseEvent) {
      if (!window.getSelection()?.isCollapsed || (e.target as Element).closest("a, button")) return;
      const ids = painted.current
        .filter(({ range }) => Array.from(range.getClientRects()).some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom))
        .map((p) => p.id);
      const found = latest.current
        .filter((h) => ids.includes(h.id))
        .map((h) => ({ id: h.id, quote: h.quote, note: h.note ?? "" }));
      const next: Floating | null = found.length ? { kind: "open", top: e.clientY + 14, left: popupLeft(e.clientX - 60), rows: found } : null;
      // A note being written is not thrown away by a click somewhere else.
      setFloat((f) => (f?.kind === "edit" ? f : next));
    }

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setFloat(null);
      else if ((e.key === "h" || e.key === "H") && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target as Element).closest("input, textarea, select, [contenteditable]")) {
        const sel = selectionOffsets();
        if (sel) {
          e.preventDefault();
          add(sel.r, sel.start, sel.end);
        }
      }
    }

    function commit(h: Highlight) {
      const before = latest.current;
      const after = addHighlight(before, h);
      if (after !== before) {
        update(after);
        pending.current = saveHighlights(db, questionId, [h]).then((error) => {
          if (!error) return;
          update(removeHighlights(latest.current, [h.id]));
          toast(error, "danger");
        });
      }
      window.getSelection()?.removeAllRanges();
      setFloat(null);
    }

    function made(r: Region, start: number, end: number): Highlight | null {
      const block = textOf(r);
      return block ? makeHighlight(r, block.text, start, end) : null;
    }

    function add(r: Region, start: number, end: number) {
      const h = made(r, start, end);
      if (h) commit(h);
    }

    // The note of a highlight that is already saved. It is shown at once; a failed save puts the old note back and says so.
    function setNoteOf(id: string, note: string) {
      const prev = latest.current.find((h) => h.id === id)?.note ?? "";
      if (prev === note) {
        setFloat(null);
        return;
      }
      update(withNote(latest.current, id, note || null));
      pending.current = pending.current
        .catch(() => undefined)
        .then(() => setHighlightNote(db, questionId, id, note))
        .then((error) => {
          if (!error) return;
          update(withNote(latest.current, id, prev || null));
          toast(error, "danger");
        });
      setFloat(null);
    }

    let flashTimer = 0;
    jumpRef.current = (id) => {
      const target = painted.current.find((p) => p.id === id);
      if (!target) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      target.range.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      const flash = new Highlight(target.range);
      flash.priority = 1;
      CSS.highlights.set(FLASH, flash);
      window.clearTimeout(flashTimer);
      flashTimer = window.setTimeout(() => CSS.highlights.delete(FLASH), 1800);
    };

    addRef.current = add;
    startNoteRef.current = (r, start, end, at) => {
      const h = made(r, start, end);
      if (!h) return;
      // The passage is already highlighted: write on that highlight instead of making a second one.
      const same = latest.current.find((x) => sameSpot(x, h));
      window.getSelection()?.removeAllRanges();
      setFloat({ kind: "edit", ...at, quote: (same ?? h).quote, text: same?.note ?? "", ...(same ? { id: same.id } : { draft: h }) });
    };
    editNoteRef.current = (id, at) => {
      const h = latest.current.find((x) => x.id === id);
      if (h) setFloat({ kind: "edit", ...at, quote: h.quote, text: h.note ?? "", id });
    };
    saveNoteRef.current = (f) => {
      const note = cleanNote(f.text);
      if (note === null) return;
      if (f.draft) commit(note ? { ...f.draft, note } : f.draft);
      else if (f.id) setNoteOf(f.id, note);
    };
    removeRef.current = (ids) => {
      const gone = latest.current.filter((h) => ids.includes(h.id));
      update(removeHighlights(latest.current, ids));
      setFloat(null);
      pending.current = pending.current
        .catch(() => undefined)
        .then(() => deleteHighlights(db, questionId, ids))
        .then((error) => {
          if (!error) return;
          update([...latest.current, ...gone].sort((a, b) => a.t - b.t));
          toast(error, "danger");
        });
    };

    paint();
    document.addEventListener("selectionchange", onSelection);
    window.addEventListener("scroll", onSelection, { passive: true });
    window.addEventListener("resize", onSelection);
    root.addEventListener("click", onClick as EventListener);
    document.addEventListener("keydown", onKey);
    const dismiss = (e: MouseEvent) => {
      if (!(e.target as Element).closest("[data-highlight-popup]")) setFloat((f) => (f?.kind === "open" ? null : f));
    };
    document.addEventListener("mousedown", dismiss);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      if (repaint) cancelAnimationFrame(repaint);
      observer.disconnect();
      window.clearTimeout(flashTimer);
      CSS.highlights.delete(FLASH);
      document.removeEventListener("selectionchange", onSelection);
      window.removeEventListener("scroll", onSelection);
      window.removeEventListener("resize", onSelection);
      root.removeEventListener("click", onClick as EventListener);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", dismiss);
      CSS.highlights.delete(NAME);
      CSS.highlights.delete(NOTED);
    };
  }, [containerId, db, items, questionId, toast, update]);

  const editing = float?.kind === "edit";
  useEffect(() => {
    const box = noteBox.current;
    if (!editing || !box) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length); // typing goes after the words that are already there
  }, [editing]);

  useEffect(() => {
    if (!listOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!listRoot.current?.contains(e.target as Node)) setListOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setListOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [listOpen]);

  const counts = countHighlights(items ?? []);
  const only = onlyNotes && counts.noted > 0;
  const shown = only ? rows.filter((r) => r.note) : rows;
  const btn = "h-9 rounded-lg px-3 text-meta font-semibold shadow-lg animate-fade-in";
  const card = "rounded-xl border border-border bg-surface p-3 text-meta shadow-lg animate-fade-in";
  const small = "h-8 rounded-lg px-3 text-meta font-semibold border border-border bg-surface text-fg hover:bg-surface-2";
  return (
    <>
      {counts.total > 0 && (
        <div ref={listRoot} className="relative">
          <button
            type="button"
            onClick={() => setListOpen((o) => !o)}
            aria-haspopup="dialog"
            aria-expanded={listOpen}
            title="Show where they are"
            aria-label={`${plural(counts.total, "highlight")}${counts.noted > 0 ? `, ${counts.noted} with ${counts.noted === 1 ? "a note" : "notes"}` : ""}. Show where they are`}
            className="inline-flex min-h-8 items-center whitespace-nowrap text-left text-meta text-fg-muted underline decoration-dotted underline-offset-4 transition-colors hover:text-fg"
          >
            {plural(counts.total, "highlight")}
            {counts.noted > 0 && <span className="hidden sm:inline">, {counts.noted} with {counts.noted === 1 ? "a note" : "notes"}</span>}
          </button>
          {listOpen && (
            <div ref={keepOnScreen} role="dialog" aria-label="Highlights in this question" className="z-50 rounded-xl border border-border bg-surface p-3 shadow-lg max-sm:fixed max-sm:inset-x-4 max-sm:bottom-24 sm:absolute sm:left-0 sm:top-full sm:mt-2 sm:w-96">
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="text-label font-semibold uppercase tracking-wide text-fg-muted">In this question</p>
                {counts.noted > 0 && (
                  <button
                    type="button"
                    aria-pressed={only}
                    onClick={() => setOnlyNotes(!only)}
                    className={only ? "h-7 rounded-md bg-brand px-2.5 text-label font-semibold text-on-brand" : "h-7 rounded-md bg-surface-2 px-2.5 text-label font-semibold text-fg-muted hover:text-fg"}
                  >
                    Only notes
                  </button>
                )}
              </div>
              <ul className="max-h-[50dvh] space-y-1 overflow-y-auto sm:max-h-80">
                {shown.map((r) => (
                  <li key={r.id} className={r.note ? "rounded-lg border-l-2 border-brand" : "rounded-lg border-l-2 border-transparent"}>
                    <div className="px-2.5 py-1.5">
                      <span className="line-clamp-1 text-meta font-medium text-fg">{r.quote}</span>
                      {r.note && <span className="mt-0.5 line-clamp-2 whitespace-pre-line text-meta text-fg-muted">{noteToPlainText(r.note)}</span>}
                      <span className="mt-1 flex flex-wrap items-center gap-x-3 text-label text-fg-muted">
                        <span>{REGION_LABEL[r.r]}</span>
                        {r.state === "found" && (
                          <button
                            type="button"
                            onClick={() => {
                              setListOpen(false);
                              jumpRef.current(r.id);
                            }}
                            className="font-semibold text-fg underline-offset-2 hover:underline"
                          >
                            Show in text
                          </button>
                        )}
                        {r.state === "hidden" && <span>Check the answer to see it.</span>}
                        {r.state === "gone" && <span>This passage is no longer in the text.</span>}
                        <button type="button" onClick={() => removeRef.current([r.id])} className="font-semibold text-danger-fg underline-offset-2 hover:underline">
                          Remove
                        </button>
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {float && (
        <div
          data-highlight-popup
          className="fixed z-50 w-max"
          style={{ top: float.top, left: float.left }}
          // A long note near the foot of the window would run off it: the box goes above the line that was pressed, and only when there
          // is no room there either does it move up over it.
          ref={(box) => {
            if (!box) return;
            const height = box.offsetHeight;
            const above = float.top - 28 - height;
            const fits = float.top + height <= window.innerHeight - 8;
            box.style.top = `${fits ? float.top : above >= 8 ? above : Math.max(8, window.innerHeight - 8 - height)}px`;
            keepOnScreen(box);
          }}
        >
          {float.kind === "add" && (
            <div className="flex gap-2">
              <button
                type="button"
                title="Highlight (H)"
                // keep the text selected while the button is pressed
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addRef.current(float.r, float.start, float.end)}
                className={`${btn} bg-brand text-on-brand hover:bg-brand-hover`}
              >
                Highlight
              </button>
              <button
                type="button"
                title="Highlight a term and write what it means"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => startNoteRef.current(float.r, float.start, float.end, { top: float.under, left: popupLeft(float.left) })}
                className={`${btn} border border-border bg-surface text-fg hover:bg-surface-2`}
              >
                Add note
              </button>
            </div>
          )}
          {float.kind === "open" && (
            <div className={`${card} ${float.rows.some((r) => r.note) ? "w-96" : "w-72"} max-w-[calc(100vw-1rem)] space-y-3`}>
              {float.rows.map((row) => (
                <div key={row.id} className="space-y-2">
                  {float.rows.length > 1 && <p className="italic text-fg-muted">“{clip(row.quote, 60)}”</p>}
                  {row.note && <NoteText text={row.note} className="max-h-[min(20rem,45dvh)] overflow-y-auto" />}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => editNoteRef.current(row.id, { top: float.top, left: float.left })} className={small}>
                      {row.note ? "Edit note" : "Add note"}
                    </button>
                    <button type="button" onClick={() => removeRef.current([row.id])} className={small}>
                      Remove highlight
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {float.kind === "edit" && (
            <form
              method="post"
              className={`${card} w-96 max-w-[calc(100vw-1rem)] space-y-2`}
              onSubmit={(e) => {
                e.preventDefault();
                saveNoteRef.current(float);
              }}
            >
              <p className="truncate text-label text-fg-muted" title={float.quote}>
                “{clip(float.quote, 80)}”
              </p>
              <Textarea
                ref={noteBox}
                aria-label="Note on the highlighted words"
                rows={6}
                maxLength={MAX_NOTE}
                placeholder="What it means, how it differs from a similar service… (**bold**, `code` and - lists work)"
                value={float.text}
                className="min-h-20 text-meta"
                onChange={(e) => {
                  const text = e.target.value;
                  setFloat((f) => (f?.kind === "edit" ? { ...f, text } : f));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    saveNoteRef.current(float);
                  }
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-label text-fg-muted">
                  {float.text.length}/{MAX_NOTE}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setFloat(null)} className={small}>
                    Cancel
                  </button>
                  <button type="submit" className="h-8 rounded-lg bg-brand px-3 text-meta font-semibold text-on-brand hover:bg-brand-hover">
                    Save
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}
    </>
  );
}
