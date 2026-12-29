"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { startPractice } from "@/app/(app)/exams/[code]/actions";
import { replaceSessionText } from "@/components/exam-runner/wrong-callout";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { NumberField } from "@/components/ui/number-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/client";
import { COLORS, countStates, islandRange, isSoftwareRenderer, nextInState, previewText, STATE_LABELS, STATES, weakStretches, type BlockState } from "@/lib/progress-map";
import { FlatMap } from "./flat-map";
import type { createMapScene, MapView } from "./scene";

const NEW_SWATCH = "color-mix(in srgb, var(--fg-subtle) 30%, var(--surface))";
const SWATCH: Record<BlockState, string> = { ...COLORS, new: NEW_SWATCH };

function Swatch({ state }: { state: BlockState }) {
  return <span aria-hidden className="size-3 shrink-0 rounded-[4px]" style={{ background: SWATCH[state] }} />;
}

/** Whether a graphics card draws WebGL here. Asked before three.js is downloaded. */
function hasGraphicsCard() {
  const gl = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  if (!gl) return false;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return !isSoftwareRenderer(name);
}

export type OpenSession = { id: string; current_index: number; total: number } | null;

type Props = {
  examId: string;
  code: string;
  numbers: number[]; // question numbers, ascending; one block each
  states: BlockState[];
  positions: (number | null)[]; // place (from 1) of each question in the open practice session
  open: OpenSession;
};

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

