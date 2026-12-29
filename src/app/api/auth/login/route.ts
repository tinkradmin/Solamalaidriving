import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildPreviewSessionCookieValue,
  PREVIEW_SESSION_COOKIE,
} from "@/lib/auth/session";
import { SUPABASE_CACHE_COOKIE } from "@/lib/auth/edge-token";
import { authenticatePreviewUser, logAuthEvent } from "@/lib/data/store";
import { defaultHomeForRole } from "@/lib/auth/rbac";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(4, "Password is required"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials" },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json({ error: "Supabase unavailable" }, { status: 500 });
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error || !data.user) {
        return NextResponse.json(
          { error: error?.message || "Invalid email or password" },
          { status: 401 }
        );
      }

      const { data: profile } = await supabase
        .from("users_profile")
        .select("id, full_name, role, status")
        .eq("id", data.user.id)
        .single();

      if (!profile || profile.status !== "active") {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: "Account is inactive or not provisioned." },
          { status: 403 }
        );
      }

      const role = profile.role === "admin" ? "admin" : "manager";
      await supabase
        .from("users_profile")
        .update({ last_login_at: new Date().toISOString() })
        .eq("id", data.user.id);

      const res = NextResponse.json({
        user: {
          id: profile.id,
          email,
          fullName: profile.full_name,
          role,
        },
        redirectTo: defaultHomeForRole(role),
      });
      res.cookies.delete(SUPABASE_CACHE_COOKIE);
      return res;
    }

    // Preview mode login (when Supabase env vars are not configured yet)
    const user = await authenticatePreviewUser(email);
    if (!user) {
      return NextResponse.json(
        {
          error:
            "Account not found or inactive. Use meenakshi@solamalaidrivingschool.in (Admin) or ramesh@solamalaidrivingschool.in (Manager).",
        },
        { status: 401 }
      );
    }

    await logAuthEvent(user.fullName, user.role, "LOGIN", `Preview sign-in from ${user.email}`);

    const cookieVal = buildPreviewSessionCookieValue({
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      branch: user.branch,
    });

    const response = NextResponse.json({
      user,
      redirectTo: defaultHomeForRole(user.role),
    });

    response.cookies.set(PREVIEW_SESSION_COOKIE, cookieVal, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch {
    return NextResponse.json({ error: "Unable to process login" }, { status: 500 });
  }
}
