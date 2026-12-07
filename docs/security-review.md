# 말하기 성장 기록장 보안 점검 보고서

- **점검 일자:** 2026-12-07
- **점검 도구:** Claude Code 서브에이전트 `security-reviewer` (`.claude/agents/security-reviewer.md`, 읽기 전용: Read·Grep·Glob)
- **점검 시점:** 1~6단계 + 실제 단원 교체까지 구현된 상태 (7단계 대화 연습·기록 저장 API는 아직 없음)
- **점검 범위:**
  - `lib/supabase/*.ts`, `lib/auth/*.ts`, `lib/teacher/sessions.ts`, `proxy.ts`
  - `app/api/**/route.ts` (student/login·heartbeat·logout, public/open-classes)
  - `app/student/**`, `app/student-entry.tsx`
  - `app/teacher/**` (Server Action 4개 파일과 페이지·레이아웃 전부)
  - `app/setup-check/page.tsx`
  - `supabase/*.sql` (schema, rls, seed, seed_units_2026_2, cleanup_example_sessions)
  - `.gitignore`, `.env.local.example`
  - `PLAN.md`의 보안·데이터베이스 절
- **방식:**
  - 코드만 읽었고 아무것도 고치지 않았다. `.env.local`은 열지 않았다.
  - Supabase 대시보드 설정(회원가입 허용 여부 등)은 코드에서 확인할 수 없어 "확인 필요"로 적었다.
  - 아래 내용은 에이전트 보고서 원문이다. 공개 저장소에 올리므로 파일 경로만 저장소 기준 상대경로로 바꿨다.

---

## 🔴 즉시 수정

지금 구현된 범위에서는 바로 고쳐야 할 취약점을 찾지 못했다.

---

## 🟠 수정 권장

### 1. 예시 JWT 비밀값이 길이 검사를 통과함 — ✅ 조치 완료(2026-12-07)
- **위치:** `.env.local.example:15`, `lib/auth/student-session.ts:40-46`
- **문제(확인한 사실):** 예시 값 `change-me-to-a-long-random-string`은 33자라서 `secretKey()`의 "32자 이상" 검사를 통과한다.
- **문제가 되는 상황:**
  - 예시 파일을 복사하고 이 줄을 바꾸지 않은 채 배포하면, 서명 비밀값이 공개 저장소에 있는 값이 된다.
  - 그러면 누구나 다른 학생의 `sid`로 학생 쿠키를 위조해, 그 학생 이름으로 기록을 남길 수 있다.
  - 실제 `.env.local`의 값은 확인하지 않았다.
- **고치는 방향:**
  - `secretKey()`에서 값이 예시 문자열과 같거나 `change-me`를 포함하면 오류를 낸다.
  - 예시 값은 32자보다 짧은 것(예: `CHANGE_ME`)으로 바꾼다.

### 2. 로그인 5회 잠금을 동시 요청으로 우회할 수 있고, 잠금이 풀리면 바로 다시 시도할 수 있음 — ⏸️ 보류(기록만)
- **위치:** `app/api/student/login/route.ts:31-40`, `:69-80`(특히 `:75`)
- **문제(확인한 사실):**
  - 실패 횟수를 먼저 읽고(`select`), bcrypt 비교가 끝난 뒤 `fails = 읽은 값 + 1`로 덮어쓴다(`upsert`). 원자적으로 증가시키지 않는다.
  - 잠글 때 `fail_count`를 0으로 되돌리므로 5분이 지나면 다시 5번을 시도할 수 있다.
  - 횟수는 (반, 번호)별로만 센다. 반 전체나 요청 출처별 제한은 없다.
- **문제가 되는 상황:**
  - 같은 번호로 요청 수십 개를 동시에 보내면 모두 `fail_count=0`을 읽고 통과한다. 잠금이 걸리기 전에 많은 코드를 시도할 수 있다.
  - 동시 요청이 없어도, 한 반 30개 번호를 돌아가며 5번씩 시도하면 5분마다 약 150개 코드(10,000개 중 1.5%)를 시도할 수 있다.
  - 40분 수업이면 그 반 학생 누군가의 계정에 들어갈 확률이 대략 10% 이상이다(추정 계산). 스크립트를 쓸 줄 아는 학생이 있다면 현실적인 위험이다.
