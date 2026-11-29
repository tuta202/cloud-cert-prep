export type Tint = "yellow" | "green" | "blue" | "pink" | "purple";

/** Static class names so Tailwind can see them. */
export const TINT_BG: Record<Tint, string> = {
  yellow: "bg-tint-yellow",
  green: "bg-tint-green",
  blue: "bg-tint-blue",
  pink: "bg-tint-pink",
  purple: "bg-tint-purple",
};

const BY_PROVIDER: Record<string, Tint> = { aws: "yellow", gcp: "blue", microsoft: "purple", comptia: "pink", pmi: "green", scrum: "yellow", istqb: "blue", nvidia: "green", claude: "pink" };
const ROTATION: Tint[] = ["yellow", "green", "blue", "pink", "purple"];

export function tintFor(provider: string, index = 0): Tint {
  return BY_PROVIDER[provider] ?? ROTATION[index % ROTATION.length];
}
