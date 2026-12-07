"use client";

import { useEffect, useRef, useState } from "react";
import { StressedText } from "@/components/stressed-text";
import { RATE_NORMAL, RATE_SLOW, speak, stopSpeaking } from "@/lib/speech/tts";
import { listen, sttSupport, type SttHandle, type SttSupport } from "@/lib/speech/stt";
import type { EndReason } from "../student-shell";
import type { AnswerWord, PracticeDialogue, TurnResult } from "./types";

// 모드 1 "대답하기": 앱이 질문을 읽어 줌 → 학생이 🎤로 대답 → 서버가 판정·기록 → 통과면 도장
// (8단계에서 카운트다운·파동·노래방 하이라이트·자동 힌트·넘어가기를 더한다)

type Bubble =
  | { id: number; who: "app"; text: string; ko?: string; stressed?: string[] }
  | { id: number; who: "student"; text: string; pending: boolean; result?: TurnResult };

type Phase = "idle" | "listening" | "checking" | "passed";

const PRAISE = ["Great job!", "Excellent!", "Wonderful!", "You did it!"];
const RETRY = ["Almost!", "Nice try! One more time?", "Good try! Let's try again."];
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

export function AnswerMode({
  dialogue,
  index,
  total,
  onPassed,
  onNext,
  onMap,
  onEnded,
}: {
  dialogue: PracticeDialogue;
  index: number;
  total: number;
  onPassed: (id: string) => void;
  onNext: () => void;
  onMap: () => void;
  onEnded: (reason: EndReason) => void;
}) {
  const [bubbles, setBubbles] = useState<Bubble[]>(() => [
    { id: 0, who: "app", text: dialogue.questionEn, ko: dialogue.questionKo, stressed: dialogue.stressedWords },
  ]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [slow, setSlow] = useState(false);
  const [hintLevel, setHintLevel] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  // 학생이 버튼을 누른 뒤 브라우저에서만 그려지는 화면이라 처음부터 확인 가능
  const [support] = useState<SttSupport>(() => sttSupport());
  const [denied, setDenied] = useState(false);
  const nextId = useRef(1);
  const handle = useRef<SttHandle | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  // 처음 들어오면 질문을 읽어 준다(학생이 이미 버튼을 눌러 들어왔으므로 소리 재생 가능)
  useEffect(() => {
    speak(dialogue.questionEn, RATE_NORMAL);
    return () => {
      stopSpeaking();
      handle.current?.stop();
    };
  }, [dialogue.questionEn]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [bubbles, hintLevel, note]);

  const addApp = (text: string) =>
    setBubbles((b) => [...b, { id: nextId.current++, who: "app", text }]);

  function listenQuestion() {
    speak(dialogue.questionEn, slow ? RATE_SLOW : RATE_NORMAL);
  }

  async function mic() {
    if (phase === "listening") {
      handle.current?.stop();
      return;
    }
    if (phase !== "idle") return;
    setNote(null);
    stopSpeaking();

    const id = nextId.current++;
    setBubbles((b) => [...b, { id, who: "student", text: "", pending: true }]);
    setPhase("listening");

    const h = listen((interim) =>
      setBubbles((b) => b.map((x) => (x.id === id && x.who === "student" ? { ...x, text: interim } : x))),
    );
    handle.current = h;
    const outcome = await h.done;
    handle.current = null;

    if (outcome.kind !== "result") {
      setBubbles((b) => b.filter((x) => x.id !== id));
      setPhase("idle");
      if (outcome.kind === "denied") setDenied(true);
      else if (outcome.kind === "nospeech") setNote("잘 안 들렸어요. 🎤를 누르고 크게 말해 볼까요?");
      else setNote("마이크에 문제가 생겼어요. 🎤를 다시 눌러 주세요.");
      return;
    }

    setPhase("checking");
    setBubbles((b) =>
      b.map((x) => (x.id === id && x.who === "student" ? { ...x, text: outcome.candidates[0] } : x)),
    );

    let res: Response;
    try {
      res = await fetch("/api/student/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dialogueId: dialogue.id, candidates: outcome.candidates, hintLevel }),
      });
    } catch {
      setBubbles((b) => b.filter((x) => x.id !== id));
      setPhase("idle");
      setNote("인터넷 연결을 확인하고 다시 말해 볼까요?");
      return;
    }
    const json = await res.json().catch(() => ({}));

    if (res.status === 401) {
      onEnded(json.reason === "inactive" || json.reason === "nologin" ? json.reason : "closed");
      return;
    }
    if (!res.ok || !json.ok) {
      setBubbles((b) => b.filter((x) => x.id !== id));
      setPhase("idle");
      setNote(res.status === 429 ? "잠깐 쉬었다가 다시 해요." : "잠시 문제가 생겼어요. 다시 말해 볼까요?");
      return;
    }

    const result = json.result as TurnResult;
    setBubbles((b) =>
      b.map((x) => (x.id === id && x.who === "student" ? { ...x, text: result.transcript, pending: false, result } : x)),
    );
    const line = result.passed ? pick(PRAISE) : pick(RETRY);
    addApp(line);
    speak(line, RATE_NORMAL);
    if (result.passed) {
      onPassed(dialogue.id);
      setPhase("passed");
    } else {
      setPhase("idle");
    }
  }

  const last = index + 1 >= total;

  return (
    <main className="flex flex-1 flex-col">
      {/* 위: 진행 정보 */}
      <div className="flex items-center gap-3 px-4 pt-4">
        <button
          onClick={onMap}
          className="h-12 rounded-full bg-white px-5 text-base font-semibold text-slate-600 shadow-sm active:scale-95"
        >
          ← 단원 지도
        </button>
        <span className="text-lg font-bold text-slate-500">
          {dialogue.icon} {index + 1} / {total}
        </span>
        <label className="ml-auto flex h-12 cursor-pointer items-center gap-2 rounded-full bg-white px-4 text-base font-semibold text-slate-600 shadow-sm">
          <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} className="h-5 w-5 accent-sky-500" />
          🐢 천천히 듣기
        </label>
      </div>

      {/* 가운데: 말풍선 */}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 overflow-y-auto px-4 py-6">
        {bubbles.map((b) =>
          b.who === "app" ? (
            <div key={b.id} className="flex items-end gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-sky-100 text-3xl">🐻</span>
              <div className="max-w-[80%] rounded-3xl rounded-bl-md bg-sky-500 px-6 py-4 text-white shadow">
                <p className="text-[26px] font-semibold leading-snug">
                  {b.stressed ? <StressedText text={b.text} stressed={b.stressed} /> : b.text}
                </p>
                {b.ko && <p className="mt-1 text-base text-sky-100">{b.ko}</p>}
              </div>
            </div>
          ) : (
            <div key={b.id} className="flex flex-col items-end gap-2">
              <div className="max-w-[80%] rounded-3xl rounded-br-md bg-emerald-500 px-6 py-4 text-white shadow">
                <p className="text-[26px] font-semibold leading-snug">
                  {b.text || (b.pending ? "듣고 있어요…" : "")}
                </p>
              </div>
              {b.result && (
                <span className="text-lg font-bold text-slate-600">
                  {b.result.passed ? "통과! 도장을 받았어요 ⭐" : "다시 해볼까요? 🎤를 눌러요"}
                </span>
              )}
              {b.result?.isNovel && (
                <span className="animate-pulse rounded-full bg-amber-300 px-4 py-1 text-lg font-extrabold text-amber-900 shadow">
                  ✨ New! 새로운 표현
                </span>
              )}
              {b.result && !b.result.passed && <AnswerGuide words={b.result.answerWords} />}
            </div>
          ),
        )}

        {hintLevel > 0 && <HintCard level={hintLevel} dialogue={dialogue} slow={slow} />}

        {note && (
          <p className="self-center rounded-2xl bg-amber-50 px-5 py-3 text-lg font-semibold text-amber-800">{note}</p>
        )}
        <div ref={bottom} />
      </div>

      {/* 아래: 버튼 3개(🔊 🎤 💡) + 통과하면 다음으로 */}
      <div className="sticky bottom-0 bg-white/90 px-4 pb-6 pt-4 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] backdrop-blur">
        {phase === "passed" && (
          <button
            onClick={onNext}
            className="mx-auto mb-4 flex h-16 w-full max-w-md items-center justify-center rounded-full bg-emerald-500 text-2xl font-extrabold text-white shadow-md active:scale-95"
          >
            {last ? "마치기 🎉" : "다음 대화 ▶"}
          </button>
        )}

        {support !== "ok" ? (
          <UnsupportedNotice samsung={support === "samsung"} />
        ) : (
          <div className="mx-auto flex max-w-md items-center justify-center gap-8">
            <RoundButton label="듣기" onClick={listenQuestion} className="bg-sky-100 text-sky-700">
              🔊
            </RoundButton>
            <button
              onClick={mic}
              disabled={phase === "checking" || phase === "passed"}
              aria-label={phase === "listening" ? "그만 말하기" : "말하기"}
              className={`flex h-28 w-28 items-center justify-center rounded-full text-5xl text-white shadow-lg transition active:scale-95 disabled:opacity-40 ${
                phase === "listening" ? "animate-pulse bg-emerald-500 ring-8 ring-emerald-200" : "bg-sky-500"
              }`}
            >
              {phase === "checking" ? "⏳" : phase === "listening" ? "⏹️" : "🎤"}
            </button>
            <RoundButton
              label="힌트"
              onClick={() => setHintLevel((h) => Math.min(4, h + 1))}
              disabled={hintLevel >= 4 || phase === "passed"}
              className="bg-amber-100 text-amber-700"
            >
              💡
            </RoundButton>
          </div>
        )}
        <p className="mt-2 text-center text-base text-slate-500">
          {phase === "listening" ? "말이 끝나면 저절로 멈춰요" : phase === "checking" ? "확인하고 있어요…" : "🎤를 누르고 영어로 대답해요"}
        </p>
      </div>

      {denied && <MicDeniedDialog onClose={() => setDenied(false)} />}
    </main>
  );
}

