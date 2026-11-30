-- =====================================================================
-- 말하기 성장 기록장 — 기본 데이터(seed)
-- rls.sql 다음에 실행. 여러 번 실행해도 중복 생성되지 않음(고정 id + on conflict).
-- 학생 코드는 넣지 않는다(3단계 교사 화면에서 발급).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 반 9개
-- ---------------------------------------------------------------------
insert into public.classes (code, grade, sort_order) values
  ('5-1', 5, 1), ('5-2', 5, 2), ('5-3', 5, 3), ('5-4', 5, 4), ('5-5', 5, 5),
  ('6-1', 6, 1), ('6-2', 6, 2), ('6-3', 6, 3), ('6-4', 6, 4)
on conflict (code) do nothing;

-- ---------------------------------------------------------------------
-- 단원: 5학년 1단원, 6학년 1단원
-- ---------------------------------------------------------------------
insert into public.units (id, grade, title, sort_order) values
  ('00000000-0000-4000-8000-000000005001', 5, 'Lesson 1. Nice to Meet You', 1),
  ('00000000-0000-4000-8000-000000006001', 6, 'Lesson 1. What Did You Do Last Weekend?', 1)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 5학년 1단원 대화 세트 3개 (엄격 1 + 유연 2)
-- ---------------------------------------------------------------------
insert into public.dialogues (
  id, unit_id, sort_order, judge_mode,
  question_en, question_ko, question_variants,
  model_answers, required_words, app_answers,
  hint_ko, icon, answer_frame, stressed_words, chunked_answer
) values
-- 1) 엄격: 정해진 인사 표현
(
  '00000000-0000-4000-8000-000000050101', '00000000-0000-4000-8000-000000005001', 1, 'strict',
  'Nice to meet you.', '만나서 반가워.',
  array['Nice to meet you.', 'Good to meet you.', 'Glad to meet you.'],
  array['Nice to meet you, too.'],
  '{"groups": [], "ordered": true}'::jsonb,
  array['Nice to meet you, too.'],
  '새 친구를 처음 만났어요. 반갑다고 인사해 보세요.', '🤝',
  'Nice to ____ you, too.',
  array['NICE', 'MEET', 'TOO'],
  'Nice to meet you, / too.'
),
-- 2) 유연: 출신 나라 (예시에 없는 나라도 인정)
(
  '00000000-0000-4000-8000-000000050102', '00000000-0000-4000-8000-000000005001', 2, 'flexible',
  'Where are you from?', '너는 어디에서 왔니?',
  array['Where are you from?', 'Where do you come from?'],
  array['I''m from Korea.', 'I''m from Canada.', 'I''m from China.'],
  '{"groups": [["i"], ["am"], ["from"]], "ordered": true}'::jsonb,
  array['I''m from Canada.', 'I''m from Australia.', 'I''m from Brazil.'],
  '새 친구가 어느 나라에서 왔는지 물어보세요.', '🌏',
  'I''m from ____.',
  array['WHERE', 'FROM', 'KOrea'],
  'I''m from / Korea.'
),
-- 3) 유연: 좋아하는 것 (예시에 없는 내용도 인정)
(
  '00000000-0000-4000-8000-000000050103', '00000000-0000-4000-8000-000000005001', 3, 'flexible',
  'What do you like?', '너는 무엇을 좋아하니?',
  array['What do you like?', 'What do you like to do?'],
  array['I like soccer.', 'I like music.', 'I like cats.'],
  '{"groups": [["i"], ["like", "love"]], "ordered": true}'::jsonb,
  array['I like soccer.', 'I like drawing pictures.', 'I love dogs.'],
  '새 친구가 무엇을 좋아하는지 물어보세요.', '⚽',
  'I like ____.',
  array['WHAT', 'LIKE', 'SOCcer'],
  'I like / soccer.'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 6학년 1단원 대화 세트 3개 (엄격 1 + 유연 2)
-- ---------------------------------------------------------------------
insert into public.dialogues (
  id, unit_id, sort_order, judge_mode,
  question_en, question_ko, question_variants,
  model_answers, required_words, app_answers,
  hint_ko, icon, answer_frame, stressed_words, chunked_answer
) values
-- 1) 유연: 지난 주말에 한 일 (I + 과거형 동사)
(
  '00000000-0000-4000-8000-000000060101', '00000000-0000-4000-8000-000000006001', 1, 'flexible',
  'What did you do last weekend?', '지난 주말에 무엇을 했니?',
  array['What did you do last weekend?', 'What did you do on the weekend?', 'What did you do over the weekend?'],
  array['I played soccer with my friends.', 'I played soccer.', 'I visited my grandma.', 'I went camping.', 'I watched a movie.'],
  '{"groups": [["i"], ["played","visited","went","watched","made","read","saw","ate","helped","cleaned","baked","did","had","rode","swam","studied","cooked","met","bought","listened","stayed","drew","sang","danced","walked","climbed","practiced","learned"]], "ordered": true}'::jsonb,
  array['I went camping with my family.', 'I watched a movie with my friends.', 'I visited my grandma.'],
  '친구에게 지난 주말에 무엇을 했는지 물어보세요.', '⚽',
  'I ____ last weekend.',
  array['DO', 'WEEKend', 'PLAYED', 'SOCcer'],
  'I played soccer / with my friends.'
),
-- 2) 엄격: 주말이 어땠는지 (정해진 짧은 대답)
(
  '00000000-0000-4000-8000-000000060102', '00000000-0000-4000-8000-000000006001', 2, 'strict',
  'How was your weekend?', '주말은 어땠니?',
  array['How was your weekend?', 'How was the weekend?'],
  array['It was great.', 'It was fun.', 'It was good.'],
  '{"groups": [], "ordered": true}'::jsonb,
  array['It was great!', 'It was fun.', 'It was so-so.'],
  '친구에게 주말이 어땠는지 물어보세요.', '😊',
  'It was ____.',
  array['HOW', 'WEEKend', 'GREAT'],
  'It was / great.'
),
-- 3) 유연: 어디에 갔는지 (I + went/visited)
(
  '00000000-0000-4000-8000-000000060103', '00000000-0000-4000-8000-000000006001', 3, 'flexible',
  'Where did you go?', '어디에 갔니?',
  array['Where did you go?', 'Where did you go last weekend?', 'Where did you go on the weekend?'],
  array['I went to the park with my dad.', 'I went to the park.', 'I went to the library.', 'I visited my grandma''s house.'],
  '{"groups": [["i"], ["went", "visited"]], "ordered": true}'::jsonb,
  array['I went to the beach.', 'I went to the zoo with my brother.', 'I visited my uncle''s house.'],
  '친구에게 주말에 어디에 갔는지 물어보세요.', '🏠',
  'I went to the ____.',
  array['WHERE', 'GO', 'PARK'],
  'I went to the park / with my dad.'
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- 예시 평가 과제 1개 (3요소 × 3단계)
-- 성취기준 문구는 예시입니다. 실제 교육과정 성취기준으로 바꿔 쓰세요(10단계 편집기).
-- ---------------------------------------------------------------------
insert into public.assessment_tasks (id, grade, unit_id, title, standard, rubric) values (
  '00000000-0000-4000-8000-0000000a6001', 6, '00000000-0000-4000-8000-000000006001',
  '지난 주말에 한 일 묻고 답하기',
  '지난 일에 대해 간단한 표현으로 묻고 답할 수 있다. (예시 문구)',
  '{
    "levels": ["잘함", "보통", "노력 요함"],
    "criteria": [
      {
        "id": "accuracy",
        "name": "정확성",
        "descriptions": [
          "과거형을 정확히 사용하여 묻고 답함",
          "과거형을 사용하나 일부 오류가 있음",
          "도움을 받아 과거형으로 묻고 답함"
        ]
      },
      {
        "id": "fluency",
        "name": "유창성",
        "descriptions": [
          "힌트 없이 자연스럽게 묻고 답함",
          "약간의 머뭇거림이나 힌트 사용 후 묻고 답함",
          "여러 단계의 힌트를 사용하여 묻고 답함"
        ]
      },
      {
        "id": "attitude",
        "name": "의사소통 태도",
        "descriptions": [
          "자신 있는 목소리로 적극적으로 대화에 참여함",
          "대화에 참여하나 목소리가 작거나 소극적임",
          "격려를 받아 대화에 참여함"
        ]
      }
    ]
  }'::jsonb
)
on conflict (id) do nothing;

-- 확인용: 실행 결과 창에 개수가 표시됨 (반 9, 단원 2, 대화 세트 6, 평가 과제 1)
select
  (select count(*) from public.classes)          as classes,
  (select count(*) from public.units)            as units,
  (select count(*) from public.dialogues)        as dialogues,
  (select count(*) from public.assessment_tasks) as assessment_tasks;
