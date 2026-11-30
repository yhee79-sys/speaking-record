"use server";

import { refresh } from "next/cache";
import { requireTeacher } from "@/lib/auth/teacher";

export type ActionResult = { ok: true } | { ok: false; error: string };

export type OpenSessionInput = {
  classId: string;
  kind: "practice" | "assessment";
  unitId: string;
  taskId: string | null;
  minutes: number;
};

// 세션 열기: 검증(학년 일치, 중복 세션, 평가 과제 필수)은 DB 함수 open_session이 한다.
export async function openSession(input: OpenSessionInput): Promise<ActionResult> {
  const { supabase } = await requireTeacher();

  if (input.kind !== "practice" && input.kind !== "assessment") {
    return { ok: false, error: "세션 종류를 고르세요." };
  }
  if (!input.unitId) return { ok: false, error: "단원을 고르세요." };
  if (input.kind === "assessment" && !input.taskId) {
    return { ok: false, error: "평가 세션에는 평가 과제를 골라야 합니다." };
  }
  if (!Number.isInteger(input.minutes) || input.minutes < 1 || input.minutes > 180) {
    return { ok: false, error: "진행 시간은 1~180분이어야 합니다." };
  }

  const { error } = await supabase.rpc("open_session", {
    p_class_id: input.classId,
    p_kind: input.kind,
    p_unit_id: input.unitId,
    p_task_id: input.kind === "assessment" ? input.taskId : null,
    p_minutes: input.minutes,
  });
  if (error) return { ok: false, error: error.message };

  refresh();
  return { ok: true };
}

// 지금 종료: closed_at을 DB 서버 시각으로 기록
export async function closeSession(sessionId: string): Promise<ActionResult> {
  const { supabase } = await requireTeacher();
  const { error } = await supabase.rpc("close_session", { p_session_id: sessionId });
  if (error) return { ok: false, error: error.message };

  refresh();
  return { ok: true };
}
