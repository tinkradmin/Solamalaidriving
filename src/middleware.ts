import { NextRequest, NextResponse } from "next/server";
import { canRoleAccessRoute, defaultHomeForRole } from "@/lib/auth/rbac";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  decodePreviewSessionPayload,
  hashSupabaseCookies,
  PREVIEW_SESSION_COOKIE,
  SIGNED_CRM_SESSION_COOKIE,
  signVerifiedSession,
  SUPABASE_CACHE_COOKIE,
  VERIFIED_SESSION_HEADER,
  VerifiedSessionPayload,
  verifySignedSession,
} from "@/lib/auth/edge-token";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { UserRole } from "@/types/crm";

const PUBLIC_PATHS = ["/", "/login", "/reset-password", "/auth/callback"];
const SB_CACHE_TTL_MS = 45_000;
const VERIFIED_HEADER_TTL_MS = 30_000;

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

  // Strip any client-supplied verified session header to prevent spoofing
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete(VERIFIED_SESSION_HEADER);

  let role: UserRole | null = null;
  let verifiedPayload: VerifiedSessionPayload | null = null;
  let newCacheCookieValue: string | null = null;
  const supabaseCookiesToSet: Array<{
    name: string;
    value: string;
    options?: CookieOptions;
  }> = [];

  if (isSupabaseConfigured()) {
    const allCookies = request.cookies.getAll();
    const tokenHash = await hashSupabaseCookies(allCookies);

    if (tokenHash) {
      const cachedRaw = request.cookies.get(SUPABASE_CACHE_COOKIE)?.value;
      const cached = await verifySignedSession(cachedRaw);
      if (cached && cached.tokenHash === tokenHash) {
        role = cached.role;
        verifiedPayload = cached;
      } else {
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
                  supabaseCookiesToSet.push({ name, value, options });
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
            .select("id, email, full_name, role, branch, status")
            .eq("id", user.id)
            .single();

          if (profile && profile.status === "active") {
            role =
              profile.role === "owner"
                ? "owner"
                : profile.role === "admin"
                  ? "admin"
                  : "manager";
            const updatedHash =
              (await hashSupabaseCookies(request.cookies.getAll())) || tokenHash;
            verifiedPayload = {
              id: profile.id,
              email: profile.email || user.email || "",
              fullName: profile.full_name,
              role,
              branch: profile.branch || "Madurai Main (TN 58)",
              mode: "supabase",
              tokenHash: updatedHash,
              exp: Date.now() + SB_CACHE_TTL_MS,
            };
            newCacheCookieValue = await signVerifiedSession(verifiedPayload);
          }
        }
      }
    }

    if (!role) {
      const signedCrmRaw = request.cookies.get(SIGNED_CRM_SESSION_COOKIE)?.value;
      const signedCrm = await verifySignedSession(signedCrmRaw);
      if (signedCrm) {
        role = signedCrm.role;
        verifiedPayload = { ...signedCrm, mode: signedCrm.mode || "preview" };
      }
    }
  } else {
    const raw = request.cookies.get(PREVIEW_SESSION_COOKIE)?.value;
    const parsed = decodePreviewSessionPayload(raw);
    if (parsed) {
      role = parsed.role;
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

  if (verifiedPayload) {
    const headerToken = await signVerifiedSession({
      ...verifiedPayload,
      exp: Date.now() + VERIFIED_HEADER_TTL_MS,
    });
    requestHeaders.set(VERIFIED_SESSION_HEADER, headerToken);
  }

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  for (const c of supabaseCookiesToSet) {
    response.cookies.set(c.name, c.value, c.options);
  }
  if (newCacheCookieValue) {
    response.cookies.set(SUPABASE_CACHE_COOKIE, newCacheCookieValue, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: Math.floor(SB_CACHE_TTL_MS / 1000),
    });
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
