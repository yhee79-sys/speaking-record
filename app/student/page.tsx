import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadStudentContext } from "@/lib/auth/student-session";
import { StudentShell } from "./student-shell";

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
  const result = await loadStudentContext(createAdminClient());
  if (!result.ok) redirect("/");
  return <StudentShell ctx={result.ctx} />;
}
