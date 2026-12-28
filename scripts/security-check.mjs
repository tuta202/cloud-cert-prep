// `npm run check:security`: black-box access test against the LOCAL stack, as three outsiders with the public key (signed out, no exam access, exam X wanting exam Y). Run it after any change to RLS, grants or functions. It refuses anything but localhost, so it never creates accounts on the cloud.
import { localStack } from "./lib/check-kit.mjs";

const { url, key, sql, call, denied, emptyOrDenied, check, signUp, dropUsers, done } = localStack("supabase_db_cloud-cert-prep");
const PATCH = { Prefer: "return=representation" };
const NIL = "00000000-0000-0000-0000-000000000000";

const created = [];
const restores = []; // questions the editing checks change, put back in `finally`
try {
  const [X, Y] = sql("select id from public.exams where is_published order by code limit 2").split("\n");
  const qY = sql(`select id from public.questions where exam_id='${Y}' and is_active and not needs_review limit 1`);
  if (!X || !Y || !qY) throw new Error("Need at least two published exams with questions in the local database.");

  console.log("== Not signed in ==");
  let r = await call("GET", "/rest/v1/questions?select=id&limit=3");
  check("questions: refused or empty", emptyOrDenied(r), r);
  for (const [fn, body] of [
    ["create_attempt", { p_exam_id: X, p_mode: "practice", p_config: {} }],
    ["reveal_question", { p_question_id: qY }],
    ["admin_list_users", {}],
    ["get_my_access", {}],
    ["report_question", { p_question_id: qY, p_category: "typo", p_message: "x" }],
    ["my_reported_question_ids", {}],
    ["admin_list_reported_questions", { p_status: "open" }],
    ["admin_get_reported_question", { p_question_id: qY }],
    ["admin_resolve_reports", { p_question_id: qY, p_status: "resolved", p_note: "" }],
    ["admin_open_report_count", {}],
    ["admin_get_question_for_edit", { p_question_id: qY }],
    ["admin_update_question", { p_question_id: qY, p_text: "x", p_options: ["A. a", "B. b"], p_correct: ["A"], p_explanation: "" }],
    ["admin_list_question_revisions", { p_question_id: qY }],
    ["my_reports", {}],
    ["my_unseen_report_count", {}],
    ["mark_my_reports_seen", {}],
    ["admin_list_needs_review", {}],
    ["admin_list_question_revisions_page", { p_question_id: qY }],
    ["admin_get_question_revision", { p_question_id: qY, p_revision_id: 1 }],
    ["admin_needs_review_count", {}],
    ["set_exam_goal", { p_exam_id: X, p_exam_date: null, p_daily_target: 3, p_timezone: "UTC" }],
    ["delete_exam_goal", { p_exam_id: X }],
    ["get_dashboard", {}],
    ["my_notes_summary", {}],
    ["list_my_notes", { p_exam_code: "X" }],
    ["my_terms_summary", {}],
    ["list_my_terms", { p_exam_code: "X" }],
    ["add_question_highlights", { p_question_id: qY, p_items: [] }],
    ["remove_question_highlights", { p_question_id: qY, p_ids: [] }],
    ["set_question_highlight_note", { p_question_id: qY, p_id: "x", p_note: "x" }],
    ["study_cards", { p_exam_id: X, p_question_ids: [qY] }],
    ["import_deck", { p_name: "x", p_cards: [{ front: "a", back: "b" }] }],
  ]) {
    r = await call("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`rpc ${fn}: refused`, denied(r), r);
  }

  r = await call("POST", "/auth/v1/signup", { body: { email: `selfsignup-${Date.now()}@example.test`, password: "Test-pass-12345" } });
  check("self sign-up is refused (accounts are created by an admin)", r.status >= 400 && r.json?.error_code === "signup_disabled", r);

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
  r = await a("GET", "/rest/v1/exam_goals?select=*");
  check("exam_goals: nothing visible without goals of my own", r.status === 200 && r.json.length === 0, r);
  r = await a("POST", "/rest/v1/rpc/set_exam_goal", { body: { p_exam_id: X, p_exam_date: null, p_daily_target: 3, p_timezone: "UTC" } });
  check("set_exam_goal on an exam I was not granted: refused", denied(r), r);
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
    ["study_cards", { p_exam_id: Y, p_question_ids: [qY] }],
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
    ["admin_list_reported_questions", { p_status: "open" }],
    ["admin_get_reported_question", { p_question_id: qY }],
    ["admin_resolve_reports", { p_question_id: qY, p_status: "resolved", p_note: "" }],
    ["admin_open_report_count", {}],
    ["admin_get_question_for_edit", { p_question_id: qY }],
    ["admin_update_question", { p_question_id: qY, p_text: "x", p_options: ["A. a", "B. b"], p_correct: ["A"], p_explanation: "" }],
    ["admin_list_question_revisions", { p_question_id: qY }],
    ["admin_list_needs_review", {}],
    ["admin_list_question_revisions_page", { p_question_id: qY }],
    ["admin_get_question_revision", { p_question_id: qY, p_revision_id: 1 }],
    ["admin_needs_review_count", {}],
  ]) {
    r = await a("POST", `/rest/v1/rpc/${fn}`, { body });
    check(`rpc ${fn}: refused for a non-admin`, denied(r), r);
  }
  r = await a("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: qY, p_category: "typo", p_message: "x" } });
  check("report_question on an exam without access refused", denied(r), r);
  r = await a("GET", "/rest/v1/question_reports?select=*");
  check("question_reports: not readable", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  r = await a("POST", "/rest/v1/question_reports", { body: { question_id: qY, category: "typo", content_hash: "x", status: "resolved" } });
  check("question_reports: cannot be written directly", denied(r), r);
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

  console.log("\n== Reports ==");
  const rq = ids[0];
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: qY, p_category: "typo", p_message: "x" } });
  check("report on a question of Y refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: rq, p_category: "typo", p_message: "typo in option B", p_attempt_id: att } });
  check("report on my own exam works (control)", r.status < 300, r);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: rq, p_category: "wrong_answer", p_message: "should be C", p_attempt_id: att } });
  check("reporting the same question again edits the open report", r.status < 300 && sql(`select count(*) from public.question_reports where reporter_id='${B.uid}' and question_id='${rq}' and status='open'`) === "1", r);
  check("the report keeps the category of the last send", sql(`select category from public.question_reports where reporter_id='${B.uid}' and question_id='${rq}' and status='open'`) === "wrong_answer");
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: rq, p_category: "bogus" } });
  check("unknown category refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: rq, p_category: "other", p_message: "   " } });
  check("'other' without details refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: rq, p_category: "typo", p_message: "x".repeat(1001) } });
  check("a 1001-character message refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: rq, p_category: "typo", p_attempt_id: NIL } });
  check("someone else's (unknown) attempt refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: tq, p_category: "wrong_answer", p_attempt_id: timed } });
  check("answer report refused while a timed exam is running", denied(r), r);
  // The timed exam holds the same first questions as the practice session, so use another one of them for this report.
  const tq2 = sql(`select question_ids[3] from public.attempts where id='${timed}'`);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: tq2, p_category: "typo", p_attempt_id: timed } });
  check("a typo report during a timed exam works", r.status < 300, r);
  r = await b("POST", "/rest/v1/rpc/my_reported_question_ids", { body: {} });
  check("my_reported_question_ids lists only my reports", r.status === 200 && r.json.length === 2 && r.json.includes(rq) && r.json.includes(tq2), r);
  r = await b("GET", "/rest/v1/question_reports?select=*");
  check("question_reports still not readable", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  r = await b("POST", "/rest/v1/rpc/admin_list_reported_questions", { body: { p_status: "open" } });
  check("reporter cannot list the admin queue", denied(r), r);
  // The daily limit: 30 reports on different questions in a day.
  sql(`insert into public.question_reports (question_id, reporter_id, content_hash, category)
       select q.id, '${B.uid}', 'x', 'typo' from public.questions q where q.exam_id='${X}' and q.id not in (${[...ids, tq, tq2].map((i) => `'${i}'`).join(",")}) limit 28`);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: ids[1], p_category: "typo" } });
  check("the 31st report in a day is refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/report_question", { body: { p_question_id: rq, p_category: "typo", p_message: "still editable" } });
  check("an open report can still be edited at the limit", r.status < 300, r);
  sql(`delete from public.question_reports where reporter_id='${B.uid}'`);

  console.log("\n== Question editing ==");
  const snap = (id) => sql(`select row_to_json(t) from (select question_text, options, correct_answers, explanation, content_hash, needs_review from public.questions where id='${id}') t`);
  const eq = ids[0], hq = ids[2];
  restores.push([eq, snap(eq)], [hq, snap(hq)]);
  const origText = sql(`select question_text from public.questions where id='${eq}'`);
  const edit = (id, over = {}) => ({ p_question_id: id, p_text: "Edited text", p_options: ["A. one", "B. two", "C. three"], p_correct: ["C"], p_explanation: "Because.", ...over });
  r = await b("POST", "/rest/v1/rpc/admin_get_question_for_edit", { body: { p_question_id: eq } });
  check("learner cannot read a question for editing", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/admin_update_question", { body: edit(eq, { p_text: "hacked" }) });
  check("learner cannot edit a question", denied(r), r);
  check("a refused edit changed nothing", sql(`select question_text from public.questions where id='${eq}'`) === origText);
  r = await b("POST", "/rest/v1/rpc/admin_list_question_revisions", { body: { p_question_id: eq } });
  check("learner cannot read the edit history", denied(r), r);
  r = await b("GET", "/rest/v1/question_revisions?select=*");
  check("question_revisions: not readable", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  r = await b("GET", `/rest/v1/questions?id=eq.${eq}&select=edited_at`);
  check("edited_at is not selectable by a learner", denied(r), r);

  const C = await signUp("admin");
  created.push(C.uid);
  sql(`insert into public.admins(user_id) values ('${C.uid}')`);
  const c = (m, p2, o = {}) => call(m, p2, { token: C.token, ...o });
  r = await c("POST", "/rest/v1/rpc/admin_get_question_for_edit", { body: { p_question_id: eq } });
  check("admin can read a question for editing", r.status === 200 && r.json?.id === eq && Array.isArray(r.json.correct_answers), r);

  console.log("\n== Report follow-up ==");
  sql(`insert into public.question_reports (question_id, reporter_id, content_hash, category, message) values ('${eq}', '${B.uid}', 'x', 'typo', 'follow-up')`);
  r = await b("POST", "/rest/v1/rpc/my_reports", { body: {} });
  check("my_reports lists my open report without a note", r.status === 200 && r.json.length === 1 && r.json[0].status === "open" && r.json[0].admin_note === "" && r.json[0].is_new === false, r);
  check("my_reports carries no question text, answer or explanation", !["question_text", "correct_answers", "explanation", "options"].some((k) => k in r.json[0]), r);
  r = await a("POST", "/rest/v1/rpc/my_reports", { body: {} });
  check("someone else sees none of my reports", r.status === 200 && r.json.length === 0, r);
  r = await b("POST", "/rest/v1/rpc/my_unseen_report_count", { body: {} });
  check("nothing is new while the report is open", r.status === 200 && r.json === 0, r);
  r = await c("POST", "/rest/v1/rpc/admin_resolve_reports", { body: { p_question_id: eq, p_status: "resolved", p_note: "Fixed option B" } });
  check("admin closes the report", r.status < 300 && r.json === 1, r);
  r = await b("POST", "/rest/v1/rpc/my_unseen_report_count", { body: {} });
  check("the closed report is new to the reporter", r.status === 200 && r.json === 1, r);
  // The menu badges come with get_my_access (one call): mine for everyone, the admin's only for an admin.
  sql(`insert into public.question_reports (question_id, reporter_id, content_hash, category, message) values ('${ids[1]}', '${B.uid}', 'x', 'typo', 'open one')`);
  r = await b("POST", "/rest/v1/rpc/get_my_access", { body: {} });
  check("get_my_access carries my unread answers, and no admin count for a learner", r.status === 200 && r.json.unseen_answers === 1 && r.json.open_reports === 0 && r.json.is_admin === false, r);
  r = await c("POST", "/rest/v1/rpc/get_my_access", { body: {} });
  check("get_my_access gives an admin the open-report count", r.status === 200 && r.json.is_admin === true && r.json.open_reports >= 1 && r.json.unseen_answers === 0, r);
  r = await c("POST", "/rest/v1/rpc/admin_needs_review_count", { body: {} });
  check("admin reads the needs-review count", r.status === 200 && typeof r.json === "number", r);
  r = await a("POST", "/rest/v1/rpc/my_unseen_report_count", { body: {} });
  check("it is not new to anyone else", r.status === 200 && r.json === 0, r);
  r = await b("POST", "/rest/v1/rpc/my_reports", { body: {} });
  const closed = r.json?.find((x) => x.status === "resolved");
  check("the reporter sees the status and the note", r.status === 200 && closed?.admin_note === "Fixed option B" && closed.is_new === true, r);
  await a("POST", "/rest/v1/rpc/mark_my_reports_seen", { body: {} });
  r = await b("POST", "/rest/v1/rpc/my_unseen_report_count", { body: {} });
  check("someone else marking 'seen' does not clear mine", r.status === 200 && r.json === 1, r);
  await b("POST", "/rest/v1/rpc/mark_my_reports_seen", { body: {} });
  r = await b("POST", "/rest/v1/rpc/my_unseen_report_count", { body: {} });
  check("after reading, nothing is new", r.status === 200 && r.json === 0, r);
  sql(`delete from public.question_reports where reporter_id='${B.uid}'`);
  for (const [label, over] of [
    ["empty text", { p_text: "   " }],
    ["text over 20000 characters", { p_text: "x".repeat(20001) }],
    ["no correct answer", { p_correct: [] }],
    ["answer outside the options", { p_correct: ["D"] }],
    ["a single option", { p_options: ["A. x"], p_correct: ["A"] }],
    ["a blank option", { p_options: ["A. x", "   "] }],
    ["options that are not a list", { p_options: { a: 1 } }],
    ["a malformed grouped answer", { p_options: ["group1:Statement | Yes, No"], p_correct: ["Yes"] }],
  ]) {
    r = await c("POST", "/rest/v1/rpc/admin_update_question", { body: edit(eq, over) });
    check(`admin edit refused: ${label}`, denied(r), r);
  }
  check("refused edits changed nothing and left no revision", sql(`select count(*) from public.question_revisions where question_id='${eq}'`) === "0" && sql(`select question_text from public.questions where id='${eq}'`) === origText);

  r = await c("POST", "/rest/v1/rpc/admin_update_question", { body: edit(eq) });
  check("admin edit works", r.status < 300, r);
  check("edited_at is set and needs_review is clear", sql(`select (edited_at is not null and not needs_review)::text from public.questions where id='${eq}'`) === "true");
  check("the revision keeps the text before and after", sql(`select count(*) from public.question_revisions where question_id='${eq}' and after->>'question_text'='Edited text' and before->>'question_text'='${origText.replace(/'/g, "''")}'`) === "1");
  r = await c("POST", "/rest/v1/rpc/admin_list_question_revisions", { body: { p_question_id: eq } });
  check("admin sees the edit history with before and after", r.status === 200 && r.json.length === 1 && r.json[0].before.question_text === origText && r.json[0].after.question_text === "Edited text" && typeof r.json[0].editor_email === "string", r);

  const revId = r.json[0].id;
  const old = r.json[0].before;
  r = await c("POST", "/rest/v1/rpc/admin_list_question_revisions_page", { body: { p_question_id: eq, p_limit: 1, p_offset: 0 } });
  check("admin reads a page of the history with its total", r.status === 200 && r.json.total === 1 && r.json.items.length === 1 && r.json.items[0].id === revId, r);
  r = await c("POST", "/rest/v1/rpc/admin_list_question_revisions_page", { body: { p_question_id: eq, p_limit: 1, p_offset: 5 } });
  check("a page past the end is empty", r.status === 200 && r.json.total === 1 && r.json.items.length === 0, r);
  r = await c("POST", "/rest/v1/rpc/admin_get_question_revision", { body: { p_question_id: eq, p_revision_id: revId } });
  check("admin reads one revision by id", r.status === 200 && r.json?.before?.question_text === origText, r);
  r = await c("POST", "/rest/v1/rpc/admin_get_question_revision", { body: { p_question_id: hq, p_revision_id: revId } });
  check("a revision id does not open under another question", r.status === 200 && r.json === null, r);
  r = await b("POST", "/rest/v1/rpc/admin_list_question_revisions_page", { body: { p_question_id: eq } });
  check("learner cannot read a page of the history", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/admin_get_question_revision", { body: { p_question_id: eq, p_revision_id: revId } });
  check("learner cannot read a revision", denied(r), r);

  // Restoring is an ordinary edit with the old content (the app does it through admin_update_question): the history grows.
  r = await c("POST", "/rest/v1/rpc/admin_update_question", { body: { p_question_id: eq, p_text: old.question_text, p_options: old.options, p_correct: old.correct_answers, p_explanation: old.explanation } });
  check("admin can restore the version before an edit", r.status < 300, r);
  check("the restore is a new revision and the text is back", sql(`select count(*) from public.question_revisions where question_id='${eq}'`) === "2" && sql(`select question_text from public.questions where id='${eq}'`) === origText);
  r = await c("POST", "/rest/v1/rpc/admin_update_question", { body: edit(eq) });
  check("admin can edit again after a restore", r.status < 300, r);
  r = await b("GET", `/rest/v1/questions?id=eq.${eq}&select=question_text,options,answer_count`);
  check("a learner sees the edited question", r.status === 200 && r.json[0]?.question_text === "Edited text" && r.json[0].options.length === 3 && r.json[0].answer_count === 1, r);
  r = await b("POST", "/rest/v1/rpc/reveal_answer", { body: { p_attempt_id: att, p_question_id: eq } });
  check("answers are checked against the edited answer", r.status === 200 && r.json?.[0]?.correct_answers?.[0] === "C", r);
  r = await b("GET", `/rest/v1/questions?id=eq.${eq}&select=correct_answers`);
  check("the edited answer is still not selectable", denied(r), r);

  // A question hidden for a source error comes back when an admin fixes it, and the exam's count follows.
  sql(`update public.questions set needs_review=true where id='${hq}'`);
  sql(`update public.exams e set question_count=(select count(*) from public.questions x where x.exam_id=e.id and x.is_active and not x.needs_review) where e.id='${X}'`);
  const n0 = Number(sql(`select question_count from public.exams where id='${X}'`));
  r = await b("GET", `/rest/v1/questions?id=eq.${hq}&select=id`);
  check("a question hidden for review is not visible to learners", r.status === 200 && r.json.length === 0, r);
  const xCode = sql(`select code from public.exams where id='${X}'`);
  r = await b("POST", "/rest/v1/rpc/admin_list_needs_review", { body: {} });
  check("learner cannot read the review queue", denied(r), r);
  r = await c("POST", "/rest/v1/rpc/admin_list_needs_review", { body: { p_exam_code: xCode, p_limit: 500 } });
  const queued = r.json?.items?.find((i) => i.id === hq);
  check("the hidden question is in the review queue, with what is needed to explain it", r.status === 200 && Boolean(queued) && Array.isArray(queued.options) && r.json.items.length <= 100 && r.json.total >= 1 && r.json.exams.some((e) => e.code === xCode), r);
  r = await c("POST", "/rest/v1/rpc/admin_update_question", { body: edit(hq, { p_text: "Repaired" }) });
  check("admin can repair a hidden question", r.status < 300, r);
  check("the exam's question count went up by one", Number(sql(`select question_count from public.exams where id='${X}'`)) === n0 + 1);
  r = await b("GET", `/rest/v1/questions?id=eq.${hq}&select=id`);
  check("the repaired question is visible to learners", r.status === 200 && r.json.length === 1, r);
  r = await c("POST", "/rest/v1/rpc/admin_list_needs_review", { body: { p_exam_code: xCode } });
  check("the repaired question left the review queue", r.status === 200 && !r.json.items.some((i) => i.id === hq), r);

  console.log("\n== Study goals ==");
  const TZ = "Asia/Ho_Chi_Minh";
  const localDate = (plusDays) => sql(`select ((now() at time zone '${TZ}')::date + ${plusDays})::text`);
  const goal = (o = {}) => ({ p_exam_id: X, p_exam_date: localDate(20), p_daily_target: 3, p_timezone: TZ, ...o });

  r = await b("POST", "/rest/v1/rpc/set_exam_goal", { body: goal() });
  check("learner can set a goal for an exam they were granted (control)", r.status < 300, r);
  r = await b("POST", "/rest/v1/rpc/set_exam_goal", { body: goal({ p_daily_target: 5 }) });
  check("setting it again updates the same goal", r.status < 300 && sql(`select count(*) from public.exam_goals where user_id='${B.uid}'`) === "1" && sql(`select daily_target from public.exam_goals where user_id='${B.uid}'`) === "5", r);
  r = await b("POST", "/rest/v1/rpc/set_exam_goal", { body: goal({ p_exam_id: Y }) });
  check("a goal for an exam they were not granted is refused", denied(r), r);
  for (const [what, body] of [
    ["a daily target of 0", goal({ p_daily_target: 0 })],
    ["a daily target of 501", goal({ p_daily_target: 501 })],
    ["an unknown time zone", goal({ p_timezone: "Mars/Olympus" })],
    ["an exam date in the past", goal({ p_exam_date: localDate(-1) })],
    ["an exam date more than three years away", goal({ p_exam_date: localDate(1200) })],
  ]) {
    r = await b("POST", "/rest/v1/rpc/set_exam_goal", { body });
    check(`${what} is refused`, denied(r), r);
  }
  r = await b("POST", "/rest/v1/rpc/set_exam_goal", { body: goal({ p_exam_date: null }) });
  check("a goal without an exam date is allowed", r.status < 300 && sql(`select exam_date is null from public.exam_goals where user_id='${B.uid}'`) === "t", r);

  r = await b("GET", "/rest/v1/exam_goals?select=*");
  check("I can read my own goal", r.status === 200 && r.json.length === 1 && r.json[0].exam_id === X, r);
  r = await a("GET", `/rest/v1/exam_goals?user_id=eq.${B.uid}&select=*`);
  check("another learner cannot read my goal", r.status === 200 && r.json.length === 0, r);
  r = await c("GET", `/rest/v1/exam_goals?user_id=eq.${B.uid}&select=*`);
  check("not even an admin reads another person's goal through the table", r.status === 200 && r.json.length === 0, r);
  r = await b("POST", "/rest/v1/exam_goals", { body: { exam_id: Y, daily_target: 1, timezone: "UTC" } });
  check("goals cannot be inserted directly", denied(r), r);
  r = await b("PATCH", `/rest/v1/exam_goals?exam_id=eq.${X}`, { body: { daily_target: 500 }, headers: PATCH });
  check("goals cannot be updated directly", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  check("the direct update changed nothing", sql(`select daily_target from public.exam_goals where user_id='${B.uid}'`) === "3");
  r = await b("DELETE", `/rest/v1/exam_goals?exam_id=eq.${X}`, { headers: PATCH });
  check("goals cannot be deleted directly", denied(r) || (Array.isArray(r.json) && r.json.length === 0), r);
  r = await a("POST", "/rest/v1/rpc/delete_exam_goal", { body: { p_exam_id: X } });
  check("someone else's delete_exam_goal does nothing to my goal", sql(`select count(*) from public.exam_goals where user_id='${B.uid}'`) === "1", r);
  r = await b("POST", "/rest/v1/rpc/delete_exam_goal", { body: { p_exam_id: X } });
  check("I can delete my own goal", r.status < 300 && sql(`select count(*) from public.exam_goals where user_id='${B.uid}'`) === "0", r);

  // At most five goals per person (an admin can use every exam, so one account can reach the limit).
  const six = sql("select id from public.exams where is_published order by code limit 6").split("\n");
  if (six.length === 6) {
    for (const id of six.slice(0, 5)) {
      r = await c("POST", "/rest/v1/rpc/set_exam_goal", { body: goal({ p_exam_id: id }) });
      if (r.status >= 300) break;
    }
    check("five goals can be set", sql(`select count(*) from public.exam_goals where user_id='${C.uid}'`) === "5", r);
    r = await c("POST", "/rest/v1/rpc/set_exam_goal", { body: goal({ p_exam_id: six[5] }) });
    check("a sixth goal is refused", denied(r) && sql(`select count(*) from public.exam_goals where user_id='${C.uid}'`) === "5", r);
    r = await c("POST", "/rest/v1/rpc/set_exam_goal", { body: goal({ p_exam_id: six[0], p_daily_target: 7 }) });
    check("an existing goal can still be changed at the limit", r.status < 300, r);
  }

  // Streak maths on a fresh account with made-up history. Daily target 3; answers per local day, today first:
  // today 3, yesterday 3, 2 days ago 1 (short), 3 days ago 3, 4 days ago 4.
  const D = await signUp("goals");
  created.push(D.uid);
  sql(`insert into public.exam_access(user_id, exam_id) values ('${D.uid}','${X}')`);
  const d = (m, p2, o = {}) => call(m, p2, { token: D.token, ...o });
  const fixture = "22222222-2222-2222-2222-222222222222";
  const fq = sql(`select id from public.questions where exam_id='${X}' and is_active and not needs_review order by number limit 14`).split("\n");
  if (fq.length === 14) {
    sql(`insert into public.attempts(id, user_id, exam_id, mode, question_ids, status) values ('${fixture}','${D.uid}','${X}','practice',array[${fq.map((q) => `'${q}'::uuid`).join(",")}],'in_progress')`);
    let k = 0;
    [3, 3, 1, 3, 4].forEach((n, off) => {
      for (let i = 0; i < n; i++) {
        sql(`insert into public.attempt_answers(attempt_id, question_id, selected, updated_at) values ('${fixture}','${fq[k++]}','{A}',
             ((date_trunc('day', now() at time zone '${TZ}') - interval '${off} days' + interval '12 hours') at time zone '${TZ}'))`);
      }
    });
    r = await d("POST", "/rest/v1/rpc/set_exam_goal", { body: goal({ p_daily_target: 3 }) });
    check("(fixture) goal set for the fresh account", r.status < 300, r);
    const dash = async () => (await d("POST", "/rest/v1/rpc/get_dashboard", { body: {} })).json;
    let g = (await dash()).goals?.[0];
    check("today's answers are counted", g?.today === 3, g);
    check("streak: today and yesterday reached the target, the short day ends it", g?.streak === 2, g);
    check("last 7 days: seven entries, today last, the short day not met", g?.last7?.length === 7 && g.last7.at(-1).n === 3 && g.last7.at(-1).met === true && g.last7.at(-3).n === 1 && g.last7.at(-3).met === false, g?.last7);
    check("days left and the daily pace needed are worked out", g?.days_left === 20 && g.per_day_needed === Math.ceil(g.remaining / 20), g);
    const act = (await dash()).activity;
    check("the 14-day chart agrees with today's count", act?.length === 14 && act.at(-1).n === 3, act);

    sql(`delete from public.attempt_answers where attempt_id='${fixture}' and question_id in (${fq.slice(0, 3).map((q) => `'${q}'`).join(",")})`);
    g = (await dash()).goals?.[0];
    check("today not finished yet: the streak is kept (counted from yesterday)", g?.today === 0 && g.streak === 1, g);

    sql(`delete from public.attempt_answers where attempt_id='${fixture}' and question_id in (${fq.slice(3, 6).map((q) => `'${q}'`).join(",")})`);
    g = (await dash()).goals?.[0];
    check("a missed day (yesterday) resets the streak to 0", g?.streak === 0, g);

    sql(`update public.attempt_answers set selected='{}' where attempt_id='${fixture}'`);
    g = (await dash()).goals?.[0];
    check("rows with no selection are not counted", g?.today === 0 && g.last7.every((x) => x.n === 0), g);

    sql(`delete from public.exam_access where user_id='${D.uid}'`);
    check("a goal for an exam whose access was revoked is not shown", ((await dash()).goals ?? []).length === 0);
    r = await d("POST", "/rest/v1/rpc/set_exam_goal", { body: goal() });
    check("and it cannot be changed any more", denied(r), r);
  } else {
    console.log("SKIP  streak checks: the first exam has fewer than 14 usable questions");
  }

  console.log("\n== My notes by exam ==");
  const E = await signUp("notes");
  created.push(E.uid);
  sql(`insert into public.exam_access(user_id, exam_id) values ('${E.uid}','${X}')`);
  const e = (m, p2, o = {}) => call(m, p2, { token: E.token, ...o });
  const xCode2 = sql(`select code from public.exams where id='${X}'`);
  const yCode2 = sql(`select code from public.exams where id='${Y}'`);

  r = await e("POST", "/rest/v1/rpc/my_notes_summary", { body: {} });
  check("no notes: the summary is empty", r.status === 200 && r.json.length === 0, r);
  r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2 } });
  check("no notes: the list is empty", r.status === 200 && r.json.length === 0, r);

  // Three notes in X written out of order, and one in Y (an exam E was never granted; planted straight in the table).
  const nq = sql(`select id from public.questions where exam_id='${X}' and is_active and not needs_review order by number limit 3`).split("\n");
  const yq = sql(`select id from public.questions where exam_id='${Y}' and is_active and not needs_review order by number limit 1`);
  if (nq.length === 3) {
    [[2, "third"], [0, "first"], [1, "second"]].forEach(([k, text], i) => {
      sql(`insert into public.question_notes(user_id, question_id, content, updated_at) values ('${E.uid}','${nq[k]}','${text}', now() - interval '${3 - i} hours')`);
    });
    sql(`insert into public.question_notes(user_id, question_id, content) values ('${E.uid}','${yq}','note on an exam I cannot use')`);

    r = await e("POST", "/rest/v1/rpc/my_notes_summary", { body: {} });
    check("the summary has one row, for the exam I may use, with the number of its notes", r.status === 200 && r.json.length === 1 && r.json[0].code === xCode2 && Number(r.json[0].note_count) === 3, r);
    check("a note on an exam I cannot use is neither listed nor counted", !JSON.stringify(r.json).includes(yCode2) || yCode2 === xCode2, r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2, p_limit: 25, p_offset: 0 } });
    check("the list is in question order, with the total on every row", r.status === 200 && r.json.length === 3 && r.json.map((n) => n.content).join() === "first,second,third" && r.json.every((n) => Number(n.total) === 3) && r.json[0].number <= r.json[1].number && r.json[1].number <= r.json[2].number, r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2, p_limit: 2, p_offset: 0 } });
    check("page 1 of 2 has two notes and the total of three", r.status === 200 && r.json.length === 2 && Number(r.json[0].total) === 3, r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2, p_limit: 2, p_offset: 2 } });
    check("page 2 of 2 has the last note", r.status === 200 && r.json.length === 1 && r.json[0].content === "third", r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2, p_limit: 2, p_offset: 40 } });
    check("a page past the end is empty", r.status === 200 && r.json.length === 0, r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2, p_limit: 100000, p_offset: -5 } });
    check("an absurd limit and a negative offset are tamed, not an error", r.status === 200 && r.json.length === 3, r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: yCode2 } });
    check("the list of an exam I cannot use is empty", r.status === 200 && r.json.length === 0, r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: "NO-SUCH-EXAM" } });
    check("the list of an unknown exam is empty", r.status === 200 && r.json.length === 0, r);

    r = await a("POST", "/rest/v1/rpc/my_notes_summary", { body: {} });
    check("another person sees none of these notes in the summary", r.status === 200 && r.json.length === 0, r);
    r = await a("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2 } });
    check("another person sees none of these notes in the list", r.status === 200 && r.json.length === 0, r);
    r = await c("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2 } });
    check("not even an admin sees another person's notes", r.status === 200 && r.json.length === 0, r);

    sql(`delete from public.exam_access where user_id='${E.uid}'`);
    r = await e("POST", "/rest/v1/rpc/my_notes_summary", { body: {} });
    check("after access is revoked the exam drops out of the summary", r.status === 200 && r.json.length === 0, r);
    r = await e("POST", "/rest/v1/rpc/list_my_notes", { body: { p_exam_code: xCode2 } });
    check("and its notes drop out of the list", r.status === 200 && r.json.length === 0, r);
  } else {
    console.log("SKIP  notes checks: the first exam has fewer than 3 usable questions");
  }

  console.log("\n== One running timed exam ==");
  const timedBody = { p_exam_id: X, p_mode: "timed", p_config: { count: 2, durationSec: 600, showAnswer: false } };
  r = await b("POST", "/rest/v1/rpc/create_attempt", { body: timedBody });
  check("a second timed exam of the same exam is refused while the first runs", denied(r) && /already running/i.test(JSON.stringify(r.json)), r);
  const running = () => Number(sql(`select count(*) from public.attempts where user_id='${B.uid}' and exam_id='${X}' and mode='timed' and status='in_progress' and deadline_at > now()`));
  check("…and only one is running", running() === 1);
  // The first run ends (its time is up): now several requests arrive at the same moment, as a double submit or two tabs would send them.
  sql(`update public.attempts set deadline_at = now() - interval '1 minute' where id='${timed}'`);
  const burst = await Promise.all(Array.from({ length: 24 }, () => b("POST", "/rest/v1/rpc/create_attempt", { body: timedBody })));
  const made = burst.filter((x) => x.status === 200 && typeof x.json === "string").length;
  check("24 simultaneous starts create exactly one timed exam", made === 1 && running() === 1, { made, running: running(), statuses: burst.map((x) => x.status) });
  check("…and the others are told one is running", burst.filter((x) => x.status !== 200).every((x) => /already running/i.test(JSON.stringify(x.json))), burst.map((x) => x.json));

  console.log("\n== Wrong last time ==");
  {
    const C = await signUp("retry");
    created.push(C.uid);
    sql(`insert into public.exam_access(user_id, exam_id) values ('${C.uid}','${X}')`);
    const c = (m, p2, o = {}) => call(m, p2, { token: C.token, ...o });
    const rpc = (fn, body) => c("POST", `/rest/v1/rpc/${fn}`, { body });
    const wrongCount = async () => (await rpc("get_exam_overview", { p_exam_id: X })).json?.wrong;
    const pool = () => rpc("start_practice", { p_exam_id: X, p_config: { source: "wrong" } });
    const inAttempt = (id) => sql(`select unnest(question_ids) from public.attempts where id='${id}'`).split("\n");
    const rightAnswer = (id) => JSON.parse(sql(`select to_json(correct_answers) from public.questions where id='${id}'`));
    const wrongAnswer = (id) => (rightAnswer(id).includes("A") ? ["B"] : ["A"]);
    const answer = (p_attempt_id, p_question_id, p_selected) => rpc("check_answer", { p_attempt_id, p_question_id, p_selected });

    r = await pool();
    check("nothing answered: the wrong pool is empty", denied(r) && /no questions match/i.test(JSON.stringify(r.json)), r);
    const first = (await rpc("start_practice", { p_exam_id: X, p_config: { count: 3 } })).json;
    const [q1, q2, q3] = inAttempt(first);
    await answer(first, q1, wrongAnswer(q1));
    await answer(first, q2, rightAnswer(q2));
    await rpc("submit_attempt", { p_attempt_id: first }); // q3 was never touched
    check("a wrong answer is counted, a right one and a blank one are not", (await wrongCount()) === 1, await wrongCount());
    r = await c("PATCH", `/rest/v1/user_question_progress?question_id=eq.${q1}`, { body: { last_correct: true }, headers: PATCH });
    check("my progress cannot be rewritten directly", emptyOrDenied(r), r);
    r = await a("GET", `/rest/v1/user_question_progress?user_id=eq.${C.uid}&select=question_id,last_correct`);
    check("somebody else cannot see which questions I got wrong", emptyOrDenied(r), r);

    const retry = (await pool()).json;
    check("the wrong pool holds exactly that question", JSON.stringify(inAttempt(retry)) === JSON.stringify([q1]), inAttempt(retry));
    await answer(retry, q1, rightAnswer(q1));
    check("answering it right takes it off the list", (await wrongCount()) === 0, await wrongCount());
    const third = (await rpc("start_practice", { p_exam_id: X, p_config: { count: 3 } })).json;
    await answer(third, q3, []); // "I don't know"
    check('"I don\'t know" counts as wrong', (await wrongCount()) === 1, await wrongCount());

    const clock = (await rpc("create_attempt", { p_exam_id: X, p_mode: "timed", p_config: { count: 3, durationSec: 600, showAnswer: false } })).json;
    await rpc("save_answer", { p_attempt_id: clock, p_question_id: q2, p_selected: wrongAnswer(q2) });
    check("a running exam gives nothing away", (await wrongCount()) === 1, await wrongCount());
    await rpc("submit_attempt", { p_attempt_id: clock }); // q1 left blank, q2 wrong, q3 blank
    check("a finished exam adds the wrong answer and ignores the blank ones", (await wrongCount()) === 2, await wrongCount());
  }

  console.log("\n== Images in notes ==");
  {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==", "base64");
    const bucket = "question-note-images";
    const upload = (token, path, type = "image/png") => call("POST", `/storage/v1/object/${bucket}/${path}`, { token, raw: png, headers: { "Content-Type": type } });
    const mine = `${A.uid}/check.png`;
    const list = (token) => call("POST", `/storage/v1/object/list/${bucket}`, { token, body: { prefix: A.uid } });
    r = await upload(A.token, mine);
    check("I can add an image to my own folder", r.status === 200, r);
    r = await upload(B.token, `${A.uid}/intruder.png`);
    check("somebody else cannot add to my folder", denied(r), r);
    r = await upload(key, `${A.uid}/anon.png`);
    check("signed out: cannot add an image", denied(r), r);
    r = await upload(A.token, `${A.uid}/x.svg`, "image/svg+xml");
    check("SVG is refused", denied(r), r);
    r = await list(B.token);
    check("somebody else cannot list my images", emptyOrDenied(r), r);
    r = await call("DELETE", `/storage/v1/object/${bucket}/${mine}`, { token: B.token });
    const still = await fetch(`${url}/storage/v1/object/public/${bucket}/${mine}`);
    check("somebody else cannot delete my image", still.status === 200, { delete: r, read: still.status });
    r = await call("DELETE", `/storage/v1/object/${bucket}/${mine}`, { token: A.token });
    check("I can delete my own image", r.status === 200, r);
  }

  console.log("\n== Highlights in questions ==");
  {
    const q = ids[0];
    const unnoted = sql(`select id from public.questions where exam_id='${X}' and is_active and not needs_review and id not in (select question_id from public.question_notes where user_id='${B.uid}') limit 1`);
    const item = (extra = {}) => ({ id: `chk${Date.now()}`, r: "q", quote: "hello", prefix: "say ", suffix: " now", t: Date.now(), ...extra });
    const add = (who, question, items) => who("POST", "/rest/v1/rpc/add_question_highlights", { body: { p_question_id: question, p_items: items } });
    r = await add((m, p2, o) => call(m, p2, o), q, [item()]);
    check("signed out: cannot add a highlight", denied(r), r);
    r = await add(b, q, [item({ id: "mine1", note: "a term I looked up" })]);
    check("I can add a highlight with a note to a question of my exam", r.status < 300, r);
    r = await add(a, q, [item({ id: "nope" })]);
    check("an account without that exam cannot add one", denied(r), r);
    r = await add(b, qY, [item({ id: "nope2" })]);
    check("a question of an exam I was not given is refused", denied(r), r);
    r = await b("GET", `/rest/v1/question_highlights?select=question_id,items`);
    check("I read back exactly mine", r.status === 200 && r.json.length === 1 && r.json[0].items.length === 1 && r.json[0].items[0].note === "a term I looked up", r);
    r = await a("GET", `/rest/v1/question_highlights?select=*`);
    check("somebody else sees none of them", r.status === 200 && r.json.length === 0, r);
    r = await a("GET", `/rest/v1/question_highlights?user_id=eq.${B.uid}&select=*`);
    check("asking for my rows by my id gives somebody else nothing", emptyOrDenied(r), r);
    r = await b("POST", "/rest/v1/question_highlights", { body: { question_id: unnoted, items: [item()] } });
    check("the table cannot be written directly", denied(r), r);
    r = await b("PATCH", `/rest/v1/question_highlights?question_id=eq.${q}`, { body: { items: [] }, headers: PATCH });
    check("the list cannot be rewritten directly", emptyOrDenied(r), r);
    r = await b("DELETE", `/rest/v1/question_highlights?question_id=eq.${q}`, { headers: PATCH });
    check("the row cannot be deleted directly", emptyOrDenied(r), r);
    for (const [name, bad] of [
      ["no quote", item({ quote: "  " })],
      ["a block that does not exist", item({ r: "x" })],
      ["no block", Object.fromEntries(Object.entries(item()).filter(([k]) => k !== "r"))],
      ["a quote over 1,000 characters", item({ quote: "q".repeat(1001) })],
      ["a note over 1,000 characters", item({ note: "n".repeat(1001) })],
      ["a note that is not text", item({ note: 5 })],
      ["a copy number that is not a whole number", item({ n: 1.5 })],
    ]) {
      r = await add(b, q, [bad]);
      check(`a highlight with ${name} is refused`, denied(r), r);
    }
    r = await add(b, q, Array.from({ length: 51 }, (_, i) => item({ id: `many${i}` })));
    check("more than 50 in one go is refused", denied(r), r);
    r = await b("POST", "/rest/v1/rpc/set_question_highlight_note", { body: { p_question_id: q, p_id: "mine1", p_note: "n".repeat(1001) } });
    check("a note over 1,000 characters is refused when set later", denied(r), r);
    r = await a("POST", "/rest/v1/rpc/set_question_highlight_note", { body: { p_question_id: q, p_id: "mine1", p_note: "overwritten" } });
    check("somebody else cannot change my note", denied(r), r);
    r = await a("POST", "/rest/v1/rpc/remove_question_highlights", { body: { p_question_id: q, p_ids: ["mine1"] } });
    check("somebody else cannot remove my highlight", denied(r), r);
    r = await b("GET", `/rest/v1/question_highlights?select=items`);
    check("mine is still there, with my note", r.json?.[0]?.items?.[0]?.note === "a term I looked up", r);
    r = await b("POST", "/rest/v1/rpc/reveal_question", { body: { p_question_id: unnoted } });
    check("a question with no note stays closed", emptyOrDenied(r), r);
    await add(b, unnoted, [item({ id: "unlock" })]);
    r = await b("POST", "/rest/v1/rpc/reveal_question", { body: { p_question_id: unnoted } });
    check("a highlight on it does not open its answer either", emptyOrDenied(r), r);
    r = await b("POST", "/rest/v1/rpc/set_question_highlight_note", { body: { p_question_id: q, p_id: "mine1", p_note: "" } });
    r = await b("GET", `/rest/v1/question_highlights?question_id=eq.${q}&select=items`);
    check("a blank text takes the note off", r.status === 200 && r.json[0].items[0].note === undefined, r);
    r = await b("POST", "/rest/v1/rpc/my_terms_summary", { body: {} });
    check("a highlight without a note is not a term", r.status === 200 && r.json.length === 0, r);
    await b("POST", "/rest/v1/rpc/set_question_highlight_note", { body: { p_question_id: q, p_id: "mine1", p_note: "a term" } });
    r = await b("POST", "/rest/v1/rpc/my_terms_summary", { body: {} });
    check("a note on a highlight makes it a term", r.status === 200 && r.json.length === 1 && Number(r.json[0].term_count) === 1, r);
    const code = sql(`select code from public.exams where id='${X}'`);
    r = await b("POST", "/rest/v1/rpc/list_my_terms", { body: { p_exam_code: code } });
    check("the list of terms holds exactly mine", r.status === 200 && r.json.length === 1 && r.json[0].note === "a term" && Number(r.json[0].total) === 1, r);
    r = await a("POST", "/rest/v1/rpc/list_my_terms", { body: { p_exam_code: code } });
    check("somebody else gets none of my terms", r.status === 200 && r.json.length === 0, r);
    r = await a("POST", "/rest/v1/rpc/my_terms_summary", { body: {} });
    check("nor a count of them", r.status === 200 && r.json.length === 0, r);
    r = await b("POST", "/rest/v1/rpc/remove_question_highlights", { body: { p_question_id: q, p_ids: ["mine1"] } });
    check("I can remove mine", r.status < 300, r);
  }

  console.log("\n== Flashcards and decks ==");
  {
    const cards = (p_exam_id, p_question_ids) => b("POST", "/rest/v1/rpc/study_cards", { body: { p_exam_id, p_question_ids } });
    r = await cards(X, ids.slice(0, 2));
    check("study_cards: the answers of an exam I may use", r.status === 200 && r.json.length === Math.min(2, ids.length) && Array.isArray(r.json[0].correct_answers), r);
    r = await cards(Y, [qY]);
    check("study_cards: another exam is refused", denied(r), r);
    r = await cards(X, [qY]);
    check("study_cards: a question of another exam does not come through mine", r.status === 200 && r.json.length === 0, r);
    r = await cards(X, Array(51).fill(ids[0]));
    check("study_cards: more than 50 at once is refused", r.status >= 400, r);

    const deck = (who, p_cards, p_name = "mine") => who("POST", "/rest/v1/rpc/import_deck", { body: { p_name, p_cards } });
    r = await deck(b, [{ front: "term", back: "meaning" }]);
    check("import_deck: my deck is made", r.status === 200 && typeof r.json === "string", r);
    const mine = r.json;
    for (const [name, p_cards, p_name] of [
      ["no card", []],
      ["a card without a back", [{ front: "a", back: "  " }]],
      ["a side that is too long", [{ front: "a".repeat(4001), back: "b" }]],
      ["2,001 cards", Array(2001).fill({ front: "a", back: "b" })],
      ["no name", [{ front: "a", back: "b" }], " "],
    ]) {
      r = await deck(b, p_cards, p_name);
      check(`import_deck: ${name} is refused`, r.status >= 400, r);
    }
    r = await b("GET", "/rest/v1/decks?select=id");
    check("a refused import leaves nothing behind", r.status === 200 && r.json.length === 1, r);
    r = await b("POST", "/rest/v1/decks", { body: { user_id: B.uid, name: "x", card_count: 1 } });
    check("decks cannot be written directly", denied(r), r);
    r = await b("POST", "/rest/v1/deck_cards", { body: { deck_id: mine, position: 9, front: "a", back: "b" } });
    check("deck cards cannot be written directly", denied(r), r);
    r = await b("PATCH", `/rest/v1/decks?id=eq.${mine}`, { body: { name: "renamed" } });
    check("decks cannot be changed directly", denied(r), r);
    r = await a("GET", "/rest/v1/decks?select=id");
    check("somebody else sees none of my decks", r.status === 200 && r.json.length === 0, r);
    r = await a("GET", `/rest/v1/deck_cards?deck_id=eq.${mine}&select=front`);
    check("nor my cards, even by the deck's id", r.status === 200 && r.json.length === 0, r);
    await a("DELETE", `/rest/v1/decks?id=eq.${mine}`);
    r = await b("GET", `/rest/v1/deck_cards?deck_id=eq.${mine}&select=front,back`);
    check("somebody else cannot delete my deck", r.status === 200 && r.json.length === 1, r);
    await b("DELETE", `/rest/v1/decks?id=eq.${mine}`);
    check("I can delete it, and its cards go with it", sql(`select count(*) from public.deck_cards where deck_id='${mine}'`) === "0", "cards left");
  }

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
  r = await b("POST", "/rest/v1/rpc/study_cards", { body: { p_exam_id: X, p_question_ids: ids.slice(0, 1) } });
  check("study_cards refused", denied(r), r);
  r = await b("POST", "/rest/v1/rpc/create_attempt", { body: { p_exam_id: X, p_mode: "practice", p_config: {} } });
  check("create_attempt refused", denied(r), r);
  sql(`insert into public.exam_access(user_id, exam_id) values ('${B.uid}','${X}')`);
  await b("POST", "/rest/v1/rpc/submit_attempt", { body: { p_attempt_id: timed } });
  sql(`delete from public.exam_access where user_id='${B.uid}'`);
  r = await b("POST", "/rest/v1/rpc/reveal_answer", { body: { p_attempt_id: timed, p_question_id: tq } });
  check("answers of a finished exam refused too", denied(r), r);
} finally {
  for (const [id, json] of restores) {
    try {
      sql(`delete from public.question_revisions where question_id='${id}'`);
      sql(`update public.questions q set question_text=j.question_text, options=j.options, correct_answers=j.correct_answers, explanation=j.explanation,
             content_hash=j.content_hash, needs_review=j.needs_review, edited_at=null
           from json_to_record('${json.replace(/'/g, "''")}'::json) as j(question_text text, options jsonb, correct_answers text[], explanation text, content_hash text, needs_review boolean)
           where q.id='${id}'`);
    } catch { /* best effort */ }
  }
  try { sql(`update public.exams e set question_count=(select count(*) from public.questions x where x.exam_id=e.id and x.is_active and not x.needs_review)`); } catch { /* best effort */ }
  dropUsers(created);
}

done();
