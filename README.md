# CloudCert Prep

Next.js 16 · TypeScript · Tailwind v4 · Supabase (Auth + Postgres).

Practice (instant answers) and timed mock exams for cloud and other IT certifications, with per-question notes, progress, and **study goals per exam**
(exam date, questions per day, streak). Accounts are created by an admin, who decides which exams each person may use.

**Documentation** (in Vietnamese, with the technical terms kept): start at [`docs/README.md`](docs/README.md): architecture, data model, security, performance, operations.
Its sibling project is `devnotes` (blog and notebook); the two share one UI kit (`npm run check:ui-sync`).

## Setup
1. Create a Supabase project; copy the project URL and publishable (anon) key into `.env.local` (see `.env.example`).
2. Supabase → Authentication → Providers: keep Email enabled (sign-in uses email + password). Turn **off** "Allow new users to sign up": accounts are created by an admin inside the app (see Accounts and access).
3. Supabase → Authentication → URL Configuration: Site URL `http://localhost:3000`; add redirect URL `http://localhost:3000/auth/callback` (and your production URL later).
4. `npm install && npm run dev`.

## Database
Migrations live in `supabase/migrations/` (apply all files in order) (apply with `supabase link` + `supabase db push`, or paste into the SQL editor).
Question content is loaded separately from `data/`:

```bash
npm run import:questions -- data/gcp/pca.json --dry-run   # validate + diff
npm run import:questions -- data/gcp/pca.json              # needs SUPABASE_SERVICE_ROLE_KEY in .env.local
npm run import:questions -- data/aws/saa-c03.json
```
Clients cannot read `correct_answers` or `explanation`; use the RPCs `check_answer`, `reveal_answer`, `submit_attempt`.
When querying `questions` list the columns explicitly (`select *` is rejected by design).

## Local development with a real backend
Requires Docker. Starts Postgres + Auth + REST locally and applies `supabase/migrations/` automatically:

```bash
npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,mailpit,realtime,storage-api,postgres-meta,supavisor
npx supabase status -o env      # copy API_URL, ANON/PUBLISHABLE key and SERVICE_ROLE key into .env.local
npm run import:questions -- data/gcp/pca.json
npm run import:questions -- data/aws/saa-c03.json
npm run dev
```
Self sign-up is off locally too (`enable_signup = false` in `supabase/config.jsonc`, restart the stack to apply). Create the first account
with the Admin API using the local service key, then make it an admin (next section):
```bash
node --env-file=.env.local -e 'require("@supabase/supabase-js").createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY).auth.admin.createUser({email:"you@example.com",password:"a-long-password",email_confirm:true}).then(r=>console.log(r.error??"ok"))'
```

## Accounts and access
There is no public sign-up. An admin creates each account (Users → Add user: email + a temporary password the admin sets or
generates and sends to the person), then ticks the exams it may use (Manage). A new account sees **no exams** until then, and its
owner must choose their own password at the first sign-in (Account page). On a person's Manage page an admin can also fix a
mistyped email, reset a forgotten password (signs them out everywhere) or delete the account (removes all their data); every
such action is written to an activity log shown on the Users page.
These actions use the service-role key on the server only: set `SUPABASE_SERVICE_ROLE_KEY` in the host's environment
(Vercel: no `NEXT_PUBLIC_` prefix). `src/lib/supabase/admin.ts` is `server-only`, and every action first checks that the caller is an admin.
Admins can use every exam and manage everyone else. The admin flag is set by hand, once, in the SQL editor
(local: `docker exec -i <supabase_db> psql -U postgres`), never from the app:
```sql
insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
```
The rule is enforced in the database (RLS on `questions`, checks inside the attempt/answer functions), not just hidden in the UI.

## Install as an app and focus mode
- **Install**: the site has a web app manifest (`src/app/manifest.ts`), icons in `public/` and a service worker (`public/sw.js`, registered in production only).
  Browsers offer "Install app" (Chrome, Edge) or "Add to Home Screen" (Safari, Android) and it then opens in its own window, on the dashboard.
  The service worker keeps built scripts and styles for faster starts and shows a short "You are offline" page when a page cannot be loaded. It never saves
  pages (they hold one person's answers and notes), so reading offline is not possible; an exam that is already open keeps queueing its answers by itself.
  To redraw the icons: `node scripts/make-pwa-icons.mjs`. To force a refresh of the cached files, change `VERSION` in `public/sw.js`.
- **Focus mode** (exam screen): the **Focus** button (corner-arrows icon) in the session's header row, or **Shift+F** (plain F chooses option F), hides the side rail and the top bar so the
  question gets the whole window; **Esc** or pressing the button again brings them back. It is not remembered and always ends when you leave the exam screen.

## Exam logos
Logos are files in the public Storage bucket `exam-logos`; each exam row keeps its link in `exams.logo_url`.
`scripts/lib/logos.ts` says which file belongs to which exam (AWS: one badge per certification, Microsoft: one badge
per level, every other exam: its vendor's logo). `npx tsx scripts/logo-sql.ts https://<project-ref>.supabase.co` prints
the SQL that sets all the links. Upload new files from the Storage page of the dashboard.

## Tests
```bash
npm test                            # Vitest: import validation + shipped question banks
npm run lint && npx tsc --noEmit
npm run check:ui-sync               # the shared UI kit must match ../devnotes (skipped when that folder is missing)
npm run backup                      # every table, the account list and a manifest into backups/ (git-ignored)
npm run check:security              # attacks the LOCAL API as outsiders; needs `supabase start`
```

`check:security` creates throwaway accounts through the local Admin API (deleted afterwards) and tries to read questions and answers of
exams they were not granted, to grant themselves access, and to tamper with attempts, using only the public key.
Run it after every change to a migration (RLS, grants, functions). It refuses to run against anything but localhost.

## Deploy (Vercel + Supabase cloud)
1. Create the Supabase project, run `supabase link --project-ref <ref>` then `supabase db push`.
2. Import the questions once with the cloud URL and service-role key (never put the service-role key in Vercel).
3. In Vercel set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Supabase → Auth → URL Configuration: set Site URL to the Vercel domain and add `https://<domain>/auth/callback` to redirect URLs.