function RoundButton({
  children,
  label,
  onClick,
  disabled,
  className,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  className: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex h-20 w-20 flex-col items-center justify-center rounded-full text-3xl shadow active:scale-95 disabled:opacity-40 ${className}`}
    >
      {children}
      <span className="text-sm font-bold">{label}</span>
    </button>
  );
}

// 불통과일 때: 예시 대답에서 맞게 말한 단어는 초록, 놓친 단어는 점선 빈칸(빨강 사용 안 함)
function AnswerGuide({ words }: { words: AnswerWord[] }) {
  return (
    <div className="max-w-[80%] rounded-2xl bg-white px-5 py-3 text-[22px] leading-loose shadow-sm ring-1 ring-slate-200">
      {words.map((w, i) => (
        <span key={i}>
          {w.matched ? (
            <span className="font-semibold text-emerald-600">{w.text}</span>
          ) : (
            <span className="inline-block min-w-12 rounded-md border-2 border-dashed border-slate-300 px-1 text-transparent select-none">
              {w.text}
            </span>
          )}{" "}
        </span>
      ))}
    </div>
  );
}

// 힌트 4단계(💡를 누를 때마다 한 단계씩): 그림 → 첫 단어 → 문장 틀 → 전체 문장 + 듣기
function HintCard({ level, dialogue, slow }: { level: number; dialogue: PracticeDialogue; slow: boolean }) {
  const words = dialogue.modelAnswer.split(/\s+/).filter(Boolean);
  const firstWords = words.length > 1 ? `${words[0]} ${words[1][0]}...` : `${words[0] ?? ""}...`;
  const full = dialogue.chunkedAnswer || dialogue.modelAnswer;

  return (
    <div className="self-center rounded-3xl bg-amber-50 px-6 py-4 text-center ring-2 ring-amber-200">
      <p className="text-base font-bold text-amber-700">💡 힌트 {level}단계</p>
      {level === 1 && <div className="mt-2 text-8xl">{dialogue.icon}</div>}
      {level === 2 && <p className="mt-2 text-[26px] font-semibold text-slate-800">{firstWords}</p>}
      {level === 3 && (
        <p className="mt-2 text-[26px] font-semibold text-slate-800">
          {(dialogue.answerFrame || firstWords).split("____").map((part, i, arr) => (
            <span key={i}>
              {part}
              {i < arr.length - 1 && (
                <span className="mx-1 inline-block w-24 border-b-4 border-dashed border-amber-400 align-middle" />
              )}
            </span>
          ))}
        </p>
      )}
      {level === 4 && (
        <div className="mt-2 flex flex-col items-center gap-3">
          <p className="text-[26px] font-semibold text-slate-800">
            <StressedText text={full} stressed={dialogue.stressedWords} />
          </p>
          <button
            onClick={() => speak(dialogue.modelAnswer, slow ? RATE_SLOW : RATE_NORMAL)}
            className="h-12 rounded-full bg-amber-400 px-6 text-lg font-bold text-white active:scale-95"
          >
            🔊 들어 보기
          </button>
        </div>
      )}
    </div>
  );
}

function UnsupportedNotice({ samsung }: { samsung: boolean }) {
  return (
    <div className="mx-auto max-w-md rounded-2xl bg-amber-50 p-5 text-center text-lg text-amber-900">
      <p className="text-2xl">🌐</p>
      <p className="mt-1 font-bold">Chrome에서 열어 주세요</p>
      <p className="mt-1">
        {samsung ? "삼성 인터넷에서는 영어 말하기를 들을 수 없어요." : "이 브라우저는 말하기 듣기를 지원하지 않아요."} 크롬(Chrome) 앱으로
        다시 들어와 주세요.
      </p>
    </div>
  );
}

function MicDeniedDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-sky-900/40 p-6">
      <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-xl">
        <div className="text-6xl">🎙️</div>
        <h2 className="mt-3 text-2xl font-extrabold text-slate-900">마이크를 허용해 주세요</h2>
        <ol className="mt-4 space-y-2 text-left text-lg text-slate-700">
          <li>1. 주소창 왼쪽의 🔒(또는 ⓘ) 표시를 눌러요.</li>
          <li>2. <b>권한</b> → <b>마이크</b>를 <b>허용</b>으로 바꿔요.</li>
          <li>3. 화면을 새로고침한 뒤 다시 로그인해요.</li>
        </ol>
        <button onClick={onClose} className="mt-6 h-14 w-full rounded-2xl bg-sky-500 text-xl font-bold text-white active:scale-95">
          알겠어요
        </button>
      </div>
    </div>
  );
}
