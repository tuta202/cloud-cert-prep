-- Per-exam access control.
--   * `admins`: accounts that manage other accounts. Rows are added by hand (see README), never from the app.
--   * `exam_access`: which exams a (non-admin) account may use. New accounts have none.
-- Admins can use every published exam. Access is enforced here, in the database:
--   - questions are only readable (RLS) for exams the caller may use
--   - the RPCs that start attempts or reveal answers check it too

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create table public.exam_access (
  user_id uuid not null references auth.users (id) on delete cascade,
  exam_id uuid not null references public.exams (id) on delete cascade,
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, exam_id)
);
create index exam_access_exam_idx on public.exam_access (exam_id);
alter table public.exam_access enable row level security;
revoke all on public.exam_access from anon, authenticated;
grant select on public.exam_access to authenticated;
create policy "own access" on public.exam_access for select to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- Helpers (security definer so callers need no direct access to `admins`)
-- ---------------------------------------------------------------------------------------------
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;

-- Exams the caller may use: everything published for an admin, otherwise the granted ones.
create function public.my_exam_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.exams e where e.is_published and public.is_admin()
  union
  select a.exam_id from public.exam_access a where a.user_id = (select auth.uid());
$$;

create function public.get_my_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'is_admin', public.is_admin(),
    'exam_ids', coalesce((select jsonb_agg(x) from public.my_exam_ids() x), '[]'::jsonb)
  );
$$;

revoke all on function public.is_admin(), public.my_exam_ids(), public.get_my_access() from public, anon;
grant execute on function public.is_admin(), public.my_exam_ids(), public.get_my_access() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Questions: readable only for exams the caller may use
-- ---------------------------------------------------------------------------------------------
drop policy "questions readable by signed-in users" on public.questions;
create policy "questions readable with exam access" on public.questions for select to authenticated
  using (
    is_active and not needs_review
    and exam_id in (select public.my_exam_ids())
    and exists (select 1 from public.exams e where e.id = questions.exam_id and e.is_published)
  );

-- ---------------------------------------------------------------------------------------------
-- RPCs that start attempts or reveal answers
-- ---------------------------------------------------------------------------------------------
create or replace function public.create_attempt(p_exam_id uuid, p_mode text, p_config jsonb default '{}'::jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $function$
declare
  uid uuid := auth.uid();
  e public.exams;
  src text := coalesce(p_config ->> 'source', 'all');
  lo int := coalesce((p_config ->> 'from')::int, 1);
  hi int := coalesce((p_config ->> 'to')::int, 2147483647);
  cnt int := (p_config ->> 'count')::int;
  shuffle boolean := coalesce((p_config ->> 'shuffleQ')::boolean, false);
  ids uuid[];
  dur int;
  new_id uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_mode not in ('practice', 'timed') then raise exception 'invalid mode'; end if;
  if src not in ('all', 'unanswered', 'bookmarked', 'noted') then raise exception 'invalid source'; end if;
  select * into e from public.exams where id = p_exam_id and is_published;
  if not found then raise exception 'exam not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.my_exam_ids() x where x = p_exam_id) then
    raise exception 'no access to this exam' using errcode = '42501';
  end if;

  select coalesce(array_agg(q.id order by case when shuffle then random() end, q.number), '{}')
    into ids
    from (
      select q.id, q.number
        from public.questions q
       where q.exam_id = p_exam_id and q.is_active and not q.needs_review
         and q.number between lo and hi
         and case src
               when 'all' then true
               when 'unanswered' then not exists (select 1 from public.user_question_progress p where p.user_id = uid and p.question_id = q.id)
               when 'bookmarked' then exists (select 1 from public.question_bookmarks b where b.user_id = uid and b.question_id = q.id)
               when 'noted' then exists (select 1 from public.question_notes n where n.user_id = uid and n.question_id = q.id)
             end
       order by case when shuffle then random() end, q.number
       limit coalesce(cnt, 2147483647)
    ) q;

  if cardinality(ids) = 0 then raise exception 'no questions match this selection' using errcode = 'P0002'; end if;

  if p_mode <> 'practice' then
    dur := coalesce((p_config ->> 'durationSec')::int, e.default_duration_min * 60);
  end if;

  insert into public.attempts (user_id, exam_id, mode, config, question_ids, deadline_at)
  values (uid, p_exam_id, p_mode, p_config, ids,
          case when dur is not null then now() + make_interval(secs => dur) end)
  returning id into new_id;
  return new_id;
end $function$;

create or replace function public.check_answer(p_attempt_id uuid, p_question_id uuid, p_selected text[])
returns table(is_correct boolean, correct_answers text[], explanation text)
language plpgsql security definer set search_path to 'public' as $function$
declare
  a public.attempts;
  q public.questions;
  ok boolean;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.my_exam_ids() x where x = a.exam_id) then
    raise exception 'no access to this exam' using errcode = '42501';
  end if;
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

    -- Progress only remembers that the question was answered, and when.
    insert into public.user_question_progress (user_id, question_id)
    values (a.user_id, p_question_id)
    on conflict (user_id, question_id) do update set updated_at = now();
  end if;

  return query select ok, q.correct_answers, q.explanation;
