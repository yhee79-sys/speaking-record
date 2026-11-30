import "server-only";

import { randomInt } from "node:crypto";
import { compare, hash } from "bcryptjs";

const BCRYPT_ROUNDS = 10;

// 너무 쉬운 코드(1111, 1234, 4321 등)는 쓰지 않는다
export function isWeakCode(code: string): boolean {
  if (/^(\d)\1{3}$/.test(code)) return true;
  const d = code.split("").map(Number);
  const asc = d.every((v, i) => i === 0 || v === d[i - 1] + 1);
  const desc = d.every((v, i) => i === 0 || v === d[i - 1] - 1);
  return asc || desc;
}

// 서로 겹치지 않는 4자리 코드 n개 (암호학적 난수)
export function generateCodes(n: number, avoid: Iterable<string> = []): string[] {
  const used = new Set(avoid);
  const out: string[] = [];
  while (out.length < n) {
    const code = String(randomInt(0, 10000)).padStart(4, "0");
    if (used.has(code) || isWeakCode(code)) continue;
    used.add(code);
    out.push(code);
  }
  return out;
}

export function hashCode(code: string): Promise<string> {
  return hash(code, BCRYPT_ROUNDS);
}

export function verifyCode(code: string, codeHash: string): Promise<boolean> {
  return compare(code, codeHash);
}
