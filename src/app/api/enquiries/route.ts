import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/lib/auth/session";
import {
  completeFollowUpRecord,
  createEnquiryRecord,
  createFollowUpRecord,
  dispatchReminderMessage,
  readDb,
  updateEnquiryRecord,
} from "@/lib/data/store";
import { isValidIndianMobile } from "@/lib/format";

const createSchema = z.object({
  prospectName: z.string().trim().min(2, "Name is required"),
  mobile: z.string().trim().refine(isValidIndianMobile, "Enter a valid 10-digit phone number"),
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .optional()
    .or(z.literal("")),
  source: z.string().trim().optional(),
  address: z.string().trim().optional(),
  inquiryFor: z.string().trim().optional(),
  courseInterest: z.string().trim().min(2),
  inquiryType: z.enum(["Hot", "Cold", "Warm"]).optional(),
  enquiryDate: z.string().optional(),
  notes: z.string().trim().optional(),
  followUpDate: z.string().optional(),
  followUpTime: z.string().optional(),
});

export async function GET() {
  const auth = await requireApiPermission("enquiries:read");
  if (!auth.ok) return auth.response;

  const db = await readDb();
  return NextResponse.json({
    enquiries: db.enquiries,
    followUps: db.followUps,
    messageLogs: db.messageLogs,
    reminderTemplates: db.reminderTemplates,
    courses: db.courses,
  });
}

export async function POST(request: NextRequest) {
  const auth = await requireApiPermission("enquiries:write");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();

    if (body.action === "schedule_followup") {
      const fuSchema = z.object({
        enquiryId: z.string().min(1),
        dueDate: z.string().min(8),
        dueTime: z.string().optional(),
        templateName: z.string().optional(),
        notes: z.string().optional(),
      });
      const parsed = fuSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid follow-up payload" },
          { status: 400 }
        );
      }
      const fu = await createFollowUpRecord({
        enquiryId: parsed.data.enquiryId,
        dueDate: parsed.data.dueDate,
        dueTime: parsed.data.dueTime || "10:30",
        templateName: parsed.data.templateName || "Enquiry Follow-up",
        notes: parsed.data.notes || "",
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      if (!fu) {
        return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
      }
      return NextResponse.json({ followUp: fu }, { status: 201 });
    }

    if (body.action === "dispatch_reminder") {
      const remSchema = z.object({
        enquiryId: z.string().optional(),
        followUpId: z.string().optional(),
        recipient: z.string().min(10),
        recipientName: z.string().min(1),
        courseInterest: z.string().optional(),
        channel: z.enum(["whatsapp", "sms", "email"]).default("whatsapp"),
        templateName: z.string().default("Enquiry Follow-up"),
        customBody: z.string().optional(),
      });
      const parsed = remSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid reminder payload" },
          { status: 400 }
        );
      }
      const log = await dispatchReminderMessage({
        enquiryId: parsed.data.enquiryId,
        followUpId: parsed.data.followUpId,
        recipient: parsed.data.recipient,
        recipientName: parsed.data.recipientName,
        courseInterest: parsed.data.courseInterest || "Basic",
        channel: parsed.data.channel,
        templateName: parsed.data.templateName,
        customBody: parsed.data.customBody,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      return NextResponse.json({ messageLog: log }, { status: 201 });
    }

    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid enquiry" },
        { status: 400 }
      );
    }

    const result = await createEnquiryRecord({
      ...parsed.data,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });
    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to process enquiry" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await requireApiPermission("enquiries:write");
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json();

    if (body.action === "complete_followup") {
      const res = await completeFollowUpRecord({
        followUpId: body.followUpId,
        enquiryId: body.enquiryId,
        followUpStage:
          body.followUpStage !== undefined ? Number(body.followUpStage) : undefined,
        nextDueDate: body.nextDueDate,
        nextDueTime: body.nextDueTime,
        notes: body.notes,
        responseNotes: body.responseNotes,
        outcomeStatus: body.outcomeStatus,
        actorName: auth.user.fullName,
        actorRole: auth.user.role,
      });
      if (!res.completed) {
        return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
      }
      return NextResponse.json(res);
    }

    const updated = await updateEnquiryRecord({
      id: body.id,
      status: body.status,
      notes: body.notes,
      courseInterest: body.courseInterest,
      actorName: auth.user.fullName,
      actorRole: auth.user.role,
    });

    if (!updated) {
      return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
    }

    return NextResponse.json({
      enquiry: updated.enquiry,
      enquiryFollowUps: updated.followUps,
    });
  } catch {
    return NextResponse.json({ error: "Failed to update enquiry" }, { status: 500 });
  }
}
