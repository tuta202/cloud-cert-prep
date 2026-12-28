"use client";

import type { Card } from "@/lib/flashcards";
import { CardViewer } from "./card-viewer";

/** Flashcards of an imported deck. Its text is shown as it is: never as Markdown or HTML. */
export function DeckCards({ cards }: { cards: Card[] }) {
  const side = (text: string) => (
    <div className="flex min-h-[inherit] items-center justify-center">
      <p className="max-w-full whitespace-pre-wrap break-words text-body sm:text-section">{text}</p>
    </div>
  );
  return <CardViewer count={cards.length} card={(i) => ({ front: side(cards[i].front), back: side(cards[i].back) })} />;
}
