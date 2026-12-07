import { describe, expect, it } from "vitest";
import { checkStudentJwtSecret } from "./jwt-secret";
import { isTeacherClaims } from "./teacher-role";

describe("학생 쿠키 비밀값 검사", () => {
  it("없거나 짧은 값, 예시 값을 거부한다", () => {
    expect(() => checkStudentJwtSecret(undefined)).toThrow();
    expect(() => checkStudentJwtSecret("CHANGE_ME")).toThrow();
    expect(() => checkStudentJwtSecret("change-me-to-a-long-random-string")).toThrow(/예시 값/);
    expect(() => checkStudentJwtSecret("x".repeat(20) + "ChangeMe" + "y".repeat(10))).toThrow(/예시 값/);
  });
  it("32자 이상의 무작위 값은 통과한다", () => {
    const v = "q8Xr2LmZ0vT5nW7kB1cY4hJ9sD3fG6pA_eUo";
    expect(checkStudentJwtSecret(v)).toBe(v);
  });
});

describe("교사 판별", () => {
  it("app_metadata.role이 teacher인 일반 계정만 교사다", () => {
    expect(isTeacherClaims({ sub: "a", app_metadata: { role: "teacher" } })).toBe(true);
    expect(isTeacherClaims({ sub: "a", app_metadata: { role: "teacher" }, is_anonymous: false })).toBe(true);
  });
  it("로그인만 한 계정, 익명 계정, 사용자가 바꿀 수 있는 user_metadata는 교사가 아니다", () => {
    expect(isTeacherClaims({ sub: "a", app_metadata: { provider: "email" } })).toBe(false);
    expect(isTeacherClaims({ sub: "a", app_metadata: { role: "teacher" }, is_anonymous: true })).toBe(false);
    expect(isTeacherClaims({ sub: "a", user_metadata: { role: "teacher" } })).toBe(false);
    expect(isTeacherClaims({ sub: "a", role: "teacher" })).toBe(false);
    expect(isTeacherClaims(null)).toBe(false);
    expect(isTeacherClaims(undefined)).toBe(false);
  });
});
