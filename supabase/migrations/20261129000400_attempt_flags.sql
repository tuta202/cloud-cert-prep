-- "Flag for review" in a timed exam: the questions the person wants to come back to before submitting.
-- It belongs to the attempt (it disappears with it), unlike a bookmark, which belongs to the person and the question.
alter table public.attempts add column if not exists flagged uuid[] not null default '{}';
alter table public.attempts drop constraint if exists attempts_flagged_size;
alter table public.attempts add constraint attempts_flagged_size check (cardinality(flagged) <= 1000);

-- The runner updates this column directly, like current_index (RLS already limits updates to your own open attempt).
grant update (flagged) on public.attempts to authenticated;
