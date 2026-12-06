"use client";

import { useEffect, useRef, useState } from "react";
import { Markdown } from "@/components/markdown";

const LIMIT = 260; // px: about ten lines of text before it is folded

/** The explanation of an answer. Long ones are folded behind "Show more" so the result stays easy to scan. */
export function Explanation({ children, className }: { children: string; className?: string }) {
  const content = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(false);
  const [open, setOpen] = useState(false);

  // Images load after the text, so keep measuring.
  useEffect(() => {
    const el = content.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTall(el.offsetHeight > LIMIT + 40));
    ro.observe(el);
    return () => ro.disconnect();
  }, [children]);

  const folded = tall && !open;
  return (
    <div>
      <div className="relative overflow-hidden" style={folded ? { maxHeight: LIMIT } : undefined}>
        <div ref={content}>
          <Markdown className={className}>{children}</Markdown>
        </div>
        {folded && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-linear-to-t from-surface-2 to-transparent" aria-hidden />}
      </div>
      {tall && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="mt-1 inline-flex min-h-8 items-center text-meta font-medium text-fg underline underline-offset-4 transition-colors hover:text-fg-muted"
        >
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
