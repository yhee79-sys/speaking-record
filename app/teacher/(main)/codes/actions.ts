"use server";

import { refresh } from "next/cache";
import { requireTeacher } from "@/lib/auth/teacher";
import { generateCodes, hashCode } from "@/lib/auth/student-code";
import type { CodeCard } from "@/lib/types";

export type IssueResult =
  | { ok: true; cards: CodeCard[] }
  | { ok: false; error: string };

const MAX_STUDENTS = 30;

function validNo(n: unknown): n is number {
  return Number.isInteger(n) && (n as number) >= 1 && (n as number) <= MAX_STUDENTS;
}

// 반 전체 코드 일괄 발급: 1번~count번의 코드를 새로 만든다(기존 코드는 무효).
// count보다 큰 번호의 기존 학생은 지우지 않는다(대화 기록 보호).
export async function issueClassCodes(classId: string, count: number): Promise<IssueResult> {
  const { supabase } = await requireTeacher();
  if (!validNo(count)) {
    return { ok: false, error: `인원 수는 1~${MAX_STUDENTS} 사이여야 합니다.` };
  }

  const { data: cls, error: clsErr } = await supabase
    .from("classes")
    .select("id, code")
    .eq("id", classId)
    .single();
  if (clsErr || !cls) return { ok: false, error: "반을 찾을 수 없습니다." };

  const codes = generateCodes(count);
  const hashes = await Promise.all(codes.map(hashCode));
  const rows = codes.map((_, i) => ({
    class_id: cls.id,
    student_no: i + 1,
    code_hash: hashes[i],
  }));

  const { error } = await supabase
    .from("students")
    .upsert(rows, { onConflict: "class_id,student_no" });
  if (error) return { ok: false, error: `저장 실패: ${error.message}` };

  // 새 코드를 받았으니 이 반의 로그인 잠금도 풀어 준다
  await supabase.from("login_attempts").delete().eq("class_id", cls.id);

  refresh();
  return {
    ok: true,
    cards: codes.map((code, i) => ({ classCode: cls.code, studentNo: i + 1, code })),
  };
}

// 한 학생만 (재)발급: 코드를 잃어버렸거나 전학생이 왔을 때
export async function issueStudentCode(classId: string, studentNo: number): Promise<IssueResult> {
  const { supabase } = await requireTeacher();
  if (!validNo(studentNo)) {
    return { ok: false, error: `번호는 1~${MAX_STUDENTS} 사이여야 합니다.` };
  }

  const { data: cls, error: clsErr } = await supabase
    .from("classes")
    .select("id, code")
    .eq("id", classId)
    .single();
  if (clsErr || !cls) return { ok: false, error: "반을 찾을 수 없습니다." };

  const [code] = generateCodes(1);
  const { error } = await supabase
    .from("students")
    .upsert(
      { class_id: cls.id, student_no: studentNo, code_hash: await hashCode(code) },
      { onConflict: "class_id,student_no" },
    );
  if (error) return { ok: false, error: `저장 실패: ${error.message}` };

  await supabase
    .from("login_attempts")
    .delete()
    .eq("class_id", cls.id)
    .eq("student_no", studentNo);

  refresh();
  return { ok: true, cards: [{ classCode: cls.code, studentNo, code }] };
}
