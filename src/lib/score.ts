/**
 * The score of a practice session: the share of the questions the person ANSWERED that they got right. Skipped questions are not
 * wrong answers, so 1 right out of 3 answered is 33%, not 3% of a set of 40. A timed exam keeps the database's own figure (an
 * unanswered question does count against it there, as in the real exam).
 */
export function practiceScore(correct: number, answered: number): number {
  if (answered <= 0) return 0;
  return Math.round((100 * Math.min(correct, answered)) / answered);
}
