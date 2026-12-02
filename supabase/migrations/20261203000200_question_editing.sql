-- An admin can fix a question in the app instead of editing the JSON file and importing again.
-- Additive only (a nullable column, a table, new functions), so it is safe to apply BEFORE deploying the code that uses it.
--
--   * questions.edited_at   set when an admin edits the question by hand. The import script leaves such questions alone,
--                           otherwise the next import would quietly undo the fix.
--   * question_revisions    what each edit changed (before and after), read by the history page and its "restore" button.
--
-- Nothing here is readable by learners: the new column has no column grant (clients may select only the columns
-- granted in the first migration), and the table has RLS on with no grant and no policy, like admin_audit.

alter table public.questions add column edited_at timestamptz;

create table public.question_revisions (
  id bigint generated always as identity primary key,
  question_id uuid not null references public.questions (id) on delete cascade,
  edited_by uuid references auth.users (id) on delete set null,
  editor_email text,
  edited_at timestamptz not null default now(),
  before jsonb not null,
  after jsonb not null
);
create index question_revisions_question_idx on public.question_revisions (question_id, edited_at desc);

alter table public.question_revisions enable row level security;
revoke all on public.question_revisions from anon, authenticated;

-- ───────────── Read a question for editing (admin only; includes the solution) ─────────────
create or replace function public.admin_get_question_for_edit(p_question_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select jsonb_build_object(
      'id', q.id, 'exam_code', e.code, 'exam_title', e.title, 'number', q.number, 'source_id', q.source_id,
      'question_text', q.question_text, 'options', q.options, 'correct_answers', q.correct_answers,
      'explanation', coalesce(q.explanation, ''), 'is_active', q.is_active, 'needs_review', q.needs_review,
      'edited_at', q.edited_at,
      'edit_count', (select count(*) from public.question_revisions r where r.question_id = q.id),
      'last_editor', (select r.editor_email from public.question_revisions r
                       where r.question_id = q.id order by r.edited_at desc, r.id desc limit 1))
    into result
    from public.questions q join public.exams e on e.id = q.exam_id
   where q.id = p_question_id;
  return result;
end $$;

-- ───────────── Save an edit (admin only) ─────────────
-- Basic structure is checked here. The app also runs the full rules of src/lib/question-validation.ts first, so a saved
-- question is always one learners can be shown: needs_review is cleared. Questions that are no longer in the source file
-- (is_active = false) stay hidden.
--
-- Attempts already submitted keep the result they were graded with; an attempt still running is graded with the new answer.
create or replace function public.admin_update_question(
  p_question_id uuid, p_text text, p_options jsonb, p_correct text[], p_explanation text default ''
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  q public.questions;
  v_text text := btrim(coalesce(p_text, ''));
  v_expl text := btrim(coalesce(p_explanation, ''));
  v_count int;
  v_grouped boolean;
  v_hash text;
  v_before jsonb;
  v_after jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;

  select * into q from public.questions where id = p_question_id for update;
  if not found then raise exception 'question not found' using errcode = 'P0002'; end if;

  if v_text = '' or char_length(v_text) > 20000 then raise exception 'invalid question text' using errcode = '22023'; end if;
  if char_length(v_expl) > 20000 then raise exception 'explanation too long' using errcode = '22023'; end if;
  if p_options is null or jsonb_typeof(p_options) <> 'array' then raise exception 'invalid options' using errcode = '22023'; end if;
  v_count := jsonb_array_length(p_options);
  if v_count < 1 or v_count > 26 then raise exception 'invalid number of options' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_options) o where jsonb_typeof(o) <> 'string' or btrim(o #>> '{}') = '') then
    raise exception 'every option needs text' using errcode = '22023';
  end if;
  if p_correct is null or cardinality(p_correct) = 0 then raise exception 'no correct answer' using errcode = '22023'; end if;

  -- Grouped (HOTSPOT / DRAG DROP): every option is a "groupN:prompt | choices" row and the answers are "groupN:choice".
  v_grouped := not exists (select 1 from jsonb_array_elements_text(p_options) o where o !~ '^group[0-9]+:.*\|');
  if v_grouped then
    if exists (select 1 from unnest(p_correct) a where a !~ '^group[0-9]+:.+') then
      raise exception 'malformed grouped answer' using errcode = '22023';
    end if;
  else
    if v_count < 2 then raise exception 'at least two options are needed' using errcode = '22023'; end if;
    if exists (select 1 from unnest(p_correct) a where a !~ '^[A-Z]$' or ascii(a) - 64 > v_count) then
      raise exception 'an answer is outside the options' using errcode = '22023';
    end if;
  end if;

  v_before := jsonb_build_object('question_text', q.question_text, 'options', q.options, 'correct_answers', to_jsonb(q.correct_answers),
                                 'explanation', coalesce(q.explanation, ''), 'needs_review', q.needs_review);
  v_after := jsonb_build_object('question_text', v_text, 'options', p_options, 'correct_answers', to_jsonb(p_correct),
                                'explanation', v_expl, 'needs_review', false);
  v_hash := encode(sha256(convert_to(jsonb_build_array(v_text, p_options, to_jsonb(p_correct), v_expl, q.number)::text, 'utf8')), 'hex');

  update public.questions
     set question_text = v_text, options = p_options, correct_answers = p_correct, explanation = v_expl,
         content_hash = v_hash, needs_review = false, edited_at = now(), updated_at = now()
   where id = q.id;

  insert into public.question_revisions (question_id, edited_by, editor_email, before, after)
  values (q.id, auth.uid(), (select u.email::text from auth.users u where u.id = auth.uid()), v_before, v_after);

  -- A question that was hidden for a source error may be visible now: keep the exam's count right.
  update public.exams e
     set question_count = (select count(*)::int from public.questions x where x.exam_id = e.id and x.is_active and not x.needs_review)
   where e.id = q.exam_id;
end $$;

revoke all on function public.admin_get_question_for_edit(uuid), public.admin_update_question(uuid, text, jsonb, text[], text)
  from public, anon;
grant execute on function public.admin_get_question_for_edit(uuid), public.admin_update_question(uuid, text, jsonb, text[], text)
  to authenticated;
