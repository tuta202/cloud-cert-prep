import { useSyncExternalStore } from "react";

/** Reading size for questions, options and explanations (not the whole app). Remembered in this browser. */
export const SCALES = [0.8, 0.9, 1, 1.15, 1.3] as const;
const KEY = "examTextScale";

const listeners = new Set<() => void>();
let memory: number | null = null; // used when localStorage is not available (private windows, blocked storage)

function read(): number {
  if (memory !== null) return memory;
  try {
    const v = Number(window.localStorage.getItem(KEY));
    return (SCALES as readonly number[]).includes(v) ? v : 1;
  } catch {
    return 1;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

function write(v: number) {
  memory = v;
  try {
    window.localStorage.setItem(KEY, String(v));
  } catch {
    /* keep the in-memory value */
  }
  listeners.forEach((l) => l());
}

export function useTextScale() {
  const scale = useSyncExternalStore(subscribe, read, () => 1);
  const i = (SCALES as readonly number[]).indexOf(scale);
  return {
    scale,
    canSmaller: i > 0,
    canLarger: i < SCALES.length - 1,
    smaller: () => i > 0 && write(SCALES[i - 1]),
    larger: () => i < SCALES.length - 1 && write(SCALES[i + 1]),
  };
}
