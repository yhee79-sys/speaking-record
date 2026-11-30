import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clearStudentCookie, loadStudentContext } from "@/lib/auth/student-session";

// 로그아웃: 쿠키 삭제 + 교사 화면의 "현재 접속"에서 바로 빠지도록 last_seen을 과거로
export async function POST() {
  const admin = createAdminClient();
  const result = await loadStudentContext(admin);
  if (result.ok) {
    await admin
      .from("session_participants")
      .update({ last_seen: new Date(Date.now() - 5 * 60_000).toISOString() })
      .eq("session_id", result.ctx.sessionId)
      .eq("student_id", result.ctx.studentId);
  }
  await clearStudentCookie();
  return NextResponse.json({ ok: true });
}
