import { Suspense } from "react";
import { requireTeacher } from "@/lib/auth/teacher";
import type { ClassRow, StudentRow } from "@/lib/types";
import { CodesManager } from "./codes-manager";

export const metadata = { title: "학생 코드 · 말하기 성장 기록장" };

export default function CodesPage() {
  return (
    <>
      <div className="print:hidden">
        <h1 className="text-xl font-bold">학생 코드 발급</h1>
        <p className="mt-1 text-sm text-slate-600">
          반을 고르고 인원 수를 입력해 번호별 4자리 코드를 발급하세요. 코드는 발급 직후 이 화면에서만 볼 수
          있습니다(DB에는 암호화된 값만 저장).
        </p>
      </div>
      <Suspense fallback={<p className="mt-6 text-slate-500">불러오는 중…</p>}>
        <CodesData />
      </Suspense>
    </>
  );
}

async function CodesData() {
  const { supabase } = await requireTeacher();
  const [{ data: classes, error: e1 }, { data: students, error: e2 }] = await Promise.all([
    supabase.from("classes").select("id, code, grade, sort_order").order("grade").order("sort_order"),
    supabase.from("students").select("id, class_id, student_no, created_at").order("student_no"),
  ]);

  if (e1 || e2) {
    return (
      <p className="mt-6 rounded-lg bg-amber-50 p-4 text-amber-800">
        데이터를 불러오지 못했습니다: {(e1 ?? e2)?.message}
      </p>
    );
  }

  return (
    <CodesManager
      classes={(classes ?? []) as ClassRow[]}
      students={(students ?? []) as StudentRow[]}
    />
  );
}