- **고치는 방향:**
  - 실패 횟수 증가와 잠금 판정을 DB 함수 하나(`update ... set fail_count = fail_count + 1 ... returning`)로 원자적으로 처리한다. 이 함수는 service_role만 실행할 수 있게 한다.
  - 잠금이 반복될수록 잠금 시간을 늘린다(5분 → 15분 → 수업 끝까지 등).
  - 실패 횟수는 잠글 때가 아니라 로그인에 성공하거나 교사가 코드를 재발급할 때만 초기화한다.
  - 반 단위 실패 횟수에도 상한을 둔다(예: 한 반에서 1분에 20회). 넘으면 교사 화면에 알림을 띄운다.

### 3. "교사"를 별도로 확인하지 않고 로그인한 사용자(authenticated) 전체를 교사로 봄 — ✅ 조치 완료(2026-12-07)
- **위치:** `lib/auth/teacher.ts:9-20`, `supabase/rls.sql:13`, `:37-49`, `:89-128`
- **문제(확인한 사실):**
  - `requireTeacher()`는 로그인 여부(claims 존재)만 확인한다.
  - RLS 정책 `"teacher all"`도 `to authenticated using (true)`이다. Supabase Auth 계정만 있으면 학생·대화 기록·채점 등 모든 테이블을 읽고 쓸 수 있다.
- **문제가 되는 상황(대시보드 설정에 따라 다름, 확인 필요):**
  - 대시보드에서 "회원가입 허용(Allow new users to sign up)"이나 "익명 로그인(Anonymous sign-ins)"이 켜져 있으면 문제가 된다.
  - 이 경우 누구나 publishable key로 `auth.signUp()`이나 `signInAnonymously()`를 호출해 authenticated 역할을 얻고, REST API로 전체 데이터를 읽고 쓸 수 있다. 익명 로그인 사용자도 `authenticated` 역할이 된다.
  - rls.sql 주석에 "회원가입 허용을 반드시 끌 것"이 있지만, 실제로 꺼져 있는지 코드에서 강제하지는 않는다.
- **고치는 방향:**
  - 대시보드에서 회원가입과 익명 로그인이 둘 다 꺼져 있는지 확인한다.
  - 이중 방어로 교사 판별 조건을 둔다. 예: `app_metadata.role = 'teacher'` 또는 `teachers` 허용 목록 테이블.
  - 이 조건을 RLS 정책의 `using`/`with check`(예: `(auth.jwt()->'app_metadata'->>'role') = 'teacher'`)와 `requireTeacher()` 양쪽에 넣는다. `is_anonymous` 사용자도 거부한다.

---

## 🟡 참고

1. **코드를 재발급해도 이미 발급된 학생 쿠키는 그대로 유효함**
   - 위치: `app/teacher/(main)/codes/actions.ts:57-86`, `lib/auth/student-session.ts:91-113`
   - 상황: 다른 학생이 내 코드로 로그인해 있을 때 교사가 코드를 재발급해도, 그 학생은 세션이 끝날 때까지(또는 10분 무조작까지) 계속 접속해 있다.
   - 방향: `students`에 `code_version`이나 `code_updated_at`을 두고 토큰에 넣는다. `loadStudentContext`에서 이 값을 DB와 비교한다.

2. **로그인 API가 DB 오류를 무시함(오류가 나면 통과하는 쪽으로 동작)**
   - 위치: `app/api/student/login/route.ts:31`, `:71`, `:92`
   - 상황: `login_attempts` 조회가 실패하면 `attempt`가 null이 되어 잠금 검사를 건너뛴다. 실패 기록 `upsert`가 실패해도 아무 처리가 없다.
   - 방향: `error`를 확인하고, 오류면 500으로 거부한다.

