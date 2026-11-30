-- =====================================================================
-- 2026학년도 2학기 실제 수행평가 단원 (출처: UNIT_DATA.md)
--   5학년 8단원. What Would You Like?        — 음식을 권하고 이에 답하는 말하기
--   6학년 9단원. What Are You Going to Do?   — 계획을 묻고 답하는 활동하기
--
-- 하는 일
--   1) 안전 확인: 예시 단원·예시 평가 과제를 참조하는 세션이나 채점 기록이 있으면
--      아무것도 바꾸지 않고 멈춘다(→ cleanup_example_sessions.sql 먼저 실행).
--   2) 예시 데이터 삭제: 5학년 Lesson 1, 6학년 Lesson 1(대화 세트 포함), 예시 평가 과제
--   3) 실제 단원·대화 세트 5개씩·평가 과제(채점기준표 3점/2점/1점 + 종합 평가 기준 상·중·하) 추가
--
-- 전체가 하나의 블록이라 중간에 실패하면 아무것도 바뀌지 않는다.
-- 여러 번 실행해도 안전함(고정 id + 이미 있으면 건너뜀). 교사가 앱에서 고친 내용은 덮어쓰지 않는다.
--
-- 필수 단어는 판정과 같은 "정규화된 형태"로 저장한다.
--   I'd → i would,  I'm → i am   (학생이 I'd like / I would like 어느 쪽으로 말해도 통과)
-- =====================================================================

do $$
declare
  ex_units  uuid[] := array['00000000-0000-4000-8000-000000005001', '00000000-0000-4000-8000-000000006001']::uuid[];
  ex_task   uuid   := '00000000-0000-4000-8000-0000000a6001';
  n_open    int;
  n_session int;
  n_score   int;

  u5 uuid := '00000000-0000-4000-8000-000000005008';  -- 5학년 8단원
  u6 uuid := '00000000-0000-4000-8000-000000006009';  -- 6학년 9단원
  t5 uuid := '00000000-0000-4000-8000-0000000a5008';
  t6 uuid := '00000000-0000-4000-8000-0000000a6009';

  -- 채점기준표 공통 단계·"발음과 목소리" 요소
  voice jsonb := '{
    "id": "voice", "name": "발음과 목소리", "mode": null,
    "question": "상대방이 알아듣기 적합한 목소리와 발음으로 대화를 했는가?",
    "descriptions": [
      "상대방이 알아듣기 적합한 목소리와 발음으로 대화를 한 경우",
      "상대방이 알아들을 수 있는 목소리와 발음으로 대화를 한 경우",
      "상대방이 알아듣기에 미흡한 목소리와 발음으로 대화를 한 경우"
    ]
  }'::jsonb;
