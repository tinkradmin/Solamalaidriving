import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { TrackingClient } from "@/components/TrackingClient";

export const dynamic = "force-dynamic";

export default async function TrackingPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");

  const db = await readDb();
  return (
    <TrackingClient
      user={user}
      today={todayIsoDate()}
      initialProgress={db.courseProgress}
      initialDocuments={db.documents}
    />
  );
}
