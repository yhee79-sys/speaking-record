-- =====================================================================
-- 말하기 성장 기록장 — DB 스키마
-- 실행 순서: 1) schema.sql  2) rls.sql  3) seed.sql
-- Supabase 대시보드 → SQL Editor → New query 에 전체를 붙여넣고 Run.
-- 여러 번 실행해도 안전하도록(if not exists / create or replace) 작성함.
-- 참고: PLAN.md의 "order" 열은 SQL 예약어라 sort_order 로 이름을 바꿈.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 공통: updated_at 자동 갱신 트리거
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 반
-- ---------------------------------------------------------------------
create table if not exists public.classes (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,                 -- "5-1"
  grade       smallint not null check (grade in (5, 6)),
  sort_order  int not null default 0
);

-- ---------------------------------------------------------------------
-- 학생 (이름 없음: 반·번호만)
-- ---------------------------------------------------------------------
create table if not exists public.students (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  student_no  smallint not null check (student_no between 1 and 30),
  code_hash   text not null,                        -- bcrypt 해시(평문 저장 안 함)
  created_at  timestamptz not null default now(),
  unique (class_id, student_no)
);

-- ---------------------------------------------------------------------
-- 단원
-- ---------------------------------------------------------------------
create table if not exists public.units (
  id          uuid primary key default gen_random_uuid(),
  grade       smallint not null check (grade in (5, 6)),
  title       text not null,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists units_grade_order_idx on public.units (grade, sort_order);

-- ---------------------------------------------------------------------
-- 대화 세트
-- required_words 형식: {"groups": [["i"], ["played","visited",...]], "ordered": true}
--   각 그룹에서 최소 1단어가 나와야 하고, ordered면 그룹 순서대로 나와야 함.
-- stressed_words: 대문자 부분이 강세. 예) ["DO", "WEEKend"]
-- chunked_answer: "/"로 의미 덩어리를 끊은 문장. 예) "I played soccer / with my friends."
-- ---------------------------------------------------------------------
create table if not exists public.dialogues (
  id                 uuid primary key default gen_random_uuid(),
  unit_id            uuid not null references public.units(id) on delete cascade,
  question_en        text not null,
  question_ko        text not null default '',
  question_variants  text[] not null default '{}',
  model_answers      text[] not null default '{}',
  required_words     jsonb not null default '{"groups": [], "ordered": true}'::jsonb,
  judge_mode         text not null default 'flexible' check (judge_mode in ('strict', 'flexible')),
  app_answers        text[] not null default '{}',
  hint_ko            text not null default '',
  icon               text not null default '💬',
  answer_frame       text not null default '',
  stressed_words     text[] not null default '{}',
  chunked_answer     text not null default '',
  sort_order         int not null default 0,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists dialogues_unit_order_idx on public.dialogues (unit_id, sort_order);
drop trigger if exists dialogues_set_updated_at on public.dialogues;
create trigger dialogues_set_updated_at
  before update on public.dialogues
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 평가 과제와 채점기준표
-- rubric 형식:
--   {"levels": ["잘함","보통","노력 요함"],
--    "criteria": [{"id": "accuracy", "name": "정확성", "descriptions": ["…","…","…"]}, …]}
--   descriptions[i] 는 levels[i] 단계의 기준 설명
-- ---------------------------------------------------------------------
create table if not exists public.assessment_tasks (
  id          uuid primary key default gen_random_uuid(),
  grade       smallint not null check (grade in (5, 6)),
  unit_id     uuid references public.units(id) on delete set null,
  title       text not null,
  standard    text not null default '',
  rubric      jsonb not null default '{"levels": ["잘함","보통","노력 요함"], "criteria": []}'::jsonb,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 수업 세션
-- "열림" = closed_at is null and closes_at > now()  (DB 서버 시각 기준)
-- ---------------------------------------------------------------------
create table if not exists public.class_sessions (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  kind        text not null check (kind in ('practice', 'assessment')),
  unit_id     uuid not null references public.units(id) on delete restrict,
  task_id     uuid references public.assessment_tasks(id) on delete set null,
  opened_at   timestamptz not null default now(),
  closes_at   timestamptz not null,
  closed_at   timestamptz,
  created_by  uuid references auth.users(id) on delete set null,
  check (closes_at > opened_at)
);
create index if not exists class_sessions_class_closes_idx on public.class_sessions (class_id, closes_at);

-- 세션 참여(접속) 기록: heartbeat가 last_seen을 갱신
create table if not exists public.session_participants (
  session_id  uuid not null references public.class_sessions(id) on delete cascade,
  student_id  uuid not null references public.students(id) on delete cascade,
  first_seen  timestamptz not null default now(),
  last_seen   timestamptz not null default now(),
  primary key (session_id, student_id)
);

-- ---------------------------------------------------------------------
-- 대화 기록 (대화가 한 번 오갈 때마다 1행)
-- 최종 판정 = teacher_override가 있으면 그 값, 없으면 passed  → 뷰 turns_final
-- ---------------------------------------------------------------------
create table if not exists public.dialogue_turns (
  id                   uuid primary key default gen_random_uuid(),
  student_id           uuid not null references public.students(id) on delete cascade,
  session_id           uuid not null references public.class_sessions(id) on delete cascade,
  unit_id              uuid not null references public.units(id) on delete restrict,
  dialogue_id          uuid references public.dialogues(id) on delete set null, -- 연습 대상 대화 세트
  matched_dialogue_id  uuid references public.dialogues(id) on delete set null, -- 모드2: 학생 질문이 매칭된 세트
  mode                 text not null check (mode in ('answer', 'ask')),
  app_text             text not null default '',
  recognized_text      text not null default '',
  passed               boolean not null default false,
  score                real not null default 0 check (score between 0 and 1),
  is_novel             boolean not null default false,
  hint_level           smallint not null default 0 check (hint_level between 0 and 4),
  attempt_no           int not null default 1 check (attempt_no >= 1),
  skipped              boolean not null default false,
  missed_words         text[] not null default '{}',
  teacher_override     boolean,
  overridden_at        timestamptz,
  created_at           timestamptz not null default now()
);
create index if not exists dialogue_turns_session_idx on public.dialogue_turns (session_id);
create index if not exists dialogue_turns_student_created_idx on public.dialogue_turns (student_id, created_at);
create index if not exists dialogue_turns_dialogue_idx on public.dialogue_turns (dialogue_id);

-- ---------------------------------------------------------------------
-- 채점 결과 (같은 과제를 다시 평가하면 round 증가)
-- scores 형식: {"<criterion_id>": <levels 배열의 인덱스>}
-- ---------------------------------------------------------------------
create table if not exists public.assessment_scores (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.assessment_tasks(id) on delete cascade,
  student_id  uuid not null references public.students(id) on delete cascade,
  round       smallint not null default 1 check (round >= 1),
  scores      jsonb not null default '{}'::jsonb,
  memo        text not null default '',
  updated_at  timestamptz not null default now(),
  unique (task_id, student_id, round)
);
drop trigger if exists assessment_scores_set_updated_at on public.assessment_scores;
create trigger assessment_scores_set_updated_at
  before update on public.assessment_scores
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 학생 로그인 실패 기록 (5회 실패 시 잠시 잠금)
-- ---------------------------------------------------------------------
create table if not exists public.login_attempts (
  class_id      uuid not null references public.classes(id) on delete cascade,
  student_no    smallint not null,
  fail_count    int not null default 0,
  locked_until  timestamptz,
  updated_at    timestamptz not null default now(),
  primary key (class_id, student_no)
);

-- =====================================================================
-- 뷰 (security_invoker: 조회하는 사람의 권한·RLS를 그대로 적용)
-- =====================================================================
create or replace view public.open_sessions
with (security_invoker = true) as
select
  s.*,
  greatest(0, floor(extract(epoch from (s.closes_at - now()))))::int as remaining_seconds
from public.class_sessions s
where s.closed_at is null
  and s.closes_at > now();

create or replace view public.turns_final
with (security_invoker = true) as
select
  t.*,
  coalesce(t.teacher_override, t.passed) as final_passed
from public.dialogue_turns t;

-- =====================================================================
-- 함수
-- =====================================================================

-- 세션이 지금 열려 있는가 (DB 서버 시각 기준)
create or replace function public.is_session_open(p_session_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1 from public.class_sessions
    where id = p_session_id
      and closed_at is null
      and closes_at > now()
  );
$$;

-- 세션 열기 (교사 전용). 같은 반에 이미 열린 세션이 있으면 거부.
create or replace function public.open_session(
  p_class_id  uuid,
  p_kind      text,
  p_unit_id   uuid,
  p_task_id   uuid default null,
  p_minutes   int  default 40
)
returns public.class_sessions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_class public.classes;
  v_unit  public.units;
  v_task  public.assessment_tasks;
  v_row   public.class_sessions;
begin
  if p_minutes is null or p_minutes < 1 or p_minutes > 180 then
    raise exception '진행 시간은 1~180분이어야 합니다.';
  end if;

  -- 같은 반을 동시에 두 번 여는 것을 막기 위해 반 행을 잠금
  select * into v_class from public.classes where id = p_class_id for update;
  if not found then
    raise exception '반을 찾을 수 없습니다.';
  end if;

  select * into v_unit from public.units where id = p_unit_id;
  if not found then
    raise exception '단원을 찾을 수 없습니다.';
  end if;
  if v_unit.grade <> v_class.grade then
    raise exception '반(%학년)과 단원(%학년)의 학년이 다릅니다.', v_class.grade, v_unit.grade;
  end if;

  if p_kind = 'assessment' then
    if p_task_id is null then
      raise exception '평가 세션에는 평가 과제를 지정해야 합니다.';
    end if;
    select * into v_task from public.assessment_tasks where id = p_task_id;
    if not found then
      raise exception '평가 과제를 찾을 수 없습니다.';
    end if;
    if v_task.grade <> v_class.grade then
      raise exception '반과 평가 과제의 학년이 다릅니다.';
    end if;
  elsif p_kind = 'practice' then
    p_task_id := null;
  else
    raise exception '세션 종류는 practice 또는 assessment 여야 합니다.';
  end if;

  if exists (
    select 1 from public.class_sessions
    where class_id = p_class_id and closed_at is null and closes_at > now()
  ) then
    raise exception '% 반에는 이미 열린 세션이 있습니다.', v_class.code;
  end if;

  insert into public.class_sessions (class_id, kind, unit_id, task_id, opened_at, closes_at, created_by)
  values (p_class_id, p_kind, p_unit_id, p_task_id, now(), now() + make_interval(mins => p_minutes), auth.uid())
  returning * into v_row;

  return v_row;
end;
$$;

-- 세션 지금 종료 (교사 전용). 이미 닫혔으면 그대로 반환.
create or replace function public.close_session(p_session_id uuid)
returns public.class_sessions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.class_sessions;
begin
  update public.class_sessions
     set closed_at = now()
   where id = p_session_id
     and closed_at is null
     and closes_at > now()
  returning * into v_row;

  if not found then
    select * into v_row from public.class_sessions where id = p_session_id;
    if not found then
      raise exception '세션을 찾을 수 없습니다.';
    end if;
  end if;

  return v_row;
end;
$$;
