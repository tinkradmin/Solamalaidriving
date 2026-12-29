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
    const touchesAccounts = Boolean(body.userAccount || body.deleteUserAccountId);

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

    const db = await updateSettingsData({
      schoolSettings: body.schoolSettings,
      coursePackage: body.coursePackage,
      reminderTemplate: body.reminderTemplate,
      userAccount: body.userAccount,
      deleteUserAccountId: body.deleteUserAccountId,
      actorName: user.fullName,
      actorRole: user.role,
    });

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
