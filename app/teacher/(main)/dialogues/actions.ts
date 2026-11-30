"use server";

import { refresh } from "next/cache";
import { requireTeacher } from "@/lib/auth/teacher";
import { validateDialogue, type DialogueInput } from "@/lib/dialogues/format";

export type Result = { ok: true; id?: string; count?: number } | { ok: false; error: string };

const FK_VIOLATION = "23503";

function friendly(error: { code?: string; message: string }, what: string): Result {
  if (error.code === FK_VIOLATION) {
    return {
      ok: false,
      error: `${what}에 연결된 수업 세션이나 학생 대화 기록이 있어 지울 수 없어요. (기록 보호)`,
    };
  }
  return { ok: false, error: error.message };
}

// ---------------------------------------------------------------------
// 단원
// ---------------------------------------------------------------------
export async function createUnit(grade: number, title: string): Promise<Result> {
  const { supabase } = await requireTeacher();
  const t = title.trim();
  if (grade !== 5 && grade !== 6) return { ok: false, error: "학년이 올바르지 않아요." };
  if (!t) return { ok: false, error: "단원 이름을 입력하세요." };

  const { data: last } = await supabase
    .from("units")
    .select("sort_order")
    .eq("grade", grade)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data, error } = await supabase
    .from("units")
    .insert({ grade, title: t, sort_order: (last?.sort_order ?? 0) + 1 })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };

  refresh();
  return { ok: true, id: data.id };
}

export async function renameUnit(id: string, title: string): Promise<Result> {
  const { supabase } = await requireTeacher();
  const t = title.trim();
  if (!t) return { ok: false, error: "단원 이름을 입력하세요." };
  const { error } = await supabase.from("units").update({ title: t }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true };
}

// 단원 삭제: 그 단원의 대화 세트도 함께 지워진다. 세션·대화 기록이 있으면 DB가 막는다.
export async function deleteUnit(id: string): Promise<Result> {
  const { supabase } = await requireTeacher();
  const { error } = await supabase.from("units").delete().eq("id", id);
  if (error) return friendly(error, "이 단원");
  refresh();
  return { ok: true };
}

// 순서 변경: 화면에서 정한 순서대로 sort_order = 1, 2, 3 …
export async function reorderUnits(orderedIds: string[]): Promise<Result> {
  const { supabase } = await requireTeacher();
  const results = await Promise.all(
    orderedIds.map((id, i) => supabase.from("units").update({ sort_order: i + 1 }).eq("id", id)),
  );
  const err = results.find((r) => r.error)?.error;
  if (err) return { ok: false, error: err.message };
  refresh();
  return { ok: true };
}

// ---------------------------------------------------------------------
// 대화 세트
// ---------------------------------------------------------------------
async function nextDialogueOrder(supabase: Awaited<ReturnType<typeof requireTeacher>>["supabase"], unitId: string) {
  const { data } = await supabase
    .from("dialogues")
    .select("sort_order")
    .eq("unit_id", unitId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.sort_order ?? 0) + 1;
}

// id가 없으면 새로 만들고, 있으면 수정
export async function saveDialogue(id: string | null, unitId: string, input: DialogueInput): Promise<Result> {
  const { supabase } = await requireTeacher();
  const v = validateDialogue(input);
  if (!v.ok) return { ok: false, error: v.errors.join(" ") };

  if (id) {
    const { error } = await supabase.from("dialogues").update(v.value).eq("id", id);
    if (error) return { ok: false, error: error.message };
    refresh();
    return { ok: true, id };
  }

  const { data, error } = await supabase
    .from("dialogues")
    .insert({ ...v.value, unit_id: unitId, sort_order: await nextDialogueOrder(supabase, unitId) })
    .select("id")
    .single();
  if (error) return { ok: false, error: error.message };
  refresh();
  return { ok: true, id: data.id };
}

// 대화 세트 삭제: 학생 대화 기록은 남고(대화 세트 연결만 비워짐) 세트만 지워진다.
export async function deleteDialogue(id: string): Promise<Result> {
  const { supabase } = await requireTeacher();
  const { error } = await supabase.from("dialogues").delete().eq("id", id);
  if (error) return friendly(error, "이 대화 세트");
  refresh();
  return { ok: true };
}

export async function reorderDialogues(orderedIds: string[]): Promise<Result> {
  const { supabase } = await requireTeacher();
  const results = await Promise.all(
    orderedIds.map((id, i) => supabase.from("dialogues").update({ sort_order: i + 1 }).eq("id", id)),
  );
  const err = results.find((r) => r.error)?.error;
  if (err) return { ok: false, error: err.message };
  refresh();
  return { ok: true };
}

// 엑셀 붙여넣기 일괄 등록: 서버에서 한 번 더 검사하고 한 번에 넣는다(하나라도 틀리면 전부 취소)
export async function bulkCreateDialogues(unitId: string, inputs: DialogueInput[]): Promise<Result> {
  const { supabase } = await requireTeacher();
  if (!inputs.length) return { ok: false, error: "등록할 대화 세트가 없어요." };
  if (inputs.length > 100) return { ok: false, error: "한 번에 100개까지 등록할 수 있어요." };

  const values: DialogueInput[] = [];
  for (const [i, input] of inputs.entries()) {
    const v = validateDialogue(input);
    if (!v.ok) return { ok: false, error: `${i + 1}번째: ${v.errors.join(" ")}` };
    values.push(v.value);
  }

  const start = await nextDialogueOrder(supabase, unitId);
  const { error } = await supabase
    .from("dialogues")
    .insert(values.map((v, i) => ({ ...v, unit_id: unitId, sort_order: start + i })));
  if (error) return { ok: false, error: error.message };

  refresh();
  return { ok: true, count: values.length };
}
