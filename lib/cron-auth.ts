import { createHash, timingSafeEqual } from "node:crypto";

// Vercel Cron은 환경변수 CRON_SECRET이 있으면 "Authorization: Bearer <CRON_SECRET>" 헤더를 붙여 호출한다.
// 비밀값이 없거나 너무 짧으면 항상 거부한다(설정 실수로 열려 버리는 일 방지).
// 비교는 해시를 만든 뒤 timingSafeEqual로 해서, 응답 시간으로 값을 추측하지 못하게 한다.
export function isAuthorizedCron(authHeader: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 32) return false;
  if (!authHeader) return false;
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(authHeader), digest(`Bearer ${secret}`));
}
