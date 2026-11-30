import { Suspense } from "react";
import Link from "next/link";
import { requireTeacher } from "@/lib/auth/teacher";
import { loadOpenSessions } from "@/lib/teacher/sessions";
import { signOut } from "../auth-actions";
import { OpenSessionsBarView } from "./open-sessions-bar";

// 단계가 진행되면서 메뉴가 추가된다.
const NAV = [
  { href: "/teacher", label: "반·세션" },
  { href: "/teacher/dialogues", label: "대화 세트" },
  { href: "/teacher/sessions", label: "세션 이력" },
  { href: "/teacher/codes", label: "학생 코드" },
];

export default function TeacherLayout({ children }: LayoutProps<"/teacher">) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-3">
          <Link href="/teacher" className="font-bold text-slate-900">
            🎤 말하기 성장 기록장 <span className="text-sm font-normal text-slate-500">교사</span>
          </Link>
          <nav className="flex gap-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto">
            <Suspense fallback={null}>
              <TeacherBadge />
            </Suspense>
          </div>
        </div>
        <div className="border-t border-slate-100 bg-slate-50/80">
          <div className="mx-auto max-w-6xl px-6 py-2">
            <Suspense fallback={<div className="h-7" />}>
              <OpenSessionsBar />
            </Suspense>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full max-w-6xl flex-1 px-6 py-6 print:max-w-none print:p-0">
        {children}
      </div>
    </div>
  );
}

async function TeacherBadge() {
  const { email } = await requireTeacher();
  return (
    <form action={signOut} className="flex items-center gap-3 text-sm">
      <span className="text-slate-500">{email}</span>
      <button
        type="submit"
        className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100"
      >
        로그아웃
      </button>
    </form>
  );
}

async function OpenSessionsBar() {
  const { supabase } = await requireTeacher();
  const result = await loadOpenSessions(supabase).then(
    (sessions) => ({ sessions, error: null }),
    (e: Error) => ({ sessions: [], error: e.message }),
  );
  if (result.error) {
    return <div className="text-xs text-amber-700">{result.error}</div>;
  }
  return <OpenSessionsBarView sessions={result.sessions} />;
}
