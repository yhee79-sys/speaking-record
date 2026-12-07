// 교사 판별: Supabase Auth에 로그인했다는 것만으로는 교사로 보지 않는다.
// 교사 계정에는 app_metadata.role = "teacher" 를 SQL(supabase/grant_teacher.sql)로 달아 두고,
// DB 정책(public.is_teacher())과 앱(proxy.ts, requireTeacher, 로그인)이 같은 조건을 확인한다.
// app_metadata는 사용자가 스스로 바꿀 수 없고(user_metadata와 다름), 익명 로그인 계정은 항상 거부한다.
export const TEACHER_ROLE = "teacher";

export const DENIED_MESSAGE =
  "교사 권한이 없는 계정입니다. 관리자가 supabase/grant_teacher.sql로 교사 권한을 준 뒤 다시 로그인하세요.";

export function isTeacherClaims(claims: unknown): boolean {
  if (!claims || typeof claims !== "object") return false;
  const c = claims as { is_anonymous?: unknown; app_metadata?: unknown };
  if (c.is_anonymous === true) return false;
  const meta = c.app_metadata;
  if (!meta || typeof meta !== "object") return false;
  return (meta as { role?: unknown }).role === TEACHER_ROLE;
}
