"use client";

import { useState, useTransition } from "react";
import type { UnitRow } from "@/lib/types";
import type { DialogueRow } from "@/lib/dialogues/format";
import {
  createUnit,
  deleteDialogue,
  deleteUnit,
  renameUnit,
  reorderDialogues,
  reorderUnits,
  type Result,
} from "./actions";
import { DialogueEditor } from "./dialogue-editor";
import { PasteImport } from "./paste-import";

type Panel = { kind: "edit"; dialogue: DialogueRow | null } | { kind: "paste" } | null;

function move<T>(arr: T[], index: number, delta: number): T[] {
  const j = index + delta;
  if (j < 0 || j >= arr.length) return arr;
  const copy = [...arr];
  [copy[index], copy[j]] = [copy[j], copy[index]];
  return copy;
}

export function DialoguesManager({ units, dialogues }: { units: UnitRow[]; dialogues: DialogueRow[] }) {
  const [grade, setGrade] = useState<5 | 6>(5);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [newTitle, setNewTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const gradeUnits = units.filter((u) => u.grade === grade);
  const unit = gradeUnits.find((u) => u.id === unitId) ?? gradeUnits[0] ?? null;
  const unitDialogues = unit ? dialogues.filter((d) => d.unit_id === unit.id) : [];

  function run(action: () => Promise<Result>, after?: (r: Result) => void) {
    setError(null);
    startTransition(async () => {
      const r = await action();
      if (!r.ok) setError(r.error);
      after?.(r);
    });
  }

  function addUnit(e: React.FormEvent) {
    e.preventDefault();
    run(
      () => createUnit(grade, newTitle),
      (r) => {
        if (r.ok) {
          setNewTitle("");
          if (r.id) setUnitId(r.id);
        }
      },
    );
  }

  function rename(u: UnitRow) {
    const t = prompt("단원 이름", u.title);
    if (t && t.trim() && t !== u.title) run(() => renameUnit(u.id, t));
  }

  function removeUnit(u: UnitRow) {
    const n = dialogues.filter((d) => d.unit_id === u.id).length;
    if (!confirm(`"${u.title}" 단원을 지울까요?\n대화 세트 ${n}개도 함께 지워집니다.\n(이 단원으로 수업한 기록이 있으면 지워지지 않아요)`)) return;
    run(() => deleteUnit(u.id), (r) => r.ok && setUnitId(null));
  }

  function removeDialogue(d: DialogueRow) {
    if (!confirm(`"${d.question_en}" 대화 세트를 지울까요?\n학생 대화 기록은 남지만 이 세트와의 연결은 끊어집니다.`)) return;
    run(() => deleteDialogue(d.id));
  }

  return (
    <div className="mt-6">
      {/* 학년 탭 */}
      <div className="flex gap-2">
        {([5, 6] as const).map((g) => (
          <button
            key={g}
            onClick={() => {
              setGrade(g);
              setUnitId(null);
              setPanel(null);
            }}
            className={`rounded-lg px-5 py-2 font-semibold ${grade === g ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"}`}
          >
            {g}학년
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {error}
        </p>
      )}

      <div className="mt-4 grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* 단원 목록 */}
        <aside className="rounded-2xl bg-white p-4 ring-1 ring-slate-200">
          <h2 className="font-bold">단원</h2>
          <ul className="mt-3 space-y-1">
            {gradeUnits.map((u, i) => (
              <li key={u.id}>
                <div
                  className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 ${u.id === unit?.id ? "bg-sky-100" : "hover:bg-slate-50"}`}
                >
                  <button onClick={() => { setUnitId(u.id); setPanel(null); }} className="flex-1 text-left text-sm">
                    <span className="font-medium">{u.title}</span>
                    <span className="ml-1 text-xs text-slate-400">
                      ({dialogues.filter((d) => d.unit_id === u.id).length})
                    </span>
                  </button>
                  <IconBtn title="위로" disabled={pending || i === 0} onClick={() => run(() => reorderUnits(move(gradeUnits, i, -1).map((x) => x.id)))}>↑</IconBtn>
                  <IconBtn title="아래로" disabled={pending || i === gradeUnits.length - 1} onClick={() => run(() => reorderUnits(move(gradeUnits, i, 1).map((x) => x.id)))}>↓</IconBtn>
                  <IconBtn title="이름 바꾸기" disabled={pending} onClick={() => rename(u)}>✎</IconBtn>
                  <IconBtn title="삭제" disabled={pending} onClick={() => removeUnit(u)}>🗑</IconBtn>
                </div>
              </li>
            ))}
            {!gradeUnits.length && <li className="text-sm text-slate-400">아직 단원이 없어요.</li>}
          </ul>
          <form onSubmit={addUnit} className="mt-4 flex gap-2">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="새 단원 이름"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <button
              type="submit"
              disabled={pending || !newTitle.trim()}
              className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              추가
            </button>
          </form>
        </aside>

        {/* 대화 세트 목록 */}
        <section className="min-w-0">
          {unit ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="mr-auto text-lg font-bold">{unit.title}</h2>
                <button
                  onClick={() => setPanel({ kind: "paste" })}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
                >
                  📋 엑셀 붙여넣기
                </button>
                <button
                  onClick={() => setPanel({ kind: "edit", dialogue: null })}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
                >
                  + 새 대화 세트
                </button>
              </div>

              <ol className="mt-4 space-y-2">
                {unitDialogues.map((d, i) => (
                  <li key={d.id} className="flex items-start gap-3 rounded-xl bg-white p-4 ring-1 ring-slate-200">
                    <div className="text-3xl">{d.icon}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-400">{i + 1}</span>
                        <span className="font-semibold">{d.question_en}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-bold ${d.judge_mode === "strict" ? "bg-rose-100 text-rose-700" : "bg-emerald-100 text-emerald-700"}`}
                        >
                          {d.judge_mode === "strict" ? "엄격" : "유연"}
                        </span>
                      </div>
                      <div className="text-sm text-slate-500">{d.question_ko}</div>
                      <div className="mt-1 truncate text-sm text-slate-700">
                        💬 {d.model_answers.join(" · ")}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <IconBtn title="위로" disabled={pending || i === 0} onClick={() => run(() => reorderDialogues(move(unitDialogues, i, -1).map((x) => x.id)))}>↑</IconBtn>
                      <IconBtn title="아래로" disabled={pending || i === unitDialogues.length - 1} onClick={() => run(() => reorderDialogues(move(unitDialogues, i, 1).map((x) => x.id)))}>↓</IconBtn>
                      <button
                        onClick={() => setPanel({ kind: "edit", dialogue: d })}
                        className="rounded-lg px-3 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-50"
                      >
                        편집
                      </button>
                      <IconBtn title="삭제" disabled={pending} onClick={() => removeDialogue(d)}>🗑</IconBtn>
                    </div>
                  </li>
                ))}
                {!unitDialogues.length && (
                  <li className="rounded-xl bg-white p-8 text-center text-slate-400 ring-1 ring-slate-200">
                    아직 대화 세트가 없어요. <b>+ 새 대화 세트</b> 또는 <b>📋 엑셀 붙여넣기</b>로 추가하세요.
                  </li>
                )}
              </ol>
            </>
          ) : (
            <p className="rounded-xl bg-white p-8 text-center text-slate-400 ring-1 ring-slate-200">
              왼쪽에서 단원을 추가하세요.
            </p>
          )}
        </section>
      </div>

      {panel?.kind === "edit" && unit && (
        <DialogueEditor
          key={panel.dialogue?.id ?? "new"}
          unitId={unit.id}
          unitTitle={unit.title}
          dialogue={panel.dialogue}
          onClose={() => setPanel(null)}
        />
      )}
      {panel?.kind === "paste" && unit && (
        <PasteImport unitId={unit.id} unitTitle={unit.title} onClose={() => setPanel(null)} />
      )}
    </div>
  );
}

function IconBtn({
  children,
  title,
  onClick,
  disabled,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="h-7 w-7 shrink-0 rounded-md text-sm text-slate-500 hover:bg-slate-200 disabled:opacity-30"
    >
      {children}
    </button>
  );
}
