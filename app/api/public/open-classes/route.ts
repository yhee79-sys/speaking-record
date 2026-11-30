import { NextResponse, connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

// 학생 반 선택 화면용: 반 목록과 "지금 열려 있는지"만 알려 준다(세션 세부 정보는 숨김).
export async function GET() {
  await connection(); // 항상 요청 시점에 실행(미리 만들지 않음)

  const admin = createAdminClient();
  const [classes, open] = await Promise.all([
    admin.from("classes").select("id, code, grade, sort_order").order("grade").order("sort_order"),
    admin.from("open_sessions").select("class_id"),
  ]);
  if (classes.error || open.error) {
    return NextResponse.json({ ok: false, message: "반 목록을 불러오지 못했어요." }, { status: 500 });
  }

  const openSet = new Set((open.data ?? []).map((r) => r.class_id));
  return NextResponse.json(
    {
      ok: true,
      classes: (classes.data ?? []).map((c) => ({
        id: c.id,
        code: c.code,
        grade: c.grade,
        open: openSet.has(c.id),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
