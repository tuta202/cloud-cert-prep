import { cn } from "@/lib/cn";
import { STATE_LABELS, type BlockState } from "@/lib/progress-map";

type Props = {
  numbers: number[];
  states: BlockState[];
  colors: Record<BlockState, string>;
  hidden: ReadonlySet<BlockState>;
  focus: { start: number; end: number } | null;
  selected: number;
  onPick: (i: number) => void;
};

/** The map without 3D, for a browser with no graphics card: one square per question, the same rows and colours. */
export function FlatMap({ numbers, states, colors, hidden, focus, selected, onPick }: Props) {
  return (
    <div
      data-ready="flat"
      className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-0.5 p-3 md:grid-cols-[repeat(40,minmax(0,1fr))] md:pt-4"
      // one handler for all squares; the keyboard picks a question with the number field below
      onClick={(e) => {
        const i = (e.target as HTMLElement).dataset.i;
        if (i !== undefined) onPick(Number(i));
      }}
    >
      {numbers.map((n, i) => (
        <button
          key={n}
          type="button"
          tabIndex={-1}
          data-i={i}
          title={`Question ${n} · ${STATE_LABELS[states[i]]}`}
          aria-label={`Question ${n}, ${STATE_LABELS[states[i]]}`}
          aria-pressed={i === selected}
          className={cn("aspect-square rounded-[3px]", i === selected && "ring-2 ring-fg", (hidden.has(states[i]) || (focus && (i < focus.start || i > focus.end))) && "opacity-20")}
          style={{ background: colors[states[i]] }}
        />
      ))}
    </div>
  );
}
