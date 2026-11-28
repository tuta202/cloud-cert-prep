-- CloudCert Prep: initial schema, RLS and grading RPCs.

-- ───────────────────────── Catalog (public to signed-in users) ─────────────────────────

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,                       -- 'GCP-PCA', 'SAA-C03'
  provider text not null check (provider in ('aws', 'gcp', 'azure')),
  title text not null,
  question_count int not null default 0,
  default_duration_min int not null default 120,
  default_question_total int not null default 50,
  pass_percent int not null default 70 check (pass_percent between 1 and 100),
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  source_id text not null,                         -- id from the source JSON
  number int not null,                             -- 1-based position in the source file
  question_text text not null,                     -- markdown
  options jsonb not null default '[]',             -- string[]; letter = index (A, B, ...)
  correct_answers text[] not null default '{}',    -- ['A','C']
  explanation text not null default '',            -- markdown
  answer_count int generated always as (cardinality(correct_answers)) stored,
  content_hash text not null,
  is_active boolean not null default true,         -- false = dropped from source, kept for history
  needs_review boolean not null default false,     -- failed validation at import
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (exam_id, source_id)
);
create index questions_exam_number_idx on public.questions (exam_id, number);

-- ───────────────────────── User data ─────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.question_notes (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  content text not null check (char_length(content) <= 5000),
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table public.question_bookmarks (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);

create table public.user_question_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  last_selected text[] not null default '{}',
  last_correct boolean not null,
  attempt_count int not null default 1,
  wrong_count int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index uqp_user_correct_idx on public.user_question_progress (user_id, last_correct);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null references public.exams (id) on delete cascade,
  mode text not null check (mode in ('practice', 'timed', 'exam')),
  config jsonb not null default '{}',              -- {showAnswer, shuffleQ, shuffleOpt, source, range, ...}
  question_ids uuid[] not null default '{}',       -- order fixed at creation
  option_orders jsonb not null default '{}',       -- {questionId: [2,0,3,1]} when options are shuffled
  duration_sec int,                                -- null = untimed
  started_at timestamptz not null default now(),
  deadline_at timestamptz,
  submitted_at timestamptz,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'expired')),
  current_index int not null default 0,            -- resume position
  correct_count int,
  score_percent numeric(5, 2)
);
create index attempts_user_exam_idx on public.attempts (user_id, exam_id, status);

