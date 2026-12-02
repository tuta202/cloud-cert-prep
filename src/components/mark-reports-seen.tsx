"use client";

import { useEffect } from "react";
import { markReportsSeen } from "@/app/(app)/reports/actions";

/** Renders nothing. Once the page is on screen, tells the server the answers were read (which clears the menu badge). */
export function MarkReportsSeen({ when }: { when: boolean }) {
  useEffect(() => {
    if (when) void markReportsSeen();
  }, [when]);
  return null;
}
