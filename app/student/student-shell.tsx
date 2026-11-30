"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { StudentContext } from "@/lib/auth/student-session";
import { Countdown } from "@/components/countdown";

const HEARTBEAT_MS = 20_000;
const INACTIVE_MS = 10 * 60_000; // 10분 무조작 → 자동 로그아웃
const ENDED_REDIRECT_MS = 6_000;

type EndReason = "closed" | "inactive" | "nologin";

const END_MESSAGE: Record<EndReason, { icon: string; title: string; sub: string }> = {
  closed: { icon: "👋", title: "수업이 끝났어요", sub: "오늘도 수고했어요!" },
  inactive: { icon: "😴", title: "오랫동안 움직임이 없어서 로그아웃했어요", sub: "다시 하려면 처음부터 로그인해요." },
  nologin: { icon: "🔒", title: "다시 로그인해 주세요", sub: "" },
};

export function StudentShell({ ctx }: { ctx: StudentContext }) {
  const router = useRouter();
  const [remaining, setRemaining] = useState(ctx.remainingSeconds);
  const [ended, setEnded] = useState<EndReason | null>(null);
  const lastActivity = useRef(0);
  const lastBeat = useRef(0);

  const end = useCallback((reason: EndReason) => {
    setEnded((prev) => prev ?? reason);
  }, []);

  const heartbeat = useCallback(async () => {
    const active = lastActivity.current > lastBeat.current;
    lastBeat.current = Date.now();
    try {
      const res = await fetch("/api/student/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active }),
      });
      const json = await res.json();
      if (json.ok) setRemaining(json.remainingSeconds);
      else end(json.reason ?? "closed");
    } catch {
      // 일시적인 네트워크 오류는 다음 신호에서 다시 확인
    }
  }, [end]);

  // 조작 감지 + 20초마다 서버 확인 + 10분 무조작 검사
  useEffect(() => {
    lastActivity.current = Date.now();
    lastBeat.current = Date.now();
    const mark = () => {
      lastActivity.current = Date.now();
    };
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }));

    const beat = setInterval(heartbeat, HEARTBEAT_MS);
    const idle = setInterval(() => {
      if (Date.now() - lastActivity.current > INACTIVE_MS) end("inactive");
    }, 5_000);

    return () => {
      events.forEach((e) => window.removeEventListener(e, mark));
      clearInterval(beat);
      clearInterval(idle);
    };
  }, [heartbeat, end]);

  // 끝나면: 쿠키 지우기 → 안내 → 처음 화면으로
  useEffect(() => {
    if (!ended) return;
    fetch("/api/student/logout", { method: "POST" }).catch(() => {});
    const t = setTimeout(() => router.replace("/"), ENDED_REDIRECT_MS);
    return () => clearTimeout(t);
  }, [ended, router]);

  async function logout() {
    await fetch("/api/student/logout", { method: "POST" }).catch(() => {});
    router.replace("/");
  }

  const assess = ctx.kind === "assessment";

  return (
    <div className="flex min-h-full flex-1 flex-col bg-gradient-to-b from-sky-50 to-emerald-50">
      {/* 상단: ○반 ○번 · 세션 종류 · 남은 시간 · 로그아웃 */}
      <header className="sticky top-0 z-30 flex items-center gap-3 bg-white/90 px-4 py-3 shadow-sm backdrop-blur">
        <span className="text-xl font-extrabold text-slate-900">
          {ctx.classCode}반 {ctx.studentNo}번
        </span>
        <span
          className={`rounded-full px-3 py-1 text-sm font-bold text-white ${assess ? "bg-violet-500" : "bg-sky-500"}`}
        >
          {assess ? "평가" : "연습"}
        </span>
        <span className="ml-auto flex items-center gap-1 text-lg font-semibold text-slate-600">
          ⏰
          <Countdown key={remaining} seconds={remaining} onEnd={heartbeat} />
        </span>
        <button
          onClick={logout}
          className="h-12 rounded-full bg-slate-100 px-5 text-base font-semibold text-slate-700 active:scale-95"
        >
          로그아웃
        </button>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <div className="text-6xl">📚</div>
        <h1 className="mt-4 text-2xl font-bold text-slate-800">{ctx.unitTitle}</h1>
        <p className="mt-3 text-lg text-slate-600">로그인 성공! 대화 연습 화면은 다음 단계에서 열려요.</p>
      </main>

      {ended && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-sky-900/40 p-6">
          <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-xl">
            <div className="text-6xl">{END_MESSAGE[ended].icon}</div>
            <h2 className="mt-4 text-2xl font-extrabold text-slate-900">{END_MESSAGE[ended].title}</h2>
            {END_MESSAGE[ended].sub && <p className="mt-2 text-lg text-slate-600">{END_MESSAGE[ended].sub}</p>}
            <button
              onClick={() => router.replace("/")}
              className="mt-6 h-14 w-full rounded-2xl bg-sky-500 text-xl font-bold text-white active:scale-95"
            >
              처음으로
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
