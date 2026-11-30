import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SessionKind } from "@/lib/teacher/sessions";

// 학생 로그인 쿠키: 서버만 아는 STUDENT_JWT_SECRET으로 서명한 JWT.
// 기기에 로그인 정보를 기억하지 않도록 세션이 끝나면(closes_at) 쿠키도 만료된다.
export const STUDENT_COOKIE = "sr_student";

// 10분 동안 조작이 없으면 로그아웃 (서버는 1분 여유를 둔다)
export const INACTIVE_LIMIT_SEC = 10 * 60;
const SERVER_INACTIVE_LIMIT_SEC = INACTIVE_LIMIT_SEC + 60;

type TokenPayload = {
  sid: string; // student_id
  cid: string; // class_id
  ses: string; // session_id
  act: number; // 마지막 조작 시각(초)
};

export type StudentContext = {
  studentId: string;
  classId: string;
  classCode: string;
  studentNo: number;
  sessionId: string;
  kind: SessionKind;
  unitId: string;
  unitTitle: string;
  taskId: string | null;
  remainingSeconds: number; // DB 서버 시각 기준
};

export type ContextResult =
  | { ok: true; ctx: StudentContext; payload: TokenPayload }
  | { ok: false; reason: "nologin" | "closed" | "inactive" };

function secretKey() {
  const s = process.env.STUDENT_JWT_SECRET;
  if (!s || s.length < 32) {
    throw new Error("환경변수 STUDENT_JWT_SECRET이 없거나 너무 짧습니다(32자 이상).");
  }
  return new TextEncoder().encode(s);
}

export const nowSec = () => Math.floor(Date.now() / 1000);

async function signToken(p: TokenPayload, remainingSeconds: number) {
  return new SignJWT(p)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(nowSec() + Math.max(1, remainingSeconds))
    .sign(secretKey());
}

async function readToken(): Promise<TokenPayload | null> {
  const raw = (await cookies()).get(STUDENT_COOKIE)?.value;
  if (!raw) return null;
  try {
    const { payload } = await jwtVerify(raw, secretKey(), { algorithms: ["HS256"] });
    const { sid, cid, ses, act } = payload as Partial<TokenPayload>;
    if (typeof sid !== "string" || typeof cid !== "string" || typeof ses !== "string" || typeof act !== "number") {
      return null;
    }
    return { sid, cid, ses, act };
  } catch {
    return null; // 서명 불일치·만료
  }
}

// 쿠키 발급(로그인, 활동 갱신 시)
export async function setStudentCookie(p: TokenPayload, remainingSeconds: number) {
  const token = await signToken(p, remainingSeconds);
  (await cookies()).set(STUDENT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: Math.max(1, remainingSeconds),
  });
}

export async function clearStudentCookie() {
  (await cookies()).delete(STUDENT_COOKIE);
}

// 쿠키 → 검증 → DB에서 세션이 아직 열려 있는지 매번 확인 → 학생·세션 정보
// admin: secret key 클라이언트(학생은 Supabase 계정이 없으므로 서버가 대신 조회)
export async function loadStudentContext(admin: SupabaseClient): Promise<ContextResult> {
  const p = await readToken();
  if (!p) return { ok: false, reason: "nologin" };

  if (nowSec() - p.act > SERVER_INACTIVE_LIMIT_SEC) {
    return { ok: false, reason: "inactive" };
  }

  const [session, student] = await Promise.all([
    admin
      .from("open_sessions")
      .select("id, class_id, kind, unit_id, task_id, remaining_seconds")
      .eq("id", p.ses)
      .eq("class_id", p.cid)
      .maybeSingle(),
    admin.from("students").select("id, class_id, student_no").eq("id", p.sid).maybeSingle(),
  ]);

  if (session.error || student.error) {
    throw new Error((session.error ?? student.error)!.message);
  }
  if (!session.data) return { ok: false, reason: "closed" };
  if (!student.data || student.data.class_id !== p.cid) return { ok: false, reason: "nologin" };

  const [cls, unit] = await Promise.all([
    admin.from("classes").select("code").eq("id", p.cid).single(),
    admin.from("units").select("title").eq("id", session.data.unit_id).single(),
  ]);

  return {
    ok: true,
    payload: p,
    ctx: {
      studentId: p.sid,
      classId: p.cid,
      classCode: cls.data?.code ?? "?",
      studentNo: student.data.student_no,
      sessionId: p.ses,
      kind: session.data.kind,
      unitId: session.data.unit_id,
      unitTitle: unit.data?.title ?? "",
      taskId: session.data.task_id,
      remainingSeconds: session.data.remaining_seconds,
    },
  };
}

// 접속 기록(현재 접속 수·참여 학생 수 계산용)
export async function touchParticipant(admin: SupabaseClient, sessionId: string, studentId: string) {
  await admin
    .from("session_participants")
    .upsert(
      { session_id: sessionId, student_id: studentId, last_seen: new Date().toISOString() },
      { onConflict: "session_id,student_id" },
    );
}
