"use client";

import { useEffect, useState } from "react";

// 서버가 알려 준 "남은 초"부터 1초씩 줄어드는 시계(기기 시계를 믿지 않음).
// 새 값을 받으면 부모에서 key를 바꿔 다시 시작한다.
export function Countdown({
  seconds,
  onEnd,
  className,
}: {
  seconds: number;
  onEnd?: () => void;
  className?: string;
}) {
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    const start = Date.now();
    let ended = false;
    const id = setInterval(() => {
      const next = Math.max(0, seconds - Math.floor((Date.now() - start) / 1000));
      setLeft(next);
      if (next === 0 && !ended) {
        ended = true;
        clearInterval(id);
        onEnd?.();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [seconds, onEnd]);

  return <span className={`tabular-nums ${className ?? ""}`}>{formatSeconds(left)}</span>;
}

export function formatSeconds(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0");
  const ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
