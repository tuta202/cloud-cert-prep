# Changelog

All notable changes to this project are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
The project is deployed continuously from `main` and has no numbered releases yet, so entries are grouped by date.

## [Unreleased]

### Changed (3D progress map: looks)
- Softer light, blocks darker at the foot with a soft shadow round them; in the dark theme the wrong and the selected ones glow.
- The camera swings in when the map opens, blocks land with a bounce and an island rises under the pointer (none of this with reduced motion).
- An island whose questions are all right gets a gold floor and a flag. No migration needed.

### Added (Flashcards)
- **Flashcards** that turn over in 3D: from the questions you got wrong, the ones you bookmarked or a range of numbers (also from an island of the progress map). Say **Got it** or **Again** and go over the ones you missed; nothing is recorded.
- **Export** for Anki and Quizlet: of an exam, the wrong and bookmarked questions with their answers; of your own deck, everything.
- **Import a deck** from Quizlet, Anki (plain text) or your own notes. Only you see it.
- **Migration `20261228000100_flashcards.sql` adds two tables and two functions: apply it to the cloud BEFORE deploying.**

### Fixed (Question numbers with gaps)
- On the progress map of an exam with questions held back for review, **+** and **−** step over the missing numbers and typing a number selects that question (**+** stuck at a gap, and typing could select another one).

### Changed (3D progress map)
- The floor is **islands of 100 questions** with their range and share of right answers; question 1 is front left. Clicking an island flies to it, and **Most wrong** lists islands.
- Selecting a block shows the first two lines of its question; a beam of light marks it, and unanswered blocks are quieter.
- On a wide screen the map fills the window, with the figures and the panel floating over it; on a narrow one the map comes first.
- Zoomed on an island, choosing a question of another one flies there; the view is kept when the window changes size and when you come back to the page.

### Added (3D progress map)
- **3D progress map** on the exam page: one block per question (right, wrong, not answered; wrong ones stand tallest), with the counts and the stretches with the most wrong answers, one press to fly to each. Turn, zoom, look from the top, fill the screen, hide a kind, pick a block or go to the next wrong one, and open that question in the session in progress. Starting a new session from the map asks first.
- Its colours (teal for right, red for wrong) can be told apart by colour-blind readers; a browser with no graphics card gets the map as a flat grid and does not download three.js.
- three.js is loaded by that page only. No migration needed.

### Added (Session and total counts, a smaller text size)
- **In progress** on the dashboard shows a practice session as `109/1019 this session` with `119 answered in total` (every session of that exam) below it.
- The exam screen has one smaller text size (80%).
- **Migration `20261227000100_dashboard_open_exam.sql` only adds a key to `get_dashboard`: apply it to the cloud before or after deploying.** Until then the total is not shown.

### Changed (Answers)
- Clicking the picked answer again (or pressing its key) takes it back, also on single-answer and row questions.

### Changed (Code only, no change on screen)
- The exam runner is split into hooks (data, checking, marks, submitting) and a question card.
- The matching of highlighted words and its page helpers are one file each, shared with devnotes (`highlight-text.ts`, `highlight-dom.ts`, in `check:ui-sync`).
- Unused icons and helpers are deleted.
- `npm run check:ui` drives a practice session, its sheet view and a timed exam in a real browser against the local stack (needs a Chromium; see `scripts/ui-check.mjs`).

### Fixed (Tables in notes)
- Notes and notes on highlighted words show tables, quotes and rules instead of the typed marks. Stored notes are unchanged.

