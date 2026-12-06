# Contributing to CloudCert Prep

Thanks for your interest. CloudCert Prep is a personal project, so there is no promise that every suggestion will be merged, but good bug reports,
small fixes and focused improvements are welcome.

## Before you start

- **Bugs and ideas:** open an issue using one of the templates. For anything bigger than a small fix, please open an issue first so we can agree on the approach.
- **A wrong answer or a typo in a question** is not a code bug: use the **Report** button on the question in the app.
- **Security problems:** do not open a public issue. Follow [SECURITY.md](SECURITY.md).
- **Read the docs for the area you change.** They are in Vietnamese (technical terms kept); start at [docs/README.md](docs/README.md). [docs/development.md](docs/development.md) lists the traps that have already cost time.
- This version of Next.js differs from older releases. Read the relevant guide in `node_modules/next/dist/docs/` before writing new code (see [AGENTS.md](AGENTS.md)).

## Set up

Needs Node.js and Docker. The short version is in the [README](README.md#quick-start); the full guide, with every environment variable and the first admin account, is
[docs/getting-started.md](docs/getting-started.md).

## Make a change

1. Fork the repository and create a branch from `main`.
2. Keep the change focused: one fix or feature per pull request.
3. Follow the style of the code around it. ESLint is the reference (`npm run lint`).
4. Add or update tests for logic that can be tested without a browser (`tests/`, Vitest).
5. Update the documentation under `docs/` and add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" when behaviour changes.

Continuous integration (`.github/workflows/ci.yml`) runs lint, a type check and the unit tests on every pull request and every push to `main`; a pull request should be green before it is merged. It does not run `build` or `check:ui-sync`, so run those yourself when they apply. A separate workflow (`security.yml`) runs `check:security` against a local Supabase (with made-up exams from `supabase/ci-seed.sql`) when `supabase/` or the script changes.

Before you open a pull request, run:

```bash
npm run lint
npx tsc --noEmit
npm test
npm run build            # when you changed routes, config or types
npm run check:security   # when you changed a migration, RLS, a grant or a function (needs a local `supabase start` with every migration applied)
npm run check:ui-sync    # when you changed the shared UI kit (needs ../devnotes next to this folder)
```

### Database changes

- Put them in a **new** migration in `supabase/migrations/` (never edit one that has been applied).
- Turn on row level security for every new table. For every new function: set `search_path`, `revoke execute … from public, anon`, grant it to the right role only, and check the caller's rights inside it. **Clients must never be able to read `correct_answers` or `explanation` directly.**
- Add a check for anything new to `scripts/security-check.mjs`, and run it.
- Additive migrations can be applied before the code is deployed; migrations that remove or change what running code calls need the opposite order. Say in the pull request which one yours is. Details: [docs/operations.md](docs/operations.md) section 1.

### The shared UI kit

`components/ui/*`, a few `lib` files and the CSS tokens are copied by hand between this repository and
[devnotes](https://github.com/tuta202/devnotes). If you change one of them, make the same change in both and run `npm run check:ui-sync` in each.

## Commit messages

A short imperative subject (about 70 characters), then a blank line and a few lines saying *why* when it is not obvious. Examples from the history:
`Add …`, `Fix …`, `Study goals per exam, and an All exams page instead of the exam grid on the dashboard`.

## Never commit

Secrets, keys, `.env.local`, backups (`backups/`), personal data, or **exam question files**: the question banks are not part of this repository and `data/*.json` is git-ignored on purpose.
The service-role key must never be set on the hosting platform; it is only used by the admin account actions on the server and by local scripts.

## License

By contributing you agree that your contribution is released under the [MIT License](LICENSE).
