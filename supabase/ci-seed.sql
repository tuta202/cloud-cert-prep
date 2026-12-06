-- Test data for the attack test on a fresh database (the GitHub Actions job "Security check"; locally it is not needed, because the
-- database there already holds the real exams). The test needs at least six published exams with questions, so this makes six made-up
-- ones, 40 questions each, a fifth of them with two correct answers. Nothing here is real exam content.
insert into public.exams (code, provider, title, question_count, default_question_total, default_duration_min, pass_percent, is_published)
select 'ci-exam-' || e, 'ci', 'CI test exam ' || e, 40, 20, 30, 70, true
  from generate_series(1, 6) as e
on conflict (code) do nothing;

insert into public.questions (exam_id, source_id, number, question_text, options, correct_answers, explanation, content_hash)
select x.id,
       'ci-' || x.code || '-' || n,
       n,
       'Question ' || n || ' of ' || x.title || '?',
       jsonb_build_array('First answer', 'Second answer', 'Third answer', 'Fourth answer'),
       case when n % 5 = 0 then array['A', 'C'] else array['A'] end,
       'Because of the first answer.',
       md5(x.code || ':' || n)
  from public.exams x, generate_series(1, 40) as n
 where x.provider = 'ci'
on conflict (exam_id, source_id) do nothing;