create table public.attempt_answers (
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected text[] not null default '{}',           -- ORIGINAL letters, never the shuffled order
  is_correct boolean,                              -- written only by RPCs
  flagged boolean not null default false,
  time_spent_sec int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- ───────────────────────── Row Level Security ─────────────────────────

alter table public.exams enable row level security;
alter table public.questions enable row level security;
alter table public.profiles enable row level security;
alter table public.question_notes enable row level security;
alter table public.question_bookmarks enable row level security;
alter table public.user_question_progress enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;

create policy "exams readable by signed-in users" on public.exams
  for select to authenticated using (is_published);

create policy "questions readable by signed-in users" on public.questions
  for select to authenticated using (
    is_active and not needs_review and exists (select 1 from public.exams e where e.id = exam_id and e.is_published)
  );

create policy "own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "update own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own notes" on public.question_notes
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own bookmarks" on public.question_bookmarks
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "own progress" on public.user_question_progress
  for select to authenticated using (user_id = (select auth.uid()));

create policy "own attempts" on public.attempts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "update own attempt position" on public.attempts
  for update to authenticated
  using (user_id = (select auth.uid()) and status = 'in_progress')
  with check (user_id = (select auth.uid()));

create policy "own answers read" on public.attempt_answers
  for select to authenticated using (
    exists (select 1 from public.attempts a where a.id = attempt_id and a.user_id = (select auth.uid()))
  );
-- Writes only while the attempt is open (server clock, 5 s grace).
create policy "own answers write" on public.attempt_answers
  for insert to authenticated with check (
    exists (
      select 1 from public.attempts a
      where a.id = attempt_id and a.user_id = (select auth.uid()) and a.status = 'in_progress'
        and (a.deadline_at is null or now() < a.deadline_at + interval '5 seconds')
        and question_id = any (a.question_ids)
    )
  );
create policy "own answers update" on public.attempt_answers
  for update to authenticated
  using (
    exists (
      select 1 from public.attempts a
      where a.id = attempt_id and a.user_id = (select auth.uid()) and a.status = 'in_progress'
        and (a.deadline_at is null or now() < a.deadline_at + interval '5 seconds')
    )
  );

-- ───────────────────────── Column privileges (answer secrecy) ─────────────────────────
-- Clients must never read correct_answers / explanation directly: grading goes through RPCs.

revoke all on public.exams, public.questions, public.profiles, public.question_notes,
  public.question_bookmarks, public.user_question_progress, public.attempts,
  public.attempt_answers from anon, authenticated;

grant select on public.exams to authenticated;
grant select (id, exam_id, number, question_text, options, answer_count, needs_review)
  on public.questions to authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.question_notes, public.question_bookmarks to authenticated;
grant select on public.user_question_progress to authenticated;
grant select on public.attempts to authenticated;
grant update (current_index) on public.attempts to authenticated;
grant select on public.attempt_answers to authenticated;
grant insert (attempt_id, question_id, selected, flagged, time_spent_sec, updated_at)
  on public.attempt_answers to authenticated;
grant update (selected, flagged, time_spent_sec, updated_at) on public.attempt_answers to authenticated;

-- ───────────────────────── RPCs ─────────────────────────

-- May the answer for this attempt be shown right now?
create schema if not exists private;

create or replace function private.can_reveal(a public.attempts)
returns boolean language sql immutable as $$
  select a.status <> 'in_progress'
      or coalesce((a.config ->> 'showAnswer')::boolean, a.mode = 'practice');
$$;

-- Practice "Check Answer": save the answer, grade it, return the solution.
create or replace function public.check_answer(p_attempt_id uuid, p_question_id uuid, p_selected text[])
returns table (is_correct boolean, correct_answers text[], explanation text)
language plpgsql security definer set search_path = public as $$
declare
  a public.attempts;
  q public.questions;
  ok boolean;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if not private.can_reveal(a) then raise exception 'answers are hidden for this attempt' using errcode = '42501'; end if;
  if a.status = 'in_progress' and a.deadline_at is not null and now() > a.deadline_at + interval '5 seconds' then
    raise exception 'attempt expired' using errcode = '42501';
  end if;
  if not (p_question_id = any (a.question_ids)) then raise exception 'question not in attempt' using errcode = 'P0002'; end if;

  select * into q from public.questions where id = p_question_id;
  ok := (select coalesce(array_agg(x order by x), '{}') from unnest(p_selected) x)
      = (select coalesce(array_agg(x order by x), '{}') from unnest(q.correct_answers) x);

  if a.status = 'in_progress' then
    insert into public.attempt_answers (attempt_id, question_id, selected, is_correct)
    values (p_attempt_id, p_question_id, p_selected, ok)
    on conflict (attempt_id, question_id)
    do update set selected = excluded.selected, is_correct = excluded.is_correct, updated_at = now();

    insert into public.user_question_progress (user_id, question_id, last_selected, last_correct, wrong_count)
    values (a.user_id, p_question_id, p_selected, ok, case when ok then 0 else 1 end)
    on conflict (user_id, question_id)
    do update set last_selected = excluded.last_selected, last_correct = excluded.last_correct,
                  attempt_count = user_question_progress.attempt_count + 1,
                  wrong_count = user_question_progress.wrong_count + excluded.wrong_count,
                  updated_at = now();
  end if;

  return query select ok, q.correct_answers, q.explanation;
end $$;

-- Review a question's solution without grading (after submit, or when the attempt allows it).
create or replace function public.reveal_answer(p_attempt_id uuid, p_question_id uuid)
returns table (correct_answers text[], explanation text)
language plpgsql security definer set search_path = public as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if not private.can_reveal(a) then raise exception 'answers are hidden for this attempt' using errcode = '42501'; end if;
  if not (p_question_id = any (a.question_ids)) then raise exception 'question not in attempt' using errcode = 'P0002'; end if;
  return query select q.correct_answers, q.explanation from public.questions q where q.id = p_question_id;
end $$;

-- Grade the whole attempt on the server clock.
create or replace function public.submit_attempt(p_attempt_id uuid)
returns public.attempts
language plpgsql security definer set search_path = public as $$
declare
  a public.attempts;
  total int;
  correct int;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid() for update;
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if a.status <> 'in_progress' then return a; end if;

  -- Grade every question of the attempt; unanswered counts as wrong.
  insert into public.attempt_answers (attempt_id, question_id, selected)
  select a.id, qid, '{}' from unnest(a.question_ids) qid
  on conflict (attempt_id, question_id) do nothing;

  update public.attempt_answers aa
     set is_correct = (select coalesce(array_agg(x order by x), '{}') from unnest(aa.selected) x)
                    = (select coalesce(array_agg(x order by x), '{}') from unnest(q.correct_answers) x)
                      and cardinality(aa.selected) > 0
    from public.questions q
   where aa.attempt_id = a.id and q.id = aa.question_id;

  select count(*), count(*) filter (where is_correct) into total, correct
    from public.attempt_answers where attempt_id = a.id;

  -- Fold results into per-question progress (timed/exam modes record here).
  if a.mode <> 'practice' then
    insert into public.user_question_progress (user_id, question_id, last_selected, last_correct, wrong_count)
    select a.user_id, aa.question_id, aa.selected, aa.is_correct, case when aa.is_correct then 0 else 1 end
      from public.attempt_answers aa where aa.attempt_id = a.id and cardinality(aa.selected) > 0
    on conflict (user_id, question_id)
    do update set last_selected = excluded.last_selected, last_correct = excluded.last_correct,
                  attempt_count = user_question_progress.attempt_count + 1,
                  wrong_count = user_question_progress.wrong_count + excluded.wrong_count,
                  updated_at = now();
  end if;

  update public.attempts
     set status = case when deadline_at is not null and now() > deadline_at + interval '5 seconds'
                       then 'expired' else 'submitted' end,
         submitted_at = now(),
         correct_count = correct,
         score_percent = case when total = 0 then 0 else round(100.0 * correct / total, 2) end
   where id = a.id
   returning * into a;
  return a;
end $$;

revoke execute on function public.check_answer, public.reveal_answer, public.submit_attempt from public, anon;
grant execute on function public.check_answer, public.reveal_answer, public.submit_attempt to authenticated;
