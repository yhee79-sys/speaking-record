"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ClassRow, TaskRow, UnitRow } from "@/lib/types";
import type { OpenSession } from "@/lib/teacher/sessions";
import { Countdown } from "@/components/countdown";
import { closeSession, openSession, type OpenSessionInput } from "./session-actions";

const REFRESH_MS = 15_000; // 접속 인원·남은 시간 갱신 주기

export function SessionBoard({
  classes,
  units,
  tasks,
  openSessions,
}: {
  classes: ClassRow[];
  units: UnitRow[];
  tasks: TaskRow[];
  openSessions: OpenSession[];
}) {
  const router = useRouter();
  const [dialogClass, setDialogClass] = useState<ClassRow | null>(null);

  // 화면을 켜 두면 주기적으로 서버 값을 다시 받는다(접속 인원, 자동 종료 반영)
  useEffect(() => {
    const id = setInterval(() => router.refresh(), REFRESH_MS);
    return () => clearInterval(id);
  }, [router]);
  const refreshNow = useCallback(() => router.refresh(), [router]);

  return (
    <div className="mt-6 space-y-6">
      {([5, 6] as const).map((grade) => (
        <section key={grade}>
          <h2 className="mb-2 text-sm font-semibold text-slate-500">{grade}학년</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {classes
              .filter((c) => c.grade === grade)
              .map((c) => (
                <ClassCard
                  key={c.id}
                  cls={c}
                  session={openSessions.find((s) => s.class_id === c.id) ?? null}
                  onOpen={() => setDialogClass(c)}
                  onExpire={refreshNow}
                />
              ))}
          </div>
        </section>
      ))}

      {dialogClass && (
        <OpenDialog
          cls={dialogClass}
          units={units.filter((u) => u.grade === dialogClass.grade)}
          tasks={tasks.filter((t) => t.grade === dialogClass.grade)}
          onClose={() => setDialogClass(null)}
        />
      )}
    </div>
  );
}

