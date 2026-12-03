// Backup of the data that lives only in the database: `npm run backup` (needs .env.local with the project URL and the service-role key).
//
//   npm run backup                       writes backups/cloud-cert-prep-<date-time>/
//   npm run backup -- --out <folder>     writes there instead (the folder is created)
//
// What you get: one compressed file per table (`<table>.jsonl.gz`, one JSON row per line), the list of accounts (`auth-users.jsonl.gz`:
// id, email, dates and metadata) and a `manifest.json` with the row counts. It reads everything through the API with the service-role key,
// which bypasses every rule, so run it from your own machine only and keep the result private: it holds e-mail addresses, answers,
// notes and the correct answers of every question. `/backups/` is ignored by git.
//
// What it does NOT hold: passwords (the API never gives them out) and the database objects (tables, functions, policies; those are in
// supabase/migrations). So it is the safety copy of the CONTENT: questions you edited in the app, accounts, attempts, notes, goals,
// reports. A full restore of the database, passwords included, needs pg_dump or Supabase's own backups (see docs/operations.md).
import { createWriteStream, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { once } from "node:events";
import { join, resolve } from "node:path";
import { createGzip } from "node:zlib";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const APP = "cloud-cert-prep";
/** Every table of the app and the columns that give each row one fixed place (pages must not overlap or skip). */
const TABLES: { name: string; order: string[] }[] = [
  { name: "exams", order: ["id"] },
  { name: "questions", order: ["id"] },
  { name: "attempts", order: ["id"] },
  { name: "attempt_answers", order: ["attempt_id", "question_id"] },
  { name: "user_question_progress", order: ["user_id", "question_id"] },
  { name: "question_notes", order: ["user_id", "question_id"] },
  { name: "question_bookmarks", order: ["user_id", "question_id"] },
  { name: "exam_access", order: ["user_id", "exam_id"] },
  { name: "exam_goals", order: ["user_id", "exam_id"] },
  { name: "admins", order: ["user_id"] },
  { name: "admin_audit", order: ["id"] },
  { name: "question_revisions", order: ["id"] },
  { name: "question_reports", order: ["id"] },
];
const PAGE = 1000;

type Result = { name: string; rows: number; expected: number | null; bytes: number; ok: boolean; error?: string };

const args = process.argv.slice(2);
const outIdx = args.indexOf("--out");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (the service-role key is in Supabase → Project Settings → API).");
  process.exit(1);
}
if (outIdx >= 0 && !args[outIdx + 1]) {
  console.error("Usage: npm run backup [-- --out <folder>]");
  process.exit(1);
}

const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
const dir = resolve(outIdx >= 0 ? args[outIdx + 1] : join("backups", `${APP}-${stamp}`));
mkdirSync(dir, { recursive: true, mode: 0o700 });

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

/** Writes rows as JSON lines into a gzip file, waiting when the stream is full so memory stays small. */
async function withGzipFile(file: string, fill: (write: (row: unknown) => Promise<void>) => Promise<number>): Promise<{ rows: number; bytes: number }> {
  const out = createWriteStream(file, { mode: 0o600 });
  const gz = createGzip();
  gz.pipe(out);
  try {
    const write = async (row: unknown) => {
      if (!gz.write(`${JSON.stringify(row)}\n`)) await once(gz, "drain");
    };
    const rows = await fill(write);
    gz.end();
    await once(out, "finish");
    return { rows, bytes: statSync(file).size };
  } catch (e) {
    gz.destroy();
    out.destroy();
    rmSync(file, { force: true }); // no half-written file that looks like a backup
    throw e;
  }
}

async function dumpTable(client: SupabaseClient, name: string, order: string[]): Promise<Result> {
  try {
    const head = await client.from(name).select("*", { count: "exact", head: true });
    if (head.error) throw new Error(head.error.message);
    const expected = head.count ?? 0;
    const { rows, bytes } = await withGzipFile(join(dir, `${name}.jsonl.gz`), async (write) => {
      let n = 0;
      // Reads until an empty page, not until a short one: the server may cap a page below PAGE.
      for (;;) {
        let q = client.from(name).select("*");
        for (const c of order) q = q.order(c, { ascending: true });
        const { data, error } = await q.range(n, n + PAGE - 1);
        if (error) throw new Error(error.message);
        if (!data || data.length === 0) break;
        for (const row of data) await write(row);
        n += data.length;
      }
      return n;
    });
    // Rows added while the backup ran make `rows` larger than `expected`; fewer rows means something was skipped.
    return { name, rows, expected, bytes, ok: rows >= expected };
  } catch (e) {
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

async function dumpAccounts(client: SupabaseClient): Promise<Result> {
  const name = "auth-users";
  try {
    const { rows, bytes } = await withGzipFile(join(dir, `${name}.jsonl.gz`), async (write) => {
      let n = 0;
      for (let page = 1; ; page++) {
        const { data, error } = await client.auth.admin.listUsers({ page, perPage: PAGE });
        if (error) throw new Error(error.message);
        if (data.users.length === 0) break;
        for (const u of data.users) {
          await write({ id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, email_confirmed_at: u.email_confirmed_at, banned_until: (u as { banned_until?: string }).banned_until ?? null, app_metadata: u.app_metadata, user_metadata: u.user_metadata });
        }
        n += data.users.length;
      }
      return n;
    });
    return { name, rows, expected: null, bytes, ok: true };
  } catch (e) {
    return { name, rows: 0, expected: null, bytes: 0, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

const results: Result[] = [];
for (const t of TABLES) {
  const r = await dumpTable(db, t.name, t.order);
  results.push(r);
  console.log(`${r.ok ? "ok  " : "FAIL"} ${t.name.padEnd(24)} ${String(r.rows).padStart(8)} rows  ${(r.bytes / 1024).toFixed(0).padStart(7)} KB${r.error ? `  ${r.error}` : r.ok ? "" : `  expected ${r.expected}`}`);
}
const accounts = await dumpAccounts(db);
results.push(accounts);
console.log(`${accounts.ok ? "ok  " : "FAIL"} ${accounts.name.padEnd(24)} ${String(accounts.rows).padStart(8)} rows  ${(accounts.bytes / 1024).toFixed(0).padStart(7)} KB${accounts.error ? `  ${accounts.error}` : ""}`);

const failed = results.filter((r) => !r.ok);
writeFileSync(
  join(dir, "manifest.json"),
  `${JSON.stringify({ app: APP, createdAt: new Date().toISOString(), supabaseHost: new URL(url).hostname, complete: failed.length === 0, tables: results }, null, 2)}\n`,
  { mode: 0o600 },
);
console.log(failed.length === 0 ? `\nBackup complete: ${dir}` : `\n${failed.length} part(s) FAILED, the backup in ${dir} is incomplete: ${failed.map((f) => f.name).join(", ")}`);
process.exit(failed.length === 0 ? 0 : 1);
