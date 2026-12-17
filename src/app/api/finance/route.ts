import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/session";
import {
  addFinanceEntryRecord,
  deleteFinanceEntryRecord,
  readDb,
} from "@/lib/data/store";
import { todayIsoDate } from "@/lib/format";

const entrySchema = z.object({
  transactionType: z.enum(["income", "expense"]),
  category: z.string().trim().min(2),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  transactionDate: z.string().default(todayIsoDate()),
  paymentMode: z
    .enum(["UPI / GPay", "Cash", "Card", "Bank Transfer"])
    .default("Cash"),
  referenceNumber: z.string().optional(),
  description: z.string().trim().min(2, "Description is required"),
});

export async function GET() {
  const auth = await requireApiPermission("finance:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  return NextResponse.json({
    entries: db.incomeExpenses,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("finance:write");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();
    const parsed = entrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid transaction" },
        { status: 400 }
      );
    }

    const entry = await addFinanceEntryRecord({
      ...parsed.data,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Failed to add transaction" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiPermission("finance:delete");
  if (!auth.ok) return auth.response;

  const id = request.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Transaction id required" }, { status: 400 });
  }

  const ok = await deleteFinanceEntryRecord({
    id,
    actorName: auth.user.fullName,
    actorRole: auth.user.role,
  });

  if (!ok) {
    return NextResponse.json({ error: "Entry not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
