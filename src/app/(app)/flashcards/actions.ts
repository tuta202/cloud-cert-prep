"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** After an import made in the browser, the list of decks has to be read again. */
export async function refreshDecks() {
  revalidatePath("/flashcards");
}

/** Row level security lets a person delete their own decks only. */
export async function deleteDeck(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.from("decks").delete().eq("id", String(formData.get("deckId") ?? ""));
  if (error) throw new Error(`Could not delete the deck: ${error.message}`);
  revalidatePath("/flashcards");
  redirect("/flashcards");
}
