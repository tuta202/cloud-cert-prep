"use client";

import { useEffect, useState } from "react";

/** Options the person crossed out, per question: a visual aid for working by elimination, kept in this browser for the attempt. */
export function useStruckOptions(attemptId: string) {
  const key = `examStrike:${attemptId}`;
  const [struck, setStruck] = useState<Record<string, string[]>>({});

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage only exists after the first paint
      if (raw) setStruck(JSON.parse(raw) as Record<string, string[]>);
    } catch {
      /* storage unavailable or damaged: start without crossed-out options */
    }
  }, [key]);

  const toggle = (questionId: string, l: string) => {
    const cur = struck[questionId] ?? [];
    const next = { ...struck, [questionId]: cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l] };
    setStruck(next);
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* the crossing-out still works for this visit */
    }
  };

  return { struck, toggle };
}
