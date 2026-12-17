import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { ClassesClient } from "@/components/ClassesClient";

export const dynamic = "force-dynamic";

export default async function ClassesPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");

  const db = await readDb();
  return (
    <ClassesClient
      user={user}
      today={todayIsoDate()}
      initialBookings={db.classBookings}
      students={db.students}
      tutors={db.staff.filter((s) => s.isTutor && s.status === "Active")}
      vehicles={db.vehicles}
    />
  );
}
