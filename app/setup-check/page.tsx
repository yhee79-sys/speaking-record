import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import { checkStudentJwtSecret } from "@/lib/auth/jwt-secret";
import { isTeacherClaims } from "@/lib/auth/teacher-role";

// 개발 중 Supabase 연결·RLS·seed를 확인하는 페이지. 배포(production)에서는 404.

type Status = "ok" | "warn" | "fail";
type Check = { label: string; status: Status; detail: string };
type Section = { title: string; checks: Check[] };

// 교사 로그인 쿠키 없이 publishable key만 쓰는 "익명 사용자" 클라이언트
function anonClient() {
  return createPlainClient(supabaseUrl(), supabasePublishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const TABLE_MISSING = ["PGRST205", "42P01"];

async function connectionChecks(): Promise<Check[]> {
  const checks: Check[] = [];
  const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const sec = process.env.SUPABASE_SECRET_KEY ?? "";

  checks.push({
    label: "publishable key 형식",
    status: pub.startsWith("sb_publishable_") ? "ok" : "fail",
    detail: pub ? `${pub.slice(0, 18)}…` : "값 없음",
  });
  checks.push({
    label: "secret key 형식",
    status: sec.startsWith("sb_secret_") ? "ok" : "fail",
    detail: sec ? "sb_secret_… (값은 숨김)" : "값 없음 — .env.local에 입력 후 dev 서버 재시작",
  });

  try {
    const { error } = await anonClient().from("classes").select("id").limit(1);
    checks.push({
      label: "publishable key로 DB 연결",
      status: !error || TABLE_MISSING.includes(error.code ?? "") ? "ok" : "fail",
      detail: !error
        ? "연결 성공"
        : TABLE_MISSING.includes(error.code ?? "")
          ? "연결 성공 (테이블 없음 — schema.sql을 실행하세요)"
          : `${error.code ?? ""} ${error.message}`,
    });
  } catch (e) {
    checks.push({ label: "publishable key로 DB 연결", status: "fail", detail: String(e) });
  }

  {
    let detail = "32자 이상 무작위 값";
    let ok = true;
    try {
      checkStudentJwtSecret(process.env.STUDENT_JWT_SECRET);
    } catch (e) {
      ok = false;
      detail = e instanceof Error ? e.message : String(e);
    }
    checks.push({ label: "학생 쿠키 비밀값(STUDENT_JWT_SECRET)", status: ok ? "ok" : "fail", detail });
  }

  try {
    const { data, error } = await createAdminClient().auth.admin.listUsers({ page: 1, perPage: 100 });
    if (error) throw new Error(error.message);
    const users = data.users;
    const teachers = users.filter((u) =>
      isTeacherClaims({ app_metadata: u.app_metadata, is_anonymous: u.is_anonymous }),
    ).length;
    checks.push({ label: "secret key로 관리자 접근", status: "ok", detail: `Auth 사용자 ${users.length}명` });
    checks.push({
      label: "교사 권한 계정 (app_metadata.role = teacher)",
      status: teachers > 0 ? (teachers === users.length ? "ok" : "warn") : "fail",
      detail:
        teachers === 0
          ? "교사 권한 계정이 없습니다 — supabase/grant_teacher.sql을 실행한 뒤 다시 로그인하세요"
          : teachers === users.length
            ? `교사 ${teachers}명`
            : `교사 ${teachers}명, 교사 아닌 계정 ${users.length - teachers}명 — 모르는 계정이면 Authentication → Users에서 지우고, 회원가입·익명 로그인이 꺼져 있는지 확인하세요`,
    });
  } catch (e) {
    checks.push({ label: "secret key로 관리자 접근", status: "fail", detail: String(e) });
  }

  return checks;
}

// seed 개수: 공개 테이블은 publishable key로, 평가 과제는 secret key로 센다
async function seedChecks(): Promise<Check[]> {
  const anon = anonClient();
  const expected: { table: string; label: string; min: number; admin?: boolean }[] = [
    { table: "classes", label: "반", min: 9 },
    { table: "units", label: "단원", min: 2 },
    { table: "dialogues", label: "대화 세트", min: 6 },
    { table: "assessment_tasks", label: "평가 과제", min: 1, admin: true },
  ];

  const checks: Check[] = [];
  for (const e of expected) {
    try {
      const client = e.admin ? createAdminClient() : anon;
      const { count, error } = await client.from(e.table).select("*", { count: "exact", head: true });
      if (error) {
        checks.push({
          label: `${e.label} (${e.table})`,
          status: "fail",
          detail: TABLE_MISSING.includes(error.code ?? "") ? "테이블 없음 — schema.sql 실행 필요" : `${error.code ?? ""} ${error.message}`,
        });
      } else {
        checks.push({
          label: `${e.label} (${e.table})`,
          status: (count ?? 0) >= e.min ? "ok" : "warn",
          detail: `${count ?? 0}개 (기대값 ${e.min}개 이상)${(count ?? 0) < e.min ? " — seed.sql을 실행하세요" : ""}`,
        });
      }
    } catch (err) {
      checks.push({ label: `${e.label} (${e.table})`, status: "fail", detail: String(err) });
    }
  }

  // 반 목록을 실제로 보여 준다
  const { data } = await anon.from("classes").select("code").order("grade").order("sort_order");
  if (data?.length) {
    checks.push({ label: "반 목록", status: "ok", detail: data.map((c) => c.code).join(", ") });
  }
  return checks;
}

// RLS: 익명 사용자(publishable key)가 민감 테이블을 읽거나 쓸 수 없어야 한다
async function rlsChecks(): Promise<Check[]> {
  const anon = anonClient();
  const sensitive = [
    "students",
    "class_sessions",
    "session_participants",
    "dialogue_turns",
    "assessment_tasks",
    "assessment_scores",
    "login_attempts",
    "open_sessions",
    "turns_final",
  ];

  const checks: Check[] = [];
  for (const table of sensitive) {
    const { data, error } = await anon.from(table).select("*").limit(1);
    if (error && TABLE_MISSING.includes(error.code ?? "")) {
      checks.push({ label: `읽기 차단: ${table}`, status: "fail", detail: "테이블 없음 — schema.sql 실행 필요" });
    } else if (error) {
      checks.push({ label: `읽기 차단: ${table}`, status: "ok", detail: `거부됨 (${error.code ?? ""} ${error.message})` });
    } else if (!data || data.length === 0) {
      checks.push({ label: `읽기 차단: ${table}`, status: "ok", detail: "빈 결과 (읽을 수 있는 행 없음)" });
    } else {
      checks.push({ label: `읽기 차단: ${table}`, status: "fail", detail: "⚠️ 데이터가 보입니다! rls.sql을 다시 실행하세요" });
    }
  }

  // 쓰기 시도: 공개 테이블이라도 익명은 쓸 수 없어야 함
  {
    const { error } = await anon.from("classes").insert({ code: "9-9", grade: 5, sort_order: 99 });
    checks.push({
      label: "쓰기 차단: classes에 행 추가",
      status: error ? "ok" : "fail",
      detail: error ? `거부됨 (${error.code ?? ""})` : "⚠️ 추가되었습니다! Table Editor에서 9-9 행을 지우고 rls.sql을 다시 실행하세요",
    });
  }

  // 함수 차단: 익명은 세션을 열 수 없어야 함
  {
    const { error } = await anon.rpc("open_session", {
      p_class_id: "00000000-0000-0000-0000-000000000000",
      p_kind: "practice",
      p_unit_id: "00000000-0000-0000-0000-000000000000",
      p_minutes: 1,
    });
    const blocked = !!error && !/반을 찾을 수 없습니다/.test(error.message);
    checks.push({
      label: "함수 차단: open_session 호출",
      status: blocked ? "ok" : "fail",
      detail: error ? `${blocked ? "거부됨" : "⚠️ 함수가 실행되었습니다"} (${error.code ?? ""} ${error.message})` : "⚠️ 함수가 실행되었습니다",
    });
  }

  // 대화 기록 안전장치(turns_guard.sql) 설치 확인: 없는 세션 id로 저장을 시도한다.
  // 트리거가 있으면 SR001(세션 닫힘)로 거부, 없으면 외래키 오류(23503). 어느 쪽이든 실제로 저장되는 행은 없다.
  try {
    const { error } = await createAdminClient().from("dialogue_turns").insert({
      student_id: "00000000-0000-0000-0000-000000000000",
      session_id: "00000000-0000-0000-0000-000000000000",
      unit_id: "00000000-0000-0000-0000-000000000000",
      mode: "answer",
    });
    checks.push({
      label: "대화 기록 안전장치(turns_guard.sql)",
      status: error?.code === "SR001" ? "ok" : "fail",
      detail:
        error?.code === "SR001"
          ? "설치됨 — 닫힌 세션의 기록은 DB가 거부합니다"
          : "설치되지 않았습니다 — supabase/turns_guard.sql을 SQL Editor에서 실행하세요",
    });
  } catch (e) {
    checks.push({ label: "대화 기록 안전장치(turns_guard.sql)", status: "fail", detail: String(e) });
  }

  return checks;
}

export default function SetupCheckPage() {
  return (
    <main className="mx-auto w-full max-w-2xl p-8">
      <h1 className="text-2xl font-bold">Supabase 연결 확인</h1>
      <p className="mt-2 text-slate-600">개발용 페이지입니다. 배포하면 보이지 않습니다.</p>
      <Suspense fallback={<p className="mt-6">확인하는 중…</p>}>
        <CheckResults />
      </Suspense>
    </main>
  );
}

const STYLE: Record<Status, { icon: string; box: string }> = {
  ok: { icon: "✅", box: "border-emerald-300 bg-emerald-50" },
  warn: { icon: "⚠️", box: "border-amber-400 bg-amber-50" },
  fail: { icon: "❌", box: "border-rose-400 bg-rose-50" },
};

async function CheckResults() {
  await connection(); // 빌드 때 미리 만들지 않고 요청마다 실행
  if (process.env.NODE_ENV === "production") notFound();

  const sections: Section[] = [
    { title: "1. 연결", checks: await connectionChecks() },
    { title: "2. seed 데이터", checks: await seedChecks() },
    { title: "3. 보안: 익명 사용자 차단·기록 안전장치", checks: await rlsChecks() },
  ];
  const all = sections.flatMap((s) => s.checks);
  const fails = all.filter((c) => c.status === "fail").length;
  const warns = all.filter((c) => c.status === "warn").length;

  return (
    <>
      {sections.map((s) => (
        <section key={s.title} className="mt-8">
          <h2 className="text-lg font-bold">{s.title}</h2>
          <ul className="mt-3 space-y-2">
            {s.checks.map((c) => (
              <li key={c.label} className={`rounded-xl border p-3 ${STYLE[c.status].box}`}>
                <div className="font-semibold">
                  {STYLE[c.status].icon} {c.label}
                </div>
                <div className="mt-1 text-sm text-slate-700">{c.detail}</div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-8 text-lg font-semibold">
        {fails === 0 && warns === 0
          ? "모두 정상입니다. 다음 단계로 진행할 수 있어요."
          : `❌ ${fails}개, ⚠️ ${warns}개 항목을 확인하세요.`}
      </p>
    </>
  );
}
