# 말하기 성장 기록장

> 초등 5·6학년 영어 말하기 수행평가를 위한 대화 연습·기록·채점 웹앱
> 대학원 'AI 융합 수업' 기말과제 — 초등 영어전담 교사가 Claude Code와 협업해 만들었습니다.

- **배포 URL:** https://speaking-record.vercel.app/ (교사 화면: `/teacher`)
- **AI 활용 기록:** [docs/AI_LOG.md](docs/AI_LOG.md)
- **보안 점검 결과:** [docs/security-review.md](docs/security-review.md)

## 주제
수업 시간에 학생이 태블릿으로 **단원 핵심 표현을 사용해 앱과 영어 대화**를 주고받습니다.
- 앱이 학생의 말을 듣고 1차 판정을 하고, 모든 발화를 기록합니다.
- 교사는 그 기록과 채점기준표로 수행평가를 하고, 엑셀과 AI로 평가어 초안을 만듭니다.

학생은 점수를 보지 않습니다. 화면에는 "해냈다"는 느낌을 주는 도장과 응원만 나옵니다.

## 사용자
| 사용자 | 하는 일 |
|---|---|
| **영어전담 교사** (노트북) | 수업 세션 열기·닫기, 학생 코드 카드 인쇄, 단원·대화 세트 관리, 발화 기록 확인·재판정, 채점, 엑셀 내려받기 |
| **5·6학년 학생** (갤럭시 탭, 크롬) | 5학년 5개 반, 6학년 4개 반. 반·번호·4자리 코드로 로그인해 대화 연습 |

**개인정보 원칙:** 학생 이름은 어디에도 저장하지 않습니다. 학생은 **반·번호로만** 식별합니다.

## 핵심 기능
✅ 구현됨 · ⏳ 예정

