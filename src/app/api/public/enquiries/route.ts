import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isValidIndianMobile } from "@/lib/format";
import { createEnquiryRecord, readDb } from "@/lib/data/store";

const publicEnquirySchema = z.object({
  prospectName: z.string().trim().min(2, "Please enter your full name"),
  mobile: z
    .string()
    .trim()
    .refine(isValidIndianMobile, "Enter a valid 10-digit mobile number"),
  courseInterest: z.string().trim().min(2, "Select a course package"),
  notes: z.string().trim().max(500).optional(),
});

export async function GET() {
  const db = await readDb();
  return NextResponse.json({
    schoolSettings: db.schoolSettings,
    courses: db.courses.filter((c) => c.active),
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = publicEnquirySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid enquiry input" },
        { status: 400 }
      );
    }

    const result = await createEnquiryRecord({
      prospectName: parsed.data.prospectName,
      mobile: parsed.data.mobile,
      courseInterest: parsed.data.courseInterest,
      source: "Public Landing Page",
      notes: parsed.data.notes,
      actorName: "Public Visitor",
      actorRole: "public",
    });

    revalidatePath("/enquiries");
    revalidatePath("/dashboard");
    revalidatePath("/manager");

    return NextResponse.json(
      {
        enquiry: result.enquiry,
        duplicateWarning: result.duplicateWarning,
        message: "Thank you! Our admissions team at Madurai Main will reach out shortly.",
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to submit enquiry right now" },
      { status: 500 }
    );
  }
}
