-- =====================================================================
-- 예시 단원을 참조하는 "시험용" 수업 세션 정리
-- seed_units_2026_2.sql 을 실행하기 전에, 예시 단원(5학년 Lesson 1, 6학년 Lesson 1)이나
-- 예시 평가 과제로 열었던 세션이 남아 있으면 이 파일로 지운다.
--
-- ⚠️ 지워지는 것: 그 세션들 + 세션의 참여 기록 + 세션의 학생 대화 기록
--    실제 수업 기록이 아니라 개발 중 시험으로 연 세션일 때만 실행하세요.
--
-- 사용법: 1) 아래 [1] 부분만 먼저 실행해 무엇이 지워질지 확인
--         2) 괜찮으면 파일 전체를 실행
-- =====================================================================

-- [1] 지워질 세션 미리 보기
select
  c.code                         as 반,
  s.kind                         as 종류,
  s.opened_at at time zone 'Asia/Seoul' as 시작,
  (select count(*) from public.session_participants p where p.session_id = s.id) as 참여기록,
  (select count(*) from public.dialogue_turns t where t.session_id = s.id)       as 대화기록
from public.class_sessions s
join public.classes c on c.id = s.class_id
where s.unit_id in ('00000000-0000-4000-8000-000000005001', '00000000-0000-4000-8000-000000006001')
   or s.task_id = '00000000-0000-4000-8000-0000000a6001'
order by s.opened_at;

-- [2] 삭제 (참여 기록·대화 기록은 세션과 함께 자동 삭제)
delete from public.class_sessions
where unit_id in ('00000000-0000-4000-8000-000000005001', '00000000-0000-4000-8000-000000006001')
   or task_id = '00000000-0000-4000-8000-0000000a6001';

-- 확인: 0이면 정리 완료
select count(*) as 남은_예시_세션
from public.class_sessions
where unit_id in ('00000000-0000-4000-8000-000000005001', '00000000-0000-4000-8000-000000006001')
   or task_id = '00000000-0000-4000-8000-0000000a6001';
