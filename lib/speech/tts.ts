// 브라우저 음성합성(TTS). 앱의 질문·대답·격려를 미국 영어로 읽는다. 무료·키 없음.
// onWord: 지금 읽는 단어 번호(0부터, "/" 제외)를 알려 준다 → 노래방식 하이라이트. 끝나면 -1.
//   - boundary 이벤트가 오는 기기: 실제 읽는 위치
//   - boundary가 오지 않는 기기: 단어 길이로 시간을 추정해 대신 움직인다
export const RATE_NORMAL = 0.9;
export const RATE_SLOW = 0.6;

const SEC_PER_WORD = 0.42; // 보통 속도(rate 1)에서 단어 하나에 걸리는 대략적인 시간
const BOUNDARY_WAIT_MS = 600; // 이 시간 안에 boundary가 안 오면 추정 하이라이트로 전환

let generation = 0; // 새로 읽기 시작하면 이전 읽기의 콜백은 무시

export function ttsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang === "en-US" && /google/i.test(v.name)) ??
    voices.find((v) => v.lang === "en-US") ??
    voices.find((v) => v.lang.startsWith("en"))
  );
}

export function stopSpeaking() {
  generation++;
  if (ttsSupported()) window.speechSynthesis.cancel();
}

// 화면에 보이는 문장(의미 덩어리 "/" 포함)에서 읽는 단어 목록
export function spokenWords(text: string): string[] {
  return text.split(/\s+/).filter((w) => w && w !== "/");
}

export function speak(text: string, rate = RATE_NORMAL, onWord?: (index: number) => void): Promise<void> {
  if (!ttsSupported() || !text.trim()) return Promise.resolve();
  const synth = window.speechSynthesis;
  synth.cancel();
  const gen = ++generation;
  const words = spokenWords(text);
  const spoken = words.join(" ");
  // 단어 시작 위치(글자 번호) → boundary의 charIndex를 단어 번호로 바꿀 때 사용
  const starts: number[] = [];
  words.reduce((pos, w) => {
    starts.push(pos);
    return pos + w.length + 1;
  }, 0);

  const report = (i: number) => {
    if (gen === generation) onWord?.(i);
  };

  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(spoken);
    u.lang = "en-US";
    u.rate = rate;
    const voice = pickVoice();
    if (voice) u.voice = voice;

    let done = false;
    let gotBoundary = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      report(-1);
      resolve();
    };

    u.onstart = () => {
      report(0);
      // boundary가 오지 않으면 단어 길이에 비례해 추정 하이라이트
      timers.push(
        setTimeout(() => {
          if (gotBoundary || done) return;
          const weights = words.map((w) => w.replace(/[^A-Za-z']/g, "").length + 3);
          const total = weights.reduce((a, b) => a + b, 0);
          const totalMs = (words.length * SEC_PER_WORD * 1000) / rate;
          let at = 0;
          weights.forEach((wgt, i) => {
            if (i > 0) timers.push(setTimeout(() => !gotBoundary && report(i), Math.max(0, at - BOUNDARY_WAIT_MS)));
            at += (wgt / total) * totalMs;
          });
        }, BOUNDARY_WAIT_MS),
      );
    };
    u.onboundary = (e) => {
      if (e.name && e.name !== "word") return;
      gotBoundary = true;
      let i = 0;
      while (i + 1 < starts.length && starts[i + 1] <= e.charIndex) i++;
      report(i);
    };
    u.onend = finish;
    u.onerror = finish;
    // 일부 기기에서 end 이벤트가 오지 않는 경우 대비
    timers.push(setTimeout(finish, 3000 + (words.length * SEC_PER_WORD * 2000) / rate));
    synth.speak(u);
  });
}
