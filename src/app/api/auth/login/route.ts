import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  buildPreviewSessionCookieValue,
  PREVIEW_SESSION_COOKIE,
} from "@/lib/auth/session";
import {
  SIGNED_CRM_SESSION_COOKIE,
  signVerifiedSession,
  SUPABASE_CACHE_COOKIE,
} from "@/lib/auth/edge-token";
import {
  authenticatePasswordVerifiedUser,
  authenticatePreviewUser,
  logAuthEvent,
} from "@/lib/data/store";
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
      const [sbResult, verifiedLocalUser] = await Promise.all([
        supabase.auth.signInWithPassword({
          email,
          password,
        }),
        authenticatePasswordVerifiedUser(email, password),
      ]);
      const { data, error } = sbResult;
      if (error || !data.user) {
        if (verifiedLocalUser) {
          after(async () => {
            try {
              await logAuthEvent(
                verifiedLocalUser.fullName,
                verifiedLocalUser.role,
                "LOGIN",
                `Verified CRM sign-in from ${verifiedLocalUser.email}`
              );
            } catch {
              // Non-blocking audit log
            }
          });
          const signedToken = await signVerifiedSession({
            id: verifiedLocalUser.id,
            email: verifiedLocalUser.email,
            fullName: verifiedLocalUser.fullName,
            role: verifiedLocalUser.role,
            branch: verifiedLocalUser.branch,
            mode: "preview",
            exp: Date.now() + 1000 * 60 * 60 * 12,
          });
          const res = NextResponse.json({
            user: verifiedLocalUser,
            redirectTo: defaultHomeForRole(verifiedLocalUser.role),
          });
          const isHttps =
            request.nextUrl.protocol === "https:" ||
            request.headers.get("x-forwarded-proto") === "https";
          for (const c of request.cookies.getAll()) {
            if (c.name.startsWith("sb-")) {
              res.cookies.delete(c.name);
            }
          }
          res.cookies.delete(SUPABASE_CACHE_COOKIE);
          res.cookies.delete(PREVIEW_SESSION_COOKIE);
          res.cookies.set(SIGNED_CRM_SESSION_COOKIE, signedToken, {
            httpOnly: true,
            sameSite: "lax",
            secure: isHttps,
            path: "/",
            maxAge: 60 * 60 * 12,
          });
          return res;
        }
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

      const role =
        profile.role === "owner"
          ? "owner"
          : profile.role === "admin"
            ? "admin"
            : "manager";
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
      res.cookies.delete(SIGNED_CRM_SESSION_COOKIE);
      res.cookies.delete(PREVIEW_SESSION_COOKIE);
      return res;
    }

    // Preview mode login (when Supabase env vars are not configured yet)
    const user = await authenticatePreviewUser(email, password);
    if (!user) {
      return NextResponse.json(
        {
          error:
            "Invalid email or password, or account is inactive.",
        },
        { status: 401 }
      );
    }

    after(async () => {
      try {
        await logAuthEvent(
          user.fullName,
          user.role,
          "LOGIN",
          `Preview sign-in from ${user.email}`
        );
      } catch {
        // Non-blocking audit log
      }
    });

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
