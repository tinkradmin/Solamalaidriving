import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb, sanitizeUserAccounts } from "@/lib/data/store";
import { isRemoteStoreEnabled } from "@/lib/data/remote-store";
import { todayIsoDate } from "@/lib/format";
import { SettingsClient } from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");

  const db = await readDb();
  const canManageSettings = user.role === "admin" || user.role === "owner";
  const canManageAccounts = user.role === "manager" || user.role === "owner";
  return (
    <SettingsClient
      user={user}
      today={todayIsoDate()}
      initialSettings={db.schoolSettings}
      initialCourses={canManageSettings ? db.courses : []}
      initialUsers={canManageAccounts ? sanitizeUserAccounts(db.users) : []}
      remoteStorageMissing={Boolean(process.env.VERCEL && !isRemoteStoreEnabled())}
    />
  );
}