### Added (Sheet view)
- A practice session can be shown as a spreadsheet (**Sheet view**, or `Ctrl+``; wide screens only). The choice is kept in a cookie; answers, checking and navigation work as before. The note on a question is a "Memo" row (saved and pasted into like the usual box). Words of the question and the explanation can be highlighted and noted as usual, and options struck through (right-click, the ribbon button or Shift + letter).
- Its window is laid out after a spreadsheet in the browser (title bar, tabs, one-row toolbar, formula bar, sheet tabs, status bar), with our own icon. The app launcher button or `Ctrl+`` leaves it.
- Changing tab or question keeps the cells of the grid and only rewrites them (it made all of them again, a visible pause).

### Fixed (The score of a practice session)
- It is the share of the **answered** questions that are right; skipped questions no longer count as wrong, and the results page and "Past sessions" show the same figure.

### Changed (Dependencies)
- Next.js 16.5.3, React 19.3.1, Tailwind 4.3.5 and the other patch and minor updates. Major versions are left for later.

### Added (Highlights and terms in questions)
- **Select words in a question or in its explanation to highlight them**, or choose **Add note** to write what a term means. They are kept in your account, so they come back every time the question does, on every device. Click a highlight to read its note, edit it or remove it; **H** highlights the selection. A line under the question number counts them and lists them (**Show in text** jumps to one). The options cannot be highlighted: they are the answer buttons.
- **My notes lists the terms too**: an exam with terms has a **Terms** tab with each word, what you wrote and its question; an exam with only terms opens on it. Before this the page said "No notes yet".
- A highlight does not open the answer of a question (only a note does, as before).
- **Migrations `20261222000100_question_highlights.sql` and `20261222000200_my_terms.sql` only add things: apply them to the cloud, in that order, BEFORE deploying.**

### Added (Images in question notes)
- **Paste, drop or choose an image** in the note on a question. It is shrunk in the browser (longest side 2000 px, WebP), stored in the public bucket `question-note-images` under a random name, and shown in the note; tap it to enlarge. Only the owner can add, list or delete the files; deleting an account removes them.
- **Migration `20261221000100_question_note_images.sql` only adds things: apply it to the cloud BEFORE deploying.**

### Changed (Markdown in question notes)
- A note on a question is **shown as Markdown** (`code`, **bold**, *italic*, links, headings, lists, fenced code), as in DevNotes, while practicing, on the question page and on **My notes**. **Edit** opens the text, **Done** shows it again. No HTML, tables or images; stored notes are unchanged.
- No migration needed.

### Fixed (Menus on a phone)
- On an exam page with a session open, the long **Continue** button wraps instead of pushing the page wider than the phone.
- On the narrowest phones **Check answer** is no longer cut off (**Next** shows its arrow only), and a long breadcrumb wraps.
- The theme menu and the exam's session options move sideways instead of running off a narrow screen; a lint rule asks for this on every new menu.

### Changed (The next step is closer)
- A **results page** offers the wrong questions of the exam in one press.
- On a narrow screen **In progress** comes first on the dashboard, and session names are not cut short.
- After an answer is checked, **Next** is the wide button and Retry the small one.

### Changed (Next step, search and the exam on a phone)
- **The exam page says how many questions you got wrong** and practices them in one press.
- **All exams has a search box** (name, code or vendor; accents do not matter).
- **On a phone the exam screen has one header row:** the menu button, the exam's name and **⋯** (text size, theme, Finish session). The question starts much higher.
- Moving between pages and between questions cross-fades where the browser supports view transitions.
- Lint rule `local/one-date-format`: dates are written "13 Dec 2026".

### Changed (New look: indigo)
- **CloudCert has its own look** and no longer has to match `devnotes`. Indigo is the one colour for buttons, the current page and progress; green and red mean only right and wrong. Light and dark themes; the browser tab and home-screen icons are indigo too.
- **A labelled side bar** replaces the icon rail on wide screens.
- **Exam screen:** one header row with the exam's name and a progress bar (on wide screens it replaces the top bar), and the Previous / Check / Next buttons stay at the bottom of the window.
- Fixed: the Previous button on phones and the two page arrows of the question list were squeezed to almost nothing.
- Fixed: the line of the 14-day chart dipped below zero just before a jump.
- `npm run check:ui-sync` now compares only the shared code, not components or colours. `tests/theme-tokens.test.ts` keeps the colours readable.

### Added (Wrong last time)
- **Practice the questions you got wrong.** The question pool of practice and of a customised timed exam has **Wrong last time**: the questions whose latest answer was wrong, "I don't know" included. Answering one right takes it off the list. In a timed exam only an answered, wrong question counts; a blank one does not.
- Earlier sessions count too: the migration fills the list from the answers already stored.
- **Migration `20261213000100_practice_wrong_answers.sql` only adds (a column, and the same functions): apply it to the cloud BEFORE deploying.**

### Fixed (Browser tab icon)
- **The browser tab showed no icon.** Naming the home-screen icon in the root metadata stopped Next.js from adding the link for `src/app/icon.svg` by itself. Both are named now, and `tests/app-icon.test.ts` keeps it that way. A browser may keep the old blank icon for a while: reload the page or reopen the tab.

### Changed (Practice and exam screen width)
- **The question and the question list are centred as one block** in the area right of the side bar, instead of spreading to both edges. The question column is at most 56rem (896 px), 60rem (960 px) from 1536 px wide; the 320 px list stays next to it (from 1280 px). Below 1280 px, where there is no list, the question column is centred too (it sat at the left before). The buttons in the bottom bar line up with the column, and the loading placeholder has the same width.

### Fixed and changed (UI audit)
Every page was checked at phone, tablet and desktop width, light and dark, with a script (overflow, names of controls, size of tap targets, contrast, headings, landmarks) and by hand through a practice session.
- **The practice screen no longer scrolls sideways on a phone.** The row above the question (focus, text size, "0 checked", "Finish session") could not wrap and pushed the page wider than the screen, cutting off "Finish session" and the bottom bar. It wraps now.
- **The "open question list" button in the bottom bar showed no icon** (its padding squeezed the icon to 2 px), so on phones and tablets there was no visible way to jump to another question. Fixed.
- **Every page has its own title** ("Progress · CloudCert Prep", "AWS · CloudCert Prep", …) instead of the same name everywhere; the practice and result pages have a heading for screen readers (the practice page had none), and the vendor page no longer skips a heading level.
- **Skip link.** The first Tab shows "Skip to content" and jumps over the side bar and top bar.
- **The theme menu works with the keyboard** (focus moves into it, arrows / Home / End, Escape returns to its button, Tab closes it).
- Small tap targets enlarged: the breadcrumb, "Back to results", "Show more", "I don't know · show the answer" (at least 24 px, 32–40 px for the last two).
- "1018 question(s)" now reads "1018 questions are" (and "1 question is"); "Statistics" on the dashboard has its own chart icon instead of repeating the target of "Study goals"; the 404 and error pages no longer sit in a second `<main>` taller than the screen; the "Edit this question" link opens with `rel="noopener noreferrer"`.

### Changed (shared UI kit, from the devnotes UI audit)
- **Buttons are taller on a touch screen** (small 40 px, normal 44 px; unchanged with a mouse).
- **Secondary text is darker** (`--fg-subtle` #5b6b82, at least 4.5:1 on every light surface; it was 4.37:1 on the soft grey tiles).

### Added
- GitHub Actions CI (`.github/workflows/ci.yml`): lint, type check and unit tests on every push to `main` and every pull request.
- **`check:security` now runs on GitHub** (`.github/workflows/security.yml`): a local Supabase on the runner, every migration, six made-up exams from `supabase/ci-seed.sql` (the real exam bank is not in the repository), then the attack test. It runs when `supabase/`, the script or the workflow changes, and by hand. It had never run on GitHub before, so the first run may need a small fix.

### Fixed
- **The browser's Back and Forward buttons now ask before leaving a page with unsaved work** (answers of a running exam that are not saved yet, a question being edited, the ticked exams of a user), like a click on a link already did. It uses the Navigation API; a browser without it behaves as before.
- **Two timed exams of the same exam could start at once.** The rule "one running timed exam per exam" was only checked by the app before it called the database, so a double submit or two tabs could both pass the check (24 simultaneous starts made 5 or 6 exams). The rule now lives in `create_attempt` behind a lock per person and exam: the second start waits, sees the running exam and is refused with the usual message. New migration `20261207000200_one_running_exam` (apply BEFORE deploying the app change). `check:security` fires 24 starts at once and expects exactly one; run without the lock it fails.
- Starting a practice session or closing a report could run twice on a double click (two sessions, two closings). The buttons are now off while the server works; the confirm dialogs ("Start new session", "Abandon exam" and the like) do the same.
- Leaving the page by a link inside the app now asks first when answers of a running exam are not saved yet, when a question is being edited with unsaved changes, or when the ticked exams of a user are not saved (closing the tab already asked for the exam).
- Closing the "Report a problem" dialog by accident (Esc, a click outside) no longer throws away the details already typed: it asks first.

### Changed
- **Lists show 20 per page** (My notes of an exam and the Needs review queue; they were 25), like the question history already did.
- **Page titles take one row.** The title, its one-line description and the page's buttons now share a row instead of stacking, so the content starts about 40 px higher on every page. The component is part of the UI kit shared with devnotes.
- Documentation reorganised: a short `README.md`; `docs/` split into getting started, business flows, development and operations; community files added (`LICENSE`, `CONTRIBUTING.md`, `SECURITY.md`, this changelog, GitHub issue and pull request templates).

## 2026-12-05

### Added
- `docs/business-flows.md`: how learners and admins use the app, with worked examples.

## 2026-12-04

### Added
- Installable app (PWA) and a focus mode for the exam screen.

## 2026-12-03

### Added
- A UI kit shared with `devnotes` (`npm run check:ui-sync`), an error boundary for the exam screen and `npm run backup`.

## 2026-12-02

### Added
- **Report a question**, fix it in the app (admins), keep its history, tell reporters what happened, and a review queue for questions hidden because of source errors.
- **Study goals per exam** (exam date, questions per day, streak) and an **All exams** page instead of the exam grid on the dashboard.
- **My notes grouped by exam**, in two levels.

### Changed
- Page numbers in pagination; one database call for the layout; a cheaper count of questions that need review.
- Breadcrumb in the top bar on wide screens, a scrollable side rail that keeps the current page in view, title and greeting in the top bar of the dashboard; the "Search my notes" bar was removed.

## 2026-11-30

### Added
- Admin users page: "Last active" from session refreshes.

## 2026-11-29

### Added
- Many exam vendors and the new question-bank format; vendor pages, question counts, and **per-exam access control**; a logo on every exam card (official Google Cloud and more Microsoft badges), served through the image optimizer (resized WebP, 30-day cache).
- Grouped questions (HOTSPOT / DRAG DROP).
- A review step before submitting, better phone layouts, and a Light / Dark / System theme menu.
- Account management by admins (reset password, change email, delete, forced change of temporary passwords) with an audit log; self sign-up removed.
- `npm run check:security`, a black-box access-control test against a local Supabase, and basic security headers.
- AZ-900 in the exam catalog; the system documentation.

## 2026-11-28

### Added
- First version: practice and timed exams, email and password sign-in, "I don't know", a range pool, bookmarks, notes, a dashboard of sessions in progress, and a minimalist education-style interface.
