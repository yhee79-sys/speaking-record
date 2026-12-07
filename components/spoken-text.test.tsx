import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SpokenText } from "./spoken-text";
import { spokenWords } from "@/lib/speech/tts";

describe("노래방 하이라이트", () => {
  it("/ 를 빼고 단어 번호를 센다(TTS와 같은 순서)", () => {
    expect(spokenWords("I'd like / cheese pizza, / please.")).toEqual(["I'd", "like", "cheese", "pizza,", "please."]);
  });
  it("active 번호의 단어만 강조하고 강세는 굵게", () => {
    const html = renderToStaticMarkup(
      <SpokenText text="I'd like / cheese pizza." stressed={["PIzza"]} active={2} activeClass="HL" />,
    );
    const hl = html.match(/class="[^"]*HL[^"]*">(.*?)<\/span>/);
    expect(hl?.[1]).toContain("cheese");
    expect(html).toContain("<b");
    expect((html.match(/HL/g) ?? []).length).toBe(1);
  });
});
