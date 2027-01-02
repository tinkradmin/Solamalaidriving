import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/session";
import {
  createClassBookingsBatchRecord,
  readDb,
  updateClassBookingStatusRecord,
} from "@/lib/data/store";

const bookingSchema = z
  .object({
    studentId: z.string().optional(),
    studentIds: z.array(z.string().min(1)).optional(),
    bookingDate: z.string().min(8, "Select a date"),
    timeSlot: z.string().min(3, "Select a time slot"),
    classType: z.enum(["theory", "simulator", "onroad"]),
    sessionNumber: z.coerce.number().int().min(1).max(10).optional(),
    tutorStaffId: z.string().min(1, "Select a tutor"),
    vehicleId: z.string().optional(),
    locationLabel: z.string().optional(),
    remarks: z.string().optional(),
  })
  .refine(
    (d) =>
      (d.studentIds && d.studentIds.length > 0) ||
      Boolean(d.studentId && d.studentId.trim().length > 0),
    { message: "Select at least one student" }
  );

export async function GET() {
  const auth = await requireApiPermission("classes:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  return NextResponse.json({
    classBookings: db.classBookings,
    students: db.students,
    tutors: db.staff.filter((s) => s.isTutor && s.status === "Active"),
    vehicles: db.vehicles,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("classes:write");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = bookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid booking input" },
        { status: 400 }
      );
    }

    const targetStudentIds =
      parsed.data.studentIds && parsed.data.studentIds.length > 0
        ? parsed.data.studentIds
        : parsed.data.studentId
          ? [parsed.data.studentId]
          : [];

    const res = await createClassBookingsBatchRecord({
      studentIds: targetStudentIds,
      bookingDate: parsed.data.bookingDate,
      timeSlot: parsed.data.timeSlot,
      classType: parsed.data.classType,
      sessionNumber: parsed.data.sessionNumber,
      tutorStaffId: parsed.data.tutorStaffId,
      vehicleId: parsed.data.vehicleId,
      locationLabel: parsed.data.locationLabel,
      remarks: parsed.data.remarks,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 409 });
    }

    revalidatePath("/classes");
    revalidatePath("/tracking");
    revalidatePath("/admissions");
    revalidatePath("/dashboard");
    revalidatePath("/manager");
    revalidatePath("/reports");

    return NextResponse.json(
      { booking: res.bookings[0], bookings: res.bookings },
      { status: 201 }
    );
  } catch {
    return NextResponse.json({ error: "Failed to book class" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiPermission("classes:complete");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const statusSchema = z.object({
      bookingId: z.string().min(1),
      status: z.enum(["Scheduled", "Completed", "Cancelled", "Rescheduled"]),
      bookingDate: z.string().min(8).optional(),
      timeSlot: z.string().min(3).optional(),
      tutorStaffId: z.string().min(1).optional(),
      vehicleId: z.string().optional(),
      locationLabel: z.string().optional(),
      remarks: z.string().optional(),
    });
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid status update" },
        { status: 400 }
      );
    }

    const res = await updateClassBookingStatusRecord({
      ...parsed.data,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: res.error },
        { status: res.statusCode }
      );
    }

    revalidatePath("/classes");
    revalidatePath("/tracking");
    revalidatePath("/admissions");
    revalidatePath("/dashboard");
    revalidatePath("/manager");
    revalidatePath("/reports");

    return NextResponse.json({
      booking: res.booking,
      deletedBookingId: res.deletedBookingId,
      progress: res.progress,
    });
  } catch {
    return NextResponse.json({ error: "Failed to update class" }, { status: 500 });
  }
}
