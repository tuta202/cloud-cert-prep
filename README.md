# CloudCert Prep

Next.js 16 · TypeScript · Tailwind v4 · Supabase (Auth + Postgres).

## Setup
1. Create a Supabase project; copy the project URL and publishable (anon) key into `.env.local` (see `.env.example`).
2. Supabase → Authentication → Providers: keep Email enabled (sign-in and sign-up use email + password).
3. Supabase → Authentication → URL Configuration: Site URL `http://localhost:3000`; add redirect URL `http://localhost:3000/auth/callback` (and your production URL later).
4. `npm install && npm run dev`.

See `../PLAN.md` for the full roadmap.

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
Sign up with any email on the local site; the local Supabase does not require email confirmation.

## Accounts and access
Anyone can sign up, but a new account sees **no exams** until an admin grants access (Users in the sidebar → Manage).
Admins can use every exam and manage everyone else. The admin flag is set by hand, once, in the SQL editor
(local: `docker exec -i <supabase_db> psql -U postgres`), never from the app:
```sql
insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
```
The rule is enforced in the database (RLS on `questions`, checks inside the attempt/answer functions), not just hidden in the UI.

## Exam logos
Logos are files in the public Storage bucket `exam-logos`; each exam row keeps its link in `exams.logo_url`.
`scripts/lib/logos.ts` says which file belongs to which exam (AWS: one badge per certification, Microsoft: one badge
per level, every other exam: its vendor's logo). `npx tsx scripts/logo-sql.ts https://<project-ref>.supabase.co` prints
the SQL that sets all the links. Upload new files from the Storage page of the dashboard.

## Tests
```bash
npm test                            # Vitest: import validation + shipped question banks
npm run lint && npx tsc --noEmit
npm run check:security              # attacks the LOCAL API as outsiders; needs `supabase start`
```

`check:security` signs up throwaway accounts (deleted afterwards) and tries to read questions and answers of
exams they were not granted, to grant themselves access, and to tamper with attempts, using only the public key.
Run it after every change to a migration (RLS, grants, functions). It refuses to run against anything but localhost.

## Deploy (Vercel + Supabase cloud)
1. Create the Supabase project, run `supabase link --project-ref <ref>` then `supabase db push`.
2. Import the questions once with the cloud URL and service-role key (never put the service-role key in Vercel).
3. In Vercel set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Supabase → Auth → URL Configuration: set Site URL to the Vercel domain and add `https://<domain>/auth/callback` to redirect URLs.
