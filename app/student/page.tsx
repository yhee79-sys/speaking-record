import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadStudentContext } from "@/lib/auth/student-session";
import { StudentShell } from "./student-shell";
import type { PracticeDialogue, StudentInfo } from "./practice/types";

export const metadata = { title: "말하기 연습 · 말하기 성장 기록장" };

export default function StudentPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center text-xl text-slate-500">잠깐만요…</div>}>
      <StudentData />
    </Suspense>
  );
}

async function StudentData() {
  await connection();
  const admin = createAdminClient();
  const result = await loadStudentContext(admin);
  if (!result.ok) redirect("/");
  const { ctx } = result;

  // 세션 단원의 대화 세트와, 이 세션에서 이미 통과한 세트(교사 재판정 반영)
  const [dialogues, passed] = await Promise.all([
    admin
      .from("dialogues")
      .select("id, icon, question_en, question_ko, model_answers, answer_frame, stressed_words, chunked_answer")
      .eq("unit_id", ctx.unitId)
      .order("sort_order"),
    admin
      .from("turns_final")
      .select("dialogue_id")
      .eq("student_id", ctx.studentId)
      .eq("session_id", ctx.sessionId)
      .eq("mode", "answer")
      .eq("final_passed", true),
  ]);
  if (dialogues.error || passed.error) throw new Error("대화 세트를 불러오지 못했습니다.");

  const info: StudentInfo = {
    classCode: ctx.classCode,
    studentNo: ctx.studentNo,
    kind: ctx.kind,
    unitTitle: ctx.unitTitle,
    remainingSeconds: ctx.remainingSeconds,
  };
  const list: PracticeDialogue[] = dialogues.data.map((d) => ({
    id: d.id,
    icon: d.icon,
    questionEn: d.question_en,
    questionKo: d.question_ko,
    modelAnswer: d.model_answers[0] ?? "",
    answerFrame: d.answer_frame,
    stressedWords: d.stressed_words,
    chunkedAnswer: d.chunked_answer,
  }));
  const passedIds = [...new Set(passed.data.map((t) => t.dialogue_id).filter((v): v is string => !!v))];

  return <StudentShell info={info} dialogues={list} passedIds={passedIds} />;
}
