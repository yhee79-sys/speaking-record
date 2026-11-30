import { Fragment } from "react";

// 강세 표시: stressed 목록의 단어가 문장에 나오면, 목록에 대문자로 적힌 부분을 굵게.
//   stressed = ["DO", "WEEKend"],  "What did you do last weekend?"
//   → What did you **do** last **week**end?
// 의미 덩어리의 "/"는 연한 색 구분선으로 보여 준다.
export function StressedText({ text, stressed }: { text: string; stressed: string[] }) {
  const map = new Map(stressed.map((s) => [s.toLowerCase(), s]));
  const tokens = text.split(/(\s+)/);

  return (
    <>
      {tokens.map((tok, i) => {
        if (/^\s+$/.test(tok)) return <Fragment key={i}>{tok}</Fragment>;
        if (tok === "/") {
          return (
            <span key={i} className="mx-0.5 font-normal text-sky-300">
              /
            </span>
          );
        }
        const m = tok.match(/^([^A-Za-z']*)([A-Za-z']+)(.*)$/);
        const pattern = m ? map.get(m[2].toLowerCase()) : undefined;
        if (!m || !pattern) return <Fragment key={i}>{tok}</Fragment>;

        const word = m[2];
        const allCaps = pattern === pattern.toUpperCase();
        return (
          <Fragment key={i}>
            {m[1]}
            {allCaps ? (
              <b className="font-extrabold">{word}</b>
            ) : (
              [...word].map((ch, j) =>
                pattern[j] && pattern[j] !== pattern[j].toLowerCase() ? (
                  <b key={j} className="font-extrabold">
                    {ch}
                  </b>
                ) : (
                  <Fragment key={j}>{ch}</Fragment>
                ),
              )
            )}
            {m[3]}
          </Fragment>
        );
      })}
    </>
  );
}
