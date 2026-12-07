import { describe, expect, it } from "vitest";
import {
  exampleTsv,
  formatRequiredWords,
  parseJudgeMode,
  parseList,
  parsePastedDialogues,
  parseRequiredWords,
  parseStressed,
  parseTsv,
  validateDialogue,
  type DialogueInput,
} from "./format";

const base: DialogueInput = {
  question_en: "What did you do last weekend?",
  question_ko: "",
  question_variants: [],
  model_answers: ["I played soccer."],
  required_words: { groups: [], ordered: true },
  judge_mode: "flexible",
  app_answers: [],
  hint_ko: "",
  icon: "",
  answer_frame: "",
  stressed_words: [],
  chunked_answer: "",
};

describe("목록 해석", () => {
  it("| 와 줄바꿈으로 나누고 빈 값·중복을 없앤다", () => {
    expect(parseList("a | b\n\nc | a")).toEqual(["a", "b", "c"]);
  });
  it("강세 단어는 대소문자를 유지한다", () => {
    expect(parseStressed("DO, WEEKend  SOCcer")).toEqual(["DO", "WEEKend", "SOCcer"]);
  });
});

describe("필수 단어", () => {
  it("/ 또는 줄바꿈으로 그룹, 쉼표로 단어를 나누고 소문자로 바꾼다", () => {
    const rw = parseRequiredWords("I / Played, visited,went");
    expect(rw.groups).toEqual([["i"], ["played", "visited", "went"]]);
    expect(parseRequiredWords("I\nplayed | went").groups).toEqual([["i"], ["played", "went"]]);
  });
  it("판정과 같은 규칙으로 축약형을 풀어 저장한다", () => {
    expect(parseRequiredWords("I'd / like").groups).toEqual([["i would"], ["like"]]);
    expect(parseRequiredWords("I’m, I am / going").groups).toEqual([["i am"], ["going"]]);
  });
  it("편집용 문자열로 되돌린다", () => {
    expect(formatRequiredWords({ groups: [["i"], ["played", "went"]], ordered: true })).toBe("i\nplayed, went");
    expect(formatRequiredWords(null)).toBe("");
  });
});

describe("판정 방식", () => {
  it("빈 칸은 유연, 한글·영어 모두 인식", () => {
    expect(parseJudgeMode("")).toBe("flexible");
    expect(parseJudgeMode("엄격")).toBe("strict");
    expect(parseJudgeMode("Strict")).toBe("strict");
    expect(parseJudgeMode("보통")).toBeNull();
  });
});

describe("검사", () => {
  it("질문과 예시 대답은 필수", () => {
    const r = validateDialogue({ ...base, question_en: " ", model_answers: [] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(2);
  });
  it("앱의 대답이 없으면 예시 대답을 쓰고, 질문을 다른 표현 맨 앞에 넣고, 아이콘 기본값", () => {
    const r = validateDialogue({ ...base, question_variants: ["What did you do on the weekend?"] });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.app_answers).toEqual(["I played soccer."]);
      expect(r.value.question_variants[0]).toBe("What did you do last weekend?");
      expect(r.value.question_variants).toHaveLength(2);
      expect(r.value.icon).toBe("💬");
    }
  });
});

describe("엑셀 붙여넣기", () => {
  it("엑셀의 따옴표 칸(줄바꿈·따옴표 포함)을 처리한다", () => {
    const rows = parseTsv('a\t"line1\nline2"\t"say ""hi"""\nb\tc\td\n');
    expect(rows).toEqual([
      ["a", "line1\nline2", 'say "hi"'],
      ["b", "c", "d"],
    ]);
  });

  it("예시 양식(머리글 + 1줄)을 그대로 붙여넣으면 1개가 정상 등록된다", () => {
    const res = parsePastedDialogues(exampleTsv());
    expect(res).toHaveLength(1);
    expect(res[0].ok).toBe(true);
    const v = res[0].value!;
    expect(v.required_words.groups).toEqual([["i"], ["played", "visited", "went", "watched"]]);
    expect(v.judge_mode).toBe("flexible");
    expect(v.model_answers).toEqual(["I played soccer.", "I visited my grandma."]);
    expect(v.stressed_words).toEqual(["DO", "WEEKend"]);
    expect(v.icon).toBe("⚽");
  });

  it("오류 줄은 줄 번호와 이유를 알려 준다", () => {
    const res = parsePastedDialogues("Hello?\t\t\t\t\t보통\n\tx\t\tHi.");
    expect(res.map((r) => r.ok)).toEqual([false, false]);
    expect(res[0].errors.join()).toMatch(/판정 방식/);
    expect(res[0].errors.join()).toMatch(/예시 대답/);
    expect(res[1].line).toBe(2);
    expect(res[1].errors.join()).toMatch(/질문/);
  });
});
