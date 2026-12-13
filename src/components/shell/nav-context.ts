"use client";

import { createContext } from "react";

/** Opens the navigation drawer. The exam screen has no top bar on a narrow screen, so its own header row holds the button. */
export const OpenNavContext = createContext<(() => void) | null>(null);
