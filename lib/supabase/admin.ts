import "server-only";

import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./env";

// secret key 클라이언트: RLS를 우회한다. 학생 API(/api/student/*)처럼
// 서버가 직접 검증을 마친 뒤에만 사용한다. 절대 클라이언트 코드에서 import하지 않는다
// ("server-only" 때문에 그렇게 하면 빌드가 실패한다).
export function createAdminClient() {
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error(
      "환경변수 SUPABASE_SECRET_KEY가 없습니다. .env.local 파일을 확인하세요.",
    );
  }

  return createClient(supabaseUrl(), secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
