"use client";

import { useEffect, useRef, useState } from "react";
import { SpokenText } from "@/components/spoken-text";
import { RATE_NORMAL, RATE_SLOW, speak, stopSpeaking } from "@/lib/speech/tts";
import { listen, sttSupport, type SttHandle, type SttSupport } from "@/lib/speech/stt";
import { disableMeter, startMeter } from "@/lib/speech/meter";
import type { EndReason } from "../student-shell";
import type { AnswerWord, PracticeDialogue, TurnResult } from "./types";
import { Stamp } from "./stamp";

// 모드 1 "대답하기"
// 앱이 질문을 읽어 줌(노래방 하이라이트) → 🎤 → 3초 카운트다운 → 말하기(파동, 실시간 글자)
// → 서버 판정·기록 → 통과: 도장 / 불통과: 놓친 단어 점선 빈칸, 3번 연속 실패하면 자동 힌트,
// 힌트 4단계 후에도 3번 실패하면 "넘어갈까요?"

type Bubble =
  | { id: number; who: "app"; text: string; ko?: string; stressed?: string[] }
  | { id: number; who: "student"; text: string; pending: boolean; result?: TurnResult };

type Phase = "idle" | "countdown" | "listening" | "checking" | "passed";

const PRAISE = ["Great job!", "Excellent!", "Wonderful!", "You did it!"];
const RETRY = ["Almost!", "Nice try! One more time?", "Good try! Let's try again."];
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

