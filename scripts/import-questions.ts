/**
 * Import question banks into Supabase.
 *
 *   npm run import:questions -- ../data --dry-run     (a folder: every *.json in it)
 *   npm run import:questions -- ../data/pmp.json      (one file)
 *
 * The exam (code, title, vendor) comes from scripts/lib/catalog.ts, keyed by the file name.
 * Idempotent: rows are matched on (exam, source_id) and only written when content_hash changes.
 * Questions missing from the file are soft-hidden (is_active = false), never deleted.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { SourceFile, buildRows } from "./lib/questions";
import { CATALOG, EXAM_DEFAULTS } from "./lib/catalog";

function parseArgs() {
  const args = process.argv.slice(2);
  const target = args.find((a) => !a.startsWith("--"));
  if (!target) throw new Error("Usage: import-questions <file.json | folder> [--dry-run]");
  const path = resolve(target);
  const files = statSync(path).isDirectory()
    ? readdirSync(path).filter((f) => f.endsWith(".json")).sort().map((f) => join(path, f))
    : [path];
  return { files, dryRun: args.includes("--dry-run") };
}

async function main() {
  const { files, dryRun } = parseArgs();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if ((!url || !key) && !dryRun) {
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. in .env.local).");
  }
  const db = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  console.log(`${files.length} file(s)${dryRun ? " (dry run)" : ""}${db ? ` → ${url}` : ""}\n`);

  const totals = { exams: 0, questions: 0, flagged: 0, skipped: 0 };
  for (const file of files) {
    const slug = basename(file, ".json");
    const meta = CATALOG[slug];
    if (!meta) {
      console.log(`- ${slug}: not in scripts/lib/catalog.ts, skipped`);
      totals.skipped++;
      continue;
    }
    const { rows, issues } = buildRows(SourceFile.parse(JSON.parse(readFileSync(file, "utf8"))));
    // Learners only see questions that passed validation, so that is the number the app shows.
    const usable = rows.filter((r) => !r.needs_review).length;
    if (usable === 0) {
      console.log(`- ${meta.code}: no usable questions (${rows.length} in file), skipped`);
      totals.skipped++;
      continue;
    }
    totals.exams++;
    totals.questions += usable;
    totals.flagged += issues.length;
    if (!db || dryRun) {
      console.log(`- ${meta.code}: ${usable} usable, ${issues.length} flagged needs_review`);
      continue;
    }

    // 1. Exam: insert with defaults once, afterwards only refresh title and count.
    const d = EXAM_DEFAULTS[meta.code];
    const { data: existingExam, error: e1 } = await db.from("exams").select("id").eq("code", meta.code).maybeSingle();
    if (e1) throw e1;
    let examId = existingExam?.id as string | undefined;
    if (!examId) {
      const { data, error } = await db
        .from("exams")
        .insert({
          code: meta.code, provider: meta.provider, title: meta.title, question_count: usable,
          // A mock exam cannot be longer than the bank.
          default_question_total: Math.min(d?.total ?? 50, usable),
          ...(d && { default_duration_min: d.duration, pass_percent: d.pass }),
        })
        .select("id").single();
      if (error) throw error;
      examId = data.id;
    } else {
      const { error } = await db.from("exams").update({ title: meta.title, provider: meta.provider, question_count: usable }).eq("id", examId);
      if (error) throw error;
    }

    // 2. Diff against what is stored.
    // A question an admin edited by hand in the app (edited_at is set) belongs to the database from then on: the file
    // is not allowed to overwrite it or hide it, otherwise the next import would quietly undo the fix.
    const existing = new Map<string, { hash: string; active: boolean; edited: boolean }>();
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db
        .from("questions").select("source_id, content_hash, is_active, edited_at")
        .eq("exam_id", examId).range(from, from + 999);
      if (error) throw error;
      data.forEach((r) => existing.set(r.source_id, { hash: r.content_hash, active: r.is_active, edited: r.edited_at !== null }));
      if (data.length < 1000) break;
    }
    const inFile = new Set(rows.map((r) => r.source_id));
    const kept = [...existing].filter(([, e]) => e.edited).length;
    const toWrite = rows.filter((r) => {
      const e = existing.get(r.source_id);
      if (e?.edited) return false;
      return !e || e.hash !== r.content_hash || !e.active;
    });
    const toHide = [...existing].filter(([id, e]) => e.active && !e.edited && !inFile.has(id)).map(([id]) => id);

    // 3. Write in batches.
    for (let i = 0; i < toWrite.length; i += 500) {
      const batch = toWrite.slice(i, i + 500).map((r) => ({ ...r, exam_id: examId, updated_at: new Date().toISOString() }));
      const { error } = await db.from("questions").upsert(batch, { onConflict: "exam_id,source_id" });
      if (error) throw error;
    }
    for (let i = 0; i < toHide.length; i += 200) {
      const { error } = await db.from("questions").update({ is_active: false })
        .eq("exam_id", examId).in("source_id", toHide.slice(i, i + 200));
      if (error) throw error;
    }
    // The number the app shows is what learners can actually see now, which includes questions fixed in the app
    // and leaves out the ones the file would have shown but that are still hidden.
    const { count, error: eCount } = await db
      .from("questions").select("id", { count: "exact", head: true })
      .eq("exam_id", examId).eq("is_active", true).eq("needs_review", false);
    if (eCount) throw eCount;
    if (count !== null) {
      const { error } = await db.from("exams").update({ question_count: count }).eq("id", examId);
      if (error) throw error;
    }
    console.log(
      `- ${meta.code}: ${usable} usable in the file, ${issues.length} flagged · wrote ${toWrite.length}, hid ${toHide.length}` +
        (kept ? ` · kept ${kept} edited in the app` : ""),
    );
  }
  console.log(`\n${totals.exams} exams, ${totals.questions} usable questions, ${totals.flagged} flagged needs_review, ${totals.skipped} file(s) skipped.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
