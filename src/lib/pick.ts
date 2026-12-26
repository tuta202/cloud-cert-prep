/** The picks after choosing `value`: choosing a picked one takes it back. A full multi-answer question ignores a new one. */
export function togglePick(picked: string[], value: string, required: number): string[] {
  if (picked.includes(value)) return picked.filter((x) => x !== value);
  if (required === 1) return [value];
  return picked.length >= required ? picked : [...picked, value];
}
