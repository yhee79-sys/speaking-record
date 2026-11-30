import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { StressedText } from "./stressed-text";

const html = (text: string, stressed: string[]) =>
  renderToStaticMarkup(<StressedText text={text} stressed={stressed} />).replace(/ class="[^"]*"/g, "");

describe("강세 표시", () => {
  it("전부 대문자면 단어 전체, 일부 대문자면 그 부분만 굵게", () => {
    expect(html("What did you do last weekend?", ["DO", "WEEKend"])).toBe(
      "What did you <b>do</b> last <b>w</b><b>e</b><b>e</b><b>k</b>end?",
    );
  });
  it("대소문자·문장부호와 상관없이 찾고, 없는 단어는 그대로", () => {
    expect(html("Do you like SOCCER, too?", ["SOCcer"])).toBe("Do you like <b>S</b><b>O</b><b>C</b>CER, too?");
    expect(html("Hello.", ["DO"])).toBe("Hello.");
  });
  it("/ 는 끊어 읽기 표시로 바꾼다", () => {
    expect(html("I played soccer / with my friends.", [])).toBe("I played soccer <span>/</span> with my friends.");
  });
});