3. **학생 화면에 내부 id가 전달됨**
   - 위치: `app/student/page.tsx:22`
   - 상황: `StudentShell`에 `ctx`를 통째로 넘기므로 `studentId`, `classId`, `sessionId`, `unitId`, `taskId`(UUID)가 브라우저 RSC 데이터에 들어간다. 학생 자신의 정보라 피해는 작지만 필요 없는 노출이다.
   - 방향: 화면에 필요한 값(반, 번호, 종류, 단원명, 남은 시간)만 골라 넘긴다.

4. **dialogues(모범 답안 포함)를 anon이 읽을 수 있음**
   - 위치: `supabase/rls.sql:20-21`, `:85-87`
   - 상황: publishable key만 있으면 REST로 `model_answers`, `app_answers`, `required_words`를 전부 볼 수 있다. PLAN대로 의도한 설계이지만, 평가 세션에서 답을 미리 보는 데 쓰일 수 있다.
   - 방향: 평가 공정성이 중요하면 dialogues도 서버(학생 API)를 거쳐서만 내려주는 방식을 검토한다.

5. **4자리 코드의 bcrypt 해시는 유출되면 즉시 풀림**
   - 위치: `lib/auth/student-code.ts:6`, `:30-32`
   - 상황: 가능한 코드가 10,000개뿐이라, 해시가 유출되면 몇 초 만에 원래 코드를 알아낼 수 있다. 교사 화면은 `code_hash`를 조회하지 않으므로(`codes/page.tsx:29`) 지금은 노출 경로가 없다.
   - 방향: 지금처럼 `code_hash`를 어떤 화면·응답에도 select하지 않는 원칙을 유지한다.

6. **무조작 판정을 클라이언트 신호에 의존함**
   - 위치: `app/api/student/heartbeat/route.ts:25-27`
   - 상황: `body.active === true`를 보내면 서버의 무조작 타이머가 갱신된다. 학생이 일부러 계속 보내면 자동 로그아웃을 피할 수 있다. 세션 종료는 DB 시각 기준으로 판정하므로 수업 시간 제어에는 영향이 없다.
   - 방향: 현재 구조로 충분하다. 7단계 이후에는 실제 대화 기록 저장 시각으로도 활동을 갱신하면 더 정확하다.

7. **setup-check 페이지**
   - 위치: `app/setup-check/page.tsx:36`, `:55`, `:191`
   - 상황:
     - production에서는 404로 처리된다(확인함).
     - 개발 중에는 secret key 앞 12자를 표시한다. `sb_secret_` 10자를 빼면 실제 키는 2자만 보이므로 위험은 매우 낮다.
     - 다만 `next dev`가 같은 네트워크(교내 와이파이)에 열려 있으면 다른 기기에서도 이 페이지를 볼 수 있다(추정).
   - 방향: 표시를 `sb_secret_…(숨김)`으로 줄인다. dev 서버를 교실 네트워크에 열어 두지 않는다.

8. **schema.sql과 rls.sql 실행 사이에 보호가 비는 시간**
   - 위치: `supabase/schema.sql` 전체
   - 상황: Supabase는 public 스키마의 새 테이블에 anon 권한을 기본으로 준다. schema.sql만 실행하고 rls.sql을 빠뜨리면 민감한 테이블이 공개된다. 아직 데이터가 들어가기 전이라 지금 위험은 낮다.
   - 방향: 각 `create table` 바로 뒤에 `enable row level security`를 함께 둔다. 또는 두 파일을 하나의 트랜잭션으로 실행하도록 안내한다.

9. **교사 Server Action이 DB 오류 원문을 화면에 돌려줌**
   - 위치: `app/teacher/(main)/dialogues/actions.ts:18`, `app/teacher/(main)/session-actions.ts:38` 등
   - 상황: 교사 본인에게만 보이므로 문제는 없다. 학생 API는 오류 원문을 응답에 넣지 않는다(확인함).

---

## 점검 항목별 결과 요약