const FAILS_FOR_HELP = 3; // 3번 연속 불통과 → 힌트 한 단계 자동 / 힌트 4단계면 넘어가기 제안
const QUIET_LEVEL = 0.08; // 이보다 작은 소리가
const QUIET_MS = 1500; // 이만큼 이어지면 "조금 더 크게!"
const HINT_KEY = "hint";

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
  const [count, setCount] = useState<string>("");
  const [nextSlow, setNextSlow] = useState(false); // 🔊를 누를 때마다 보통 ↔ 천천히
  const [hintLevel, setHintLevel] = useState(0);
  const [failStreak, setFailStreak] = useState(0);
  const [askSkip, setAskSkip] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [metered, setMetered] = useState(false);
  const [stamped, setStamped] = useState(false);
  // 학생이 버튼을 누른 뒤 브라우저에서만 그려지는 화면이라 처음부터 확인 가능
  const [support] = useState<SttSupport>(() => sttSupport());
  const [denied, setDenied] = useState(false);
  const [highlight, setHighlight] = useState<{ key: string; i: number } | null>(null);

  const nextId = useRef(1);
  const handle = useRef<SttHandle | null>(null);
  const countTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stopMeter = useRef<(() => void) | null>(null);
  const waveRef = useRef<HTMLDivElement>(null);
  const quietSince = useRef<number | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  // 읽으면서 해당 말풍선의 단어를 차례로 강조
  const say = (key: string, text: string, rate = RATE_NORMAL) =>
    speak(text, rate, (i) => setHighlight(i < 0 ? null : { key, i }));

  // 처음 들어오면 질문을 읽어 준다(학생이 이미 버튼을 눌러 들어왔으므로 소리 재생 가능)
  useEffect(() => {
    speak(dialogue.questionEn, RATE_NORMAL, (i) => setHighlight(i < 0 ? null : { key: "0", i }));
    const timers = countTimers.current;
    return () => {
      stopSpeaking();
      handle.current?.stop();
      stopMeter.current?.();
      timers.forEach(clearTimeout);
    };
  }, [dialogue.questionEn]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [bubbles, hintLevel, note, askSkip]);

  const addApp = (text: string) => {
    const id = nextId.current++;
    setBubbles((b) => [...b, { id, who: "app", text }]);
    return id;
  };

  function listenQuestion() {
    say("0", dialogue.questionEn, nextSlow ? RATE_SLOW : RATE_NORMAL);
    setNextSlow((s) => !s);
  }

  function cancelCountdown() {
    countTimers.current.forEach(clearTimeout);
    countTimers.current = [];
    setCount("");
    setPhase("idle");
  }

  // 🎤: 3초 카운트다운(3·2·1 Ready… → Go!) 후 듣기 시작. 카운트다운·듣는 중에 누르면 멈춤.
  function mic() {
    if (phase === "listening") {
      handle.current?.stop();
      return;
    }
    if (phase === "countdown") {
      cancelCountdown();
      return;
    }
    if (phase !== "idle") return;
    setNote(null);
    stopSpeaking();
    setPhase("countdown");
    setCount("3");
    ["2", "1", "Go!"].forEach((s, i) => countTimers.current.push(setTimeout(() => setCount(s), (i + 1) * 1000)));
    countTimers.current.push(
      setTimeout(() => {
        setCount("");
        countTimers.current = [];
        void record();
      }, 3500),
    );
  }

  function onLevel(level: number) {
    const el = waveRef.current;
    if (el) {
      el.style.setProperty("--w1", String(1 + level * 0.9));
      el.style.setProperty("--w2", String(1 + level * 1.6));
    }
    const now = performance.now();
    if (level < QUIET_LEVEL) {
      quietSince.current ??= now;
      if (now - quietSince.current > QUIET_MS) setQuiet(true);
    } else {
      quietSince.current = null;
      setQuiet(false);
    }
  }

  async function record() {
    const id = nextId.current++;
    setBubbles((b) => [...b, { id, who: "student", text: "", pending: true }]);
    setPhase("listening");
    setQuiet(false);
    quietSince.current = null;

    const h = listen((interim) => {
      if (interim) {
        quietSince.current = null;
        setQuiet(false);
      }
      setBubbles((b) => b.map((x) => (x.id === id && x.who === "student" ? { ...x, text: interim } : x)));
    });
    handle.current = h;
    const stop = await startMeter(onLevel);
    stopMeter.current = stop;
    setMetered(!!stop);

    const outcome = await h.done;
    handle.current = null;
    stop?.();
    stopMeter.current = null;
    setQuiet(false);

    if (outcome.kind !== "result") {
      setBubbles((b) => b.filter((x) => x.id !== id));
      setPhase("idle");
      if (outcome.kind === "denied") setDenied(true);
      else if (outcome.kind === "nospeech") setNote("잘 안 들렸어요. 🎤를 누르고 크게 말해 볼까요?");
      else if (outcome.message === "audio-capture" && stop) {
        // 이 기기는 소리 크기 측정과 음성인식을 함께 못 씀 → 측정만 끄고 다시
        disableMeter();
        setNote("🎤를 한 번 더 눌러 주세요.");
      } else setNote("마이크에 문제가 생겼어요. 🎤를 다시 눌러 주세요.");
      return;
    }

    setPhase("checking");
    setBubbles((b) =>
      b.map((x) => (x.id === id && x.who === "student" ? { ...x, text: outcome.candidates[0] } : x)),
    );
    const json = await saveTurn({ candidates: outcome.candidates });
    if (!json) {
      setBubbles((b) => b.filter((x) => x.id !== id));
      setPhase("idle");
      return;
    }

    const result = json.result as TurnResult;
    setBubbles((b) =>
      b.map((x) => (x.id === id && x.who === "student" ? { ...x, text: result.transcript, pending: false, result } : x)),
    );
    const line = result.passed ? pick(PRAISE) : pick(RETRY);
    const lineId = addApp(line);
    say(String(lineId), line);

    if (result.passed) {
      onPassed(dialogue.id);
      setStamped(true);
      setPhase("passed");
      return;
    }

    setPhase("idle");
    const streak = failStreak + 1;
    if (streak < FAILS_FOR_HELP) {
      setFailStreak(streak);
    } else if (hintLevel < 4) {
      setFailStreak(0);
      setHintLevel(hintLevel + 1);
      setNote("힌트를 하나 더 줄게요! 💡");
    } else {
      setFailStreak(0);
      setAskSkip(true);
    }
  }

  // 기록 저장. 실패하면 안내를 띄우고 null
  async function saveTurn(extra: { candidates?: string[]; skipped?: boolean }) {
    let res: Response;
    try {
      res = await fetch("/api/student/turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dialogueId: dialogue.id, hintLevel, ...extra }),
      });
    } catch {
      setNote("인터넷 연결을 확인하고 다시 해 볼까요?");
      return null;
    }
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) {
      onEnded(json.reason === "inactive" || json.reason === "nologin" ? json.reason : "closed");
      return null;
    }
    if (!res.ok || !json.ok) {
      setNote(res.status === 429 ? "잠깐 쉬었다가 다시 해요." : "잠시 문제가 생겼어요. 다시 해 볼까요?");
      return null;
    }
    return json;
  }

  async function skip() {
    setAskSkip(false);
    stopSpeaking();
    if (await saveTurn({ skipped: true })) onNext();
  }

  const last = index + 1 >= total;
  const busy = phase === "countdown" || phase === "listening" || phase === "checking";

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
      </div>

      {/* 가운데: 말풍선 */}
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 overflow-y-auto px-4 py-6">
        {bubbles.map((b) =>
          b.who === "app" ? (
            <div key={b.id} className="flex items-end gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-sky-100 text-3xl">🐻</span>
              <div className="max-w-[80%] rounded-3xl rounded-bl-md bg-sky-500 px-6 py-4 text-white shadow">
                <p className="text-[26px] font-semibold leading-snug">
                  <SpokenText
                    text={b.text}
                    stressed={b.stressed ?? []}
                    active={highlight?.key === String(b.id) ? highlight.i : -1}
                  />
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
                <span className="animate-sparkle rounded-full bg-gradient-to-r from-amber-200 via-yellow-200 to-amber-300 px-4 py-1 text-lg font-extrabold text-amber-900 shadow">
                  ✨ New! 새로운 표현
                </span>
              )}
              {b.result && !b.result.passed && <AnswerGuide words={b.result.answerWords} />}
            </div>
          ),
        )}

        {stamped && (
          <div className="animate-stamp-in self-center">
            <Stamp size="lg" />
          </div>
        )}

        {hintLevel > 0 && (
          <HintCard
            level={hintLevel}
            dialogue={dialogue}
            active={highlight?.key === HINT_KEY ? highlight.i : -1}
            onListen={(slow) => say(HINT_KEY, dialogue.chunkedAnswer || dialogue.modelAnswer, slow ? RATE_SLOW : RATE_NORMAL)}
          />
        )}

        {note && (
          <p className="animate-pop-in self-center rounded-2xl bg-amber-50 px-5 py-3 text-lg font-semibold text-amber-800">
            {note}
          </p>
        )}

        {askSkip && (
          <div className="animate-pop-in self-center rounded-3xl bg-white p-5 text-center shadow ring-2 ring-sky-100">
            <p className="text-xl font-bold text-slate-700">다음 문제로 넘어갈까요?</p>
            <p className="mt-1 text-base text-slate-500">여기까지 열심히 한 것도 정말 잘했어요!</p>
            <div className="mt-4 flex justify-center gap-3">
              <button onClick={skip} className="h-14 rounded-full bg-sky-500 px-7 text-xl font-bold text-white active:scale-95">
                넘어가기 ▶
              </button>
              <button
                onClick={() => setAskSkip(false)}
                className="h-14 rounded-full bg-slate-100 px-7 text-xl font-bold text-slate-700 active:scale-95"
              >
                한 번 더 🎤
              </button>
            </div>
          </div>
        )}
        <div ref={bottom} />
      </div>

      {/* 아래: 버튼 3개(🔊 🎤 💡) + 통과하면 다음으로 */}
      <div className="sticky bottom-0 bg-white/90 px-4 pb-6 pt-4 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] backdrop-blur">
        {phase === "passed" && (
          <button
            onClick={onNext}
            className="animate-pop-in mx-auto mb-4 flex h-16 w-full max-w-md items-center justify-center rounded-full bg-emerald-500 text-2xl font-extrabold text-white shadow-md active:scale-95"
          >
            {last ? "마치기 🎉" : "다음 대화 ▶"}
          </button>
        )}

        {support !== "ok" ? (
          <UnsupportedNotice samsung={support === "samsung"} />
        ) : (
          <div className="mx-auto flex max-w-md items-center justify-center gap-8">
            <RoundButton
              label={nextSlow ? "천천히 🐢" : "듣기"}
              onClick={listenQuestion}
              disabled={busy}
              className="bg-sky-100 text-sky-700"
            >
              🔊
            </RoundButton>

            {/* 마이크: 목소리 크기에 반응하는 원형 파동 */}
            <div ref={waveRef} className="relative flex h-28 w-28 items-center justify-center">
              {phase === "listening" && (
                <>
                  <span
                    className={`absolute inset-0 rounded-full bg-emerald-300/40 transition-transform duration-75 ${metered ? "" : "animate-ping"}`}
                    style={{ transform: "scale(var(--w2, 1))" }}
                  />
                  <span
                    className="absolute inset-0 rounded-full bg-emerald-300/60 transition-transform duration-75"
                    style={{ transform: "scale(var(--w1, 1))" }}
                  />
                </>
              )}
              <button
                onClick={mic}
                disabled={phase === "checking" || phase === "passed"}
                aria-label={phase === "listening" ? "그만 말하기" : "말하기"}
                className={`relative flex h-28 w-28 items-center justify-center rounded-full text-5xl text-white shadow-lg transition active:scale-95 disabled:opacity-40 ${
                  phase === "listening" ? "bg-emerald-500" : phase === "countdown" ? "bg-amber-400" : "bg-sky-500"
                }`}
              >
                {phase === "countdown" ? (
                  <span key={count} className="animate-pop-in text-4xl font-extrabold">
                    {count}
                  </span>
                ) : phase === "checking" ? (
                  "⏳"
                ) : phase === "listening" ? (
                  "⏹️"
                ) : (
                  "🎤"
                )}
              </button>
            </div>

            <RoundButton
              label={hintLevel > 0 ? `힌트 ${hintLevel}/4` : "힌트"}
              onClick={() => setHintLevel((h) => Math.min(4, h + 1))}
              disabled={hintLevel >= 4 || phase === "passed" || busy}
              className="bg-amber-100 text-amber-700"
            >
              💡
            </RoundButton>
          </div>
        )}
        <p className={`mt-2 text-center text-lg ${quiet ? "font-extrabold text-amber-600" : "text-slate-500"}`}>
          {phase === "countdown"
            ? count === "Go!"
              ? "Go! 말해요!"
              : "Ready… 준비하세요"
            : phase === "listening"
              ? quiet
                ? "조금 더 크게! 📣"
                : "말이 끝나면 저절로 멈춰요"
              : phase === "checking"
                ? "확인하고 있어요…"
                : "🎤를 누르고 영어로 대답해요"}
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

