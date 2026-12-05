## What and why

<!-- What does this change do, and why is it needed? Link an issue if there is one. -->

## Checklist

- [ ] `npm run lint`, `npx tsc --noEmit` and `npm test` pass
- [ ] `npm run build` passes (when routes or config changed)
- [ ] `npm run check:security` passes against a local `supabase start` (when a migration, RLS, grant or function changed), with a new check for anything new
- [ ] `npm run check:ui-sync` passes (when the shared UI kit changed; the same change is made in `devnotes`)
- [ ] Database changes are in a new migration; additive ones can be applied before the code, others are described in the PR (see `docs/operations.md` section 1)
- [ ] Documentation under `docs/` and `CHANGELOG.md` are updated for any behaviour change
- [ ] No secrets, keys, exam question files or personal data in the diff
