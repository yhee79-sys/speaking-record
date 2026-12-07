// 학생 쿠키 서명 비밀값 검사.
// .env.local.example 의 예시 값처럼 공개된 값으로 서명하면 누구나 학생 쿠키를 위조할 수 있으므로 거부한다.
// 예시 값(CHANGE_ME)은 32자보다 짧아 길이 검사에서 걸리고, 예시 문구가 섞인 긴 값도 거부한다.
export function checkStudentJwtSecret(s: string | undefined): string {
  if (!s || s.length < 32) {
    throw new Error("환경변수 STUDENT_JWT_SECRET이 없거나 너무 짧습니다(32자 이상의 무작위 문자열).");
  }
  if (/change[-_]?me/i.test(s)) {
    throw new Error("STUDENT_JWT_SECRET이 예시 값 그대로입니다. 무작위 문자열로 바꾸세요.");
  }
  return s;
}
