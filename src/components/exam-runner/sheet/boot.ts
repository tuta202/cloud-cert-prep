import { SHEET_COOKIE } from "./preference";

/** On <html> while the sheet is on: no view transitions, which would paint the app's own navigation over the sheet (see globals.css). */
export const SHEET_CLASS = "cc-sheet";
/** On <html> from before the first paint of a reloaded session until the runner is there: hides the app's shell and skeletons. */
export const SHEET_BOOT_CLASS = "cc-sheet-boot";

/** Runs in <head>, before anything is drawn. Only the session screen itself (not its results page). */
export const sheetBootScript = `if(/(?:^|; )${SHEET_COOKIE}=1/.test(document.cookie)&&/^\\/attempts\\/[^/]+\\/?$/.test(location.pathname))document.documentElement.classList.add("${SHEET_CLASS}","${SHEET_BOOT_CLASS}")`;
