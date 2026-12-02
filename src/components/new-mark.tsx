"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";

/**
 * "New" next to an answer the person has not seen. It remembers what it was when the page first showed, because opening
 * the page marks the answers as seen and refreshes the page: the label should stay for as long as they are looking at it.
 */
export function NewMark({ isNew }: { isNew: boolean }) {
  const [wasNew] = useState(isNew);
  return wasNew ? <Badge tone="info">New</Badge> : null;
}
