# 말하기 성장 기록장 — Claude Code 작업 지침

@AGENTS.md

## 프로젝트 목적
초등 영어전담 교사가 AI와 협업해 **5·6학년 영어 말하기 수행평가**를 하는 웹앱이다.
- 학생(5학년 5개 반, 6학년 4개 반)은 교사가 수업 세션을 열었을 때만 태블릿으로 참여해, 단원 핵심 표현으로 앱과 영어 대화를 주고받는다.
- 앱(브라우저 음성인식·음성합성)이 1차 판정을 하고, 교사가 채점기준표와 재판정으로 최종 판단한다.
- 교사는 대화 기록·채점 결과를 엑셀로 받아 Claude로 평가어 초안을 만든다. 학생은 자기 결과를 보지 않는다.
- 대학원 'AI 융합 수업' 기말과제. 전체 명세는 `PLAN.md`, 실제 단원 데이터는 `UNIT_DATA.md`.

## 기술 스택
- **Next.js 16** (App Router, TypeScript, Tailwind CSS 4) — Cache Components 켜짐, Turbopack
- **Supabase** (Postgres + 교사 로그인 Auth) — **새 키 방식**: publishable key(`sb_publishable_…`), secret key(`sb_secret_…`). 레거시 anon/service_role 키 이름은 쓰지 않는다.
- **Vercel** 배포 — `vercel.json`의 Cron이 하루 한 번 `/api/cron/keep-alive`(CRON_SECRET 확인)를 불러, Supabase 무료 프로젝트가 7일 미사용으로 일시정지되는 것을 막는다.
- 유료 AI API 없음: 브라우저 SpeechRecognition(STT)·SpeechSynthesis(TTS)·Web Audio API, 엑셀은 ExcelJS
- 테스트: Vitest (`npm test`), 점검: `npm run lint`, `npm run build`

## 반드시 지킬 규칙
1. **답변·보고·중간 안내는 모두 한국어로** 한다. 코드 주석·커밋 메시지도 한국어로 쓴다.
2. **PLAN.md의 진행 단계를 한 번에 하나씩** 한다. 단계를 마치면 멈추고 다음을 보고한 뒤, 사용자가 "다음"이라고 해야 다음 단계로 간다.
   - ① 한 일(만들거나 바꾼 파일)
   - ② 사용자가 직접 할 일(SQL 실행, 환경변수 등)
   - ③ 확인 방법(클릭 순서까지 구체적으로)
3. **개인정보 저장 금지**: 학생 이름 등은 DB·엑셀·로그 어디에도 저장하지 않는다. 학생은 **반·번호로만** 식별한다.
4. **secret key는 서버 코드에서만** 쓴다.
   - `lib/supabase/admin.ts`처럼 `import "server-only"`가 있는 파일에서만 읽는다.
   - `NEXT_PUBLIC_` 접두사를 붙이지 않고, `"use client"` 파일에서 import하지 않는다.
   - 학생 데이터는 `/api/student/*`에서 쿠키 검증과 세션 열림 확인을 한 뒤에만 secret key로 접근한다.
   - 교사는 "로그인한 계정"이 아니라 `app_metadata.role = "teacher"` 계정이다. 앱은 `isTeacherClaims()`(`lib/auth/teacher-role.ts`), DB는 `public.is_teacher()`로 같은 조건을 확인한다. 새 정책도 이 함수를 쓴다.
5. **SQL은 `supabase/` 폴더에 파일로** 만든다.
   - 여러 번 실행해도 안전하게 쓴다(if not exists, on conflict, create or replace).
   - 사용자에게 **Supabase 대시보드 → SQL Editor → New query → 붙여넣기 → Run** 순서와 기대 결과를 안내한다.
   - 실행 전에는 가능하면 PGlite 등으로 미리 검증한다.
   - 새 테이블·뷰·함수에는 RLS와 anon 권한 회수를 빠뜨리지 않는다.
6. **`.env`, `.env.local` 등 환경변수 파일은 절대 커밋하지 않는다.**
   - 커밋 전에 스테이징 목록에 없는지 확인하고, 실제 키 값이 코드·문서에 들어가지 않았는지 검사한다.
   - 예시는 `.env.local.example`에 `xxxx` 값으로만 둔다.
7. **단계를 끝내면 서브에이전트로 점검한다.**
   - `plan-checker`: 해당 단계의 PLAN.md 요구사항 대조
   - `security-reviewer`: 보안 점검
   - 발견 사항을 반영하거나 보고에 포함한다.
8. 커밋·푸시는 사용자가 요청할 때만 한다. 커밋 메시지는 한국어로 의미 있게 쓴다.

## 이 Next.js 16 버전에서 주의할 점 (실제로 겪은 것)
- **Middleware 대신 `proxy.ts`**: 교사 경로 보호와 Supabase 세션 갱신을 맡는다. 실제 권한 확인은 각 페이지·Server Action의 `requireTeacher()`에서 다시 한다.
- **Cache Components**:
  - 쿠키·DB 등 요청 시점 데이터를 읽는 컴포넌트는 `<Suspense>` 안에 둔다.
  - `export const dynamic` 같은 예전 설정은 쓰지 않는다.
  - `Date.now()`나 시간 검사(예: Supabase `getClaims()`)보다 먼저 `await connection()`이 있어야 한다. 서버용 Supabase 클라이언트 `lib/supabase/server.ts`가 이를 처리한다.
  - GET Route Handler도 `await connection()`으로 요청 시점 실행을 보장한다.
- `cookies()`는 비동기(`await cookies()`)다. 새 API를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 문서를 먼저 읽는다.
- 모듈 최상위에서 환경변수를 검사해 throw하지 않는다(빌드 실패). 클라이언트를 만들 때 검사한다.

## 폴더 구조 요약
- `app/`: `page.tsx`(학생 반·번호·코드 로그인), `student/`(학생 화면), `teacher/`(`(auth)/login`, `(main)/` 반·세션, 대화 세트, 세션 이력, 학생 코드), `api/`(student/*, public/*)
- `lib/`: `supabase/`(server·browser·admin 클라이언트), `auth/`(교사·학생 인증, 코드 해시), `teacher/`, `dialogues/`(입력 해석·검사), `judge/`(정규화·판정, 서버가 최종 판정), `speech/`(브라우저 TTS·STT)
- `components/`: 공용 UI(카운트다운, 강세 표시)
- `supabase/`: `schema.sql` → `rls.sql` → `seed.sql` → `seed_units_2026_2.sql` → `turns_guard.sql` 순서로 실행, 교사 계정을 만든 뒤 `grant_teacher.sql`
- `.claude/agents/`: plan-checker, security-reviewer / `.claude/skills/`: unit-to-dialogues
- `docs/`: 보안 점검 결과, AI 활용 기록

## 판정 관련 약속
- 필수 단어는 정규화된 형태로 저장한다(I'd → i would, I'm → i am).
- 판정 로직은 학생 발화와 필수 단어 모두에 같은 정규화를 적용한다.
- 최종 판정은 `coalesce(teacher_override, passed)`이며 뷰 `turns_final` 한곳에서 정의한다. 채점 화면, 대시보드, 엑셀이 모두 같은 값을 쓴다.
