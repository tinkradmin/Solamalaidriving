import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { ReportsClient } from "@/components/ReportsClient";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");

  const db = await readDb();
  const today = todayIsoDate();
  const monthStart = `${today.slice(0, 7)}-01`;

  return (
    <ReportsClient
      user={user}
      today={today}
      monthStart={monthStart}
      enquiries={user.role === "admin" || user.role === "owner" ? db.enquiries : []}
      admissions={db.admissions}
      payments={db.feePayments}
      bookings={db.classBookings}
      vehicles={db.vehicles}
      vehicleLogs={db.vehicleLogs}
      tutors={db.staff.filter((s) => s.status === "Active")}
      attendance={db.attendance}
      finance={user.role === "admin" || user.role === "owner" ? db.incomeExpenses : []}
    />
  );
}
