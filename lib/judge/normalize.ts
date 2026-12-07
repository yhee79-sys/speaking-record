// 학생 발화·예시 대답·필수 단어에 똑같이 적용하는 정규화.
// - 소문자, 굽은 따옴표 → '
// - 축약형 풀기(I'd → i would, I'm → i am …): 필수 단어가 정규화된 형태로 저장돼 있으므로 반드시 같은 규칙
// - 음성인식이 숫자로 적는 경우(2 → two)
// - 문장부호 제거, 남은 '(소유격 등)도 제거
const CONTRACTIONS: Record<string, string> = {
  "i'm": "i am", "i'd": "i would", "i'll": "i will", "i've": "i have",
  "you're": "you are", "you'd": "you would", "you'll": "you will", "you've": "you have",
  "he's": "he is", "she's": "she is", "it's": "it is", "that's": "that is",
  "what's": "what is", "where's": "where is", "there's": "there is", "who's": "who is",
  "how's": "how is", "here's": "here is",
  "he'd": "he would", "she'd": "she would", "he'll": "he will", "she'll": "she will", "it'll": "it will",
  "we're": "we are", "they're": "they are", "we'll": "we will", "they'll": "they will",
  "we'd": "we would", "they'd": "they would", "we've": "we have", "they've": "they have",
  "let's": "let us",
  "don't": "do not", "doesn't": "does not", "didn't": "did not",
  "can't": "can not", "cannot": "can not", "won't": "will not",
  "isn't": "is not", "aren't": "are not", "wasn't": "was not", "weren't": "were not",
  "haven't": "have not", "hasn't": "has not",
  "wouldn't": "would not", "shouldn't": "should not", "couldn't": "could not",
  gonna: "going to", wanna: "want to",
};

const NUMBERS = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty",
];
const TENS: Record<number, string> = { 30: "thirty", 40: "forty", 50: "fifty", 60: "sixty", 70: "seventy", 80: "eighty", 90: "ninety", 100: "one hundred" };

function numberWords(n: number): string | null {
  if (n <= 20) return NUMBERS[n];
  if (TENS[n]) return TENS[n];
  if (n < 100) {
    const t = Math.floor(n / 10) * 10;
    return `${n < 30 ? "twenty" : TENS[t]} ${NUMBERS[n % 10]}`;
  }
  return null;
}

export function normalizeTokens(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[^a-z0-9'\s]/g, " ");
  const out: string[] = [];
  for (let tok of cleaned.split(/\s+/)) {
    tok = tok.replace(/^'+|'+$/g, "");
    if (!tok) continue;
    const expanded = CONTRACTIONS[tok];
    if (expanded) {
      out.push(...expanded.split(" "));
      continue;
    }
    if (/^\d+$/.test(tok)) {
      const w = numberWords(Number(tok));
      if (w) {
        out.push(...w.split(" "));
        continue;
      }
    }
    const bare = tok.replace(/'/g, "");
    if (bare) out.push(bare);
  }
  return out;
}

export const normalizeText = (text: string) => normalizeTokens(text).join(" ");
