"use client";

import { useEffect, useRef } from "react";
import { setFocusMode } from "@/lib/use-focus-mode";

/** One window keydown listener whose handler is always the latest render's. Leaving the exam screen always brings the navigation back. */
export function useExamKeys(onKey: (e: KeyboardEvent) => void) {
  const handler = useRef(onKey);
  useEffect(() => {
    handler.current = onKey;
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => handler.current(e);
    window.addEventListener("keydown", h);
    return () => {
      window.removeEventListener("keydown", h);
      setFocusMode(false);
    };
  }, []);
}
