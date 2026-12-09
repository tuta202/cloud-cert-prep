"use client";

import { useMemo, useSyncExternalStore } from "react";

type Struck = Record<string, string[]>;

const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function read(key: string): string | null {
  if (memory.has(key)) return memory.get(key) ?? null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  memory.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* the crossing-out still works for this visit */
  }
  for (const listener of listeners) listener();
}

function parse(raw: string | null): Struck {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Struck;
  } catch {
    return {};
  }
}

/** Options the person crossed out, per question: a visual aid for working by elimination, kept in this browser for the attempt. */
export function useStruckOptions(attemptId: string) {
  const key = `examStrike:${attemptId}`;
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const struck = useMemo(() => parse(raw), [raw]);

  const toggle = (questionId: string, l: string) => {
    const cur = struck[questionId] ?? [];
    write(key, JSON.stringify({ ...struck, [questionId]: cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l] }));
  };

  return { struck, toggle };
}