function ClassCard({
  cls,
  session,
  onOpen,
  onExpire,
}: {
  cls: ClassRow;
  session: OpenSession | null;
  onOpen: () => void;
  onExpire: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function stop() {
    if (!session) return;
    if (!confirm(`${cls.code}반 세션을 지금 종료할까요?\n접속 중인 학생 화면은 "수업이 끝났어요" 안내 후 로그아웃됩니다.`)) return;
    startTransition(async () => {
      const r = await closeSession(session.id);
      setError(r.ok ? null : r.error);
    });
  }

  if (!session) {
    return (
      <div className="flex flex-col rounded-2xl border-2 border-slate-200 bg-white p-4">
        <div className="text-lg font-bold text-slate-800">{cls.code}반</div>
        <div className="mt-1 flex-1 text-sm text-slate-400">닫힘</div>
        <button
          onClick={onOpen}
          className="mt-3 rounded-lg bg-sky-600 py-2 font-semibold text-white hover:bg-sky-700"
        >
          열기
        </button>
      </div>
    );
  }

  const assess = session.kind === "assessment";
  return (
    <div
      className={`flex flex-col rounded-2xl border-[3px] p-4 shadow-sm ${
        assess ? "border-violet-500 bg-violet-50" : "border-sky-500 bg-sky-50"
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-lg font-bold text-slate-900">{cls.code}반</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs font-bold text-white ${assess ? "bg-violet-600" : "bg-sky-600"}`}
        >
          {assess ? "평가" : "연습"}
        </span>
      </div>
      <div className="mt-1 line-clamp-2 text-xs text-slate-600" title={session.unit_title}>
        {session.unit_title}
      </div>
      {session.task_title && (
        <div className="line-clamp-1 text-xs text-violet-700" title={session.task_title}>
          📝 {session.task_title}
        </div>
      )}
      <div className="mt-2 text-2xl font-bold text-slate-900">
        <Countdown
          key={`${session.id}-${session.remaining_seconds}`}
          seconds={session.remaining_seconds}
          onEnd={onExpire}
        />
      </div>
      <div className="text-xs text-slate-600">
        현재 접속 <b>{session.active_count}</b>명 · 참여 {session.joined_count}명
      </div>
      {error && <p className="mt-1 text-xs text-amber-700">{error}</p>}
      <button
        onClick={stop}
        disabled={pending}
        className="mt-3 rounded-lg border border-slate-300 bg-white py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
      >
        {pending ? "종료 중…" : "지금 종료"}
      </button>
    </div>
  );
}

const MINUTE_PRESETS = [20, 40, 80];

function OpenDialog({
  cls,
  units,
  tasks,
  onClose,
}: {
  cls: ClassRow;
  units: UnitRow[];
  tasks: TaskRow[];
  onClose: () => void;
}) {
  const [kind, setKind] = useState<OpenSessionInput["kind"]>("practice");
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [taskId, setTaskId] = useState<string>(
    () => tasks.find((t) => t.unit_id === units[0]?.id)?.id ?? tasks[0]?.id ?? "",
  );
  const [minutes, setMinutes] = useState(40);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function changeUnit(id: string) {
    setUnitId(id);
    // 그 단원에 연결된 평가 과제가 있으면 자동으로 골라 준다
    const match = tasks.find((t) => t.unit_id === id);
    if (match) setTaskId(match.id);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const r = await openSession({
        classId: cls.id,
        kind,
        unitId,
        taskId: kind === "assessment" ? taskId || null : null,
        minutes,
      });
      if (r.ok) onClose();
      else setError(r.error);
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md space-y-5 rounded-2xl bg-white p-6 shadow-xl"
      >
        <h2 className="text-lg font-bold">{cls.code}반 세션 열기</h2>

        <fieldset>
          <legend className="text-sm font-semibold text-slate-700">종류</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ["practice", "연습", "sky"],
                ["assessment", "평가", "violet"],
              ] as const
            ).map(([value, label, color]) => (
              <label
                key={value}
                className={`cursor-pointer rounded-xl border-2 py-3 text-center font-semibold ${
                  kind === value
                    ? color === "sky"
                      ? "border-sky-500 bg-sky-50 text-sky-800"
                      : "border-violet-500 bg-violet-50 text-violet-800"
                    : "border-slate-200 text-slate-500"
                }`}
              >
                <input
                  type="radio"
                  name="kind"
                  value={value}
                  checked={kind === value}
                  onChange={() => setKind(value)}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="block">
          <span className="text-sm font-semibold text-slate-700">단원</span>
          {units.length ? (
            <select
              value={unitId}
              onChange={(e) => changeUnit(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </select>
          ) : (
            <p className="mt-1 text-sm text-amber-700">{cls.grade}학년 단원이 없습니다. 먼저 단원을 등록하세요.</p>
          )}
        </label>

        {kind === "assessment" && (
          <label className="block">
            <span className="text-sm font-semibold text-slate-700">평가 과제</span>
            {tasks.length ? (
              <select
                value={taskId}
                onChange={(e) => setTaskId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            ) : (
              <p className="mt-1 text-sm text-amber-700">
                {cls.grade}학년 평가 과제가 없습니다. 먼저 평가 과제를 등록하세요.
              </p>
            )}
          </label>
        )}

        <div>
          <span className="text-sm font-semibold text-slate-700">진행 시간</span>
          <div className="mt-1 flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={180}
              value={minutes}
              onChange={(e) => setMinutes(Math.max(1, Math.min(180, Number(e.target.value) || 1)))}
              className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-center"
            />
            <span className="text-sm text-slate-600">분</span>
            {MINUTE_PRESETS.map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setMinutes(m)}
                className={`rounded-lg px-3 py-1.5 text-sm ${minutes === m ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}
              >
                {m}분
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 font-medium text-slate-600 hover:bg-slate-100"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={pending || !unitId || (kind === "assessment" && !taskId)}
            className={`rounded-lg px-5 py-2 font-semibold text-white disabled:opacity-50 ${kind === "assessment" ? "bg-violet-600 hover:bg-violet-700" : "bg-sky-600 hover:bg-sky-700"}`}
          >
            {pending ? "여는 중…" : "세션 열기"}
          </button>
        </div>
      </form>
    </div>
  );
}
