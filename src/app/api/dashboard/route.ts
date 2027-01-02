import { NextResponse } from "next/server";
import { requireApiPermission } from "@/lib/auth/session";
import { readDb } from "@/lib/data/store";
import { currentMonthKey, todayIsoDate } from "@/lib/format";

export async function GET() {
  const auth = await requireApiPermission("dashboard:manager");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  const today = todayIsoDate();
  const month = currentMonthKey();

  const totalCollected = db.admissions.reduce((sum, a) => sum + a.amountPaid, 0);
  const totalPendingBalance = db.admissions.reduce((sum, a) => sum + a.balance, 0);
  const todayBookings = db.classBookings.filter((b) => b.bookingDate === today);
  const todayVehicleKm = db.vehicleLogs
    .filter((l) => l.logDate === today)
    .reduce((sum, l) => sum + l.distanceKm, 0);
  const presentTodayCount = db.attendance.filter(
    (a) =>
      a.attendanceDate === today &&
      (a.status === "Present" ||
        a.status === "Half day leave" ||
        a.status === "Permission" ||
        a.status === "Half-day")
  ).length;
  const activeStaffCount = db.staff.filter((s) => s.status === "Active").length;

  const basePayload = {
    role: auth.user.role,
    today,
    month,
    kpis: {
      totalAdmissions: db.admissions.length,
      activeStudents: db.students.filter((s) => s.status === "Active").length,
      totalCollected,
      totalPendingBalance,
      pendingBalanceCount: db.admissions.filter((a) => a.balance > 0).length,
      todayClassesCount: todayBookings.length,
      todayVehicleKm,
      activeFleetCount: db.vehicles.filter((v) => v.status === "Active").length,
      presentTodayCount,
      activeStaffCount,
    },
    todayBookings,
    vehicles: db.vehicles,
    vehicleLogs: db.vehicleLogs.slice(0, 10),
    attendance: db.attendance.filter((a) => a.attendanceDate === today),
    admissions: db.admissions.map((adm) => {
      const stu = db.students.find((s) => s.id === adm.studentId);
      return { ...adm, studentName: stu?.fullName || "", registerNumber: stu?.registerNumber || "" };
    }),
    recentPayments: db.feePayments.slice(0, 8),
  };

  if (auth.user.role === "admin" || auth.user.role === "manager") {
    const openEnquiries = db.enquiries.filter(
      (e) =>
        e.status !== "Converted" &&
        e.status !== "Not Interested" &&
        e.status !== "Unconverted"
    );
    const pendingFollowUps = db.followUps.filter(
      (f) => f.status !== "Completed" && f.status !== "Stopped"
    );
    const monthlyIncome = db.incomeExpenses
      .filter((i) => i.transactionType === "income")
      .reduce((sum, i) => sum + i.amount, 0);
    const monthlyExpense = db.incomeExpenses
      .filter((i) => i.transactionType === "expense")
      .reduce((sum, i) => sum + i.amount, 0);

    return NextResponse.json({
      ...basePayload,
      adminOnly: {
        openEnquiriesCount: openEnquiries.length,
        dueFollowUpsCount: pendingFollowUps.filter(
          (f) => f.status === "Due Today" || f.status === "Overdue"
        ).length,
        todayNewEnquiriesCount: db.enquiries.filter((e) => e.enquiryDate === today).length,
        todayScheduledFollowUpsCount: pendingFollowUps.filter((f) => f.status === "Due Today").length,
        overdueFollowUpsCount: pendingFollowUps.filter((f) => f.status === "Overdue").length,
        completedFollowUpsCount: db.followUps.filter((f) => f.status === "Completed").length,
        convertedEnquiriesCount: db.enquiries.filter((e) => e.status === "Converted").length,
        unconvertedEnquiriesCount: db.enquiries.filter(
          (e) => e.status === "Unconverted" || e.status === "Not Interested"
        ).length,
        pendingFollowUps: pendingFollowUps.slice(0, 12),
        monthlyIncome,
        monthlyExpense,
        netBalance: monthlyIncome - monthlyExpense,
      },
    });
  }

  return NextResponse.json(basePayload);
}
