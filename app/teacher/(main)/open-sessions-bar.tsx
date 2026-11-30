"use client";

import { useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { OpenSession } from "@/lib/teacher/sessions";
import { Countdown } from "@/components/countdown";

// 교사 화면 상단에 항상 보이는 열린 세션 목록
export function OpenSessionsBarView({ sessions }: { sessions: OpenSession[] }) {
  const router = useRouter();
  const onEnd = useCallback(() => router.refresh(), [router]);

  if (!sessions.length) {
    return <div className="text-xs text-slate-400">열린 세션 없음</div>;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-slate-500">열린 세션</span>
      {sessions.map((s) => {
        const assess = s.kind === "assessment";
        return (
          <Link
            key={s.id}
            href="/teacher"
            className={`flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold ${
              assess ? "bg-violet-100 text-violet-900" : "bg-sky-100 text-sky-900"
            }`}
          >
            <span>{s.class_code}</span>
            <span className={`rounded-full px-1.5 text-[11px] text-white ${assess ? "bg-violet-600" : "bg-sky-600"}`}>
              {assess ? "평가" : "연습"}
            </span>
            <Countdown key={`${s.id}-${s.remaining_seconds}`} seconds={s.remaining_seconds} onEnd={onEnd} />
            <span className="font-normal text-slate-600">👤{s.active_count}</span>
          </Link>
        );
      })}
    </div>
  );
}
