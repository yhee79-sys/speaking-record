import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export type SessionKind = "practice" | "assessment";

export type OpenSession = {
  id: string;
  class_id: string;
  class_code: string;
  kind: SessionKind;
  unit_id: string;
  unit_title: string;
  task_id: string | null;
  task_title: string | null;
  opened_at: string;
  closes_at: string;
  remaining_seconds: number; // DB 서버 시각 기준
  active_count: number; // 최근 1분 안에 신호를 보낸 학생 수(현재 접속)
  joined_count: number; // 이 세션에 한 번이라도 들어온 학생 수
};

const ACTIVE_WINDOW_MS = 60_000;

// 열린 세션 목록 + 반·단원·과제 이름 + 접속 인원
export async function loadOpenSessions(supabase: SupabaseClient): Promise<OpenSession[]> {
  const { data: sessions, error } = await supabase
    .from("open_sessions")
    .select("id, class_id, kind, unit_id, task_id, opened_at, closes_at, remaining_seconds")
    .order("opened_at");
  if (error) throw new Error(`열린 세션을 불러오지 못했습니다: ${error.message}`);
  if (!sessions?.length) return [];

  const ids = sessions.map((s) => s.id);
  const [classes, units, tasks, participants] = await Promise.all([
    supabase.from("classes").select("id, code").in("id", [...new Set(sessions.map((s) => s.class_id))]),
    supabase.from("units").select("id, title").in("id", [...new Set(sessions.map((s) => s.unit_id))]),
    supabase
      .from("assessment_tasks")
      .select("id, title")
      .in("id", sessions.map((s) => s.task_id).filter((x): x is string => !!x)),
    supabase.from("session_participants").select("session_id, last_seen").in("session_id", ids),
  ]);

  const name = <T extends { id: string }>(rows: T[] | null, id: string | null, key: keyof T) =>
    (rows?.find((r) => r.id === id)?.[key] as string | undefined) ?? null;

  const cutoff = Date.now() - ACTIVE_WINDOW_MS;

  return sessions.map((s) => {
    const ps = participants.data?.filter((p) => p.session_id === s.id) ?? [];
    return {
      ...s,
      class_code: name(classes.data, s.class_id, "code") ?? "?",
      unit_title: name(units.data, s.unit_id, "title") ?? "(삭제된 단원)",
      task_title: name(tasks.data, s.task_id, "title"),
      active_count: ps.filter((p) => new Date(p.last_seen).getTime() >= cutoff).length,
      joined_count: ps.length,
    } as OpenSession;
  });
}

export const KIND_LABEL: Record<SessionKind, string> = {
  practice: "연습",
  assessment: "평가",
};
