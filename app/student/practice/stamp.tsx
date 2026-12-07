// 도장: 대답 화면(크게), 단원 지도·마무리 화면(작게)에서 같은 모양. 점수는 보여 주지 않는다.
export function Stamp({ size = "sm" }: { size?: "sm" | "lg" }) {
  const big = size === "lg";
  return (
    <span
      aria-label="도장"
      className={`inline-flex rotate-[-10deg] flex-col items-center justify-center rounded-full border-4 border-double border-amber-500 bg-amber-50/95 font-extrabold text-amber-600 shadow ${
        big ? "h-32 w-32 text-xl" : "h-14 w-14 text-[10px]"
      }`}
    >
      <span className={big ? "text-4xl" : "text-xl leading-none"}>⭐</span>
      <span>Great!</span>
    </span>
  );
}
