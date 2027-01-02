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
  const admissionsWithStudent = db.admissions.map((adm) => {
    const stu = db.students.find((s) => s.id === adm.studentId);
    return {
      ...adm,
      studentName: stu?.fullName || "",
      registerNumber: stu?.registerNumber || "",
    };
  });

  return (
    <ReportsClient
      user={user}
      today={today}
      monthStart={monthStart}
      enquiries={db.enquiries}
      admissions={admissionsWithStudent}
      payments={db.feePayments}
      bookings={db.classBookings}
      vehicles={db.vehicles}
      vehicleLogs={db.vehicleLogs}
      tutors={db.staff.filter((s) => s.status === "Active")}
      attendance={db.attendance}
      finance={db.incomeExpenses}
    />
  );
}
