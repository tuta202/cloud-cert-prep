-- Highlights and term notes on the words of a question and of its explanation.
--
-- A highlight is a quote with a little of the text before and after it (that is how it finds its place again when the question is
-- opened another time or an administrator has corrected the text; see src/lib/highlights.ts). It may carry a note of the learner's own:
-- a term looked up, what it means. `r` says which block of the question it is in: 'q' the question, 'e' the explanation.
--
--   * question_highlights: one row per person and question, `items` a list. Readable by its owner only; nobody writes the table directly.
--   * add_question_highlights / remove_question_highlights / set_question_highlight_note: the only ways to change it. They check that
--     the question is one of the caller's exams (otherwise P0002), keep only the known fields of each item (the column cannot store
--     anything else), refuse a malformed one (22023), and change the list inside one statement, so two devices adding at the same
--     moment both keep theirs. Past 50 per question the oldest plain highlight goes first; one with a note stays.
--   * Like a note, a highlight does NOT unlock the answer of a question (reveal_question still asks for a note).
--
-- Only adds things: apply it to the cloud BEFORE deploying the code that uses it.

create table public.question_highlights (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, question_id),
  constraint question_highlights_is_list check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 50),
  constraint question_highlights_size check (octet_length(items::text) <= 100000)
);

alter table public.question_highlights enable row level security;
revoke all on public.question_highlights from anon, authenticated;
grant select on public.question_highlights to authenticated;
create policy "own highlights" on public.question_highlights for select to authenticated
  using (user_id = (select auth.uid()));

create function public.add_question_highlights(p_question_id uuid, p_items jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  merged jsonb;
  it jsonb;
  clean jsonb;
  words text;
begin
  if me is null
     or not exists (select 1 from public.questions q where q.id = p_question_id and q.exam_id in (select public.my_exam_ids())) then
    raise exception 'question not found' using errcode = 'P0002';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 50 then
    raise exception 'invalid highlights' using errcode = '22023';
  end if;

  insert into public.question_highlights (user_id, question_id) values (me, p_question_id) on conflict do nothing;
  select h.items into merged from public.question_highlights h where h.user_id = me and h.question_id = p_question_id for update;

  for it in select e from jsonb_array_elements(p_items) as e loop
    if jsonb_typeof(it) is distinct from 'object'
       or jsonb_typeof(it -> 'id') is distinct from 'string' or char_length(it ->> 'id') not between 1 and 40
       or (it ->> 'r') is null or not ((it ->> 'r') = any (array['q', 'e']))
       or jsonb_typeof(it -> 'quote') is distinct from 'string' or char_length(btrim(it ->> 'quote')) = 0 or char_length(it ->> 'quote') > 1000
       or jsonb_typeof(it -> 'prefix') is distinct from 'string' or char_length(it ->> 'prefix') > 64
       or jsonb_typeof(it -> 'suffix') is distinct from 'string' or char_length(it ->> 'suffix') > 64
       or jsonb_typeof(it -> 't') is distinct from 'number'
       or (it ? 'n' and case
             when jsonb_typeof(it -> 'n') = 'number' then (it ->> 'n')::numeric not between 0 and 9999 or (it ->> 'n')::numeric <> trunc((it ->> 'n')::numeric)
             else true
           end)
       or (it ? 'note' and (jsonb_typeof(it -> 'note') is distinct from 'string' or char_length(it ->> 'note') > 1000)) then
      raise exception 'invalid highlight' using errcode = '22023';
    end if;
    clean := jsonb_build_object('id', it ->> 'id', 'r', it ->> 'r', 'quote', it ->> 'quote', 'prefix', it ->> 'prefix', 'suffix', it ->> 'suffix', 't', it -> 't');
    if it ? 'n' then
      clean := clean || jsonb_build_object('n', ((it ->> 'n')::numeric)::int);
    end if;
    words := nullif(btrim(it ->> 'note', E' \n\r\t'), '');
    if words is not null then
      clean := clean || jsonb_build_object('note', words);
    end if;
    if not exists (
      select 1 from jsonb_array_elements(merged) e
       where e ->> 'id' = clean ->> 'id'
          or (e ->> 'r' = clean ->> 'r' and e ->> 'quote' = clean ->> 'quote' and e ->> 'prefix' = clean ->> 'prefix'
              and (e ->> 'n' is null or clean ->> 'n' is null or e ->> 'n' = clean ->> 'n'))
    ) then
      merged := merged || jsonb_build_array(clean);
    end if;
  end loop;

  if jsonb_array_length(merged) > 50 then
    -- 50 stay, in their order: the ones with a note first, then the newest
    merged := (select jsonb_agg(x.e order by x.ord)
                 from (select e, ord from jsonb_array_elements(merged) with ordinality as t(e, ord)
                        order by (e ? 'note') desc, ord desc limit 50) x);
  end if;

  update public.question_highlights set items = merged, updated_at = now() where user_id = me and question_id = p_question_id;
end;
$$;

create function public.remove_question_highlights(p_question_id uuid, p_ids text[])
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null or not exists (select 1 from public.question_highlights h where h.user_id = me and h.question_id = p_question_id) then
    raise exception 'question not found' using errcode = 'P0002';
  end if;
  if p_ids is null or cardinality(p_ids) > 50 then
    raise exception 'invalid ids' using errcode = '22023';
  end if;
  update public.question_highlights h
     set items = coalesce((select jsonb_agg(t.e order by t.ord)
                             from jsonb_array_elements(h.items) with ordinality as t(e, ord)
                            where not (t.e ->> 'id' = any (p_ids))), '[]'::jsonb),
         updated_at = now()
   where h.user_id = me and h.question_id = p_question_id;
end;
$$;

create function public.set_question_highlight_note(p_question_id uuid, p_id text, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  cur jsonb;
  words text := nullif(btrim(coalesce(p_note, ''), E' \n\r\t'), '');
begin
  if me is null then
    raise exception 'question not found' using errcode = 'P0002';
  end if;
  if p_id is null or char_length(p_id) not between 1 and 40 or char_length(coalesce(words, '')) > 1000 then
    raise exception 'invalid note' using errcode = '22023';
  end if;

  select h.items into cur from public.question_highlights h where h.user_id = me and h.question_id = p_question_id for update;
  if cur is null or not exists (select 1 from jsonb_array_elements(cur) e where e ->> 'id' = p_id) then
    raise exception 'highlight not found' using errcode = 'P0002';
  end if;

  update public.question_highlights h
     set items = (select jsonb_agg(
                    case when t.e ->> 'id' <> p_id then t.e
                         when words is null then t.e - 'note'
                         else t.e || jsonb_build_object('note', words) end
                    order by t.ord)
                    from jsonb_array_elements(cur) with ordinality as t(e, ord)),
         updated_at = now()
   where h.user_id = me and h.question_id = p_question_id;
end;
$$;

revoke all on function public.add_question_highlights(uuid, jsonb), public.remove_question_highlights(uuid, text[]), public.set_question_highlight_note(uuid, text, text) from public, anon;
grant execute on function public.add_question_highlights(uuid, jsonb), public.remove_question_highlights(uuid, text[]), public.set_question_highlight_note(uuid, text, text) to authenticated;
