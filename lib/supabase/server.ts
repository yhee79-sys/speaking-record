import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { supabasePublishableKey, supabaseUrl } from "./env";

// 서버 컴포넌트·Server Action·Route Handler용 클라이언트(publishable key + 교사 로그인 쿠키).
// 교사가 로그인해 있으면 authenticated 역할로, 아니면 anon 역할로 동작한다.
export async function createClient() {
  const cookieStore = await cookies();
  // DB 데이터와 로그인 상태는 항상 요청 시점 값이어야 한다.
  // (getClaims()가 토큰 만료 확인에 Date.now()를 쓰므로, 이것이 없으면
  //  Cache Components의 미리 그리기 단계에서 "Blocking Route" 오류가 난다)
  await connection();

  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // 서버 컴포넌트에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy.ts가 맡는다.
        }
      },
    },
  });
}
