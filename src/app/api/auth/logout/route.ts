import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentSession, PREVIEW_SESSION_COOKIE } from "@/lib/auth/session";
import { logAuthEvent } from "@/lib/data/store";

export async function POST() {
  const session = await getCurrentSession();
  if (session) {
    await logAuthEvent(session.fullName, session.role, "LOGOUT", `Signed out (${session.email})`);
  }

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase?.auth.signOut();
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.delete(PREVIEW_SESSION_COOKIE);
  return response;
}
