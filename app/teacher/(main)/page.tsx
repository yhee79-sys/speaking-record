import { Suspense } from "react";
import Link from "next/link";
import { requireTeacher } from "@/lib/auth/teacher";
import { loadOpenSessions } from "@/lib/teacher/sessions";
import type { ClassRow, TaskRow, UnitRow } from "@/lib/types";
import { SessionBoard } from "./session-board";

export const metadata = { title: "반·세션 · 말하기 성장 기록장" };

export default function TeacherHomePage() {
  return (
    <>
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-bold">반·세션</h1>
          <p className="mt-1 text-sm text-slate-600">
            수업을 시작할 때 반 카드의 <b>열기</b>를 누르세요. 진행 시간이 지나면 자동으로 닫힙니다.
          </p>
        </div>
        <Link href="/teacher/sessions" className="text-sm font-medium text-sky-700 hover:underline">
          세션 이력 →
        </Link>
      </div>
      <Suspense fallback={<p className="mt-6 text-slate-500">불러오는 중…</p>}>
        <BoardData />
      </Suspense>
    </>
  );
}

async function BoardData() {
  const { supabase } = await requireTeacher();
  const [classes, units, tasks, openSessions] = await Promise.all([
    supabase.from("classes").select("id, code, grade, sort_order").order("grade").order("sort_order"),
    supabase.from("units").select("id, grade, title, sort_order").order("grade").order("sort_order"),
    supabase.from("assessment_tasks").select("id, grade, unit_id, title").order("created_at"),
    loadOpenSessions(supabase),
  ]);

  const err = classes.error ?? units.error ?? tasks.error;
  if (err) {
    return <p className="mt-6 rounded-lg bg-amber-50 p-4 text-amber-800">불러오지 못했습니다: {err.message}</p>;
  }

  return (
    <SessionBoard
      classes={(classes.data ?? []) as ClassRow[]}
      units={(units.data ?? []) as UnitRow[]}
      tasks={(tasks.data ?? []) as TaskRow[]}
      openSessions={openSessions}
    />
  );
}