### 1. 비밀값 노출: 문제 없음 (🟠 1번 제외)
- `SUPABASE_SECRET_KEY`는 `lib/supabase/admin.ts`(`import "server-only"` 있음)와 setup-check 서버 페이지에서만 쓴다.
- `STUDENT_JWT_SECRET`은 `lib/auth/student-session.ts`(`server-only` 있음)에서만 쓴다.
- `"use client"` 파일 7개의 import를 모두 확인했다. 서버 전용 모듈은 `import type`(빌드 때 지워짐)이나 Server Action 참조로만 가져온다.
- `NEXT_PUBLIC_` 접두사는 URL과 publishable key에만 붙어 있다.
- 실제 키 값(`sb_secret_…` 긴 문자열, JWT 문자열)은 코드·SQL·문서 어디에도 없다(검색으로 확인). `.env.local.example`에는 `xxxx` 예시만 있다.
- `.gitignore:34-35`의 `.env*` 규칙이 `.env.local`을 제외하고, `!.env.local.example`만 예외로 둔다. 정상이다.

### 2. 학생 인증과 세션: 대체로 양호 (🟠 2번, 🟡 1·2·6번 참고)
- `app/api/student/heartbeat`, `logout`, `app/student/page.tsx`가 모두 `loadStudentContext`를 거친다. 이 함수는 다음을 확인한다.
  - 쿠키 서명(HS256 고정)
  - `open_sessions` 뷰로 DB 시각 기준 세션 열림 여부
  - 학생이 그 반 소속인지
- `login`은 쿠키를 발급하는 곳이라 `loadStudentContext` 대상이 아니다. 대신 열린 세션을 DB 기준으로 직접 확인한다(`route.ts:43-50`).
- 시간 판정: 세션 열림과 남은 시간은 DB `now()`를 쓰고, 잠금과 무조작 판정은 앱 서버 시계를 쓴다. 기기 시계는 쓰지 않는다.
- 코드는 bcrypt 해시로 비교한다. 없는 번호도 가짜 해시와 비교하므로 응답 시간이 같다. 응답 내용(`wrong_code`, 남은 기회)도 같고 잠금도 똑같이 걸려, 번호 존재 여부가 드러나지 않는다.
- 쿠키는 `httpOnly`, production에서 `secure`, `sameSite=lax`다. `maxAge`와 JWT 만료가 모두 세션 남은 시간(DB 기준)에 맞춰져 있다.
- 클라이언트에서 받는 값은 로그인 입력(classId, 번호, 코드)뿐이고 형식 검사도 한다. student_id와 session_id는 항상 서명된 쿠키에서 꺼낸다.

### 3. 교사 권한: 문제 없음 (🟠 3번은 "교사"의 정의 문제)
- Server Action 함수 12개가 모두 첫 줄에서 `requireTeacher()`를 호출한다: `session-actions.ts` 2개, `codes/actions.ts` 2개, `dialogues/actions.ts` 8개. `auth-actions.ts`의 `signIn`과 `signOut`은 교사 확인이 필요 없는 함수다.
- 교사 페이지 4개(`page.tsx`, `sessions`, `codes`, `dialogues`)와 레이아웃(`TeacherBadge`, `OpenSessionsBar`)이 모두 데이터를 읽기 전에 `requireTeacher()`를 호출한다. `proxy.ts`에만 의존하는 곳은 없다.

### 4. DB 권한(RLS): 문제 없음
- 아래 테이블 7개와 뷰 2개는 anon 권한을 회수했고(`rls.sql:24-34`), anon용 정책도 없다.
  - 테이블: `students`, `class_sessions`, `session_participants`, `dialogue_turns`, `assessment_tasks`, `assessment_scores`, `login_attempts`
  - 뷰: `open_sessions`, `turns_final`
- 테이블 10개 모두 RLS가 켜져 있다.
- 뷰는 `security_invoker = true`라 조회하는 사람의 권한과 RLS가 그대로 적용된다.
- 함수 `is_session_open`, `open_session`, `close_session`은 모두 `security invoker`이고 `search_path`가 고정돼 있다. `public`과 `anon`의 실행 권한도 회수했다. `security definer` 함수는 없다.
- seed와 cleanup SQL에는 새 테이블·뷰·함수나 권한 변경이 없다.

### 5. 개인정보: 문제 없음
- `students`에는 반·번호·코드 해시만 있고 이름 열이 없다. `console.log` 같은 로그 출력도 없다.
- 학생에게 가는 응답에는 다른 학생 정보나 해시가 없다. 교사 화면도 `code_hash`를 조회하지 않는다. 내부 id 노출은 🟡 3번 참고.

