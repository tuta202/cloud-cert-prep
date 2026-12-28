/** A number field over numbers with some missing (questions held back): `values` is ascending and never empty. */

/** The next number there is from `value`, up or down; `value` itself at the end. */
export function stepValue(values: number[], value: number, direction: 1 | -1): number {
  const next = direction > 0 ? values.find((v) => v > value) : values.findLast((v) => v < value);
  return next ?? value;
}

/** The first number there is at `n` or after it, else the last one. */
export function valueAtOrAfter(values: number[], n: number): number {
  return values.find((v) => v >= n) ?? values[values.length - 1];
}