end $function$;

create or replace function public.reveal_answer(p_attempt_id uuid, p_question_id uuid)
returns table(correct_answers text[], explanation text)
language plpgsql security definer set search_path to 'public' as $function$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.my_exam_ids() x where x = a.exam_id) then
    raise exception 'no access to this exam' using errcode = '42501';
  end if;
  if not private.can_reveal(a) then raise exception 'answers are hidden for this attempt' using errcode = '42501'; end if;
  if not (p_question_id = any (a.question_ids)) then raise exception 'question not in attempt' using errcode = 'P0002'; end if;
  return query select q.correct_answers, q.explanation from public.questions q where q.id = p_question_id;
end $function$;

create or replace function public.reveal_question(p_question_id uuid)
returns table(correct_answers text[], explanation text)
language plpgsql security definer set search_path to 'public' as $function$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not exists (select 1 from public.question_notes n where n.user_id = auth.uid() and n.question_id = p_question_id) then
    raise exception 'no note on this question' using errcode = '42501';
  end if;
  return query
    select q.correct_answers, q.explanation
      from public.questions q
     where q.id = p_question_id and q.is_active and not q.needs_review
       and q.exam_id in (select public.my_exam_ids());
end $function$;

-- ---------------------------------------------------------------------------------------------
-- Admin API (every function re-checks is_admin(); the app never uses the service-role key)
-- ---------------------------------------------------------------------------------------------
create function public.admin_list_users()
returns table (id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, is_admin boolean, exam_count int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at,
           exists (select 1 from public.admins a where a.user_id = u.id),
           (select count(*)::int from public.exam_access x where x.user_id = u.id)
      from auth.users u
     order by u.created_at desc;
end $$;

create function public.admin_get_user(p_user_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u record;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select id, email::text as email, created_at, last_sign_in_at into u from auth.users where id = p_user_id;
  if not found then raise exception 'user not found' using errcode = 'P0002'; end if;
  return jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'is_admin', exists (select 1 from public.admins a where a.user_id = u.id),
    'exam_ids', coalesce((select jsonb_agg(x.exam_id) from public.exam_access x where x.user_id = u.id), '[]'::jsonb)
  );
end $$;

-- Replace the set of exams a user may use. Admins always have every exam, so they are left alone.
create function public.admin_set_user_access(p_user_id uuid, p_exam_ids uuid[])
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users where id = p_user_id) then raise exception 'user not found' using errcode = 'P0002'; end if;
  if exists (select 1 from public.admins where user_id = p_user_id) then raise exception 'admins already have every exam' using errcode = '22023'; end if;

  delete from public.exam_access where user_id = p_user_id and not (exam_id = any (coalesce(p_exam_ids, '{}')));
  insert into public.exam_access (user_id, exam_id, granted_by)
    select p_user_id, e.id, auth.uid()
      from public.exams e
     where e.id = any (coalesce(p_exam_ids, '{}'))
    on conflict do nothing;
end $$;

revoke all on function public.admin_list_users(), public.admin_get_user(uuid), public.admin_set_user_access(uuid, uuid[]) from public, anon;
grant execute on function public.admin_list_users(), public.admin_get_user(uuid), public.admin_set_user_access(uuid, uuid[]) to authenticated;
revoke all on function public.create_attempt(uuid, text, jsonb), public.check_answer(uuid, uuid, text[]),
  public.reveal_answer(uuid, uuid), public.reveal_question(uuid) from public, anon;
grant execute on function public.create_attempt(uuid, text, jsonb), public.check_answer(uuid, uuid, text[]),
  public.reveal_answer(uuid, uuid), public.reveal_question(uuid) to authenticated;
