# CloudCert Prep

[![CI](https://github.com/tuta202/cloud-cert-prep/actions/workflows/ci.yml/badge.svg)](https://github.com/tuta202/cloud-cert-prep/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A website for preparing for cloud and IT certifications (AWS, Google Cloud, Microsoft, CompTIA, PMI, Scrum.org, ISTQB, NVIDIA, Claude).
Learners do **untimed practice** with instant answers and explanations, or **timed mock exams**, keep notes on single questions,
and set **study goals per exam** (exam date, questions per day, streak). Accounts are created by an admin, who decides which exams each person may use.

Next.js 16 · TypeScript · Tailwind v4 · Supabase (Auth + Postgres + Storage) · deploys to Vercel.
Its sibling project is [`devnotes`](https://github.com/tuta202/devnotes); the two share one UI kit.

## Highlights

- **Highlights and term notes.** Select words in a question or in its explanation to highlight them, or add a note to a term. They are kept in your account (not the browser), come back every time the question does, and are listed on **My notes** under **Terms**.
- **Rules live in the database, not in the UI.** Row level security decides who sees which exam; the correct answers and explanations can only be read through functions that check the rules; grading and the exam clock are decided by the server. An automated attack suite (`npm run check:security`) tries to break these rules as an outsider.
- **Two modes:** practice (check a question and see the answer at once) and timed mock exams (answers revealed after you submit, pass mark per exam).
- **Study goals, notes and bookmarks** per question and per exam, plus a "report this question" flow with an in-app editor and edit history for admins.
- **Grouped questions** (HOTSPOT / DRAG DROP) graded with the same all-or-nothing rule as ordinary ones.
- **Fast and robust:** one database call per screen, a prerendered shell, answers queued and retried when the connection drops, installable as an app, focus mode for the exam screen.
- **No public sign-up.** An admin creates, resets and deletes accounts; every such action is logged.

How a learner and an admin use it, with examples: [`docs/business-flows.md`](docs/business-flows.md).

## Quick start

Needs Node.js and Docker.

```bash
npm install
cp .env.example .env.local
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,postgres-meta,supavisor
npx supabase status -o env      # copy API_URL, the publishable key and SERVICE_ROLE_KEY into .env.local
npm run import:questions -- data/gcp/pca.json     # load a question bank (see below)
npm run dev                     # http://localhost:3000
```

The first admin account is created with the Admin API and flagged in SQL; the steps are in [`docs/getting-started.md`](docs/getting-started.md).

**Question data is not in this repository.** The exam JSON files go in `data/` (one folder per vendor) and are git-ignored on purpose.
The format and the import are described in [`docs/data-model.md`](docs/data-model.md) and [`data/README.md`](data/README.md).

## Documentation

The documentation is written in Vietnamese (technical terms kept). Start at [`docs/README.md`](docs/README.md).

| Page | What it answers |
|---|---|
| [`docs/business-flows.md`](docs/business-flows.md) | What do learners and admins do, step by step, with examples? |
| [`docs/getting-started.md`](docs/getting-started.md) | How do I run it and configure it? |
| [`docs/architecture.md`](docs/architecture.md) | How is it put together? |
| [`docs/data-model.md`](docs/data-model.md) | Which tables and functions, and how are questions imported? |
| [`docs/security.md`](docs/security.md) | Why can nobody read the answers, and how is that verified? |
| [`docs/performance.md`](docs/performance.md) | What was optimised, and how was it measured? |
| [`docs/operations.md`](docs/operations.md) | How do I deploy, manage accounts, import data and back up? |
| [`docs/development.md`](docs/development.md) | Tests, conventions and traps when changing code |

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Run, build and serve the app |
| `npm test` · `npm run lint` | Unit tests (Vitest) and ESLint |
| `npm run import:questions -- <file or folder> [--dry-run]` | Load or update question banks |
| `npm run check:security` | Attack the **local** API as an outsider (needs `supabase start`) |
| `npm run check:ui-sync` | Check the code shared with `../devnotes` matches |
| `npm run backup` | Export every table and the account list to `backups/` (git-ignored) |

## Contributing, security and license

- Contributions are welcome: read [`CONTRIBUTING.md`](CONTRIBUTING.md).
- Found a vulnerability? Please follow [`SECURITY.md`](SECURITY.md) instead of opening a public issue.
- Changes are listed in [`CHANGELOG.md`](CHANGELOG.md).
- Released under the [MIT License](LICENSE). The licence covers the code only: exam names, vendor names and logos belong to their owners, and this project is not affiliated with or endorsed by any certification body or vendor.
