import { describe, expect, it } from "vitest";
import { normalizeTokens } from "./normalize";
import { judgeAnswer, missingGroups, similarity, type JudgeDialogue } from "./judge";

const g5flex: JudgeDialogue = {
  judge_mode: "flexible",
  model_answers: ["I'd like cheese pizza.", "I'd like beef steak.", "I'd like fruit salad."],
  required_words: { groups: [["i"], ["would"], ["like"]], ordered: true },
};
const g5strict: JudgeDialogue = {
  judge_mode: "strict",
  model_answers: ["I'd like cheese pizza, please."],
  required_words: { groups: [["i"], ["would"], ["like"], ["cheese"], ["pizza"]], ordered: true },
};
const g6flex: JudgeDialogue = {
  judge_mode: "flexible",
  model_answers: ["I'm going to visit my grandma.", "I'm going to play soccer."],
  required_words: { groups: [["i"], ["am"], ["going"], ["to"]], ordered: true },
};

describe("정규화", () => {
  it("축약형을 풀고 소문자·문장부호를 정리한다", () => {
    expect(normalizeTokens("I'd like Cheese Pizza, please!")).toEqual(["i", "would", "like", "cheese", "pizza", "please"]);
    expect(normalizeTokens("I’m going to")).toEqual(["i", "am", "going", "to"]);
    expect(normalizeTokens("I'm gonna play")).toEqual(["i", "am", "going", "to", "play"]);
    expect(normalizeTokens("Let's go! Don't stop.")).toEqual(["let", "us", "go", "do", "not", "stop"]);
  });
  it("숫자와 소유격을 처리한다", () => {
    expect(normalizeTokens("I have 2 dogs and 25 cats")).toEqual(["i", "have", "two", "dogs", "and", "twenty", "five", "cats"]);
    expect(normalizeTokens("my mom's cake")).toEqual(["my", "moms", "cake"]);
  });
  it("저장된 필수 단어와 학생 발화가 같은 형태가 된다", () => {
    expect(normalizeTokens("I would like")).toEqual(normalizeTokens("I'd like"));
  });
});

describe("일치율", () => {
  it("같으면 1, 전혀 다르면 0", () => {
    expect(similarity(["a", "b"], ["a", "b"])).toBe(1);
    expect(similarity(["x"], ["a", "b"])).toBe(0);
    expect(similarity([], ["a"])).toBe(0);
  });
});

describe("유연 판정", () => {
  it("예시 대답 그대로 말하면 통과, 새로운 표현 아님", () => {
    const r = judgeAnswer(["I'd like beef steak"], g5flex);
    expect(r.passed).toBe(true);
    expect(r.isNovel).toBe(false);
    expect(r.bestAnswer).toBe("I'd like beef steak.");
  });
  it("I would like 로 풀어 말해도 통과", () => {
    expect(judgeAnswer(["I would like cheese pizza"], g5flex).passed).toBe(true);
  });
  it("예시에 없는 내용도 필수 단어를 충족하면 통과 + 새로운 표현", () => {
    const r = judgeAnswer(["I'd like chocolate ice cream with my sister"], g5flex);
    expect(r.passed).toBe(true);
    expect(r.isNovel).toBe(true);
  });
  it("6학년: I'm going to + 새 활동", () => {
    const r = judgeAnswer(["I'm going to bake cookies"], g6flex);
    expect(r.passed).toBe(true);
    expect(r.isNovel).toBe(true);
  });
  it("필수 단어가 빠지거나 순서가 틀리면 불통과", () => {
    const r = judgeAnswer(["I like cheese pizza"], g5flex);
    expect(r.passed).toBe(false);
    expect(r.missingRequired).toEqual(["would"]);
    expect(judgeAnswer(["like I would pizza"], g5flex).passed).toBe(false);
  });
  it("단어만 나열하면(3단어 미만) 불통과", () => {
    expect(
      judgeAnswer(["going to"], { ...g6flex, required_words: { groups: [["going"], ["to"]], ordered: true } }).passed,
    ).toBe(false);
  });
  it("필수 단어가 없으면 일치율 0.5 이상으로 판정", () => {
    const d: JudgeDialogue = { judge_mode: "flexible", model_answers: ["I played soccer with my friends."], required_words: { groups: [], ordered: true } };
    expect(judgeAnswer(["I played soccer"], d).passed).toBe(true);
    expect(judgeAnswer(["soccer"], d).passed).toBe(false);
  });
  it("후보 단어 묶음(과거형 동사 목록)", () => {
    const d: JudgeDialogue = { judge_mode: "flexible", model_answers: ["I played soccer."], required_words: { groups: [["i"], ["played", "visited", "went"]], ordered: true } };
    expect(judgeAnswer(["I went to the beach"], d).passed).toBe(true);
    expect(judgeAnswer(["I go to the beach"], d).passed).toBe(false);
  });
});

