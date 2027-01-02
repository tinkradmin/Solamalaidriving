import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hasPermission } from "@/lib/auth/rbac";
import { requireApiPermission } from "@/lib/auth/session";
import {
  addStaffMemberRecord,
  addVehicleLogRecord,
  addVehicleRecord,
  readDb,
  removeStaffMemberRecord,
  removeVehicleRecord,
  setStaffAttendanceRecord,
  toggleVehicleStatusRecord,
  updateTutorMediaRecord,
  updateVehicleMediaRecord,
} from "@/lib/data/store";
import { isValidIndianMobile, todayIsoDate } from "@/lib/format";

const mediaSchema = z
  .object({
    fileName: z.string().min(1),
    fileType: z.string().optional(),
    base64Content: z.string().min(1),
  })
  .optional();

export async function GET() {
  const auth = await requireApiPermission("vehicles:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  const today = todayIsoDate();
  return NextResponse.json({
    vehicles: db.vehicles,
    vehicleLogs: db.vehicleLogs,
    tutors: db.staff.filter((s) => s.status === "Active"),
    students: db.students.filter((s) => s.status !== "Inactive"),
    bookings: db.classBookings.filter((b) => b.status !== "Cancelled"),
    attendance: db.attendance.filter((a) => a.attendanceDate === today),
    today,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (body.action === "add_vehicle") {
      const auth = await requireApiPermission("vehicles:write");
      if (!auth.ok) return auth.response;

      const vSchema = z.object({
        registrationNumber: z.string().trim().min(4, "Registration number is required"),
        model: z.string().trim().min(2, "Model is required"),
        vehicleType: z.string().default("LMV Car"),
        status: z.enum(["Active", "In service"]).default("Active"),
        currentOdometer: z.coerce.number().min(0),
        assignedTutorId: z.string().optional(),
        photo: mediaSchema,
        rcBook: mediaSchema,
      });
      const parsed = vSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid vehicle details" },
          { status: 400 }
        );
      }
      if (parsed.data.rcBook && !hasPermission(auth.user.role, "vehicles:rc")) {
        return NextResponse.json(
          { error: "RC book upload is restricted to Manager login." },
          { status: 403 }
        );
      }
      const vehicle = await addVehicleRecord({
        ...parsed.data,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      return NextResponse.json({ vehicle }, { status: 201 });
    }

    if (body.action === "update_vehicle_files") {
      const auth = await requireApiPermission("vehicles:read");
      if (!auth.ok) return auth.response;

      const schema = z.object({
        vehicleId: z.string().min(1),
        photo: mediaSchema,
        rcBook: mediaSchema,
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid upload payload" }, { status: 400 });
      }
      if (!parsed.data.photo && !parsed.data.rcBook) {
        return NextResponse.json({ error: "Select a file to upload" }, { status: 400 });
      }
      if (parsed.data.rcBook && !hasPermission(auth.user.role, "vehicles:rc")) {
        return NextResponse.json(
          { error: "RC book upload is restricted to Manager login." },
          { status: 403 }
        );
      }
      if (parsed.data.photo && !hasPermission(auth.user.role, "vehicles:write")) {
        return NextResponse.json(
          { error: "Vehicle photo upload is restricted to Admin login." },
          { status: 403 }
        );
      }
      const vehicle = await updateVehicleMediaRecord({
        ...parsed.data,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      if (!vehicle) {
        return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
      }
      return NextResponse.json({ vehicle });
    }

    if (body.action === "remove_vehicle") {
      const auth = await requireApiPermission("vehicles:write");
      if (!auth.ok) return auth.response;

      const schema = z.object({
        vehicleId: z.string().min(1, "Select a vehicle to remove"),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid vehicle selection" },
          { status: 400 }
        );
      }

      const res = await removeVehicleRecord({
        vehicleId: parsed.data.vehicleId,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      return NextResponse.json({ removed: res.removed });
    }

    if (body.action === "add_tutor") {
      const auth = await requireApiPermission("staff:write");
      if (!auth.ok) return auth.response;

      const tSchema = z.object({
        fullName: z.string().trim().min(2, "Tutor name is required"),
        designation: z.string().trim().default("Driving Instructor"),
        mobile: z
          .string()
          .trim()
          .refine(isValidIndianMobile, "Enter a valid 10-digit mobile number"),
        email: z.string().optional(),
        address: z.string().trim().optional(),
        drivingLicenseNumber: z.string().trim().optional(),
        photo: mediaSchema,
        drivingLicensePhoto: mediaSchema,
      });
      const parsed = tSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid tutor details" },
          { status: 400 }
        );
      }
      const tutor = await addStaffMemberRecord({
        ...parsed.data,
        isTutor: true,
        baseSalary: 18500,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      return NextResponse.json({ tutor }, { status: 201 });
    }

    if (body.action === "update_tutor_files") {
      const auth = await requireApiPermission("staff:write");
      if (!auth.ok) return auth.response;

      const schema = z.object({
        staffId: z.string().min(1),
        drivingLicenseNumber: z.string().optional(),
        photo: mediaSchema,
        drivingLicensePhoto: mediaSchema,
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json({ error: "Invalid tutor media payload" }, { status: 400 });
      }
      const tutor = await updateTutorMediaRecord({
        ...parsed.data,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      if (!tutor) {
        return NextResponse.json({ error: "Tutor not found" }, { status: 404 });
      }
      return NextResponse.json({ tutor });
    }

    if (body.action === "remove_tutor") {
      const auth = await requireApiPermission("staff:write");
      if (!auth.ok) return auth.response;

      const schema = z.object({
        staffId: z.string().min(1, "Select a tutor to remove"),
      });
      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid tutor selection" },
          { status: 400 }
        );
      }

      const res = await removeStaffMemberRecord({
        staffId: parsed.data.staffId,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: res.status });
      }
      return NextResponse.json({
        removed: res.removed,
        vehicles: res.vehicles,
        attendance: res.attendance,
      });
    }

    const auth = await requireApiPermission("vehicles:logs");
    if (!auth.ok) return auth.response;

    const logSchema = z.object({
      vehicleId: z.string().min(1),
      logDate: z.string().min(8),
      driverStaffId: z.string().optional(),
      studentId: z.string().optional(),
      studentName: z.string().optional(),
      classDetails: z.string().optional(),
      timeSlot: z.string().optional(),
      startOdometer: z.coerce.number().min(0),
      endOdometer: z.coerce.number().min(0),
      purpose: z.string().trim().default("On-road training"),
      fuelLiters: z.coerce.number().min(0).optional(),
      fuelCost: z.coerce.number().min(0).optional(),
      maintenanceNote: z.string().optional(),
      remarks: z.string().optional(),
    });
    const parsed = logSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid running log" },
        { status: 400 }
      );
    }

    const res = await addVehicleLogRecord({
      ...parsed.data,
      driverStaffId: parsed.data.driverStaffId || "",
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }
    return NextResponse.json({ log: res.log }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to save entry" }, { status: 500 });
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

    const auth = await requireApiPermission("vehicles:status");
    if (!auth.ok) return auth.response;

    const updated = await toggleVehicleStatusRecord({
      vehicleId: body.vehicleId,
      status: body.status,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });
    if (!updated) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }
    return NextResponse.json({ vehicle: updated });
  } catch {
    return NextResponse.json({ error: "Failed to update record" }, { status: 500 });
  }
}
