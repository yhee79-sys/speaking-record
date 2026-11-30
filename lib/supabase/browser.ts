import { createBrowserClient } from "@supabase/ssr";
import { supabasePublishableKey, supabaseUrl } from "./env";

// 브라우저용 클라이언트(publishable key). 교사 로그인 화면 등에서 사용한다.
// RLS상 anon 역할이므로 classes·units·dialogues 읽기만 가능하다.
export function createClient() {
  return createBrowserClient(supabaseUrl(), supabasePublishableKey());
}
