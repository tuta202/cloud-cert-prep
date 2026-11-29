/** Vendor slug (exams.provider) -> display name, in the order the dashboard lists them. */
export const PROVIDERS: { slug: string; label: string }[] = [
  { slug: "aws", label: "AWS" },
  { slug: "gcp", label: "Google Cloud" },
  { slug: "microsoft", label: "Microsoft" },
  { slug: "comptia", label: "CompTIA" },
  { slug: "pmi", label: "PMI" },
  { slug: "scrum", label: "Scrum.org" },
  { slug: "istqb", label: "ISTQB" },
  { slug: "nvidia", label: "NVIDIA" },
  { slug: "claude", label: "Claude" },
];

const LABELS = new Map(PROVIDERS.map((p) => [p.slug, p.label]));
export const providerLabel = (slug: string) => LABELS.get(slug) ?? slug.toUpperCase();
export const providerRank = (slug: string) => {
  const i = PROVIDERS.findIndex((p) => p.slug === slug);
  return i === -1 ? PROVIDERS.length : i;
};
