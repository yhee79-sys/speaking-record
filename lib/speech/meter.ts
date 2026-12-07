// 목소리 크기 측정(Web Audio API AnalyserNode). 파동 애니메이션과 "조금 더 크게!" 안내에 쓴다.
// 일부 안드로이드 기기는 음성인식과 마이크를 동시에 쓰지 못할 수 있어,
// 문제가 생기면 이 기능만 끄고(METER_OFF_KEY) 음성인식은 계속 쓴다.
export const METER_OFF_KEY = "sr_meter_off";

export function meterDisabled(): boolean {
  try {
    return sessionStorage.getItem(METER_OFF_KEY) === "1";
  } catch {
    return false;
  }
}

export function disableMeter() {
  try {
    sessionStorage.setItem(METER_OFF_KEY, "1");
  } catch {
    // 저장소를 못 쓰면 이번 화면에서만 끈다
  }
}

// onLevel: 0~1 사이 소리 크기(초당 수십 번). 실패하면 null.
export async function startMeter(onLevel: (level: number) => void): Promise<(() => void) | null> {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia || meterDisabled()) return null;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    let raf = 0;
    let smooth = 0;
    const tick = () => {
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const v of buf) sum += v * v;
      const rms = Math.sqrt(sum / buf.length);
      smooth = smooth * 0.7 + Math.min(1, rms * 6) * 0.3;
      onLevel(smooth);
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
      ctx.close().catch(() => {});
    };
  } catch {
    return null;
  }
}
