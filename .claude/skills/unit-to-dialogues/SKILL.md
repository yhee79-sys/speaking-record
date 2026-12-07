---
name: unit-to-dialogues
description: 교과서 수행평가 기준안(단원명, 핵심 표현, 활동 어휘, 성취기준, 평가 기준 상·중·하, 채점기준표)을 받아 UNIT_DATA.md 형식의 대화 세트 표와 Supabase seed SQL로 바꾼다. 새 단원·새 학기 수행평가를 "말하기 성장 기록장"에 등록할 때 사용한다.
---

# 수행평가 기준안 → 대화 세트 표 + seed SQL

새 단원의 수행평가를 웹앱에 넣을 때마다 반복하는 작업이다.
결과물은 ① `UNIT_DATA.md`에 추가할 단원 절, ② `supabase/seed_units_<학년도>_<학기>.sql` 두 가지다.
모든 설명과 보고는 한국어로 한다.

## 1. 입력 받기
교사에게 아래 항목을 받는다. 빠진 것이 있으면 추측하지 말고 물어본다.

| 항목 | 예시 |
|---|---|
| 학년·단원 번호·단원명 | 5학년 8단원. What Would You Like? |
| 평가요소 | 음식을 권하고 이에 답하는 말하기 |
| 평가 시기·영역·유형 | 9월 2주 / 표현 / 실기 평가(개인) |
| 성취기준(코드 포함, 여러 개) | [6영02-07] 일상생활 주제에 관한 … |
| 핵심 표현(묻기·답하기) | What would you like? / I'd like ____. |
| 활동 어휘 | beef steak, carrot cake, cheese pizza … |
| 평가 기준(종합) 상·중·하 | 상: 음식을 권하고 이에 답하는 다양한 표현을 … |
| 채점기준표(요소 × 단계) | 묻는 표현 / 답하는 표현 / 발음과 목소리 × 3점·2점·1점 |

## 2. 대화 세트 표 만들기 (UNIT_DATA.md 형식)
13열: `순서 | 아이콘 | 질문(영어) | 한국어 뜻 | 질문 다른 표현 | 예시 대답 | 필수 단어 | 판정 | 문장 틀 | 강세 단어 | 의미 덩어리 | 앱의 대답 | 상황 힌트(모드 2)`

구성 원칙:
- **5개 = 유연 4 + 엄격 1**
  - 유연: 핵심 표현의 질문을 상황(점심·디저트·주말·방과 후 등)만 바꿔 4개 만든다.
  - 엄격: "정확히 따라 말하기"용 1개. 한국어 뜻 끝에 `(정확히 따라 말하기)`를 붙인다.
- 활동 어휘를 **예시 대답과 앱의 대답에 고루** 나눠 넣는다. 어휘 하나가 한 세트에 몰리지 않게 한다.
- 질문 다른 표현: 교과서에서 함께 쓰는 변형을 1~2개 넣는다(예: What would you like to eat?).
- 여러 값은 표 안에서 ` / `로 구분한다.
- 강세 단어: **대문자로 적은 부분이 강세**다. 단어 전체는 `WHAT`, 일부는 `WEEKend`, `DESsert`, `toMORrow`처럼 쓴다.
- 의미 덩어리: 예시 대답 첫 번째를 `/`로 끊는다(예: `I'd like / cheese pizza.`).
- 문장 틀: 빈칸은 `____`로 쓴다(예: `I'm going to ____.`).
- 상황 힌트(모드 2): "친구에게 ~을 물어보세요." 형태의 짧은 한국어 문장으로 쓴다.
- 아이콘: 상황을 나타내는 이모지 1개를 고른다. 단원 안에서 겹치지 않게 한다.

