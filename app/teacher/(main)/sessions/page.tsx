import { Suspense } from "react";
import { requireTeacher } from "@/lib/auth/teacher";

export const metadata = { title: "세션 이력 · 말하기 성장 기록장" };

const PAGE_SIZE = 200;

type HistoryRow = {
  id: string;
  kind: "practice" | "assessment";
  opened_at: string;
  closes_at: string;
  closed_at: string | null;
  is_open: boolean;
  classes: { code: string } | null;
  units: { title: string } | null;
  assessment_tasks: { title: string } | null;
  session_participants: { count: number }[];
};

const fmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "numeric",
  day: "numeric",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const fmtTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export default function SessionsPage() {
  return (
    <>
      <h1 className="text-xl font-bold">세션 이력</h1>
      <p className="mt-1 text-sm text-slate-600">최근 {PAGE_SIZE}개 세션 (최신순)</p>
      <Suspense fallback={<p className="mt-6 text-slate-500">불러오는 중…</p>}>
        <HistoryTable />
      </Suspense>
    </>
  );
}

async function HistoryTable() {
  const { supabase } = await requireTeacher();

  const [{ data, error }, open] = await Promise.all([
    supabase
      .from("class_sessions")
      .select(
        "id, kind, opened_at, closes_at, closed_at, classes(code), units(title), assessment_tasks(title), session_participants(count)",
      )
      .order("opened_at", { ascending: false })
      .limit(PAGE_SIZE),
    supabase.from("open_sessions").select("id"),
  ]);

  if (error) {
    return <p className="mt-6 rounded-lg bg-amber-50 p-4 text-amber-800">불러오지 못했습니다: {error.message}</p>;
  }

  // "진행 중" 여부는 DB 서버 시각 기준 뷰(open_sessions)로 판정
  const openIds = new Set((open.data ?? []).map((r) => r.id));
  const rows = ((data ?? []) as unknown as Omit<HistoryRow, "is_open">[]).map((r) => ({
    ...r,
    is_open: openIds.has(r.id),
  }));

  if (!rows.length) {
    return <p className="mt-6 rounded-xl bg-white p-6 text-slate-500 ring-1 ring-slate-200">아직 연 세션이 없습니다.</p>;
  }

  return (
    <div className="mt-4 overflow-x-auto rounded-xl bg-white ring-1 ring-slate-200">
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-left text-slate-600">
          <tr>
            <th className="px-3 py-2">시작</th>
            <th className="px-3 py-2">종료</th>
            <th className="px-3 py-2">반</th>
            <th className="px-3 py-2">종류</th>
            <th className="px-3 py-2">단원</th>
            <th className="px-3 py-2">평가 과제</th>
            <th className="px-3 py-2 text-right">참여 학생</th>
            <th className="px-3 py-2">상태</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((r) => {
            const end = r.closed_at ?? r.closes_at;
            const early = !!r.closed_at;
            return (
              <tr key={r.id} className={r.is_open ? "bg-sky-50/60" : ""}>
                <td className="whitespace-nowrap px-3 py-2">{fmt.format(new Date(r.opened_at))}</td>
                <td className="whitespace-nowrap px-3 py-2">
                  {r.is_open ? (
                    <span className="text-slate-400">{fmtTime.format(new Date(r.closes_at))} 예정</span>
                  ) : (
                    <>
                      {fmtTime.format(new Date(end))}
                      {early && <span className="ml-1 text-xs text-slate-400">(직접 종료)</span>}
                    </>
                  )}
                </td>
                <td className="px-3 py-2 font-semibold">{r.classes?.code ?? "?"}</td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold text-white ${
                      r.kind === "assessment" ? "bg-violet-600" : "bg-sky-600"
                    }`}
                  >
                    {r.kind === "assessment" ? "평가" : "연습"}
                  </span>
                </td>
                <td className="px-3 py-2">{r.units?.title ?? "-"}</td>
                <td className="px-3 py-2">{r.assessment_tasks?.title ?? "-"}</td>
                <td className="px-3 py-2 text-right tabular-nums">{r.session_participants?.[0]?.count ?? 0}명</td>
                <td className="px-3 py-2">
                  {r.is_open ? (
                    <span className="font-semibold text-sky-700">진행 중</span>
                  ) : (
                    <span className="text-slate-400">종료</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
