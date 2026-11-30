import { Suspense } from "react";
import { requireTeacher } from "@/lib/auth/teacher";
import type { UnitRow } from "@/lib/types";
import type { DialogueRow } from "@/lib/dialogues/format";
import { DialoguesManager } from "./dialogues-manager";

export const metadata = { title: "대화 세트 · 말하기 성장 기록장" };

const DIALOGUE_COLUMNS =
  "id, unit_id, sort_order, question_en, question_ko, question_variants, model_answers, required_words, judge_mode, app_answers, hint_ko, icon, answer_frame, stressed_words, chunked_answer";

export default function DialoguesPage() {
  return (
    <>
      <h1 className="text-xl font-bold">단원·대화 세트</h1>
      <p className="mt-1 text-sm text-slate-600">
        학년별 단원을 만들고, 단원마다 학생이 연습할 대화 세트를 등록하세요. 엑셀 표를 복사해 한 번에 등록할 수도 있어요.
      </p>
      <Suspense fallback={<p className="mt-6 text-slate-500">불러오는 중…</p>}>
        <DialoguesData />
      </Suspense>
    </>
  );
}

async function DialoguesData() {
  const { supabase } = await requireTeacher();
  const [units, dialogues] = await Promise.all([
    supabase.from("units").select("id, grade, title, sort_order").order("grade").order("sort_order"),
    supabase.from("dialogues").select(DIALOGUE_COLUMNS).order("sort_order"),
  ]);
  const err = units.error ?? dialogues.error;
  if (err) {
    return <p className="mt-6 rounded-lg bg-amber-50 p-4 text-amber-800">불러오지 못했습니다: {err.message}</p>;
  }
  return (
    <DialoguesManager
      units={(units.data ?? []) as UnitRow[]}
      dialogues={(dialogues.data ?? []) as DialogueRow[]}
    />
  );
}
