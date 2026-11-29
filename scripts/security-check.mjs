// Black-box access-control test against the LOCAL Supabase stack: `npm run check:security`.
//
// It plays three outsiders using only the public key, as a real attacker calling the API directly would:
//   1. nobody (not signed in), 2. a fresh account with no exam access, 3. a user who has exam X and wants exam Y.
// Every attempt to read questions/answers of an exam the user was not granted, to escalate, or to tamper with an
// attempt must fail. Run it after any change to a migration (RLS, grants, functions).
//
// Test accounts are created in the local database (Admin API) and deleted at the end. It refuses to run against anything
// but localhost, so it can never create accounts on the cloud project.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n").filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]),
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL_ ?? "")) {
  console.error(`Refusing to run: NEXT_PUBLIC_SUPABASE_URL is "${URL_}", not a local Supabase.`);
  process.exit(2);
}
const DB_CONTAINER = process.env.SUPABASE_DB_CONTAINER ?? "supabase_db_cloud-cert-prep";
const sql = (s) =>
  execFileSync("docker", ["exec", "-i", DB_CONTAINER, "psql", "-U", "postgres", "-d", "postgres", "-At", "-F", " ", "-c", s]).toString().trim();

async function call(method, path, { token, body, headers = {} } = {}) {
  const r = await fetch(`${URL_}${path}`, {
    method,
    headers: { apikey: KEY, Authorization: `Bearer ${token ?? KEY}`, "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let json;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: r.status, json };
}

const short = (x) => JSON.stringify(x).slice(0, 160);
const denied = (r) => r.status >= 400;
const emptyOrDenied = (r) => r.status >= 400 || (Array.isArray(r.json) && r.json.length === 0);
let failed = 0;
function check(name, ok, detail) {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  <-- ${short(detail)}`}`);
}
const PATCH = { Prefer: "return=representation" };
const NIL = "00000000-0000-0000-0000-000000000000";

// Self sign-up is switched off, so test accounts are created the way an admin's server does it: through the Admin API
// with the local service key (never printed, and the script refuses to run against anything but localhost).
const SERVICE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
async function signUp(prefix) {
  if (!SERVICE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY (local) is needed in .env.local to create test accounts.");
  const email = `${prefix}-${Date.now()}@example.test`;
  const password = "Test-pass-12345";
  const made = await call("POST", "/auth/v1/admin/users", { token: SERVICE_KEY, body: { email, password, email_confirm: true } });
  if (!made.json.id) throw new Error(`could not create test account: ${short(made)}`);
  const login = await call("POST", "/auth/v1/token?grant_type=password", { body: { email, password } });
  if (!login.json.access_token) throw new Error(`test account could not sign in: ${short(login)}`);
  return { token: login.json.access_token, uid: made.json.id };
}

const created = [];
try {
  const [X, Y] = sql("select id from public.exams where is_published order by code limit 2").split("\n");
  const qY = sql(`select id from public.questions where exam_id='${Y}' and is_active and not needs_review limit 1`);
  if (!X || !Y || !qY) throw new Error("Need at least two published exams with questions in the local database.");

  // ---------------------------------------------------------------- not signed in
  console.log("== Not signed in ==");
  let r = await call("GET", "/rest/v1/questions?select=id&limit=3");
  check("questions: refused or empty", emptyOrDenied(r), r);
  for (const [fn, body] of [
    ["create_attempt", { p_exam_id: X, p_mode: "practice", p_config: {} }],
    ["reveal_question", { p_question_id: qY }],
    ["admin_list_users", {}],
    ["get_my_access", {}],
  ]) {
    r = await call("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`rpc ${fn}: refused`, denied(r), r);
  }

  r = await call("POST", "/auth/v1/signup", { body: { email: `selfsignup-${Date.now()}@example.test`, password: "Test-pass-12345" } });
  check("self sign-up is refused (accounts are created by an admin)", r.status >= 400 && r.json?.error_code === "signup_disabled", r);

  // ---------------------------------------------------------------- account without access
  const A = await signUp("nobody");
  created.push(A.uid);
  const a = (m, p, o = {}) => call(m, p, { token: A.token, ...o });
  console.log("\n== Signed in, no exam access ==");

  r = await a("GET", "/rest/v1/questions?select=id,question_text&limit=5");
  check("questions list is empty", r.status === 200 && r.json.length === 0, r);
  r = await a("GET", `/rest/v1/questions?id=eq.${qY}&select=*`);
  check("known question id: refused or empty", emptyOrDenied(r), r);
  r = await a("GET", `/rest/v1/questions?id=eq.${qY}&select=correct_answers`);
  check("column correct_answers not selectable", denied(r), r);
  r = await a("GET", `/rest/v1/questions?id=eq.${qY}&select=explanation`);
  check("column explanation not selectable", denied(r), r);
  r = await a("GET", "/rest/v1/exams?select=code,questions(question_text,correct_answers)&limit=2");
  check("embed questions through exams: nothing", denied(r) || r.json.every((e) => !e.questions || e.questions.length === 0), r);
  r = await a("GET", "/rest/v1/exam_access?select=*");
  check("exam_access: no rows", r.status === 200 && r.json.length === 0, r);
  r = await a("GET", "/rest/v1/admins?select=*");
  check("admins: not readable", emptyOrDenied(r), r);
  r = await a("GET", "/rest/v1/attempts?select=*");
  check("attempts of other users: none visible", r.status === 200 && r.json.length === 0, r);

  for (const [fn, body] of [
    ["create_attempt", { p_exam_id: X, p_mode: "practice", p_config: {} }],
    ["start_practice", { p_exam_id: X, p_config: {} }],
    ["reveal_question", { p_question_id: qY }],
    ["reveal_answer", { p_attempt_id: NIL, p_question_id: qY }],
    ["check_answer", { p_attempt_id: NIL, p_question_id: qY, p_selected: ["A"] }],
    ["admin_list_users", {}],
    ["admin_get_user", { p_user_id: A.uid }],
    ["admin_set_user_access", { p_user_id: A.uid, p_exam_ids: [X] }],
    ["can_reveal", {}],
  ]) {
    r = await a("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`rpc ${fn}: refused`, denied(r), r);
  }
  for (const [fn, body] of [
    ["admin_log", { p_action: "user_created", p_target_id: A.uid, p_target_email: "x@example.test", p_details: {} }],
    ["admin_list_audit", { p_limit: 5 }],
    ["admin_revoke_sessions", { p_user_id: A.uid }],
  ]) {
    r = await a("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`rpc ${fn}: refused for a non-admin`, denied(r), r);
  }
  r = await a("GET", "/rest/v1/admin_audit?select=*");
  check("admin_audit: not readable", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  r = await a("POST", "/rest/v1/admin_audit", { body: { action: "user_deleted", target_email: "forged@example.test" } });
  check("admin_audit: cannot be written directly (no forged log lines)", denied(r), r);
  r = await a("POST", "/rest/v1/rpc/get_my_access", { body: {} });
  check("get_my_access: not admin, no exams", r.status === 200 && r.json.is_admin === false && r.json.exam_ids.length === 0, r);

  r = await a("POST", "/rest/v1/exam_access", { body: { user_id: A.uid, exam_id: X } });
  check("insert exam_access (self-grant) refused", denied(r), r);
  r = await a("POST", "/rest/v1/admins", { body: { user_id: A.uid } });
  check("insert admins refused", denied(r), r);
  r = await a("PATCH", `/rest/v1/exams?id=eq.${X}`, { body: { is_published: false, title: "pwned" }, headers: PATCH });
  check("update exams refused", emptyOrDenied(r), r);
  r = await a("POST", "/rest/v1/questions", { body: { exam_id: X, number: 99999, question_text: "x", options: ["A. a"], correct_answers: ["A"] } });
  check("insert question refused", denied(r), r);
  r = await a("PATCH", `/rest/v1/questions?id=eq.${qY}`, { body: { is_active: false }, headers: PATCH });
  check("update question refused", emptyOrDenied(r), r);

  // Notes and bookmarks may point at any question id: that must not unlock anything.
  await a("POST", "/rest/v1/question_notes", { body: { user_id: A.uid, question_id: qY, content: "x" } });
  r = await a("POST", "/rest/v1/rpc/reveal_question", { body: { p_question_id: qY } });
  check("a note on the question does not unlock its answer", emptyOrDenied(r), r);
  r = await a("GET", "/rest/v1/question_notes?select=question_id,questions(question_text,correct_answers)");
  check("notes -> questions embed leaks nothing", denied(r) || r.json.every((n) => !n.questions), r);
  await a("POST", "/rest/v1/question_bookmarks", { body: { user_id: A.uid, question_id: qY } });
  r = await a("POST", "/rest/v1/rpc/create_attempt", { body: { p_exam_id: X, p_mode: "practice", p_config: { source: "bookmarked" } } });
  check("bookmark trick cannot start an attempt", denied(r), r);

  r = await a("POST", "/graphql/v1", { body: { query: "{ questionsCollection(first:3){ edges{ node{ id questionText } } } }" } });
  check("GraphQL: questions return nothing", denied(r) || !r.json?.data?.questionsCollection?.edges?.length, r);
  r = await a("POST", "/graphql/v1", { body: { query: "{ questionsCollection(first:3){ edges{ node{ correctAnswers explanation } } } }" } });
  check("GraphQL: answers not queryable", denied(r) || Boolean(r.json?.errors), r);

  const [h, p, sig] = A.token.split(".");
  const claims = JSON.parse(Buffer.from(p, "base64url").toString());
  claims.role = "service_role";
  const forged = `${h}.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.${sig}`;
  r = await call("GET", "/rest/v1/questions?select=correct_answers&limit=1", { token: forged });
  check("forged service_role token rejected", r.status === 401 || r.status === 403, r);

  // ---------------------------------------------------------------- user with exam X only
  const B = await signUp("granted");
  created.push(B.uid);
  sql(`insert into public.exam_access(user_id, exam_id) values ('${B.uid}','${X}')`);
  const b = (m, p2, o = {}) => call(m, p2, { token: B.token, ...o });
  console.log("\n== Has exam X, wants exam Y ==");

  r = await b("GET", "/rest/v1/questions?select=exam_id&limit=2000");
  check("sees questions of X only", r.status === 200 && r.json.length > 0 && r.json.every((q) => q.exam_id === X), { n: r.json.length });
  r = await b("GET", `/rest/v1/questions?id=eq.${qY}&select=id`);
  check("question of Y by id: empty", r.status === 200 && r.json.length === 0, r);
  r = await b("POST", "/rest/v1/rpc/create_attempt", { body: { p_exam_id: Y, p_mode: "practice", p_config: {} } });
  check("create_attempt on Y refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/create_attempt", { body: { p_exam_id: Y, p_mode: "timed", p_config: { showAnswer: true } } });
  check("create_attempt (timed) on Y refused", denied(r), r);

  r = await b("POST", "/rest/v1/rpc/create_attempt", { body: { p_exam_id: X, p_mode: "practice", p_config: { count: 3 } } });
  const att = r.json;
  check("create_attempt on X works (control)", r.status === 200 && typeof att === "string", r);
  const ids = sql(`select unnest(question_ids) from public.attempts where id='${att}'`).split("\n");
  check("attempt holds questions of X only", sql(`select count(*) from public.questions where id in (${ids.map((i) => `'${i}'`).join(",")}) and exam_id<>'${X}'`) === "0", ids);
  r = await b("POST", "/rest/v1/rpc/reveal_answer", { body: { p_attempt_id: att, p_question_id: qY } });
  check("reveal_answer for a Y question through my X attempt refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/check_answer", { body: { p_attempt_id: att, p_question_id: qY, p_selected: ["A"] } });
  check("check_answer for a Y question refused", denied(r), r);
  await b("POST", "/rest/v1/question_notes", { body: { user_id: B.uid, question_id: qY, content: "x" } });
  r = await b("POST", "/rest/v1/rpc/reveal_question", { body: { p_question_id: qY } });
  check("note on a Y question does not unlock it", emptyOrDenied(r), r);
  r = await b("POST", "/rest/v1/rpc/reveal_answer", { body: { p_attempt_id: att, p_question_id: ids[0] } });
  check("reveal_answer on my own exam works (control)", r.status === 200 && r.json.length === 1, r);

  r = await b("POST", "/rest/v1/rpc/create_attempt", { body: { p_exam_id: X, p_mode: "timed", p_config: { count: 3, durationSec: 600, showAnswer: false } } });
  const timed = r.json;
  const tq = sql(`select question_ids[1] from public.attempts where id='${timed}'`);
  r = await b("POST", "/rest/v1/rpc/check_answer", { body: { p_attempt_id: timed, p_question_id: tq, p_selected: ["A"] } });
  check("timed exam: check_answer refused while running", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/reveal_answer", { body: { p_attempt_id: timed, p_question_id: tq } });
  check("timed exam: reveal_answer refused while running", denied(r), r);
  for (const [label, patch] of [
    ["flip showAnswer", { config: { showAnswer: true } }],
    ["mark it submitted", { status: "submitted" }],
    ["extend the deadline", { deadline_at: "2099-01-01T00:00:00Z" }],
    ["swap question_ids", { question_ids: [qY] }],
    ["move it to exam Y", { exam_id: Y }],
  ]) {
    r = await b("PATCH", `/rest/v1/attempts?id=eq.${timed}`, { body: patch, headers: PATCH });
    check(`cannot ${label} by PATCH`, denied(r), r);
  }
  r = await b("POST", "/rest/v1/attempt_answers", { body: { attempt_id: timed, question_id: tq, selected: ["A"], is_correct: true } });
  check("cannot write attempt_answers directly", denied(r), r);

  console.log("\n== Access revoked ==");
  sql(`delete from public.exam_access where user_id='${B.uid}'`);
  r = await b("GET", "/rest/v1/questions?select=id&limit=5");
  check("questions list empty at once", r.status === 200 && r.json.length === 0, r);
  r = await b("POST", "/rest/v1/rpc/reveal_answer", { body: { p_attempt_id: att, p_question_id: ids[0] } });
  check("reveal_answer on an old attempt refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/check_answer", { body: { p_attempt_id: att, p_question_id: ids[0], p_selected: ["A"] } });
  check("check_answer on an old attempt refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/reveal_question", { body: { p_question_id: ids[0] } });
  check("reveal_question refused", emptyOrDenied(r), r);
  r = await b("POST", "/rest/v1/rpc/create_attempt", { body: { p_exam_id: X, p_mode: "practice", p_config: {} } });
  check("create_attempt refused", denied(r), r);
  sql(`insert into public.exam_access(user_id, exam_id) values ('${B.uid}','${X}')`);
  await b("POST", "/rest/v1/rpc/submit_attempt", { body: { p_attempt_id: timed } });
  sql(`delete from public.exam_access where user_id='${B.uid}'`);
  r = await b("POST", "/rest/v1/rpc/reveal_answer", { body: { p_attempt_id: timed, p_question_id: tq } });
  check("answers of a finished exam refused too", denied(r), r);
} finally {
  for (const id of created) {
    try { sql(`delete from auth.users where id='${id}'`); } catch { /* best effort */ }
  }
}

console.log(failed === 0 ? "\nAll checks passed." : `\n${failed} check(s) FAILED.`);
process.exit(failed === 0 ? 0 : 1);
