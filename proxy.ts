import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "@/lib/supabase/env";
import { isTeacherClaims } from "@/lib/auth/teacher-role";

// /teacher/** 요청마다: Supabase 로그인 세션을 갱신하고,
// 교사가 아니면(로그인 안 함, 또는 교사 표시 없는 계정) /teacher/login 으로 보낸다(빠른 1차 확인).
// 실제 권한 확인은 각 페이지·Server Action의 requireTeacher()와 DB RLS가 한다.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const loggedIn = !!data?.claims;
  const teacher = loggedIn && isTeacherClaims(data.claims);
  const isLoginPage = request.nextUrl.pathname === "/teacher/login";

  if (!teacher && !isLoginPage) {
    return redirectWithCookies(request, response, loggedIn ? "/teacher/login?denied=1" : "/teacher/login");
  }
  if (teacher && isLoginPage) {
    return redirectWithCookies(request, response, "/teacher");
  }
  return response;
}

// 갱신된 세션 쿠키를 잃지 않도록 리다이렉트 응답에도 복사한다
function redirectWithCookies(request: NextRequest, from: NextResponse, path: string) {
  const to = NextResponse.redirect(new URL(path, request.url));
  from.cookies.getAll().forEach((c) => to.cookies.set(c));
  return to;
}

export const config = {
  matcher: ["/teacher", "/teacher/:path*"],
};
