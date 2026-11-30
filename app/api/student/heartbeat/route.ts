import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  clearStudentCookie,
  loadStudentContext,
  nowSec,
  setStudentCookie,
  touchParticipant,
} from "@/lib/auth/student-session";

// 학생 화면이 20초마다 호출: 세션이 아직 열려 있는지(서버 시각), 남은 시간, 접속 기록 갱신.
// body.active = 지난 신호 이후 학생이 화면을 조작했는가 → 자동 로그아웃 타이머 갱신
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const admin = createAdminClient();
  const result = await loadStudentContext(admin);

  if (!result.ok) {
    await clearStudentCookie();
    return NextResponse.json({ ok: false, reason: result.reason }, { status: 401 });
  }

  const { ctx, payload } = result;
  await touchParticipant(admin, ctx.sessionId, ctx.studentId);
  if (body?.active === true) {
    await setStudentCookie({ ...payload, act: nowSec() }, ctx.remainingSeconds);
  }

  return NextResponse.json({ ok: true, remainingSeconds: ctx.remainingSeconds });
}