/** The first lines of the selected question, fetched when the selection rests on it. Row level security decides what may be read. */
function useQuestionText(examId: string, number: number) {
  const [texts, setTexts] = useState<Record<number, string>>({});
  const [missing, setMissing] = useState<number | null>(null);
  const asked = useRef(new Set<number>());

  useEffect(() => {
    if (asked.current.has(number)) return;
    const timer = setTimeout(async () => {
      asked.current.add(number);
      const { data } = await createClient().from("questions").select("question_text").eq("exam_id", examId).eq("number", number).eq("needs_review", false).limit(1).maybeSingle();
      if (data) setTexts((prev) => ({ ...prev, [number]: previewText(data.question_text) }));
      else {
        asked.current.delete(number); // ask again next time
        setMissing(number);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [examId, number]);

  return texts[number] ?? (missing === number ? "Could not load the text of this question." : "Loading the question…");
}

export function ProgressMap({ examId, code, numbers, states, positions, open }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const stats = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [scene, setScene] = useState<ReturnType<typeof createMapScene> | null>(null);
  const [flat, setFlat] = useState(false); // no 3D here: a grid instead
  const [canFill, setCanFill] = useState(false);
  const [view, setView] = useState<MapView>("3d");
  const [hidden, setHidden] = useState<ReadonlySet<BlockState>>(new Set());
  const [focus, setFocus] = useState<{ start: number; end: number } | null>(null);
  // starts where the open session stands, else at the first question
  const [selected, setSelected] = useState(() => Math.max(0, open ? positions.indexOf(open.current_index + 1) : 0));
  const [hover, setHover] = useState<{ i: number; x: number; y: number; flip: boolean } | null>(null);
  const counts = useMemo(() => countStates(states), [states]);
  const weak = useMemo(() => weakStretches(states), [states]);
  const shown = STATES.filter((s) => s !== "answered" || counts.answered > 0);
  const answered = states.length - counts.new;
  const columns = flat ? "sm:grid-cols-3" : "sm:max-lg:grid-cols-3"; // side by side wherever the figures span the page

  // a selection outside the island being looked at takes the view with it
  const select = useCallback(
    (i: number) => {
      setSelected(i);
      setFocus((f) => (f && (i < f.start || i > f.end) ? islandRange(i, numbers.length) : f));
    },
    [numbers.length],
  );

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let made: ReturnType<typeof createMapScene> | null = null;
    let gone = false;
    Promise.resolve()
      .then(async () => {
        if (!hasGraphicsCard()) throw new Error("no graphics card");
        const { createMapScene } = await import("./scene");
        if (gone) return;
        // on a wide screen the figures and the panel float over the canvas: the map is framed beside and above them
        const inset = () => {
          const floating = window.matchMedia("(min-width: 1024px)").matches;
          return {
            left: floating ? (stats.current?.offsetWidth ?? 0) + 40 : 8,
            right: floating ? 16 : 8,
            top: 56,
            bottom: floating ? (panel.current?.offsetHeight ?? 0) + 24 : 8,
          };
        };
        made = createMapScene(
          el,
          numbers,
          {
            hover: (i, x, y) => setHover(i === null ? null : { i, x, y, flip: x > el.clientWidth / 2 }),
            pick: select,
            pickIsland: (start, end) => {
              setFocus({ start, end });
              const wrong = states.slice(start, end + 1).indexOf("wrong");
              setSelected(start + Math.max(0, wrong));
            },
          },
          inset,
        );
        setScene(made);
        setCanFill(document.fullscreenEnabled);
      })
      .catch(() => !gone && setFlat(true));
    return () => {
      gone = true;
      made?.dispose();
      setScene(null);
    };
  }, [numbers, states, select]);

  useEffect(() => {
    scene?.paint({ states, hidden, selected, focus });
  }, [scene, states, hidden, selected, focus]);

  // the camera follows the view and the run in focus, also in a scene that has just been made again (a return to the page)
  useEffect(() => {
    scene?.look(view, focus);
  }, [scene, view, focus]);

  const toggle = (s: BlockState) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(s)) next.add(s);
      return next;
    });
  const look = (next: MapView) => {
    setView(next);
    setFocus(null);
    scene?.look(next, null); // also when nothing changed: the camera may have been turned by hand
  };
  const zoomTo = (stretch: { start: number; end: number }) => {
    setFocus(stretch);
    setSelected(nextInState(states, stretch.start - 1 < 0 ? states.length - 1 : stretch.start - 1, "wrong") ?? stretch.start);
    host.current?.scrollIntoView({ block: "nearest" }); // on a narrow screen the list is below the map
  };
  const reset = () => {
    setFocus(null);
    scene?.look(view, null);
  };
  const fill = () => void (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen());

  const last = numbers[numbers.length - 1];
  const picked = { number: numbers[selected], state: states[selected], position: positions[selected] };
  const text = useQuestionText(examId, picked.number);
  const tool = "h-8 rounded-md px-2.5 text-label font-medium transition-colors";

  return (
    <div className="space-y-3">
      {/* the stage is also what fills the screen, so everything that floats over the map is inside it */}
      <div ref={stage} className="group/stage relative flex flex-col overflow-hidden rounded-2xl border border-border [background:radial-gradient(ellipse_at_50%_30%,var(--surface),var(--surface-2))] [&:fullscreen]:overflow-auto [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
        <aside
          ref={stats}
          aria-label="Progress"
          className={cn("space-y-3 border-border bg-surface p-4", flat ? "border-b" : "max-lg:order-last max-lg:border-t lg:absolute lg:left-3 lg:top-3 lg:z-10 lg:max-h-[calc(100%-1.5rem)] lg:w-56 lg:overflow-y-auto lg:rounded-2xl lg:border lg:bg-surface/95 lg:shadow-lg xl:w-64")}
        >
          <div>
            <p className="text-meta text-fg-muted">
              <span className="mr-1.5 text-3xl font-semibold tracking-tight text-fg tabular-nums">{answered}</span>
              of {states.length} answered
            </p>
            <p className="text-label text-fg-muted">
              {percent(answered, states.length)}% done{counts.correct + counts.wrong > 0 && ` · ${percent(counts.correct, counts.correct + counts.wrong)}% right of those checked`}
            </p>
          </div>
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {shown.map((s) => counts[s] > 0 && <span key={s} style={{ flexGrow: counts[s], background: SWATCH[s] }} />)}
          </div>
          <div className={cn("grid gap-1.5", columns)} role="group" aria-label="Show or hide blocks">
            {shown.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={!hidden.has(s)}
                aria-label={`${STATE_LABELS[s]} ${counts[s]}`}
                title={hidden.has(s) ? "Show on the map" : "Hide on the map"}
                onClick={() => toggle(s)}
                className={cn("flex min-h-9 items-center gap-2 rounded-lg bg-surface-2 px-2.5 text-left text-label transition-opacity hover:opacity-80", hidden.has(s) && "opacity-45 line-through")}
              >
                <Swatch state={s} />
                <span className="min-w-0 flex-1">{STATE_LABELS[s]}</span>
                <span className="text-meta font-semibold tabular-nums">{counts[s]}</span>
              </button>
            ))}
          </div>
          {weak.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-label font-medium text-fg-muted">Most wrong</p>
              <div className={cn("grid gap-1.5", columns)}>
                {weak.map((w) => (
                  <button
                    key={w.start}
                    type="button"
                    aria-pressed={focus?.start === w.start}
                    onClick={() => (focus?.start === w.start ? reset() : zoomTo(w))}
                    className={cn("flex min-h-9 items-center justify-between gap-2 rounded-lg border px-2.5 text-label transition-colors", focus?.start === w.start ? "border-brand bg-brand-subtle text-brand-fg" : "border-border hover:bg-surface-2")}
                  >
                    Questions {numbers[w.start]}–{numbers[w.end]}
                    <span className="flex items-center gap-1 font-semibold tabular-nums">
                      <Swatch state="wrong" />
                      {w.wrong}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {focus && (
            <Link href={`/flashcards/exam/${encodeURIComponent(code)}?source=range&from=${numbers[focus.start]}&to=${numbers[focus.end]}`} className={buttonClass({ variant: "secondary", size: "sm", className: "w-full" })}>
              Flashcards {numbers[focus.start]}–{numbers[focus.end]}
            </Link>
          )}
        </aside>

        <div className="relative">
          {flat ? (
            <>
              <p className="px-3 pt-3 text-label text-fg-muted">Shown flat: this browser has no graphics card to draw the 3D map with.</p>
              <FlatMap numbers={numbers} states={states} colors={SWATCH} hidden={hidden} focus={focus} selected={selected} onPick={select} />
            </>
          ) : (
            <div ref={host} data-ready={scene ? "3d" : undefined} role="img" aria-label={`3D map of ${numbers.length} questions: ${counts.correct} right, ${counts.wrong} wrong, ${counts.new} not answered`} className="h-[62dvh] min-h-96 w-full scroll-mt-20 lg:h-[max(30rem,calc(100dvh-11rem))] lg:group-[:fullscreen]/stage:h-dvh" />
          )}
          {!flat && !scene && <p className="absolute inset-x-0 top-1/3 animate-pulse text-center text-meta text-fg-muted">Building the map…</p>}

          {scene && (
            <div className="absolute right-3 top-3 flex gap-1 rounded-xl border border-border bg-surface/95 p-1 shadow-sm">
              {(["3d", "top"] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => look(v)} className={cn(tool, view === v ? "bg-brand text-on-brand" : "text-fg-muted hover:bg-surface-2")}>
                  {v === "3d" ? "3D" : "Top"}
                </button>
              ))}
              <button type="button" onClick={reset} className={cn(tool, "text-fg-muted hover:bg-surface-2")}>Reset</button>
              {canFill && <button type="button" onClick={fill} className={cn(tool, "text-fg-muted hover:bg-surface-2")}>Full screen</button>}
            </div>
          )}

          {hover && (
            <p
              className="pointer-events-none absolute z-10 flex items-center gap-2 whitespace-nowrap rounded-xl border border-border bg-surface px-3 py-2 text-label shadow-xl"
              style={{ left: hover.x + (hover.flip ? -16 : 16), top: hover.y + 16, transform: hover.flip ? "translateX(-100%)" : undefined }}
            >
              <Swatch state={states[hover.i]} />
              <span className="font-semibold">Question {numbers[hover.i]}</span>
              <span className="text-fg-muted">{STATE_LABELS[states[hover.i]]}</span>
            </p>
          )}

        </div>

        <div ref={panel} className={cn("space-y-2 border-t border-border bg-surface p-3", !flat && "lg:absolute lg:bottom-3 lg:left-[15.5rem] lg:right-3 lg:z-10 lg:rounded-2xl lg:border lg:bg-surface/95 lg:shadow-lg xl:left-[17.5rem]")}>
          {/* a fixed room for two lines: the map does not move when the text arrives */}
          <p className="line-clamp-2 min-h-[2lh] text-meta">{text}</p>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-36 max-md:w-full">
                <NumberField
                  aria-label="Question number to select"
                  min={numbers[0]}
                  max={last}
                  values={numbers}
                  value={picked.number}
                  onValueChange={(n) => {
                    const i = numbers.indexOf(n);
                    if (i >= 0) select(i);
                  }}
                />
              </div>
              <p className="flex items-center gap-2 text-meta" role="status">
                <Swatch state={picked.state} />
                <span className="font-semibold">Question {picked.number}</span>
                <span className="text-fg-muted">{STATE_LABELS[picked.state]}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {counts.wrong > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => select(nextInState(states, selected, "wrong") ?? selected)}
                >
                  Next wrong
                </Button>
              )}
              {open && picked.position !== null ? (
                <Link href={`/attempts/${open.id}?q=${picked.position}`} className={buttonClass({})}>
                  Open in your session
                </Link>
              ) : (
                <form action={startPractice}>
                  <input type="hidden" name="examId" value={examId} />
                  <input type="hidden" name="code" value={code} />
                  <input type="hidden" name="source" value="range" />
                  <input type="hidden" name="from" value={picked.number} />
                  <input type="hidden" name="to" value={last} />
                  {open ? (
                    <ConfirmSubmit title="Replace your session in progress?" description={replaceSessionText(open)} confirmLabel="Start new session">
                      Practice from here
                    </ConfirmSubmit>
                  ) : (
                    <SubmitButton pendingLabel="Starting…">Practice from here</SubmitButton>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
      {!flat && <p className="text-label text-fg-muted">An island holds 100 questions: question 1 is front left, numbers go right, then back. Drag to turn, scroll or pinch to zoom, click an island to fly to it. Gold: all right.</p>}
    </div>
  );
}
