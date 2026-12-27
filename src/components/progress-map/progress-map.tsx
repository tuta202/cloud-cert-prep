"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { startPractice } from "@/app/(app)/exams/[code]/actions";
import { replaceSessionText } from "@/components/exam-runner/wrong-callout";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { NumberField } from "@/components/ui/number-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/cn";
import { COLORS, countStates, isSoftwareRenderer, nextInState, STATE_LABELS, STATES, weakStretches, type BlockState } from "@/lib/progress-map";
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

export function ProgressMap({ examId, code, numbers, states, positions, open }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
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
        made = createMapScene(el, numbers, { hover: (i, x, y) => setHover(i === null ? null : { i, x, y, flip: x > el.clientWidth / 2 }), pick: setSelected });
        setScene(made);
        setCanFill(document.fullscreenEnabled);
      })
      .catch(() => !gone && setFlat(true));
    return () => {
      gone = true;
      made?.dispose();
      setScene(null);
    };
  }, [numbers]);

  useEffect(() => {
    scene?.paint({ states, hidden, selected, focus });
  }, [scene, states, hidden, selected, focus]);

  const toggle = (s: BlockState) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(s)) next.add(s);
      return next;
    });
  const look = (next: MapView) => {
    setView(next);
    setFocus(null);
    scene?.setView(next);
  };
  const zoomTo = (stretch: { start: number; end: number }) => {
    setFocus(stretch);
    setSelected(nextInState(states, stretch.start - 1 < 0 ? states.length - 1 : stretch.start - 1, "wrong") ?? stretch.start);
    scene?.focus(stretch.start, stretch.end);
  };
  const reset = () => {
    setFocus(null);
    scene?.reset();
  };
  const fill = () => void (document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen());

  const last = numbers[numbers.length - 1];
  const picked = { number: numbers[selected], state: states[selected], position: positions[selected] };
  const tool = "h-8 rounded-md px-2.5 text-label font-medium transition-colors";

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p className="text-meta text-fg-muted">
            <span className="mr-1.5 text-3xl font-semibold tracking-tight text-fg tabular-nums">{answered}</span>
            of {states.length} answered · {percent(answered, states.length)}%
          </p>
          {counts.correct + counts.wrong > 0 && (
            <p className="text-meta text-fg-muted">
              <span className="font-semibold text-fg tabular-nums">{percent(counts.correct, counts.correct + counts.wrong)}%</span> right of those checked
            </p>
          )}
        </div>
        <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
          {shown.map((s) => counts[s] > 0 && <span key={s} style={{ flexGrow: counts[s], background: SWATCH[s] }} />)}
        </div>
        <div className="grid gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Show or hide blocks">
          {shown.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={!hidden.has(s)}
              aria-label={`${STATE_LABELS[s]} ${counts[s]}`}
              title={hidden.has(s) ? "Show on the map" : "Hide on the map"}
              onClick={() => toggle(s)}
              className={cn("flex min-h-10 items-center gap-2 rounded-xl bg-surface-2 px-3 text-left text-label transition-opacity hover:opacity-80", hidden.has(s) && "opacity-45 line-through")}
            >
              <Swatch state={s} />
              <span className="min-w-0 flex-1">{STATE_LABELS[s]}</span>
              <span className="text-meta font-semibold tabular-nums">{counts[s]}</span>
            </button>
          ))}
        </div>
      </Card>

      {weak.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-meta text-fg-muted">Most wrong:</span>
          {weak.map((w) => (
            <button
              key={w.start}
              type="button"
              aria-pressed={focus?.start === w.start}
              onClick={() => (focus?.start === w.start ? reset() : zoomTo(w))}
              className={cn("flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-label transition-colors", focus?.start === w.start ? "border-brand bg-brand-subtle text-brand-fg" : "border-border bg-surface hover:bg-surface-2")}
            >
              Questions {numbers[w.start]}–{numbers[w.end]}
              <span className="flex items-center gap-1 font-semibold tabular-nums">
                <Swatch state="wrong" />
                {w.wrong}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* the stage is also what fills the screen, so its panel is inside it */}
      <div ref={stage} className="group/stage relative overflow-hidden rounded-2xl border border-border [background:radial-gradient(ellipse_at_50%_30%,var(--surface),var(--surface-2))] [&:fullscreen]:overflow-auto [&:fullscreen]:rounded-none [&:fullscreen]:border-0">
        {flat ? (
          <>
            <p className="px-3 pt-3 text-label text-fg-muted">Shown flat: this browser has no graphics card to draw the 3D map with.</p>
            <FlatMap numbers={numbers} states={states} colors={SWATCH} hidden={hidden} focus={focus} selected={selected} onPick={setSelected} />
          </>
        ) : (
          <div ref={host} data-ready={scene ? "3d" : undefined} role="img" aria-label={`3D map of ${numbers.length} questions: ${counts.correct} right, ${counts.wrong} wrong, ${counts.new} not answered`} className="h-[62dvh] min-h-96 w-full md:h-[70dvh] md:group-[:fullscreen]/stage:h-dvh" />
        )}
        {!flat && !scene && <p className="absolute inset-x-0 top-1/3 animate-pulse text-center text-meta text-fg-muted">Building the map…</p>}

        {scene && (
          <div className="absolute right-3 top-3 flex gap-1 rounded-xl border border-border bg-surface/85 p-1 shadow-sm backdrop-blur">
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

        <div className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-border bg-surface p-3", !flat && "md:absolute md:inset-x-3 md:bottom-3 md:rounded-2xl md:border md:bg-surface/90 md:shadow-lg md:backdrop-blur")}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-36 max-md:w-full">
              <NumberField
                aria-label="Question number to select"
                min={numbers[0]}
                max={last}
                value={picked.number}
                onValueChange={(n) => {
                  const i = numbers.indexOf(n);
                  if (i >= 0) {
                    setFocus(null);
                    setSelected(i);
                  }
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
                onClick={() => {
                  setFocus(null);
                  setSelected(nextInState(states, selected, "wrong") ?? selected);
                }}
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
      {!flat && <p className="text-label text-fg-muted">Drag to turn, scroll or pinch to zoom, right-drag or two fingers to move. The first row is at the back; wrong answers stand tallest.</p>}
    </div>
  );
}