// 힌트 4단계(💡를 누를 때마다, 또는 3번 연속 실패하면 자동으로 한 단계씩)
// 1 그림 크게 → 2 첫 단어 → 3 문장 틀(빈칸) → 4 전체 문장(강세·끊어 읽기) + 듣기
function HintCard({
  level,
  dialogue,
  active,
  onListen,
}: {
  level: number;
  dialogue: PracticeDialogue;
  active: number;
  onListen: (slow: boolean) => void;
}) {
  const words = dialogue.modelAnswer.split(/\s+/).filter(Boolean);
  const firstWords = words.length > 1 ? `${words[0]} ${words[1][0]}...` : `${words[0] ?? ""}...`;
  const full = dialogue.chunkedAnswer || dialogue.modelAnswer;

  return (
    <div key={level} className="animate-pop-in self-center rounded-3xl bg-amber-50 px-6 py-4 text-center ring-2 ring-amber-200">
      <p className="text-base font-bold text-amber-700">💡 힌트 {level}단계</p>
      {level === 1 && (
        <>
          <div className="mt-2 text-8xl">{dialogue.icon}</div>
          <p className="mt-1 text-base text-amber-800">그림을 보고 무엇이라고 할지 떠올려 봐요</p>
        </>
      )}
      {level === 2 && (
        <>
          <p className="mt-2 text-[26px] font-semibold text-slate-800">{firstWords}</p>
          <p className="mt-1 text-base text-amber-800">이렇게 시작해요</p>
        </>
      )}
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
            <SpokenText text={full} stressed={dialogue.stressedWords} active={active} />
          </p>
          <p className="text-sm text-amber-800">굵은 글자는 힘주어, / 에서는 살짝 쉬어 읽어요</p>
          <div className="flex gap-3">
            <button
              onClick={() => onListen(false)}
              className="h-12 rounded-full bg-amber-400 px-5 text-lg font-bold text-white active:scale-95"
            >
              🔊 들어 보기
            </button>
            <button
              onClick={() => onListen(true)}
              className="h-12 rounded-full bg-amber-100 px-5 text-lg font-bold text-amber-800 active:scale-95"
            >
              🐢 천천히
            </button>
          </div>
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
          <li>
            2. <b>권한</b> → <b>마이크</b>를 <b>허용</b>으로 바꿔요.
          </li>
          <li>3. 화면을 새로고침한 뒤 다시 로그인해요.</li>
        </ol>
        <button onClick={onClose} className="mt-6 h-14 w-full rounded-2xl bg-sky-500 text-xl font-bold text-white active:scale-95">
          알겠어요
        </button>
      </div>
    </div>
  );
}
