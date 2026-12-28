-- Flashcards: the answers of a few questions at a time, and decks of cards a person imports for themselves.
--
-- ADDITIVE: two new tables and two new functions. Apply it BEFORE deploying the code that uses them. By hand, like the others
-- (SQL Editor on the cloud). Daybook's tables are not touched.

-- The cards of up to 50 questions of one exam, with their answers. It opens nothing that was closed: a person who may use an exam can
-- already see every answer of it in a practice session (check_answer / reveal_answer).
create function public.study_cards(p_exam_id uuid, p_question_ids uuid[])
returns table (id uuid, number int, question_text text, options jsonb, correct_answers text[], explanation text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if (select auth.uid()) is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from public.my_exam_ids() x where x = p_exam_id) then
    raise exception 'no access to this exam' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_question_ids), 0) > 50 then raise exception 'too many cards at once' using errcode = '22023'; end if;
  return query
    select q.id, q.number, q.question_text, q.options, q.correct_answers, q.explanation
      from public.questions q
      join public.exams e on e.id = q.exam_id and e.is_published
     where q.exam_id = p_exam_id and q.id = any (p_question_ids) and q.is_active and not q.needs_review
     order by q.number;
end $$;

-- A person's own decks. Their text is plain text: the app never renders it as Markdown or HTML.
create table public.decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  card_count int not null check (card_count between 1 and 2000),
  created_at timestamptz not null default now()
);
create index decks_user_idx on public.decks (user_id, created_at desc);

create table public.deck_cards (
  deck_id uuid not null references public.decks (id) on delete cascade,
  position int not null,
  front text not null check (char_length(front) between 1 and 4000),
  back text not null check (char_length(back) between 1 and 8000),
  primary key (deck_id, position)
);

alter table public.decks enable row level security;
alter table public.deck_cards enable row level security;
revoke all on public.decks, public.deck_cards from anon, authenticated;
grant select, delete on public.decks to authenticated; -- decks are made only by import_deck; their cards go with them
grant select on public.deck_cards to authenticated;
create policy "own decks" on public.decks for select to authenticated using (user_id = (select auth.uid()));
create policy "delete own decks" on public.decks for delete to authenticated using (user_id = (select auth.uid()));
create policy "cards of own decks" on public.deck_cards for select to authenticated
  using (exists (select 1 from public.decks d where d.id = deck_id and d.user_id = (select auth.uid())));

-- One deck with all its cards, or nothing. `p_cards` is [{"front": "…", "back": "…"}, …] in order. The limits (2,000 cards a deck,
-- 2 MB a call, 50 decks a person) are here because the tables take no writes from the API.
create function public.import_deck(p_name text, p_cards jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  title text := btrim(coalesce(p_name, ''));
  total int;
  new_id uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if char_length(title) not between 1 and 100 then raise exception 'name must be 1 to 100 characters' using errcode = '22023'; end if;
  if jsonb_typeof(p_cards) is distinct from 'array' then raise exception 'cards must be a list' using errcode = '22023'; end if;
  total := jsonb_array_length(p_cards);
  if total not between 1 and 2000 then raise exception 'a deck holds 1 to 2000 cards' using errcode = '22023'; end if;
  if octet_length(p_cards::text) > 2000000 then raise exception 'the deck is too large' using errcode = '22023'; end if;

  -- two imports at once must not both slip under the limit
  perform pg_advisory_xact_lock(hashtextextended('import_deck:' || uid::text, 0));
  if (select count(*) from public.decks d where d.user_id = uid) >= 50 then
    raise exception 'you have 50 decks already' using errcode = '22023';
  end if;

  insert into public.decks (user_id, name, card_count) values (uid, title, total) returning id into new_id;
  insert into public.deck_cards (deck_id, position, front, back) -- the checks of the table refuse an empty or oversized side
  select new_id, t.ord::int, btrim(coalesce(t.card ->> 'front', '')), btrim(coalesce(t.card ->> 'back', ''))
    from jsonb_array_elements(p_cards) with ordinality as t(card, ord);
  return new_id;
end $$;

revoke all on function public.study_cards(uuid, uuid[]), public.import_deck(text, jsonb) from public, anon;
grant execute on function public.study_cards(uuid, uuid[]), public.import_deck(text, jsonb) to authenticated;
