// `npm run backup [-- --out <folder>]`: every table and the account list as gzipped JSON lines. Uses the service-role key, which bypasses every rule: run it on your own machine and keep the result private. No passwords and no schema (a full restore is in docs/operations.md).
import { dumpAccounts, dumpTable, startBackup } from "./lib/backup-kit.mjs";

/** Every table of the app and the columns that give each row one fixed place (pages must not overlap or skip). */
const TABLES: { name: string; order: string[] }[] = [
  { name: "exams", order: ["id"] },
  { name: "questions", order: ["id"] },
  { name: "attempts", order: ["id"] },
  { name: "attempt_answers", order: ["attempt_id", "question_id"] },
  { name: "user_question_progress", order: ["user_id", "question_id"] },
  { name: "question_notes", order: ["user_id", "question_id"] },
  { name: "question_bookmarks", order: ["user_id", "question_id"] },
  { name: "question_highlights", order: ["user_id", "question_id"] },
  { name: "decks", order: ["id"] },
  { name: "deck_cards", order: ["deck_id", "position"] },
  { name: "exam_access", order: ["user_id", "exam_id"] },
  { name: "exam_goals", order: ["user_id", "exam_id"] },
  { name: "admins", order: ["user_id"] },
  { name: "admin_audit", order: ["id"] },
  { name: "question_revisions", order: ["id"] },
  { name: "question_reports", order: ["id"] },
];
const { dir, db, run, finish } = startBackup("cloud-cert-prep", "npm run backup [-- --out <folder>]");
for (const t of TABLES) await run(dumpTable(db, dir, t.name, t.order));
await run(dumpAccounts(db, dir));
finish();
