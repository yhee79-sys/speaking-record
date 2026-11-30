import "server-only";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// 교사 화면·Server Action에서 가장 먼저 호출한다.
// 로그인하지 않았으면 로그인 화면으로 보내고, 로그인했으면
// 교사 권한(authenticated)으로 동작하는 Supabase 클라이언트를 돌려준다.
export async function requireTeacher() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) {
    redirect("/teacher/login");
  }
  return {
    supabase,
    teacherId: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : "",
  };
}
