import React from "react";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const user = await getCurrentSession();
  if (!user) redirect("/login");
  if (user.role !== "admin" && user.role !== "owner") redirect("/manager");

  const db = await readDb();
  const today = todayIsoDate();
  const todayBookings = db.classBookings.filter((b) => b.bookingDate === today);
  const openEnquiries = db.enquiries.filter(
    (e) =>
      e.status !== "Converted" &&
      e.status !== "Not Interested" &&
      e.status !== "Unconverted"
  );
  const activePendingFollowUps = db.followUps.filter(
    (f) => f.status !== "Completed" && f.status !== "Stopped"
  );
  const todayNewEnquiriesCount = db.enquiries.filter(
    (e) => e.enquiryDate === today
  ).length;
  const dueTodayFollowUps = activePendingFollowUps.filter(
    (f) => f.status === "Due Today"
  );
  const overdueFollowUps = activePendingFollowUps.filter(
    (f) => f.status === "Overdue"
  );
  const completedFollowUpsCount = db.followUps.filter(
    (f) => f.status === "Completed"
  ).length;
  const convertedEnquiriesCount = db.enquiries.filter(
    (e) => e.status === "Converted"
  ).length;
  const unconvertedEnquiriesCount = db.enquiries.filter(
    (e) => e.status === "Unconverted" || e.status === "Not Interested"
  ).length;

  const prioritizedFollowUps = [
    ...overdueFollowUps,
    ...dueTodayFollowUps,
    ...activePendingFollowUps.filter(
      (f) => f.status !== "Overdue" && f.status !== "Due Today"
    ),
  ];

  const admissions = db.admissions.map((adm) => {
    const stu = db.students.find((s) => s.id === adm.studentId);
    return {
      ...adm,
      studentName: stu?.fullName || "",
      registerNumber: stu?.registerNumber || "",
    };
  });

  return (
    <AdminDashboardClient
      user={user}
      today={today}
      kpis={{
        openEnquiriesCount: openEnquiries.length,
        dueFollowUpsCount: dueTodayFollowUps.length + overdueFollowUps.length,
        overdueCount: overdueFollowUps.length,
        dueTodayCount: dueTodayFollowUps.length,
        todayNewEnquiriesCount,
        todayScheduledFollowUpsCount: dueTodayFollowUps.length,
        completedFollowUpsCount,
        convertedEnquiriesCount,
        unconvertedEnquiriesCount,
        totalAdmissions: db.admissions.length,
        activeStudents: db.students.filter((s) => s.status === "Active").length,
        todayClassesCount: todayBookings.length,
        theoryCount: todayBookings.filter((b) => b.classType === "theory").length,
        simCount: todayBookings.filter((b) => b.classType === "simulator").length,
        onroadCount: todayBookings.filter((b) => b.classType === "onroad").length,
        totalCollected: db.admissions.reduce((s, a) => s + a.amountPaid, 0),
        totalPendingBalance: db.admissions.reduce((s, a) => s + a.balance, 0),
      }}
      admissions={admissions}
      courses={db.courses.filter((c) => c.active)}
      initialBookings={todayBookings}
      initialFollowUps={prioritizedFollowUps}
    />
  );
}