| 상태 | 기능 |
|---|---|
| ✅ | **교사 로그인**, 반별 학생 4자리 코드 발급과 **A4 코드 카드 인쇄** |
| ✅ | **수업 세션 열기·닫기**: 교사가 연 시간에만 학생 접속 가능. 시간이 지나면 자동으로 닫히고, 참여 학생 현황이 표시됨 |
| ✅ | **학생 로그인**: 반 → 번호 → 코드 키패드. 5회 실패하면 5분 잠금, 10분 동안 조작이 없으면 자동 로그아웃 |
| ✅ | **단원·대화 세트 관리**: 질문, 예시 대답, 필수 단어, 엄격/유연 판정, 강세·의미 덩어리 입력. **엑셀에서 붙여넣어 일괄 등록** |
| ✅ | **실제 수행평가 단원 수록**: 5학년 8단원 *What Would You Like?*, 6학년 9단원 *What Are You Going to Do?* (채점기준표 3점/2점/1점, 종합 상·중·하) |
| ✅ | **대화 연습 모드 1(대답하기)**: 앱이 질문을 읽어 주고 학생이 🎤로 대답. 서버가 엄격·유연 판정(축약형 정규화, 새로운 표현 표시)하고 모든 발화를 기록 |
| ✅ | **말하기 디자인**: 노래방식 하이라이트, 강세·끊어 읽기, 3초 카운트다운, 목소리 파동·"조금 더 크게!", 힌트 4단계, 3번 실패 시 자동 힌트·넘어가기, 도장 |
| ⏳ | **대화 연습 모드 2(질문하기)**: 학생이 묻고 앱이 대답 |
| ⏳ | 평가 과제·채점기준표 편집기, **교사 채점 화면과 발화별 재판정** |
| ⏳ | **엑셀 내려받기**와 평가어 생성 프롬프트 복사, 대시보드 |
| ✅ | Vercel 배포(https://speaking-record.vercel.app/), keep-alive Cron |
| ⏳ | 갤럭시 탭 실기기 점검 |

전체 명세와 15개 진행 단계는 [PLAN.md](PLAN.md), 단원 데이터는 [UNIT_DATA.md](UNIT_DATA.md)에 있습니다.

## 사용 기술
| 영역 | 기술 |
|---|---|
| 프레임워크 | **Next.js 16** (App Router, Cache Components, `proxy.ts`), React 19, TypeScript, Tailwind CSS 4 |
| DB·인증 | **Supabase** (Postgres, RLS, 교사 Auth). **새 키 방식**: publishable key, secret key |
| 학생 인증 | 4자리 코드 bcrypt 해시, `jose` 서명 쿠키(httpOnly, 세션 종료 시각에 만료) |
| 음성 | 브라우저 **Web Speech API**(음성인식·음성합성), Web Audio API. 유료 AI API는 쓰지 않음 |
| 엑셀 | ExcelJS |
| 테스트 | Vitest |
| 배포 | **Vercel** (Cron으로 하루 한 번 `/api/cron/keep-alive` 호출 → Supabase 무료 프로젝트의 7일 미사용 일시정지 방지) |
| AI 협업 | **Claude Code**: 플랜 모드, `CLAUDE.md`, 서브에이전트, 스킬 |

## 실행 방법
### 1. 준비
- Node.js 20 이상
- Supabase 프로젝트 1개(무료 요금제 가능)

### 2. 설치
```bash
git clone https://github.com/yhee79-sys/speaking-record.git
cd speaking-record
npm install
```

### 3. 환경변수
`.env.local.example`을 `.env.local`로 복사한 뒤 값을 채웁니다. **`.env.local`은 절대 커밋하지 않습니다.**

| 변수 | 값 |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase 프로젝트 URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` (Project Settings → API Keys) |
| `SUPABASE_SECRET_KEY` | `sb_secret_…` (서버 전용) |
| `STUDENT_JWT_SECRET` | 32자 이상 무작위 문자열(예시 값 `CHANGE_ME`는 서버가 거부) |
| `CRON_SECRET` | 32자 이상 무작위 문자열. Vercel에만 넣으면 됨(로컬은 비워도 됨) |

### 4. 데이터베이스
Supabase 대시보드 → **SQL Editor → New query**에서 아래 파일을 **순서대로** 붙여넣고 **Run**합니다.
1. `supabase/schema.sql` — 테이블·뷰·함수
2. `supabase/rls.sql` — 권한과 RLS (schema 바로 다음에 반드시 실행)
3. `supabase/seed.sql` — 9개 반
4. `supabase/seed_units_2026_2.sql` — 2026학년도 2학기 수행평가 단원
5. `supabase/turns_guard.sql` — 대화 기록 저장 안전장치(저장하는 순간 세션이 열려 있는지 DB가 다시 확인)

### 5. 교사 계정
Supabase 대시보드 설정을 아래처럼 합니다.
1. **Authentication → Users → Add user**에서 교사 이메일과 비밀번호를 만듭니다.
2. **SQL Editor**에서 `supabase/grant_teacher.sql`을 실행합니다.
   - 교사 계정에 교사 표시(`app_metadata.role = "teacher"`)를 답니다. 이 표시가 없는 계정은 로그인해도 교사 화면과 데이터에 접근할 수 없습니다.
   - 계정이 여러 개면 파일 위쪽 `v_email`에 교사 이메일을 적습니다.
3. **Authentication → Sign In / Providers**에서 아래 두 가지를 **끕니다**.
   - **Allow new users to sign up**
   - **Anonymous sign-ins**

### 6. 실행과 확인
```bash
npm run dev      # http://localhost:3000
npm test         # 단위 테스트(Vitest)
npm run lint
npm run build
```
- 개발 중에는 `http://localhost:3000/setup-check`에서 키 형식, DB 연결, RLS 차단을 한 번에 확인할 수 있습니다. 배포 환경에서는 404입니다.
- 교사 화면은 `/teacher`, 학생 화면은 `/`입니다.

## 폴더 구조
```
app/          학생 로그인(/), 학생 화면(/student), 교사 화면(/teacher), API(/api)
lib/          Supabase 클라이언트, 교사·학생 인증, 대화 세트 입력 해석
components/   공용 UI (카운트다운, 강세 표시)
supabase/     SQL 파일 (스키마, RLS, seed)
docs/         AI 활용 기록, 보안 점검 결과
.claude/      Claude Code 서브에이전트·스킬
CLAUDE.md     Claude Code 작업 지침
```

## AI 활용 (Claude Code)
이 프로젝트는 교사가 Claude Code와 대화하며 만들었습니다. 자세한 기록은 **[docs/AI_LOG.md](docs/AI_LOG.md)** 에 있습니다.
- **[CLAUDE.md](CLAUDE.md)**: 프로젝트 규칙. 한국어 답변, 단계별 확인, 개인정보 금지, secret key는 서버에서만, SQL 파일 안내 등
- **서브에이전트** (`.claude/agents/`, 읽기 전용)
  - `plan-checker`: 단계별 구현이 PLAN.md와 맞는지 대조
  - `security-reviewer`: 보안 점검. 결과는 [docs/security-review.md](docs/security-review.md)
- **스킬** (`.claude/skills/unit-to-dialogues/`): 교과서 수행평가 기준안을 대화 세트 표와 seed SQL로 바꾸는 반복 작업
