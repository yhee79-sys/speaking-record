import { describe, expect, it } from "vitest";
import { isAuthorizedCron } from "./cron-auth";

const SECRET = "k3Jx9_TqL0vR7mWz2PaN5sYc8HdE4uGb1oFi6";

describe("cron 호출 인증", () => {
  it("올바른 Bearer 헤더만 통과한다", () => {
    expect(isAuthorizedCron(`Bearer ${SECRET}`, SECRET)).toBe(true);
  });
  it("헤더가 없거나 틀리면 거부한다", () => {
    expect(isAuthorizedCron(null, SECRET)).toBe(false);
    expect(isAuthorizedCron(SECRET, SECRET)).toBe(false); // Bearer 빠짐
    expect(isAuthorizedCron(`Bearer ${SECRET}x`, SECRET)).toBe(false);
    expect(isAuthorizedCron("Bearer ", SECRET)).toBe(false);
  });
  it("서버에 비밀값이 없거나 짧으면 무조건 거부한다", () => {
    expect(isAuthorizedCron("Bearer undefined", undefined)).toBe(false);
    expect(isAuthorizedCron("Bearer ", "")).toBe(false);
    expect(isAuthorizedCron("Bearer short", "short")).toBe(false);
  });
});
