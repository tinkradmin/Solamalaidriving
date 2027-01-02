import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { VehiclesClient } from "@/components/VehiclesClient";

export const dynamic = "force-dynamic";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const user = await getCurrentSession();
  if (!user) redirect("/login");

  const params = await searchParams;
  const db = await readDb();
  const today = todayIsoDate();

  return (
    <VehiclesClient
      user={user}
      today={today}
      initialTab={params.tab === "tutors" ? "tutors" : "vehicles"}
      initialVehicles={db.vehicles}
      initialLogs={db.vehicleLogs}
      initialTutors={db.staff.filter((s) => s.status === "Active")}
      initialStudents={db.students.filter((s) => s.status !== "Inactive")}
      initialBookings={db.classBookings.filter((b) => b.status !== "Cancelled")}
      initialAttendance={db.attendance}
    />
  );
}
