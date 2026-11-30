import { describe, expect, it } from "vitest";
import { generateCodes, hashCode, isWeakCode, verifyCode } from "./student-code";

describe("학생 코드", () => {
  it("쉬운 코드를 걸러 낸다", () => {
    for (const c of ["0000", "7777", "1234", "6789", "4321", "3210"]) {
      expect(isWeakCode(c)).toBe(true);
    }
    for (const c of ["4821", "0193", "1235", "9087"]) {
      expect(isWeakCode(c)).toBe(false);
    }
  });

  it("4자리, 서로 다른 코드 30개를 만든다", () => {
    const codes = generateCodes(30);
    expect(codes).toHaveLength(30);
    expect(new Set(codes).size).toBe(30);
    for (const c of codes) {
      expect(c).toMatch(/^\d{4}$/);
      expect(isWeakCode(c)).toBe(false);
    }
  });

  it("해시로 저장하고 맞는 코드만 통과한다", async () => {
    const h = await hashCode("4821");
    expect(h).not.toContain("4821");
    expect(await verifyCode("4821", h)).toBe(true);
    expect(await verifyCode("4822", h)).toBe(false);
  });
});
