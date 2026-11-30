"use client";

import { useState, useTransition } from "react";
import {
  DEFAULT_ICON,
  ICON_CHOICES,
  formatRequiredWords,
  parseList,
  parseRequiredWords,
  parseStressed,
  validateDialogue,
  type DialogueInput,
  type DialogueRow,
  type JudgeMode,
} from "@/lib/dialogues/format";
import { StressedText } from "@/components/stressed-text";
import { saveDialogue } from "./actions";

const lines = (arr: string[]) => arr.join("\n");

export function DialogueEditor({
  unitId,
  unitTitle,
  dialogue,
  onClose,
}: {
  unitId: string;
  unitTitle: string;
  dialogue: DialogueRow | null;
  onClose: () => void;
}) {
  const d = dialogue;
  const [questionEn, setQuestionEn] = useState(d?.question_en ?? "");
  const [questionKo, setQuestionKo] = useState(d?.question_ko ?? "");
  // 질문 자체는 저장할 때 자동으로 맨 앞에 들어가므로 편집 칸에서는 뺀다
  const [variants, setVariants] = useState(lines((d?.question_variants ?? []).filter((v) => v !== d?.question_en)));
  const [models, setModels] = useState(lines(d?.model_answers ?? []));
  const [mode, setMode] = useState<JudgeMode>(d?.judge_mode ?? "flexible");
  const [required, setRequired] = useState(formatRequiredWords(d?.required_words));
  const [ordered, setOrdered] = useState(d?.required_words?.ordered ?? true);
  const [appAnswers, setAppAnswers] = useState(lines(d?.app_answers ?? []));
  const [hintKo, setHintKo] = useState(d?.hint_ko ?? "");
  const [icon, setIcon] = useState(d?.icon ?? DEFAULT_ICON);
  const [frame, setFrame] = useState(d?.answer_frame ?? "");
  const [stressed, setStressed] = useState((d?.stressed_words ?? []).join(", "));
  const [chunked, setChunked] = useState(d?.chunked_answer ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const stressedList = parseStressed(stressed);
  const modelList = parseList(models);

  function build(): DialogueInput {
    return {
      question_en: questionEn,
      question_ko: questionKo,
      question_variants: parseList(variants),
      model_answers: modelList,
      required_words: parseRequiredWords(required, ordered),
      judge_mode: mode,
      app_answers: parseList(appAnswers),
      hint_ko: hintKo,
      icon,
      answer_frame: frame,
      stressed_words: stressedList,
      chunked_answer: chunked,
    };
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const input = build();
    const v = validateDialogue(input);
    if (!v.ok) {
      setErrors(v.errors);
      return;
    }
    if (mode === "flexible" && !v.value.required_words.groups.length) {
      if (!confirm("유연 판정인데 필수 단어가 비어 있어요.\n이 경우 예시 대답과 절반 이상 비슷하면 통과로 처리합니다. 저장할까요?")) return;
    }
    setErrors([]);
    startTransition(async () => {
      const r = await saveDialogue(d?.id ?? null, unitId, input);
      if (r.ok) onClose();
      else setErrors([r.error]);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 sm:p-8">
      <form onSubmit={submit} className="w-full max-w-3xl rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center gap-3 rounded-t-2xl border-b border-slate-200 bg-white px-6 py-4">
          <h2 className="text-lg font-bold">{d ? "대화 세트 편집" : "새 대화 세트"}</h2>
          <span className="truncate text-sm text-slate-500">{unitTitle}</span>
          <button type="button" onClick={onClose} className="ml-auto rounded-lg px-3 py-1.5 text-slate-500 hover:bg-slate-100">
            닫기
          </button>
        </div>

        <div className="space-y-8 px-6 py-6">
          {/* 1. 질문 */}
          <Section title="① 질문">
            <Field label="질문 (영어)" required>
              <input value={questionEn} onChange={(e) => setQuestionEn(e.target.value)} placeholder="What did you do last weekend?" className={input} />
            </Field>
            <Field label="한국어 뜻">
              <input value={questionKo} onChange={(e) => setQuestionKo(e.target.value)} placeholder="지난 주말에 무엇을 했니?" className={input} />
            </Field>
            <Field label="질문의 다른 표현" help="학생이 질문하기(모드 2)에서 이렇게 물어도 알아듣게 합니다. 한 줄에 하나. 위 질문은 자동 포함돼요.">
              <textarea value={variants} onChange={(e) => setVariants(e.target.value)} rows={2} placeholder={"What did you do on the weekend?\nWhat did you do over the weekend?"} className={input} />
            </Field>
          </Section>

          {/* 2. 대답과 판정 */}
          <Section title="② 학생 대답과 판정">
            <Field label="예시 대답" required help="한 줄에 하나. 엄격 판정은 이 중 가장 비슷한 문장과 비교해요.">
              <textarea value={models} onChange={(e) => setModels(e.target.value)} rows={3} placeholder={"I played soccer.\nI visited my grandma."} className={input} />
            </Field>

            <div>
              <div className="text-sm font-semibold text-slate-700">판정 방식</div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <ModeCard
                  active={mode === "flexible"}
                  onClick={() => setMode("flexible")}
                  title="유연 (기본)"
                  color="emerald"
                  desc="필수 단어와 문장 틀만 지키면 통과. 예시에 없는 내용도 인정하고 '새로운 표현'으로 기록해요."
                />
                <ModeCard
                  active={mode === "strict"}
                  onClick={() => setMode("strict")}
                  title="엄격"
                  color="rose"
                  desc="가장 비슷한 예시 대답과 80% 이상 일치해야 통과. 인사말처럼 정해진 표현에 알맞아요."
                />
              </div>
            </div>

            <Field
              label="필수 단어·표현"
              help={'한 줄이 한 묶음이고, 묶음마다 쉼표로 나열한 단어 중 하나는 꼭 말해야 해요. 예) 1줄: I / 2줄: played, visited, went, watched  → "I"와 과거형 동사 하나'}
            >
              <textarea value={required} onChange={(e) => setRequired(e.target.value)} rows={3} placeholder={"I\nplayed, visited, went, watched, made, ate"} className={`${input} font-mono`} />
              <label className="mt-2 flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" checked={ordered} onChange={(e) => setOrdered(e.target.checked)} />
                묶음 순서대로 말해야 함 (문장 틀: 위 줄 → 아래 줄 순서)
              </label>
            </Field>
          </Section>

          {/* 3. 앱의 대답 */}
          <Section title="③ 앱의 대답">
            <Field label="앱의 대답" help="학생이 질문했을 때(모드 2) 앱이 무작위로 하나 골라 말해요. 비우면 예시 대답을 씁니다. 한 줄에 하나.">
              <textarea value={appAnswers} onChange={(e) => setAppAnswers(e.target.value)} rows={3} placeholder={"I went camping with my family.\nI watched a movie with my friends."} className={input} />
            </Field>
          </Section>

          {/* 4. 힌트와 표시 */}
          <Section title="④ 힌트와 화면 표시">
            <Field label="상황 힌트 (한국어)" help="질문하기(모드 2)에서 학생에게 보여 주는 안내예요.">
              <input value={hintKo} onChange={(e) => setHintKo(e.target.value)} placeholder="친구에게 지난 주말에 무엇을 했는지 물어보세요." className={input} />
            </Field>

            <Field label="상황 그림" help="이모지를 고르거나 직접 붙여 넣으세요.">
              <div className="flex items-center gap-3">
                <input value={icon} onChange={(e) => setIcon(e.target.value)} className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-center text-2xl" />
                <div className="flex flex-wrap gap-1">
                  {ICON_CHOICES.map((ic) => (
                    <button
                      type="button"
                      key={ic}
                      onClick={() => setIcon(ic)}
                      className={`h-9 w-9 rounded-lg text-xl ${icon === ic ? "bg-sky-100 ring-2 ring-sky-400" : "hover:bg-slate-100"}`}
                    >
                      {ic}
                    </button>
                  ))}
                </div>
              </div>
            </Field>

            <Field label="문장 틀" help="힌트 3단계에서 보여 줄 빈칸 문장. 빈칸은 ____ 로 적어요.">
              <input value={frame} onChange={(e) => setFrame(e.target.value)} placeholder="I ____ last weekend." className={input} />
            </Field>

            <Field label="강세 단어" help="쉼표로 구분. 대문자로 적은 부분이 굵게 표시돼요. 예) DO, WEEKend, PLAYED">
              <input value={stressed} onChange={(e) => setStressed(e.target.value)} placeholder="DO, WEEKend" className={`${input} font-mono`} />
            </Field>

            <Field label="의미 덩어리" help="예시 대답을 / 로 끊어 적어요. 학생 화면에서 끊어 읽기로 보여 줍니다.">
              <input value={chunked} onChange={(e) => setChunked(e.target.value)} placeholder="I played soccer / with my friends." className={input} />
            </Field>

            {/* 미리보기 */}
            <div className="rounded-xl bg-sky-50 p-4">
              <div className="text-xs font-semibold text-sky-700">미리보기 (강세·끊어 읽기)</div>
              <div className="mt-2 flex items-start gap-3">
                <span className="text-3xl">{icon || DEFAULT_ICON}</span>
                <div className="space-y-1 text-[22px] leading-snug text-slate-800">
                  <div>
                    {questionEn ? <StressedText text={questionEn} stressed={stressedList} /> : <span className="text-slate-300">질문</span>}
                  </div>
                  <div className="text-emerald-800">
                    {chunked || modelList[0] ? (
                      <StressedText text={chunked || modelList[0]} stressed={stressedList} />
                    ) : (
                      <span className="text-slate-300">대답</span>
                    )}
                  </div>
                  {frame && <div className="text-base text-slate-500">틀: {frame}</div>}
                </div>
              </div>
            </div>
          </Section>
        </div>

        <div className="sticky bottom-0 flex items-center gap-3 rounded-b-2xl border-t border-slate-200 bg-white px-6 py-4">
          {errors.length > 0 && (
            <ul role="alert" className="mr-auto text-sm text-amber-800">
              {errors.map((e) => (
                <li key={e}>⚠️ {e}</li>
              ))}
            </ul>
          )}
          <div className="ml-auto flex gap-2">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 font-medium text-slate-600 hover:bg-slate-100">
              취소
            </button>
            <button type="submit" disabled={pending} className="rounded-lg bg-sky-600 px-6 py-2 font-semibold text-white hover:bg-sky-700 disabled:opacity-60">
              {pending ? "저장 중…" : "저장"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

const input = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-200";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-3 font-bold text-slate-900">{title}</h3>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function Field({ label, help, required, children }: { label: string; help?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <span className="text-sm font-semibold text-slate-700">
        {label}
        {required && <span className="ml-1 text-rose-500">*</span>}
      </span>
      {help && <span className="block text-xs text-slate-500">{help}</span>}
      {children}
    </div>
  );
}

function ModeCard({ active, onClick, title, desc, color }: { active: boolean; onClick: () => void; title: string; desc: string; color: "emerald" | "rose" }) {
  const on = color === "emerald" ? "border-emerald-500 bg-emerald-50" : "border-rose-400 bg-rose-50";
  return (
    <button type="button" onClick={onClick} className={`rounded-xl border-2 p-3 text-left ${active ? on : "border-slate-200 hover:border-slate-300"}`}>
      <div className="font-semibold">{active ? "● " : "○ "}{title}</div>
      <div className="mt-1 text-xs text-slate-600">{desc}</div>
    </button>
  );
}
