import { NextRequest, NextResponse } from "next/server";
import { canRoleAccessRoute, defaultHomeForRole } from "@/lib/auth/rbac";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { PREVIEW_SESSION_COOKIE } from "@/lib/auth/session";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { UserRole } from "@/types/crm";

const PUBLIC_PATHS = ["/", "/login", "/reset-password", "/auth/callback"];

function isPublicPath(pathname: string): boolean {
  if (PUBLIC_PATHS.includes(pathname)) return true;
  if (pathname.startsWith("/api/public") || pathname.startsWith("/api/auth")) {
    return true;
  }
  return false;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    pathname.endsWith(".png") ||
    pathname.endsWith(".svg") ||
    pathname.endsWith(".ico")
  ) {
    return NextResponse.next();
  }

  if (isPublicPath(pathname)) {
    return NextResponse.next();
  }

  // Protected CRM routes & API routes
  let role: UserRole | null = null;
  const response = NextResponse.next({ request });

  if (isSupabaseConfigured()) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(
            cookiesToSet: Array<{
              name: string;
              value: string;
              options?: CookieOptions;
            }>
          ) {
            cookiesToSet.forEach(({ name, value, options }) => {
              request.cookies.set(name, value);
              response.cookies.set(name, value, options);
            });
          },
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("users_profile")
        .select("role, status")
        .eq("id", user.id)
        .single();

      if (profile && profile.status === "active") {
        role = profile.role === "admin" ? "admin" : "manager";
      }
    }
  } else {
    const raw = request.cookies.get(PREVIEW_SESSION_COOKIE)?.value;
    if (raw) {
      try {
        const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
        if (parsed?.role === "admin" || parsed?.role === "manager") {
          role = parsed.role;
        }
      } catch {
        role = null;
      }
    }
  }

  if (!role) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (!pathname.startsWith("/api/") && !canRoleAccessRoute(role, pathname)) {
    return NextResponse.redirect(new URL(defaultHomeForRole(role), request.url));
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
