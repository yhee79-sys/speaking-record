import { NextResponse, connection, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import { isAuthorizedCron } from "@/lib/cron-auth";

// Supabase 무료 프로젝트는 7일 동안 요청이 없으면 일시정지된다.
// Vercel Cron(vercel.json)이 하루 한 번 이 경로를 불러 classes를 1건 조회해 프로젝트를 깨어 있게 한다.
// - CRON_SECRET으로 호출자를 확인한다(외부에서 마음대로 부르지 못하게).
// - 공개 읽기 테이블만 publishable key로 읽는다(secret key 불필요, 학생 데이터 접근 없음).
export async function GET(request: NextRequest) {
  await connection(); // 항상 요청 시점에 실행(미리 만들지 않음)

  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }

  const supabase = createClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await supabase.from("classes").select("id").limit(1);

  if (error) {
    // 실패는 Vercel 대시보드의 Cron Jobs·Logs에서 확인할 수 있게 500으로 남긴다(오류 원문은 응답에 넣지 않음)
    console.error("keep-alive 실패:", error.code);
    return NextResponse.json({ ok: false }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(
    { ok: true, at: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
