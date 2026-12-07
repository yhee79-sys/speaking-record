import { normalizeText } from "@/lib/judge/normalize";
// 대화 세트 입력값 해석·검사 (교사 화면과 서버 양쪽에서 사용하는 순수 함수)

export type JudgeMode = "strict" | "flexible";

export type RequiredWords = {
  groups: string[][]; // 각 그룹에서 최소 1단어가 나와야 함
  ordered: boolean; // 그룹 순서대로 나와야 하는가
};

export type DialogueInput = {
  question_en: string;
  question_ko: string;
  question_variants: string[];
  model_answers: string[];
  required_words: RequiredWords;
  judge_mode: JudgeMode;
  app_answers: string[];
  hint_ko: string;
  icon: string;
  answer_frame: string;
  stressed_words: string[];
  chunked_answer: string;
};

export type DialogueRow = DialogueInput & {
  id: string;
  unit_id: string;
  sort_order: number;
};

export const DEFAULT_ICON = "💬";

export const ICON_CHOICES = [
  "💬", "⚽", "🏀", "🏠", "👵", "👴", "👨‍👩‍👧", "🐶", "🐱", "🍕", "🍎", "🍦",
  "🎂", "🎵", "🎨", "📚", "✏️", "🏫", "🚌", "🚲", "🌏", "🗺️", "🏖️", "⛺",
  "🎬", "🎮", "🛒", "🏥", "☀️", "🌧️", "❄️", "😊", "😢", "🤝", "⏰", "📅",
];

