"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type ClassItem = { id: string; code: string; grade: number; open: boolean };
type Step = "class" | "number" | "code";

const POLL_MS = 10_000;
const NUMBERS = Array.from({ length: 30 }, (_, i) => i + 1);

// 학생 로그인: 반 선택(열린 반만) → 번호 → 4자리 코드
// 공용 태블릿이므로 아무것도 기기에 저장하지 않는다.
export function StudentEntry() {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassItem[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [step, setStep] = useState<Step>("class");
  const [cls, setCls] = useState<ClassItem | null>(null);
  const [no, setNo] = useState<number | null>(null);
  const [code, setCode] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadClasses = useCallback(async () => {
    try {
      const res = await fetch("/api/public/open-classes", { cache: "no-store" });
      const json = await res.json();
      if (!json.ok) throw new Error();
      setClasses(json.classes);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  // 반 목록을 10초마다 새로 받아 선생님이 연 반이 곧바로 활성화되게 한다
  useEffect(() => {
    const first = setTimeout(loadClasses, 0);
    const id = setInterval(loadClasses, POLL_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [loadClasses]);

  const submit = useCallback(
    async (fullCode: string) => {
      if (!cls || !no) return;
      setBusy(true);
      setMessage(null);
      try {
        const res = await fetch("/api/student/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ classId: cls.id, studentNo: no, code: fullCode }),
        });
        const json = await res.json();
        if (json.ok) {
          router.replace("/student");
          return;
        }
        setCode("");
        setMessage(json.message ?? "다시 해 볼까요?");
        setShake(true);
        setTimeout(() => setShake(false), 500);
        if (json.code === "no_session") {
          setStep("class");
          loadClasses();
        }
      } catch {
        setCode("");
        setMessage("인터넷 연결을 확인해 주세요.");
      } finally {
        setBusy(false);
      }
    },
    [cls, no, router, loadClasses],
  );

  const press = useCallback(
    (d: string) => {
      if (busy || code.length >= 4) return;
      const next = code + d;
      setCode(next);
      setMessage(null);
      if (next.length === 4) submit(next);
    },
    [busy, code, submit],
  );

  // PC에서는 키보드 숫자로도 입력 (숫자, 숫자패드, Backspace, Esc)
  useEffect(() => {
    if (step !== "code") return;
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const digit = /^[0-9]$/.test(e.key) ? e.key : /^Numpad[0-9]$/.test(e.code) ? e.code.slice(-1) : null;
      if (digit) {
        e.preventDefault();
        press(digit);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        if (!busy) setCode((c) => c.slice(0, -1));
      } else if (e.key === "Escape") {
        if (!busy) setCode("");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, press, busy]);

  const anyOpen = classes?.some((c) => c.open) ?? false;

  return (
    <main className="flex flex-1 flex-col items-center bg-gradient-to-b from-sky-50 to-emerald-50 px-4 py-8">
      <header className="text-center">
        <div className="text-5xl">🎤</div>
        <h1 className="mt-2 text-3xl font-extrabold text-sky-900">말하기 성장 기록장</h1>
      </header>

      {/* 1. 반 선택 */}
      {step === "class" && (
        <section className="mt-8 w-full max-w-3xl">
          <h2 className="text-center text-2xl font-bold text-slate-800">우리 반을 골라요</h2>
          {classes && !anyOpen && (
            <p className="mx-auto mt-4 max-w-md rounded-2xl bg-white/80 px-6 py-4 text-center text-lg text-slate-700 shadow-sm">
              🕒 선생님이 수업을 열면 참여할 수 있어요.
            </p>
          )}
          {loadError && (
            <p className="mt-4 text-center text-amber-700">반 목록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>
          )}
          {!classes && !loadError && <p className="mt-6 text-center text-slate-500">불러오는 중…</p>}
          {classes &&
            [5, 6].map((grade) => (
              <div key={grade} className="mt-6">
                <div className="mb-2 text-center text-sm font-semibold text-slate-500">{grade}학년</div>
                <div className="flex flex-wrap justify-center gap-3">
                  {classes
                    .filter((c) => c.grade === grade)
                    .map((c) => (
                      <button
                        key={c.id}
                        disabled={!c.open}
                        onClick={() => {
                          setCls(c);
                          setNo(null);
                          setCode("");
                          setMessage(null);
                          setStep("number");
                        }}
                        className={`h-20 w-28 rounded-3xl text-2xl font-extrabold shadow-sm transition active:scale-95 ${
                          c.open
                            ? "bg-sky-500 text-white ring-4 ring-sky-200 hover:bg-sky-600"
                            : "cursor-not-allowed bg-slate-200 text-slate-400"
                        }`}
                      >
                        {c.code}
                      </button>
                    ))}
                </div>
              </div>
            ))}
        </section>
      )}

      {/* 2. 번호 선택 */}
      {step === "number" && cls && (
        <section className="mt-8 w-full max-w-2xl">
          <BackButton onClick={() => setStep("class")} />
          <h2 className="text-center text-2xl font-bold text-slate-800">
            <span className="text-sky-700">{cls.code}반</span> 몇 번이에요?
          </h2>
          <div className="mt-6 grid grid-cols-5 gap-3 sm:grid-cols-6">
            {NUMBERS.map((n) => (
              <button
                key={n}
                onClick={() => {
                  setNo(n);
                  setCode("");
                  setMessage(null);
                  setStep("code");
                }}
                className="h-16 rounded-2xl bg-white text-2xl font-bold text-slate-800 shadow-sm ring-2 ring-slate-200 hover:ring-sky-400 active:scale-95"
              >
                {n}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 3. 코드 입력 */}
      {step === "code" && cls && no && (
        <section className="mt-8 w-full max-w-sm">
          <BackButton onClick={() => setStep("number")} />
          <h2 className="text-center text-2xl font-bold text-slate-800">
            <span className="text-sky-700">
              {cls.code}반 {no}번
            </span>
            <br />
            비밀 코드 4자리
          </h2>
          <p className="mt-1 hidden text-center text-sm text-slate-400 lg:block">키보드 숫자로도 입력할 수 있어요</p>
          <div className={`mt-6 flex justify-center gap-4 ${shake ? "animate-[shake_0.4s]" : ""}`}>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`flex h-16 w-14 items-center justify-center rounded-2xl text-3xl font-bold ${
                  i < code.length ? "bg-sky-500 text-white" : "bg-white ring-2 ring-slate-200"
                }`}
              >
                {i < code.length ? "●" : ""}
              </div>
            ))}
          </div>
          <p className="mt-4 min-h-7 text-center text-lg font-semibold text-amber-700" role="alert">
            {busy ? "확인하는 중…" : message}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-3">
            {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
              <KeyButton key={d} onClick={() => press(d)} disabled={busy}>
                {d}
              </KeyButton>
            ))}
            <KeyButton onClick={() => setCode((c) => c.slice(0, -1))} disabled={busy} muted>
              ⌫
            </KeyButton>
            <KeyButton onClick={() => press("0")} disabled={busy}>
              0
            </KeyButton>
            <KeyButton onClick={() => setCode("")} disabled={busy} muted>
              지우기
            </KeyButton>
          </div>
        </section>
      )}
    </main>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="mb-4 flex h-12 items-center rounded-full bg-white/80 px-5 text-lg font-semibold text-slate-600 shadow-sm active:scale-95"
    >
      ← 뒤로
    </button>
  );
}

function KeyButton({
  children,
  onClick,
  disabled,
  muted,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  muted?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`h-18 rounded-2xl text-3xl font-bold shadow-sm active:scale-95 disabled:opacity-50 ${
        muted ? "bg-slate-100 text-xl text-slate-600" : "bg-white text-slate-800 ring-2 ring-slate-200"
      }`}
    >
      {children}
    </button>
  );
}
