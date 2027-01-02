import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { EnquiriesClient } from "@/components/EnquiriesClient";

export const dynamic = "force-dynamic";

export default async function EnquiriesPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");
  if (user.role !== "admin" && user.role !== "owner") redirect("/manager");

  const db = await readDb();
  return (
    <EnquiriesClient
      user={user}
      today={todayIsoDate()}
      initialEnquiries={db.enquiries}
      initialFollowUps={db.followUps}
      initialMessageLogs={db.messageLogs}
      templates={db.reminderTemplates}
      courses={db.courses.filter((c) => c.active)}
    />
  );
}