---

## 이후 단계(7단계~)에서 반드시 지킬 것

1. **대화 기록 저장 API(`app/api/student/turns` 등)**
   - 처리 함수 첫머리에서 `loadStudentContext`를 호출하고, `ok: false`면 401로 저장을 거부한다.
   - `student_id`, `session_id`, `unit_id`, `task_id`는 반드시 `ctx`에서 꺼낸다. 요청 본문에 같은 이름의 값이 있어도 무시한다.
   - 세션 확인과 저장 사이에 세션이 닫힐 수 있다. 저장도 DB 시각 기준으로 한 번에 판정한다(예: `insert ... select ... where exists (열린 세션)` 또는 service_role 전용 DB 함수).
   - `dialogue_id`와 `matched_dialogue_id`가 세션 단원(`ctx.unitId`)의 대화 세트인지 서버에서 확인한다.
2. **판정 결과를 클라이언트에서 받은 그대로 믿지 않기**
   - `passed`, `score`, `is_novel`은 가능하면 서버가 `recognized_text`와 `required_words`로 다시 계산한다. 평가 세션에서는 필수다.
   - 클라이언트 판정을 쓸 수밖에 없다면, 평가 세션에서는 교사가 확인하는 흐름을 둔다.
   - `recognized_text`와 `app_text`에는 길이 상한(예: 500자)을 둔다. `hint_level`과 `attempt_no`의 범위도 검사한다.
   - 학생 한 명당 분당 저장 횟수에 상한을 둔다.
3. **교사 판정 변경(`teacher_override` 등)은 Server Action + `requireTeacher()`로만** 처리한다. 학생 API로는 이 열에 쓰지 못하게 한다.
4. **새 테이블·뷰·함수를 만들 때마다 rls.sql에 추가한다.**
   - `enable row level security`
   - `revoke all ... from anon`
   - 뷰는 `security_invoker = true`
   - 함수는 `search_path` 고정과 `revoke execute from public, anon`
   - `security definer`를 쓰면 실행 권한을 `service_role`(또는 교사)로 제한한다.
   - `setup-check`의 RLS 검사 목록에도 추가한다.
5. **엑셀 내려받기와 AI 평가어 요청문**에는 반·번호만 넣는다.
   - 이름, 내부 UUID, 해시는 넣지 않는다.
   - AI에 보내는 요청문에는 반·번호도 꼭 필요할 때만 넣는다.
6. **학생용 새 페이지·API는 모두 `loadStudentContext`를 거친다.**
   - 학생 화면에 다른 학생의 기록이 섞이지 않도록, 조회 조건에 `ctx.studentId`를 반드시 넣는다.
7. **채점 화면과 대시보드(교사)**의 새 데이터 컴포넌트도 `requireTeacher()`로 시작한다.

---

## 조치 현황

| 항목 | 상태 | 조치 일자 | 비고 |
|---|---|---|---|
| 🟠1 예시 JWT 비밀값 | ✅ 조치 완료 | 2026-12-07 | 아래 조치 내역 1 |
| 🟠2 로그인 잠금 우회 | ⏸️ 보류(기록만) | — | 아래 보류 사유 |
| 🟠3 교사 판별 | ✅ 조치 완료 | 2026-12-07 | 아래 조치 내역 2. 실제 DB 적용은 교사가 SQL 실행 후 확인 |
| 🟡7 setup-check의 secret key 표시 | ✅ 조치 완료 | 2026-12-07 | `sb_secret_… (값은 숨김)`으로만 표시 |
| 🟡 1~6, 8, 9 | 참고 | — | 관련 단계에서 반영 |

### 조치 내역 1 — 🟠1 예시 JWT 비밀값 거부
- `lib/auth/jwt-secret.ts`(새 파일) `checkStudentJwtSecret()`:
  - 32자 미만이면 거부한다.
  - `change-me`, `CHANGE_ME`, `ChangeMe` 같은 예시 문구가 들어 있으면 길이와 상관없이 거부한다.
