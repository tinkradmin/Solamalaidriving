import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/session";
import { readDb, recordStudentFeePayment } from "@/lib/data/store";

const paymentSchema = z.object({
  studentId: z.string().min(1),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  paymentMode: z.enum(["UPI / GPay", "Cash", "Card", "Bank Transfer"]),
  referenceNumber: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
});

export async function GET() {
  const auth = await requireApiPermission("payments:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  return NextResponse.json({ feePayments: db.feePayments });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("payments:create");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid payment details" },
        { status: 400 }
      );
    }

    const res = await recordStudentFeePayment({
      ...parsed.data,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    if (!res) {
      return NextResponse.json(
        { error: "Student or admission record not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(res, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to record payment" },
      { status: 500 }
    );
  }
}
