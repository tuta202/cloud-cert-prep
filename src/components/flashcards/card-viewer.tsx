"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { IconArrowLeft, IconArrowRight } from "@/components/ui/icons";
import { cn } from "@/lib/cn";

export type Sides = { front: React.ReactNode; back: React.ReactNode };

type Props = {
  count: number;
  /** Both sides of card `i`, or null while it is still on its way. */
  card: (i: number) => Sides | null;
  /** Called with the cards about to be shown, so they can be fetched ahead. */
  need?: (indexes: number[]) => void;
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function shuffled(list: number[]) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const face = "col-start-1 row-start-1 min-h-[45dvh] rounded-2xl border border-border p-5 shadow-sm backface-hidden sm:min-h-96 sm:p-8";

/** A round of flashcards: flip, say whether you knew it, and go over the ones you did not. Nothing is recorded. */
export function CardViewer({ count, card, need }: Props) {
  const [order, setOrder] = useState(() => range(count));
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [marks, setMarks] = useState<ReadonlyMap<number, boolean>>(new Map()); // card → knew it
  const [mixed, setMixed] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  const current = order[at];
  const done = at >= order.length;
  const sides = done ? null : card(current);

  useEffect(() => {
    need?.(order.slice(at, at + 6));
  }, [need, order, at]);

  const go = useCallback((to: number) => {
    setFlipped(false);
    setAt(Math.max(0, to));
    // a long card was scrolled: the next one starts at its top
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView();
  }, []);
  const mark = useCallback(
    (knew: boolean) => {
      setMarks((m) => new Map(m).set(current, knew));
      go(at + 1);
    },
    [current, at, go],
  );
  const start = (cards: number[], mix = mixed) => {
    setOrder(mix ? shuffled(cards) : cards);
    setMarks(new Map());
    go(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || done) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, dialog")) return;
      if (e.key === " " || e.key === "Enter") {
        if (target.closest("button, a")) return; // it presses itself
        setFlipped((f) => !f);
      } else if (e.key === "ArrowRight") go(at + 1);
      else if (e.key === "ArrowLeft") go(at - 1);
      else if (e.key === "1") mark(false);
      else if (e.key === "2") mark(true);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, done, go, mark]);

  if (done) {
    const again = order.filter((i) => marks.get(i) === false);
    const knew = order.filter((i) => marks.get(i) === true).length;
    const skipped = order.length - knew - again.length;
    return (
      <Card className="mx-auto max-w-2xl space-y-5 p-8 text-center">
        <p className="text-section font-semibold">Round finished</p>
        <p className="text-meta text-fg-muted" role="status">
          {knew} got it · {again.length} to see again{skipped > 0 && ` · ${skipped} not marked`}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {again.length > 0 && <Button onClick={() => start(again)}>Study the {again.length} again</Button>}
          <Button variant={again.length > 0 ? "secondary" : "primary"} onClick={() => start(range(count))}>
            Start over
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div ref={top} className="mx-auto max-w-3xl scroll-mt-20 space-y-4">
      <div className="flex items-center gap-3">
        <p className="shrink-0 text-meta font-medium tabular-nums" role="status">
          Card {at + 1} of {order.length}
        </p>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2" aria-hidden>
          <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${(at / order.length) * 100}%` }} />
        </div>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={mixed}
          className={cn(mixed && "bg-brand-subtle text-brand-fg")}
          onClick={() => {
            setMixed(!mixed);
            start(range(count), !mixed);
          }}
        >
          Shuffle
        </Button>
      </div>

      {sides ? (
        <div className="perspective-distant">
          {/* a new card is a new element: it shows its front at once, without turning back from the last answer */}
          <div
            key={current}
            data-flipped={flipped}
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("a, button, dialog") || getSelection()?.toString()) return;
              setFlipped((f) => !f);
            }}
            className={cn("grid cursor-pointer transition-transform duration-500 transform-3d motion-reduce:transition-none", flipped && "rotate-y-180")}
          >
            <section aria-label="Question side" inert={flipped} className={cn(face, "bg-surface")}>
              {sides.front}
            </section>
            <section aria-label="Answer side" inert={!flipped} className={cn(face, "rotate-y-180 bg-surface")}>
              {sides.back}
            </section>
          </div>
        </div>
      ) : (
        <Card className="flex min-h-[45dvh] items-center justify-center sm:min-h-96">
          <p className="animate-pulse text-meta text-fg-muted">Loading the card…</p>
        </Card>
      )}

      {/* stays in reach under a long card */}
      <div className="sticky bottom-0 z-10 flex items-center justify-center gap-2 bg-canvas py-2">
        <Button variant="ghost" aria-label="Previous card" disabled={at === 0} onClick={() => go(at - 1)}>
          <IconArrowLeft className="size-4" />
        </Button>
        {flipped ? (
          <>
            <Button variant="secondary" className="min-w-28" onClick={() => mark(false)}>
              Again
            </Button>
            <Button className="min-w-28" onClick={() => mark(true)}>
              Got it
            </Button>
          </>
        ) : (
          <Button className="min-w-58" disabled={!sides} onClick={() => setFlipped(true)}>
            Show answer
          </Button>
        )}
        <Button variant="ghost" aria-label="Next card" onClick={() => go(at + 1)}>
          <IconArrowRight className="size-4" />
        </Button>
      </div>
      <p className="hidden text-center text-label text-fg-muted pointer-fine:block">Space turns the card · ← → move · 1 again · 2 got it</p>
    </div>
  );
}
