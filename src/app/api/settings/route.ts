import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { hasPermission } from "@/lib/auth/rbac";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb, sanitizeUserAccounts, updateSettingsData } from "@/lib/data/store";

export async function GET() {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const canReadSettings = hasPermission(user.role, "settings:read");
  const canReadAccounts = hasPermission(user.role, "accounts:read");
  if (!canReadSettings && !canReadAccounts) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const db = await readDb();
  return NextResponse.json({
    schoolSettings: db.schoolSettings,
    courses: canReadSettings ? db.courses : [],
    reminderTemplates: canReadSettings ? db.reminderTemplates : [],
    users: canReadAccounts ? sanitizeUserAccounts(db.users) : [],
    auditLogs: canReadSettings ? db.auditLogs : [],
  });
}

export async function PATCH(request: NextRequest) {
  const user = await getCurrentSession();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const canWriteSettings = hasPermission(user.role, "settings:write");
    const canWriteAccounts = hasPermission(user.role, "accounts:write");
    const touchesAdminSettings = Boolean(
      body.schoolSettings || body.coursePackage || body.reminderTemplate
    );
    const touchesAccounts = Boolean(
      body.userAccount || body.deleteUserAccountId || body.resetUserPassword
    );

    if (touchesAdminSettings && !canWriteSettings) {
      return NextResponse.json(
        { error: "Only administrators can modify school, course, or alert settings." },
        { status: 403 }
      );
    }
    if (touchesAccounts && !canWriteAccounts) {
      return NextResponse.json(
        { error: "Only managers can manage CRM user accounts." },
        { status: 403 }
      );
    }
    if (!touchesAdminSettings && !touchesAccounts) {
      return NextResponse.json({ error: "No valid changes specified." }, { status: 400 });
    }
    if (body.deleteUserAccountId && body.deleteUserAccountId === user.id) {
      return NextResponse.json(
        { error: "Cannot remove the currently signed-in account." },
        { status: 400 }
      );
    }

    if (body.coursePackage) {
      if (typeof body.coursePackage.id !== "string" || !body.coursePackage.id.trim()) {
        return NextResponse.json({ error: "Invalid course package ID." }, { status: 400 });
      }
      if (
        body.coursePackage.name !== undefined &&
        (typeof body.coursePackage.name !== "string" || !body.coursePackage.name.trim())
      ) {
        return NextResponse.json({ error: "Course name cannot be empty." }, { status: 400 });
      }
      if (
        body.coursePackage.feeAmount !== undefined &&
        (typeof body.coursePackage.feeAmount !== "number" ||
          !Number.isFinite(body.coursePackage.feeAmount) ||
          body.coursePackage.feeAmount < 0)
      ) {
        return NextResponse.json({ error: "Fee package price must be 0 or greater." }, { status: 400 });
      }
      if (
        body.coursePackage.sessionDurationMins !== undefined &&
        (typeof body.coursePackage.sessionDurationMins !== "number" ||
          !Number.isFinite(body.coursePackage.sessionDurationMins) ||
          body.coursePackage.sessionDurationMins < 1)
      ) {
        return NextResponse.json({ error: "Timing must be at least 1 minute." }, { status: 400 });
      }
    }

    if (body.userAccount && body.userAccount.id) {
      const targetId = String(body.userAccount.id);
      const existingDb = await readDb({ bypassRemoteCache: true });
      const targetUser = existingDb.users.find((u) => u.id === targetId);
      if (!targetUser) {
        return NextResponse.json({ error: "CRM user account not found." }, { status: 404 });
      }
      if (
        body.userAccount.fullName !== undefined &&
        String(body.userAccount.fullName).trim().length < 2
      ) {
        return NextResponse.json({ error: "Full name is required." }, { status: 400 });
      }
      if (body.userAccount.email !== undefined) {
        const email = String(body.userAccount.email || "").trim().toLowerCase();
        if (!email || !email.includes("@")) {
          return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
        }
        if (existingDb.users.some((u) => u.id !== targetId && u.email.toLowerCase() === email)) {
          return NextResponse.json(
            { error: "A CRM account with this email already exists." },
            { status: 409 }
          );
        }
      }
      if (
        body.userAccount.role !== undefined &&
        body.userAccount.role !== "owner" &&
        body.userAccount.role !== "admin" &&
        body.userAccount.role !== "manager"
      ) {
        return NextResponse.json({ error: "Invalid user role." }, { status: 400 });
      }
      if (
        body.userAccount.status !== undefined &&
        body.userAccount.status !== "active" &&
        body.userAccount.status !== "inactive"
      ) {
        return NextResponse.json({ error: "Invalid account status." }, { status: 400 });
      }
    }

    if (body.userAccount && !body.userAccount.id) {
      const email = String(body.userAccount.email || "").trim().toLowerCase();
      const fullName = String(body.userAccount.fullName || "").trim();
      const password = String(body.userAccount.password || "");
      if (fullName.length < 2) {
        return NextResponse.json({ error: "Full name is required." }, { status: 400 });
      }
      if (!email || !email.includes("@")) {
        return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
      }
      if (password.length < 4) {
        return NextResponse.json(
          { error: "Password must be at least 4 characters." },
          { status: 400 }
        );
      }
      const existingDb = await readDb({ bypassRemoteCache: true });
      if (existingDb.users.some((u) => u.email.toLowerCase() === email)) {
        return NextResponse.json(
          { error: "A CRM account with this email already exists." },
          { status: 409 }
        );
      }
    }

    if (body.resetUserPassword) {
      const targetId = String(body.resetUserPassword.id || "").trim();
      const newPassword = String(body.resetUserPassword.password || "");
      if (!targetId) {
        return NextResponse.json({ error: "Select a valid CRM account." }, { status: 400 });
      }
      if (newPassword.length < 4) {
        return NextResponse.json(
          { error: "New password must be at least 4 characters." },
          { status: 400 }
        );
      }
      const existingDb = await readDb({ bypassRemoteCache: true });
      if (!existingDb.users.some((u) => u.id === targetId)) {
        return NextResponse.json({ error: "CRM account not found." }, { status: 404 });
      }
    }

    const db = await updateSettingsData({
      schoolSettings: body.schoolSettings,
      coursePackage: body.coursePackage,
      reminderTemplate: body.reminderTemplate,
      userAccount: body.userAccount,
      resetUserPassword: body.resetUserPassword,
      deleteUserAccountId: body.deleteUserAccountId,
      actorName: user.fullName,
      actorRole: user.role,
    });

    if (body.schoolSettings || body.coursePackage) {
      revalidatePath("/");
    }

    return NextResponse.json({
      schoolSettings: db.schoolSettings,
      courses: canWriteSettings ? db.courses : [],
      reminderTemplates: canWriteSettings ? db.reminderTemplates : [],
      users: canWriteAccounts ? sanitizeUserAccounts(db.users) : [],
      auditLogs: canWriteSettings ? db.auditLogs : [],
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to save settings" },
      { status: 500 }
    );
  }
}
