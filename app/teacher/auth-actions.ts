"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DENIED_MESSAGE, isTeacherClaims } from "@/lib/auth/teacher-role";

export type LoginState = { error: string | null; email: string };

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "이메일과 비밀번호를 입력하세요.", email };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return { error: "이메일 또는 비밀번호가 올바르지 않습니다.", email };
  }
  // 비밀번호가 맞아도 교사 표시(app_metadata.role)가 없는 계정은 로그인시키지 않는다
  const claims = { app_metadata: data.user.app_metadata, is_anonymous: data.user.is_anonymous };
  if (!isTeacherClaims(claims)) {
    await supabase.auth.signOut();
    return { error: DENIED_MESSAGE, email };
  }

  redirect("/teacher");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/teacher/login");
}
