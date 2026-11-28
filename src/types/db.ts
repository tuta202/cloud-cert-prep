export type Provider = "aws" | "gcp" | "azure";

export type Exam = {
  id: string;
  code: string;
  provider: Provider;
  title: string;
  question_count: number;
  default_duration_min: number;
  default_question_total: number;
  pass_percent: number;
};

/** Question as readable by clients (no answers). */
export type Question = {
  id: string;
  number: number;
  question_text: string;
  options: string[];
  answer_count: number;
};

export type AnswerState = { selected: string[]; isCorrect: boolean | null; flagged: boolean };

export type Reveal = { correct_answers: string[]; explanation: string };

export const QUESTION_COLUMNS = "id, number, question_text, options, answer_count";
export const letter = (i: number) => String.fromCharCode(65 + i);
