import { useEffect, useRef } from "react";
import { SHEET_BOOT_CLASS, SHEET_CLASS } from "./boot";
import { WORKBOOK_NAME } from "./preference";

/** A plain sheet of cells, drawn here (no product's own icon). */
const ICON =
  "data:image/svg+xml," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="3" y="3" width="26" height="26" rx="4" fill="#107c41"/><path d="M8 11h16M8 16h16M8 21h16M16 8v16" stroke="#fff" stroke-width="2"/></svg>');

/**
 * While the sheet view is on: the browser tab is called and looks like a workbook, the page behind cannot be scrolled or reached
 * with Tab, and nothing of the app keeps the focus. Everything is put back when it goes off.
 */
export function useDisguise() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;

    // after a reload with the view on, the server has already given the workbook's name
    const title = document.title === WORKBOOK_NAME ? "Exam session · CloudCert Prep" : document.title;
    document.title = WORKBOOK_NAME;
    const links = [...document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')];
    const hrefs = links.map((l) => l.href);
    links.forEach((l) => (l.href = ICON));
    // Next puts its own title back when the route refreshes.
    const watch = new MutationObserver(() => {
      if (document.title !== WORKBOOK_NAME) document.title = WORKBOOK_NAME;
    });
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });

    const hidden: HTMLElement[] = [];
    for (let node: HTMLElement = el; node !== document.body && node.parentElement; node = node.parentElement) {
      for (const other of node.parentElement.children) {
        if (other !== node && other instanceof HTMLElement && !other.inert) {
          other.inert = true;
          hidden.push(other);
        }
      }
    }
    const overflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    el.focus();
    document.documentElement.classList.add(SHEET_CLASS);

    return () => {
      watch.disconnect();
      document.documentElement.classList.remove(SHEET_CLASS, SHEET_BOOT_CLASS);
      document.title = title;
      links.forEach((l, i) => (l.href = hrefs[i]));
      hidden.forEach((h) => (h.inert = false));
      document.documentElement.style.overflow = overflow;
    };
  }, []);
  return root;
}
