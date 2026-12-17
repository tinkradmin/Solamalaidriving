import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { ManagerDashboardClient } from "@/components/ManagerDashboardClient";

export const dynamic = "force-dynamic";

export default async function ManagerDashboardPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");

  const db = await readDb();
  const today = todayIsoDate();
  const admissions = db.admissions.map((adm) => {
    const stu = db.students.find((s) => s.id === adm.studentId);
    return {
      ...adm,
      studentName: stu?.fullName || "",
      registerNumber: stu?.registerNumber || "",
    };
  });

  return (
    <ManagerDashboardClient
      user={user}
      today={today}
      vehicles={db.vehicles}
      initialLogs={db.vehicleLogs}
      initialAttendance={db.attendance.filter((a) => a.attendanceDate === today)}
      staff={db.staff.filter((s) => s.status === "Active")}
      admissions={admissions}
    />
  );
}
