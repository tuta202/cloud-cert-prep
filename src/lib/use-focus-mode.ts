import { useSyncExternalStore } from "react";

/**
 * Focus mode: the exam screen shows the question and nothing else (no side rail, no top bar). It is a data-focus
 * attribute on <html> that the CSS reacts to, and it is not remembered: every session opens normally. The exam runner
 * owns it and always switches it off when it goes away, so no other page can be left without its navigation.
 */
const ATTR = "data-focus";
const listeners = new Set<() => void>();

const isOn = () => document.documentElement.hasAttribute(ATTR);

export function setFocusMode(on: boolean) {
  if (on === isOn()) return;
  if (on) document.documentElement.setAttribute(ATTR, "");
  else document.documentElement.removeAttribute(ATTR);
  listeners.forEach((l) => l());
}

export const toggleFocusMode = () => setFocusMode(!isOn());

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export const useFocusMode = (): boolean => useSyncExternalStore(subscribe, isOn, () => false);