## 3. 필수 단어 정규화 (판정과 반드시 같은 규칙)
판정 로직이 학생 발화를 정규화하므로, 필수 단어도 **정규화된 형태로** 저장한다.
- 축약형을 푼다: `I'd → i would`, `I'm → i am`, `don't → do not`, `can't → can not`, `it's → it is`, `let's → let us`
- 모두 소문자로 쓰고, 문장부호를 없앤다.
- 단어 하나가 한 묶음이다. 순서대로 말해야 하면 `"ordered": true`로 둔다.
- 표에는 사람이 읽기 쉽게 `I'd like 또는 I would like`로 적고, SQL에는 `[["i"], ["would"], ["like"]]`로 넣는다.
- 엄격 세트는 핵심 어휘까지 넣는다: `[["i"], ["would"], ["like"], ["cheese"], ["pizza"]]`
- 유연 세트에서 같은 묶음 안의 후보 단어 여러 개(예: 과거형 동사 목록)는 `[["i"], ["played", "visited", "went"]]`처럼 쓴다.

## 4. seed SQL 만들기
파일: `supabase/seed_units_<학년도>_<학기>.sql` (예: `seed_units_2027_1.sql`)
`supabase/seed_units_2026_2.sql`을 틀로 복사해 값만 바꾸는 것이 가장 안전하다.

규칙:
- **하나의 `do $$ … $$;` 블록**에 넣는다. 중간에 실패하면 아무것도 바뀌지 않는다.
- **고정 UUID**를 쓰고 `on conflict (id) do nothing`으로 여러 번 실행해도 안전하게 만든다(교사가 앱에서 고친 내용도 덮어쓰지 않음).
  앞부분 `00000000-0000-4000-8000-`은 모두 같고, 마지막 12자리만 아래처럼 만든다. G=학년 1자리, UUU=단원 번호 3자리, NN=세트 순서 2자리.
  | 대상 | 마지막 12자리 | 5학년 8단원 예 |
  |---|---|---|
  | 단원 | `00000000` + G + UUU | `000000005008` |
  | 대화 세트 | `000000` + G + UUU + NN | `000000500801` ~ `000000500805` |
  | 평가 과제 | `0000000a` + G + UUU | `0000000a5008` |
  - 새 id가 기존 id와 겹치지 않는지 `supabase/` 폴더를 Grep으로 확인한다.
- 단원 `sort_order`는 단원 번호(8, 9 …)로 둔다.
- `question_variants`의 **첫 번째는 질문 자체**로 둔다(앱의 validateDialogue와 같은 규칙).
- SQL 문자열 안 작은따옴표는 두 번 쓴다: `I''d like`
- 기존 단원을 **교체**하는 경우에만 블록 앞부분에 안전 확인과 삭제를 넣는다.
  - 열린 세션, 참조 세션, 채점 기록이 있으면 `raise exception`으로 멈추고 정리 방법을 안내한다(`seed_units_2026_2.sql`의 1~2번 절 참고).
  - 단순 **추가**라면 삭제 부분은 빼고 insert만 둔다.

평가 과제 rubric jsonb 구조(PLAN.md 데이터베이스 절과 동일):
```json
{
  "levels": ["3점", "2점", "1점"],
  "criteria": [
    {"id": "ask",    "name": "묻는 표현",   "mode": "ask",    "question": "…말했는가?", "descriptions": ["3점 기준", "2점 기준", "1점 기준"]},
    {"id": "answer", "name": "답하는 표현", "mode": "answer", "question": "…", "descriptions": ["…", "…", "…"]},
    {"id": "voice",  "name": "발음과 목소리", "mode": null,   "question": "…", "descriptions": ["…", "…", "…"]}
  ],
  "overall": [
    {"level": "상", "description": "…"}, {"level": "중", "description": "…"}, {"level": "하", "description": "…"}
  ],
  "meta": {"element": "평가요소", "period": "9월 2주", "area": "표현", "type": "실기 평가(개인)", "vocabulary": ["…"]}
}
```
- `mode`는 채점 요소와 웹앱 모드를 잇는다. 묻는 표현은 `ask`(모드 2 질문하기), 답하는 표현은 `answer`(모드 1 대답하기)다.
- 성취기준 여러 개는 `standard` 열에 `chr(10)`(줄바꿈)으로 이어 붙인다.

