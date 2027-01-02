import { cache } from "react";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CrmAction, hasPermission } from "@/lib/auth/rbac";
import {
  decodePreviewSessionPayload,
  PREVIEW_SESSION_COOKIE,
  SIGNED_CRM_SESSION_COOKIE,
  VERIFIED_SESSION_HEADER,
  verifySignedSession,
} from "@/lib/auth/edge-token";
import { UserRole } from "@/types/crm";

export { PREVIEW_SESSION_COOKIE };

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  branch: string;
  mode: "supabase" | "preview";
}

function encodePreviewSession(user: Omit<SessionUser, "mode">): string {
  return Buffer.from(JSON.stringify(user), "utf8").toString("base64url");
}

function decodePreviewSession(raw?: string): SessionUser | null {
  const parsed = decodePreviewSessionPayload(raw);
  if (!parsed) return null;
  return { ...parsed, mode: "preview" };
}

export function buildPreviewSessionCookieValue(user: Omit<SessionUser, "mode">): string {
  return encodePreviewSession(user);
}

export const getCurrentSession = cache(async (): Promise<SessionUser | null> => {
  if (isSupabaseConfigured()) {
    // Reuse session verified by middleware on this request to avoid duplicate Supabase round-trips
    const headerStore = await headers();
    const verifiedToken = headerStore.get(VERIFIED_SESSION_HEADER);
    if (verifiedToken) {
      const verified = await verifySignedSession(verifiedToken);
      if (verified) {
        return {
          id: verified.id,
          email: verified.email,
          fullName: verified.fullName,
          role: verified.role,
          branch: verified.branch,
          mode: verified.mode || "supabase",
        };
      }
    }

    const cookieStore = await cookies();
    const signedCrmRaw = cookieStore.get(SIGNED_CRM_SESSION_COOKIE)?.value;
    if (signedCrmRaw) {
      const signedCrm = await verifySignedSession(signedCrmRaw);
      if (signedCrm) {
        return {
          id: signedCrm.id,
          email: signedCrm.email,
          fullName: signedCrm.fullName,
          role: signedCrm.role,
          branch: signedCrm.branch,
          mode: signedCrm.mode || "preview",
        };
      }
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: profile } = await supabase
      .from("users_profile")
      .select("id, email, full_name, role, branch, status")
      .eq("id", user.id)
      .single();

    if (!profile || profile.status !== "active") {
      return null;
    }

    return {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role:
        profile.role === "owner"
          ? "owner"
          : profile.role === "admin"
            ? "admin"
            : "manager",
      branch: profile.branch,
      mode: "supabase",
    };
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(PREVIEW_SESSION_COOKIE)?.value;
  return decodePreviewSession(raw);
});

export async function requireApiPermission(
  action: CrmAction
): Promise<
  | { ok: true; user: SessionUser }
  | { ok: false; response: NextResponse }
> {
  const user = await getCurrentSession();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required. Please sign in." },
        { status: 401 }
      ),
    };
  }

  if (!hasPermission(user.role, action)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: `Permission denied for role '${user.role}' on action '${action}'.`,
        },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user };
}
