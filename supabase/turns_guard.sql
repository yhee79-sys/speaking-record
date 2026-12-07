-- =====================================================================
-- 말하기 성장 기록장 — 대화 기록 저장 안전장치 (7단계)
-- rls.sql 다음에 실행. 여러 번 실행해도 안전함.
--
-- dialogue_turns에 행이 들어가는 "그 순간"에 DB 시각으로 다시 확인한다.
--   ① 세션이 열려 있는가(closed_at 없음, closes_at > now())
--   ② 기록의 단원 = 세션의 단원
--   ③ 학생이 세션의 반 소속인가
--   ④ 대화 세트(dialogue_id, matched_dialogue_id)가 그 단원 소속인가
-- 서버(API)도 먼저 확인하지만, 확인과 저장 사이에 세션이 닫히는 경우까지 막기 위한 마지막 방어선.
-- 오류 코드 SR001 = 세션 닫힘, SR002 = 기록 내용이 세션과 맞지 않음
-- =====================================================================
create or replace function public.dialogue_turns_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  s_class uuid;
  s_unit  uuid;
begin
  select class_id, unit_id into s_class, s_unit
    from public.class_sessions
   where id = new.session_id
     and closed_at is null
     and closes_at > now();
  if not found then
    raise exception '수업 세션이 닫혀 있어 기록을 저장할 수 없습니다.' using errcode = 'SR001';
  end if;

  if new.unit_id is distinct from s_unit then
    raise exception '세션의 단원과 다른 단원의 기록입니다.' using errcode = 'SR002';
  end if;

  if not exists (select 1 from public.students where id = new.student_id and class_id = s_class) then
    raise exception '세션의 반 학생이 아닙니다.' using errcode = 'SR002';
  end if;

  if new.dialogue_id is not null
     and not exists (select 1 from public.dialogues where id = new.dialogue_id and unit_id = s_unit) then
    raise exception '세션 단원의 대화 세트가 아닙니다.' using errcode = 'SR002';
  end if;

  if new.matched_dialogue_id is not null
     and not exists (select 1 from public.dialogues where id = new.matched_dialogue_id and unit_id = s_unit) then
    raise exception '세션 단원의 대화 세트가 아닙니다.' using errcode = 'SR002';
  end if;

  return new;
end;
$$;
revoke execute on function public.dialogue_turns_guard() from public, anon;

drop trigger if exists dialogue_turns_guard on public.dialogue_turns;
create trigger dialogue_turns_guard
  before insert on public.dialogue_turns
  for each row execute function public.dialogue_turns_guard();

-- 학생별 최근 기록 조회(저장 횟수 제한, 시도 순번 계산)용 색인
create index if not exists dialogue_turns_student_session_dialogue_idx
  on public.dialogue_turns (student_id, session_id, dialogue_id);

select '대화 기록 안전장치 설치 완료' as 결과;
