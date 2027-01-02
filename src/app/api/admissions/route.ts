import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/session";
import {
  createStudentAdmission,
  deleteStudentDetailsRecord,
  readDb,
  updateStudentDetailsRecord,
} from "@/lib/data/store";
import { isValidIndianMobile } from "@/lib/format";

const admitSchema = z.object({
  fullName: z.string().trim().min(2, "Student name is required"),
  mobile: z.string().trim().refine(isValidIndianMobile, "Enter a valid 10-digit mobile"),
  address: z.string().trim().optional(),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  courseId: z.string().min(1),
  discount: z.coerce.number().min(0).optional(),
  initialPayment: z.coerce.number().min(0).optional(),
  paymentMode: z
    .enum(["UPI / GPay", "Cash", "Card", "Bank Transfer"])
    .optional(),
  allowSharedFamilyNumber: z.boolean().optional(),
  enquiryId: z
    .string()
    .trim()
    .min(1, "Admissions can only be created by converting an enquiry"),
  notes: z.string().optional(),
});

export async function GET() {
  const auth = await requireApiPermission("admissions:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  return NextResponse.json({
    students: db.students,
    admissions: db.admissions,
    feePayments: db.feePayments,
    courses: db.courses,
    courseProgress: db.courseProgress,
    classBookings: db.classBookings,
    enquiries: db.enquiries,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("admissions:write");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = admitSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid admission input" },
        { status: 400 }
      );
    }

    const result = await createStudentAdmission({
      ...parsed.data,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          error: `Mobile ${parsed.data.mobile} is already registered to ${result.existingStudent.fullName}. Confirm shared family number or use a different mobile.`,
          code: result.code,
          existingStudent: result.existingStudent,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to create student admission" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiPermission("admissions:edit");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const editSchema = z.object({
      studentId: z.string().min(1),
      fullName: z.string().trim().min(2, "Student name is required"),
      mobile: z.string().trim().refine(isValidIndianMobile, "Enter a valid 10-digit mobile"),
      address: z.string().trim().optional(),
      email: z
        .string()
        .trim()
        .email("Enter a valid email address")
        .optional()
        .or(z.literal("")),
      status: z.enum(["Active", "Completed", "Inactive"]).optional(),
      photo: z
        .object({
          fileName: z.string().min(1),
          fileType: z.string().optional(),
          base64Content: z.string().min(1),
        })
        .optional()
        .nullable(),
      removePhoto: z.boolean().optional(),
    });
    const parsed = editSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid student details" },
        { status: 400 }
      );
    }

    const res = await updateStudentDetailsRecord({
      ...parsed.data,
      photo: parsed.data.photo ?? undefined,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 409 });
    }

    revalidatePath("/admissions");

    return NextResponse.json({ student: res.student });
  } catch {
    return NextResponse.json(
      { error: "Failed to update student details" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiPermission("admissions:delete");
  if (!auth.ok) return auth.response;

  try {
    let studentId = request.nextUrl.searchParams.get("studentId")?.trim() || "";
    if (!studentId) {
      const body = await request.json().catch(() => ({}));
      studentId = String(body?.studentId || "").trim();
    }
    if (!studentId) {
      return NextResponse.json({ error: "studentId is required" }, { status: 400 });
    }

    const res = await deleteStudentDetailsRecord({
      studentId,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 404 });
    }

    revalidatePath("/admissions");
    revalidatePath("/tracking");
    revalidatePath("/classes");
    revalidatePath("/finance");
    revalidatePath("/dashboard");
    revalidatePath("/manager");
    revalidatePath("/reports");

    return NextResponse.json({ ok: true, deletedStudentId: res.studentId });
  } catch {
    return NextResponse.json(
      { error: "Failed to delete student" },
      { status: 500 }
    );
  }
}
