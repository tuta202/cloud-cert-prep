/**
 * Prints the SQL that points every exam at its logo (run it in the SQL editor, or pipe it to psql).
 *   npx tsx scripts/logo-sql.ts https://<project-ref>.supabase.co
 */
import { CATALOG } from "./lib/catalog";
import { logoUrl } from "./lib/logos";

const base = process.argv[2];
if (!base) throw new Error("Usage: logo-sql <supabase project url>");
for (const { code, provider } of Object.values(CATALOG)) {
  console.log(`update public.exams set logo_url = '${logoUrl(base, code, provider)}' where code = '${code.replace(/'/g, "''")}';`);
}
