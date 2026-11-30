"use client";

import { useMemo, useState, useTransition } from "react";
import { PASTE_COLUMNS, exampleTsv, parsePastedDialogues } from "@/lib/dialogues/format";
import { bulkCreateDialogues } from "./actions";

// 엑셀에서 표를 복사(Ctrl+C) → 여기에 붙여넣기(Ctrl+V) → 미리보기 확인 → 등록
export function PasteImport({ unitId, unitTitle, onClose }: { unitId: string; unitTitle: string; onClose: () => void }) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const results = useMemo(() => (text.trim() ? parsePastedDialogues(text) : []), [text]);
  const good = results.filter((r) => r.ok);
  const bad = results.filter((r) => !r.ok);

  async function copyTemplate() {
    await navigator.clipboard.writeText(exampleTsv());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function submit() {
    if (!good.length || bad.length) return;
    setError(null);
    startTransition(async () => {
      const r = await bulkCreateDialogues(unitId, good.map((g) => g.value!));
      if (r.ok) setDone(r.count ?? good.length);
      else setError(r.error);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:p-8">
      <div className="w-full max-w-5xl rounded-2xl bg-white shadow-xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg font-bold">엑셀 붙여넣기 일괄 등록</h2>
          <span className="truncate text-sm text-slate-500">{unitTitle}</span>
          <button onClick={onClose} className="ml-auto rounded-lg px-3 py-1.5 text-slate-500 hover:bg-slate-100">
            닫기
          </button>
        </div>

        {done !== null ? (
          <div className="p-10 text-center">
            <div className="text-5xl">✅</div>
            <p className="mt-3 text-lg font-semibold">대화 세트 {done}개를 등록했어요.</p>
            <button onClick={onClose} className="mt-6 rounded-lg bg-sky-600 px-6 py-2 font-semibold text-white">
              확인
            </button>
          </div>
        ) : (
          <div className="space-y-4 p-6">
            {/* 열 순서 안내 */}
            <div className="rounded-xl bg-slate-50 p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <b>엑셀 열 순서 (12열)</b>
                <button onClick={copyTemplate} className="rounded-lg bg-white px-3 py-1 text-xs font-semibold ring-1 ring-slate-300 hover:bg-slate-100">
                  {copied ? "✓ 복사됨 — 엑셀 A1 칸에 붙여넣으세요" : "📄 양식 복사 (머리글 + 예시 1줄)"}
                </button>
              </div>
              <ol className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5 text-slate-700 sm:grid-cols-4">
                {PASTE_COLUMNS.map((c, i) => (
                  <li key={c}>
                    <span className="text-slate-400">{String.fromCharCode(65 + i)}.</span> {c}
                  </li>
                ))}
              </ol>
              <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-500">
                <li>한 칸에 여러 개(다른 표현, 예시 대답, 앱의 대답)는 <code className="rounded bg-white px-1">|</code> 로 구분해요.</li>
                <li>필수 단어: 묶음은 <code className="rounded bg-white px-1">/</code>, 묶음 안 단어는 쉼표. 예) <code className="rounded bg-white px-1">I / played, visited, went</code></li>
                <li>판정 방식: 엄격 또는 유연 (비우면 유연). 첫 줄이 머리글(질문…)이면 자동으로 건너뛰어요.</li>
              </ul>
            </div>

            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setError(null);
              }}
              rows={6}
              autoFocus
              placeholder="엑셀에서 표를 선택해 복사(Ctrl+C)한 뒤 여기에 붙여넣기(Ctrl+V) 하세요."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200"
            />

            {/* 미리보기 */}
            {results.length > 0 && (
              <div>
                <div className="text-sm">
                  미리보기: 정상 <b className="text-emerald-700">{good.length}</b>개
                  {bad.length > 0 && (
                    <>
                      , 오류 <b className="text-amber-700">{bad.length}</b>개 — 엑셀에서 고친 뒤 다시 붙여넣으세요.
                    </>
                  )}
                </div>
                <div className="mt-2 max-h-80 overflow-auto rounded-lg ring-1 ring-slate-200">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-100 text-left text-slate-600">
                      <tr>
                        <th className="px-2 py-1.5">줄</th>
                        <th className="px-2 py-1.5"></th>
                        <th className="px-2 py-1.5">질문</th>
                        <th className="px-2 py-1.5">예시 대답</th>
                        <th className="px-2 py-1.5">필수 단어</th>
                        <th className="px-2 py-1.5">판정</th>
                        <th className="px-2 py-1.5">상태</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {results.map((r) => (
                        <tr key={r.line} className={r.ok ? "" : "bg-amber-50"}>
                          <td className="px-2 py-1.5 text-slate-400">{r.line}</td>
                          <td className="px-2 py-1.5 text-lg">{r.value?.icon}</td>
                          <td className="px-2 py-1.5">{r.value?.question_en}</td>
                          <td className="px-2 py-1.5">{r.value?.model_answers.join(" | ")}</td>
                          <td className="px-2 py-1.5 font-mono">
                            {r.value?.required_words.groups.map((g) => g.join(",")).join(" / ")}
                          </td>
                          <td className="px-2 py-1.5">{r.value ? (r.value.judge_mode === "strict" ? "엄격" : "유연") : ""}</td>
                          <td className="px-2 py-1.5">
                            {r.ok ? <span className="text-emerald-700">✓</span> : <span className="text-amber-800">{r.errors.join(" ")}</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {error && <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{error}</p>}

            <div className="flex justify-end gap-2">
              <button onClick={onClose} className="rounded-lg px-4 py-2 font-medium text-slate-600 hover:bg-slate-100">
                취소
              </button>
              <button
                onClick={submit}
                disabled={pending || !good.length || bad.length > 0}
                className="rounded-lg bg-sky-600 px-6 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {pending ? "등록 중…" : `${good.length}개 등록`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