describe("엄격 판정", () => {
  it("예시 대답과 0.8 이상 같아야 통과", () => {
    expect(judgeAnswer(["I'd like cheese pizza please"], g5strict).passed).toBe(true);
    expect(judgeAnswer(["I'd like cheese pizza"], g5strict).passed).toBe(true); // F1 0.91
    expect(judgeAnswer(["I'd like beef steak please"], g5strict).passed).toBe(false);
  });
  it("놓친 단어를 원문 단어 단위로 알려 준다", () => {
    const r = judgeAnswer(["I like pizza"], g5strict);
    expect(r.passed).toBe(false);
    expect(r.missedWords).toEqual(["I'd", "cheese", "please"]);
    expect(r.answerWords.map((w) => w.matched)).toEqual([false, true, false, true, false]);
  });
  it("일치율이 0.8이어도 필수 단어(cheese)가 빠지면 불통과", () => {
    const r = judgeAnswer(["I'd like pizza"], g5strict);
    expect(r.score).toBe(0.8);
    expect(r.passed).toBe(false);
    expect(r.missingRequired).toEqual(["cheese"]);
  });
  it("필수 단어를 모두 말하면 please가 빠져도(음성인식 누락) 통과", () => {
    expect(judgeAnswer(["I would like cheese pizza"], g5strict).passed).toBe(true);
  });
  it("필수 단어가 다 있어도 일치율이 0.8 미만이면 불통과", () => {
    const r = judgeAnswer(["um I would like some cheese pizza and a cola please now"], g5strict);
    expect(r.missingRequired).toEqual([]);
    expect(r.score).toBeLessThan(0.8);
    expect(r.passed).toBe(false);
  });
  it("엄격 6학년: going camping 까지 순서대로", () => {
    const d: JudgeDialogue = {
      judge_mode: "strict",
      model_answers: ["I'm going to go camping."],
      required_words: { groups: [["i"], ["am"], ["going"], ["to"], ["go"], ["camping"]], ordered: true },
    };
    expect(judgeAnswer(["I'm going to go camping"], d).passed).toBe(true);
    expect(judgeAnswer(["I'm going to go fishing"], d).passed).toBe(false);
  });
  it("통과해도 엄격은 새로운 표현이 아니다", () => {
    expect(judgeAnswer(["I'd like cheese pizza please"], g5strict).isNovel).toBe(false);
  });
});

describe("음성인식 후보", () => {
  it("여러 후보 중 통과하는 것을 고른다", () => {
    const r = judgeAnswer(["I like cheese pizza", "I'd like cheese pizza"], g5flex);
    expect(r.passed).toBe(true);
    expect(r.transcript).toBe("I'd like cheese pizza");
  });
  it("빈 입력은 불통과", () => {
    expect(judgeAnswer([], g5flex).passed).toBe(false);
    expect(judgeAnswer(["  "], g5flex).passed).toBe(false);
  });
  it("여러 단어 후보(i would)도 묶음으로 처리", () => {
    expect(missingGroups(["i", "would", "like"], { groups: [["i would", "i will"], ["like"]], ordered: true })).toEqual([]);
  });
});
