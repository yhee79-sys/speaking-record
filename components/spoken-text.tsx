import { StressedText } from "./stressed-text";

// 문장을 단어별로 그려, 지금 읽는 단어(active)를 노래방처럼 강조한다.
// 강세(대문자 부분 굵게)와 의미 덩어리("/" 구분선)는 StressedText 규칙 그대로.
// active 번호는 lib/speech/tts.ts의 spokenWords()와 같은 순서("/" 제외).
export function SpokenText({
  text,
  stressed,
  active = -1,
  activeClass = "bg-yellow-200 text-slate-900",
}: {
  text: string;
  stressed: string[];
  active?: number;
  activeClass?: string;
}) {
  let wordIndex = -1;
  return (
    <>
      {text
        .split(/\s+/)
        .filter(Boolean)
        .map((tok, i) => {
          if (tok === "/") {
            return (
              <span key={i} className="mx-1 font-normal opacity-50">
                /{" "}
              </span>
            );
          }
          wordIndex++;
          const on = wordIndex === active;
          return (
            <span key={i}>
              <span className={`rounded-md px-0.5 transition-colors duration-150 ${on ? activeClass : ""}`}>
                <StressedText text={tok} stressed={stressed} />
              </span>{" "}
            </span>
          );
        })}
    </>
  );
}
