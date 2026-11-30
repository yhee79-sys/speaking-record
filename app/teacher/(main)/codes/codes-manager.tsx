"use client";

import { useMemo, useState, useTransition } from "react";
import type { ClassRow, CodeCard, StudentRow } from "@/lib/types";
import { issueClassCodes, issueStudentCode, type IssueResult } from "./actions";
import { CodeCardSheet } from "./code-card-sheet";

const NUMBERS = Array.from({ length: 30 }, (_, i) => i + 1);

export function CodesManager({ classes, students }: { classes: ClassRow[]; students: StudentRow[] }) {
  const [classId, setClassId] = useState<string | null>(null);
  const [count, setCount] = useState(25);
  const [cards, setCards] = useState<CodeCard[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const byClass = useMemo(() => {
    const m = new Map<string, Set<number>>();
    for (const s of students) {
      if (!m.has(s.class_id)) m.set(s.class_id, new Set());
      m.get(s.class_id)!.add(s.student_no);
    }
    return m;
  }, [students]);

  const selected = classes.find((c) => c.id === classId) ?? null;
  const issuedNos = selected ? (byClass.get(selected.id) ?? new Set<number>()) : new Set<number>();

  function selectClass(c: ClassRow) {
    if (cards.length && !confirm("발급한 코드 카드를 아직 인쇄하지 않았다면 지금 인쇄하세요.\n다른 반으로 바꾸면 이 코드는 다시 볼 수 없습니다. 바꿀까요?")) {
      return;
    }
    setClassId(c.id);
    setCards([]);
    setError(null);
    const existing = byClass.get(c.id);
    setCount(existing?.size ? Math.max(...existing) : 25);
  }

  function handleResult(r: IssueResult) {
    if (r.ok) {
      setCards(r.cards);
      setError(null);
    } else {
      setError(r.error);
    }
  }

  function issueAll() {
    if (!selected) return;
    const existing = issuedNos.size;
    const msg =
      existing > 0
        ? `${selected.code}반 1~${count}번의 코드를 새로 발급합니다.\n이미 나눠 준 코드(${existing}명)는 더 이상 쓸 수 없게 됩니다. 계속할까요?`
        : `${selected.code}반 1~${count}번 코드를 발급할까요?`;
    if (!confirm(msg)) return;
    startTransition(async () => handleResult(await issueClassCodes(selected.id, count)));
  }

  function issueOne(no: number) {
    if (!selected) return;
    const msg = issuedNos.has(no)
      ? `${selected.code}반 ${no}번 코드를 재발급할까요?\n기존 코드는 더 이상 쓸 수 없게 됩니다.`
      : `${selected.code}반 ${no}번 코드를 새로 발급할까요?`;
    if (!confirm(msg)) return;
    startTransition(async () => handleResult(await issueStudentCode(selected.id, no)));
  }

  return (
    <div className="mt-6 space-y-6">
      {/* 반 선택 */}
      <section className="space-y-3 print:hidden">
        {([5, 6] as const).map((grade) => (
          <div key={grade} className="flex flex-wrap items-center gap-2">
            <span className="w-14 text-sm font-semibold text-slate-500">{grade}학년</span>
            {classes
              .filter((c) => c.grade === grade)
              .map((c) => {
                const n = byClass.get(c.id)?.size ?? 0;
                const active = c.id === classId;
                return (
                  <button
                    key={c.id}
                    onClick={() => selectClass(c)}
                    className={`min-w-28 rounded-xl border-2 px-4 py-2 text-left transition ${
                      active
                        ? "border-sky-500 bg-sky-50"
                        : "border-slate-200 bg-white hover:border-sky-300"
                    }`}
                  >
                    <div className="font-bold">{c.code}반</div>
                    <div className="text-xs text-slate-500">{n ? `${n}명 발급됨` : "미발급"}</div>
                  </button>
                );
              })}
          </div>
        ))}
      </section>

      {selected && (
        <section className="grid gap-6 rounded-2xl bg-white p-6 ring-1 ring-slate-200 md:grid-cols-2 print:hidden">
          {/* 일괄 발급 */}
          <div>
            <h2 className="font-bold">{selected.code}반 일괄 발급</h2>
            <div className="mt-3 flex items-center gap-2">
              <label className="text-sm text-slate-600" htmlFor="count">
                인원 수
              </label>
              <input
                id="count"
                type="number"
                min={1}
                max={30}
                value={count}
                onChange={(e) => setCount(Math.max(1, Math.min(30, Number(e.target.value) || 1)))}
                className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-center"
              />
              <span className="text-sm text-slate-600">명 (1~{count}번)</span>
              <button
                onClick={issueAll}
                disabled={pending}
                className="ml-auto rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
              >
                {pending ? "발급 중…" : "코드 일괄 발급"}
              </button>
            </div>
            {[...issuedNos].some((n) => n > count) && (
              <p className="mt-2 text-xs text-slate-500">
                {count + 1}번 이후에 이미 발급된 학생은 그대로 남습니다(기록 보호).
              </p>
            )}
          </div>

          {/* 번호별 재발급 */}
          <div>
            <h2 className="font-bold">번호별 (재)발급</h2>
            <p className="text-xs text-slate-500">
              번호를 누르면 그 학생 코드만 새로 만듭니다. 진한 칸 = 발급됨
            </p>
            <div className="mt-3 grid grid-cols-10 gap-1">
              {NUMBERS.map((no) => {
                const has = issuedNos.has(no);
                return (
                  <button
                    key={no}
                    onClick={() => issueOne(no)}
                    disabled={pending}
                    title={has ? `${no}번 재발급` : `${no}번 새로 발급`}
                    className={`h-9 rounded-md text-sm font-semibold disabled:opacity-60 ${
                      has
                        ? "bg-sky-100 text-sky-800 hover:bg-sky-200"
                        : "border border-dashed border-slate-300 text-slate-400 hover:border-sky-400 hover:text-sky-600"
                    }`}
                  >
                    {no}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-amber-50 p-4 text-amber-800 print:hidden">
          {error}
        </p>
      )}

      {cards.length > 0 && (
        <section>
          <div className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200 print:hidden">
            <p className="flex-1 text-sm text-amber-900">
              <b>지금 인쇄하세요.</b> 이 화면을 벗어나면 코드를 다시 볼 수 없습니다(다시 보려면 재발급).
            </p>
            <button
              onClick={() => window.print()}
              className="rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-700"
            >
              🖨️ 인쇄하기 ({cards.length}장)
            </button>
          </div>
          <div className="mt-4 overflow-x-auto rounded-xl bg-slate-200 p-4 print:bg-transparent print:p-0">
            <CodeCardSheet cards={cards} />
          </div>
        </section>
      )}
    </div>
  );
}
