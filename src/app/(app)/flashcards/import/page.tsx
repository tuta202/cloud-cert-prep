import { ImportForm } from "@/components/flashcards/import-form";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Import a deck" };

export default function ImportDeckPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Import a deck" description="From Quizlet, Anki or your own notes. Only you can see it." />
      <ImportForm />
    </div>
  );
}