## 5. 검증
1. **표 ↔ SQL 대조**: 세트 수(5개), 판정 방식, 필수 단어 정규화, 예시 대답 수가 서로 같은지 확인한다.
2. **PGlite로 미리 실행**: 실행 순서는 `schema.sql` → `rls.sql` → `seed.sql` → 새 seed SQL이다. 2번 실행해 오류가 없고 개수가 그대로인지 본다. 교체라면 참조 세션이 있을 때 멈추는지도 확인한다.
3. 결과 확인 select로 단원별 대화 세트 개수를 출력하게 한다.

## 6. 교사에게 안내
- 추가하거나 바꾼 파일과, 표에서 교사가 확인해야 할 부분(아이콘·힌트 문구 등)을 알려 준다.
- 실행 방법: **Supabase 대시보드 → SQL Editor → New query → 파일 전체 붙여넣기 → Run**, 그리고 기대 결과(단원별 세트 개수)를 함께 적는다.
- 확인 방법: 교사 화면 **대화 세트** 메뉴에서 학년 탭을 열고, 단원과 세트 5개, 엄격 세트의 필수 단어를 본다.
- 끝나면 `plan-checker`와 `security-reviewer`로 점검한다.

---

## 예시: 2026학년도 2학기 (실제 작업)
원본: `UNIT_DATA.md`(입력·표), `supabase/seed_units_2026_2.sql`(출력 SQL)

**입력(요약)** — 5학년 8단원. What Would You Like?
- 핵심 표현: What would you like? / I'd like ____.
- 어휘: beef steak, carrot cake, cheese pizza, fruit salad, tomato spaghetti, orange juice
- 채점: 묻는 표현 · 답하는 표현 · 발음과 목소리 × 3점/2점/1점, 종합 상·중·하

**출력 표(일부)**
| 순서 | 아이콘 | 질문(영어) | 예시 대답 | 필수 단어 | 판정 | 강세 단어 | 의미 덩어리 |
|---|---|---|---|---|---|---|---|
| 1 | 🍽️ | What would you like? | I'd like cheese pizza. / I'd like beef steak. / I'd like fruit salad. | I'd like 또는 I would like | 유연 | WHAT, LIKE | I'd like / cheese pizza. |
| 3 | 🍰 | What would you like for dessert? | I'd like carrot cake. / I'd like fruit salad. | I'd like 또는 I would like | 유연 | WHAT, DESsert | I'd like / carrot cake. |
| 5 | 🍕 | What would you like? | I'd like cheese pizza, please. | I'd like, cheese pizza | 엄격 | LIKE, PIzza | I'd like / cheese pizza, / please. |

**출력 SQL(일부)**
```sql
('00000000-0000-4000-8000-000000500805', u5, 5, 'strict', '🍕',
 'What would you like?', '무엇을 드시겠어요? (정확히 따라 말하기)',
 array['What would you like?', 'What would you like to eat?'],
 array['I''d like cheese pizza, please.'],
 '{"groups": [["i"], ["would"], ["like"], ["cheese"], ["pizza"]], "ordered": true}',
 'I''d like ____, please.', array['LIKE', 'PIzza'], 'I''d like / cheese pizza, / please.',
 array['I''d like cheese pizza, please.'],
 '피자를 먹고 싶은 친구에게 물어보세요.')
```

**6학년 9단원. What Are You Going to Do?**도 같은 방식으로 만들었다.
- 핵심 표현: I'm going to ____.
- 필수 단어: `[["i"], ["am"], ["going"], ["to"]]`
- 엄격 세트: `… ["go"], ["camping"]`까지 포함

**이번 작업에서 겪은 주의점**
- 기존 예시 단원을 참조하는 **시험용 세션 6개** 때문에 단원을 바로 지울 수 없었다.
  - `cleanup_example_sessions.sql`로 정리한 뒤 교체했다.
  - 교체 SQL에는 "참조가 남아 있으면 멈추는" 안전 확인을 넣었다.
- 같은 단원에 질문 문장이 같은 세트가 있을 수 있다(5학년 1번과 5번). 모드 2 질문 매칭에서 같은 질문이면 어느 세트로 매칭돼도 통과로 처리해야 한다.
