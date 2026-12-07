// 브라우저 음성인식(STT). 학생 발화를 영어 텍스트 후보로 바꾼다. 무료·키 없음.
// 크롬(갤럭시 탭)에서 동작. 삼성 인터넷 등은 "Chrome에서 열어주세요" 안내.

// TypeScript 기본 타입에 없는 경우를 대비한 최소 타입
type RecAlternative = { transcript: string };
type RecResult = { isFinal: boolean; length: number; [i: number]: RecAlternative };
type RecEvent = { results: { length: number; [i: number]: RecResult } };
type RecErrorEvent = { error: string };
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: RecErrorEvent) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

export type SttSupport = "ok" | "samsung" | "unsupported";

function ctor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function sttSupport(): SttSupport {
  if (typeof navigator !== "undefined" && /SamsungBrowser/i.test(navigator.userAgent)) return "samsung";
  return ctor() ? "ok" : "unsupported";
}

export type SttOutcome =
  | { kind: "result"; candidates: string[] }
  | { kind: "nospeech" }
  | { kind: "denied" }
  | { kind: "error"; message: string };

export type SttHandle = { stop: () => void; done: Promise<SttOutcome> };

const MAX_LISTEN_MS = 12_000;

// 한 번 듣기: 말이 끝나면 자동으로 멈춘다. onInterim으로 인식 중인 글자를 실시간 전달.
export function listen(onInterim: (text: string) => void): SttHandle {
  const Ctor = ctor();
  if (!Ctor) return { stop() {}, done: Promise.resolve({ kind: "error", message: "unsupported" }) };

  const rec = new Ctor();
  rec.lang = "en-US";
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 3;

  let finalCandidates: string[] = [];
  let lastInterim = "";
  let failure: SttOutcome | null = null;

  const done = new Promise<SttOutcome>((resolve) => {
    rec.onresult = (e) => {
      const segs = Array.from({ length: e.results.length }, (_, i) => e.results[i]);
      lastInterim = segs.map((r) => r[0]?.transcript ?? "").join(" ").replace(/\s+/g, " ").trim();
      onInterim(lastInterim);
      if (segs.length && segs.every((r) => r.isFinal)) {
        finalCandidates =
          segs.length === 1
            ? Array.from({ length: segs[0].length }, (_, k) => segs[0][k].transcript.trim()).filter(Boolean)
            : [lastInterim];
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") failure = { kind: "denied" };
      else if (e.error === "no-speech") failure = { kind: "nospeech" };
      else if (e.error !== "aborted") failure = { kind: "error", message: e.error };
    };
    rec.onend = () => {
      clearTimeout(timer);
      const candidates = finalCandidates.length ? finalCandidates : lastInterim ? [lastInterim] : [];
      if (candidates.length) resolve({ kind: "result", candidates: [...new Set(candidates)] });
      else resolve(failure ?? { kind: "nospeech" });
    };
  });

  const timer = setTimeout(() => rec.stop(), MAX_LISTEN_MS);
  try {
    rec.start();
  } catch {
    clearTimeout(timer);
    return { stop() {}, done: Promise.resolve({ kind: "error", message: "start" }) };
  }
  return { stop: () => rec.stop(), done };
}
