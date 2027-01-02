import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/session";
import {
  addStaffMemberRecord,
  readDb,
  setStaffAttendanceRecord,
  updatePayrollRecord,
} from "@/lib/data/store";
import { currentMonthKey, isValidIndianMobile, todayIsoDate } from "@/lib/format";

export async function GET() {
  const auth = await requireApiPermission("staff:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  return NextResponse.json({
    staff: db.staff,
    attendance: db.attendance,
    payroll: db.payroll,
    today: todayIsoDate(),
    month: currentMonthKey(),
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("staff:write");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const schema = z.object({
      fullName: z.string().trim().min(2),
      designation: z.string().trim().min(2),
      isTutor: z.boolean().default(true),
      mobile: z.string().trim().refine(isValidIndianMobile, "Enter a valid 10-digit mobile"),
      email: z.string().optional(),
      address: z.string().trim().optional(),
      baseSalary: z.coerce.number().min(0),
    });
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid staff data" },
        { status: 400 }
      );
    }

    const member = await addStaffMemberRecord({
      ...parsed.data,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });
    return NextResponse.json({ staff: member }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to add staff member" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();

    if (body.action === "attendance") {
      const auth = await requireApiPermission("attendance:write");
      if (!auth.ok) return auth.response;

      const res = await setStaffAttendanceRecord({
        staffId: body.staffId,
        markAllPresent: Boolean(body.markAllPresent),
        attendanceDate: body.attendanceDate || todayIsoDate(),
        status: body.status || "Present",
        checkIn: typeof body.checkIn === "string" ? body.checkIn : undefined,
        checkOut: typeof body.checkOut === "string" ? body.checkOut : undefined,
        remarks: body.remarks,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      return NextResponse.json(res);
    }

    if (body.action === "payroll") {
      const auth = await requireApiPermission("payroll:manage");
      if (!auth.ok) return auth.response;

      const res = await updatePayrollRecord({
        payrollId: body.payrollId,
        approveAllForMonth: body.approveAllForMonth,
        incentives: body.incentives !== undefined ? Number(body.incentives) : undefined,
        deductions: body.deductions !== undefined ? Number(body.deductions) : undefined,
        advances: body.advances !== undefined ? Number(body.advances) : undefined,
        status: body.status,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      return NextResponse.json({ payroll: res });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Failed to update staff record" }, { status: 500 });
  }
}