begin
  -- -------------------------------------------------------------------
  -- 1) 안전 확인
  -- -------------------------------------------------------------------
  select count(*) into n_open
  from public.class_sessions
  where (unit_id = any(ex_units) or task_id = ex_task)
    and closed_at is null and closes_at > now();
  if n_open > 0 then
    raise exception '예시 단원으로 열린 세션이 %개 있습니다. 교사 화면에서 "지금 종료"로 닫은 뒤 다시 실행하세요.', n_open;
  end if;

  select count(*) into n_session
  from public.class_sessions
  where unit_id = any(ex_units) or task_id = ex_task;
  if n_session > 0 then
    raise exception '예시 단원·예시 평가 과제를 참조하는 세션이 %개 있습니다(참여·대화 기록 포함). 시험용 세션이라면 supabase/cleanup_example_sessions.sql 을 먼저 실행하세요. 아무것도 바뀌지 않았습니다.', n_session;
  end if;

  select count(*) into n_score from public.assessment_scores where task_id = ex_task;
  if n_score > 0 then
    raise exception '예시 평가 과제에 채점 기록이 %개 있습니다. 확인 후 정리하세요. 아무것도 바뀌지 않았습니다.', n_score;
  end if;

  -- -------------------------------------------------------------------
  -- 2) 예시 데이터 삭제 (단원을 지우면 대화 세트도 함께 삭제)
  -- -------------------------------------------------------------------
  delete from public.assessment_tasks where id = ex_task;
  delete from public.units where id = any(ex_units);

  -- -------------------------------------------------------------------
  -- 3) 실제 단원
  -- -------------------------------------------------------------------
  insert into public.units (id, grade, title, sort_order) values
    (u5, 5, '8단원. What Would You Like?', 8),
    (u6, 6, '9단원. What Are You Going to Do?', 9)
  on conflict (id) do nothing;

  -- 5학년 8단원 대화 세트 (유연 4 + 엄격 1)
  insert into public.dialogues (
    id, unit_id, sort_order, judge_mode, icon,
    question_en, question_ko, question_variants,
    model_answers, required_words, answer_frame, stressed_words, chunked_answer,
    app_answers, hint_ko
  ) values
  ('00000000-0000-4000-8000-000000500801', u5, 1, 'flexible', '🍽️',
   'What would you like?', '무엇을 드시겠어요?',
   array['What would you like?', 'What would you like to eat?'],
   array['I''d like cheese pizza.', 'I''d like beef steak.', 'I''d like fruit salad.'],
   '{"groups": [["i"], ["would"], ["like"]], "ordered": true}',
   'I''d like ____.', array['WHAT', 'LIKE'], 'I''d like / cheese pizza.',
   array['I''d like tomato spaghetti.', 'I''d like beef steak, please.'],
   '친구에게 무엇을 먹고 싶은지 권하며 물어보세요.'),

  ('00000000-0000-4000-8000-000000500802', u5, 2, 'flexible', '🍝',
   'What would you like for lunch?', '점심으로 무엇을 드시겠어요?',
   array['What would you like for lunch?', 'What would you like to have for lunch?'],
   array['I''d like tomato spaghetti.', 'I''d like beef steak.'],
   '{"groups": [["i"], ["would"], ["like"]], "ordered": true}',
   'I''d like ____.', array['WHAT', 'LUNCH'], 'I''d like / tomato spaghetti.',
   array['I''d like cheese pizza.', 'I''d like beef steak.'],
   '점심으로 무엇을 먹고 싶은지 물어보세요.'),

  ('00000000-0000-4000-8000-000000500803', u5, 3, 'flexible', '🍰',
   'What would you like for dessert?', '디저트로 무엇을 드시겠어요?',
   array['What would you like for dessert?', 'What would you like to have for dessert?'],
   array['I''d like carrot cake.', 'I''d like fruit salad.'],
   '{"groups": [["i"], ["would"], ["like"]], "ordered": true}',
   'I''d like ____.', array['WHAT', 'DESsert'], 'I''d like / carrot cake.',
   array['I''d like fruit salad.', 'I''d like carrot cake, please.'],
   '디저트로 무엇을 먹고 싶은지 물어보세요.'),

  ('00000000-0000-4000-8000-000000500804', u5, 4, 'flexible', '🧃',
   'What would you like to drink?', '무엇을 마시겠어요?',
   array['What would you like to drink?', 'What would you like for a drink?'],
   array['I''d like orange juice.'],
   '{"groups": [["i"], ["would"], ["like"]], "ordered": true}',
   'I''d like ____.', array['WHAT', 'DRINK'], 'I''d like / orange juice.',
   array['I''d like orange juice, please.'],
   '무엇을 마시고 싶은지 물어보세요.'),

  ('00000000-0000-4000-8000-000000500805', u5, 5, 'strict', '🍕',
   'What would you like?', '무엇을 드시겠어요? (정확히 따라 말하기)',
   array['What would you like?', 'What would you like to eat?'],
   array['I''d like cheese pizza, please.'],
   '{"groups": [["i"], ["would"], ["like"], ["cheese"], ["pizza"]], "ordered": true}',
   'I''d like ____, please.', array['LIKE', 'PIzza'], 'I''d like / cheese pizza, / please.',
   array['I''d like cheese pizza, please.'],
   '피자를 먹고 싶은 친구에게 물어보세요.')
  on conflict (id) do nothing;

  -- 6학년 9단원 대화 세트 (유연 4 + 엄격 1)
  insert into public.dialogues (
    id, unit_id, sort_order, judge_mode, icon,
    question_en, question_ko, question_variants,
    model_answers, required_words, answer_frame, stressed_words, chunked_answer,
    app_answers, hint_ko
  ) values
  ('00000000-0000-4000-8000-000000600901', u6, 1, 'flexible', '📅',
   'What are you going to do this weekend?', '이번 주말에 무엇을 할 거니?',
   array['What are you going to do this weekend?', 'What will you do this weekend?'],
   array['I''m going to go camping.', 'I''m going to visit my grandparents.', 'I''m going to clean my room.'],
   '{"groups": [["i"], ["am"], ["going"], ["to"]], "ordered": true}',
   'I''m going to ____.', array['WHAT', 'DO', 'WEEKend'], 'I''m going to / go camping.',
   array['I''m going to watch a basketball game.', 'I''m going to stay home.'],
   '친구에게 이번 주말 계획을 물어보세요.'),

  ('00000000-0000-4000-8000-000000600902', u6, 2, 'flexible', '🌅',
   'What are you going to do tomorrow?', '내일 무엇을 할 거니?',
   array['What are you going to do tomorrow?', 'What will you do tomorrow?'],
   array['I''m going to study math.', 'I''m going to clean my room.'],
   '{"groups": [["i"], ["am"], ["going"], ["to"]], "ordered": true}',
   'I''m going to ____.', array['WHAT', 'DO', 'toMORrow'], 'I''m going to / study math.',
   array['I''m going to visit my grandparents.', 'I''m going to study math.'],
   '친구에게 내일 계획을 물어보세요.'),

  ('00000000-0000-4000-8000-000000600903', u6, 3, 'flexible', '🏫',
   'What are you going to do after school?', '방과 후에 무엇을 할 거니?',
   array['What are you going to do after school?', 'What will you do after school?'],
   array['I''m going to stay home.', 'I''m going to watch a basketball game.'],
   '{"groups": [["i"], ["am"], ["going"], ["to"]], "ordered": true}',
   'I''m going to ____.', array['WHAT', 'DO', 'afTER', 'SCHOOL'], 'I''m going to / stay home.',
   array['I''m going to go to the library.', 'I''m going to stay home.'],
   '친구에게 방과 후 계획을 물어보세요.'),

  ('00000000-0000-4000-8000-000000600904', u6, 4, 'flexible', '⛄',
   'What are you going to do this winter vacation?', '이번 겨울방학에 무엇을 할 거니?',
   array['What are you going to do this winter vacation?', 'What will you do this winter vacation?'],
   array['I''m going to visit my grandparents.', 'I''m going to go camping.'],
   '{"groups": [["i"], ["am"], ["going"], ["to"]], "ordered": true}',
   'I''m going to ____.', array['WHAT', 'DO', 'VAcation'], 'I''m going to / visit my grandparents.',
   array['I''m going to go skiing.', 'I''m going to visit my grandparents.'],
   '친구에게 겨울방학 계획을 물어보세요.'),

  ('00000000-0000-4000-8000-000000600905', u6, 5, 'strict', '⛺',
   'What are you going to do this weekend?', '이번 주말에 무엇을 할 거니? (정확히 따라 말하기)',
   array['What are you going to do this weekend?', 'What will you do this weekend?'],
   array['I''m going to go camping.'],
   '{"groups": [["i"], ["am"], ["going"], ["to"], ["go"], ["camping"]], "ordered": true}',
   'I''m going to ____.', array['GO', 'CAMPing'], 'I''m going to / go camping.',
   array['I''m going to go camping, too!'],
   '캠핑을 가는 친구에게 주말 계획을 물어보세요.')
  on conflict (id) do nothing;

  -- -------------------------------------------------------------------
  -- 4) 평가 과제
  -- rubric:
  --   levels   : 단계 이름(3점/2점/1점). criteria[].descriptions[i] = levels[i]의 기준
  --   criteria : id, name, question(평가 질문), mode(웹앱 연결: ask=모드2 질문하기, answer=모드1 대답하기)
  --   overall  : 종합 평가 기준 상·중·하
  --   meta     : 평가요소·시기·영역·유형·활동 어휘
  -- -------------------------------------------------------------------
  insert into public.assessment_tasks (id, grade, unit_id, title, standard, rubric) values
  (t5, 5, u5, '음식을 권하고 이에 답하는 말하기',
   '[6영02-07] 일상생활 주제에 관한 담화나 글의 세부 정보를 간단한 문장으로 묻거나 답한다.' || chr(10) ||
   '[6영02-10] 의사소통 활동에 흥미와 자신감을 가지고 참여하여 협력적으로 수행한다.' || chr(10) ||
   '[6영02-02] 실물, 그림, 동작 등을 보고 간단한 단어, 어구, 문장으로 말하거나 쓴다.',
   jsonb_build_object(
     'levels', '["3점", "2점", "1점"]'::jsonb,
     'criteria', jsonb_build_array(
       '{
         "id": "ask", "name": "묻는 표현", "mode": "ask",
         "question": "음식을 권하는 표현을 언어 형식에 맞게 말했는가?",
         "descriptions": [
           "음식을 권하는 표현을 언어 형식에 맞게 말한 경우 (90%~100% 충족)",
           "음식을 권하는 표현을 언어 형식에 대부분 맞게 말한 경우 (50%~89% 충족)",
           "음식을 권하는 표현을 언어 형식에 부분적으로 맞게 말한 경우 (50% 미만 충족)"
         ]
       }'::jsonb,
       '{
         "id": "answer", "name": "답하는 표현", "mode": "answer",
         "question": "음식을 권하는 말에 대한 대답을 언어 형식에 맞게 대답했는가?",
         "descriptions": [
           "음식을 권하는 말에 답하는 표현을 언어 형식에 맞게 말한 경우 (90%~100% 충족)",
           "음식을 권하는 말에 답하는 표현을 언어 형식에 대부분 맞게 말한 경우 (50%~89% 충족)",
           "음식을 권하는 말에 답하는 표현을 언어 형식에 부분적으로 맞게 말한 경우 (50% 미만 충족)"
         ]
       }'::jsonb,
       voice),
     'overall', '[
       {"level": "상", "description": "음식을 권하고 이에 답하는 다양한 표현을 상대방이 알아듣기에 알맞은 발음으로 언어 형식에 맞게 말할 수 있다."},
       {"level": "중", "description": "음식을 권하고 이에 답하는 간단한 표현을 상대방이 알아듣기에 적절한 발음으로 말할 수 있다."},
       {"level": "하", "description": "도움 자료를 활용하여 음식을 권하고 이에 답하는 표현 중 일부를 따라서 말할 수 있다."}
     ]'::jsonb,
     'meta', '{
       "element": "음식을 권하고 이에 답하는 말하기",
       "period": "9월 2주", "area": "표현", "type": "실기 평가(개인)",
       "vocabulary": ["beef steak", "carrot cake", "cheese pizza", "fruit salad", "tomato spaghetti", "orange juice"]
     }'::jsonb
   )),

  (t6, 6, u6, '계획을 묻고 답하는 활동하기',
   '[6영02-07] 일상생활 주제에 관한 담화나 글의 세부 정보를 간단한 문장으로 묻거나 답한다.' || chr(10) ||
   '[6영02-10] 의사소통 활동에 흥미와 자신감을 가지고 참여하여 협력적으로 수행한다.' || chr(10) ||
   '[6영02-01] 간단한 단어, 어구, 문장을 강세, 리듬, 억양에 맞게 말한다.',
   jsonb_build_object(
     'levels', '["3점", "2점", "1점"]'::jsonb,
     'criteria', jsonb_build_array(
       '{
         "id": "ask", "name": "묻는 표현", "mode": "ask",
         "question": "계획을 묻는 표현을 언어 형식에 맞게 말했는가?",
         "descriptions": [
           "계획을 묻는 표현을 언어 형식에 맞게 말한 경우 (90%~100% 충족)",
           "계획을 묻는 표현을 언어 형식에 대부분 맞게 말한 경우 (50%~89% 충족)",
           "계획을 묻는 표현을 언어 형식에 부분적으로 맞게 말한 경우 (50% 미만 충족)"
         ]
       }'::jsonb,
       '{
         "id": "answer", "name": "답하는 표현", "mode": "answer",
         "question": "계획을 묻는 말에 대한 대답을 언어 형식에 맞게 대답했는가?",
         "descriptions": [
           "계획을 묻는 말에 답하는 표현을 언어 형식에 맞게 말한 경우 (90%~100% 충족)",
           "계획을 묻는 말에 답하는 표현을 언어 형식에 대부분 맞게 말한 경우 (50%~89% 충족)",
           "계획을 묻는 말에 답하는 표현을 언어 형식에 부분적으로 맞게 말한 경우 (50% 미만 충족)"
         ]
       }'::jsonb,
       voice),
     'overall', '[
       {"level": "상", "description": "계획을 묻고 이에 답하는 다양한 표현을 상대방이 알아듣기에 알맞은 발음으로 언어 형식에 맞게 말할 수 있다."},
       {"level": "중", "description": "계획을 묻고 이에 답하는 간단한 표현을 상대방이 알아듣기에 적절한 발음으로 말할 수 있다."},
       {"level": "하", "description": "도움 자료를 활용하여 계획을 묻고 이에 답하는 표현 중 일부를 따라서 말할 수 있다."}
     ]'::jsonb,
     'meta', '{
       "element": "계획을 묻고 답하는 활동하기",
       "period": "10월 3주", "area": "표현", "type": "실기 평가(개인)",
       "vocabulary": ["clean my room", "go camping", "stay home", "study math", "visit my grandparents", "watch a basketball game"]
     }'::jsonb
   ))
  on conflict (id) do nothing;
end
$$;

-- 결과 확인 (기대값: 5학년 8단원 5개, 6학년 9단원 5개, 평가 과제 2개)
select u.grade as 학년, u.title as 단원, count(d.id) as 대화세트
from public.units u
left join public.dialogues d on d.unit_id = u.id
group by u.id, u.grade, u.title, u.sort_order
order by u.grade, u.sort_order;
