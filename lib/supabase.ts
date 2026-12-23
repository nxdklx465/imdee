import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
// Lazy initialization lets local development run without cloud credentials.
export function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw Error("กรุณาตั้งค่า Supabase");
  return createClient<Database>(url, key, {
    // Identity is verified on the server via LINE, never from a Supabase URL fragment.
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
