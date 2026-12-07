-- =====================================================================
-- 말하기 성장 기록장 — 권한(GRANT)과 행 수준 보안(RLS)
-- schema.sql 다음에 실행. 여러 번 실행해도 안전함.
--
-- 역할 정리 (Supabase 새 키 방식)
--   publishable key 요청 → 로그인 전: anon / 교사 로그인 후: authenticated
--   secret key 요청      → service_role (RLS 무시, 서버 코드에서만 사용)
--
-- 정책
--   classes, units, dialogues : 누구나 읽기, 교사만 쓰기
--   나머지 테이블              : anon 접근 없음(권한 회수 + 정책 없음),
--                                교사 전체 접근, 학생 데이터는 서버(secret key) 경유
--   * 교사 = 로그인한 계정 중 app_metadata.role = 'teacher' 인 계정 (public.is_teacher()).
--     로그인만 한 계정·익명 로그인 계정은 교사가 아니다. 교사 표시는 grant_teacher.sql로 단다.
--   * 이중 방어로 Supabase Auth의 "회원가입 허용"과 "익명 로그인"도 반드시 끌 것.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0) 교사 판별 함수 (앱의 lib/auth/teacher-role.ts 와 같은 조건)
--    app_metadata는 사용자가 스스로 바꿀 수 없다(user_metadata와 다름).
-- ---------------------------------------------------------------------
create or replace function public.is_teacher()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'teacher'
     and not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
$$;
revoke execute on function public.is_teacher() from public, anon;
grant execute on function public.is_teacher() to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 1) 테이블 권한(GRANT): RLS 이전의 1차 방어선
-- ---------------------------------------------------------------------
-- 공개 테이블: anon은 읽기만
revoke all on public.classes, public.units, public.dialogues from anon;
grant select on public.classes, public.units, public.dialogues to anon;

-- 민감 테이블과 뷰: anon은 아무 권한 없음
revoke all on
  public.students,
  public.class_sessions,
  public.session_participants,
  public.dialogue_turns,
  public.assessment_tasks,
  public.assessment_scores,
  public.login_attempts,
  public.open_sessions,
  public.turns_final
from anon;

-- 로그인 계정(authenticated)과 서버(service_role)에 테이블 권한. 실제 행 접근은 아래 정책이 교사만 허용
grant select, insert, update, delete on
  public.classes,
  public.units,
  public.dialogues,
  public.students,
  public.class_sessions,
  public.session_participants,
  public.dialogue_turns,
  public.assessment_tasks,
  public.assessment_scores,
  public.login_attempts
to authenticated, service_role;
grant select on public.open_sessions, public.turns_final to authenticated, service_role;

-- 함수 실행 권한: 세션 열기·닫기는 교사만, 열림 확인은 교사·서버만
revoke execute on function public.open_session(uuid, text, uuid, uuid, int) from public, anon;
revoke execute on function public.close_session(uuid) from public, anon;
revoke execute on function public.is_session_open(uuid) from public, anon;
grant execute on function public.open_session(uuid, text, uuid, uuid, int) to authenticated, service_role;
grant execute on function public.close_session(uuid) to authenticated, service_role;
grant execute on function public.is_session_open(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2) RLS 켜기
-- ---------------------------------------------------------------------
alter table public.classes              enable row level security;
alter table public.units                enable row level security;
alter table public.dialogues            enable row level security;
alter table public.students             enable row level security;
alter table public.class_sessions       enable row level security;
alter table public.session_participants enable row level security;
alter table public.dialogue_turns       enable row level security;
alter table public.assessment_tasks     enable row level security;
alter table public.assessment_scores    enable row level security;
alter table public.login_attempts       enable row level security;

-- ---------------------------------------------------------------------
-- 3) 정책
-- ---------------------------------------------------------------------
-- 공개 읽기 (classes, units, dialogues)
drop policy if exists "public read" on public.classes;
create policy "public read" on public.classes
  for select to anon, authenticated using (true);

drop policy if exists "public read" on public.units;
create policy "public read" on public.units
  for select to anon, authenticated using (true);

drop policy if exists "public read" on public.dialogues;
create policy "public read" on public.dialogues
  for select to anon, authenticated using (true);

-- 교사 전체 접근 (모든 테이블) — 로그인했더라도 교사 표시가 없으면 아무 행도 읽기·쓰기 불가
drop policy if exists "teacher all" on public.classes;
create policy "teacher all" on public.classes
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.units;
create policy "teacher all" on public.units
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.dialogues;
create policy "teacher all" on public.dialogues
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.students;
create policy "teacher all" on public.students
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.class_sessions;
create policy "teacher all" on public.class_sessions
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.session_participants;
create policy "teacher all" on public.session_participants
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.dialogue_turns;
create policy "teacher all" on public.dialogue_turns
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.assessment_tasks;
create policy "teacher all" on public.assessment_tasks
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.assessment_scores;
create policy "teacher all" on public.assessment_scores
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

drop policy if exists "teacher all" on public.login_attempts;
create policy "teacher all" on public.login_attempts
  for all to authenticated
  using ((select public.is_teacher())) with check ((select public.is_teacher()));

-- anon 정책은 위 3개 공개 테이블의 읽기 외에는 만들지 않는다.
-- (students, dialogue_turns, class_sessions, assessment_* 등은 anon 키로 읽기·쓰기 불가)
