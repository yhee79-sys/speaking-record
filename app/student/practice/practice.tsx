"use client";

import { useState } from "react";
import type { EndReason } from "../student-shell";
import type { PracticeDialogue } from "./types";
import { AnswerMode } from "./answer-mode";

type View = { name: "map" } | { name: "answer"; index: number } | { name: "finish" };

// 단원 지도(대화 세트별 도장 칸) → 모드 선택 → 대화 연습 → 마무리
export function Practice({
  unitTitle,
  dialogues,
  initialPassed,
  onEnded,
}: {
  unitTitle: string;
  dialogues: PracticeDialogue[];
  initialPassed: string[];
  onEnded: (reason: EndReason) => void;
}) {
  const [view, setView] = useState<View>({ name: "map" });
  const [passed, setPassed] = useState<Set<string>>(() => new Set(initialPassed));

  const firstUnpassed = Math.max(0, dialogues.findIndex((d) => !passed.has(d.id)));

  if (dialogues.length === 0) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <div className="text-6xl">📭</div>
        <p className="mt-4 text-xl text-slate-600">아직 대화가 준비되지 않았어요. 선생님께 알려 주세요.</p>
      </main>
    );
  }

  if (view.name === "answer") {
    return (
      <AnswerMode
        key={view.index}
        dialogue={dialogues[view.index]}
        index={view.index}
        total={dialogues.length}
        onPassed={(id) => setPassed((prev) => new Set(prev).add(id))}
        onNext={() =>
          setView(view.index + 1 < dialogues.length ? { name: "answer", index: view.index + 1 } : { name: "finish" })
        }
        onMap={() => setView({ name: "map" })}
        onEnded={onEnded}
      />
    );
  }

  const stamps = (
    <ul className="grid w-full max-w-3xl grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
      {dialogues.map((d, i) => {
        const done = passed.has(d.id);
        return (
          <li key={d.id}>
            <button
              onClick={() => setView({ name: "answer", index: i })}
              className={`relative flex h-32 w-full flex-col items-center justify-center rounded-3xl border-2 bg-white shadow-sm active:scale-95 ${
                done ? "border-emerald-300" : "border-dashed border-sky-200"
              }`}
            >
              <span className="text-5xl">{d.icon}</span>
              <span className="mt-2 text-base font-bold text-slate-500">{i + 1}번 대화</span>
              {done && (
                <span className="absolute -right-2 -top-2 flex h-12 w-12 rotate-12 items-center justify-center rounded-full bg-amber-300 text-2xl shadow">
                  ⭐
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );

  if (view.name === "finish") {
    return (
      <main className="flex flex-1 flex-col items-center gap-6 p-6 text-center">
        <div className="mt-4 text-7xl">🎉</div>
        <h2 className="text-3xl font-extrabold text-slate-800">Great job today!</h2>
        <p className="text-xl text-slate-600">
          도장 {passed.size}개를 모았어요. 끝까지 해낸 것이 정말 멋져요!
        </p>
        {stamps}
        <button
          onClick={() => setView({ name: "map" })}
          className="h-16 rounded-full bg-sky-500 px-10 text-xl font-bold text-white shadow active:scale-95"
        >
          단원 지도로 가기
        </button>
      </main>
    );
  }

  return (
    <main className="flex flex-1 flex-col items-center gap-6 p-6">
      <div className="text-center">
        <p className="text-lg font-semibold text-sky-600">오늘의 단원</p>
        <h1 className="mt-1 text-3xl font-extrabold text-slate-800">{unitTitle}</h1>
        <p className="mt-2 text-lg text-slate-500">
          도장 {passed.size} / {dialogues.length}
        </p>
      </div>

      <div className="grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          onClick={() => setView({ name: "answer", index: firstUnpassed })}
          className="flex h-28 items-center justify-center gap-4 rounded-3xl bg-sky-500 px-6 text-white shadow-md active:scale-95"
        >
          <span className="text-5xl">🗣️</span>
          <span className="text-left">
            <span className="block text-2xl font-extrabold">대답하기</span>
            <span className="block text-base opacity-90">질문을 듣고 영어로 대답해요</span>
          </span>
        </button>
        <div className="flex h-28 items-center justify-center gap-4 rounded-3xl bg-slate-200 px-6 text-slate-500">
          <span className="text-5xl opacity-60">🙋</span>
          <span className="text-left">
            <span className="block text-2xl font-extrabold">질문하기</span>
            <span className="block text-base">곧 열려요</span>
          </span>
        </div>
      </div>

      <p className="text-lg text-slate-500">대화 카드를 눌러 원하는 대화부터 할 수도 있어요.</p>
      {stamps}
    </main>
  );
}
