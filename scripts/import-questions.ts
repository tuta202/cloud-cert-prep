/**
 * Import an exam JSON file into Supabase.
 *
 *   npm run import:questions -- data/gcp/pca.json --dry-run
 *   npm run import:questions -- data/gcp/pca.json
 *
 * Provider is taken from the parent directory (data/<aws|gcp|azure>/...) or --provider.
 * Idempotent: rows are matched on (exam, source_id) and only written when content_hash changes.
 * Questions missing from the file are soft-hidden (is_active = false), never deleted.
 */
import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SourceFile, buildRows } from "./lib/questions";

const PROVIDERS = ["aws", "gcp", "azure"] as const;
type Provider = (typeof PROVIDERS)[number];

// Real-exam defaults, applied only when an exam is first created (edit in the DB afterwards).
const EXAM_DEFAULTS: Record<string, { duration: number; total: number; pass: number }> = {
  "SAA-C03": { duration: 130, total: 65, pass: 72 },
  "GCP-PCA": { duration: 120, total: 50, pass: 70 },
};

function parseArgs() {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("Usage: import-questions <file.json> [--provider aws|gcp|azure] [--dry-run]");
  const pi = args.indexOf("--provider");
  const provider = (pi >= 0 ? args[pi + 1] : basename(dirname(resolve(file)))) as Provider;
  if (!PROVIDERS.includes(provider)) {
    throw new Error(`Cannot determine provider ("${provider}"). Put the file in data/<aws|gcp|azure>/ or pass --provider.`);
  }
  return { file: resolve(file), provider, dryRun: args.includes("--dry-run") };
}

async function main() {
  const { file, provider, dryRun } = parseArgs();
  const src = SourceFile.parse(JSON.parse(readFileSync(file, "utf8")));
  const { rows, issues } = buildRows(src);
  const code = src.exam.code;
  // Learners only see questions that passed validation, so that is the number the app shows.
  const usableCount = rows.filter((r) => !r.needs_review).length;

  console.log(`${code} (${provider}) — ${rows.length} questions in ${file}`);
  console.log(`${issues.length} flagged needs_review:`);
  issues.forEach((m) => console.log(`  - ${m}`));

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    if (dryRun) {
      console.log("\n(dry run, no Supabase credentials: validation only)");
      return;
    }
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. in .env.local).");
  }
  const db = createClient(url, key, { auth: { persistSession: false } });

  // 1. Exam: insert with defaults once, afterwards only refresh title and count.
  const d = EXAM_DEFAULTS[code];
  const { data: existingExam, error: e1 } = await db.from("exams").select("id").eq("code", code).maybeSingle();
  if (e1) throw e1;
  let examId = existingExam?.id as string | undefined;
  if (!dryRun) {
    if (!examId) {
      const { data, error } = await db
        .from("exams")
        .insert({
          code, provider, title: src.exam.title, question_count: usableCount,
          ...(d && { default_duration_min: d.duration, default_question_total: d.total, pass_percent: d.pass }),
        })
        .select("id").single();
      if (error) throw error;
      examId = data.id;
    } else {
      const { error } = await db.from("exams").update({ title: src.exam.title, question_count: usableCount }).eq("id", examId);
      if (error) throw error;
    }
  }

  // 2. Diff against what is stored.
  const existing = new Map<string, { hash: string; active: boolean }>();
  if (examId) {
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db
        .from("questions").select("source_id, content_hash, is_active")
        .eq("exam_id", examId).range(from, from + 999);
      if (error) throw error;
      data.forEach((r) => existing.set(r.source_id, { hash: r.content_hash, active: r.is_active }));
      if (data.length < 1000) break;
    }
  }
  const inFile = new Set(rows.map((r) => r.source_id));
  const toWrite = rows.filter((r) => {
    const e = existing.get(r.source_id);
    return !e || e.hash !== r.content_hash || !e.active;
  });
  const added = toWrite.filter((r) => !existing.has(r.source_id)).length;
  const toHide = [...existing].filter(([id, e]) => e.active && !inFile.has(id)).map(([id]) => id);
  console.log(`\nadd ${added} · update ${toWrite.length - added} · hide ${toHide.length} · unchanged ${rows.length - toWrite.length}`);

  if (dryRun) return console.log("(dry run, nothing written)");

  // 3. Write in batches.
  for (let i = 0; i < toWrite.length; i += 500) {
    const batch = toWrite.slice(i, i + 500).map((r) => ({ ...r, exam_id: examId, updated_at: new Date().toISOString() }));
    const { error } = await db.from("questions").upsert(batch, { onConflict: "exam_id,source_id" });
    if (error) throw error;
    console.log(`  upserted ${Math.min(i + 500, toWrite.length)}/${toWrite.length}`);
  }
  for (let i = 0; i < toHide.length; i += 200) {
    const { error } = await db.from("questions").update({ is_active: false })
      .eq("exam_id", examId!).in("source_id", toHide.slice(i, i + 200));
    if (error) throw error;
  }
  console.log("done.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
