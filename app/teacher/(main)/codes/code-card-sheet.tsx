import type { CodeCard } from "@/lib/types";

// A4 한 장(210×297mm, 여백 10mm) 안에 3열 × 10행 = 최대 30장.
// 점선을 따라 잘라 학생에게 나눠 준다.
export function CodeCardSheet({ cards }: { cards: CodeCard[] }) {
  return (
    <div className="print-sheet mx-auto bg-white" style={{ width: "190mm", minHeight: "277mm" }}>
      <div
        className="grid"
        style={{ gridTemplateColumns: "repeat(3, 1fr)", gridAutoRows: "27.7mm" }}
      >
        {cards.map((c) => (
          <div
            key={`${c.classCode}-${c.studentNo}`}
            className="flex flex-col items-center justify-center border border-dashed border-slate-400"
          >
            <div className="text-[9pt] text-slate-500">🎤 말하기 성장 기록장</div>
            <div className="text-[13pt] font-bold text-slate-900">
              {c.classCode}반 {c.studentNo}번
            </div>
            <div className="font-mono text-[20pt] font-bold tracking-[0.35em] text-slate-900">
              {c.code}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
