import { Suspense } from "react";
import { DeniedNotice } from "./denied-notice";
import { LoginForm } from "./login-form";

export const metadata = { title: "교사 로그인 · 말하기 성장 기록장" };

export default function TeacherLoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <h1 className="text-xl font-bold text-slate-900">교사 로그인</h1>
        <p className="mt-1 text-sm text-slate-500">말하기 성장 기록장</p>
        <Suspense fallback={null}>
          <DeniedNotice />
        </Suspense>
        <LoginForm />
      </div>
    </main>
  );
}
