import { normalizeTokens } from "./normalize";

// 판정 기준 (PLAN.md C. 모드 1)
export const STRICT_PASS = 0.8; // 엄격: 가장 비슷한 예시 대답과의 일치율(+ 필수 단어 모두)
export const FLEX_FALLBACK_PASS = 0.5; // 유연인데 필수 단어가 없을 때 대신 쓰는 일치율
export const FLEX_MIN_WORDS = 3; // 유연: 너무 짧은 대답(단어 나열) 방지
export const NOVEL_BELOW = 0.8; // 통과했지만 예시 대답과 이만큼 다르면 "새로운 표현"

export type JudgeMode = "strict" | "flexible";
export type RequiredWords = { groups: string[][]; ordered: boolean };

export type JudgeDialogue = {
  judge_mode: JudgeMode;
  model_answers: string[];
  required_words: RequiredWords | null;
};

export type AnswerWord = { text: string; matched: boolean };

export type JudgeResult = {
  passed: boolean;
  score: number; // 가장 비슷한 예시 대답과의 일치율(0~1, 소수 둘째 자리)
  isNovel: boolean;
  transcript: string; // 판정에 쓴 인식 결과(후보 중 하나)
  bestAnswer: string; // 가장 비슷한 예시 대답(원문)
  answerWords: AnswerWord[]; // bestAnswer를 단어별로: 학생이 말했으면 matched
  missedWords: string[]; // bestAnswer에서 학생이 말하지 않은 단어(문장부호 제거)
  missingRequired: string[]; // 충족하지 못한 필수 단어 묶음(첫 후보)
};

// 두 토큰 배열의 LCS 표
function lcsTable(a: string[], b: string[]): number[][] {
  const t = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    }
  }
  return t;
}

// 일치율 = LCS 기반 F1 (말한 단어 중 맞는 비율과 예시 대답 중 말한 비율의 조화평균)
export function similarity(spoken: string[], answer: string[]): number {
  if (!spoken.length || !answer.length) return 0;
  const l = lcsTable(spoken, answer)[0][0];
  if (!l) return 0;
  const p = l / spoken.length;
  const r = l / answer.length;
  return (2 * p * r) / (p + r);
}

// answer 토큰 중 LCS로 맞춘 위치 표시
function matchedMask(spoken: string[], answer: string[]): boolean[] {
  const t = lcsTable(spoken, answer);
  const mask = new Array<boolean>(answer.length).fill(false);
  let i = 0;
  let j = 0;
  while (i < spoken.length && j < answer.length) {
    if (spoken[i] === answer[j]) {
      mask[j] = true;
      i++;
      j++;
    } else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  }
  return mask;
}

const seqAt = (tokens: string[], at: number, seq: string[]) =>
  seq.length > 0 && seq.every((w, k) => tokens[at + k] === w);

// 필수 단어 묶음 충족 여부. 묶음 = 후보 목록(하나만 말하면 됨), 후보는 여러 단어도 가능("i would")
export function missingGroups(tokens: string[], rw: RequiredWords | null): string[][] {
  const groups = (rw?.groups ?? [])
    .map((g) => g.map((alt) => normalizeTokens(alt)).filter((alt) => alt.length > 0))
    .filter((g) => g.length > 0);
  const missing: string[][] = [];
  let pos = 0;
  for (const g of groups) {
    let found = -1;
    let len = 0;
    for (let i = rw?.ordered ? pos : 0; i < tokens.length && found < 0; i++) {
      const alt = g.find((a) => seqAt(tokens, i, a));
      if (alt) {
        found = i;
        len = alt.length;
      }
    }
    if (found < 0) missing.push(g.map((a) => a.join(" ")));
    else if (rw?.ordered) pos = found + len;
  }
  return missing;
}

function judgeOne(spokenText: string, d: JudgeDialogue): JudgeResult {
  const spoken = normalizeTokens(spokenText);
  const answers = d.model_answers.filter((a) => a.trim());

  let best = { text: answers[0] ?? "", tokens: normalizeTokens(answers[0] ?? ""), sim: -1 };
  for (const a of answers) {
    const tokens = normalizeTokens(a);
    const sim = similarity(spoken, tokens);
    if (sim > best.sim) best = { text: a, tokens, sim };
  }
  const sim = Math.max(0, best.sim);

  const hasGroups = (d.required_words?.groups ?? []).some((g) => g.some((w) => w.trim()));
  const missing = missingGroups(spoken, d.required_words);

  let passed: boolean;
  if (!spoken.length) passed = false;
  // 엄격: 일치율 0.8 이상 + 필수 단어(예: cheese, pizza)가 모두 들어가야 통과.
  // 일치율만 올리면 음성인식의 작은 오류(관사 누락 등)에도 떨어지므로, 핵심 단어로 정확성을 확인한다.
  else if (d.judge_mode === "strict") passed = sim >= STRICT_PASS && missing.length === 0;
  else if (hasGroups) passed = missing.length === 0 && spoken.length >= FLEX_MIN_WORDS;
  else passed = sim >= FLEX_FALLBACK_PASS;

  // 예시 대답을 화면 단어 단위로 나눠, 각 단어(정규화하면 여러 토큰일 수 있음)가 모두 맞았는지 표시
  const mask = matchedMask(spoken, best.tokens);
  const answerWords: AnswerWord[] = [];
  let k = 0;
  for (const word of best.text.split(/\s+/).filter(Boolean)) {
    const n = normalizeTokens(word).length;
    const matched = n === 0 ? true : mask.slice(k, k + n).every(Boolean);
    answerWords.push({ text: word, matched });
    k += n;
  }

  return {
    passed,
    score: Math.round(sim * 100) / 100,
    isNovel: passed && sim < NOVEL_BELOW,
    transcript: spokenText.trim(),
    bestAnswer: best.text,
    answerWords,
    missedWords: answerWords
      .filter((w) => !w.matched)
      .map((w) => w.text.replace(/[^A-Za-z0-9'’]/g, ""))
      .filter(Boolean),
    missingRequired: missing.map((g) => g[0]),
  };
}

// 음성인식 후보 여러 개 중 가장 좋은 것으로 판정(통과한 후보 우선, 그다음 일치율)
export function judgeAnswer(candidates: string[], d: JudgeDialogue): JudgeResult {
  const list = candidates.map((c) => c.trim()).filter(Boolean);
  if (!list.length) return judgeOne("", d);
  let best: JudgeResult | null = null;
  for (const c of list) {
    const r = judgeOne(c, d);
    if (!best || (r.passed && !best.passed) || (r.passed === best.passed && r.score > best.score)) best = r;
  }
  return best!;
}
