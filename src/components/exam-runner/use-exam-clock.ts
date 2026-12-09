"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";

/** Seconds left at which to warn. */
const WARN_AT = [600, 300, 60];

/** Countdown from the server deadline, corrected for clock skew between server and browser. Calls `onTimeUp` at zero. */
export function useExamClock({ live, deadlineAt, serverNow, onTimeUp }: { live: boolean; deadlineAt: string | null; serverNow: string; onTimeUp: () => void }) {
  const { toast } = useToast();
  const [remaining, setRemaining] = useState<number | null>(null);
  const announced = useRef<Set<number> | null>(null);
  const timeUp = useRef(onTimeUp);
  useEffect(() => {
    timeUp.current = onTimeUp;
  });

  useEffect(() => {
    if (!live || !deadlineAt) return;
    const offset = Date.parse(serverNow) - Date.now();
    const deadline = Date.parse(deadlineAt);
    const tick = () => {
      const r = Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000));
      setRemaining(r);
      // Said once each (the toast area is a live region, so screen readers hear it); already past on open: stay quiet.
      if (announced.current === null) announced.current = new Set(WARN_AT.filter((t) => r <= t));
      else
        for (const t of WARN_AT) {
          if (r <= t && r > 0 && !announced.current.has(t)) {
            announced.current.add(t);
            toast(t === 60 ? "1 minute left." : `${t / 60} minutes left.`, t === 60 ? "danger" : "info");
          }
        }
      if (r === 0) timeUp.current();
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [live, deadlineAt, serverNow, toast]);

  return remaining;
}
