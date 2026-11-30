// 브라우저에서도 쓰는 공개 값(NEXT_PUBLIC_*)만 여기에 둔다.
// secret key는 lib/supabase/admin.ts에서만 읽는다.
// 값 검사는 클라이언트를 만들 때 한다(빌드 중 모듈 로딩 단계에서 실패하지 않도록).

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `환경변수 ${name}가 없습니다. .env.local 파일을 확인하세요(.env.local.example 참고).`,
    );
  }
  return value;
}

// NEXT_PUBLIC_* 값은 빌드 때 코드에 그대로 박히므로 process.env.이름 형태로 직접 적어야 한다.
export function supabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function supabasePublishableKey(): string {
  return required(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
