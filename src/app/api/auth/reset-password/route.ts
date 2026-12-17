import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { authenticatePreviewUser, logAuthEvent } from "@/lib/data/store";

const resetSchema = z.object({
  email: z.string().email("Enter a valid staff email address"),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = resetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      const origin = request.nextUrl.origin;
      const { error } = await supabase!.auth.resetPasswordForEmail(
        parsed.data.email,
        { redirectTo: `${origin}/reset-password` }
      );
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({
        message: "Password reset link sent to your email address.",
      });
    }

    const user = await authenticatePreviewUser(parsed.data.email);
    if (user) {
      await logAuthEvent(
        user.fullName,
        user.role,
        "PASSWORD_RESET_REQUEST",
        `Password reset requested in preview mode for ${user.email}`
      );
    }

    return NextResponse.json({
      message:
        "If an active account matches that email, a password reset instruction has been logged (connect Supabase Auth in .env.local for live email delivery).",
    });
  } catch {
    return NextResponse.json({ error: "Failed to request reset" }, { status: 500 });
  }
}
