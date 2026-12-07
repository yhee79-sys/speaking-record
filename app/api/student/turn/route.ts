import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  clearStudentCookie,
  loadStudentContext,
  nowSec,
  setStudentCookie,
  touchParticipant,
} from "@/lib/auth/student-session";
import { judgeAnswer, type JudgeDialogue } from "@/lib/judge/judge";

// 모드 1(대답하기) 대화 한 번을 판정하고 기록한다.
// 보안 원칙(docs/security-review.md "이후 단계에서 반드시 지킬 것")
// - 학생·세션·단원 id는 요청 본문이 아니라 서명된 쿠키 + DB(loadStudentContext)에서 꺼낸다.
// - 판정은 클라이언트 결과를 믿지 않고 서버가 다시 계산한다(음성인식 원문 후보만 받음).
// - 대화 세트가 세션 단원 소속인지 확인한다. 저장 순간에는 DB 트리거(turns_guard.sql)가 세션 열림을 다시 확인한다.
// - 입력 길이·개수·횟수에 상한을 둔다.
const MAX_CANDIDATES = 5;
const MAX_TEXT = 300;
const MAX_TURNS_PER_MINUTE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Body = { dialogueId?: unknown; candidates?: unknown; hintLevel?: unknown; skipped?: unknown };

const fail = (status: number, reason: string) => NextResponse.json({ ok: false, reason }, { status });

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Body | null;
  const admin = createAdminClient();
  let result: Awaited<ReturnType<typeof loadStudentContext>>;
  try {
    result = await loadStudentContext(admin);
  } catch {
    return fail(500, "server");
  }
  if (!result.ok) {
    await clearStudentCookie();
    return fail(401, result.reason);
  }
  const { ctx, payload } = result;

  // ---- 입력 검사 ----
  const dialogueId = body?.dialogueId;
  const hintLevel = body?.hintLevel ?? 0;
  const skipped = body?.skipped === true;
  const rawCandidates = Array.isArray(body?.candidates) ? body.candidates : [];
  if (typeof dialogueId !== "string" || !UUID.test(dialogueId)) return fail(400, "bad_request");
  if (typeof hintLevel !== "number" || !Number.isInteger(hintLevel) || hintLevel < 0 || hintLevel > 4) {
    return fail(400, "bad_request");
  }
  if (rawCandidates.length > MAX_CANDIDATES || rawCandidates.some((c) => typeof c !== "string")) {
    return fail(400, "bad_request");
  }
  const candidates = (rawCandidates as string[]).map((c) => c.trim().slice(0, MAX_TEXT)).filter(Boolean);
  if (!skipped && candidates.length === 0) return fail(400, "empty");

  // ---- 저장 횟수 제한(학생 1명, 1분) ----
  const since = new Date(Date.now() - 60_000).toISOString();
  const recent = await admin
    .from("dialogue_turns")
    .select("id", { count: "exact", head: true })
    .eq("student_id", ctx.studentId)
    .gte("created_at", since);
  if (recent.error) return fail(500, "server");
  if ((recent.count ?? 0) >= MAX_TURNS_PER_MINUTE) return fail(429, "too_many");

  // ---- 대화 세트: 반드시 세션 단원 소속 ----
  const { data: dialogue, error: dErr } = await admin
    .from("dialogues")
    .select("id, question_en, judge_mode, model_answers, required_words")
    .eq("id", dialogueId)
    .eq("unit_id", ctx.unitId)
    .maybeSingle();
  if (dErr) return fail(500, "server");
  if (!dialogue) return fail(404, "no_dialogue");

  // ---- 서버 판정 ----
  const judged = judgeAnswer(skipped ? [] : candidates, dialogue as JudgeDialogue);

  // ---- 시도 순번(이 세션에서 이 대화 세트 몇 번째) ----
  const prev = await admin
    .from("dialogue_turns")
    .select("id", { count: "exact", head: true })
    .eq("student_id", ctx.studentId)
    .eq("session_id", ctx.sessionId)
    .eq("dialogue_id", dialogue.id)
    .eq("mode", "answer");
  if (prev.error) return fail(500, "server");

  const { error: insErr } = await admin.from("dialogue_turns").insert({
    student_id: ctx.studentId,
    session_id: ctx.sessionId,
    unit_id: ctx.unitId,
    dialogue_id: dialogue.id,
    mode: "answer",
    app_text: dialogue.question_en,
    recognized_text: skipped ? "" : judged.transcript,
    passed: skipped ? false : judged.passed,
    score: skipped ? 0 : judged.score,
    is_novel: skipped ? false : judged.isNovel,
    hint_level: hintLevel,
    attempt_no: (prev.count ?? 0) + 1,
    skipped,
    missed_words: skipped ? [] : judged.missedWords,
  });
  if (insErr) {
    // SR001: 확인과 저장 사이에 세션이 닫힘(DB 트리거)
    if (insErr.code === "SR001") {
      await clearStudentCookie();
      return fail(401, "closed");
    }
    return fail(500, "server");
  }

  // 대화를 했다 = 활동함 → 접속 기록과 자동 로그아웃 타이머 갱신
  await touchParticipant(admin, ctx.sessionId, ctx.studentId);
  await setStudentCookie({ ...payload, act: nowSec() }, ctx.remainingSeconds);

  return NextResponse.json({
    ok: true,
    result: skipped
      ? null
      : {
          passed: judged.passed,
          isNovel: judged.isNovel,
          transcript: judged.transcript,
          answerWords: judged.answerWords,
        },
  });
}