// "a | b | c" 또는 줄바꿈으로 구분된 목록 → 배열 (빈 값 제거, 중복 제거)
export function parseList(text: string, separators: RegExp = /\r?\n|\|/): string[] {
  const out: string[] = [];
  for (const raw of text.split(separators)) {
    const v = raw.trim();
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

// 강세 단어: 쉼표·공백·| 로 구분. 대소문자는 그대로 둔다(대문자 부분이 강세)
export function parseStressed(text: string): string[] {
  return parseList(text, /[\s,|]+/);
}

// 필수 단어 입력 형식
//  - 그룹 구분: 줄바꿈 또는 "/"
//  - 그룹 안 단어 구분: 쉼표 또는 "|"
//  예) "I / played, visited, went"  →  [["i"], ["played","visited","went"]]
//  예) "I'd like"  →  [["i would like"]]  (여러 단어 후보는 판정에서 연속된 단어로 확인)
export function parseRequiredWords(text: string, ordered = true): RequiredWords {
  const groups: string[][] = [];
  for (const line of text.split(/\r?\n|\//)) {
    // 판정과 같은 정규화(축약형 풀기·소문자·문장부호 제거)로 저장: "I'd" → "i would"
    const words = [...new Set(parseList(line, /[,|]/).map(normalizeText).filter(Boolean))];
    if (words.length) groups.push(words);
  }
  return { groups, ordered };
}

export function formatRequiredWords(rw: RequiredWords | null | undefined): string {
  if (!rw?.groups?.length) return "";
  return rw.groups.map((g) => g.join(", ")).join("\n");
}

export function parseJudgeMode(text: string): JudgeMode | null {
  const v = text.trim().toLowerCase();
  if (!v || v === "유연" || v === "flexible") return "flexible";
  if (v === "엄격" || v === "strict") return "strict";
  return null;
}

export type ValidationResult =
  | { ok: true; value: DialogueInput }
  | { ok: false; errors: string[] };

// 저장 전 정리·검사. 앱의 대답이 비어 있으면 예시 대답을 그대로 쓴다.
export function validateDialogue(input: DialogueInput): ValidationResult {
  const errors: string[] = [];
  const value: DialogueInput = {
    question_en: input.question_en.trim(),
    question_ko: input.question_ko.trim(),
    question_variants: clean(input.question_variants),
    model_answers: clean(input.model_answers),
    required_words: {
      groups: (input.required_words?.groups ?? [])
        .map((g) => clean(g.map((w) => w.toLowerCase())))
        .filter((g) => g.length),
      ordered: input.required_words?.ordered ?? true,
    },
    judge_mode: input.judge_mode === "strict" ? "strict" : "flexible",
    app_answers: clean(input.app_answers),
    hint_ko: input.hint_ko.trim(),
    icon: input.icon.trim() || DEFAULT_ICON,
    answer_frame: input.answer_frame.trim(),
    stressed_words: clean(input.stressed_words),
    chunked_answer: input.chunked_answer.trim(),
  };

  if (!value.question_en) errors.push("질문(영어)을 입력하세요.");
  if (!value.model_answers.length) errors.push("예시 대답을 1개 이상 입력하세요.");
  if (!value.app_answers.length) value.app_answers = [...value.model_answers];
  // 질문 자체도 '다른 표현' 목록 맨 앞에 포함(모드 2 인식용)
  if (value.question_en && !value.question_variants.includes(value.question_en)) {
    value.question_variants.unshift(value.question_en);
  }
  if (value.icon.length > 16) errors.push("상황 그림은 이모지 1개로 입력하세요.");

  return errors.length ? { ok: false, errors } : { ok: true, value };
}

function clean(arr: string[] | null | undefined): string[] {
  return parseList((arr ?? []).join("\n"), /\r?\n/);
}

// ---------------------------------------------------------------------
// 엑셀 붙여넣기 (탭 구분, 엑셀의 따옴표 처리 포함)
// ---------------------------------------------------------------------
export const PASTE_COLUMNS = [
  "질문(영어)",
  "한국어 뜻",
  "질문 다른 표현",
  "예시 대답",
  "필수 단어",
  "판정 방식",
  "앱의 대답",
  "상황 힌트",
  "상황 그림",
  "문장 틀",
  "강세 단어",
  "의미 덩어리",
] as const;

export const PASTE_EXAMPLE_ROWS = [
  [
    "What did you do last weekend?",
    "지난 주말에 무엇을 했니?",
    "What did you do on the weekend? | What did you do over the weekend?",
    "I played soccer. | I visited my grandma.",
    "I / played, visited, went, watched",
    "유연",
    "I went camping with my family. | I watched a movie.",
    "친구에게 지난 주말에 무엇을 했는지 물어보세요.",
    "⚽",
    "I ____ last weekend.",
    "DO, WEEKend",
    "I played soccer / with my friends.",
  ],
];

// 탭 구분 텍스트 → 2차원 배열. 엑셀은 줄바꿈·탭이 든 칸을 "..."로 감싸고 " 를 ""로 쓴다.
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const s = text.replace(/\r\n?/g, "\n");

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === "") {
      inQuotes = true;
    } else if (ch === "\t") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export type PasteRowResult = {
  line: number; // 붙여넣은 내용에서의 줄 번호(1부터)
  ok: boolean;
  value?: DialogueInput;
  errors: string[];
};

export function parsePastedDialogues(text: string): PasteRowResult[] {
  const rows = parseTsv(text);
  const results: PasteRowResult[] = [];

  rows.forEach((cells, idx) => {
    // 머리글 줄은 건너뛴다
    if (idx === 0 && /질문/.test(cells[0] ?? "")) return;

    const c = (i: number) => (cells[i] ?? "").trim();
    const errors: string[] = [];
    const mode = parseJudgeMode(c(5));
    if (!mode) errors.push(`판정 방식 "${c(5)}"을(를) 알 수 없어요(엄격/유연).`);

    const r = validateDialogue({
      question_en: c(0),
      question_ko: c(1),
      question_variants: parseList(c(2)),
      model_answers: parseList(c(3)),
      required_words: parseRequiredWords(c(4)),
      judge_mode: mode ?? "flexible",
      app_answers: parseList(c(6)),
      hint_ko: c(7),
      icon: c(8),
      answer_frame: c(9),
      stressed_words: parseStressed(c(10)),
      chunked_answer: c(11),
    });

    if (!r.ok) errors.push(...r.errors);
    results.push({
      line: idx + 1,
      ok: errors.length === 0,
      value: r.ok ? r.value : undefined,
      errors,
    });
  });

  return results;
}

export function exampleTsv(): string {
  return [PASTE_COLUMNS.join("\t"), ...PASTE_EXAMPLE_ROWS.map((r) => r.join("\t"))].join("\n");
}
