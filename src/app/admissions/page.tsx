import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { AdmissionsClient } from "@/components/AdmissionsClient";

export const dynamic = "force-dynamic";

export default async function AdmissionsPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");

  const db = await readDb();
  return (
    <AdmissionsClient
      user={user}
      today={todayIsoDate()}
      initialStudents={db.students}
      initialAdmissions={db.admissions}
      initialPayments={db.feePayments}
      progressList={db.courseProgress}
      bookings={db.classBookings}
      schoolSettings={db.schoolSettings}
    />
  );
}
