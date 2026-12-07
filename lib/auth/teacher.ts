import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isTeacherClaims } from "./teacher-role";

// 교사 화면·Server Action에서 가장 먼저 호출한다.
// 로그인하지 않았으면 로그인 화면으로 보낸다.
// 로그인했어도 교사 표시(app_metadata.role = "teacher")가 없으면 거부한다.
// 통과하면 교사 권한으로 동작하는 Supabase 클라이언트를 돌려준다(DB RLS도 같은 조건을 확인).
export async function requireTeacher() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) {
    redirect("/teacher/login");
  }
  if (!isTeacherClaims(data.claims)) {
    redirect("/teacher/login?denied=1");
  }
  return {
    supabase,
    teacherId: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : "",
  };
}
