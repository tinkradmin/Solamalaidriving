import { NextResponse } from "next/server";
import { getCurrentSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function GET() {
  const user = await getCurrentSession();
  return NextResponse.json({
    authenticated: Boolean(user),
    user,
    supabaseConfigured: isSupabaseConfigured(),
  });
}
