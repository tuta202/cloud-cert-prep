import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DeckCards } from "@/components/flashcards/deck-cards";
import { DeckExport } from "@/components/flashcards/export-buttons";
import { Card } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { Card as FlashCard } from "@/lib/flashcards";
import { deleteDeck } from "../../actions";

export const metadata = { title: "Deck" };

async function Deck({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const supabase = await createClient();
  // Row level security: someone else's deck is simply not there.
  const { data: deck, error } = await supabase.from("decks").select("id, name, card_count").eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load the deck: ${error.message}`);
  if (!deck) notFound();
  const pages = await Promise.all(
    Array.from({ length: Math.ceil(deck.card_count / 1000) }, (_, n) =>
      supabase.from("deck_cards").select("front, back").eq("deck_id", deck.id).order("position").range(n * 1000, n * 1000 + 999),
    ),
  );
  const cards: FlashCard[] = pages.flatMap((p) => {
    if (p.error) throw new Error(`Could not load the deck: ${p.error.message}`);
    return p.data;
  });

  return (
    <div className="space-y-6">
      <PageHeader title={deck.name} description={`${cards.length} ${cards.length === 1 ? "card" : "cards"}`} />
      <DeckCards key={deck.id} cards={cards} />
      <Card className="mx-auto flex max-w-3xl flex-wrap items-start justify-between gap-4 p-4">
        <DeckExport name={deck.name} cards={cards} />
        <form action={deleteDeck}>
          <input type="hidden" name="deckId" value={deck.id} />
          <ConfirmSubmit variant="secondary" size="sm" title="Delete this deck?" description={`“${deck.name}” and its ${cards.length} cards are removed for good.`} confirmLabel="Delete deck">
            Delete deck
          </ConfirmSubmit>
        </form>
      </Card>
    </div>
  );
}

export default function DeckPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="space-y-4" aria-busy="true" aria-label="Loading"><Skeleton className="h-8 w-56" /><Skeleton className="mx-auto h-96 max-w-3xl rounded-2xl" /></div>}>
      <Deck {...props} />
    </Suspense>
  );
}
