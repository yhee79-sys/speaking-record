-- =====================================================================
-- 말하기 성장 기록장 — 교사 계정에 교사 표시 달기
-- app_metadata.role = 'teacher' 가 있는 계정만 교사 화면과 데이터에 접근할 수 있다.
-- (rls.sql의 public.is_teacher(), 앱의 lib/auth/teacher-role.ts 가 이 표시를 확인)
--
-- 사용법
--   1) Authentication → Users에서 교사 계정을 만든 뒤 이 파일을 실행한다. 여러 번 실행해도 안전.
--   2) 아래 v_email을 비워 두면, 익명이 아닌 계정이 정확히 1개일 때 그 계정에 준다.
--      계정이 여러 개면 멈추므로, v_email에 교사 이메일을 적고 다시 실행한다.
--   3) 실행 후 교사 화면에서 로그아웃했다가 다시 로그인해야 새 표시가 적용된다.
-- =====================================================================
do $$
declare
  v_email text := '';   -- 예: 'teacher@school.kr'  (비워 두면 계정이 1개일 때 자동)
  v_count int;
  v_id uuid;
begin
  if v_email <> '' then
    select id into v_id from auth.users
     where lower(email) = lower(v_email) and not coalesce(is_anonymous, false);
    if v_id is null then
      raise exception '이메일 % 계정을 찾을 수 없습니다. Authentication → Users에서 확인하세요.', v_email;
    end if;
  else
    select count(*) into v_count from auth.users where not coalesce(is_anonymous, false);
    if v_count <> 1 then
      raise exception '익명이 아닌 계정이 %개입니다. 파일 위쪽 v_email에 교사 이메일을 적고 다시 실행하세요.', v_count;
    end if;
    select id into v_id from auth.users where not coalesce(is_anonymous, false);
  end if;

  update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "teacher"}'::jsonb
   where id = v_id;
  raise notice '교사 권한을 주었습니다. 교사 화면에서 로그아웃 후 다시 로그인하세요.';
end $$;

-- 결과 확인: 교사 계정의 role 칸에 teacher가 보이면 성공
select email,
       raw_app_meta_data ->> 'role' as role,
       coalesce(is_anonymous, false) as anonymous
  from auth.users
 order by created_at;