- `lib/auth/student-session.ts`: 쿠키를 서명·검증할 때 위 검사를 거친다.
- `.env.local.example`: 예시 값을 `CHANGE_ME`(9자)로 바꿔, 그대로 쓰면 길이 검사에서도 걸리게 했다.
- `app/setup-check/page.tsx`: "학생 쿠키 비밀값" 점검 항목을 추가했다.
- 테스트: `lib/auth/security.test.ts`에서 예전 예시 값, `CHANGE_ME`, 짧은 값은 거부되고 무작위 값은 통과하는지 확인한다.

### 조치 내역 2 — 🟠3 교사 표시(app_metadata.role)로 이중 방어
교사 = 로그인한 계정 중 **`app_metadata.role = "teacher"`** 인 계정. 익명 로그인 계정은 표시가 있어도 거부한다.
`app_metadata`는 사용자가 스스로 바꿀 수 없다(`user_metadata`와 다름).

| 층 | 파일 | 내용 |
|---|---|---|
| DB | `supabase/rls.sql` | `public.is_teacher()` 함수를 추가했다. 10개 테이블의 "teacher all" 정책을 `using/with check ((select public.is_teacher()))`로 바꿨다. 세션 열기·닫기 함수는 security invoker라 같은 정책이 적용된다. |
| DB | `supabase/grant_teacher.sql`(새 파일) | 교사 계정에 표시를 단다. 이메일을 비워 두면 일반 계정이 정확히 1개일 때만 자동으로 달고, 아니면 멈춘다. |
| 앱 | `lib/auth/teacher-role.ts`(새 파일) | 앱 전체가 쓰는 `isTeacherClaims()` 판별 함수 |
| 앱 | `lib/auth/teacher.ts` | `requireTeacher()`가 교사 표시가 없으면 `/teacher/login?denied=1`로 보낸다. |
| 앱 | `proxy.ts` | 교사가 아니면 교사 화면으로 들어가지 못한다. 로그인만 한 계정이 로그인 화면과 교사 화면 사이를 오가며 반복 이동하는 일도 없다. |
| 앱 | `app/teacher/auth-actions.ts` | 비밀번호가 맞아도 교사 표시가 없으면 즉시 로그아웃시키고 안내한다. |
| 앱 | `app/teacher/(auth)/login/denied-notice.tsx` | 권한 없음 안내를 표시한다. |
| 점검 | `app/setup-check/page.tsx` | "교사 권한 계정" 점검: 교사가 0명이면 ❌, 교사가 아닌 계정이 섞여 있으면 ⚠️ |

**검증(PGlite, 실제 Supabase와 같은 역할 구성)**
- 교사만 민감한 테이블을 읽고 쓸 수 있었다.
- 아래 계정은 모두 민감 테이블을 읽어도 0행이 나왔다. 단원 추가와 세션 열기는 거부됐다.
  - 로그인만 한 계정
  - 익명 계정(표시를 위조했다고 가정)
  - `user_metadata`에만 teacher가 있는 계정
- anon은 함수 실행부터 거부됐다.
- `grant_teacher.sql` 결과:
  - 계정이 0개나 2개이거나, 없는 이메일을 넣으면 아무것도 바꾸지 않고 멈췄다.
  - 일반 계정 1개 + 익명 계정 1개이면 일반 계정에만 표시를 달았다.
  - 두 번 실행해도 결과가 같았다.
- 단위 테스트: `lib/auth/security.test.ts`(교사 판별 6가지 경우)

**남은 확인(교사가 직접)**
- Supabase 대시보드에서 "Allow new users to sign up"과 "Anonymous sign-ins"가 꺼져 있는지 확인한다(이중 방어).

### 보류 사유 — 🟠2 로그인 잠금 우회
- 교사 결정으로 이번에는 기록만 남긴다.
- 실제 위험은 학생이 스크립트로 동시 요청을 보내는 경우로 한정된다. 수업 중 교사가 세션을 열어 둔 시간에만 로그인할 수 있으므로 공격할 수 있는 시간도 짧다.
- 처리 방향은 위 🟠2의 "고치는 방향"을 따른다: 원자적 실패 횟수 증가 DB 함수, 잠금 시간 점증, 반 단위 상한.
- 배포(14단계) 전에 다시 검토한다.

