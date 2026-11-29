/** Vendor slug (exams.provider) -> display name, in the order the dashboard lists them. */
export const PROVIDERS: { slug: string; label: string; short: string }[] = [
  { slug: "aws", short: "AWS", label: "AWS" },
  { slug: "gcp", short: "GCP", label: "Google Cloud" },
  { slug: "microsoft", short: "MS", label: "Microsoft" },
  { slug: "comptia", short: "CT", label: "CompTIA" },
  { slug: "pmi", short: "PMI", label: "PMI" },
  { slug: "scrum", short: "SCR", label: "Scrum.org" },
  { slug: "istqb", short: "TST", label: "ISTQB" },
  { slug: "nvidia", short: "NV", label: "NVIDIA" },
  { slug: "claude", short: "CL", label: "Claude" },
];

const LABELS = new Map(PROVIDERS.map((p) => [p.slug, p.label]));
export const providerLabel = (slug: string) => LABELS.get(slug) ?? slug.toUpperCase();
export const providerRank = (slug: string) => {
  const i = PROVIDERS.findIndex((p) => p.slug === slug);
  return i === -1 ? PROVIDERS.length : i;
};
export const providerShort = (slug: string) => PROVIDERS.find((p) => p.slug === slug)?.short ?? slug.slice(0, 3).toUpperCase();

export type Vendor = { slug: string; label: string; short: string; count: number };

/** Vendors that have at least one exam, in display order, with their exam counts. */
export function vendorsOf(exams: { provider: string }[]): Vendor[] {
  const counts = new Map<string, number>();
  for (const e of exams) counts.set(e.provider, (counts.get(e.provider) ?? 0) + 1);
  return [...counts]
    .sort(([a], [b]) => providerRank(a) - providerRank(b) || a.localeCompare(b))
    .map(([slug, count]) => ({ slug, label: providerLabel(slug), short: providerShort(slug), count }));
}
