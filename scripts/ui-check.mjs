// `npm run check:ui`: drives a practice session, its sheet view and a timed exam in a real browser, against the LOCAL stack only.
// It turns question 3 of the test exam into a grouped one while it runs and puts it back after. Start the app first:
//   npm run build && npx next start -p 3000
// It needs the exams of supabase/ci-seed.sql in the local database.
// BASE_URL (default http://localhost:3000) and CHROMIUM_PATH change where it looks.
import { chromium } from "playwright-core";
import { localStack } from "./lib/check-kit.mjs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const EXAM = "ci-exam-2";
const TOTAL = 40; // questions in that exam
const { sql, check, signUp, dropUsers, done } = localStack("supabase_db_cloud-cert-prep");

const question = (n, columns) => sql(`select ${columns} from questions q join exams e on e.id=q.exam_id where e.code='${EXAM}' and q.number=${n}`);
const quoted = (s) => s.replaceAll("'", "''");

const created = [];
let browser;
let restore = null;
try {
  const me = await signUp("ui");
  created.push(me.uid);
  sql(`insert into exam_access(user_id, exam_id) select '${me.uid}', id from exams where code='${EXAM}'`);
  const id3 = question(3, "q.id");
  restore = `update questions set options='${quoted(question(3, "q.options::text"))}'::jsonb, correct_answers='${question(3, "q.correct_answers::text")}' where id='${id3}'`;
  sql(`update questions set options='["group1:First row | Yes, No", "group2:Second row | Yes, No"]'::jsonb, correct_answers=array['group1:Yes','group2:No'] where id='${id3}'`);
  const right1 = question(1, "array_to_string(q.correct_answers, ',')");

  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? "/snap/bin/chromium" });
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.setDefaultTimeout(20_000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  const step = async (name, run) => {
    try {
      const ok = await run();
      check(name, ok !== false, "returned false");
    } catch (e) {
      check(name, false, e.message.split("\n").slice(0, 3).join(" | "));
    }
  };
  const until = async (read, wanted) => {
    let got;
    for (let i = 0; i < 40; i++) {
      got = await read();
      if (got === wanted) return true;
      await page.waitForTimeout(250);
    }
    throw new Error(`got ${JSON.stringify(got)}, wanted ${JSON.stringify(wanted)}`);
  };
  const db = (q, wanted) => until(() => sql(q), wanted);
  const article = page.locator("#question-article");
  const at = (n) => article.getByText(new RegExp(`^Question ${n} of \\d+( ·|$)`)).waitFor();
  // Moving between questions cross-fades, and the new question's effects (its key handlers) start only when that has ended.
  const settled = () => page.waitForTimeout(800);
  const button = (name, scope = page) => scope.getByRole("button", { name, exact: typeof name === "string" });
  const option = (letter) => page.getByRole("group", { name: "Answer options" }).getByRole("button").filter({ hasText: new RegExp(`^${letter}`) }).first();
  const pressed = async (locator) => (await locator.getAttribute("aria-pressed")) === "true";
  const bar = (name) => button(name).filter({ visible: true }).first();
  const gridGo = async (n) => {
    await page.getByRole("complementary", { name: "Question navigator" }).getByRole("button", { name: new RegExp(`^Question ${n}(,|$)`) }).click();
    await at(n);
  };
  const attempt = () => page.url().match(/attempts\/([0-9a-f-]{36})/)[1];

  await page.goto(`${BASE}/`);
  await page.locator("input[type=email]").fill(me.email);
  await page.locator("input[type=password]").fill("Test-pass-12345");
  await page.keyboard.press("Enter");
  await page.waitForURL(/dashboard/, { waitUntil: "commit" });

  // ---- practice ----
  await page.goto(`${BASE}/exams/${EXAM}`);
  await button("Start practice").click();
  await page.waitForURL(/attempts\//, { waitUntil: "commit" });
  await at(1);
  await article.getByRole("button").filter({ hasText: /^A/ }).first().waitFor();
  const practice = attempt();

  await step("nothing picked: the answer cannot be checked", async () => bar("Check answer").isDisabled());
  await step("picking the picked answer again takes it back", async () => {
    await option("A").click();
    await option("A").click();
    if (await pressed(option("A"))) throw new Error("still picked by click");
    await page.keyboard.press("a");
    await page.keyboard.press("a");
    if (await pressed(option("A"))) throw new Error("still picked by key");
    return bar("Check answer").isDisabled();
  });
  await step("a key picks an option and Enter checks it", async () => {
    const wrong = ["A", "B", "C", "D"].find((l) => !right1.split(",").includes(l));
    await page.keyboard.press(wrong.toLowerCase());
    if (!(await pressed(option(wrong)))) throw new Error("not picked");
    await page.keyboard.press("Enter");
    await article.getByText(`Incorrect. Correct answer: ${right1}`).waitFor();
    await db(`select is_correct from attempt_answers where attempt_id='${practice}' and question_id='${question(1, "q.id")}'`, "f");
  });
  await step("retry clears the result, and the answer can be shown instead", async () => {
    await bar("Retry").click();
    await article.getByText("Incorrect. Correct answer").waitFor({ state: "hidden" });
    await button(/show the answer/).click();
    await article.getByText(`Not answered. Correct answer: ${right1}`).waitFor();
  });
  await step("the arrow keys move between questions", async () => {
    await page.keyboard.press("ArrowRight");
    await at(2);
    await page.keyboard.press("ArrowLeft");
    await at(1);
  });
  await step("a question with two answers takes two, not a third", async () => {
    await gridGo(5);
    await article.getByText("Select 2 answers").waitFor();
    await option("A").click();
    await option("C").click();
    await option("D").click();
    if (await pressed(option("D"))) throw new Error("a third was taken");
    await bar("Check answer").click();
    await article.getByText("Correct", { exact: true }).waitFor();
  });
  await step("a grouped question is answered row by row", async () => {
    await gridGo(3);
    await article.getByRole("group", { name: "Row 1" }).getByRole("button", { name: /Yes/ }).click();
    await article.getByText("1 of 2 rows answered").waitFor();
    const yes = article.getByRole("group", { name: "Row 1" }).getByRole("button", { name: /Yes/ });
    await yes.click();
    await article.getByText("Answer all 2 rows").waitFor();
    await yes.click();
    await article.getByRole("group", { name: "Row 2" }).getByRole("button", { name: /No/ }).click();
    await bar("Check answer").click();
    await article.getByText("Correct", { exact: true }).waitFor();
  });
  await step("an option is crossed out, and picking it brings it back", async () => {
    await gridGo(2);
    const cross = button("Cross out option A", article);
    await cross.click();
    if (!(await pressed(cross))) throw new Error("not crossed");
    await option("A").click();
    return !(await pressed(cross));
  });
  await step("a bookmark is saved and taken off", async () => {
    const q = `select count(*) from question_bookmarks where user_id='${me.uid}'`;
    await button("Bookmark").click();
    await db(q, "1");
    await button("Bookmarked").click();
    await db(q, "0");
  });
  await step("a report is sent", async () => {
    await button("Report a problem with this question").click();
    const dialog = page.getByRole("dialog", { name: "Report a problem with this question" });
    await dialog.getByRole("radio").first().check();
    await dialog.getByRole("textbox").fill("from the ui check");
    await button("Send report", dialog).click();
    await db(`select count(*) from question_reports where reporter_id='${me.uid}'`, "1");
    await button("You reported this question. Edit your report").waitFor();
  });
  await step("a note is saved and still there after moving away", async () => {
    await page.locator("#note").fill("**kept** note");
    await db(`select content from question_notes where user_id='${me.uid}'`, "**kept** note");
    await page.keyboard.press("Tab");
    await gridGo(4);
    await gridGo(2);
    await page.locator("strong", { hasText: "kept" }).waitFor();
  });
  await step("words of a question are highlighted with H", async () => {
    await gridGo(1);
    await settled();
    await page.evaluate(() => {
      const root = document.querySelector('[data-hl-region="q"]');
      const node = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, (n) => (n.data.trim().length > 12 ? 1 : 3)).nextNode();
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 9);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    });
    await page.keyboard.press("h");
    await db(`select jsonb_array_length(items) from question_highlights where user_id='${me.uid}'`, "1");
    await until(() => page.evaluate(() => CSS.highlights.get("question-highlight")?.size ?? 0), 1);
  });
  await step("a reload comes back to the same question with its result", async () => {
    await gridGo(5);
    // The position is written a few seconds after it changes, not on every move.
    await db(`select current_index from attempts where id='${practice}'`, "4");
    await page.reload();
    await at(5);
    await article.getByText("Correct", { exact: true }).waitFor();
  });

  // ---- the same session as a sheet ----
  const grid = page.locator(".xl-grid");
  await step("the sheet view shows the question and takes keys", async () => {
    await gridGo(6);
    await button("Sheet view").click();
    await grid.getByText("Validate (Enter)").waitFor();
    await page.keyboard.press("a");
    await page.keyboard.press("Enter");
    await grid.getByText("Clear and try again").waitFor();
  });
  await step("the sheet's list jumps to a record", async () => {
    await page.getByRole("tab", { name: "Sheet2" }).click();
    await grid.getByRole("button", { name: /^Item 8:/ }).click();
    await page.getByText("8 of 40 records").waitFor();
  });
  await step("a comment written in the sheet is saved", async () => {
    await grid.getByRole("button", { name: "Add comment…" }).click();
    await page.getByRole("textbox", { name: "Comment" }).fill("from the sheet");
    await grid.getByText("Description").click();
    await db(`select count(*) from question_notes where user_id='${me.uid}' and content='from the sheet'`, "1");
  });
  await step("Ctrl+` leaves the sheet and comes back", async () => {
    await page.keyboard.press("Control+Backquote");
    await at(8);
    await page.keyboard.press("Control+Backquote");
    await grid.getByText("Validate (Enter)").waitFor();
    await button("Leave the sheet view").click();
    await at(8);
  });

  await step("the text can be made smaller than 90%", async () => {
    const smaller = button("Smaller text").filter({ visible: true }).first();
    await smaller.click();
    await smaller.click();
    await page.getByText("Text size 80 percent").first().waitFor({ state: "attached" });
    if (!(await smaller.isDisabled())) throw new Error("can still go smaller");
    const larger = button("Larger text").filter({ visible: true }).first();
    await larger.click();
    await larger.click();
  });
  await step("the dashboard shows the session count and the total", async () => {
    await page.goto(`${BASE}/dashboard`);
    const total = sql(`select count(*) from user_question_progress where user_id='${me.uid}'`);
    await page.getByText(`/${TOTAL} this session`).filter({ visible: true }).first().waitFor();
    await page.getByText(`${total} answered in total`).filter({ visible: true }).first().waitFor();
    await page.goto(`${BASE}/attempts/${practice}`);
    await article.getByText(`of ${TOTAL}`).waitFor();
  });

  await step("without a graphics card the map is a flat grid that opens a question of the session", async () => {
    await page.goto(`${BASE}/exams/${EXAM}`);
    await page.getByRole("link", { name: "3D progress map" }).click();
    await page.locator('[data-ready="flat"]').waitFor();
    const answered = Number(sql(`select count(*) from user_question_progress where user_id='${me.uid}'`));
    await page.getByRole("button", { name: `Not answered yet ${TOTAL - answered}` }).waitFor();
    await page.getByRole("button", { name: /^Question 7, / }).click();
    await page.getByRole("link", { name: "Open in your session" }).click();
    await at(7);
  });
  await step("the map's number field goes past a question that is held back", async () => {
    const id10 = question(10, "q.id");
    const hold = (on) => sql(`update questions set needs_review=${on} where id='${id10}'`);
    hold(true);
    try {
      await page.goto(`${BASE}/exams/${EXAM}/map`);
      await page.locator('[data-ready="flat"]').waitFor();
      const field = page.getByRole("spinbutton", { name: "Question number to select" });
      const shows = (n) => until(() => field.inputValue(), n);
      await field.fill("9");
      await button("Increase").click();
      await shows("11");
      await button("Decrease").click();
      await shows("9");
      await field.press("ArrowUp");
      await shows("11");
      await field.fill("10");
      await field.blur();
      await shows("11"); // there is no 10: the next one there is
      await field.fill("");
      await field.pressSequentially("23");
      await page.getByRole("status").filter({ hasText: "Question 23" }).waitFor();
    } finally {
      hold(false);
      await page.goto(`${BASE}/attempts/${practice}`); // the next steps go on from the session
      await article.getByText(`of ${TOTAL}`).waitFor();
    }
  });
  await step("with a graphics card the map is drawn in 3D", async () => {
    const other = await page.context().newPage();
    // this browser has none: say it has one, and let WebGL be drawn by the processor
    await other.addInitScript(() => {
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, options) {
        return context.call(this, kind, options && { ...options, failIfMajorPerformanceCaveat: false });
      };
      const read = WebGL2RenderingContext.prototype.getParameter;
      WebGL2RenderingContext.prototype.getParameter = function (name) {
        return name === 0x9246 || name === this.RENDERER ? "test graphics card" : read.call(this, name); // 0x9246: the unmasked name
      };
    });
    other.on("pageerror", (e) => errors.push(e.message));
    other.setDefaultTimeout(60_000);
    await other.goto(`${BASE}/exams/${EXAM}/map`);
    await other.locator('[data-ready="3d"] canvas').waitFor();
    await other.close();
  });

  // ---- flashcards ----
  const answerSide = page.getByRole("region", { name: "Answer side" });
  const onCard = (n, of) => page.getByRole("status").filter({ hasText: `Card ${n} of ${of}` }).waitFor();
  // the text of the file a button saves, read in the page: a snap Chromium keeps its downloads in a /tmp of its own
  const saved = async (name) => {
    await page.evaluate(() => {
      window.savedText = null;
      const make = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (blob) => {
        blob.text().then((text) => (window.savedText = text));
        URL.createObjectURL = make;
        return make(blob);
      };
    });
    await button(name).click();
    await page.waitForFunction(() => window.savedText !== null);
    return page.evaluate(() => window.savedText);
  };
  await step("flashcards turn over, and a round ends with the ones to see again", async () => {
    await page.goto(`${BASE}/flashcards/exam/${EXAM}?source=range&from=1&to=3`);
    await onCard(1, 3);
    await button("Show answer").click();
    await answerSide.getByText("Question 1 · answer").waitFor();
    await until(() => answerSide.getByText("Correct answer", { exact: true }).count(), right1.split(",").length);
    await button("Got it").click();
    await onCard(2, 3);
    await page.keyboard.press(" ");
    await button("Again").waitFor();
    await page.keyboard.press("1");
    await onCard(3, 3);
    await button("Show answer").click();
    await answerSide.getByText("→ Yes").waitFor(); // the grouped question: each row with its answer
    await page.keyboard.press("2");
    await page.getByText("2 got it · 1 to see again").waitFor();
    await button("Study the 1 again").click();
    await onCard(1, 1);
  });
  await step("an export of an exam holds the wrong and bookmarked questions only", async () => {
    await page.goto(`${BASE}/flashcards`);
    const expected = Number(sql(`select count(*) from (select question_id from user_question_progress where user_id='${me.uid}' and last_correct is false union select question_id from question_bookmarks where user_id='${me.uid}') t`));
    const file = await saved("Export for Anki");
    const notes = file.split("\n").filter((l) => l.startsWith('"')).length;
    if (!expected || notes !== expected) throw new Error(`${notes} cards in the file, ${expected} expected`);
    return file.startsWith("#separator:tab\n#html:true\n");
  });
  await step("a deck is imported, studied, exported and deleted", async () => {
    await page.goto(`${BASE}/flashcards/import`);
    await page.getByRole("textbox", { name: /^Deck name/ }).fill("ui check deck");
    await page.getByRole("textbox", { name: /^Or paste the text/ }).fill("S3\tObject <storage>\nEC2\tVirtual servers\nno back\t");
    await page.getByText("2 cards found, 1 skipped").waitFor();
    await button("Import 2 cards").click();
    await page.waitForURL(/flashcards\/deck\//, { waitUntil: "commit" });
    await onCard(1, 2);
    await button("Show answer").click();
    await answerSide.getByText("Object <storage>").waitFor();
    const file = await saved("Export for Quizlet");
    if (file !== "S3\tObject <storage>\nEC2\tVirtual servers\n") throw new Error(JSON.stringify(file));
    await button("Delete deck").click();
    await button("Delete deck", page.getByRole("dialog")).click();
    await page.waitForURL(/\/flashcards$/, { waitUntil: "commit" });
    await page.getByText("No deck yet").waitFor();
    await db(`select count(*) from decks where user_id='${me.uid}'`, "0");
  });
  await page.goto(`${BASE}/attempts/${practice}`);
  await article.getByText(`of ${TOTAL}`).waitFor();

  // ---- finishing and review ----
  await step("finishing asks first and then shows the result", async () => {
    await button("Finish session").first().click();
    const dialog = page.getByRole("dialog", { name: "Finish session" });
    await button("Finish", dialog).click();
    await page.waitForURL(/\/result/, { waitUntil: "commit" });
    await db(`select status from attempts where id='${practice}'`, "submitted");
  });
  await step("a finished session is read-only in review", async () => {
    await page.goto(`${BASE}/attempts/${practice}`);
    await article.getByText(`of ${TOTAL}`).waitFor(); // review opens where the session stopped
    await gridGo(1);
    await article.getByText(/Correct answer|^Correct$/).first().waitFor();
    return (await button("Check answer").count()) === 0;
  });

  // ---- a timed exam ----
  await step("a timed exam saves picks and flags without showing answers", async () => {
    await page.goto(`${BASE}/exams/${EXAM}`);
    await button("Start timed exam").click();
    await button("Start exam", page.getByRole("dialog")).click();
    await page.waitForURL(/attempts\//, { waitUntil: "commit" });
    await at(1);
    await page.getByRole("timer", { name: "Time remaining" }).waitFor();
    await option("A").waitFor();
    const exam = attempt();
    await settled();
    await page.keyboard.press("b");
    // taken back, the answer is saved as empty; picked again, it is saved again
    await db(`select count(*) from attempt_answers where attempt_id='${exam}' and selected='{B}'`, "1");
    await page.keyboard.press("b");
    await db(`select count(*) from attempt_answers where attempt_id='${exam}' and selected='{}'`, "1");
    await page.keyboard.press("b");
    await button("Flag for review").click();
    await db(`select count(*) from attempt_answers where attempt_id='${exam}' and selected='{B}' and is_correct is null`, "1");
    await db(`select coalesce(array_length(flagged, 1), 0) from attempts where id='${exam}'`, "1");
    return (await button("Check answer").count()) === 0;
  });
  await step("submitting it lists the flagged question and grades", async () => {
    const exam = attempt();
    await button("Review answers and submit the exam").click();
    const dialog = page.getByRole("dialog", { name: "Submit exam" });
    await dialog.getByText("Flagged for review").waitFor();
    await button("Submit", dialog).click();
    await page.waitForURL(/\/result/, { waitUntil: "commit" });
    await db(`select status from attempts where id='${exam}'`, "submitted");
    // every question is marked against its own key, the one answer given is there, and the total counts the right ones
    const right = "coalesce(aa.selected @> q.correct_answers and aa.selected <@ q.correct_answers, false)";
    await db(
      `select bool_and(coalesce(aa.is_correct, false) = ${right}) and a.correct_count = count(*) filter (where ${right}) and count(*) filter (where aa.selected='{B}') = 1 from attempts a join attempt_answers aa on aa.attempt_id=a.id join questions q on q.id=aa.question_id where a.id='${exam}' group by a.id`,
      "t",
    );
  });
  check("no errors in the page", errors.length === 0, errors);
} finally {
  await browser?.close();
  try {
    if (restore) sql(restore);
  } finally {
    dropUsers(created);
  }
}
done();
