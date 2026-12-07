// 브라우저 음성합성(TTS). 앱의 질문·대답·격려를 미국 영어로 읽는다. 무료·키 없음.
export const RATE_NORMAL = 0.9;
export const RATE_SLOW = 0.6;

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
  if (ttsSupported()) window.speechSynthesis.cancel();
}

// 다 읽으면(또는 실패하면) 끝나는 Promise. 이전에 읽던 것은 멈춘다.
export function speak(text: string, rate = RATE_NORMAL): Promise<void> {
  if (!ttsSupported() || !text.trim()) return Promise.resolve();
  const synth = window.speechSynthesis;
  synth.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text.replace(/\s\/\s/g, " "));
    u.lang = "en-US";
    u.rate = rate;
    const voice = pickVoice();
    if (voice) u.voice = voice;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      resolve();
    };
    // 일부 기기에서 end 이벤트가 오지 않는 경우 대비(글자 수 기준 넉넉한 시간)
    const guard = setTimeout(finish, 2000 + (text.length * 150) / rate);
    u.onend = finish;
    u.onerror = finish;
    synth.speak(u);
  });
}
