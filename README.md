# CloudCert Prep

Next.js 16 · TypeScript · Tailwind v4 · Supabase (Auth + Postgres).

## Setup
1. Create a Supabase project; copy the project URL and publishable (anon) key into `.env.local` (see `.env.example`).
2. Google Cloud Console → APIs & Services → Credentials → OAuth client (Web). Authorized redirect URI: `https://<project-ref>.supabase.co/auth/v1/callback`.
3. Supabase → Authentication → Providers → Google: paste the client ID and secret.
4. Supabase → Authentication → URL Configuration: Site URL `http://localhost:3000`; add redirect URL `http://localhost:3000/auth/callback` (and your production URL later).
5. `npm install && npm run dev`.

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
Google sign-in needs a real Google OAuth client; for local testing create an email user through the Auth admin API instead.

## Tests
```bash
npm test                            # Vitest: import validation + shipped question banks
npm run lint && npx tsc --noEmit
```

## Deploy (Vercel + Supabase cloud)
1. Create the Supabase project, run `supabase link --project-ref <ref>` then `supabase db push`.
2. Import the questions once with the cloud URL and service-role key (never put the service-role key in Vercel).
3. In Vercel set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Supabase → Auth → URL Configuration: set Site URL to the Vercel domain and add `https://<domain>/auth/callback` to redirect URLs; add the Supabase callback URL to the Google OAuth client.
