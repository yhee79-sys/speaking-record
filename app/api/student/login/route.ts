import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashCode, verifyCode } from "@/lib/auth/student-code";
import { nowSec, setStudentCookie, touchParticipant } from "@/lib/auth/student-session";

const MAX_FAILS = 5;
const LOCK_MINUTES = 5;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 번호가 없는 경우에도 같은 시간이 걸리도록 비교할 가짜 해시
let dummyHash: Promise<string> | null = null;

function fail(status: number, code: string, message: string, extra: object = {}) {
  return NextResponse.json({ ok: false, code, message, ...extra }, { status });
}

// 학생 로그인: ① 입력 확인 ② 잠금 확인 ③ 열린 세션 확인 ④ 코드 검증 ⑤ 쿠키 발급
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const classId = body?.classId;
  const studentNo = Number(body?.studentNo);
  const code = String(body?.code ?? "");

  if (typeof classId !== "string" || !UUID.test(classId) || !Number.isInteger(studentNo) || studentNo < 1 || studentNo > 30 || !/^\d{4}$/.test(code)) {
    return fail(400, "bad_input", "반, 번호, 4자리 코드를 확인해 주세요.");
  }

  const admin = createAdminClient();

  // ② 잠금 확인 (서버 시각 기준)
  const { data: attempt } = await admin
    .from("login_attempts")
    .select("fail_count, locked_until")
    .eq("class_id", classId)
    .eq("student_no", studentNo)
    .maybeSingle();
  if (attempt?.locked_until && new Date(attempt.locked_until).getTime() > Date.now()) {
    const waitSec = Math.ceil((new Date(attempt.locked_until).getTime() - Date.now()) / 1000);
    return fail(423, "locked", `코드를 여러 번 틀렸어요. ${Math.ceil(waitSec / 60)}분 뒤에 다시 해 보세요.`, { waitSec });
  }

  // ③ 이 반에 열린 세션이 있는가 (DB 서버 시각 기준)
  const { data: session } = await admin
    .from("open_sessions")
    .select("id, remaining_seconds")
    .eq("class_id", classId)
    .maybeSingle();
  if (!session) {
    return fail(403, "no_session", "선생님이 수업을 열면 참여할 수 있어요.");
  }

  // ④ 코드 검증
  const { data: student } = await admin
    .from("students")
    .select("id, code_hash")
    .eq("class_id", classId)
    .eq("student_no", studentNo)
    .maybeSingle();

  let valid = false;
  if (student) {
    valid = await verifyCode(code, student.code_hash);
  } else {
    dummyHash ??= hashCode("0000");
    await verifyCode(code, await dummyHash);
  }

  if (!valid) {
    const fails = (attempt?.fail_count ?? 0) + 1;
    const locked = fails >= MAX_FAILS;
    await admin.from("login_attempts").upsert(
      {
        class_id: classId,
        student_no: studentNo,
        fail_count: locked ? 0 : fails,
        locked_until: locked ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString() : null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "class_id,student_no" },
    );
    if (locked) {
      return fail(423, "locked", `코드를 ${MAX_FAILS}번 틀렸어요. ${LOCK_MINUTES}분 뒤에 다시 해 보세요.`, {
        waitSec: LOCK_MINUTES * 60,
      });
    }
    return fail(401, "wrong_code", `코드가 맞지 않아요. (남은 기회 ${MAX_FAILS - fails}번)`, {
      triesLeft: MAX_FAILS - fails,
    });
  }

  // ⑤ 성공: 실패 기록 지우기, 참여 기록, 쿠키 발급
  await admin.from("login_attempts").delete().eq("class_id", classId).eq("student_no", studentNo);
  await touchParticipant(admin, session.id, student!.id);
  await setStudentCookie(
    { sid: student!.id, cid: classId, ses: session.id, act: nowSec() },
    session.remaining_seconds,
  );

  return NextResponse.json({ ok: true });
}