---

# 7단계 점검 (2026-12-07, 학생 대화 연습 모드 1)

- **점검 도구:** `security-reviewer`(보안), `plan-checker`(PLAN.md 대조)
- **범위:** `app/api/student/turn/route.ts`, `supabase/turns_guard.sql`, `app/student/**`, `lib/judge/*`, `lib/speech/*`
- **결과 요약:** 🔴 0건 · 🟠 1건 · 🟡 5건. 계획 대조는 32개 중 ✅ 29 · ⚠️ 3 · ❌ 0

## "이후 단계에서 반드시 지킬 것" 확인
| 번호 | 결과 |
|---|---|
| 1. 대화 기록 저장 API | 지켜짐. id는 쿠키·DB에서 꺼내고, 대화 세트의 단원 소속을 확인한다. 저장 순간에는 DB 트리거가 세션 열림을 다시 확인한다(SR001). |
| 2. 판정 결과를 믿지 않기 | 부분적으로 지켜짐. 서버가 다시 판정하지만, 판정 재료(인식 문장)는 학생 기기가 보낸다(아래 🟠1). |
| 3. teacher_override는 교사만 | 지켜짐 |
| 4. 새 함수 권한 | 지켜짐. 트리거 함수의 search_path를 고정하고 anon 권한을 회수했다. setup-check 점검도 추가했다. |
| 5·7 | 해당 없음(이번 단계에 없음) |
| 6. 학생용 페이지·API | 지켜짐. 조회 조건에 학생 id와 세션 id가 들어간다. |
| 이전 🟡3 학생 화면 내부 id | **해소**. 화면에는 반·번호·종류·단원명·남은 시간과 대화 세트 id만 내려간다. |
| 이전 🟡6 무조작 판정 | **보완**. 대화를 저장할 때 서버 시각으로 활동 시각을 갱신한다. |

## 발견 사항과 조치
| 항목 | 내용 | 상태 |
|---|---|---|
| 🟠1 판정 재료 위조 가능 | 개발자 도구로 예시 대답 문장을 직접 보내면 말하지 않고도 "통과"가 기록된다. 브라우저 음성인식 구조상 완전히 막기 어렵다. | ⏸️ **11단계(채점 화면)에서 대응.** 평가 세션의 앱 판정은 1차 판정으로만 보고 교사가 확정한다. 평가는 교사가 보는 앞에서 진행한다는 운영 원칙을 둔다. |
| 🟡1 횟수 제한·시도 순번 | 동시 요청에 약하다. 데이터가 조금 지저분해지는 정도이고 권한 문제는 아니다. | 기록만 |
| 🟡2 hint_level 자기 신고 | 힌트 단계는 학생 기기가 보낸 값(0~4 검사)이다. | 기록만. 평가 근거로 쓸 때 재검토 |
| 🟡3 트리거 설치 확인 수단 없음 | | ✅ 조치. `/setup-check`에 "대화 기록 안전장치" 점검을 추가했다(없는 세션으로 저장을 시도해 SR001인지 확인, 저장되는 행 없음). |
| 🟡4 heartbeat active 신호 | 수업 시간 제어에는 영향 없다. | 유지 |
| 🟡5 세션 확인 중 DB 오류 처리 | | ✅ 조치. 대화 저장 API가 `500 server`로 응답을 통일했다. |
| 계획 ⚠️ 결과 한국어 표시 | | ✅ 조치. "통과! 도장을 받았어요 ⭐" / "다시 해볼까요?"를 표시한다. |
| 계획 ⚠️ 필수 단어 저장 형태 | 교사 화면 입력은 축약형이 풀리지 않은 채 저장됐다. | ✅ 조치. 입력할 때 판정과 같은 정규화로 저장한다(I'd → i would). |
| 계획 ⚠️ 듣기 보통/천천히 | 별도 체크박스로 되어 있다. | 8단계에서 듣기 디자인과 함께 정리 |
