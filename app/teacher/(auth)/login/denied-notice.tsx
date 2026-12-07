"use client";

import { useSearchParams } from "next/navigation";
import { DENIED_MESSAGE } from "@/lib/auth/teacher-role";

// 로그인은 했지만 교사 표시가 없는 계정이 교사 화면에 들어오려 할 때(/teacher/login?denied=1) 안내한다.
export function DeniedNotice() {
  const denied = useSearchParams().get("denied") === "1";
  if (!denied) return null;
  return (
    <p role="alert" className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
      {DENIED_MESSAGE}
    </p>
  );
}
